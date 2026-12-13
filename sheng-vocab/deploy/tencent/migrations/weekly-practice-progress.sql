-- Read-only vocabulary workload and completion, deduplicated by signature across weekly tasks.
begin;
create or replace function rw_private.planned_cycle_queue(r rw_private.cycle_runs) returns jsonb
language plpgsql stable set search_path='' as $$
declare b rw_private.personal_batches; prior rw_private.cycle_runs; pb rw_private.personal_batches; qs jsonb; scope int[];
begin
 if r.queue is not null then return r.queue;end if;
 select * into b from rw_private.personal_batches where run=r.id;
 if not found then return rw_private.cycle_queue(r);end if;
 if b.handbook_plan and r.stage in (4,5) then
  select * into prior from rw_private.cycle_runs z where z.student=r.student and z.lib=r.lib and z.anchor=r.anchor and z.stage=r.stage-4;
  if prior.id is not null then
   if prior.queue is not null then return (select coalesce(jsonb_agg(w),'[]') from jsonb_array_elements(prior.queue)w where w->>'phase'='学习');end if;
   select * into pb from rw_private.personal_batches where run=prior.id;
   if pb.run is not null then scope:=pb.indices;end if;
  end if;
 end if;
 scope:=coalesce(scope,b.indices);
 -- Do not fabricate a denominator while required screening is unfinished.
 if (b.handbook_plan or b.screen_first) and exists(
  select from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) with ordinality e(w,n)
  where l.id=r.lib and not exists(select from public.rw_book_screening s where s.student=r.student and s.library=r.lib and s.signature=rw_private.screen_signature(w) and s.decided)
 ) then return null;end if;
 with entries as materialized (
  select w,n,rw_private.screen_signature(w) sig,coalesce(s.decided and s.familiar,false) familiar
  from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) with ordinality e(w,n)
  left join public.rw_book_screening s on s.student=r.student and s.library=r.lib and s.signature=rw_private.screen_signature(w)
  where l.id=r.lib and n=any(scope)
 ), picked as (
  select *,row_number() over(partition by familiar order by md5(r.id::text||n::text)) rank,count(*) over(partition by familiar) qty,
    row_number() over(partition by familiar order by length(w->>'en') desc,md5(r.id::text||sig)) difficulty
  from entries
 )
 select coalesce(jsonb_agg(w||jsonb_build_object('sig',sig)),'[]') into qs from picked
 where (b.handbook_plan and (not familiar or (b.review and r.stage not in (4,5) and rank<=ceil(qty*.25))))
 or (not b.handbook_plan and (b.review or not familiar or difficulty<=20));
 return qs;
end $$;
revoke all on function rw_private.planned_cycle_queue(rw_private.cycle_runs) from public,anon,authenticated;

