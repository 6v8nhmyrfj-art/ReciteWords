-- A teacher-requested restart keeps old results available by original pin.
-- No student data here. Only an operator can register an explicit restart.
begin;
set local lock_timeout='5s';
create table if not exists rw_private.handbook_restarts (
 previous_pin uuid primary key references public.rw_pinned_tasks(id),
 new_base uuid not null references public.rw_pinned_tasks(id),
 student uuid not null references public.rw_members(user_id),
 first_day date not null,
 records jsonb not null check(jsonb_typeof(records)='array'),
 created_at timestamptz not null default now()
);
create index if not exists handbook_restarts_base on rw_private.handbook_restarts(new_base,student);
alter table rw_private.handbook_restarts enable row level security;
revoke all on rw_private.handbook_restarts from public,anon,authenticated;

do $patch$
declare def text;
begin
 def:=pg_get_functiondef('public.rw_task_history(uuid,date,date,text)'::regprocedure);
 if strpos(def,'rw_private.handbook_restarts')=0 then
  if strpos(def,'if p_key is not null then')=0 or strpos(def,'仅教师可查看')=0 then raise exception 'Unexpected history contract'; end if;
  execute replace(def,'if p_key is not null then',$insert$if p_key is not null then
 select h.records into result from rw_private.handbook_restarts h
 where h.student=p_student and h.previous_pin::text=p_key;
 if found then return result;end if;$insert$);
 end if;
 def:=pg_get_functiondef('rw_private.assign_next_handbook(uuid,uuid)'::regprocedure);
 if strpos(def,'rw_private.handbook_restarts')=0 then
  if strpos(def,'rw_private.in_class(user_id)')=0 or strpos(def,'rw_private.handbook_screen_path')=0 then
   raise exception 'Require active enrollment and handbook series threshold migrations';
  end if;
  def:=replace(def,'published_any boolean:=false;', 'restart_day date; run_day date; id_prefix text; published_any boolean:=false;');
  def:=replace(def,'for next_book in select', $insert$select h.first_day into restart_day from rw_private.handbook_restarts h
 where h.new_base=base.id and h.student=p_student limit 1;
 run_day:=greatest(today,restart_day);
 id_prefix:=case when restart_day is null then 'auto-handbook-series:' else 'redo-handbook:'||base.id||':' end;
 for next_book in select$insert$);
  def:=replace(def,'where r.student=p_student and r.lib=p.lib and b.handbook_plan',
    'where r.student=p_student and r.lib=p.lib and b.handbook_plan
    and (restart_day is null or not exists(select from rw_private.retired_assignment z where z.id=r.id::text))');
  def:=replace(def,$old$md5('auto-handbook-series:'||p_student$old$,'md5(id_prefix||p_student');
  def:=replace(def,'today,today+6,base.created_by','today,run_day+6,base.created_by');
  def:=replace(def,'today,stage,today+day_offset','run_day,stage,run_day+day_offset');
  if regexp_count(def,'md5[(]id_prefix')<>2 or strpos(def,'run_day,stage,run_day+day_offset')=0 or
    strpos(def,'restart_day is null or not exists')=0 or strpos(def,'run_day+6,base.created_by')=0 then raise exception 'Unexpected publication contract';end if;
  -- A reissued follow-up may overlap an older test-only pin for that book.
  -- Keep the old inbox through yesterday without affecting any real assignments.
  if strpos(def,'published_any:=true;')=0 then raise exception 'Unexpected publication footer';end if;
  def:=replace(def,'published_any:=true;',$insert$if restart_day is not null and not member.is_test then
   update public.rw_pinned_tasks old_pin set ends_on=today-1,revision=old_pin.revision+1,updated_at=now()
   from public.rw_members tst
   where tst.user_id=old_pin.recipient and tst.is_test and tst.test_active and tst.cohort=member.cohort
    and old_pin.library=next_book.lib and old_pin.kind='screening' and old_pin.active
    and old_pin.starts_on<today and old_pin.ends_on>=today
    and exists(select from rw_private.cycle_runs r join rw_private.personal_batches b on b.run=r.id
     where b.pin=old_pin.id and b.handbook_plan and r.student=tst.user_id and r.anchor<date_trunc('week',run_day::timestamp)::date)
    and exists(select from public.rw_pinned_tasks new_pin
     where new_pin.id=md5('test-handbook:'||tst.user_id||':'||next_book.lib||':'||date_trunc('week',run_day::timestamp)::date)::uuid
      and new_pin.recipient=tst.user_id and new_pin.active and new_pin.starts_on=today and new_pin.ends_on>=old_pin.ends_on);
  end if;
  published_any:=true;$insert$);
  execute def;
 end if;
end $patch$;
commit;
