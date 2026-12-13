-- New screening assignments get three consecutive, date-gated review segments.
-- Existing handbook/special plans remain untouched; deferred publication sees the whole plan.
begin;
alter table rw_private.personal_batches add column if not exists screening_review_pin uuid references public.rw_pinned_tasks(id);
alter table rw_private.personal_batches add column if not exists screening_review_round int;
alter table rw_private.personal_batches add column if not exists screening_review_start date;
create index if not exists rw_screening_review_pin on rw_private.personal_batches(screening_review_pin) where screening_review_pin is not null;
create table if not exists rw_private.screening_review_enabled(pin uuid primary key references public.rw_pinned_tasks(id));
revoke all on rw_private.screening_review_enabled from public,anon,authenticated;
alter table rw_private.screening_review_enabled enable row level security;
create table if not exists rw_private.screening_test_mirrors(
 source uuid not null references public.rw_pinned_tasks(id), mirror uuid not null references public.rw_pinned_tasks(id), primary key(source,mirror)
);
revoke all on rw_private.screening_test_mirrors from public,anon,authenticated;
alter table rw_private.screening_test_mirrors enable row level security;

create or replace function rw_private.screen_review_queue(r rw_private.cycle_runs,b rw_private.personal_batches) returns jsonb
language sql stable set search_path='' as $$
 select case when exists(
  select 1 from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) w where l.id=r.lib
  and not exists(select from public.rw_book_screening s where s.student=r.student and s.library=r.lib and s.signature=rw_private.screen_signature(w) and s.decided)
 ) then null else coalesce((select jsonb_agg(w||jsonb_build_object('sig',rw_private.screen_signature(w),'phase','筛词生词复习') order by n)
 from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) with ordinality e(w,n)
 join public.rw_book_screening s on s.student=r.student and s.library=r.lib and s.signature=rw_private.screen_signature(w) and s.decided and not s.familiar
 where l.id=r.lib and n=any(b.indices)),'[]'::jsonb) end
$$;
revoke all on function rw_private.screen_review_queue(rw_private.cycle_runs,rw_private.personal_batches) from public,anon,authenticated;

create or replace function rw_private.screen_review_card(r rw_private.cycle_runs,b rw_private.personal_batches,action text,p jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare q jsonb; missing jsonb; res jsonb; ok boolean; answer text; readonly boolean:=rw_private.in_student_view(); len int; writing boolean:=r.mode='writing';
begin
 if r.student is distinct from auth.uid() or r.day>(now() at time zone 'Asia/Shanghai')::date then raise exception '任务未开放';end if;
 if r.queue is null then
  r.queue:=rw_private.screen_review_queue(r,b);
  if r.queue is null then
   select jsonb_agg(n-1 order by n) into missing from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) with ordinality e(w,n)
   where l.id=r.lib and not exists(select from public.rw_book_screening s where s.student=r.student and s.library=r.lib and s.signature=rw_private.screen_signature(w) and s.decided);
   return jsonb_build_object('screen',missing,'library',r.lib,'whole_book',true);
  end if;
  r.finished:=jsonb_array_length(r.queue)=0;
  if not readonly then update rw_private.cycle_runs set queue=r.queue,finished=r.finished where id=r.id;end if;
 end if;
 len:=jsonb_array_length(r.queue);q:=r.queue->r.cursor;
 if action='answer' then
  if readonly then raise exception '只读查看';end if;
  select jsonb_build_object('ok',a.ok,'advance',true,'word',case when writing then r.queue->a.idx->>'en' else r.queue->a.idx->>'zh' end)
   ||case when not a.ok and not writing then rw_private.cloze_feedback(r.lib,r.queue->a.idx) else '{}'::jsonb end into res
  from rw_private.cycle_answers a where a.run=r.id and a.id=(p->>'id')::uuid;
  if found then return res;end if;
  answer:=trim(p->>'answer');
  if r.finished or r.cursor is distinct from (p->>'idx')::int or nullif(answer,'') is null or length(answer)>500 then raise exception '进度已改变，请重新进入';end if;
  ok:=case when writing then lower(regexp_replace(translate(answer,'’‘',chr(39)||chr(39)),'\s+',' ','g'))=lower(regexp_replace(translate(q->>'en','’‘',chr(39)||chr(39)),'\s+',' ','g')) else answer=q->>'zh' end;
  insert into rw_private.cycle_answers(id,run,idx,sig,ok) values((p->>'id')::uuid,r.id,r.cursor,q->>'sig',ok);
  if not ok then r.queue:=r.queue||jsonb_build_array(q||jsonb_build_object('phase','错题复习'));end if;
  update rw_private.cycle_runs set queue=r.queue,cursor=cursor+1,hits=hits+ok::int,finished=cursor+1=jsonb_array_length(r.queue) where id=r.id;
  return jsonb_build_object('ok',ok,'advance',true,'word',case when writing then q->>'en' else q->>'zh' end)
   ||case when not ok and not writing then rw_private.cloze_feedback(r.lib,q) else '{}'::jsonb end;
 end if;
 return jsonb_build_object('idx',case when not r.finished then r.cursor end,'total',len,'first',(select count(*) from rw_private.cycle_answers a where a.run=r.id and a.ok and r.queue->a.idx->>'phase'<>'错题复习'),'original',(select count(*) from jsonb_array_elements(r.queue)e where e->>'phase'<>'错题复习'),
 'question',case when q is not null then
  case when writing then jsonb_build_object('mode','dictation','meaning',q->>'zh','pos',case when q->>'kind'='phrase' or position(' ' in q->>'en')>0 then '短语' else '单词' end,'phase',q->>'phase')
   else rw_private.cloze_card(r.lib,q,r.id::text||r.cursor)||jsonb_build_object('base',q->>'en','mode','cloze','study',true,'phase',q->>'phase') end
  end);
