begin;
create table rw_private.cycle_books(cohort text,mode text,lib uuid references public.rw_libraries, word_limit int,phrase_limit int,primary key(cohort,mode));
insert into rw_private.cycle_books select p.cohort,case when l.category='writing' then 'writing' else 'cloze' end,l.id,
case when l.category<>'writing' then 300 when p.cohort like '%青云%' then 50 else 30 end,case when l.category='writing' then 10 else 100 end
from public.rw_pinned_tasks p join public.rw_libraries l on l.id=p.library where active and kind='screening' and (l.words->0->>'screen_direction'='zh-en' or l.title like '%｜完型｜%');
create table rw_private.cycle_status(student uuid,lib uuid,passed date,primary key(student,lib));
create table rw_private.cycle_runs(id uuid primary key default gen_random_uuid(),student uuid,lib uuid,mode text,anchor date,stage int,day date,wl int,pl int,queue jsonb,cursor int default 0,finished boolean default false,hits int default 0,unique(student,lib,anchor,stage));
create table rw_private.cycle_answers(id uuid primary key,run uuid references rw_private.cycle_runs,idx int,sig text,ok boolean,at timestamptz default clock_timestamp());
create index cycle_answer_run on rw_private.cycle_answers(run,idx);
create or replace function rw_private.schedule_cycles(d date) returns void language sql security definer set search_path='' as $$
insert into rw_private.cycle_runs(student,lib,mode,anchor,stage,day,wl,pl)
select m.user_id,b.lib,b.mode,w.a,n,w.a+n,b.word_limit,b.phrase_limit from public.rw_members m join rw_private.cycle_books b on b.cohort=m.cohort
cross join lateral(select greatest(date '2026-12-02',date_trunc('week',d::timestamp)::date) a) w cross join generate_series(0,3)n
where m.role='student' and (not m.is_test or m.test_active) and not exists(select 1 from rw_private.cycle_status s where s.student=m.user_id and s.lib=b.lib and s.passed is not null)
on conflict(student,lib,anchor,stage) do nothing
$$;
revoke all on function rw_private.schedule_cycles(date) from public,authenticated,anon;
select rw_private.schedule_cycles((now() at time zone 'Asia/Shanghai')::date);
-- Keep a stable queue after the first answer; new weeks use the latest evidence.
create function rw_private.cycle_queue(r rw_private.cycle_runs) returns jsonb language sql stable security definer set search_path='' as $$
with words as materialized (
 select w,n,w->>'kind' k,row_number() over(partition by w->>'kind' order by n) rn,rw_private.screen_signature(w) sig
 from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) with ordinality a(w,n) where l.id=r.lib
), evidence as materialized (
 select a.sig,count(*) filter(where not a.ok) errors,(array_agg(a.ok order by a.at desc))[1] last_ok,
 bool_or((not a.ok or (z.mode='cloze' and z.stage<3)) and z.anchor=r.anchor) recent_error from rw_private.cycle_answers a join rw_private.cycle_runs z on z.id=a.run where z.student=r.student and z.lib=r.lib group by a.sig
), old_writing as (
 select lower(f.questions->a.idx->>'target') en,bool_or(not a.ok) wrong,bool_or(a.ok) ok from rw_private.form_attempts a join rw_private.form_tasks f on f.id=a.task
 where a.student=r.student and f.day=date '2026-12-02' and f.questions->0->>'mode'='dictation' group by 1
), candidates as (
 select x.*,coalesce(e.errors,0) errors,coalesce(e.recent_error,false) or (r.anchor=date '2026-12-02' and coalesce(o.wrong,false)) or e.last_ok=false or (e.last_ok is null and s.decided and not s.familiar) as wrong,
 coalesce(e.last_ok,s.familiar and s.decided,false) or coalesce(o.ok,false) or x.sig in (select rw_private.screen_signature(g.words->(cp.word_index-1)) from public.rw_class_passes cp join public.rw_class_goals g on g.id=cp.goal where cp.student=r.student and g.library=r.lib) known,
 coalesce(s.decided and s.familiar,false) marked,coalesce(o.ok,false) credited,case when k='word' then r.wl else r.pl end lim
 from words x left join evidence e using(sig) left join public.rw_book_screening s on s.student=r.student and s.library=r.lib and s.signature=x.sig left join old_writing o on r.mode='writing' and lower(x.w->>'en')=o.en
 where k in ('word','phrase') and rn<=case when k='word' then r.wl else r.pl end
), ranked as (
 select c.*,row_number() over(partition by case when r.mode='writing' then k else 'all' end,coalesce(wrong,false) or not known order by errors desc,length(w->>'en') desc,md5(r.id::text||sig)) difficulty from candidates c
), sample as (
 select v.*,row_number() over(partition by case when r.mode='writing' then k else 'all' end order by case when r.mode='writing' and marked then 0 else 1 end,md5(r.id::text||sig)) pick from ranked v
 where r.stage=3 and not coalesce(wrong,false) and known and (case when r.mode='writing' then true else difficulty<=40 end)
), selected as (
 select * from ranked v where (r.stage<3 and rn>floor(lim*(array[0,.3,.6])[r.stage+1]) and rn<=floor(lim*(array[.3,.6,1])[r.stage+1])
 and (case when r.mode='writing' then not(r.anchor=date '2026-12-02' and credited) else coalesce(wrong,false) or not known end))
 or (r.stage=3 and (coalesce(wrong,false) or not known or sig in(select sig from sample where pick<=case when r.mode='cloze' then 20 when k='phrase' then 2 else 5 end)))
)
select coalesce(jsonb_agg(jsonb_build_object('en',w->>'en','zh',w->>'zh','sig',sig,'k',k) order by case when r.stage=3 then md5(r.id::text||sig) else lpad(n::text,6,'0') end),'[]') from selected
$$;
revoke all on function rw_private.cycle_queue(rw_private.cycle_runs) from public,anon,authenticated;
alter function public.rw_form_cards(text,jsonb) rename to rw_form_cards_original;
revoke execute on function public.rw_form_cards_original(text,jsonb) from public,authenticated,anon;
create function public.rw_form_cards(p_action text,p jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();r rw_private.cycle_runs;d date:=(now() at time zone 'Asia/Shanghai')::date;rows jsonb;added jsonb;q jsonb;res jsonb;answer text;ok boolean;len int;first_hit boolean;readonly boolean:=rw_private.in_student_view();opts jsonb;
begin
if p_action='list' then
 rows:=public.rw_form_cards_original(p_action,p);
 select coalesce(jsonb_agg(x),'[]') into rows from jsonb_array_elements(rows)x where not exists(select 1 from rw_private.cycle_books b cross join generate_series(0,2)n where x->>'id'=md5('writing-topic1-dec2:'||b.cohort||':'||n)::uuid::text);
 select coalesce(jsonb_agg(jsonb_build_object('id',z.id,'date',z.day,'kind','form','cycle',true,'title',(case when z.mode='writing' then '作文话题1默写' else '完形词汇' end)||' · '||(case when z.stage=3 then '每周测试' else '第'||(z.stage+1)||'天' end),'done',case when z.finished then greatest(1,jsonb_array_length(z.queue)) else z.cursor end,'total',greatest(1,coalesce(jsonb_array_length(z.queue),1)),'planned',z.queue is null) order by z.day),'[]') into added
 from rw_private.cycle_runs z where z.student=u and z.day<=d and (z.anchor>=date_trunc('week',d::timestamp)::date or not z.finished) and not exists(select 1 from rw_private.cycle_status s where s.student=u and s.lib=z.lib and exists(select 1 from rw_private.cycle_runs exam where exam.student=u and exam.lib=z.lib and exam.stage=3 and exam.finished and exam.hits=jsonb_array_length(exam.queue) and exam.hits>0 and exam.anchor<z.anchor));
 return rows||added;
end if;
if p_action not in ('open','answer') or p->>'task' is null then return public.rw_form_cards_original(p_action,p);end if;
select * into r from rw_private.cycle_runs where id=(p->>'task')::uuid for update;
if not found then return public.rw_form_cards_original(p_action,p);end if;
if r.student is distinct from u or r.day>d or not exists(select 1 from public.rw_members where user_id=u and role='student' and (password_changed or readonly)) then raise exception '任务未开放';end if;
if r.queue is null then
 if r.mode='cloze' and r.stage<3 then
 select jsonb_agg(n-1 order by n) into opts from (
 select w,n,row_number() over(partition by w->>'kind' order by n) rn,case when w->>'kind'='word' then r.wl else r.pl end lim
 from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) with ordinality a(w,n) where l.id=r.lib
 ) x where rn>floor(lim*(array[0,.3,.6])[r.stage+1]) and rn<=floor(lim*(array[.3,.6,1])[r.stage+1])
 and not exists(select 1 from public.rw_book_screening s where s.student=u and s.library=r.lib and s.decided and s.signature=rw_private.screen_signature(w))
 and rw_private.screen_signature(w) not in (select rw_private.screen_signature(g.words->(cp.word_index-1)) from public.rw_class_passes cp join public.rw_class_goals g on g.id=cp.goal where cp.student=u and g.library=r.lib);
 if opts is not null then return jsonb_build_object('screen',opts,'library',r.lib);end if;
 end if;
 if r.stage=3 and exists(select 1 from rw_private.cycle_runs z where z.student=u and z.lib=r.lib and z.anchor=r.anchor and z.stage<3 and not z.finished) then raise exception '请先完成本周前三天任务，再开始测试';end if;
 r.queue:=rw_private.cycle_queue(r);if r.stage=3 and jsonb_array_length(r.queue)=0 then raise exception '暂无可用于判分的题目';end if;
 r.finished:=jsonb_array_length(r.queue)=0;
 if not readonly then update rw_private.cycle_runs set queue=r.queue,finished=r.finished where id=r.id;end if;
