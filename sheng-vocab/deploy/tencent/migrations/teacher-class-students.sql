-- Teacher-only read models. Never write learning records.
begin;
create or replace function public.rw_teacher_class_students(p_action text,p_cohort text default null,p_student uuid default null,p_library uuid default null,p_page int default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare pupil public.rw_members; result jsonb;
begin
 if not exists(select 1 from public.rw_members where user_id=auth.uid() and role='teacher') or rw_private.in_student_view() then
  raise exception '仅教师可查看班级资料' using errcode='42501';
 end if;
 if p_action='roster' then
  with students as materialized (
   select m.user_id,m.display_name,m.cohort,case when u.email like '%@students.recitewords.invalid' then split_part(u.email,'@',1) else null end account
   from public.rw_members m left join auth.users u on u.id=m.user_id
   where m.role='student' and not m.is_test and coalesce(m.cohort,'待分班')=p_cohort
  ), current_words as materialized (
   select l.id library,rw_private.screen_signature(w) signature
   from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) w
   where exists(select 1 from public.rw_book_screening s join students m on m.user_id=s.student where s.library=l.id and s.decided and not s.familiar)
  ), unknowns as (
   select s.student,count(*) n from public.rw_book_screening s join students m on m.user_id=s.student
   join current_words w on w.library=s.library and w.signature=s.signature where s.decided and not s.familiar group by s.student
  ), passes as (
   select r.student,count(distinct rw_private.mastery_norm(g.words->(r.word_index-1)->>'en')) n
   from public.rw_class_passes r join students s on s.user_id=r.student join public.rw_class_goals g on g.id=r.goal group by r.student
  )
  select coalesce(jsonb_agg(to_jsonb(m)||jsonb_build_object('passed',coalesce(p.n,0),'unknown',coalesce(u.n,0)) order by m.display_name,m.user_id),'[]')
  into result from students m left join unknowns u on u.student=m.user_id left join passes p on p.student=m.user_id;
  return result;
 end if;
 select * into pupil from public.rw_members where user_id=p_student and role='student' and not is_test;
 if not found then raise exception '班级学生不存在';end if;
 if p_action='passes' then
  if p_page is null or p_page<0 or p_page>100000 then raise exception '页码无效';end if;
  with records as materialized (
   select r.goal,r.mode,r.source,(r.passed_at at time zone 'Asia/Shanghai')::date passed_on,r.word_index,g.title,g.library
   from public.rw_class_passes r join public.rw_class_goals g on g.id=r.goal where r.student=p_student
  ), grouped as (
   select goal,library,title,passed_on,mode,source,count(*) count,min(word_index) first,max(word_index) last
   from records group by goal,library,title,passed_on,mode,source
  ), recent as (
   select * from grouped order by passed_on desc,title,goal,mode,source limit 20 offset p_page*20
  )
  select jsonb_build_object('record_count',(select count(*) from grouped),'records',coalesce((select jsonb_agg(to_jsonb(x) order by x.passed_on desc,x.title,x.goal,x.mode,x.source) from recent x),'[]')) into result;
  return result;
 end if;
 if p_action='books' then
  with books as (
   select id,title,book,category,words from public.rw_libraries l where
    exists(select 1 from public.rw_book_screening s where s.student=p_student and s.library=l.id and s.decided)
    or exists(select 1 from public.rw_bookshelf b where b.student=p_student and b.library=l.id)
    or exists(select 1 from rw_private.self_vocab_tests t where t.student=p_student and t.library=l.id)
    or exists(select 1 from public.rw_pinned_tasks p where p.library=l.id and p.kind='screening' and p.active
      and (p.recipient is null or p.recipient=p_student) and (p.cohort is null or p.cohort=pupil.cohort) and p.starts_on<=(now() at time zone 'Asia/Shanghai')::date
      and (p.ends_on is null or p.ends_on>=(now() at time zone 'Asia/Shanghai')::date))
  )
  select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'title',l.title,'book',l.book,'category',l.category,'word_count',jsonb_array_length(l.words),'known',c.known,'unknown',c.unknown) order by l.title,l.id),'[]')
  into result from books l cross join lateral (
   select count(*) filter(where s.decided and s.familiar) known,count(*) filter(where s.decided and not s.familiar) unknown
   from jsonb_array_elements(l.words) w left join public.rw_book_screening s on s.student=p_student and s.library=l.id and s.signature=rw_private.screen_signature(w)
  ) c;
  return result;
 end if;
 if p_action='words' then
  select jsonb_build_object('id',l.id,'title',l.title,'student',pupil.display_name,'words',
   coalesce((select jsonb_agg(jsonb_build_object('n',n,'en',w->>'en','zh',w->>'zh','pos',w->>'pos',
    'phonetic',coalesce(w->>'phonetic',w->>'source_phonetic'),'forms',w->'forms','status',case when not coalesce(s.decided,false) then '待筛选' when s.familiar then '熟悉' else '不熟悉' end) order by n)
    from jsonb_array_elements(l.words) with ordinality e(w,n) left join public.rw_book_screening s on s.student=p_student and s.library=l.id and s.signature=rw_private.screen_signature(w)),'[]'))
  into result from public.rw_libraries l where l.id=p_library;
  if result is null then raise exception '词书不存在';end if;
  return result;
 end if;
 raise exception '无效操作';
end $$;
revoke all on function public.rw_teacher_class_students(text,text,uuid,uuid,int) from public,anon;
grant execute on function public.rw_teacher_class_students(text,text,uuid,uuid,int) to authenticated;
-- Existing auth trigger: optional cohort comes only from trusted admin app metadata.
-- Creating user + member + class assignment is atomic.
create or replace function public.rw_enroll_created_student() returns trigger language plpgsql security definer set search_path='' as $$
declare g text:=nullif(new.raw_app_meta_data->>'rw_student_cohort','');
begin
 if new.raw_app_meta_data ? 'rw_student_name' then
  if g is not null and g not in ('七年级青云班','七年级强化班','八年级青云班','八年级强化班','九年级强化班','MySelf') and not exists(select 1 from public.rw_members where role='student' and not is_test and cohort=g) then
   raise exception '班级不存在';
  end if;
  insert into public.rw_members(user_id,role,display_name,cohort) values(new.id,'student',left(new.raw_app_meta_data->>'rw_student_name',30),g) on conflict (user_id) do nothing;
 end if;
 return new;
end $$;
notify pgrst,'reload schema';
commit;
