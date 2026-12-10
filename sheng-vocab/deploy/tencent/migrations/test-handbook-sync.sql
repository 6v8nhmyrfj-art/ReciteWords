begin;
-- Class-wide assignments already include the test member through its cohort.
-- Personal handbook schedules need a separate, empty plan for that member.
create or replace function rw_private.sync_test_handbooks(p_week date) returns int
language plpgsql security definer set search_path='' as $$
declare plan record; pin_id uuid; inserted_count int; synced int:=0;
begin
 p_week:=date_trunc('week',p_week::timestamp)::date;
 perform pg_advisory_xact_lock(hashtextextended('sync-test-handbooks:'||p_week,0));
 for plan in
  with candidates as (
   select m.cohort,r.student,r.lib,r.anchor
   from rw_private.cycle_runs r join rw_private.personal_batches b on b.run=r.id and b.handbook_plan
   join public.rw_members m on m.user_id=r.student and m.role='student' and not m.is_test
   where r.anchor between p_week and p_week+6
    and not exists(select from rw_private.retired_assignment a where a.id=r.id::text)
   group by m.cohort,r.student,r.lib,r.anchor
   having count(distinct r.stage)=6
  ), representative as (
   select distinct on(c.cohort,c.lib) c.* from candidates c
   join rw_private.cycle_runs r on r.student=c.student and r.lib=c.lib and r.anchor=c.anchor and r.stage=0
   join rw_private.personal_batches b on b.run=r.id join public.rw_pinned_tasks p on p.id=b.pin and p.active
   order by c.cohort,c.lib,c.anchor,c.student
  )
  select r.*,m.user_id test_student,p.title pin_title,p.instructions,p.starts_on,p.ends_on,p.created_by
  from representative r join public.rw_members m on m.cohort=r.cohort and m.role='student' and m.is_test and m.test_active
  join rw_private.cycle_runs source on source.student=r.student and source.lib=r.lib and source.anchor=r.anchor and source.stage=0
  join rw_private.personal_batches b on b.run=source.id join public.rw_pinned_tasks p on p.id=b.pin
  where not exists(select from rw_private.cycle_runs old join rw_private.personal_batches ob on ob.run=old.id and ob.handbook_plan
   where old.student=m.user_id and old.lib=r.lib and old.anchor between p_week and p_week+6)
 loop
  pin_id:=md5('test-handbook:'||plan.test_student||':'||plan.lib||':'||p_week)::uuid;
  insert into public.rw_pinned_tasks(id,recipient,title,instructions,cohort,kind,library,starts_on,ends_on,created_by)
  values(pin_id,plan.test_student,plan.pin_title,plan.instructions,plan.cohort,'screening',plan.lib,plan.starts_on,plan.ends_on,plan.created_by)
  on conflict(id) do nothing;
  with source as materialized (
   select r.*,b.title,b.indices,b.review,b.screen_first,b.pin
   from rw_private.cycle_runs r join rw_private.personal_batches b on b.run=r.id and b.handbook_plan
   where r.student=plan.student and r.lib=plan.lib and r.anchor=plan.anchor
  ), copied as (
   insert into rw_private.cycle_runs(id,student,lib,mode,anchor,stage,day,wl,pl)
   select md5('test-handbook:'||plan.test_student||':'||plan.lib||':'||p_week||':'||stage)::uuid,plan.test_student,lib,mode,anchor,stage,day,wl,pl
   from source returning id,stage
  )
  insert into rw_private.personal_batches(run,title,indices,review,pin,screen_first,handbook_plan)
  select c.id,s.title,s.indices,s.review,case when s.pin is not null then pin_id end,s.screen_first,true from copied c join source s using(stage);
  get diagnostics inserted_count=row_count;
  if inserted_count<>6 then raise exception 'Incomplete test schedule for %',plan.cohort;end if;
  synced:=synced+1;
 end loop;
 return synced;
end $$;
revoke all on function rw_private.sync_test_handbooks(date) from public,anon,authenticated;

create or replace function rw_private.sync_test_after_publication() returns trigger
language plpgsql security definer set search_path='' as $$
declare w date;
begin
 -- Only real student publications trigger copying. The copied rows cannot recurse.
 for w in select distinct date_trunc('week',r.anchor::timestamp)::date
  from added a join rw_private.cycle_runs r on r.id=a.run
  join public.rw_members m on m.user_id=r.student and not m.is_test
  where a.handbook_plan
 loop
  perform rw_private.sync_test_handbooks(w);
 end loop;
 return null;
end $$;
revoke all on function rw_private.sync_test_after_publication() from public,anon,authenticated;
drop trigger if exists sync_test_after_publication on rw_private.personal_batches;
create trigger sync_test_after_publication after insert on rw_private.personal_batches
 referencing new table as added for each statement execute function rw_private.sync_test_after_publication();

-- A newly activated test account also receives the current week's plan.
create or replace function rw_private.sync_test_after_activation() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.is_test and new.test_active then
  if tg_op='INSERT' then
   perform rw_private.sync_test_handbooks((now() at time zone 'Asia/Shanghai')::date);
  elsif new.cohort is distinct from old.cohort or not old.is_test or not old.test_active then
   perform rw_private.sync_test_handbooks((now() at time zone 'Asia/Shanghai')::date);
  end if;
 end if;
 return new;
end $$;
revoke all on function rw_private.sync_test_after_activation() from public,anon,authenticated;
drop trigger if exists sync_test_after_activation on public.rw_members;
create trigger sync_test_after_activation after insert or update of is_test,test_active,cohort on public.rw_members
 for each row execute function rw_private.sync_test_after_activation();

do $$declare s text:=pg_get_functiondef('rw_private.assign_next_handbook(uuid,uuid)'::regprocedure);begin
 if strpos(s,'and (not is_test or test_active)')=0 then
  if strpos(s,'and not is_test;')=0 then raise exception 'Unexpected automatic handbook guard';end if;
  execute replace(s,'and not is_test;','and (not is_test or test_active);');
 end if;
end $$;
select rw_private.sync_test_handbooks((now() at time zone 'Asia/Shanghai')::date) as synchronized_book_plans;
commit;
