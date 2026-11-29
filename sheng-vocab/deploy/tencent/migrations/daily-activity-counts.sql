begin;
-- Durable screening history: mutable screening state alone cannot preserve each day.
create table if not exists public.rw_screening_activity (
 student uuid not null references public.rw_members(user_id),
 day date not null,word text not null,at timestamptz not null,
 primary key(student,day,word)
);
alter table public.rw_screening_activity enable row level security;
revoke all on public.rw_screening_activity from public,anon,authenticated;
create or replace function rw_private.record_screening_activity() returns trigger
language plpgsql security definer set search_path='' as $$
declare w text;
begin
 if not new.decided then return new;end if;
 -- Reveal only changes its token: this is not a decision, even on a re-screen.
 if tg_op='UPDATE' and new.revealed is not null and new.revealed is distinct from old.revealed then return new;end if;
 select lower(regexp_replace(trim(x->>'en'),'\s+',' ','g')) into w
 from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) x
 where l.id=new.library and rw_private.screen_signature(x)=new.signature limit 1;
 if coalesce(w,'')<>'' then
  insert into public.rw_screening_activity(student,day,word,at)
  values(new.student,(now() at time zone 'Asia/Shanghai')::date,w,now()) on conflict do nothing;
 end if;
 return new;
end $$;
revoke all on function rw_private.record_screening_activity() from public,anon,authenticated;
drop trigger if exists rw_screening_activity on public.rw_book_screening;
create trigger rw_screening_activity after insert or update on public.rw_book_screening
for each row execute function rw_private.record_screening_activity();
-- Only recover the last recorded date; do not invent earlier screening sessions.
insert into public.rw_screening_activity(student,day,word,at)
select s.student,(s.updated_at at time zone 'Asia/Shanghai')::date,
 lower(regexp_replace(trim(x->>'en'),'\s+',' ','g')),min(s.updated_at)
from public.rw_book_screening s join public.rw_libraries l on l.id=s.library
cross join lateral jsonb_array_elements(l.words)x
where s.decided and s.signature=rw_private.screen_signature(x) and coalesce(trim(x->>'en'),'')<>''
group by s.student,(s.updated_at at time zone 'Asia/Shanghai')::date,lower(regexp_replace(trim(x->>'en'),'\s+',' ','g'))
on conflict do nothing;

create or replace function public.rw_passed_periods() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not exists(select 1 from public.rw_members where user_id=auth.uid() and role='student') then
  raise exception '请使用学生账号查看打卡统计' using errcode='42501';
 end if;
 with clock as (
  select now() instant,now() at time zone 'Asia/Shanghai' local_now
 ), periods as (
  select p,date_trunc(p,local_now) starts,local_now,instant,
   date_trunc(p,local_now)+case p when 'day' then interval '1 day' when 'week' then interval '7 days' when 'month' then interval '1 month' else interval '1 year' end ends,
   case p when 'day' then interval '1 hour' when 'year' then interval '1 month' else interval '1 day' end step
  from clock cross join (values('day'),('week'),('month'),('year'))v(p)
 ), bounds as (select min(starts) at time zone 'Asia/Shanghai' lo from periods), raw_events as (
  select a.word,a.at from public.rw_answers a where a.student=auth.uid() and a.correct and a.at>=(select lo from bounds)
  union all
  select s.word,s.at from public.rw_screening_activity s where s.student=auth.uid() and s.day>=((select lo from bounds) at time zone 'Asia/Shanghai')::date
  union all
  select g.words->(c.word_index-1)->>'en',c.passed_at
  from public.rw_weekly_checks c join public.rw_weekly_items i on i.id=c.item
  join public.rw_weekly_targets t on t.id=i.target join public.rw_class_goals g on g.id=t.goal
  where c.student=auth.uid() and c.passed_at>=(select lo from bounds)
  union all
  select g.words->(c.word_index-1)->>'en',c.passed_at
  from public.rw_class_passes c join public.rw_class_goals g on g.id=c.goal
  where c.student=auth.uid() and c.passed_at>=(select lo from bounds)
  union all
  select a->>'word',t.at from public.rw_group_tests t cross join lateral jsonb_array_elements(t.answers)a
  where t.student=auth.uid() and t.at>=(select lo from bounds) and a->>'correct'='true'
 ), events as (
  select lower(regexp_replace(trim(word),'\s+',' ','g')) word,at at time zone 'Asia/Shanghai' local_at
  from raw_events where at<=(select instant from clock) and coalesce(trim(word),'')<>''
 ), daily as (
  select word,local_at::date activity_day,min(local_at) first_at from events group by word,local_at::date
 ), buckets as (
  select p,starts,ends,local_now,step,generate_series(starts,ends-step,step) bucket_at from periods
 ), points as (
  select b.p,b.starts,b.ends,b.local_now,b.bucket_at,
   case when b.bucket_at>b.local_now then null else count(d.word) end total
  from buckets b left join daily d on d.first_at>=b.bucket_at and d.first_at<b.bucket_at+b.step
  group by b.p,b.starts,b.ends,b.local_now,b.bucket_at
 ), series as (
  select p,jsonb_build_object('start',min(starts)::date,'end',(max(ends)-interval '1 day')::date,'asOf',max(local_now)::date,
   'total',coalesce(sum(total),0),'metric','daily_activity_words',
   'points',jsonb_agg(jsonb_build_object('day',to_char(bucket_at,'YYYY-MM-DD"T"HH24:MI:SS'),'total',total) order by bucket_at)) data
  from points group by p
 ) select jsonb_object_agg(p,data) into result from series;
 return result;
end $$;
revoke all on function public.rw_passed_periods() from public,anon;
grant execute on function public.rw_passed_periods() to authenticated;
notify pgrst,'reload schema';
commit;
