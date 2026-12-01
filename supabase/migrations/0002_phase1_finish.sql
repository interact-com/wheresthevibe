-- Where'z The Vibe · Phase 1, part 2
-- Event photos, safe editing and cancelling, and door staff who can scan without the host's login.
-- Run once in the Supabase SQL Editor, after 0001_init.sql.

-- ---------------------------------------------------------------------------
-- Event photos
-- ---------------------------------------------------------------------------

alter table public.events
  add column if not exists cover_url text
  check (cover_url is null or (cover_url ~ '^https://' and char_length(cover_url) <= 500));

-- Public bucket: anyone can view a photo by its link. Hosts upload into a folder named after their user id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-photos', 'event-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "event photos: upload to own folder" on storage.objects;
drop policy if exists "event photos: replace own" on storage.objects;
drop policy if exists "event photos: delete own" on storage.objects;
create policy "event photos: upload to own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'event-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "event photos: replace own" on storage.objects for update to authenticated
  using (bucket_id = 'event-photos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'event-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "event photos: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'event-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------------
-- Safe editing: once people hold tickets, hosts can't pull the rug
-- (These checks only apply to app users. Running SQL in the dashboard is not affected.)
-- ---------------------------------------------------------------------------

-- Events with tickets can't be deleted, only cancelled.
drop policy if exists "events: host deletes own" on public.events;
create policy "events: host deletes own" on public.events for delete to authenticated
  using (host_id = auth.uid() and not exists (select 1 from public.tickets t where t.event_id = events.id));

create function public.guard_event_change() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if old.status = 'cancelled' and new.status <> 'cancelled' then
    raise exception 'A cancelled event can''t be reopened. Create a new event instead.' using errcode = '22023';
  end if;
  if old.status = 'cancelled' then
    raise exception 'This event is cancelled and can no longer be edited' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger events_guard before update on public.events
  for each row execute function public.guard_event_change();

create function public.guard_tier_change() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare
  v_sold integer;
begin
  if current_user not in ('anon', 'authenticated') then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  select count(*) into v_sold from tickets where tier_id = old.id;
  if v_sold = 0 then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'DELETE' then
    raise exception 'People already hold "%" tickets, so it can''t be removed', old.name using errcode = '22023';
  end if;
  if new.price <> old.price then
    raise exception 'People already bought "%" tickets, so its price can''t change', old.name using errcode = '22023';
  end if;
  if new.capacity < v_sold then
    raise exception '% "%" tickets are already taken, so capacity can''t be lower than that', v_sold, old.name using errcode = '22023';
  end if;
  if new.event_id <> old.event_id then
    raise exception 'Ticket types can''t move to another event' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger ticket_tiers_guard before update or delete on public.ticket_tiers
  for each row execute function public.guard_tier_change();

-- ---------------------------------------------------------------------------
-- Door staff
--   The host shares a link with a door code. Whoever opens it while signed in joins the
--   event's door team and can scan tickets for that event only. Resetting the code stops
--   new people joining; the host can also remove people from the team.
-- ---------------------------------------------------------------------------

create table public.event_staff (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index event_staff_user_idx on public.event_staff (user_id);

-- Only reachable through the functions below.
create table public.event_door_codes (
  event_id uuid primary key references public.events (id) on delete cascade,
  code text not null
);

alter table public.event_staff enable row level security;
alter table public.event_door_codes enable row level security;

create policy "staff: see own rows and the host sees the team" on public.event_staff for select to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.events e where e.id = event_id and e.host_id = auth.uid()));

revoke all on public.event_staff, public.event_door_codes from anon, authenticated;
grant select on public.event_staff to authenticated;

-- Door staff can see the guest list of events they work.
create policy "tickets: door staff read guest list" on public.tickets for select to authenticated
  using (exists (select 1 from public.event_staff s where s.event_id = tickets.event_id and s.user_id = auth.uid()));

create function public.new_door_code() returns text
language plpgsql volatile set search_path = public, extensions, pg_temp as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  b bytea := gen_random_bytes(8);
  code text := '';
begin
  for i in 0..7 loop
    code := code || substr(alphabet, (get_byte(b, i) % 32) + 1, 1);
  end loop;
  return code;
end $$;

create function public.is_event_host(p_event_id uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from events where id = p_event_id and host_id = auth.uid())
$$;

-- Host: the code for the share link (made on first use).
create function public.get_door_code(p_event_id uuid) returns text
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_code text;
begin
  if not is_event_host(p_event_id) then
    raise exception 'Only the host can manage the door team' using errcode = '42501';
  end if;
  insert into event_door_codes (event_id, code) values (p_event_id, new_door_code())
  on conflict (event_id) do nothing;
  select code into v_code from event_door_codes where event_id = p_event_id;
  return v_code;
end $$;

-- Host: new code, so old links stop working. People already on the team stay on it.
create function public.reset_door_code(p_event_id uuid) returns text
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_code text := new_door_code();
begin
  if not is_event_host(p_event_id) then
    raise exception 'Only the host can manage the door team' using errcode = '42501';
  end if;
  insert into event_door_codes (event_id, code) values (p_event_id, v_code)
  on conflict (event_id) do update set code = excluded.code;
  return v_code;
end $$;

-- Anyone signed in with the right code joins the door team.
create function public.join_door_team(p_event_id uuid, p_code text) returns boolean
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if is_event_host(p_event_id) then return true; end if;
  if not exists (
    select 1 from event_door_codes c join events e on e.id = c.event_id
    where c.event_id = p_event_id and c.code = upper(trim(p_code)) and e.status = 'published'
  ) then
    raise exception 'This door link is wrong or has been reset. Ask the host for a new one.' using errcode = '42501';
  end if;
  insert into event_staff (event_id, user_id) values (p_event_id, v_user) on conflict do nothing;
  return true;
