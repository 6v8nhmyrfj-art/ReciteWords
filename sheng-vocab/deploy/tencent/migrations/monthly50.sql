begin;
set local lock_timeout='5s';
create or replace function rw_private.month_known(u uuid,w date)
returns table(sig text,lib uuid,card jsonb) language sql stable set search_path='' as $$
 select distinct on(p.sig) p.sig,p.lib,p.card from rw_private.pool_words p
 where p.student=u and p.wk>=date_trunc('month',w)::date and p.wk<w and extract(day from p.wk)<=21
 and (p.required or exists(select from rw_private.pool_runs z where z.student=u and z.wk=p.wk and z.part>=4 and p.sig=any(z.words)))
 order by p.sig,p.wk
$$;
create or replace function rw_private.month_misses(w date)
returns table(student uuid,sig text,lib uuid,card jsonb,n bigint) language sql stable set search_path='' as $$
 with errors as (
 select r.student,r.wk,a.sig,a.at from rw_private.pool_answers a join rw_private.pool_runs r on r.id=a.run where not a.ok
 union all select t.student,t.wk,t.words[a.idx+1],a.at from rw_private.recall_answers a join rw_private.recall_tasks t on t.id=a.task where not a.ok
 ), ranked as (
 select e.student,e.sig,max(e.wk) wk,row_number() over(partition by e.student order by count(*) desc,max(e.at) desc,e.sig) n
 from errors e join public.rw_members m on m.user_id=e.student
 where e.wk>=date_trunc('month',w)::date and e.wk<w and extract(day from e.wk)<=21
 and m.cohort<>'MySelf' and (not m.is_test or m.test_active) and rw_private.in_class(m.user_id)
 group by e.student,e.sig)
 select x.student,x.sig,p.lib,p.card,x.n from ranked x join rw_private.pool_words p using(student,wk,sig) where n<=150
$$;
CREATE OR REPLACE FUNCTION rw_private.publish_pool(d date)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare wk0 date:=date_trunc('week',d::timestamp)::date; added int; 
begin
 if not pg_try_advisory_xact_lock(hashtextextended('weekly-pool-'||wk0,0)) then return 0;end if;
 if wk0<date '2026-12-28' then return 0;end if;
 if d>wk0+3 then return 0;end if;
 if wk0>=date '2026-12-28' and extract(day from wk0)>21 then
  if extract(day from wk0)>28 then return 0;end if;
  insert into rw_private.pool_words(student,wk,sig,lib,card,seq,required)
  select x.student,wk0,x.sig,x.lib,x.card||'{"writing":false,"credited":false,"mistakes":true}'::jsonb,x.n,true
  from rw_private.month_misses(wk0) x where rw_private.desk_enabled(x.student,wk0,1)
  and not exists(select from rw_private.pool_words z where z.student=x.student and z.wk=wk0);
  get diagnostics added=row_count;
 else
 -- Materialize the catalog once. A week is a frozen, server-owned snapshot.
 with members as materialized(
  select user_id u,cohort,is_test from public.rw_members m where role='student' and (not is_test or test_active)
  and cohort<>'MySelf' and rw_private.in_class(user_id) and rw_private.desk_enabled(m.user_id,wk0,1) and not exists(select from rw_private.pool_words w where w.student=m.user_id and w.wk=wk0 and w.required)
 ), vocab as materialized (
  select l.id lib,rw_private.screen_signature(w) sig,w||jsonb_build_object('writing',l.category='writing','book',l.title) card
  from (select * from public.rw_libraries where not retired_reading) l cross join lateral jsonb_array_elements(l.words) e(w)
  where nullif(trim(w->>'en'),'') is not null and nullif(trim(w->>'zh'),'') is not null
 ), candidates as materialized(
  select m.u,v.* from members m join public.rw_book_screening s on s.student=m.u and s.decided and not s.familiar
   join vocab v on v.lib=s.library and v.sig=s.signature
  union all
  -- Independent practice material for each class test login, never copied answers.
  select m.u,v.* from members m join rw_private.series_catalog c on c.grade=case when m.cohort like '七年级%' then 7 when m.cohort like '八年级%' then 8 else 9 end
   join vocab v on v.lib=c.library where m.is_test and c.tier=1
 ), unique_words as materialized(
  select distinct on(u,sig) * from candidates order by u,sig,(card->>'writing')::boolean desc,lib
 ), prev as materialized(
  select r.student u,a.sig,max((a.at at time zone 'Asia/Shanghai')::date) studied,
   max((a.at at time zone 'Asia/Shanghai')::date) filter(where not a.ok) missed,
   bool_or(r.day between wk0 and d and b.review) credited
  from rw_private.cycle_runs r join members m on m.u=r.student join rw_private.cycle_answers a on a.run=r.id
  left join rw_private.personal_batches b on b.run=r.id group by 1,2
 ), eligible as (
  select v.*,coalesce(p.credited,false) credited,greatest(p.studied,h.last_day) last_day,
   case when greatest(p.missed,h.missed)>=d-14 and coalesce(h.streak,0)<2 then 1
    when h.observe+7<=d or greatest(h.last_day,p.studied) between d-27 and d-2 then 2
    when greatest(h.last_day,p.studied) is null then 3 else 4 end bucket,
    h.observe
  from unique_words v left join prev p using(u,sig) left join rw_private.pool_memory h on h.student=v.u and h.sig=v.sig
  where not exists(select from rw_private.pool_words pp where pp.student=v.u and pp.sig=v.sig and pp.wk<wk0 and pp.wk>=date '2027-01-04' and (pp.required or exists(select from rw_private.pool_runs rr where rr.student=v.u and rr.wk=pp.wk and rr.part>=4 and pp.sig=any(rr.words)))) and h.mastered is null and (h.observe is null or h.observe+7<=wk0)
 ), ranked as (
  select *,row_number() over(partition by u,bucket order by credited desc,observe nulls last,last_day nulls first,md5(sig||wk0::text||u)) rn
  from eligible
 ), numbered as (
  select *,row_number() over(partition by u order by credited desc,(rn<=case bucket when 1 then 80 when 2 then 60 when 3 then 40 else 20 end) desc,
    last_day nulls first,bucket,rn) n from ranked
 )
 insert into rw_private.pool_words(student,wk,sig,lib,card,seq,required)
 select u,wk0,sig,lib,card||'{"credited":false,"writing":false}'::jsonb,n,n<=50 from numbered where u in(
 select x.u from numbered x group by x.u having count(*)>=50 or not exists(select from rw_private.series_status(x.u) where remaining<>'[]'));
 get diagnostics added=row_count;
 insert into rw_private.pool_words(student,wk,sig,lib,card,seq,required)
 select m.user_id,wk0,k.sig,k.lib,k.card||'{"writing":false,"history":true}'::jsonb,-row_number() over(partition by m.user_id order by k.sig),false
 from public.rw_members m cross join lateral rw_private.month_known(m.user_id,wk0) k
 where extract(day from wk0) between 8 and 21 and m.cohort<>'MySelf' and rw_private.in_class(m.user_id)
 and (not m.is_test or m.test_active) and rw_private.desk_enabled(m.user_id,wk0,1)
 and not exists(select from rw_private.pool_runs z where z.student=m.user_id and z.wk=wk0)
 on conflict do nothing;
 end if;
 with chunks as (
 select student,k,array_agg(sig order by md5(sig||student::text||wk0||k)) words
 from rw_private.pool_words w cross join generate_series(0,3) k
 where wk=wk0 and personal_volume is null and not exists(select from rw_private.pool_runs r where r.student=w.student and r.wk=wk0 and r.part=k)
 and (case when extract(day from wk0)>21 then required and (seq-1)%4=k
 when k in (0,2) then required else seq<0 end)
 group by student,k)
 insert into rw_private.pool_runs(student,wk,day,part,title,words,size)
 select student,wk0,wk0+case when extract(day from wk0)<=21 and k in(1,3) then (k-1)/2 else k end,k,
 case when extract(day from wk0)>21 then '本月错词复习 · 第 '||(k+1)||' 组'
 when k in(1,3) then '本月往周复习 · 第 '||((k+1)/2)||' 轮' else '新词四选一 · 第 '||(1+k/2)||' 轮' end,words,cardinality(words) from chunks;
 return added;
