-- Requires a disposable database or explicit hosted approval. Exercise RLS without a feed or delivery.
begin;
set local lock_timeout = '2s';
set local statement_timeout = '10s';

do $$
declare
    a constant uuid := '41300000-0000-4000-8000-000000000001';
    b constant uuid := '41300000-0000-4000-8000-000000000002';
    f1 constant uuid := '41300000-0000-4000-8000-000000000003';
    f2 constant uuid := '41300000-0000-4000-8000-000000000004';
    f3 constant uuid := '41300000-0000-4000-8000-000000000005';
    status_id uuid;
    actor uuid;
    expected uuid[];
    selected uuid;
begin
    insert into auth.users (id) values (a), (b);
    insert into public.feeders (id, owner_id, name, is_development)
    values (f1,a,'First',true), (f2,a,'Second',true), (f3,b,'Third',true);
    insert into public.bowls (feeder_id, position) values (f1,1), (f2,2), (f3,3);
    insert into public.food_detections
        (feeder_id, bowl_id, success, captured_at, food_class, confidence, uncertain, food_present, display_name)
    select feeder_id, id, true, now(), 'empty_bowl', 'high', false, false, 'Empty'
    from public.bowls where feeder_id in (f1,f2,f3);
    insert into public.feeder_events (feeder_id, event_type, status, occurred_at, details)
    values (f2, 'simulator_status', 'info', now() - interval '2 seconds',
        '{"fault_monitor":{"observed":true,"active":["overheat","overheat"]}}')
    returning id into strict status_id;
    update public.feeder_events set occurred_at=now() where id=status_id;

    foreach actor in array array[a,b] loop
        expected := case when actor=a then array[f1,f2] else array[f3] end;
        set local role authenticated;
        perform set_config('request.jwt.claims', json_build_object('sub',actor,'role','authenticated')::text, true);
        if auth.uid() is distinct from actor or
           (select array_agg(id order by id) from public.feeders) is distinct from expected then
            raise exception 'Wrong assigned feeders';
        end if;
        insert into public.feeding_schedules (feeder_id,bowl_id,local_time,enabled,execute_remotely,remote_owner)
        select feeder_id,id,'12:00',false,true,actor from public.bowls where feeder_id=any(expected);
        foreach selected in array expected loop
            if (select count(*) from public.bowls where feeder_id=selected) <> 1 or
               (select count(*) from public.food_detections where feeder_id=selected) <> 1 or
               (select count(*) from public.feeding_schedules where feeder_id=selected and not enabled) <> 1 or
               (select count(*) from public.feeder_events where feeder_id=selected and event_type='schedule_change') <> 1 or
               (select count(*) from public.feeder_events where feeder_id=selected and event_type='simulator_fault')
                    <> (case when selected=f2 then 1 else 0 end) then
                raise exception 'Selected feeder history or schedule mismatch';
            end if;
        end loop;
        reset role;
    end loop;

    foreach actor in array array[a,b] loop
        expected := case when actor=a then array[f3] else array[f1,f2] end;
        set local role authenticated;
        perform set_config('request.jwt.claims', json_build_object('sub',actor,'role','authenticated')::text, true);
        if exists (select from public.bowls where feeder_id=any(expected)) or
           exists (select from public.food_detections where feeder_id=any(expected)) or
           exists (select from public.feeding_schedules where feeder_id=any(expected)) or
           exists (select from public.feeder_events where feeder_id=any(expected)) then
            raise exception 'Cross-account data visible';
        end if;
        update public.feeding_schedules set local_time='13:00' where feeder_id=any(expected);
        if found then raise exception 'Cross-account edit succeeded'; end if;
        delete from public.feeding_schedules where feeder_id=any(expected);
        if found then raise exception 'Cross-account delete succeeded'; end if;
        reset role;
    end loop;

    update public.feeders set owner_id=a where id=f3;
    set local role authenticated;
    perform set_config('request.jwt.claims', json_build_object('sub',b,'role','authenticated')::text, true);
    if exists (select from public.feeders) or exists (select from public.bowls) or
       exists (select from public.food_detections) or exists (select from public.feeding_schedules) or
       exists (select from public.feeder_events) then
        raise exception 'Unassigned former owner retained access';
    end if;
    reset role;
    if exists (select from public.simulator_feed_requests where feeder_id in (f1,f2,f3)) or
       (select count(*) from public.feeding_schedules where feeder_id in (f1,f2,f3) and not enabled) <> 3 then
        raise exception 'Disabled schedule invariant failed';
    end if;
end $$;
rollback;