end $$;

-- Host: who is on the door team.
create function public.door_team(p_event_id uuid)
returns table (user_id uuid, display_name text, joined_at timestamptz)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not is_event_host(p_event_id) then
    raise exception 'Only the host can manage the door team' using errcode = '42501';
  end if;
  return query
    select s.user_id, coalesce(nullif(p.display_name, ''), 'Door staff'), s.created_at
    from event_staff s left join profiles p on p.id = s.user_id
    where s.event_id = p_event_id
    order by s.created_at;
end $$;

-- Host removes someone; staff can also leave.
create function public.remove_door_staff(p_event_id uuid, p_user_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not (is_event_host(p_event_id) or p_user_id = auth.uid()) then
    raise exception 'Only the host can manage the door team' using errcode = '42501';
  end if;
  delete from event_staff where event_id = p_event_id and user_id = p_user_id;
end $$;

-- Scanning: the host or the event's door staff.
create or replace function public.check_in(p_event_id uuid, p_code text)
returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_user uuid := auth.uid();
  v_ticket tickets;
begin
  if not (is_event_host(p_event_id)
          or exists (select 1 from event_staff where event_id = p_event_id and user_id = v_user)) then
    raise exception 'Only the host or door staff can scan tickets for this event' using errcode = '42501';
  end if;
  if exists (select 1 from events where id = p_event_id and status = 'cancelled') then
    raise exception 'This event is cancelled' using errcode = '22023';
  end if;

  select * into v_ticket from tickets where code = upper(trim(p_code)) for update;
  if not found then return jsonb_build_object('status', 'invalid'); end if;
  if v_ticket.event_id <> p_event_id then return jsonb_build_object('status', 'wrong-event'); end if;
  if v_ticket.scanned_at is not null then
    return jsonb_build_object('status', 'used', 'ticket', to_jsonb(v_ticket));
  end if;

  update tickets set scanned_at = now(), scanned_by = v_user where id = v_ticket.id returning * into v_ticket;
  return jsonb_build_object('status', 'valid', 'ticket', to_jsonb(v_ticket));
end $$;

-- ---------------------------------------------------------------------------
-- list_events: adds the photo, and lets ticket holders and door staff still open an
-- event after it's cancelled (so they can see that it was).
-- ---------------------------------------------------------------------------

drop function public.list_events(double precision, double precision, double precision, uuid[], boolean);
create function public.list_events(
  p_lat double precision default null,
  p_lng double precision default null,
  p_radius_km double precision default 25,
  p_ids uuid[] default null,
  p_mine boolean default false
) returns table (
  id uuid, host_id uuid, host_name text, title text, category text, tags text[],
  starts_at timestamptz, ends_at timestamptz, venue_name text, area text,
  latitude double precision, longitude double precision, description text, cover_color text, cover_url text, status text,
  distance_km double precision, boosted_until timestamptz, host_rating numeric, tiers jsonb
)
language sql stable security definer set search_path = public, extensions, pg_temp as $$
  with here as (
    select case when p_lat is null or p_lng is null then null
           else st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography end as g
  )
  select e.id, e.host_id, e.host_name, e.title, e.category, e.tags,
         e.starts_at, e.ends_at, e.venue_name, e.area,
         e.latitude, e.longitude, e.description, e.cover_color, e.cover_url, e.status,
         case when here.g is null then null else st_distance(e.location, here.g) / 1000 end,
         (select max(b.ends_at) from boosts b where b.event_id = e.id and b.starts_at <= now() and b.ends_at > now()),
         (select round(avg(r.stars)::numeric, 1) from ratings r join events h on h.id = r.event_id
           where e.host_id is not null and h.host_id = e.host_id),
         coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'price', t.price, 'capacity', t.capacity,
                                                       'sold', (select count(*) from tickets s where s.tier_id = t.id))
                                    order by t.sort, t.price)
                   from ticket_tiers t where t.event_id = e.id), '[]'::jsonb)
  from events e, here
  where case
          when p_mine then e.host_id = auth.uid()
          when p_ids is not null then e.id = any (p_ids) and (
            e.status = 'published' or e.host_id = auth.uid()
            or exists (select 1 from tickets k where k.event_id = e.id and k.holder_id = auth.uid())
            or exists (select 1 from event_staff s where s.event_id = e.id and s.user_id = auth.uid()))
          else e.status = 'published' and e.ends_at > now()
               and (here.g is null or st_dwithin(e.location, here.g, p_radius_km * 1000))
        end
  order by
    case when p_mine then e.starts_at end desc,
    (select max(b.ends_at) from boosts b where b.event_id = e.id and b.starts_at <= now() and b.ends_at > now()) is not null desc,
    case when here.g is null then 0 else st_distance(e.location, here.g) end,
    e.starts_at
  limit 200;
$$;

-- Who may call what
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.list_events(double precision, double precision, double precision, uuid[], boolean) to anon, authenticated;
grant execute on function public.buy_tickets(uuid, integer) to authenticated;
grant execute on function public.check_in(uuid, text) to authenticated;
grant execute on function public.boost_event(uuid, integer) to authenticated;
grant execute on function public.rate_event(uuid, integer, text[], text) to authenticated;
grant execute on function public.get_door_code(uuid) to authenticated;
grant execute on function public.reset_door_code(uuid) to authenticated;
grant execute on function public.join_door_team(uuid, text) to authenticated;
grant execute on function public.door_team(uuid) to authenticated;
grant execute on function public.remove_door_staff(uuid, uuid) to authenticated;