end $$;
revoke all on function rw_private.screen_review_card(rw_private.cycle_runs,rw_private.personal_batches,text,jsonb) from public,anon,authenticated;

-- Insert hooks at existing authoritative entry points, including progress denominator.
do $$declare src text;old text;new text;begin
 src:=pg_get_functiondef('rw_private.personal_card(rw_private.cycle_runs,rw_private.personal_batches,text,jsonb)'::regprocedure);
 old:='if r.queue is null and b.handbook_plan and action=''open'' then';
 new:='if b.screening_review_pin is not null then return rw_private.screen_review_card(r,b,action,p);end if;'||chr(10)||old;
 if strpos(src,'screen_review_card')=0 then if strpos(src,old)=0 then raise exception 'unexpected personal card';end if;execute replace(src,old,new);end if;
 src:=pg_get_functiondef('rw_private.planned_cycle_queue(rw_private.cycle_runs)'::regprocedure);
 old:='if not found then return rw_private.cycle_queue(r);end if;';
 new:=old||chr(10)||' if b.screening_review_pin is not null then return rw_private.screen_review_queue(r,b);end if;';
 if strpos(src,'screen_review_queue')=0 then if strpos(src,old)=0 then raise exception 'unexpected progress function';end if;execute replace(src,old,new);end if;
 -- Auto-screening review must not be hidden by a historical weekly-test pass for the same book.
 foreach old in array array['public.rw_form_cards(text,jsonb)','rw_private.weekly_small_tasks(uuid,date,date)','rw_private.book_first_goals(uuid,date)'] loop
  src:=pg_get_functiondef(old::regprocedure);
  if old like '%book_first_goals%' then
   new:='and not exists(select from rw_private.cycle_status s where s.student=student_id and s.lib=r.lib and exists(select from rw_private.cycle_runs exam where exam.student=student_id and exam.lib=r.lib and exam.stage=3 and exam.finished and exam.hits=jsonb_array_length(exam.queue) and exam.hits>0 and exam.anchor<r.anchor))';
   if strpos(src,'screening_review_pin')=0 then if strpos(src,new)=0 then raise exception 'unexpected book goal filter';end if;execute replace(src,new,'and (exists(select from rw_private.personal_batches pb where pb.run=r.id and pb.screening_review_pin is not null) or '||substring(new from 5)||')');end if;
  else
   new:='and not exists(select 1 from rw_private.cycle_status s where s.student=u and s.lib=z.lib and exists(select 1 from rw_private.cycle_runs exam where exam.student=u and exam.lib=z.lib and exam.stage=3 and exam.finished and exam.hits=jsonb_array_length(exam.queue) and exam.hits>0 and exam.anchor<z.anchor))';
   if strpos(src,'screening_review_pin')=0 then if strpos(src,new)=0 then raise exception 'unexpected cycle filter %',old;end if;execute replace(src,new,'and (exists(select from rw_private.personal_batches pb where pb.run=z.id and pb.screening_review_pin is not null) or '||substring(new from 5)||')');end if;
  end if;
 end loop;
end $$;

create or replace function rw_private.ensure_screen_review_tasks(pin_id uuid) returns int
language plpgsql security definer set search_path='' as $$
declare p public.rw_pinned_tasks;l public.rw_libraries;m public.rw_members;test_m public.rw_members;
 base date;due date;anchor_day date;part int;lo int;hi int;n int;stage_id int;run_id uuid;mirror_id uuid;qty int:=0;
