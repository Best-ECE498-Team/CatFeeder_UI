begin;

insert into auth.users (id) values ('44000000-0000-4000-8000-000000000001'), ('44000000-0000-4000-8000-000000000002');
insert into public.feeders (id, owner_id, name, is_development)
values ('44000000-0000-4000-8000-000000000003', '44000000-0000-4000-8000-000000000001', 'Phase 4 fixture', true);
insert into public.bowls (id, feeder_id, position)
values ('44000000-0000-4000-8000-000000000004', '44000000-0000-4000-8000-000000000003', 1);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"44000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
insert into public.feeder_notification_devices
    (user_id, feeder_id, installation_id, expo_token, feeding_completed, temperature_faults)
values ('44000000-0000-4000-8000-000000000001', '44000000-0000-4000-8000-000000000003',
    '44000000-0000-4000-8000-000000000006', 'ExpoPushToken[test_fixture_token]', true, true);
insert into public.feeding_schedules (id, feeder_id, bowl_id, local_time, enabled, execute_remotely, remote_owner)
values ('44000000-0000-4000-8000-000000000007', '44000000-0000-4000-8000-000000000003',
    '44000000-0000-4000-8000-000000000004', '12:00', false, true, '44000000-0000-4000-8000-000000000001');
update public.feeding_schedules set enabled=true where id='44000000-0000-4000-8000-000000000007';
update public.feeding_schedules set enabled=true where id='44000000-0000-4000-8000-000000000007';
delete from public.feeding_schedules where id='44000000-0000-4000-8000-000000000007';

select set_config('request.jwt.claims', '{"sub":"44000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
do $$ begin
    if exists (select 1 from public.feeder_notification_devices where feeder_id='44000000-0000-4000-8000-000000000003') then
        raise exception 'Non-owner read a device token';
    end if;
    begin
        insert into public.feeder_notification_devices (user_id, feeder_id, installation_id, expo_token)
        values ('44000000-0000-4000-8000-000000000002', '44000000-0000-4000-8000-000000000003',
            '44000000-0000-4000-8000-000000000009', 'ExpoPushToken[other_fixture_token]');
        raise exception 'Non-owner registered a device for the feeder';
    exception when insufficient_privilege then null;
    end;
    if has_function_privilege('authenticated','public.claim_pawplate_notifications()','EXECUTE') then
        raise exception 'Client can claim notifications';
    end if;
end $$;
reset role;

insert into public.simulator_feed_requests (id, feeder_id, bowl_id, requested_by)
values ('44000000-0000-4000-8000-000000000005', '44000000-0000-4000-8000-000000000003',
    '44000000-0000-4000-8000-000000000004', '44000000-0000-4000-8000-000000000001');
update public.simulator_feed_requests set status='completed' where id='44000000-0000-4000-8000-000000000005';
update public.simulator_feed_requests set status='completed' where id='44000000-0000-4000-8000-000000000005';
insert into public.feeder_events (id, feeder_id, event_type, status, occurred_at, details)
values ('44000000-0000-4000-8000-000000000008', '44000000-0000-4000-8000-000000000003', 'simulator_status',
    'info', now(), '{"fault_monitor":{"observed":true,"active":["overheat","overheat","battery_low"]}}');
update public.feeder_events set occurred_at=occurred_at + interval '5 seconds'
where id='44000000-0000-4000-8000-000000000008';
do $$ begin
    if (select count(*) from public.feeder_events where feeder_id='44000000-0000-4000-8000-000000000003'
        and event_type='schedule_change') <> 3 then raise exception 'Unexpected schedule audit count'; end if;
    if (select count(*) from public.feeder_events where feeder_id='44000000-0000-4000-8000-000000000003'
        and event_type='simulator_fault') <> 2 then raise exception 'Repeated snapshots duplicated a fault'; end if;
end $$;

set local role service_role;
do $$ declare
    categories text[];
begin
    select array_agg(category order by category) into categories from public.claim_pawplate_notifications();
    if categories is distinct from array['feeding_completed','temperature_faults']::text[] then
        raise exception 'Unexpected outcomes, preferences, or duplicate push records';
    end if;
    if exists(select 1 from public.claim_pawplate_notifications()) then raise exception 'Claimed pushes were replayed'; end if;
end $$;
reset role;

-- A former owner's feed may expire after reassignment, but its outcome is private to that owner.
insert into public.simulator_feed_requests (id, feeder_id, bowl_id, requested_by)
values ('44000000-0000-4000-8000-000000000010', '44000000-0000-4000-8000-000000000003',
    '44000000-0000-4000-8000-000000000004', '44000000-0000-4000-8000-000000000001');
update public.feeders set owner_id='44000000-0000-4000-8000-000000000002'
where id='44000000-0000-4000-8000-000000000003';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"44000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
insert into public.feeder_notification_devices (user_id, feeder_id, installation_id, expo_token, feeding_failed)
values ('44000000-0000-4000-8000-000000000002', '44000000-0000-4000-8000-000000000003',
    '44000000-0000-4000-8000-000000000009', 'ExpoPushToken[other_fixture_token]', true);
reset role;
update public.simulator_feed_requests set status='expired' where id='44000000-0000-4000-8000-000000000010';
set local role service_role;
do $$ begin
    if exists(select 1 from public.claim_pawplate_notifications()) then
        raise exception 'Former owner feed outcome was queued after reassignment';
    end if;
end $$;
reset role;
rollback;