create or replace function rw_private.book_first_goals(student_id uuid, today date) returns jsonb language sql stable set search_path='' as $$
with runs as materialized (
 select r.*,date_trunc('week',r.day::timestamp)::date wk, rw_private.planned_cycle_queue(r) planned_queue
 from rw_private.cycle_runs r
 where not exists(select from rw_private.retired_assignment a where a.id=r.id::text) and r.student=student_id
 and r.day between date_trunc('week',today::timestamp)::date and today+7
 and not exists(select from rw_private.cycle_status s where s.student=student_id and s.lib=r.lib and exists(select from rw_private.cycle_runs exam where exam.student=student_id and exam.lib=r.lib and exam.stage=3 and exam.finished and exam.hits=jsonb_array_length(exam.queue) and exam.hits>0 and exam.anchor<r.anchor))
), class_items as materialized (
 select i.id,i.due_date as day,date_trunc('week',i.due_date::timestamp)::date wk,
 coalesce(g.library,g.id) lib,g.title,g.words,t.kind,i.start_index,i.end_index,g.library source_lib
 from public.rw_weekly_items i join public.rw_weekly_targets t on t.id=i.target
 join public.rw_class_goals g on g.id=t.goal join public.rw_members m on m.user_id=student_id and m.cohort=t.cohort
 where t.kind in ('vocabulary','review','test') and i.due_date between date_trunc('week',today::timestamp)::date and today+7
 and not exists(select from rw_private.retired_assignment a where a.id=i.id::text)
), class_slots as materialized (
 select i.wk,i.lib,i.id,w::jsonb word,rw_private.screen_signature(w) sig,c.item is not null done
 from class_items i cross join lateral jsonb_array_elements(i.words) with ordinality e(w,n)
 left join public.rw_book_screening s on s.student=student_id and s.library=i.source_lib and s.signature=rw_private.screen_signature(w)
 left join public.rw_weekly_checks c on c.student=student_id and c.item=i.id and c.word_index=n
 where n between i.start_index and i.end_index and (i.kind='test' or not coalesce(s.decided and s.familiar,false))
), all_slots as (
 select r.wk,r.lib,r.id,coalesce(nullif(w->>'sig',''),rw_private.screen_signature(w)) sig,
 r.finished or (r.queue is not null and n<=r.cursor) done
 from runs r cross join lateral jsonb_array_elements(r.planned_queue) with ordinality e(w,n)
 union all select i.wk,i.lib,i.id,i.sig,i.done from class_slots i
), by_word as (
 select wk,lib,sig,bool_and(done) completed from all_slots group by wk,lib,sig
), word_totals as (
 select wk,lib,count(*) total,count(*) filter(where completed) completed from by_word group by wk,lib
), task_goals as (
 select r.wk,r.lib,l.title,r.id,r.day,r.stage,least(jsonb_array_length(l.words),r.wl+r.pl) legacy_total,r.finished complete,r.planned_queue is null pending
 from runs r join public.rw_libraries l on l.id=r.lib
 union all
 select i.wk,i.lib,i.title,i.id,i.day,0,jsonb_array_length(i.words),not exists(select from class_slots s where s.id=i.id and not s.done),false
 from class_items i
), goals as (
 select wk,lib,min(title) title,max(legacy_total) total,array_agg(id order by day,stage) tasks,bool_and(complete) complete,bool_or(pending) pending,count(*) task_total,count(*) filter(where complete) task_done
 from task_goals group by wk,lib
), first_answers as (
 select distinct on (r.wk,r.lib,a.sig) r.wk,r.lib,a.sig,a.ok from runs r join rw_private.cycle_answers a on a.run=r.id order by r.wk,r.lib,a.sig,a.at,a.id
)
select coalesce(jsonb_agg(jsonb_build_object('book_goal',true,'week',g.wk,'library',g.lib,'title',g.title,'total',g.total,'tasks',g.tasks,'complete',g.complete,
 'correct',(select count(*) from first_answers f where f.wk=g.wk and f.lib=g.lib and f.ok),
 'practice_total',coalesce(w.total,0),'practice_done',coalesce(w.completed,0),'practice_pending',g.pending,'task_total',g.task_total,'task_done',g.task_done)
 order by g.wk,g.title),'[]') from goals g left join word_totals w using(wk,lib)
$$;
revoke all on function rw_private.book_first_goals(uuid,date) from public,anon,authenticated;

-- The compact weekly count uses the same task-history records used by the teacher.
create or replace function rw_private.week_task_counts(student_id uuid,today date) returns jsonb language sql stable set search_path='' as $$
with dates as(select date_trunc('week',today::timestamp)::date wk),
 rows as (
 select distinct on (x->>'id') x from dates d cross join lateral jsonb_array_elements(public.rw_task_history(student_id,d.wk,d.wk+6,null))x
 where not coalesce((x->>'archived')::bool,false)
 and not exists(select from rw_private.retired_assignment a where a.id=x->>'id')
 and (not coalesce((x->>'pin')::bool,false) or exists(select from public.rw_pinned_tasks p where p.id::text=x->>'id' and p.active))
 and (x->>'kind' is distinct from 'oral' or (x->>'date')::date between d.wk and d.wk+6)
 order by x->>'id'
)
select jsonb_build_object('book_goal',true,'week_summary',true,'week',(select wk from dates),'task_total',count(*),'task_done',count(*) filter(where coalesce((x->>'complete')::bool,false) or (((x->>'total')::int>0 or coalesce((x->>'skipped')::int,0)>0) and (x->>'done')::int>=(x->>'total')::int))) from rows
$$;
revoke all on function rw_private.week_task_counts(uuid,date) from public,anon,authenticated;

-- Only the requested new UI receives the summary marker; old clients remain compatible.
do $$declare s text:=pg_get_functiondef('public.rw_form_cards(text,jsonb)'::regprocedure);a text:='if p->>''book_goals''=''true'' then added:=added||rw_private.book_first_goals(u,d);end if;';b text;begin
 b:=a||'if p->>''progress_v2''=''true'' then added:=added||jsonb_build_array(rw_private.week_task_counts(u,d));end if;';
 if strpos(s,b)=0 then if strpos(s,a)=0 then raise exception 'Unexpected book goals entry';end if;execute replace(s,a,b);end if;
end$$;
commit;
