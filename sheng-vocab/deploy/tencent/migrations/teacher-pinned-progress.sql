begin;
-- Read-only, one batched request; no completion flags copied into live records.
create or replace function public.rw_teacher_pinned() returns jsonb
language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'Asia/Shanghai')::date; result jsonb;
begin
 if not exists(select 1 from public.rw_members where user_id=auth.uid() and role='teacher') then
  raise exception '仅教师可查看置顶任务进度' using errcode='42501';
 end if;
 with pins as materialized (
  select p.*,l.title library_title,l.words from public.rw_pinned_tasks p
  left join public.rw_libraries l on l.id=p.library
  where p.active and p.starts_on<=today and (p.ends_on is null or p.ends_on>=today)
 ), entries as materialized (
  select p.id,x.ordinality,rw_private.screen_signature(x.value) signature
  from pins p cross join lateral jsonb_array_elements(p.words) with ordinality x
  where p.kind='screening'
 ), students as materialized (
  select user_id,cohort from public.rw_members where role='student' and not is_test
 ), progress as (
  select m.user_id,p.id,p.title,p.kind,p.library_title,p.instructions,
   case when p.kind='screening' then sc.total when p.kind='weekly' then wk.total end total,
   case when p.kind='screening' then sc.done when p.kind='weekly' then wk.done end done
  from students m join pins p on p.cohort is null or p.cohort=m.cohort
  left join lateral (
   select count(*) total,count(*) filter(where s.decided) done from entries e
   left join public.rw_book_screening s on s.student=m.user_id and s.library=p.library and s.signature=e.signature
   where e.id=p.id
  ) sc on p.kind='screening'
  left join lateral (
   select count(*) total,count(*) filter(where (v->>'total')::int=(v->>'done')::int and ((v->>'total')::int>0 or (v->>'skipped')::int>0)) done
   from public.rw_weekly_items i
   cross join lateral (select rw_private.screen_item(i.id,m.user_id) v) stat
   where i.target=p.target
  ) wk on p.kind='weekly'
 ), grouped as (
  select user_id,jsonb_agg(jsonb_build_object('id',id,'title',title,'kind',kind,
   'library_title',library_title,'instructions',instructions,'total',total,'done',done,
   'complete',coalesce(total>0 and done>=total,false)) order by id) tasks
  from progress group by user_id
 ) select jsonb_build_object('today',today,'students',coalesce(jsonb_agg(
  jsonb_build_object('id',m.user_id,'tasks',coalesce(g.tasks,'[]'::jsonb)) order by m.user_id),'[]'::jsonb))
 into result from students m left join grouped g on g.user_id=m.user_id;
 return result;
end $$;
revoke all on function public.rw_teacher_pinned() from public,anon;
grant execute on function public.rw_teacher_pinned() to authenticated;
notify pgrst,'reload schema';
commit;