end$function$;
CREATE OR REPLACE FUNCTION rw_private.publish_recall(local_time timestamp without time zone)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare monday date:=date_trunc('week',rw_private.release_day(local_time)::timestamp)::date; added int;
begin
 if local_time is null or local_time<timestamp '2026-12-17 16:00'
 or monday is null or (monday>=date '2026-12-28' and extract(day from monday)>21) then return 0; end if;
 perform pg_advisory_xact_lock(hashtextextended('weekly-recall-'||monday,0));
 with batch as (
  select w.student,w.sig,row_number() over(partition by w.student order by w.seq) i,
    count(*) over(partition by w.student) n
  from rw_private.pool_words w join public.rw_members m on m.user_id=w.student
  where w.wk=monday and w.required and rw_private.desk_enabled(w.student,monday,2) and w.personal_volume is null
   and m.role='student' and m.cohort<>'MySelf' and (not m.is_test or m.test_active) and rw_private.in_class(w.student)
   and not exists(select from rw_private.recall_tasks t where t.student=w.student and t.wk=monday)
 ), portions as (
  select *,case when n<3 then i when i<=round(n*.30) then 1 when i<=round(n*.60) then 2 else 3 end::int k
  from batch where monday<date '2026-12-28'
  union all select b.*,k from batch b cross join (values (1),(3)) v(k) where monday>=date '2026-12-28'
 )
 insert into rw_private.recall_tasks(student,wk,part,day,words)
 select student,monday,k,monday+k,array_agg(sig order by i) from portions group by student,k
 on conflict(student,wk,part) do nothing;
 get diagnostics added=row_count;
 return added;
end$function$;
CREATE OR REPLACE FUNCTION rw_private.pool_card(action text, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); d date:=(now() at time zone 'Asia/Shanghai')::date; monday date:=date_trunc('week',d::timestamp)::date;
 r rw_private.pool_runs; v rw_private.pool_words; res jsonb; q jsonb; right_answer text; answer text; correct boolean; request_id uuid;
 take int; picked text[]; writing boolean; prior rw_private.pool_answers; read_only boolean:=rw_private.in_student_view();