begin
 select * into p from public.rw_pinned_tasks where id=pin_id;
 if not found or p.kind<>'screening' or not p.active then return 0;end if;
 select * into l from public.rw_libraries where id=p.library;
 n:=jsonb_array_length(l.words);if n is null or n=0 then return 0;end if;
 -- Date is based on the published screening date, never the student's interaction time.
 base:=greatest(p.starts_on,(now() at time zone 'Asia/Shanghai')::date);
 perform pg_advisory_xact_lock(hashtextextended('screen-review:'||p.id,0));
 for m in select * from public.rw_members s where s.role='student' and (not s.is_test or s.test_active)
   and (p.recipient is null or p.recipient=s.user_id) and (p.cohort is null or p.cohort=s.cohort)
 loop
  -- Handbook and explicitly linked plans already include scheduled practice.
  if exists(select from rw_private.personal_batches b join rw_private.cycle_runs r on r.id=b.run
    where b.pin=p.id and r.student=m.user_id and b.handbook_plan) then continue;end if;
  -- A personal screening for the real class member also gets a test-only mirror.
  if p.recipient is not null and not m.is_test then
   for test_m in select * from public.rw_members t where t.role='student' and t.is_test and t.test_active and t.cohort=m.cohort loop
    -- If the class already has the same active scope, reuse its test inbox; don't duplicate it.
    if not exists(select from public.rw_pinned_tasks t where t.kind='screening' and t.active and t.library=p.library and t.starts_on=p.starts_on and (t.recipient=test_m.user_id or (t.recipient is null and (t.cohort is null or t.cohort=test_m.cohort)))) then
     mirror_id:=md5('screen-review-test:'||p.id||':'||test_m.user_id)::uuid;
     insert into public.rw_pinned_tasks(id,title,instructions,cohort,kind,library,starts_on,ends_on,created_by,recipient)
     values(mirror_id,p.title,p.instructions,test_m.cohort,'screening',p.library,p.starts_on,p.ends_on,p.created_by,test_m.user_id) on conflict(id) do update set title=excluded.title,instructions=excluded.instructions,library=excluded.library,starts_on=excluded.starts_on,ends_on=excluded.ends_on,active=true,revision=rw_pinned_tasks.revision+1,updated_at=now();
     insert into rw_private.screening_test_mirrors values(p.id,mirror_id) on conflict do nothing;
    end if;
   end loop;
  end if;
  -- Fresh publication only; repeated calls never create another three reviews.
  if exists(select from rw_private.personal_batches b join rw_private.cycle_runs r on r.id=b.run
    where b.screening_review_pin=p.id and r.student=m.user_id and r.lib=p.library and not exists(select from rw_private.retired_assignment a where a.id=r.id::text)) then continue;end if;
  for part in 1..3 loop
   due:=base+part;anchor_day:=date_trunc('week',due::timestamp)::date;
   lo:=case when n<3 then 1 else floor(n*(part-1)/3.0)::int+1 end;
   hi:=case when n<3 then n else floor(n*part/3.0)::int end;
   if exists(select from rw_private.cycle_runs r join rw_private.personal_batches b on b.run=r.id
    where r.student=m.user_id and r.lib=p.library and r.day=due and b.indices=(select array_agg(i) from generate_series(lo,hi)i)
    and b.review and not exists(select from rw_private.retired_assignment a where a.id=r.id::text)) then continue;end if;
   perform pg_advisory_xact_lock(hashtextextended('screen-review-stage:'||m.user_id||':'||p.library||':'||anchor_day,0));
   select greatest(100,coalesce(max(r.stage)+1,100)) into stage_id from rw_private.cycle_runs r where r.student=m.user_id and r.lib=p.library and r.anchor=anchor_day;
   run_id:=md5('screen-review:'||p.id||':'||m.user_id||':'||p.library||':'||base||':'||part||':'||p.revision)::uuid;
   insert into rw_private.cycle_runs(id,student,lib,mode,anchor,stage,day,wl,pl)
   values(run_id,m.user_id,p.library,case when l.category='writing' then 'writing' else 'cloze' end,anchor_day,stage_id,due,n,0)
   on conflict(id) do nothing;
   insert into rw_private.personal_batches(run,title,indices,review,screen_first,handbook_plan,screening_review_pin,screening_review_round,screening_review_start)
   values(run_id,l.title||' · 第'||part||'次生词复习（'||lo||'–'||hi||'）',array(select generate_series(lo,hi)),true,true,false,p.id,part,base)
   on conflict(run) do nothing;
   qty:=qty+1;
  end loop;
 end loop;
 return qty;
