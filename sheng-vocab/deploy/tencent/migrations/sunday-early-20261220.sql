-- Sunday 10:00 China time publishes the following Monday's work.
-- Dates remain due dates. Keep ownership, prerequisites and retired-task checks.
begin;
set local lock_timeout='5s';
create function pg_temp.replace_one(f regprocedure, needle text, patch text) returns void language plpgsql as $$
declare source text:=pg_get_functiondef(f);
begin
 if array_length(string_to_array(source,needle),1)<>2 then raise exception 'Unexpected definition: % (%)',f,needle;end if;
 execute replace(source,needle,patch);
end$$;
create or replace function rw_private.release_day(local_now timestamp) returns date
language sql immutable strict set search_path='' as $$
 select case when extract(isodow from local_now)=7 and local_now::time>=time '10:00' then local_now::date+1
  when extract(isodow from local_now)<=4 then local_now::date end
$$;
revoke all on function rw_private.release_day(timestamp) from public,anon,authenticated;
do $apply$
declare f regprocedure; k text;
begin
 foreach f in array array['rw_private.publish_pool(date)'::regprocedure,'rw_private.desk_pool(date,uuid[])'::regprocedure,'rw_private.publish_ielts(date)'::regprocedure] loop
  k:=case when f='rw_private.publish_ielts(date)'::regprocedure then 'mon' else 'wk0' end;
  perform pg_temp.replace_one(f,format($s$ or (d=%s and (now() at time zone 'Asia/Shanghai')::date=d and (now() at time zone 'Asia/Shanghai')::time<time '10:00')$s$,k),'');
 end loop;
 foreach f in array array['rw_private.publish_recall(timestamp)'::regprocedure,'rw_private.desk_oral(timestamp,uuid[])'::regprocedure] loop
  perform pg_temp.replace_one(f,$s$date_trunc('week',local_time)::date$s$,$s$date_trunc('week',rw_private.release_day(local_time)::timestamp)::date$s$);
  perform pg_temp.replace_one(f,$s$local_time<monday+time '10:00' or local_time::date>monday+3$s$,'monday is null');
 end loop;
 f:='rw_private.continue_series()'::regprocedure;
 perform pg_temp.replace_one(f,$s$if local_now>=monday+time '10:00' then$s$,$s$if extract(isodow from local_now)=7 and local_now::time>=time '10:00' then monday:=monday+7; end if;
 if local_now>=(monday-1)+time '10:00' then$s$);
 perform pg_temp.replace_one(f,'p.starts_on<monday and coalesce(p.ends_on,''infinity'')>=monday','p.starts_on<least(monday,d) and coalesce(p.ends_on,''infinity'')>=least(monday,d)');
 perform pg_temp.replace_one(f,'ends_on=monday-1','ends_on=least(monday,d)-1');
 perform pg_temp.replace_one(f,'::date>=monday);','::date>=least(monday,d));');
 f:='public.rw_teacher_desk(text,jsonb)'::regprocedure;
 perform pg_temp.replace_one(f,$s$(today>wk+3 or localnow<wk+time '10:00')$s$,'today>wk+3');
 perform pg_temp.replace_one(f,'本周发布窗口为周一10点到周四','本周任务从上周日10点发布，周四前补发');
 -- Published cards are available by ID. Retain the owner and read-only filters.
 perform pg_temp.replace_one('rw_private.pool_card(text,jsonb)','and student=u and day<=d for update','and student=u for update');
 perform pg_temp.replace_one('public.rw_desk_practice(text,jsonb)',$s$and student=u and day<=(now() at time zone 'Asia/Shanghai')::date for update$s$,'and student=u for update');
 perform pg_temp.replace_one('public.rw_recall_task(text,jsonb)',$s$if t.day>(now() at time zone 'Asia/Shanghai')::date then raise exception '尚未到口答日期';end if;$s$,'');
 perform pg_temp.replace_one('rw_private.daily_oral(text,jsonb)',$s$if day>(now() at time zone 'Asia/Shanghai')::date then raise exception '尚未到任务日期';end if;$s$,'');
 foreach f in array array['rw_private.personal_card(rw_private.cycle_runs,rw_private.personal_batches,text,jsonb)'::regprocedure,'rw_private.screen_review_card(rw_private.cycle_runs,rw_private.personal_batches,text,jsonb)'::regprocedure] loop
  perform pg_temp.replace_one(f,$s$ or r.day>(now() at time zone 'Asia/Shanghai')::date$s$,'');
 end loop;
 f:='public.rw_form_cards_original(text,jsonb)'::regprocedure;
 perform pg_temp.replace_one(f,'cohort=m.cohort and day<=today;return result','cohort=m.cohort;return result');
 perform pg_temp.replace_one(f,'cohort=m.cohort and day<=today;','cohort=m.cohort;');
 f:='public.rw_form_cards(text,jsonb)'::regprocedure;
 perform pg_temp.replace_one(f,'or r.day>d or not exists','or not exists');
 perform pg_temp.replace_one(f,$s$z.student=u and z.day<=d and$s$,$s$z.student=u and (z.day<=d or p->>'upcoming'='true') and$s$);
 -- Use the complete cycle projection, including progress, just once.
 perform pg_temp.replace_one(f,$s$if p->>'upcoming'='true' then
 select rows||coalesce(jsonb_agg(jsonb_build_object('id',up.id,'upcoming',true,'date',up.day,'title',pb.title,'entries',cardinality(pb.indices),'pin_title',pt.title) order by up.day,up.stage),'[]'::jsonb)
 into rows from rw_private.personal_batches pb join rw_private.cycle_runs up on up.id=pb.run left join public.rw_pinned_tasks pt on pt.id=pb.pin and pt.active where up.student=u and up.day>d and up.day<=d+7;
end if;$s$,'');
 perform pg_temp.replace_one(f,$s$then d+7 else d end$s$,$s$then 'infinity'::date else d end$s$);
 f:='rw_private.weekly(text,jsonb)'::regprocedure;
 perform pg_temp.replace_one(f,$s$wt.kind='vocabulary' and i.due_date>today$s$,'i.due_date>today');
 perform pg_temp.replace_one(f,$s$if it.due_date>today and t.kind<>'vocabulary' then raise exception '任务尚未到安排日期';end if;$s$,'');
 perform pg_temp.replace_one(f,$s$and (x->>'date')::date<=today and not exists$s$,'and not exists');
 perform pg_temp.replace_one('rw_private.classroom(text,jsonb)',$s$if exists(select 1 from public.rw_weekly_items i join public.rw_weekly_targets t on t.id=i.target where i.id=sess.weekly_item and t.kind<>'vocabulary' and i.due_date>(now() at time zone 'Asia/Shanghai')::date) then raise exception '该任务尚未到安排日期';end if;$s$,'');
 perform pg_temp.replace_one('public.rw_pronunciation_open(uuid)',$s$if t.kind<>'vocabulary' and i.due_date>(now() at time zone 'Asia/Shanghai')::date then raise exception '任务尚未开始';end if;$s$,'');
 perform pg_temp.replace_one('public.rw_pinned(text,jsonb)','and t.starts_on<=d and','and');
 perform pg_temp.replace_one('public.rw_pinned(text,jsonb)','or r.starts_on>d or r.ends_on<d','or r.ends_on<d');
 perform pg_temp.replace_one('public.rw_teacher_pinned()','and p.starts_on<=today and','and');
end $apply$;
-- Single entry for scheduled and catch-up runs. Sunday uses next Monday's allocation
-- key; on subsequent days the original date still governs late allocations.
create or replace function rw_private.publish_scheduled(local_now timestamp) returns int
language plpgsql security definer set search_path='' as $$
declare target date:=rw_private.release_day(local_now); added int;
begin
 if target is null then return 0;end if;
 perform pg_advisory_xact_lock(hashtextextended('weekly-pool-'||date_trunc('week',target::timestamp)::date,0));
 added:=rw_private.publish_pool(target);
 added:=added+rw_private.publish_ielts(target);
 return added+rw_private.publish_recall(local_now);
end$$;
revoke all on function rw_private.publish_scheduled(timestamp) from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