begin
 if not exists(select from public.rw_members where user_id=u and role='student' and (password_changed or read_only) and (not is_test or test_active)) then raise exception '任务未开放';end if;
 if action='pool_add' then
  if read_only or not rw_private.in_class(u) then raise exception '当前不能加量';end if;
  perform pg_advisory_xact_lock(hashtextextended('pool-extra:'||u,0));
  select * into r from rw_private.pool_runs where student=u and wk=monday and part>=4 and hits<size limit 1;
  if found then return jsonb_build_object('id',r.id,'title',r.title,'cycle',true);end if;
  take:=(p->>'amount')::int;
  if monday>=date '2026-12-28' and exists(select from public.rw_members where user_id=u and cohort<>'MySelf') and
   (take<>10 or extract(day from monday)>21 or (select count(*) from rw_private.pool_words where student=u and wk=monday and required)<>50
    or (select count(*) from rw_private.pool_runs where student=u and wk=monday and part in (0,2) and hits=size)<>2
    or exists(select from rw_private.pool_runs where student=u and wk=monday and hits<size)
    or exists(select from rw_private.recall_tasks where student=u and wk=monday and hits<cardinality(words)))
   then raise exception '完成本周50词和全部复习后，每次可加10词';end if;
  if take is null or take<1 then raise exception '请选择有效词数';end if;
  select array_agg(sig order by seq) into picked from (
   select w.sig,w.seq from rw_private.pool_words w where w.student=u and w.wk=monday and not w.required and w.seq>0
   and not exists(select from rw_private.pool_runs z where z.student=u and z.wk=monday and z.part>=4 and w.sig=any(z.words))
   order by w.seq limit take
  ) s;
  if cardinality(picked) is distinct from take then raise exception '可加量词数已变化，请刷新';end if;
  insert into rw_private.pool_runs(student,wk,day,part,title,words,size)
    select u,monday,d,greatest(4,coalesce(max(part)+1,4)),'自主加量',picked,take from rw_private.pool_runs where student=u and wk=monday returning * into r;
  return jsonb_build_object('id',r.id,'title',r.title,'cycle',true);
 end if;
 select * into r from rw_private.pool_runs where id=(p->>'task')::uuid and student=u for update;
 if not found then raise exception '任务未开放';end if;
 if action='answer' then
  if read_only then raise exception '只读查看';end if;
  request_id:=(p->>'id')::uuid;
  select * into prior from rw_private.pool_answers where run=r.id and id=request_id;
  if found then
   select * into v from rw_private.pool_words where student=u and wk=r.wk and sig=prior.sig;
   return jsonb_build_object('ok',prior.ok,'advance',true,'word',case when (v.card->>'writing')::boolean then v.card->>'en' else v.card->>'zh' end)||case when not prior.ok and not coalesce((v.card->>'writing')::boolean,false) then rw_private.cloze_feedback(v.lib,v.card) else '{}'::jsonb end;
  end if;
  if r.hits>=r.size or r.cursor is distinct from (p->>'idx')::int or nullif(trim(p->>'answer'),'') is null or length(p->>'answer')>1000 then raise exception '进度已变化，请重新进入';end if;
 end if;
 if r.hits<r.size then
  select * into strict v from rw_private.pool_words where student=u and wk=r.wk and sig=r.words[r.cursor+1];
  writing:=coalesce((v.card->>'writing')::bool,false);
 end if;
 if action='answer' then
  answer:=p->>'answer';
  right_answer:=case when writing then v.card->>'en' else v.card->>'zh' end;
  correct:=case when writing then rw_private.mastery_norm(answer)=rw_private.mastery_norm(right_answer) else answer=right_answer end;
  if writing and not correct and jsonb_typeof(v.card->'alternatives')='array' then
    select exists(select from jsonb_array_elements_text(v.card->'alternatives') t where rw_private.mastery_norm(t)=rw_private.mastery_norm(answer)) into correct;
  end if;
  insert into rw_private.pool_answers(id,run,idx,sig,ok,response) values(request_id,r.id,r.cursor,v.sig,correct,answer);
  update rw_private.pool_runs set cursor=cursor+1,hits=hits+correct::int,words=case when correct then words else array_append(words,v.sig) end where id=r.id;
  -- A retry can finish the exercise, but never counts as a first-try memory hit.
  if r.cursor<r.size then
   insert into rw_private.pool_memory as h(student,sig,last_day,streak,missed)
   values(u,v.sig,d,correct::int,case when not correct then d end)
   on conflict(student,sig) do update set
    streak=case when not correct then 0 when h.last_day=d then h.streak else h.streak+1 end,
    last_day=d,missed=case when not correct then d else h.missed end,
    observe=case when not correct then null when h.streak>=1 and h.last_day<d then coalesce(h.observe,d) else h.observe end,
    mastered=case when not correct then null when h.observe+7<=d then d else h.mastered end;
  end if;
  return jsonb_build_object('ok',correct,'word',right_answer,'advance',true)||case when not correct and not writing then rw_private.cloze_feedback(v.lib,v.card) else '{}'::jsonb end;
 end if;
 if r.hits<r.size then
  if writing then
   q:=jsonb_build_object('mode','dictation','stem','','meaning',v.card->>'zh','pos',case when v.card->>'en' like '% %' then '英文短语或句子' else '英文单词' end);
  else
   begin
    q:=rw_private.cloze_card(v.lib,v.card,r.id::text||r.cursor);
   exception when raise_exception then
    q:=rw_private.cloze_card((select library from rw_private.series_catalog where grade=7 and tier=1),v.card,r.id::text||r.cursor);
   end;
   q:=q||jsonb_build_object('mode','cloze','base',v.card->>'en','study',true,'phase',case when r.cursor>=r.size then '错题复习' else r.title end);
  end if;
 end if;
 return jsonb_build_object('question',q,'idx',case when r.hits<r.size then r.cursor end,'total',cardinality(r.words),'original',r.size,
 'first',(select count(*) from rw_private.pool_answers a where a.run=r.id and a.idx<r.size and a.ok));
