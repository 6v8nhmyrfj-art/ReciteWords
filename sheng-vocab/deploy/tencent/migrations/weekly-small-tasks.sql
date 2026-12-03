begin;
create or replace function rw_private.weekly_small_tasks(u uuid,a date,b date) returns setof jsonb language sql stable set search_path='' as $$
select jsonb_build_object('id',f.id,'kind','form','date',f.day,'title',f.title,'total',jsonb_array_length(f.questions),'done',(select count(distinct idx) from rw_private.form_attempts where task=f.id and student=u and ok))
from rw_private.form_tasks f join public.rw_members m on m.user_id=u and m.cohort=f.cohort
where f.day between a and b and not exists(select 1 from rw_private.cycle_books cb cross join generate_series(0,2)n where f.id=md5('writing-topic1-dec2:'||cb.cohort||':'||n)::uuid)
union all select jsonb_build_object('id',z.id,'date',z.day,'kind','form','cycle',true,'title',(case when z.mode='writing' then '作文话题1默写' else '完形词汇' end)||' · '||(case when z.stage=3 then '每周测试' else '第'||(z.stage+1)||'天' end),'done',case when z.finished then greatest(1,jsonb_array_length(z.queue)) else z.cursor end,'total',greatest(1,coalesce(jsonb_array_length(z.queue),1)),'planned',z.queue is null) from rw_private.cycle_runs z where z.student=u and z.day between a and b and not exists(select 1 from rw_private.cycle_status s where s.student=u and s.lib=z.lib and exists(select 1 from rw_private.cycle_runs exam where exam.student=u and exam.lib=z.lib and exam.stage=3 and exam.finished and exam.hits=jsonb_array_length(exam.queue) and exam.hits>0 and exam.anchor<z.anchor))
$$;
revoke all on function rw_private.weekly_small_tasks(uuid,date,date) from public,anon,authenticated;
do $patch$ declare src text:=pg_get_functiondef('rw_private.teacher_weekly()'::regprocedure); begin
if position($new$coalesce(t.rows,'[]'::jsonb)||coalesce((select jsonb_agg(x) from rw_private.weekly_small_tasks(m.user_id,wk,wk+6)x),'[]'::jsonb)$new$ in src)=0 then
if position($old$coalesce(t.rows,'[]'::jsonb)$old$ in src)=0 then raise exception 'Unexpected function definition'; end if;
execute replace(src,$old$coalesce(t.rows,'[]'::jsonb)$old$,$new$coalesce(t.rows,'[]'::jsonb)||coalesce((select jsonb_agg(x) from rw_private.weekly_small_tasks(m.user_id,wk,wk+6)x),'[]'::jsonb)$new$);
end if; end $patch$;
do $patch$ declare src text:=pg_get_functiondef('public.rw_task_history(uuid,date,date,text)'::regprocedure); begin
if position($new$ union all select x from rw_private.weekly_small_tasks(p_student,coalesce(p_start,'-infinity'),coalesce(p_end,'infinity'))x
 ) select jsonb_agg(r order by$new$ in src)=0 then
if position($old$ ) select jsonb_agg(r order by$old$ in src)=0 then raise exception 'Unexpected function definition'; end if;
execute replace(src,$old$ ) select jsonb_agg(r order by$old$,$new$ union all select x from rw_private.weekly_small_tasks(p_student,coalesce(p_start,'-infinity'),coalesce(p_end,'infinity'))x
 ) select jsonb_agg(r order by$new$);
end if; end $patch$;
do $patch$ declare src text:=pg_get_functiondef('public.rw_task_history(uuid,date,date,text)'::regprocedure); begin
if position($new$ union all
 select a.at,jsonb_build_object('word',f.questions->a.idx->>'target','answer',a.answer,'at',a.at,'status',case when a.ok then '答对' else '答错' end)
 from rw_private.form_attempts a join rw_private.form_tasks f on f.id=a.task where a.student=p_student and a.task::text=p_key
 union all
 select a.at,jsonb_build_object('word',z.queue->a.idx->>'en','at',a.at,'status',case when a.ok then '答对' else '答错' end)
 from rw_private.cycle_answers a join rw_private.cycle_runs z on z.id=a.run where z.student=p_student and z.id::text=p_key
 ) records;$new$ in src)=0 then
if position($old$ ) records;$old$ in src)=0 then raise exception 'Unexpected function definition'; end if;
execute replace(src,$old$ ) records;$old$,$new$ union all
 select a.at,jsonb_build_object('word',f.questions->a.idx->>'target','answer',a.answer,'at',a.at,'status',case when a.ok then '答对' else '答错' end)
 from rw_private.form_attempts a join rw_private.form_tasks f on f.id=a.task where a.student=p_student and a.task::text=p_key
 union all
 select a.at,jsonb_build_object('word',z.queue->a.idx->>'en','at',a.at,'status',case when a.ok then '答对' else '答错' end)
 from rw_private.cycle_answers a join rw_private.cycle_runs z on z.id=a.run where z.student=p_student and z.id::text=p_key
 ) records;$new$);
end if; end $patch$;
commit;