end $$;
revoke all on function rw_private.ensure_screen_review_tasks(uuid) from public,anon,authenticated;

create or replace function rw_private.screen_review_on_publish() returns trigger
language plpgsql security definer set search_path='' as $$
declare prior record;
begin
 -- No retroactive broadcast. Existing screening plans are unaffected until intentionally modified.
 if tg_op='UPDATE' then
  if old.kind='screening' and (not new.active or new.kind<>'screening' or new.library is distinct from old.library or new.starts_on is distinct from old.starts_on or new.recipient is distinct from old.recipient or new.cohort is distinct from old.cohort) then
   -- Keep all answers; only hide unfinished derived tasks, with a history snapshot.
   for prior in select r.*,b.title from rw_private.cycle_runs r join rw_private.personal_batches b on b.run=r.id where b.screening_review_pin=new.id and not r.finished loop
    insert into rw_private.task_archive(student,id,snapshot,complete) values(prior.student,prior.id::text,jsonb_build_object('id',prior.id,'title',prior.title,'kind','form','cycle',true,'date',prior.day,'total',greatest(1,coalesce(jsonb_array_length(prior.queue),1)),'done',prior.cursor),false) on conflict(student,id) do nothing;
    insert into rw_private.retired_assignment(id) values(prior.id::text) on conflict do nothing;
   end loop;
   update public.rw_pinned_tasks set active=false,revision=revision+1,updated_at=now() where id in(select mirror from rw_private.screening_test_mirrors where source=new.id) and active;
  end if;
  if new.kind='screening' and new.active and (not old.active or old.kind is distinct from new.kind or old.library is distinct from new.library or old.starts_on is distinct from new.starts_on or old.recipient is distinct from new.recipient or old.cohort is distinct from new.cohort) then
   insert into rw_private.screening_review_enabled values(new.id) on conflict do nothing;
   perform rw_private.ensure_screen_review_tasks(new.id);
  end if;
 elsif new.kind='screening' and new.active then
  insert into rw_private.screening_review_enabled values(new.id) on conflict do nothing;
   perform rw_private.ensure_screen_review_tasks(new.id);
 end if;
 return null;
end $$;
revoke all on function rw_private.screen_review_on_publish() from public,anon,authenticated;
drop trigger if exists rw_screen_review_publish on public.rw_pinned_tasks;
create constraint trigger rw_screen_review_publish after insert or update on public.rw_pinned_tasks deferrable initially deferred for each row execute function rw_private.screen_review_on_publish();
-- A later class enrollment inherits only assignments created/activated under this rule.
create or replace function rw_private.screen_review_on_enroll() returns trigger
language plpgsql security definer set search_path='' as $$
declare pin_id uuid;
begin
 if new.role<>'student' or (new.is_test and not new.test_active) then return null;end if;
 if tg_op='UPDATE' and new.cohort is not distinct from old.cohort and new.is_test=old.is_test and new.test_active=old.test_active then return null;end if;
 for pin_id in select p.id from rw_private.screening_review_enabled e join public.rw_pinned_tasks p on p.id=e.pin
 where p.active and p.kind='screening' and (p.ends_on is null or p.ends_on>=(now() at time zone 'Asia/Shanghai')::date)
 and (p.recipient is null or p.recipient=new.user_id) and (p.cohort is null or p.cohort=new.cohort)
 loop perform rw_private.ensure_screen_review_tasks(pin_id);end loop;
 return null;
end $$;
revoke all on function rw_private.screen_review_on_enroll() from public,anon,authenticated;
drop trigger if exists rw_screen_review_enroll on public.rw_members;
create constraint trigger rw_screen_review_enroll after insert or update on public.rw_members deferrable initially deferred for each row execute function rw_private.screen_review_on_enroll();
do $$declare s text:=pg_get_functiondef('public.rw_form_cards(text,jsonb)'::regprocedure);old text;new text;begin
 old:='''book_level'',case l.title when ''基础突破词汇手册512'' then 1 when ''进阶提升词汇手册243'' then 2 else 3 end';
 new:='''book_id'',l.id,''book_level'',case when b.screening_review_pin is not null then 99 else case l.title when ''基础突破词汇手册512'' then 1 when ''进阶提升词汇手册243'' then 2 else 3 end end';
 if strpos(s,new)=0 then
  if strpos(s,old)=0 or strpos(s,'where b.run=z.id and b.handbook_plan')=0 then raise exception 'unexpected group metadata';end if;
  execute replace(replace(s,old,new),'where b.run=z.id and b.handbook_plan','where b.run=z.id and (b.handbook_plan or b.screening_review_pin is not null)');
 end if;
end $$;
notify pgrst,'reload schema';
commit;