end$function$;
CREATE OR REPLACE FUNCTION rw_private.pool_summary(u uuid, w date)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 with counts as (select count(*) n,count(*) filter(where required) req from rw_private.pool_words where student=u and wk=w and seq>0),
 covered as (select sig from rw_private.pool_words where student=u and wk=w and required and card->>'credited'='true'
 union select a.sig from rw_private.pool_answers a join rw_private.pool_runs r on r.id=a.run where r.student=u and r.wk=w and r.part<4 and a.ok and exists(select from rw_private.pool_words p where p.student=u and p.wk=w and p.sig=a.sig and p.required)),
 ex as (select coalesce(sum(size),0) n,coalesce(sum(hits),0) done,
 (array_agg(id) filter(where hits<size))[1] active from rw_private.pool_runs where student=u and wk=w and part>=4)
 select jsonb_build_object('total',c.n,'required',c.req,'reviewed',(select count(*) from covered),
 'remaining',c.n-c.req-ex.n,'extra',ex.done,'chosen',ex.n,'resume',ex.active,'monthly',w>=date '2026-12-28' and exists(select from public.rw_members where user_id=u and cohort<>'MySelf'),'monthcount',(select count(distinct a.sig) from rw_private.pool_answers a join rw_private.pool_runs r on r.id=a.run where r.student=u and r.wk between date_trunc('month',w)::date and w and extract(day from r.wk)<=21 and a.ok and (r.part=2 or r.part>=4) and r.hits=r.size and not exists(select from rw_private.pool_runs q where q.student=u and q.wk=r.wk and q.part in(0,2) and q.hits<q.size) and not exists(select from rw_private.recall_tasks rt where rt.student=u and rt.wk=r.wk and rt.hits<cardinality(rt.words))))
 from counts c,ex where c.n>0
$function$;
CREATE OR REPLACE FUNCTION rw_private.pool_items(u uuid, a date, b date)
 RETURNS SETOF jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object('id',id,'date',day,'kind','form','cycle',true,'pool',true,'part',part,
 'title',title,'done',hits,'total',size,'complete',hits=size,'upcoming',day>(now() at time zone 'Asia/Shanghai')::date,
 'planned',day>(now() at time zone 'Asia/Shanghai')::date,'entries',size)
 from rw_private.pool_runs where student=u and day between a and b and part<4
 union all select jsonb_build_object('id',id,'date',day,'kind','form','cycle',true,'recall',true,'part',part,
 'title',case when wk>=date '2027-01-04' then '生词口答 · 第 '||((part+1)/2)||' 轮' else '生词口答 · 第 '||part||' 天' end,'done',hits,'total',cardinality(words),'complete',hits=cardinality(words),
 'upcoming',day>(now() at time zone 'Asia/Shanghai')::date,'planned',day>(now() at time zone 'Asia/Shanghai')::date,'entries',cardinality(words))
 from rw_private.recall_tasks where student=u and day between a and b
 union all select jsonb_build_object('id',id,'date',day,'kind','form','cycle',true,'desk',kind,
 'desk_origin',origin,'title',title,'done',done,'total',jsonb_array_length(cards),'complete',done=jsonb_array_length(cards),
 'upcoming',day>(now() at time zone 'Asia/Shanghai')::date,'planned',day>(now() at time zone 'Asia/Shanghai')::date,'entries',jsonb_array_length(cards))
 from rw_private.desk_tasks where student=u and day between a and b
$function$;

create or replace function rw_private.week_print(u uuid,mon date)
returns jsonb language sql stable set search_path='' as $$
 with pool as (
 select w.sig,w.card,w.seq,w.wk,case when w.wk=mon then 1 else 2 end priority
 from rw_private.pool_words w where student=u and wk between date_trunc('month',mon)::date and mon
 and (w.required or exists(select from rw_private.pool_runs r where r.student=u and r.wk=w.wk and r.part>=4 and w.sig=any(r.words)))
 ), marked as (
 select s.signature sig,l.words->s.word_index||jsonb_build_object('book',l.title,'sourceNo',s.word_index+1) card,s.word_index seq,
 date_trunc('week',s.updated_at at time zone 'Asia/Shanghai')::date wk,case when (s.updated_at at time zone 'Asia/Shanghai')::date>=mon then 0 else 3 end priority
 from public.rw_book_screening s join public.rw_libraries l on l.id=s.library and not l.retired_reading
 where s.student=u and s.decided and not s.familiar and (s.updated_at at time zone 'Asia/Shanghai')::date between date_trunc('month',mon)::date and mon+6
 and rw_private.screen_signature(l.words->s.word_index)=s.signature
 ), items as (
 select distinct on(sig) * from (select * from marked union all select * from pool) j order by sig,priority,wk desc
 ), ranked as (
 select *,row_number() over(order by priority,wk desc,seq,sig) n from items
 )
 select coalesce(jsonb_agg(jsonb_build_object('en',card->>'en','zh',card->>'zh','pos',card->>'pos','book',card->>'book','sourceNo',coalesce((card->>'sourceNo')::int,n),'forms',card->'forms','source_forms',card->>'source_forms','phonetic',coalesce(nullif(card->>'phonetic',''),card->>'source_phonetic'),'current',wk=mon,'screened',priority=0) order by n),'[]') from ranked where n<=200
