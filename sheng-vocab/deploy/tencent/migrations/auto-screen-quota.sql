begin;
-- Review weeks prepare the next intake, without adding review-week homework.
create or replace function rw_private.intake_week(w date) returns date language sql immutable set search_path='' as $$
 select case when extract(day from w)<=21 then w
 else date_trunc('week',date_trunc('month',w::timestamp)+interval '1 month 6 days')::date end
$$;
create or replace function rw_private.screen_gap(u uuid,w date) returns integer language sql stable set search_path='' as $$
 with target as (select rw_private.intake_week(w) d), known as (
 select distinct p.sig from target t join rw_private.pool_words p
 on p.student=u and p.required and p.personal_volume is null and p.wk between date_trunc('month',t.d::timestamp)::date and t.d
 and extract(day from p.wk)<=21
 ), available as (
 select sig from known union
 select s.signature from target t join public.rw_book_screening s on s.student=u and s.decided and not s.familiar
 join public.rw_libraries l on l.id=s.library and not l.retired_reading
 left join rw_private.pool_memory h on h.student=s.student and h.sig=s.signature
 where h.mastered is null and (h.observe is null or h.observe+7<=t.d)
 and rw_private.screen_signature(l.words->s.word_index)=s.signature
 and not exists(select from rw_private.pool_words p where p.student=u and p.sig=s.signature and p.wk>=date '2027-01-04' and p.wk<t.d
 and (p.required or exists(select from rw_private.pool_runs z where z.student=u and z.wk=p.wk and z.part>=4 and p.sig=any(z.words))))
 )
 select greatest(0,150-count(*)::int) from available
$$;
revoke all on function rw_private.screen_gap(uuid,date),rw_private.intake_week(date) from public,anon,authenticated;
-- Patch only quota gates; keep existing enrolment, withdrawal and row access checks.
do $$
declare f text;g text;
begin
 f:=pg_get_functiondef('rw_private.assign_next_handbook(uuid,uuid)'::regprocedure);
 g:=replace(f,'extract(day from rw_private.screen_week())>21 or rw_private.week_pending(p_student,rw_private.screen_week())>=50','rw_private.screen_gap(p_student,rw_private.screen_week())=0');
 g:=replace(g,'本周筛满 50 个生词后暂停。','每周学习 50 词，筛够每月 150 词后暂停。');
 if position('rw_private.screen_gap' in g)=0 then raise exception 'unexpected assignment function';end if;
 g:=replace(g,'select jsonb_array_length(words) into size','select (select count(distinct rw_private.screen_signature(x)) from jsonb_array_elements(words) x) into size');
 execute g;
 f:=pg_get_functiondef('public.rw_screen_book(text,uuid,integer,uuid)'::regprocedure);
 if position('rw_private.screen_gap' in f)=0 then
 g:=replace(f,'sw>=date ''2027-01-04'' and extract(day from sw)<=21
 and exists','exists');
 g:=replace(g,'and exists(select from rw_private.pool_words where student=u and wk=sw and required group by student having count(*)>=50)','and rw_private.screen_gap(u,sw)=0');
 g:=replace(g,'if sw>=date ''2027-01-04'' and extract(day from sw)<=21 and p_action=''unknown''','if p_action=''unknown''');
 g:=replace(g,'pause_now:=rw_private.week_pending(u,sw)>=50;
     if pause_now and not exists','pause_now:=rw_private.screen_gap(u,sw)=0;
     if sw>=date ''2027-01-04'' and extract(day from sw)<=21 and not exists');
 g:=replace(g,'wk=sw and required) then','wk=sw and required) and rw_private.week_pending(u,sw)>=50 then');
 if g like '%if pause_now and%' or position('pause_now:=rw_private.screen_gap' in g)=0 or position('and rw_private.screen_gap' in g)=0 then raise exception 'unexpected screening function';end if;
 execute g;
 end if;
end$$;
alter table rw_private.series_catalog drop constraint series_catalog_tier_check;
alter table rw_private.series_catalog add constraint series_catalog_tier_check check(tier between 1 and 8);
insert into rw_private.series_catalog(grade,tier,library,label)
select g,t,l.id,case t when 6 then 'G'||g||'完型400高频词' when 7 then '核心动词150' else '不规则动词50' end
from generate_series(7,9) g cross join generate_series(6,8) t
join public.rw_libraries l on not l.retired_reading
where l.title=case t when 6 then '2026年秋季｜'||substr('七八九',g-6,1)||'年级｜完型｜300词＋100短语'
 when 7 then '2026年秋季｜四大基础时态核心动词库｜150条' else '2026年秋季｜高频不规则动词｜50条' end
on conflict(grade,tier) do nothing;
do $$begin if (select count(*) from rw_private.series_catalog)<>24 then raise exception 'missing series';end if;end$$;
create table if not exists rw_private.external_series_grade(student uuid primary key references public.rw_members(user_id) on delete cascade,grade int check(grade in(7,8,9)));
revoke all on rw_private.external_series_grade from public,anon,authenticated;
do $$declare f text;begin
 f:=pg_get_functiondef('rw_private.series_status(uuid)'::regprocedure);
 if position('external_series_grade' in f)=0 then
 execute replace(f,'then 9 end','then 9 when m.cohort=''外部学生'' then (select grade from rw_private.external_series_grade where student=p_student) end');
 end if;
end$$;
notify pgrst,'reload schema';
commit;
