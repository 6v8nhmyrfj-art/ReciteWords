-- Tencent. Enrollment is independent of authentication, study data and book access.
begin;
set local lock_timeout = '5s';
create table if not exists rw_private.student_pauses (
 id uuid primary key default gen_random_uuid(),
 student uuid not null references public.rw_members(user_id) on delete cascade,
 cohort text, paused_on date not null,
 archive_on date generated always as ((paused_on + interval '1 month')::date) stored,
 paused_by uuid not null, resumed_at timestamptz, resumed_by uuid
);
create unique index if not exists student_pause_open on rw_private.student_pauses(student) where resumed_at is null;
alter table rw_private.student_pauses enable row level security;
revoke all on rw_private.student_pauses from public,anon,authenticated;
create or replace function rw_private.in_class(s uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select not exists(select from rw_private.student_pauses where student=s and resumed_at is null)
$$;
revoke all on function rw_private.in_class(uuid) from public,anon,authenticated;

-- Only teacher rosters / aggregates and new automatic assignments. Preserve direct
-- history, individual tasks, reading lists, practice and student preview.
do $patch$
declare a record; f regprocedure; olddef text; def text;
begin
 for a in select * from (values
 ('public.rw_dashboard',3),('public.rw_test_roster',1),('public.rw_test_configure',3),
 ('public.rw_teacher_pinned',1),('public.rw_today_checkin',1),
 ('public.rw_teacher_class_students',1),('public.rw_teacher_speech_trial',2),
 ('public.rw_form_cards_original',2),('rw_private.class_progress',1),
 ('rw_private.teacher_weekly',3),('rw_private.classroom',3),
 ('rw_private.schedule_cycles',1),('rw_private.assign_next_handbook',1),
 ('rw_private.ensure_screen_review_tasks',1),('rw_private.sync_test_handbooks',1),
 ('rw_private.sync_test_after_publication',1),('rw_private.weekly',1)
 ) t(fn,expected) loop
  select p.oid::regprocedure,pg_get_functiondef(p.oid) into strict f,olddef
   from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname||'.'||p.proname=a.fn and p.prosecdef;
  def:=olddef;
  if position('rw_private.in_class(' in def)=0 then
   if a.fn in ('public.rw_teacher_speech_trial','rw_private.schedule_cycles','rw_private.assign_next_handbook','rw_private.ensure_screen_review_tasks') then
    def:=replace(def,'(not is_test or test_active)','(not is_test or test_active) and rw_private.in_class(user_id)');
    def:=replace(def,'(not m.is_test or m.test_active)','(not m.is_test or m.test_active) and rw_private.in_class(m.user_id)');
    def:=replace(def,'(not s.is_test or s.test_active)','(not s.is_test or s.test_active) and rw_private.in_class(s.user_id)');
   else
    if a.fn<>'public.rw_teacher_class_students' then
     def:=replace(def,'not is_test','not is_test and rw_private.in_class(user_id)');
    end if;
    def:=regexp_replace(def,'not (rm|m|s|r)[.]is_test',E'not \\1.is_test and rw_private.in_class(\\1.user_id)','g');
   end if;
  end if;
  if regexp_count(def,'rw_private[.]in_class[(]')<>a.expected then raise exception 'Unexpected roster definition %',f;end if;
  if def<>olddef then execute def;end if;
 end loop;
end $patch$;

-- Moving an existing personal screening to its student's new class is not a
-- publication. Preserve its existing review runs, mirror history and answers.
do $patch$
declare def text;
begin
 def:=pg_get_functiondef('rw_private.screen_review_on_publish()'::regprocedure);
 if position('-- personal pin transfer' in def)=0 then
  if position('if tg_op=''UPDATE'' then' in def)=0 then raise exception 'Unexpected pin trigger';end if;
  execute replace(def,'if tg_op=''UPDATE'' then',$insert$if tg_op='UPDATE' then
  -- personal pin transfer
  if new.recipient is not null and old.cohort is distinct from new.cohort
    and (to_jsonb(old)-'cohort'-'updated_at'-'revision')=(to_jsonb(new)-'cohort'-'updated_at'-'revision')
    and exists(select from public.rw_members where user_id=new.recipient and cohort=new.cohort and role='student' and not is_test)
  then return null;end if;$insert$);
 end if;
end $patch$;

create or replace function public.rw_move_student(p_student uuid,p_cohort text) returns void
language plpgsql security definer set search_path='' as $$
declare prior text;
begin
 if not exists(select from public.rw_members where user_id=auth.uid() and role='teacher')
   or rw_private.in_student_view() or p_cohort is null or
   (p_cohort not in ('七年级青云班','七年级强化班','八年级青云班','八年级强化班','九年级强化班','MySelf')
     and not exists(select from public.rw_members where cohort=p_cohort and role='student' and not is_test))
 then raise exception 'invalid assignment';end if;
 select cohort into prior from public.rw_members where user_id=p_student and role='student' and not is_test for update;
 if not found or not rw_private.in_class(p_student) then raise exception '请先确认学生在课状态';end if;
 if prior is not distinct from p_cohort then return;end if;
 update public.rw_members set cohort=p_cohort where user_id=p_student;
 update public.rw_pinned_tasks set cohort=p_cohort,revision=revision+1,updated_at=now()
 where recipient=p_student and cohort=prior and active and (ends_on is null or ends_on>=(now() at time zone 'Asia/Shanghai')::date);
 perform rw_private.sync_test_handbooks((now() at time zone 'Asia/Shanghai')::date);
end $$;

create or replace function public.rw_enrollment(p_action text default 'list',p_student uuid default null,p_pause uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare teacher uuid:=auth.uid(); today date:=(now() at time zone 'Asia/Shanghai')::date; grp text;
begin
 if not exists(select from public.rw_members where user_id=teacher and role='teacher') or rw_private.in_student_view()
 then raise exception '仅教师可管理在课状态' using errcode='42501';end if;
 if p_action='list' then
  return (select coalesce(jsonb_agg(jsonb_build_object('user_id',m.user_id,'display_name',m.display_name,
   'cohort',p.cohort,'pause_id',p.id,'paused_on',p.paused_on,'archive_on',p.archive_on,
   'status',case when today>=p.archive_on then 'archived' else 'paused' end)
   order by p.paused_on desc,m.display_name),'[]') from rw_private.student_pauses p
   join public.rw_members m on m.user_id=p.student where p.resumed_at is null and m.role='student' and not m.is_test);
 end if;
 select cohort into grp from public.rw_members where user_id=p_student and role='student' and not is_test for update;
 if not found then raise exception '请选择在课或停课的真实学生';end if;
 if p_action='pause' then
  insert into rw_private.student_pauses(student,cohort,paused_on,paused_by) values(p_student,grp,today,teacher)
   on conflict(student) where resumed_at is null do nothing;
 elsif p_action='resume' then
  update rw_private.student_pauses set resumed_at=now(),resumed_by=teacher
   where student=p_student and id=p_pause and resumed_at is null and cohort is not distinct from grp;
  if not found then raise exception '学生状态已变更，请刷新后重试';end if;
  perform rw_private.sync_test_handbooks(today);
 else raise exception '未知操作';end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.rw_enrollment(text,uuid,uuid),public.rw_move_student(uuid,text) from public,anon;
grant execute on function public.rw_enrollment(text,uuid,uuid),public.rw_move_student(uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
