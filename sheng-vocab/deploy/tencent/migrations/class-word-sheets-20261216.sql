-- Teacher-only, one consistent snapshot per class and scope. No student writes.
-- Rollback: drop function public.rw_class_word_sheets(text,text);
begin;
create or replace function public.rw_class_word_sheets(p_cohort text,p_scope text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare mon date:=date_trunc('week',now() at time zone 'Asia/Shanghai')::date; result jsonb;
begin
 if not exists(select from public.rw_members where user_id=auth.uid() and role='teacher')
    or rw_private.in_student_view() then
  raise exception '仅教师可下载班级生词单' using errcode='42501';
 end if;
 if p_scope is null or p_scope not in ('week','all') or nullif(trim(p_cohort),'') is null
 then raise exception '请选择班级和范围'; end if;
 with roster as materialized (
  select user_id,display_name from public.rw_members where role='student' and not is_test
   and coalesce(cohort,'待分班')=p_cohort and rw_private.in_class(user_id)
 ), chosen as (
  select r.student,unnest(r.words[1:r.size]) sig from rw_private.pool_runs r
  join roster m on m.user_id=r.student where p_scope='week' and r.wk=mon and r.part>=4
 ), marked as materialized (
  select s.student,s.library,s.signature from public.rw_book_screening s
  join roster m on m.user_id=s.student where p_scope='all' and s.decided and not s.familiar
 ), books as materialized (
  select l.id,l.category,l.title,i,w,rw_private.screen_signature(w) sig
  from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) with ordinality e(w,i)
  where p_scope='all' and l.id in(select library from marked)
    and nullif(trim(w->>'en'),'') is not null and nullif(trim(w->>'zh'),'') is not null
 ), unique_unknown as (
  select distinct on(s.student,b.sig) s.student,b.w,b.title,b.i
  from marked s join books b on s.library=b.id and s.signature=b.sig
  order by s.student,b.sig,(b.category='writing') desc,b.id,b.i
 ), selected as (
  select w.student,w.card, w.seq::bigint n from rw_private.pool_words w
  join roster m on m.user_id=w.student
  where p_scope='week' and w.wk=mon and (w.required or exists(
   select from chosen c where c.student=w.student and c.sig=w.sig))
  union all
  select student,w,row_number() over(partition by student order by title,i,w->>'en') from unique_unknown
 ), lists as (
  select student,jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
   'n',n,'en',card->>'en','zh',card->>'zh','pos',card->>'pos',
   'phonetic',coalesce(nullif(card->>'phonetic',''),card->>'source_phonetic'),'forms',card->'forms'
  )) order by n) words from selected group by student
 )
 select jsonb_build_object('week',mon,'end',mon+6,'scope',p_scope,'cohort',p_cohort,'students',
 coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',m.display_name,'words',coalesce(l.words,'[]'::jsonb))
 order by m.display_name,m.user_id),'[]'::jsonb)) into result from roster m left join lists l on l.student=m.user_id;
 return result;
end $$;
revoke all on function public.rw_class_word_sheets(text,text) from public,anon;
grant execute on function public.rw_class_word_sheets(text,text) to authenticated;
notify pgrst,'reload schema';
commit;
