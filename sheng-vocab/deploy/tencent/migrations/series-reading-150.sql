-- 2026-12-16. Tencent only. Retain library IDs, signatures, and screening history.
begin;
set local lock_timeout='5s';
create table if not exists rw_private.series_catalog (
 grade int not null check (grade in (7,8,9)), tier int not null check (tier between 1 and 6),
 library uuid not null references public.rw_libraries(id), label text not null,
 primary key(grade,tier),unique(grade,library)
);
revoke all on rw_private.series_catalog from public,anon,authenticated;
with grades(g,c) as (values (7,'七'),(8,'八'),(9,'九'))
insert into rw_private.series_catalog(grade,tier,library,label)
select g,t,l.id,short_name
from grades cross join lateral (values
 (1,'基础突破词汇手册512','基础突破512'),
 (2,'进阶提升词汇手册243','进阶提升243'),
 (3,'高分冲刺词汇手册178','高分冲刺178'),
 (4,case when g=7 then '深外七上期中 · 完形95%词汇' else 'G'||g||'完型95%词汇补充包' end,
   case when g=7 then '七中真题完型补充包' else 'G'||g||'完型95%补充包' end),
 (5,'2026年秋季｜'||c||'年级｜阅读｜300词＋100短语','G'||g||'基础阅读400'),
 (6,'G'||g||'阅读95%词汇补充包','G'||g||'阅读95%补充包')
) x(t,full_name,short_name)
join public.rw_libraries l on l.title=x.full_name and jsonb_array_length(l.words)>0
on conflict(grade,tier) do update set label=excluded.label where series_catalog.library=excluded.library;
do $$begin
 if (select count(*) from rw_private.series_catalog)<>18 then raise exception 'Incomplete series catalog';end if;
end$$;
update public.rw_libraries l set book=substr('七八九',c.grade-6,1)||'年级｜'||
 case when c.tier=4 then '完型填空｜完型词汇补充包' else '阅读理解｜阅读词汇补充包' end
from rw_private.series_catalog c where c.library=l.id and
 ((c.tier=4 and c.grade>7 and l.book='通用类 · 完型填空') or (c.tier=6 and l.book like '_年级｜阅读理解｜阅读词汇补充包' and left(l.book,1) in ('7','8','9')));

create or replace function rw_private.series_status(p_student uuid)
returns table(level int,lib uuid,short_title text,remaining jsonb,unknown_count int)
language sql stable set search_path='' as $$
 select c.tier,c.library,c.label,
 coalesce(jsonb_agg(e.n-1 order by e.n) filter(where s.decided is not true),'[]'::jsonb),
 count(*) filter(where s.decided and not s.familiar)::int
 from public.rw_members m join rw_private.series_catalog c on c.grade=case
  when m.cohort like '七年级%' then 7 when m.cohort like '八年级%' then 8
  when m.cohort like '九年级%' or m.cohort='1对1班级' then 9 end
 join public.rw_libraries l on l.id=c.library
 cross join lateral jsonb_array_elements(l.words) with ordinality e(w,n)
 left join public.rw_book_screening s on s.student=m.user_id and s.library=l.id and s.signature=rw_private.screen_signature(e.w)
 where m.user_id=p_student and m.role='student' and (not m.is_test or m.test_active) and rw_private.in_class(m.user_id)
 group by c.tier,c.library,c.label order by c.tier
$$;
create or replace function rw_private.handbook_screen_path(p_student uuid)
returns table(level int, lib uuid, short_title text, remaining jsonb)
language sql stable set search_path='' as $$
 with progress as materialized (select * from rw_private.series_status(p_student))
 select p.level,p.lib,p.short_title,p.remaining from progress p
 where (select count(*) from progress q where q.level<p.level and q.remaining='[]')=p.level-1
 and coalesce((select sum(q.unknown_count) from progress q where q.level<p.level),0)<150
 order by p.level
$$;
-- Keep old lessons scoped to the original three manuals. A new reading pin
-- must not block an already assigned handbook lesson or change its answer history.
do $$
declare before_sql text; f regprocedure;
begin
 select oid::regprocedure into strict f from pg_proc where pronamespace='rw_private'::regnamespace and proname='personal_card' and prosrc like '%handbook_screen_path%';
 before_sql:=pg_get_functiondef(f);
 if position('where p.level<=3 and jsonb_array_length(p.remaining)' in before_sql)=0 then
  if position('where jsonb_array_length(p.remaining)>0' in before_sql)=0 then raise exception 'Check personal_card version';end if;
  execute replace(before_sql,'where jsonb_array_length(p.remaining)>0','where p.level<=3 and jsonb_array_length(p.remaining)>0');
 end if;
