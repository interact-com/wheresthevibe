-- Where'z The Vibe · Vibe Boost prices in one place
-- The app and boost_event() both read prices from this table, so a price change is one
-- update here instead of an edit in the app and in the database function.
-- Run in the Supabase SQL Editor, after 0002. Safe to run again: it skips what already exists.

create table if not exists public.boost_options (
  hours smallint primary key check (hours between 1 and 48),
  price numeric(10, 2) not null check (price >= 0),
  active boolean not null default true
);

insert into public.boost_options (hours, price) values (3, 50), (6, 80), (12, 120)
on conflict (hours) do nothing;

alter table public.boost_options enable row level security;
drop policy if exists "boost options: read active" on public.boost_options;
create policy "boost options: read active" on public.boost_options for select to anon, authenticated using (active);
revoke all on public.boost_options from anon, authenticated;
grant select on public.boost_options to anon, authenticated;

-- Boosts may only use a listed length (replaces the fixed 3/6/12 check).
alter table public.boosts drop constraint if exists boosts_hours_check;
alter table public.boosts drop constraint if exists boosts_hours_fkey;
alter table public.boosts
  add constraint boosts_hours_fkey foreign key (hours) references public.boost_options (hours);

create or replace function public.boost_event(p_event_id uuid, p_hours integer)
returns public.boosts
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_user uuid := auth.uid();
  v_price numeric;
  v_lengths text;
  v_until timestamptz;
  v_boost boosts;
begin
  select price into v_price from boost_options where hours = p_hours and active;
  if v_price is null then
    -- e.g. "Boosts last 3, 6 or 12 hours"
    select regexp_replace(string_agg(hours::text, ', ' order by hours), ', ([0-9]+)$', ' or \1')
      into v_lengths from boost_options where active;
    raise exception 'Boosts last % hours', v_lengths using errcode = '22023';
  end if;
  if not exists (select 1 from events where id = p_event_id and host_id = v_user and status = 'published' and ends_at > now()) then
    raise exception 'You can only boost your own upcoming events' using errcode = '42501';
  end if;
  select max(ends_at) into v_until from boosts where event_id = p_event_id and ends_at > now();
  if v_until is not null then
    raise exception 'Already boosted until %', to_char(v_until at time zone 'Africa/Johannesburg', 'HH24:MI') using errcode = '22023';
  end if;

  insert into boosts (event_id, hours, price, starts_at, ends_at, created_by)
  values (p_event_id, p_hours, v_price, now(), now() + make_interval(hours => p_hours), v_user)
  returning * into v_boost;
  return v_boost;
end $$;

revoke execute on function public.boost_event(uuid, integer) from public, anon;
grant execute on function public.boost_event(uuid, integer) to authenticated;
