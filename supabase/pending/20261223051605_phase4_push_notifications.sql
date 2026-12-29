create table public.feeder_notification_devices (
    user_id uuid not null references auth.users(id) on delete cascade,
    feeder_id uuid not null references public.feeders(id) on delete cascade,
    installation_id uuid not null,
    expo_token text not null check (expo_token ~ '^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{8,200}\]$'),
    feeding_completed boolean not null default false,
    feeding_failed boolean not null default false,
    temperature_faults boolean not null default false,
    connection_power boolean not null default false,
    primary key (user_id, feeder_id, installation_id),
    unique (user_id, feeder_id, expo_token)
);

alter table public.feeder_notification_devices enable row level security;
revoke all on public.feeder_notification_devices from public, anon, authenticated;
grant select, insert, update, delete on public.feeder_notification_devices to authenticated, service_role;
create policy notification_devices_owner_use on public.feeder_notification_devices
for all to authenticated using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()) and exists (
    select 1 from public.feeders f where f.id = feeder_id and f.owner_id = (select auth.uid())
));

create table pawplate_private.notification_outbox (
    event_id uuid not null,
    kind text not null check (kind in ('feeding_completed','feeding_failed','temperature_faults','connection_power')),
    user_id uuid not null,
    feeder_id uuid not null,
    installation_id uuid not null,
    created_at timestamptz not null default now(),
    primary key (event_id, kind, user_id, feeder_id, installation_id),
    foreign key (user_id, feeder_id, installation_id)
        references public.feeder_notification_devices(user_id, feeder_id, installation_id) on delete cascade
);

create function pawplate_private.queue_feeder_notification() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
    notice text;
    fault text;
    request_owner uuid;
begin
    if tg_table_name = 'simulator_feed_requests' then
        if new.status is not distinct from old.status then return null; end if;
        request_owner := new.requested_by;
        notice := case new.status when 'completed' then 'feeding_completed'
            when 'failed' then 'feeding_failed' when 'unconfirmed' then 'feeding_failed'
            when 'skipped' then 'feeding_failed' when 'expired' then 'feeding_failed' end;
    elsif new.event_type = 'simulator_fault' then
        fault := new.details::jsonb ->> 'fault';
        notice := case when fault in ('communication_lost','power_lost','battery_low','battery_monitor_unavailable')
            then 'connection_power' else 'temperature_faults' end;
    end if;
    if notice is null then return null; end if;
    insert into pawplate_private.notification_outbox (event_id, kind, user_id, feeder_id, installation_id)
    select new.id, notice, d.user_id, d.feeder_id, d.installation_id
    from public.feeder_notification_devices d
    join public.feeders f on f.id = d.feeder_id and f.owner_id = d.user_id
    where d.feeder_id = new.feeder_id and (request_owner is null or d.user_id = request_owner) and case notice
        when 'feeding_completed' then d.feeding_completed when 'feeding_failed' then d.feeding_failed
        when 'temperature_faults' then d.temperature_faults when 'connection_power' then d.connection_power end
    on conflict do nothing;
    return null;
end;
$$;

revoke all on function pawplate_private.queue_feeder_notification() from public, anon, authenticated;
create trigger pawplate_push_feeding after update of status on public.simulator_feed_requests
for each row execute function pawplate_private.queue_feeder_notification();
create trigger pawplate_push_fault after insert on public.feeder_events
for each row when (new.event_type = 'simulator_fault') execute function pawplate_private.queue_feeder_notification();

grant usage on schema pawplate_private to service_role;
grant select, update, delete on pawplate_private.notification_outbox to service_role;

-- Claiming removes the delivery before an external send. An ambiguous send is never replayed.
create function public.claim_pawplate_notifications() returns table (token text, category text)
language sql security invoker set search_path = '' as $$
    with picked as (
        select q.* from pawplate_private.notification_outbox q
        order by q.created_at, q.event_id, q.installation_id
        limit 50 for update skip locked
    ), claimed as (
        delete from pawplate_private.notification_outbox q using picked p
        where (q.event_id, q.kind, q.user_id, q.feeder_id, q.installation_id) =
              (p.event_id, p.kind, p.user_id, p.feeder_id, p.installation_id)
        returning q.*
    )
    select d.expo_token, c.kind
    from claimed c
    join public.feeder_notification_devices d using (user_id, feeder_id, installation_id)
    join public.feeders f on f.id = c.feeder_id and f.owner_id = c.user_id
    where c.created_at > now() - interval '15 minutes' and case c.kind
        when 'feeding_completed' then d.feeding_completed when 'feeding_failed' then d.feeding_failed
        when 'temperature_faults' then d.temperature_faults when 'connection_power' then d.connection_power end;
$$;

revoke all on function public.claim_pawplate_notifications() from public, anon, authenticated;
grant execute on function public.claim_pawplate_notifications() to service_role;