$$;
CREATE OR REPLACE FUNCTION public.rw_learning_profile(p_view text DEFAULT 'summary'::text, p_student uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare caller uuid:=auth.uid();u uuid:=coalesce(p_student,caller);
 d date:=(now() at time zone 'Asia/Shanghai')::date; lo date; result jsonb;
begin
 if caller is null or not exists(select from public.rw_members where role='student' and user_id=u and (not is_test or test_active) and
    ((u=caller and password_changed) or (not is_test and exists(select from public.rw_members where user_id=caller and role='teacher'))))
 then raise exception '无权读取学习记录' using errcode='42501'; end if;
 if p_view='weekly_sheet' then return rw_private.week_print(u,date_trunc('week',d::timestamp)::date);end if;
 if p_view='recent' then
  return coalesce((select jsonb_agg(r order by r.at desc) from (select en,zh,ok,at,activity from rw_private.profile_attempts(u)
    where en<>'' and activity not in ('组测','词书测评') order by at desc limit 100)r),'[]');
 elsif p_view='weekly' then
  with mine as materialized (
   select * from rw_private.pool_words where student=u and wk=date_trunc('week',d::timestamp)::date and required
  ), lookup as materialized (
   select l.id,l.title,rw_private.screen_signature(e.w) sig,min(e.i) i from public.rw_libraries l
   cross join lateral jsonb_array_elements(l.words) with ordinality e(w,i)
   where l.id in(select lib from mine) group by 1,2,3
  )
  select coalesce(jsonb_agg(m.card||jsonb_strip_nulls(jsonb_build_object('book',b.title,'sourceNo',b.i))
   order by m.seq),'[]') into result from mine m left join lookup b on b.id=m.lib and b.sig=m.sig;
  return result;
 elsif p_view='today' then
  return coalesce((select jsonb_agg(r order by r.at desc) from (
    select lower(regexp_replace(trim(word),'\s+',' ','g')) en,min(at) at
    from rw_private.daily_word_events(u,d::timestamp at time zone 'Asia/Shanghai',now()+interval '1 microsecond')
    where trim(word)<>'' group by 1)r),'[]');
 elsif p_view='counts' then
  return jsonb_build_object('wrong',(select count(distinct lower(trim(en))) from rw_private.profile_attempts(u) where not ok and trim(en)<>''));
 elsif p_view='wrong' then
  -- Only attribute an old mistake when this student's books identify a unique entry.
  with mistakes as (
    select min(a.en) en,coalesce(max(nullif(a.zh,'')),max(c.meaning)) zh,count(*) misses,max(a.at) at
    from rw_private.profile_attempts(u) a left join public.rw_review_cards c on c.student=u and c.word=a.en
    where not a.ok and trim(a.en)<>'' group by lower(trim(a.en))
  ), lookup as materialized (
   select e.w->>'en' en,e.w->>'zh' zh,min(l.title) title,min(e.i) i,
    min(e.w->>'pos') pos,min(coalesce(e.w->>'phonetic',e.w->>'source_phonetic')) phonetic
   from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) with ordinality e(w,i)
   where l.id in(select library from public.rw_book_screening where student=u union select lib from rw_private.pool_words where student=u)
   group by 1,2 having count(*)=1
  )
  select coalesce(jsonb_agg(to_jsonb(r)||jsonb_strip_nulls(jsonb_build_object(
    'book',b.title,'sourceNo',b.i,'pos',b.pos,'phonetic',b.phonetic)) order by r.misses desc,r.at desc),'[]')
   into result from mistakes r left join lookup b on b.en=r.en and b.zh=r.zh;
  return result;
 elsif p_view='unknown' then
  with src as materialized (
   select distinct on(s.signature) s.signature,s.library,s.word_index,s.updated_at from public.rw_book_screening s
   where s.student=u and s.decided and not s.familiar order by s.signature,s.updated_at,s.library
  ), books as materialized (
   select l.id,l.title,w.v,idx-1 i,rw_private.screen_signature(w.v) sig
   from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) with ordinality w(v,idx)
   where l.id in (select library from src)
  )
  select coalesce(jsonb_agg(v||jsonb_build_object('book',title,'bookId',id,'sourceNo',i+1) order by title,i),'[]') into result from (
   select distinct on(s.signature) b.* from src s join books b on b.id=s.library and b.sig=s.signature order by s.signature,b.i
  ) picked;
  return result;
 elsif p_view is null or p_view not in ('summary','week','month','year') then raise exception '无效的学习记录范围';end if;
 -- Find the first verified pass after a screening decision, across ALL dates.
 -- Legacy attempts without a matching meaning are not evidence of acquisition.
 lo:=date_trunc(case when p_view='summary' then 'year' else p_view end,d::timestamp)::date;
 with known_unknown as materialized (
   select signature,min(updated_at) screened from public.rw_book_screening where student=u and decided and not familiar group by signature
 ), attempts as materialized (
   select * from rw_private.profile_attempts(u) where en<>''
 ), first_pass as materialized (
   select s.signature,min(a.en) en,max(a.zh) zh,min(a.at) at,(min(a.at) at time zone 'Asia/Shanghai')::date passed
   from attempts a
   join known_unknown s on a.ok and s.signature=a.sig and a.at>=s.screened
   group by s.signature
 ), days as (
   select (at at time zone 'Asia/Shanghai')::date dt,count(distinct lower(regexp_replace(trim(word),'\s+',' ','g'))) n
   from rw_private.daily_word_events(u,'-infinity',now()+interval '1 microsecond') where trim(word)<>'' group by 1
 ), streak as (select dt,n,dt+row_number() over(order by dt desc)::int anchor from days)
 select case when p_view='summary' then jsonb_build_object(
  'week',(select count(*) from first_pass where passed>=date_trunc('week',d::timestamp)::date),
  'month',(select count(*) from first_pass where passed>=date_trunc('month',d::timestamp)::date),
  'year',(select count(*) from first_pass where passed>=lo),
  'unknown',(select count(*) from known_unknown),
  'wrong',(select count(distinct lower(trim(en))) from attempts where not ok and trim(en)<>''),
  'days',(select count(*) from days),'today',coalesce((select n from days where dt=d),0),
  'streak',(select count(*) from streak where anchor=(select max(dt)+1 from days) and anchor>=d),
  'recent',(select max(dt) from days),
  'lastClass',(select max(passed_at) from public.rw_class_passes where student=u),
  'weekly',(select count(*) from rw_private.pool_words where student=u and wk=date_trunc('week',d::timestamp)::date and required)
 ) else (select coalesce(jsonb_agg(jsonb_build_object('en',en,'zh',zh,'at',at) order by at desc),'[]') from first_pass where passed>=lo) end into result;
 return result;
