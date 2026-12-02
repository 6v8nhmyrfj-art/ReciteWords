begin;
create or replace function public.rw_task_history(p_student uuid,p_start date default null,p_end date default null,p_key text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare grp text; result jsonb;
begin
 if not exists(select 1 from public.rw_members where user_id=auth.uid() and role='teacher') then raise exception '仅教师可查看' using errcode='42501'; end if;
 select cohort into grp from public.rw_members where user_id=p_student and role='student';
 if not found then raise exception '学生不存在'; end if;
 if p_key is not null then
 select jsonb_agg(rec order by at nulls last) into result from (
 select e.created_at at,jsonb_build_object('word',a->'word'->>'en','answer',a->>'response','status',case when (a->>'correct')::boolean then '答对' else '答错' end,'at',e.created_at) rec
 from public.rw_class_sessions s join public.rw_class_events e on e.session=s.id cross join lateral jsonb_array_elements(e.result->'results') a
 where s.student=p_student and s.weekly_item::text=p_key
 union all
 select c.passed_at,jsonb_build_object('word',g.words->(c.word_index-1)->>'en','status','已记入过关','at',c.passed_at)
 from public.rw_weekly_checks c join public.rw_weekly_items i on i.id=c.item join public.rw_weekly_targets t on t.id=i.target join public.rw_class_goals g on g.id=t.goal where c.student=p_student and i.id::text=p_key
 union all
 select s.updated_at,jsonb_build_object('word',w->>'en','status',case when s.familiar then '确认认识' else '不认识' end,'at',s.updated_at)
 from public.rw_pinned_tasks p join public.rw_libraries l on l.id=p.library cross join lateral jsonb_array_elements(l.words) w join public.rw_book_screening s on s.signature=rw_private.screen_signature(w) and s.library=l.id and s.student=p_student
 where p.id::text=p_key and p.kind='screening' and s.decided and (p.cohort is null or p.cohort=grp)
 union all
 select (a->>'at')::timestamptz,jsonb_build_object('word','第 '||(a->>'round')||' 轮','status',(a->>'correct')||' / '||(a->>'total')||' 题答对','at',a->>'at')
 from public.rw_daily_oral o cross join lateral jsonb_array_elements(o.passed_rounds)a where o.student=p_student and 'oral:'||o.day=p_key
 union all
 select null,jsonb_build_object('word','本轮第 '||n||' 题','answer',a->>'text','status',case when (a->>'correct')::boolean then '答对' else '答错' end)
 from public.rw_daily_oral o cross join lateral jsonb_array_elements(o.answers) with ordinality arr(a,n) where o.student=p_student and 'oral:'||o.day=p_key
 ) records;
 else
 with items as materialized (
 select i.*,t.cohort,t.goal,t.kind,g.title from public.rw_weekly_items i join public.rw_weekly_targets t on t.id=i.target join public.rw_class_goals g on g.id=t.goal
 where (t.cohort=grp or exists(select 1 from public.rw_weekly_checks c where c.item=i.id and c.student=p_student)) and i.due_date between coalesce(p_start,'-infinity') and coalesce(p_end,'infinity')
 ), goal_entries as materialized (
  select g.id,x.idx,(x.word->>'en') ~ '\s' phrase
  from public.rw_class_goals g cross join lateral jsonb_array_elements(g.words) with ordinality x(word,idx)
  where g.id in (select goal from items)
 ), day_entries as (
  select distinct i.cohort,i.due_date,i.goal,x.idx,x.phrase
  from items i join goal_entries x on x.id=i.goal and x.idx between i.start_index and i.end_index where i.kind<>'test'
 ), days as (
  select cohort,due_date,case when greatest(count(*) filter(where phrase),count(*) filter(where not phrase))>=4 then 3 else 1 end rounds
  from day_entries where not exists(select 1 from rw_private.withdrawn_oral_weeks w where due_date between w.week_start and w.week_start+6) group by cohort,due_date
 ),  rows as (
 select jsonb_build_object('id',i.id,'date',i.due_date,'title',i.title,'kind',i.kind,'start',i.start_index,'end',i.end_index,'at',(select max(passed_at) from public.rw_weekly_checks c where c.student=p_student and c.item=i.id))||rw_private.screen_item(i.id,p_student) r from items i
 union all
 select jsonb_build_object('id','oral:'||d.day,'date',d.day,'kind','oral','done',coalesce(o.round,0),'total',coalesce(nullif(jsonb_array_length(o.questions),0),d.rounds),'at',o.passed_rounds->-1->>'at') from
 (select due_date as day,max(rounds) rounds from days where cohort=grp group by due_date union select day,null from public.rw_daily_oral where student=p_student and day between coalesce(p_start,'-infinity') and coalesce(p_end,'infinity') and not exists(select 1 from days where due_date=day and cohort=grp)) d left join public.rw_daily_oral o on o.student=p_student and o.day=d.day
 union all
 select jsonb_build_object('id',p.id,'date',p.starts_on,'title',p.title,'kind',p.kind,'pin',true)||rw_private.pin_progress(p.id,p_student)
 from public.rw_pinned_tasks p where (p.cohort=grp or p.cohort is null) and p.starts_on<=coalesce(p_end,'infinity') and coalesce(p.ends_on,case when not p.active then (p.updated_at at time zone 'Asia/Shanghai')::date end,'infinity')>=coalesce(p_start,'-infinity')
 and (p.kind<>'weekly' or not exists(select 1 from items where target=p.target))
 ) select jsonb_agg(r order by (r->>'pin') desc nulls last,r->>'date' desc,r->>'id') into result from rows;
 end if;
 return coalesce(result,'[]');
end $$;
revoke all on function public.rw_task_history(uuid,date,date,text) from public,anon;
grant execute on function public.rw_task_history(uuid,date,date,text) to authenticated;
notify pgrst,'reload schema';
commit;
