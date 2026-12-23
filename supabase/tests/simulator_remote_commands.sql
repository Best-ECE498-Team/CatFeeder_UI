begin;

insert into auth.users (id) values ('32100000-0000-4000-8000-000000000001'), ('32100000-0000-4000-8000-000000000002');
insert into public.feeders (id,owner_id,name,is_development) values ('32100000-0000-4000-8000-000000000003','32100000-0000-4000-8000-000000000001','Remote test',true), ('32100000-0000-4000-8000-000000000007','32100000-0000-4000-8000-000000000001','Non-development test',false);
insert into public.bowls (id,feeder_id,position) values ('32100000-0000-4000-8000-000000000004','32100000-0000-4000-8000-000000000003',1), ('32100000-0000-4000-8000-000000000008','32100000-0000-4000-8000-000000000007',1);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"32100000-0000-4000-8000-000000000001","role":"authenticated"}',true);
insert into public.simulator_feed_requests (id,feeder_id,bowl_id)
values ('32100000-0000-4000-8000-000000000005','32100000-0000-4000-8000-000000000003','32100000-0000-4000-8000-000000000004')
on conflict (id) do nothing;
insert into public.simulator_feed_requests (id,feeder_id,bowl_id)
values ('32100000-0000-4000-8000-000000000005','32100000-0000-4000-8000-000000000003','32100000-0000-4000-8000-000000000004')
on conflict (id) do nothing;
do $$ begin
  begin insert into public.simulator_feed_requests (feeder_id,bowl_id)
    values ('32100000-0000-4000-8000-000000000003','32100000-0000-4000-8000-000000000004');
    raise exception 'A second active manual request was accepted';
  exception when unique_violation then null; end;
  begin update public.simulator_feed_requests set status='completed'; raise exception 'Owner can forge completion';
  exception when insufficient_privilege then null; end;
  begin perform public.claim_simulator_feed('32100000-0000-4000-8000-000000000003'); raise exception 'Owner can claim';
  exception when insufficient_privilege then null; end;
  begin insert into public.simulator_feed_requests (feeder_id,bowl_id) values ('32100000-0000-4000-8000-000000000007','32100000-0000-4000-8000-000000000008'); raise exception 'Physical feeder accepted';
  exception when insufficient_privilege then null; end;
  begin insert into public.feeding_schedules (feeder_id,bowl_id,local_time,execute_remotely) values ('32100000-0000-4000-8000-000000000007','32100000-0000-4000-8000-000000000008','00:00',true); raise exception 'Physical remote schedule accepted';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"sub":"32100000-0000-4000-8000-000000000002","role":"authenticated"}',true);
do $$ begin
  if exists (select 1 from public.simulator_feed_requests) then raise exception 'Non-owner can read request'; end if;
  begin insert into public.simulator_feed_requests (feeder_id,bowl_id) values ('32100000-0000-4000-8000-000000000003','32100000-0000-4000-8000-000000000004'); raise exception 'Non-owner can feed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role service_role;
do $$ begin
  if (select count(*) from public.claim_simulator_feed('32100000-0000-4000-8000-000000000003')) <> 1 then raise exception 'Missing manual claim'; end if;
  if exists (select 1 from public.claim_simulator_feed('32100000-0000-4000-8000-000000000003')) then raise exception 'Manual claim repeated'; end if;
end $$;
update public.simulator_feed_requests set claimed_at=now()-interval '2 minutes' where id='32100000-0000-4000-8000-000000000005';
do $$ begin
  if exists (select 1 from public.claim_simulator_feed('32100000-0000-4000-8000-000000000003')) then raise exception 'Interrupted claim replayed'; end if;
  if (select status from public.simulator_feed_requests where id='32100000-0000-4000-8000-000000000005') <> 'unconfirmed' then raise exception 'Interrupted status not reconciled'; end if;
end $$;
insert into public.feeding_schedules (id,feeder_id,bowl_id,local_time,enabled,execute_remotely,remote_owner,created_at,updated_at)
values ('32100000-0000-4000-8000-000000000006','32100000-0000-4000-8000-000000000003','32100000-0000-4000-8000-000000000004',date_trunc('minute',now() at time zone 'UTC')::time,true,true,'32100000-0000-4000-8000-000000000001',now()-interval '2 minutes',now()-interval '2 minutes');
do $$ begin
  if (select count(*) from public.claim_simulator_feed('32100000-0000-4000-8000-000000000003') where schedule_id='32100000-0000-4000-8000-000000000006') <> 1 then raise exception 'Missing schedule claim'; end if;
  update public.simulator_feed_requests set status='completed' where schedule_id='32100000-0000-4000-8000-000000000006';
  if exists (select 1 from public.claim_simulator_feed('32100000-0000-4000-8000-000000000003')) then raise exception 'Scheduled run repeated'; end if;
end $$;
reset role;

rollback;
