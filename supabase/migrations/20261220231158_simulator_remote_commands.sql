alter table public.feeding_schedules add column execute_remotely boolean not null default false,
    add column remote_owner uuid;

grant insert (execute_remotely, remote_owner), update (execute_remotely, remote_owner) on public.feeding_schedules to authenticated;

create policy schedule_remote_development_insert on public.feeding_schedules
as restrictive for insert to authenticated
with check (not execute_remotely or exists (
    select 1 from public.feeders f where f.id = feeder_id and f.is_development and f.owner_id = remote_owner
));
create policy schedule_remote_development_update on public.feeding_schedules
as restrictive for update to authenticated using (true)
with check (not execute_remotely or exists (
    select 1 from public.feeders f where f.id = feeder_id and f.is_development and f.owner_id = remote_owner
));
create unique index remote_schedule_slot on public.feeding_schedules (feeder_id, bowl_id, local_time, timezone)
where execute_remotely;

create table public.simulator_feed_requests (
    id uuid primary key default gen_random_uuid(),
    feeder_id uuid not null references public.feeders(id) on delete restrict,
    bowl_id uuid not null,
    requested_by uuid not null default auth.uid(),
    schedule_id uuid,
    schedule_day date,
    status text not null default 'pending'
        check (status in ('pending', 'running', 'completed', 'skipped', 'failed', 'unconfirmed', 'expired')),
    detail text,
    created_at timestamptz not null default now(),
    expires_at timestamptz not null default now() + interval '2 minutes',
    claimed_at timestamptz,
    finished_at timestamptz,
    foreign key (feeder_id, bowl_id) references public.bowls(feeder_id, id) on delete restrict,
    check ((schedule_id is null) = (schedule_day is null)),
    unique (schedule_id, schedule_day)
);
create index simulator_feed_requests_feeder_created on public.simulator_feed_requests (feeder_id, created_at);
create unique index simulator_feed_requests_active_manual on public.simulator_feed_requests (feeder_id)
where schedule_id is null and status in ('pending', 'running');

alter table public.simulator_feed_requests enable row level security;
revoke all on public.simulator_feed_requests from public, anon, authenticated;
grant select, insert (id, feeder_id, bowl_id, requested_by) on public.simulator_feed_requests to authenticated;
grant select, insert, update, delete on public.simulator_feed_requests to service_role;

create policy simulator_requests_owner_read on public.simulator_feed_requests
for select to authenticated using (
    requested_by = (select auth.uid()) and exists (
        select 1 from public.feeders f where f.id = feeder_id and f.owner_id = (select auth.uid())
    )
);
create policy simulator_requests_owner_insert on public.simulator_feed_requests
for insert to authenticated with check (
    requested_by = (select auth.uid()) and exists (
        select 1 from public.feeders f where f.id = feeder_id and f.owner_id = (select auth.uid()) and f.is_development
    )
);

create function public.claim_simulator_feed(target_feeder uuid)
returns setof public.simulator_feed_requests
language plpgsql security invoker set search_path = ''
as $$
declare
    owner uuid;
    tick timestamptz := statement_timestamp();
begin
    select f.owner_id into owner from public.feeders f
    where f.id = target_feeder and f.is_development for update;
    if not found then return; end if;

    update public.simulator_feed_requests r
    set status = 'unconfirmed', detail = 'The simulator did not confirm the outcome. The request will not run again.',
        finished_at = tick
    where r.feeder_id = target_feeder and r.status = 'running' and r.claimed_at <= tick - interval '1 minute';

    update public.simulator_feed_requests r
    set status = 'expired', detail = 'The request expired or the feeder changed owners.', finished_at = tick
    where r.feeder_id = target_feeder and r.status = 'pending' and (r.expires_at <= tick or r.requested_by <> owner);

    insert into public.simulator_feed_requests
        (feeder_id, bowl_id, requested_by, schedule_id, schedule_day, expires_at)
    select s.feeder_id, s.bowl_id, owner, s.id, local_tick.value::date, date_trunc('minute', tick) + interval '1 minute'
    from public.feeding_schedules s
    cross join lateral (select tick at time zone s.timezone as value) local_tick
    where s.feeder_id = target_feeder and s.execute_remotely and s.enabled and s.remote_owner = owner
        and s.updated_at <= date_trunc('minute', tick)
        and extract(isodow from local_tick.value) = any (s.recurring_days)
        and date_trunc('minute', local_tick.value)::time = s.local_time
    on conflict (schedule_id, schedule_day) do nothing;

    if exists (select 1 from public.simulator_feed_requests r where r.feeder_id = target_feeder and r.status = 'running') then
        return;
    end if;

    return query
    update public.simulator_feed_requests r
    set status = 'running', claimed_at = tick, detail = 'Accepted by the simulator.'
    where r.id = (
        select pending.id from public.simulator_feed_requests pending
        where pending.feeder_id = target_feeder and pending.status = 'pending' and pending.requested_by = owner
            and (pending.schedule_id is null or exists (
                select 1 from public.feeding_schedules s where s.id = pending.schedule_id
                    and s.feeder_id = pending.feeder_id and s.bowl_id = pending.bowl_id
                    and s.enabled and s.execute_remotely and s.remote_owner = owner and s.updated_at <= pending.created_at
            ))
        order by pending.created_at, pending.id limit 1
    )
    returning r.*;
end;
$$;
revoke all on function public.claim_simulator_feed(uuid) from public, anon, authenticated;
grant execute on function public.claim_simulator_feed(uuid) to service_role;