end$function$;
CREATE OR REPLACE FUNCTION public.rw_class_word_sheets(p_cohort text, p_scope text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare mon date:=date_trunc('week',now() at time zone 'Asia/Shanghai')::date; result jsonb;
begin
 if not exists(select from public.rw_members where user_id=auth.uid() and role='teacher')
    or rw_private.in_student_view() then
  raise exception '仅教师可下载班级生词单' using errcode='42501';
 end if;
 if p_scope is null or p_scope not in ('week','all','month') or nullif(trim(p_cohort),'') is null
 then raise exception '请选择班级和范围'; end if;
 with roster as materialized (
  select user_id,display_name from public.rw_members where role='student' and not is_test
   and coalesce(cohort,'待分班')=p_cohort and rw_private.in_class(user_id)
 ), chosen as (
  select r.student,unnest(r.words[1:r.size]) sig from rw_private.pool_runs r
  join roster m on m.user_id=r.student where p_scope='week' and r.wk=mon and r.part>=4
 ), weekly as materialized (
  select w.* from rw_private.pool_words w join roster m on m.user_id=w.student
  where p_scope='week' and w.wk=mon and (w.required or exists(
   select from chosen c where c.student=w.student and c.sig=w.sig))
 ), marked as materialized (
  select s.student,s.library,s.signature from public.rw_book_screening s
  join roster m on m.user_id=s.student where p_scope='all' and s.decided and not s.familiar
 ), books as materialized (
  select l.id,l.category,l.title,i,w,rw_private.screen_signature(w) sig
  from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) with ordinality e(w,i)
  where l.id in(select library from marked union select lib from weekly)
    and nullif(trim(w->>'en'),'') is not null and nullif(trim(w->>'zh'),'') is not null
 ), unique_unknown as (
  select distinct on(s.student,b.sig) s.student,b.w,b.title,b.i
  from marked s join books b on s.library=b.id and s.signature=b.sig
  order by s.student,b.sig,(b.category='writing') desc,b.id,b.i
 ), selected as (
  select w.student,w.card,w.seq::bigint n,coalesce(b.title,w.card->>'book') title,b.i
  from weekly w left join (select id,sig,title,min(i) i from books group by id,sig,title) b
   on b.id=w.lib and b.sig=w.sig
  union all
  select student,w,row_number() over(partition by student order by title,i,w->>'en'),title,i from unique_unknown
 ), lists as (
  select student,jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
   'n',n,'book',title,'sourceNo',i,'source_forms',card->>'source_forms','en',card->>'en','zh',card->>'zh','pos',card->>'pos',
   'phonetic',coalesce(nullif(card->>'phonetic',''),card->>'source_phonetic'),'forms',card->'forms'
  )) order by n) words from selected group by student
 )
 select jsonb_build_object('week',mon,'end',mon+6,'scope',p_scope,'cohort',p_cohort,'students',
 coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',m.display_name,'words',case when p_scope='month' then rw_private.week_print(m.user_id,mon) else coalesce(l.words,'[]'::jsonb) end)
 order by m.display_name,m.user_id),'[]'::jsonb)) into result from roster m left join lists l on l.student=m.user_id;
 return result;
end $function$;

create or replace function rw_private.week_pending(u uuid,w date)
returns integer language sql stable set search_path='' as $$
 select count(distinct s.signature)::int from public.rw_book_screening s
 join public.rw_libraries l on l.id=s.library and not l.retired_reading
 left join rw_private.pool_memory h on h.student=u and h.sig=s.signature
 where s.student=u and s.decided and not s.familiar and h.mastered is null and (h.observe is null or h.observe+7<=w)
 and rw_private.screen_signature(l.words->s.word_index)=s.signature
 and not exists(select from rw_private.pool_words p where p.student=u and p.sig=s.signature and p.wk>=date '2027-01-04' and p.wk<w
 and (p.required or exists(select from rw_private.pool_runs z where z.student=u and z.wk=p.wk and z.part>=4 and p.sig=any(z.words))))
