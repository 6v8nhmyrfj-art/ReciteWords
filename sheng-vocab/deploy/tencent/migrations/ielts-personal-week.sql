-- Personal IELTS volumes are loaded privately by the owner, never committed.
begin;
create table rw_private.ielts_volumes(
 student uuid references public.rw_members(user_id), vol integer check(vol between 1 and 9),
 lib uuid references public.rw_libraries(id), primary key(student,vol),unique(student,lib)
);
alter table rw_private.ielts_volumes enable row level security;
revoke all on rw_private.ielts_volumes from public,anon,authenticated;
alter table rw_private.pool_words add column personal_volume integer,
 add foreign key(student,personal_volume) references rw_private.ielts_volumes(student,vol),
 drop constraint pool_words_check,
 add constraint pool_words_check check(not required or seq between 1 and case when personal_volume is null then 200 else 600 end);
create function rw_private.publish_ielts(d date) returns int language plpgsql security definer set search_path='' as $$
declare mon date:=date_trunc('week',d::timestamp)::date; plan record; n int:=0;
begin
 if d>mon+3 or (d=mon and (now() at time zone 'Asia/Shanghai')::date=d and (now() at time zone 'Asia/Shanghai')::time<time '10:00') then return 0;end if;
 perform pg_advisory_xact_lock(hashtextextended('ielts-personal-week',0));
 for plan in select distinct on(v.student) v.* from rw_private.ielts_volumes v join public.rw_members m on m.user_id=v.student
  where m.cohort='MySelf' and m.role='student' and not m.is_test and rw_private.in_class(v.student)
   and not exists(select from rw_private.pool_words w where w.student=v.student and (w.wk=mon or w.personal_volume=v.vol))
  order by v.student,v.vol
 loop
  insert into rw_private.pool_words(student,wk,sig,lib,card,seq,required,personal_volume)
   select plan.student,mon,rw_private.screen_signature(e.w),l.id,e.w||jsonb_build_object('book',l.title,'writing',false),i,true,plan.vol
   from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) with ordinality e(w,i) where l.id=plan.lib;
  with batches as (
   select k,array_agg(sig order by case when k<3 then seq end,md5(sig||mon::text)) vals
   from rw_private.pool_words w cross join generate_series(0,3) k
   where w.wk=mon and w.student=plan.student and mon+k>=d and (k=3 or k=case
    when seq<=case when plan.vol=9 then 90 else 180 end then 0
    when seq<=case when plan.vol=9 then 180 else 360 end then 1 else 2 end)
   group by k)
  insert into rw_private.pool_runs(student,wk,day,part,title,words,size)
   select plan.student,mon,mon+k,k,'雅思5100 · 第'||plan.vol||'册 · '||case when k=3 then '总复习' else '新词第'||(k+1)||'轮' end,vals,cardinality(vals) from batches;
  n:=n+1;
 end loop;
 return n;
end$$;
revoke all on function rw_private.publish_ielts(date) from public,anon,authenticated;
commit;
