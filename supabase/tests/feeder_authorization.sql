begin;

do $$
declare
    resource record;
begin
    for resource in
        select oid, relname, relrowsecurity from pg_class
        where relnamespace = 'public'::regnamespace
          and relname in ('profiles', 'feeders', 'bowls', 'food_detections', 'feeder_events',
                          'feeding_schedules', 'simulator_feed_requests')
    loop
        if not resource.relrowsecurity
            or has_any_column_privilege('anon', resource.oid, 'SELECT, INSERT, UPDATE, REFERENCES')
            or has_table_privilege('anon', resource.oid, 'DELETE, TRUNCATE') then
            raise exception 'Anonymous authorization check failed for %', resource.relname;
        end if;
    end loop;
    if has_function_privilege('anon', 'public.claim_simulator_feed(uuid)', 'EXECUTE')
        or has_function_privilege('authenticated', 'public.claim_simulator_feed(uuid)', 'EXECUTE')
        or not has_function_privilege('service_role', 'public.claim_simulator_feed(uuid)', 'EXECUTE') then
        raise exception 'Worker claim privileges are incorrect';
    end if;
end $$;

insert into auth.users (id) values ('34000000-0000-4000-8000-000000000001'), ('34000000-0000-4000-8000-000000000002');
insert into public.feeders (id, owner_id, name, is_development)
values ('34000000-0000-4000-8000-000000000003', '34000000-0000-4000-8000-000000000001', 'Authorization fixture', true);
insert into public.bowls (id, feeder_id, position)
values ('34000000-0000-4000-8000-000000000004', '34000000-0000-4000-8000-000000000003', 1);
insert into public.feeder_events (feeder_id, event_type, status, occurred_at)
values ('34000000-0000-4000-8000-000000000003', 'authorization_fixture', 'info', now());
insert into public.food_detections (feeder_id, bowl_id, success, captured_at, food_class, confidence, uncertain, food_present, notes, display_name)
values ('34000000-0000-4000-8000-000000000003', '34000000-0000-4000-8000-000000000004',
        true, now(), 'empty_bowl', 'high', false, false, '', 'Empty');
insert into public.feeding_schedules (feeder_id, bowl_id, local_time, enabled, execute_remotely, remote_owner, updated_at)
values ('34000000-0000-4000-8000-000000000003', '34000000-0000-4000-8000-000000000004',
        date_trunc('minute', now() at time zone 'UTC')::time, true, true,
        '34000000-0000-4000-8000-000000000001', now() - interval '2 minutes');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"34000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
insert into public.simulator_feed_requests (id, feeder_id, bowl_id)
values ('34000000-0000-4000-8000-000000000005', '34000000-0000-4000-8000-000000000003', '34000000-0000-4000-8000-000000000004');
do $$
declare
    feeder constant uuid := '34000000-0000-4000-8000-000000000003';
begin
    if not exists (select 1 from public.feeders where id=feeder)
        or not exists (select 1 from public.bowls where feeder_id=feeder)
        or not exists (select 1 from public.feeder_events where feeder_id=feeder)
        or not exists (select 1 from public.food_detections where feeder_id=feeder) then
        raise exception 'Owner telemetry is unavailable';
    end if;
    begin
        update public.feeders set owner_id='34000000-0000-4000-8000-000000000002' where id=feeder;
        raise exception 'Client could change feeder ownership';
    exception when insufficient_privilege then null;
    end;
end $$;

select set_config('request.jwt.claims', '{"sub":"34000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
do $$
declare
    feeder constant uuid := '34000000-0000-4000-8000-000000000003';
begin
    if exists (select 1 from public.feeders where id=feeder)
        or exists (select 1 from public.bowls where feeder_id=feeder)
        or exists (select 1 from public.feeder_events where feeder_id=feeder)
        or exists (select 1 from public.food_detections where feeder_id=feeder)
        or exists (select 1 from public.feeding_schedules where feeder_id=feeder)
        or exists (select 1 from public.simulator_feed_requests where feeder_id=feeder) then
        raise exception 'Non-owner could read feeder data';
    end if;
    update public.feeding_schedules set enabled=false where feeder_id=feeder;
    if found then raise exception 'Non-owner could edit a schedule'; end if;
end $$;

reset role;
update public.feeders set owner_id='34000000-0000-4000-8000-000000000002'
where id='34000000-0000-4000-8000-000000000003';
set local role service_role;
do $$ begin
    if exists (select 1 from public.claim_simulator_feed('34000000-0000-4000-8000-000000000003')) then
        raise exception 'A former owner command or schedule was claimed';
    end if;
    if (select status from public.simulator_feed_requests where id='34000000-0000-4000-8000-000000000005') <> 'expired' then
        raise exception 'Former owner request did not expire';
    end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"34000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
do $$ begin
    if exists (select 1 from public.feeders where id='34000000-0000-4000-8000-000000000003') then
        raise exception 'Former owner retained feeder access';
    end if;
end $$;
reset role;
rollback;
