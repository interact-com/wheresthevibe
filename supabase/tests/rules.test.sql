-- Exercises every rule in the migrations (0001, 0002, 0003) as anon, a host (H), a guest (G) and an outsider (O).
\set ON_ERROR_STOP 1
\set QUIET 1

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'host@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'guest@example.com'),
  ('00000000-0000-0000-0000-00000000000c', 'other@example.com');

-- helper: expect an error containing some text
create function pg_temp.expect_error(sql text, needle text) returns void language plpgsql as $$
begin
  execute sql;
  raise exception 'EXPECTED ERROR containing "%" but statement succeeded: %', needle, sql;
exception when others then
  if position(needle in sqlerrm) = 0 then
    raise exception 'Wrong error for %: got "%", expected "%"', sql, sqlerrm, needle;
  end if;
end $$;
grant execute on function pg_temp.expect_error(text, text) to anon, authenticated;

\echo '1. profiles created by trigger'
do $$ begin assert (select count(*) from public.profiles) = 3, 'profiles not created'; end $$;
update public.profiles set display_name = 'Thandi' where id = '00000000-0000-0000-0000-00000000000b';

\echo '2. anon: Discover works, buying does not'
begin;
set local role anon;
do $$
declare n int; first_title text;
begin
  select count(*) into n from public.list_events(-26.1929, 28.0305);
  assert n between 1 and 5, format('anon sees %s demo events', n);
  select title into first_title from public.list_events(-26.1929, 28.0305) limit 1;
  assert first_title = 'Rooftop Amapiano Sundowner' or n < 5, 'boosted event should be first';
  -- far away (Cape Town): nothing within 25 km
  select count(*) into n from public.list_events(-33.92, 18.42);
  assert n = 0, 'radius filter failed';
end $$;
select pg_temp.expect_error($q$select public.buy_tickets(gen_random_uuid(), 1)$q$, 'permission denied');
select pg_temp.expect_error($q$select * from public.tickets$q$, 'permission denied');
rollback;

\echo '3. host creates an event with a 2-person tier'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
insert into public.events (id, host_name, title, category, starts_at, ends_at, venue_name, latitude, longitude)
values ('11111111-1111-1111-1111-111111111111', 'Host H', 'Test Party', 'Party', now() + interval '1 hour', now() + interval '5 hours', 'Test venue', -26.19, 28.03);
insert into public.events (id, host_name, title, category, starts_at, ends_at, venue_name, latitude, longitude)
values ('22222222-2222-2222-2222-222222222222', 'Host H', 'Other Party', 'Party', now() + interval '1 hour', now() + interval '5 hours', 'Test venue', -26.19, 28.03);
insert into public.ticket_tiers (id, event_id, name, price, capacity)
values ('33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', 'General', 80, 2),
       ('44444444-4444-4444-4444-444444444444', '22222222-2222-2222-2222-222222222222', 'General', 0, 10);
do $$ begin
  assert (select host_id from public.events where id = '11111111-1111-1111-1111-111111111111') = '00000000-0000-0000-0000-00000000000a', 'host_id default';
  assert (select count(*) from public.list_events(-26.19, 28.03, p_mine => true)) = 2, 'p_mine';
end $$;
commit;

\echo '4. guest cannot create events as someone else or edit the host''s'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
select pg_temp.expect_error($q$insert into public.events (host_id, host_name, title, category, starts_at, ends_at, venue_name, latitude, longitude)
  values ('00000000-0000-0000-0000-00000000000a', 'Fake', 'Fake event', 'Party', now(), now() + interval '1 hour', 'x', 0, 0)$q$, 'row-level security');
do $$ declare n int; begin
  update public.events set title = 'Hacked' where id = '11111111-1111-1111-1111-111111111111';
  get diagnostics n = row_count;
  assert n = 0, 'guest updated host event';
  update public.ticket_tiers set price = 0 where id = '33333333-3333-3333-3333-333333333333';
  get diagnostics n = row_count;
  assert n = 0, 'guest changed price';