end if;
len:=jsonb_array_length(r.queue);q:=r.queue->r.cursor;
if p_action='answer' then
 if readonly then raise exception '只读预览';end if;
 select jsonb_build_object('ok',a.ok,'word',case when r.mode='writing' then r.queue->a.idx->>'en' else r.queue->a.idx->>'zh' end,'advance',r.stage=3 or a.ok) into res from rw_private.cycle_answers a where a.run=r.id and a.id=(p->>'id')::uuid;
 if res is not null then return res;end if;
 if r.finished or r.cursor is distinct from (p->>'idx')::int then raise exception '进度已改变，请重新进入';end if;
 answer:=trim(p->>'answer');if coalesce(answer,'')='' or length(answer)>200 then raise exception '请输入答案';end if;
 ok:=lower(regexp_replace(answer,'\s+',' ','g'))=lower(case when r.mode='writing' then q->>'en' else q->>'zh' end);
 first_hit:=ok and not exists(select 1 from rw_private.cycle_answers a where a.run=r.id and a.idx=r.cursor);
 insert into rw_private.cycle_answers(id,run,idx,sig,ok) values((p->>'id')::uuid,r.id,r.cursor,q->>'sig',ok);
 if ok or r.stage=3 then
 update rw_private.cycle_runs set cursor=cursor+1,hits=hits+first_hit::int,finished=cursor+1=len where id=r.id returning * into r;
 if r.finished and r.stage=3 and r.hits=len and len>0 then insert into rw_private.cycle_status values(u,r.lib,d) on conflict(student,lib) do update set passed=excluded.passed;end if;
 end if;
 return jsonb_build_object('ok',ok,'advance',ok or r.stage=3,'word',case when r.mode='writing' then q->>'en' else q->>'zh' end);
end if;
if r.mode='cloze' and q is not null then
 select jsonb_agg(v order by md5(v||r.id::text)) into opts from (select q->>'zh' v union all (select distinct w->>'zh' from public.rw_libraries l cross join lateral jsonb_array_elements(l.words)w where l.id=r.lib and w->>'zh'<>q->>'zh' order by 1 limit 3))o;
end if;
return jsonb_build_object('idx',case when not r.finished then r.cursor end,'total',len,'first',r.hits,'exam',r.stage=3,'question',jsonb_build_object('mode',case when r.mode='writing' then 'dictation' else 'cloze' end,'base',q->>'en','meaning',case when r.mode='writing' or r.stage<3 then q->>'zh' end,'pos',case when q->>'k'='phrase' then '英文短语' else '英文单词' end,'options',opts,'study',r.stage<3));
end $$;
revoke all on function public.rw_form_cards(text,jsonb) from public,anon;
grant execute on function public.rw_form_cards(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
