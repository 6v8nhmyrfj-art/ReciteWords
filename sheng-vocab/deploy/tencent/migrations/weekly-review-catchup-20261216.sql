-- One-time 2026-12-16 catch-up. Never recreate an existing or retired weekly plan.
begin;
set local lock_timeout='5s';
select pg_advisory_xact_lock(hashtextextended('weekly-review:2026-12-14',0));
do $$begin
 if (now() at time zone 'Asia/Shanghai')::date<>date '2026-12-16' then raise exception 'Only for 2026-12-16';end if;
end$$;
create temporary table missing_week on commit drop as
 select m.user_id,m.cohort from public.rw_members m
 where not m.is_test and m.role='student' and rw_private.in_class(m.user_id) and m.cohort<>'MySelf'
 and not exists(select from rw_private.cycle_runs r where r.student=m.user_id and r.anchor='2026-12-14')
 and (select sum(unknown_count) from rw_private.series_status(m.user_id))>=150;
create temporary table due_review on commit drop as
with eligible as materialized (
 select m.user_id,m.cohort,s.lib from missing_week m cross join lateral rw_private.series_status(m.user_id) s where s.unknown_count>0
), entries as materialized (
 select m.*,l.title,e.w,e.i,rw_private.screen_signature(e.w) sig from eligible m join public.rw_libraries l on l.id=m.lib
 cross join lateral jsonb_array_elements(l.words) with ordinality e(w,i)
), words as (
 select e.user_id,e.cohort,e.lib,e.title,e.w,e.i::int as idx,e.sig,
 row_number() over(partition by e.user_id,e.lib order by e.i) as rn,count(*) over(partition by e.user_id,e.lib) as cnt
 from entries e join public.rw_book_screening b on b.student=e.user_id and b.library=e.lib and b.signature=e.sig and b.decided and not b.familiar
), grouped as (
 select user_id,cohort,lib,title,stage,array_agg(idx order by idx) indices,
 jsonb_agg(w||jsonb_build_object('sig',sig,'phase','巩固复习') order by md5(user_id::text||sig||stage::text)) queue
 from words cross join (values(11),(12)) days(stage)
 where stage=12 or rn>floor(cnt*0.6) group by 1,2,3,4,5
)
select g.*,md5('weekly-screen-review-20261214:'||user_id||':'||lib||':'||(stage-9))::uuid rid from grouped g;
-- Independent sample for test accounts. Never copy any pupil's queue or result.
create temporary table test_sample on commit drop as
 select distinct t.user_id,t.cohort,d.lib,d.title,d.stage,
 md5('weekly-screen-review-20261214:'||t.user_id||':'||d.lib||':'||(d.stage-9))::uuid rid
 from due_review d join public.rw_members t on d.cohort=t.cohort and t.is_test and t.test_active and t.role='student';
insert into due_review
select t.user_id,t.cohort,t.lib,t.title,t.stage,
 array_agg(i::int order by i),jsonb_agg(w||jsonb_build_object('sig',rw_private.screen_signature(w),'phase','巩固复习') order by i),t.rid
from test_sample t join public.rw_libraries l on l.id=t.lib
cross join lateral jsonb_array_elements(l.words) with ordinality e(w,i)
where i between case when t.stage=11 then 7 else 1 end and 10
and not exists(select from rw_private.cycle_runs r where r.student=t.user_id and r.anchor='2026-12-14' and r.lib=t.lib and r.stage=t.stage)
group by 1,2,3,4,5,t.rid;
insert into rw_private.cycle_runs(id,student,lib,mode,anchor,stage,day,wl,pl,queue)
 select rid,user_id,lib,'cloze','2026-12-14',stage,date '2026-12-14'+(stage-9),0,0,queue from due_review;
insert into rw_private.personal_batches(run,title,indices,review,screen_first)
 select rid,title||case when stage=11 then ' · 周三生词复习' else ' · 周四生词总复习' end,indices,true,false from due_review;
select m.cohort,count(distinct m.user_id),count(d.rid) filter(where d.stage=11),sum(cardinality(d.indices)) filter(where d.stage=11),sum(cardinality(d.indices)) filter(where d.stage=12)
 from missing_week m left join due_review d using(user_id) group by 1;
do $$begin
 if exists(select from missing_week m where
 (select sum(unknown_count) from rw_private.series_status(m.user_id)) is distinct from
 (select sum(cardinality(indices)) from due_review d where d.user_id=m.user_id and stage=12)) then raise exception 'Incomplete Thursday scope';end if;
 if exists(select from due_review d join public.rw_members m on m.user_id=d.user_id and not m.is_test
  where not exists(select from public.rw_members t join rw_private.cycle_runs r on r.student=t.user_id
    where t.is_test and t.test_active and t.cohort=m.cohort and r.lib=d.lib and r.anchor='2026-12-14' and r.stage=d.stage)) then raise exception 'Missing test account scope';end if;
end$$;
commit;
