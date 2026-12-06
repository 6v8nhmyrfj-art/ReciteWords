begin;
alter table public.rw_pinned_tasks add column if not exists recipient uuid references public.rw_members(user_id);
create table if not exists rw_private.personal_batches(run uuid primary key references rw_private.cycle_runs(id),title text not null,indices int[] not null,review boolean not null);
create or replace function rw_private.personal_card(r rw_private.cycle_runs,b rw_private.personal_batches,action text,p jsonb) returns jsonb language plpgsql set search_path='' as $$
declare q jsonb;missing jsonb;res jsonb;ok boolean;first_hit boolean;readonly boolean:=rw_private.in_student_view();len int;extra jsonb;
begin
if r.student is distinct from auth.uid() or r.day>(now() at time zone 'Asia/Shanghai')::date then raise exception '任务未开放';end if;
if r.queue is null then
 with entries as materialized(select w,n,rw_private.screen_signature(w) sig,s.decided,s.familiar from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) with ordinality e(w,n) left join public.rw_book_screening s on s.student=r.student and s.library=r.lib and s.signature=rw_private.screen_signature(w) where l.id=r.lib and n=any(b.indices)),
 pool as(select w||jsonb_build_object('sig',sig,'phase',phase) card,n,phase from entries cross join lateral (select '学习' phase where not b.review and not coalesce(familiar,false) union all select '全书复习' where b.review union all select '检测' where not b.review and not coalesce(familiar,false)) a
 union all select * from (select w||jsonb_build_object('sig',sig,'phase','检测'),n,'检测' from entries where familiar and not b.review order by length(w->>'en') desc,md5(r.id::text||sig) limit 20)t)
 select (select jsonb_agg(n-1 order by n) from entries where not coalesce(decided,false)),(select jsonb_agg(card order by (phase='检测'),case when phase='检测' then md5(r.id::text||n) else lpad(n::text,5,'0') end) from pool) into missing,r.queue;
 if not b.review and missing is not null then return jsonb_build_object('screen',missing,'library',r.lib);end if;
 if not readonly then update rw_private.cycle_runs set queue=r.queue where id=r.id;end if;
end if;
len:=jsonb_array_length(r.queue);q:=r.queue->r.cursor;
if action='answer' then
 if readonly then raise exception '只读查看';end if;
 select jsonb_build_object('ok',a.ok,'advance',true,'word',r.queue->a.idx->>'zh') into res from rw_private.cycle_answers a where a.run=r.id and a.id=(p->>'id')::uuid;
 if found then return res;end if;
 if r.finished or r.cursor is distinct from (p->>'idx')::int or nullif(trim(p->>'answer'),'') is null then raise exception '进度已改变，请重新进入';end if;
 ok:=p->>'answer'=q->>'zh';
 insert into rw_private.cycle_answers(id,run,idx,sig,ok) values((p->>'id')::uuid,r.id,r.cursor,q->>'sig',ok);
 if not ok then r.queue:=r.queue||jsonb_build_array(q||jsonb_build_object('phase','错题复习'));end if;
 update rw_private.cycle_runs set queue=r.queue,cursor=cursor+1,hits=hits+ok::int,finished=cursor+1=jsonb_array_length(r.queue) where id=r.id;
 return jsonb_build_object('ok',ok,'advance',true,'word',q->>'zh');
end if;
return jsonb_build_object('idx',case when not r.finished then r.cursor end,'total',len,'first',(select count(*) from rw_private.cycle_answers a where a.run=r.id and a.ok and r.queue->a.idx->>'phase'<>'错题复习'),'original',(select count(*) from jsonb_array_elements(r.queue)e where e->>'phase'<>'错题复习'),'question',case when q is not null then rw_private.cloze_card(r.lib,q,r.id::text||r.cursor)||jsonb_build_object('base',q->>'en','mode','cloze','study',q->>'phase'<>'检测','phase',q->>'phase') end);
end $$;
revoke all on function rw_private.personal_card(rw_private.cycle_runs,rw_private.personal_batches,text,jsonb) from public,anon,authenticated;
do $$declare src text;fn text;a text;b text;begin
for fn,a,b in select * from (values
 ('public.rw_pinned(text,jsonb)','t.active and t.starts_on','(t.recipient is null or t.recipient=u) and t.active and t.starts_on'),
 ('public.rw_teacher_pinned()','on p.cohort is null or p.cohort=m.cohort','on (p.cohort is null or p.cohort=m.cohort) and (p.recipient is null or p.recipient=m.user_id)'),
 ('public.rw_task_history(uuid,date,date,text)','(p.cohort=grp or p.cohort is null)','(p.cohort=grp or p.cohort is null) and (p.recipient is null or p.recipient=p_student)'),
 ('public.rw_task_history(uuid,date,date,text)','(p.cohort is null or p.cohort=grp)','(p.cohort is null or p.cohort=grp) and (p.recipient is null or p.recipient=p_student)'),
 ('public.rw_form_cards(text,jsonb)','if r.queue is null then','if exists(select from rw_private.personal_batches pb where pb.run=r.id) then return rw_private.personal_card(r,(select pb from rw_private.personal_batches pb where pb.run=r.id),p_action,p);end if; if r.queue is null then')
 )v loop src:=pg_get_functiondef(fn::regprocedure);if strpos(src,b)=0 then if strpos(src,a)=0 then raise exception 'unexpected %',fn;end if;execute replace(src,a,b);end if;end loop;
foreach fn in array array['public.rw_form_cards(text,jsonb)','rw_private.weekly_small_tasks(uuid,date,date)'] loop
src:=pg_get_functiondef(fn::regprocedure);a:='(case when z.mode=''writing'' then ''作文话题1默写'' else ''完形词汇'' end)||'' · ''||(case when z.stage=3 then ''每周测试'' else ''第''||(z.stage+1)||''天'' end)';b:='coalesce((select pb.title from rw_private.personal_batches pb where pb.run=z.id),'||a||')';if strpos(src,b)=0 then if strpos(src,a)=0 then raise exception 'unexpected title %',fn;end if;execute replace(src,a,b);end if;end loop;
end $$;
commit;
begin;
alter table rw_private.personal_batches add column if not exists pin uuid references public.rw_pinned_tasks(id);
do $$declare src text;a text;b text;begin
src:=pg_get_functiondef('rw_private.pin_progress(uuid,uuid)'::regprocedure);
a:='if p.kind=''screening'' then';b:='if exists(select from rw_private.personal_batches where pin=p_id) then
select sum(cardinality(pb.indices)),coalesce(sum(cardinality(pb.indices)) filter(where r.finished),0) into n,done from rw_private.personal_batches pb join rw_private.cycle_runs r on r.id=pb.run where pb.pin=p_id and r.student=p_student;
elsif p.kind=''screening'' then';if strpos(src,b)=0 then if strpos(src,a)=0 then raise exception 'pin definition';end if;execute replace(src,a,b);end if;
src:=pg_get_functiondef('public.rw_teacher_pinned()'::regprocedure);
a:='false)) order by id) tasks';b:='false)) || case when exists(select from rw_private.personal_batches pb where pb.pin=progress.id) then rw_private.pin_progress(progress.id,progress.user_id) else ''{}''::jsonb end order by id) tasks';if strpos(src,b)=0 then if strpos(src,a)=0 then raise exception 'teacher definition';end if;execute replace(src,a,b);end if;end $$;
commit;
