-- Display-only dictation. Rollback: drop function public.rw_teacher_dictation(uuid,text,uuid);
begin;
create function public.rw_teacher_dictation(p_library uuid,p_cohort text,p_student uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not exists(select from public.rw_members where user_id=auth.uid() and role='teacher')
    or rw_private.in_student_view() then raise exception '仅教师可出题' using errcode='42501'; end if;
 with pupils as materialized (
  select user_id from public.rw_members where role='student' and coalesce(cohort,'待分班')=p_cohort
   and (p_student is null or user_id=p_student)
   and ((not is_test and rw_private.in_class(user_id)) or (is_test and test_active and p_student=user_id))
 ), items as materialized (
  select n,w,rw_private.screen_signature(w) sig from public.rw_libraries l
   cross join lateral jsonb_array_elements(l.words) with ordinality e(w,n)
   where l.id=p_library and l.category='writing'
 ), related as (
  select id from public.rw_libraries where category='writing'
   and coalesce(words->0->>'source_library',id::text)=(select coalesce(words->0->>'source_library',id::text) from public.rw_libraries where id=p_library)
 ), latest as (
  select distinct on(s.student,s.signature) s.signature,s.familiar
  from public.rw_book_screening s join pupils p on p.user_id=s.student join related r on s.library=r.id
  where s.decided order by s.student,s.signature,s.updated_at desc,(s.library=p_library) desc
 ), attempts as (
  select distinct on(a.student,lower(trim(a.word))) lower(trim(a.word)) term,a.correct
  from public.rw_answers a join pupils p on p.user_id=a.student
  order by a.student,lower(trim(a.word)),a.at desc,a.id desc
 )
 select jsonb_agg(jsonb_build_object('en',w->>'en','zh',w->>'zh','kind',w->>'kind',
  'topics',(select jsonb_agg(distinct src->>'topic') from jsonb_array_elements(w->'sources') src where src->>'topic' is not null),
  'unknown',sig in (select signature from latest where not familiar),
  'wrong',lower(trim(w->>'en')) in (select term from attempts where not correct)) order by n)
 into result from items where exists(select from pupils);
 if result is null then raise exception '班级、学生或词书不可用，请刷新后重试';end if;
 return result;
end $$;
revoke all on function public.rw_teacher_dictation(uuid,text,uuid) from public,anon;
grant execute on function public.rw_teacher_dictation(uuid,text,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