end $$;
select pg_temp.expect_error($q$insert into public.tickets (event_id, tier_id, holder_id, holder_name, code, price_paid)
  values ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', '00000000-0000-0000-0000-00000000000b', 'x', 'WTV-FAKE-CODE', 0)$q$, 'permission denied');
rollback;

\echo '5. guest buys tickets; capacity is enforced'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
do $$ declare t public.tickets; begin
  select * into t from public.buy_tickets('33333333-3333-3333-3333-333333333333', 1);
  assert t.code ~ '^WTV-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$', 'code format ' || t.code;
  assert t.holder_name = 'Thandi', 'holder name from profile';
  assert t.price_paid = 80, 'price';
end $$;
select pg_temp.expect_error($q$select public.buy_tickets('33333333-3333-3333-3333-333333333333', 2)$q$, 'Only 1 left');
select pg_temp.expect_error($q$select public.buy_tickets('33333333-3333-3333-3333-333333333333', 7)$q$, '1 to 6');
select count(*) as other_event_ticket from public.buy_tickets('44444444-4444-4444-4444-444444444444', 1) \gset
do $$ begin assert (select count(*) from public.tickets) = 2, 'guest sees own 2 tickets'; end $$;
commit;

\echo '6. who can see tickets'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
do $$ begin assert (select count(*) from public.tickets) = 0, 'outsider sees tickets'; end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
do $$ begin assert (select count(*) from public.tickets) = 2, 'host sees guest list'; end $$;
rollback;

\echo '7. door scanner'
select code as g_code from public.tickets where tier_id = '33333333-3333-3333-3333-333333333333' \gset
select code as other_code from public.tickets where tier_id = '44444444-4444-4444-4444-444444444444' \gset
select set_config('wtv.g_code', :'g_code', false), set_config('wtv.other_code', :'other_code', false) \gset
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
select pg_temp.expect_error(format($q$select public.check_in('11111111-1111-1111-1111-111111111111', %L)$q$, :'g_code'), 'Only the host');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
do $$ declare r jsonb; begin
  r := public.check_in('11111111-1111-1111-1111-111111111111', lower(' ' || current_setting('wtv.g_code') || ' '));
  assert r ->> 'status' = 'valid', 'first scan ' || r::text;
  r := public.check_in('11111111-1111-1111-1111-111111111111', current_setting('wtv.g_code'));
  assert r ->> 'status' = 'used', 'second scan ' || r::text;
  r := public.check_in('11111111-1111-1111-1111-111111111111', 'WTV-NOPE-NOPE');
  assert r ->> 'status' = 'invalid', 'bad code';
  r := public.check_in('11111111-1111-1111-1111-111111111111', current_setting('wtv.other_code'));
  assert r ->> 'status' = 'wrong-event', 'wrong event';
end $$;
commit;

\echo '8. ratings: only after a scan; hosts read them, outsiders do not'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
select pg_temp.expect_error($q$select public.rate_event('11111111-1111-1111-1111-111111111111', 5, '{}', '')$q$, 'after your ticket is scanned');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
select pg_temp.expect_error($q$select public.rate_event('22222222-2222-2222-2222-222222222222', 5, '{}', '')$q$, 'after your ticket is scanned');
select (public.rate_event('11111111-1111-1111-1111-111111111111', 3, array['Music'], 'Good')).stars as first_rating \gset
select (public.rate_event('11111111-1111-1111-1111-111111111111', 5, array['Music','Crowd'], 'Great')).stars as changed_rating \gset
select pg_temp.expect_error($q$select public.rate_event('11111111-1111-1111-1111-111111111111', 9, '{}', '')$q$, 'check constraint');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
do $$ begin assert (select count(*) from public.ratings) = 0, 'outsider reads ratings'; end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
do $$ begin
  assert (select count(*) from public.ratings) = 1, 'one rating per person';
  assert (select stars from public.ratings) = 5, 'rating updated';
  assert (select host_rating from public.list_events(-26.19, 28.03, p_ids => array['22222222-2222-2222-2222-222222222222'::uuid])) = 5.0,
         'host rating shows on host''s other events';
end $$;
commit;

\echo '9. boosts'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
select pg_temp.expect_error($q$select public.boost_event('11111111-1111-1111-1111-111111111111', 6)$q$, 'only boost your own');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
select pg_temp.expect_error($q$select public.boost_event('11111111-1111-1111-1111-111111111111', 5)$q$, '3, 6 or 12');
do $$ declare b public.boosts; begin
  b := public.boost_event('11111111-1111-1111-1111-111111111111', 12);
  assert b.price = 120 and b.ends_at > now() + interval '11 hours', 'boost row';
  assert (select boosted_until from public.list_events(-26.19, 28.03, p_ids => array['11111111-1111-1111-1111-111111111111'::uuid])) is not null, 'boosted_until';
end $$;
select pg_temp.expect_error($q$select public.boost_event('11111111-1111-1111-1111-111111111111', 3)$q$, 'Already boosted');
select pg_temp.expect_error($q$insert into public.boosts (event_id, hours, price, ends_at) values ('22222222-2222-2222-2222-222222222222', 12, 0, now() + interval '12 hours')$q$, 'permission denied');
commit;

\echo '10. cancelled events disappear except for their host'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
update public.events set status = 'cancelled' where id = '22222222-2222-2222-2222-222222222222';
do $$ begin assert (select count(*) from public.list_events(-26.19, 28.03, p_mine => true)) = 2, 'host still sees it'; end $$;
select pg_temp.expect_error($q$select public.buy_tickets('44444444-4444-4444-4444-444444444444', 1)$q$, 'cancelled');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
do $$ begin
  -- the guest holds a ticket, so they can still open it and see it was cancelled
  assert (select status from public.list_events(-26.19, 28.03, p_ids => array['22222222-2222-2222-2222-222222222222'::uuid])) = 'cancelled', 'holder sees cancelled';
  assert not exists (select 1 from public.list_events(-26.19, 28.03) where id = '22222222-2222-2222-2222-222222222222'), 'cancelled in Discover';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
do $$ begin
  assert (select count(*) from public.list_events(-26.19, 28.03, p_ids => array['22222222-2222-2222-2222-222222222222'::uuid])) = 0, 'outsider sees cancelled';
  assert not exists (select 1 from public.list_events(-26.19, 28.03) where id = '22222222-2222-2222-2222-222222222222'), 'cancelled in Discover';
end $$;
rollback;

\echo '11. profiles are private'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
do $$ declare n int; begin
  assert (select count(*) from public.profiles) = 1, 'sees only own profile';
  update public.profiles set display_name = 'x' where id = '00000000-0000-0000-0000-00000000000b';
  get diagnostics n = row_count;
  assert n = 0, 'edited someone else''s profile';
end $$;
rollback;

\echo '12. event photos go in your own folder'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
insert into storage.objects (bucket_id, name) values ('event-photos', '00000000-0000-0000-0000-00000000000a/cover.jpg');
select pg_temp.expect_error($q$insert into storage.objects (bucket_id, name) values ('event-photos', '00000000-0000-0000-0000-00000000000b/cover.jpg')$q$, 'row-level security');
update public.events set cover_url = 'https://example.supabase.co/storage/v1/object/public/event-photos/x.jpg' where id = '11111111-1111-1111-1111-111111111111';
select pg_temp.expect_error($q$update public.events set cover_url = 'javascript:alert(1)' where id = '11111111-1111-1111-1111-111111111111'$q$, 'check constraint');
do $$ begin
  assert (select cover_url from public.list_events(-26.19, 28.03, p_mine => true) where id = '11111111-1111-1111-1111-111111111111') like 'https://%', 'cover_url listed';
  assert (select (tiers -> 0 ->> 'sold')::int from public.list_events(-26.19, 28.03, p_mine => true) where id = '11111111-1111-1111-1111-111111111111') = 1, 'sold count';
end $$;
rollback;

\echo '13. sold ticket types are protected; events with tickets cannot be deleted'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
select pg_temp.expect_error($q$delete from public.ticket_tiers where id = '33333333-3333-3333-3333-333333333333'$q$, 'can''t be removed');
select pg_temp.expect_error($q$update public.ticket_tiers set price = 10 where id = '33333333-3333-3333-3333-333333333333'$q$, 'price can''t change');
select pg_temp.expect_error($q$update public.ticket_tiers set capacity = 0 where id = '33333333-3333-3333-3333-333333333333'$q$, 'capacity');
update public.ticket_tiers set capacity = 3, name = 'General admission' where id = '33333333-3333-3333-3333-333333333333';
insert into public.ticket_tiers (event_id, name, price, capacity) values ('11111111-1111-1111-1111-111111111111', 'VIP', 200, 5);
do $$ declare n int; begin
  delete from public.events where id = '11111111-1111-1111-1111-111111111111';
  get diagnostics n = row_count;
  assert n = 0, 'deleted an event with tickets';
end $$;
insert into public.events (id, host_name, title, category, starts_at, ends_at, venue_name, latitude, longitude)
values ('55555555-5555-5555-5555-555555555555', 'Host H', 'Draft', 'Party', now() + interval '1 day', now() + interval '2 days', 'x', -26.19, 28.03);
insert into public.ticket_tiers (event_id, name, price, capacity) values ('55555555-5555-5555-5555-555555555555', 'Entry', 50, 10);
update public.ticket_tiers set price = 60 where event_id = '55555555-5555-5555-5555-555555555555';
delete from public.events where id = '55555555-5555-5555-5555-555555555555';
do $$ begin assert not exists (select 1 from public.events where id = '55555555-5555-5555-5555-555555555555'), 'empty event delete'; end $$;
commit;

\echo '14. door staff'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
select code as g_code2 from public.buy_tickets('33333333-3333-3333-3333-333333333333', 1) \gset
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
select public.get_door_code('11111111-1111-1111-1111-111111111111') as door_code \gset
commit;
select set_config('wtv.g_code2', :'g_code2', false), set_config('wtv.door_code', :'door_code', false) \gset
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
do $$ begin
  assert public.get_door_code('11111111-1111-1111-1111-111111111111') = current_setting('wtv.door_code'), 'code is stable';
  assert current_setting('wtv.door_code') ~ '^[A-HJ-NP-Z2-9]{8}$', 'door code format';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
select pg_temp.expect_error($q$select public.get_door_code('11111111-1111-1111-1111-111111111111')$q$, 'Only the host');
select pg_temp.expect_error($q$select * from public.door_team('11111111-1111-1111-1111-111111111111')$q$, 'Only the host');
select pg_temp.expect_error($q$select * from public.event_door_codes$q$, 'permission denied');
select pg_temp.expect_error(format($q$select public.check_in('11111111-1111-1111-1111-111111111111', %L)$q$, current_setting('wtv.g_code2')), 'Only the host or door staff');
select pg_temp.expect_error($q$select public.join_door_team('11111111-1111-1111-1111-111111111111', 'WRONGCODE')$q$, 'wrong or has been reset');
do $$ declare r jsonb; begin
  assert (select count(*) from public.tickets) = 0, 'outsider sees guest list before joining';
  perform public.join_door_team('11111111-1111-1111-1111-111111111111', lower(current_setting('wtv.door_code')));
  assert (select count(*) from public.tickets where event_id = '11111111-1111-1111-1111-111111111111') = 2, 'staff sees guest list';
  assert (select count(*) from public.tickets where event_id = '22222222-2222-2222-2222-222222222222') = 0, 'staff sees other events';
  assert (select count(*) from public.event_staff) = 1, 'staff sees own row';
  r := public.check_in('11111111-1111-1111-1111-111111111111', current_setting('wtv.g_code2'));
  assert r ->> 'status' = 'valid', 'staff scan ' || r::text;
  assert (select scanned_by from public.tickets where code = current_setting('wtv.g_code2')) = '00000000-0000-0000-0000-00000000000c', 'scanned_by';
end $$;
select pg_temp.expect_error(format($q$select public.check_in('22222222-2222-2222-2222-222222222222', %L)$q$, current_setting('wtv.other_code')), 'Only the host or door staff');
-- host sees the team, resets the code, removes the staff member
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
do $$ begin
  assert (select count(*) from public.door_team('11111111-1111-1111-1111-111111111111')) = 1, 'team size';
  assert public.reset_door_code('11111111-1111-1111-1111-111111111111') <> current_setting('wtv.door_code'), 'reset gives a new code';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
select pg_temp.expect_error(format($q$select public.join_door_team('11111111-1111-1111-1111-111111111111', %L)$q$, current_setting('wtv.door_code')), 'wrong or has been reset');
select pg_temp.expect_error($q$select public.remove_door_staff('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-00000000000c')$q$, 'Only the host');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
select public.remove_door_staff('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-00000000000c');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
select pg_temp.expect_error(format($q$select public.check_in('11111111-1111-1111-1111-111111111111', %L)$q$, current_setting('wtv.g_code2')), 'Only the host or door staff');
commit;

\echo '15. cancelling is final and stops the door'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
update public.events set status = 'cancelled' where id = '11111111-1111-1111-1111-111111111111';
select pg_temp.expect_error($q$update public.events set status = 'published' where id = '11111111-1111-1111-1111-111111111111'$q$, 'can''t be reopened');
select pg_temp.expect_error($q$update public.events set title = 'Back on' where id = '11111111-1111-1111-1111-111111111111'$q$, 'no longer be edited');
select pg_temp.expect_error(format($q$select public.check_in('11111111-1111-1111-1111-111111111111', %L)$q$, current_setting('wtv.g_code2')), 'cancelled');
rollback;

\echo '16. boost prices come from boost_options'
begin;
set local role anon;
do $$ begin
  assert (select count(*) from public.boost_options) = 3, 'anon reads boost options';
  assert (select price from public.boost_options where hours = 6) = 80, 'price 6h';
end $$;
select pg_temp.expect_error($q$update public.boost_options set price = 1$q$, 'permission denied');
rollback;
begin;
update public.boost_options set price = 95 where hours = 6;  -- as the owner, like the SQL editor
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
insert into public.events (id, host_name, title, category, starts_at, ends_at, venue_name, latitude, longitude)
values ('66666666-6666-6666-6666-666666666666', 'Host H', 'Boost me', 'Party', now() + interval '1 hour', now() + interval '5 hours', 'x', -26.19, 28.03);
do $$ declare b public.boosts; begin
  b := public.boost_event('66666666-6666-6666-6666-666666666666', 6);
  assert b.price = 95, 'new price used: ' || b.price;
end $$;
rollback;

\echo 'ALL TESTS PASSED'