$$;
create or replace function rw_private.screen_week()
returns date language sql stable set search_path='' as $$
 select date_trunc('week',(now() at time zone 'Asia/Shanghai')+interval '14 hours')::date
$$;
CREATE OR REPLACE FUNCTION rw_private.assign_next_handbook(p_student uuid, p_library uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 m public.rw_members; d date:=(now() at time zone 'Asia/Shanghai')::date;
 teacher uuid; nxt record; size int;
begin
 -- Fast path for the per-word RPC. Only whole books can unlock a new tier.
 if p_library is not null then
  select jsonb_array_length(words) into size from public.rw_libraries l where l.id=p_library
    and exists(select from rw_private.series_catalog c where c.library=l.id);
  if not found or (select count(*) from public.rw_book_screening s where s.student=p_student and s.library=p_library and s.decided)<size then return false;end if;
 end if;
 select * into m from public.rw_members where user_id=p_student and role='student' and (not is_test or test_active) and rw_private.in_class(user_id);
 if not found then return false;end if;
 perform pg_advisory_xact_lock(hashtextextended('next-handbook:'||p_student,0));
 -- Only an enrolled series can continue. Self study cannot start assignments.
 select p.created_by into teacher from public.rw_pinned_tasks p
 join rw_private.series_catalog c on c.library=p.library
 where p.active and p.kind='screening' and p.recipient=p_student and p.starts_on<=d
 and (p.cohort is null or p.cohort=m.cohort) and (p_library is null or p.library=p_library)
 order by p.starts_on desc,p.id limit 1;
 if not found then return false;end if;
 if rw_private.screen_week()>=date '2026-12-28' then
  if extract(day from rw_private.screen_week())>21 or rw_private.week_pending(p_student,rw_private.screen_week())>=50 then return false;end if;
 elsif (select count(distinct s.signature) from public.rw_book_screening s
      join public.rw_libraries l on l.id=s.library and not l.retired_reading
      left join rw_private.pool_memory h on h.student=s.student and h.sig=s.signature
      where s.student=p_student and s.decided and not s.familiar and h.mastered is null
       and (h.observe is null or h.observe+7<=d)
       and (rw_private.screen_signature(l.words->s.word_index)=s.signature
          or exists(select from jsonb_array_elements(l.words) e where rw_private.screen_signature(e)=s.signature)))>=150 then return false;end if;
 select * into nxt from rw_private.series_status(p_student) h where h.remaining<>'[]'
  and (select count(*) from rw_private.series_status(p_student) prior where prior.level<h.level and prior.remaining='[]')=h.level-1
  order by h.level limit 1;
 if not found then return false;end if;
 -- Keep any ongoing series assignment, including a teacher's manual redo.
 if exists(select from public.rw_pinned_tasks p join rw_private.series_catalog c on c.library=p.library
   where p.active and p.kind='screening' and (p.recipient is null or p.recipient=p_student)
   and (p.cohort is null or p.cohort=m.cohort) and coalesce(p.ends_on,'infinity')>=d
   and (p.library=nxt.lib or (p.starts_on<=d and not (rw_private.pin_progress(p.id,p_student)->>'complete')::boolean))) then return false;end if;
 -- Don't automatically undo a teacher's explicit withdrawal.
 if (select not p.active from public.rw_pinned_tasks p where p.recipient=p_student and p.kind='screening' and p.library=nxt.lib
     order by p.created_at desc,p.id limit 1) then return false;end if;
 insert into public.rw_pinned_tasks(recipient,title,instructions,cohort,kind,library,starts_on,created_by)
 values(p_student,nxt.short_title||' · 全书生词筛选','接续筛词 · 本周筛满 50 个生词后暂停。',m.cohort,'screening',nxt.lib,d,teacher);
 -- Existing deferred trigger mirrors the pin and generates three review batches.
 return true;
end$function$;
CREATE OR REPLACE FUNCTION public.rw_screen_book(p_action text, p_library uuid, p_index integer DEFAULT NULL::integer, p_token uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare sw date:=rw_private.screen_week(); pause_now boolean:=false;u uuid:=auth.uid();words jsonb;w jsonb;sig text;r public.rw_book_screening;
begin
if not exists(select 1 from public.rw_members where user_id=u and role='student' and (password_changed or rw_private.in_student_view())) then raise exception '请使用已改密的学生账号';end if;
select l.words into words from public.rw_libraries l where l.id=p_library;
if words is null then raise exception '词书不存在';end if;
if p_action='list' then return jsonb_build_object('week_full',sw>=date '2027-01-04' and extract(day from sw)<=21
 and exists(select from rw_private.series_catalog where library=p_library)
 and exists(select from public.rw_members where user_id=u and cohort<>'MySelf' and not is_test)
 and exists(select from rw_private.pool_words where student=u and wk=sw and required group by student having count(*)>=50),'rows',(select coalesce(jsonb_agg(jsonb_build_object('index',x.idx-1,'familiar',rs.familiar,'decided',rs.decided,'word',x.w->>'en','meaning',x.w->>'zh') order by x.idx),'[]') from jsonb_array_elements(words) with ordinality x(w,idx) join public.rw_book_screening rs on rs.student=u and rs.library=p_library and rs.signature=rw_private.screen_signature(x.w) and not exists(
  select from rw_private.screen_round rd join public.rw_pinned_tasks t on t.id=rd.pin
  where rd.student=u and rd.library=p_library and t.active and (t.ends_on is null or t.ends_on>=(now() at time zone 'Asia/Shanghai')::date)
  and not(rd.marked ? rs.signature))));end if;
if p_index is null or p_index<0 or p_index>=jsonb_array_length(words) then raise exception '词条范围无效';end if;
w:=words->p_index;sig:=rw_private.screen_signature(w);
insert into public.rw_book_screening(student,library,signature,word_index) values(u,p_library,sig,p_index) on conflict do nothing;
select * into r from public.rw_book_screening where student=u and library=p_library and signature=sig for update;
if p_action='reveal' then
 update public.rw_book_screening set revealed=gen_random_uuid(),updated_at=now() where student=u and library=p_library and signature=sig returning * into r;
 return jsonb_build_object('word',w->>'en','meaning',w->>'zh','token',r.revealed);
elsif p_action='confirm' then
 if p_token is null or r.revealed is distinct from p_token then raise exception '请先点认识并核对词义';end if;
 update public.rw_book_screening set familiar=true,decided=true,updated_at=now() where student=u and library=p_library and signature=sig;
elsif p_action='unknown' then
 update public.rw_book_screening set familiar=false,decided=true,revealed=null,updated_at=now() where student=u and library=p_library and signature=sig;
else raise exception '不支持的操作';end if;

    update rw_private.screen_round rd set marked=rd.marked||jsonb_build_object(sig,p_action='confirm')
    from public.rw_pinned_tasks t where t.id=rd.pin and rd.student=u and rd.library=p_library and t.active
    and (t.ends_on is null or t.ends_on>=(now() at time zone 'Asia/Shanghai')::date);
    if sw>=date '2027-01-04' and extract(day from sw)<=21 and p_action='unknown'
     and exists(select from rw_private.series_catalog where library=p_library)
     and exists(select from public.rw_members where user_id=u and cohort<>'MySelf')
    then
     pause_now:=rw_private.week_pending(u,sw)>=50;
     if pause_now and not exists(select from rw_private.pool_words where student=u and wk=sw and required) then
      perform rw_private.publish_pool(sw);perform rw_private.publish_recall(sw+time '10:00');
     end if;
    end if;
    perform rw_private.assign_next_handbook(u,p_library);return jsonb_build_object('ok',true,'week_full',pause_now);
end $function$;

revoke all on function rw_private.month_known(uuid,date),rw_private.month_misses(date),rw_private.week_print(uuid,date),rw_private.week_pending(uuid,date),rw_private.screen_week() from public,anon,authenticated;
create or replace function rw_private.audit_month50(w date) returns void language plpgsql set search_path='' as $$
declare lastweek boolean:=extract(day from w)>21;
begin
 if exists(select from rw_private.pool_words where wk=w and personal_volume is null group by student
 having count(*) filter(where required)>case when lastweek then 150 else 50 end) then raise exception 'monthly cap %',w;end if;
 if exists(with actual as (
 select student,x sig,part from rw_private.pool_runs z cross join lateral unnest(z.words[1:z.size]) x
 where wk=w and part<4 and exists(select from public.rw_members where user_id=z.student and cohort<>'MySelf')
 union all select student,x,part+10 from rw_private.recall_tasks cross join lateral unnest(words) x where wk=w
 ), expected as (
 select student,sig,k from rw_private.pool_words p cross join lateral unnest(case
 when lastweek then array[((seq-1)%4)::integer]
 when seq<0 then array[1,3] when rw_private.desk_enabled(student,w,2) then array[0,2,11,13] else array[0,2] end) k
 where wk=w and personal_volume is null and (required or seq<0)
 ) (select * from actual except all select * from expected) union all (select * from expected except all select * from actual))
 then raise exception 'monthly vocabulary mismatch %',w;end if;
 if exists(select from rw_private.pool_runs r join public.rw_members m on m.user_id=r.student where wk=w and cohort<>'MySelf'
 and (case when part>=4 then size<>10 else day<>w+case when not lastweek and part in (1,3) then (part-1)/2 else part end end))
 or exists(select from rw_private.recall_tasks where wk=w and day<>w+part) then raise exception 'wrong dates or bonus %',w;end if;
 raise notice 'verified monthly plan %',w;
end $$;
revoke all on function rw_private.audit_month50(date) from public,anon,authenticated;
CREATE OR REPLACE FUNCTION rw_private.handbook_screen_path(p_student uuid)
 RETURNS TABLE(level integer, lib uuid, short_title text, remaining jsonb)
 LANGUAGE sql STABLE SET search_path TO ''
AS $function$
 with progress as materialized (select * from rw_private.series_status(p_student))
 select p.level,p.lib,p.short_title,p.remaining from progress p
 where (select count(*) from progress q where q.level<p.level and q.remaining='[]')=p.level-1
 and (select count(distinct s.signature) from progress q join public.rw_book_screening s on s.library=q.lib
 where q.level<p.level and s.student=p_student and s.decided and not s.familiar
 and not exists(select from rw_private.pool_words a where a.student=p_student and a.sig=s.signature and a.required and a.wk>=date '2027-01-04' and a.wk<rw_private.screen_week()))<50
 order by p.level
$function$;
notify pgrst,'reload schema';
commit;
