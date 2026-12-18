-- Preserve roster checks, ordering and optional study selection. No stored progress is changed.
begin;
set local lock_timeout='5s';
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
 if p_scope is null or p_scope not in ('week','all') or nullif(trim(p_cohort),'') is null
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
 coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',m.display_name,'words',coalesce(l.words,'[]'::jsonb))
 order by m.display_name,m.user_id),'[]'::jsonb)) into result from roster m left join lists l on l.student=m.user_id;
 return result;
end $function$;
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

revoke all on function public.rw_class_word_sheets(text,text),public.rw_learning_profile(text,uuid) from public,anon;
grant execute on function public.rw_class_word_sheets(text,text),public.rw_learning_profile(text,uuid) to authenticated;
commit;