end$$;

-- Several students may reach one book on different days. Reuse an open
-- test mirror while it is unfinished, including when two requests race.
do $$
declare src text; needle text:='t.library=p.library and t.starts_on=p.starts_on';
begin
 src:=pg_get_functiondef('rw_private.ensure_screen_review_tasks(uuid)'::regprocedure);
 if position('series-test-scope:' in src)=0 then
  if position(needle in src)=0 or position('if not exists(select from public.rw_pinned_tasks t' in src)=0 then raise exception 'Review trigger changed';end if;
  src:=replace(src,'if not exists(select from public.rw_pinned_tasks t',
   'perform pg_advisory_xact_lock(hashtextextended(''series-test-scope:''||test_m.user_id||'':''||p.library,0));
    if not exists(select from public.rw_pinned_tasks t');
  execute replace(src,needle,'t.library=p.library and (t.starts_on=p.starts_on or
    (p.instructions like ''接续筛词%'' and t.starts_on<p.starts_on and coalesce(t.ends_on,p.starts_on)>=p.starts_on
     and not (rw_private.pin_progress(t.id,test_m.user_id)->>''complete'')::boolean))');
 end if;
end$$;

create or replace function rw_private.assign_next_handbook(p_student uuid,p_library uuid)
returns boolean language plpgsql security definer set search_path='' as $$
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
 select * into nxt from rw_private.handbook_screen_path(p_student) h where h.remaining<>'[]' order by h.level limit 1;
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
 values(p_student,nxt.short_title||' · 全书生词筛选','接续筛词 · 先筛完整本，再复习生词。',m.cohort,'screening',nxt.lib,d,teacher);
 -- Existing deferred trigger mirrors the pin and generates three review batches.
 return true;
end$$;

create or replace function rw_private.continue_series()
returns int language plpgsql security definer set search_path='' as $$
declare m record; n int:=0; local_now timestamp:=now() at time zone 'Asia/Shanghai';
 d date:=local_now::date; monday date:=date_trunc('week',local_now)::date;
begin
 if not pg_try_advisory_xact_lock(hashtextextended('series-reconcile',0)) then return 0;end if;
 -- Keep unfinished personal series work visible without rewriting start dates.
 update public.rw_pinned_tasks p set ends_on=null,updated_at=now(),revision=revision+1
 from public.rw_members s where s.user_id=p.recipient and s.role='student' and (not s.is_test or s.test_active)
 and rw_private.in_class(s.user_id) and s.cohort=p.cohort and p.active and p.kind='screening'
 and p.starts_on<=d and p.ends_on between d and d+1
 and exists(select from rw_private.series_catalog c where c.library=p.library)
 and not (rw_private.pin_progress(p.id,p.recipient)->>'complete')::boolean
 and not exists(select from public.rw_pinned_tasks newer where newer.recipient=p.recipient and newer.active and newer.kind=p.kind
     and newer.library=p.library and newer.starts_on>p.starts_on);
 if local_now>=monday+time '10:00' then
  update public.rw_pinned_tasks p set ends_on=monday-1,updated_at=now(),revision=revision+1
  from public.rw_members s where p.recipient=s.user_id and s.role='student' and (not s.is_test or s.test_active)
  and s.cohort=p.cohort and rw_private.in_class(s.user_id) and p.active and p.kind='screening'
  and p.starts_on<monday and coalesce(p.ends_on,'infinity')>=monday and exists(select from rw_private.series_catalog c where c.library=p.library)
  and (rw_private.pin_progress(p.id,p.recipient)->>'complete')::boolean
  and not exists(select from public.rw_book_screening b where b.student=p.recipient and b.library=p.library and (b.updated_at at time zone 'Asia/Shanghai')::date>=monday);
 end if;
 for m in select user_id from public.rw_members where role='student' and not is_test and rw_private.in_class(user_id) order by user_id loop
  if rw_private.assign_next_handbook(m.user_id,null) then n:=n+1;end if;
 end loop;
 return n;
end$$;
revoke all on function rw_private.series_status(uuid),rw_private.handbook_screen_path(uuid),rw_private.assign_next_handbook(uuid,uuid),rw_private.continue_series() from public,anon,authenticated;
commit;
