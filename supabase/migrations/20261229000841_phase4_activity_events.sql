set local lock_timeout = '2s';
do $guard$
begin
    if to_regnamespace('pawplate_private') is not null or current_user <> 'postgres'
       or not exists (select 1 from pg_class c where c.oid='public.feeder_events'::regclass and c.relowner=current_user::regrole and not c.relforcerowsecurity)
       or not has_table_privilege('service_role','public.feeder_events','INSERT')
       or has_table_privilege('authenticated','public.feeder_events','INSERT')
       or has_table_privilege('anon','public.feeder_events','INSERT')
    then raise exception 'Activity migration prerequisites changed';
    end if;
end
$guard$;
-- Keep activity writes server-side. Existing feeder-event read policies still apply.
create schema if not exists pawplate_private;
revoke all on schema pawplate_private from public, anon, authenticated;

create function pawplate_private.log_remote_schedule() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
    item public.feeding_schedules%rowtype;
    change text;
begin
    if tg_op = 'DELETE' then item := old; change := 'deleted';
    else item := new; change := 'created';
    end if;
    if not item.execute_remotely then return null; end if;
    if tg_op = 'UPDATE' then
        if (new.bowl_id, new.local_time, new.timezone, new.recurring_days, new.enabled, new.execute_remotely)
           is not distinct from (old.bowl_id, old.local_time, old.timezone, old.recurring_days, old.enabled, old.execute_remotely) then
            return null;
        end if;
        change := case when new.enabled is distinct from old.enabled then
            case when new.enabled then 'enabled' else 'disabled' end
            else 'updated' end;
    end if;
    insert into public.feeder_events (feeder_id, bowl_id, event_type, status, occurred_at, details)
    values (item.feeder_id, item.bowl_id, 'schedule_change', 'info', statement_timestamp(),
        jsonb_build_object('action', change, 'schedule_id', item.id, 'local_time', item.local_time, 'timezone', item.timezone)::text);
    return null;
end;
$$;

revoke all on function pawplate_private.log_remote_schedule() from public, anon, authenticated;
create trigger pawplate_remote_schedule_history after insert or update or delete on public.feeding_schedules
for each row execute function pawplate_private.log_remote_schedule();

create function pawplate_private.log_simulator_fault() returns trigger
language plpgsql set search_path = '' as $$
declare
    current_faults jsonb;
    previous_faults jsonb;
    monitor jsonb;
begin
    if tg_op = 'UPDATE' and old.occurred_at >= new.occurred_at then return null; end if;
    begin
        monitor := new.details::jsonb -> 'fault_monitor';
        if monitor -> 'observed' is distinct from 'true'::jsonb then return null; end if;
        current_faults := monitor -> 'active';
        if tg_op = 'UPDATE' then previous_faults := old.details::jsonb #> '{fault_monitor,active}'; end if;
    exception when invalid_text_representation then
        return null;
    end;
    if jsonb_typeof(current_faults) is distinct from 'array' then return null; end if;
    if jsonb_typeof(previous_faults) is distinct from 'array' then previous_faults := '[]'::jsonb; end if;
    insert into public.feeder_events (feeder_id, event_type, status, occurred_at, details)
    select new.feeder_id, 'simulator_fault', 'warning', new.occurred_at, jsonb_build_object('fault', fault)::text
    from (select distinct jsonb_array_elements_text(current_faults) as fault) as faults
    where fault in ('communication_lost','thermal_telemetry_lost','actuator_jammed','sensor_missing',
        'overheat','heat_failed','power_lost','battery_low','battery_monitor_unavailable')
      and not (previous_faults ? fault);
    return null;
end;
$$;

revoke all on function pawplate_private.log_simulator_fault() from public, anon, authenticated;
create trigger pawplate_simulator_fault_history after insert or update on public.feeder_events
for each row when (new.event_type = 'simulator_status') execute function pawplate_private.log_simulator_fault();
