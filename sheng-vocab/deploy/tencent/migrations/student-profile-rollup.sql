-- Read-only profile for the student and the existing teacher preview.
-- Neither the classroom task generator nor the shared check-in definition changes.
begin;
set local lock_timeout='5s';
create or replace function rw_private.profile_attempts(u uuid)
returns table(sig text,en text,zh text,ok boolean,at timestamptz,activity text)
language sql stable set search_path='' as $$
 select a.sig,r.queue->a.idx->>'en',r.queue->a.idx->>'zh',a.ok,a.at,'周期练习'
 from rw_private.cycle_answers a join rw_private.cycle_runs r on r.id=a.run where r.student=u
 union all
 select a.sig,w.card->>'en',w.card->>'zh',a.ok,a.at,'生词复习'
 from rw_private.pool_answers a join rw_private.pool_runs r on r.id=a.run join rw_private.pool_words w
 on w.student=r.student and w.wk=r.wk and w.sig=a.sig where r.student=u
 union all
 select w.sig,w.card->>'en',w.card->>'zh',a.ok,a.at,'口答'
 from rw_private.recall_answers a join rw_private.recall_tasks t on t.id=a.task join rw_private.pool_words w
 on w.student=t.student and w.wk=t.wk and w.sig=t.words[a.idx+1] where t.student=u
 union all
 select rw_private.screen_signature(v),v->>'en',v->>'zh',true,passed_at,'课堂过关'
 from (select g.words->(c.word_index-1) v,c.passed_at from public.rw_class_passes c join public.rw_class_goals g on g.id=c.goal where c.student=u
 union all select g.words->(c.word_index-1),c.passed_at from public.rw_weekly_checks c join public.rw_weekly_items i on c.item=i.id
 join public.rw_weekly_targets t on i.target=t.id join public.rw_class_goals g on g.id=t.goal where c.student=u) c
 union all
 select md5((a->>'word')||chr(10)||(a->>'meaning')),a->>'word',a->>'meaning',(a->>'correct')::bool,b.at,'词书测评'
 from public.rw_book_tests b cross join lateral jsonb_array_elements(b.answers) a
 where b.student=u and coalesce(a->>'assisted','false')='false'
 union all
 select md5((a->>'word')||chr(10)||v.meaning),a->>'word',v.meaning,(a->>'correct')::bool,b.at,'组测'
 from public.rw_group_tests b cross join lateral jsonb_array_elements(b.answers) a left join public.rw_review_cards v on v.student=b.student and v.word=a->>'word' where b.student=u
 union all
 select md5(a.word||chr(10)||v.meaning),a.word,v.meaning,a.correct,a.at,'背词' from public.rw_answers a left join public.rw_review_cards v on v.student=a.student and v.word=a.word where a.student=u
$$;
revoke all on function rw_private.profile_attempts(uuid) from public,anon,authenticated;

create or replace function public.rw_learning_profile(p_view text default 'summary',p_student uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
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
  return coalesce((select jsonb_agg(card order by seq) from rw_private.pool_words where student=u and wk=date_trunc('week',d::timestamp)::date and required),'[]');
 elsif p_view='today' then
  return coalesce((select jsonb_agg(r order by r.at desc) from (
    select lower(regexp_replace(trim(word),'\s+',' ','g')) en,min(at) at
    from rw_private.daily_word_events(u,d::timestamp at time zone 'Asia/Shanghai',now()+interval '1 microsecond')
    where trim(word)<>'' group by 1)r),'[]');
 elsif p_view='counts' then
  return jsonb_build_object('wrong',(select count(distinct lower(trim(en))) from rw_private.profile_attempts(u) where not ok and trim(en)<>''));
 elsif p_view='wrong' then
  return coalesce((select jsonb_agg(r order by r.misses desc,r.at desc) from (
    select min(a.en) en,coalesce(max(nullif(a.zh,'')),max(c.meaning)) zh,count(*) misses,max(a.at) at
    from rw_private.profile_attempts(u) a left join public.rw_review_cards c on c.student=u and c.word=a.en
    where not a.ok and trim(a.en)<>'' group by lower(trim(a.en)))r),'[]');
 elsif p_view='unknown' then
  with src as materialized (
   select distinct on(s.signature) s.signature,s.library,s.word_index,s.updated_at from public.rw_book_screening s
   where s.student=u and s.decided and not s.familiar order by s.signature,s.updated_at,s.library
  ), books as materialized (
   select l.id,l.title,w.v,idx-1 i,rw_private.screen_signature(w.v) sig
   from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) with ordinality w(v,idx)
   where l.id in (select library from src)
  )
  select coalesce(jsonb_agg(v||jsonb_build_object('book',title,'bookId',id) order by title,i),'[]') into result from (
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
end$$;
revoke all on function public.rw_learning_profile(text,uuid) from public,anon;
grant execute on function public.rw_learning_profile(text,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
