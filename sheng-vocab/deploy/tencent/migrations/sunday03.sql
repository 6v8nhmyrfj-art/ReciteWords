begin;
set local lock_timeout='5s';
do $change$
declare proc regprocedure; src text;
begin
 foreach proc in array array['rw_private.release_day(timestamp)'::regprocedure,'rw_private.continue_series()'::regprocedure,'rw_private.screen_week()'::regprocedure] loop
  src:=pg_get_functiondef(proc);
  execute replace(replace(src,'10:00','03:00'),'14 hours','21 hours');
 end loop;
 src:=pg_get_functiondef('rw_private.publish_pool(date)'::regprocedure);
 if position('test_fixture' in src)=0 then
 execute replace(src,'from rw_private.month_misses(wk0) x', $body$from (
 select * from rw_private.month_misses(wk0)
 union all
 select m.user_id,r.sig,r.lib,r.card||'{"test_fixture":true}'::jsonb,r.n
 from public.rw_members m cross join lateral (
 select p.sig,p.lib,p.card,row_number() over(order by p.sig) n
 from (select distinct on(sig) sig,lib,card from rw_private.pool_words
 where student=m.user_id and wk>=date_trunc('month',wk0)::date and wk<wk0 and required order by sig,wk desc limit 50) p
 ) r where m.is_test and m.test_active and rw_private.in_class(m.user_id)
 and not exists(select from rw_private.month_misses(wk0) a where a.student=m.user_id)
 ) x$body$);
 end if;
 if rw_private.release_day('2026-12-27 02:59:59') is not null or rw_private.release_day('2026-12-27 03:00') is distinct from date '2026-12-28' then raise exception 'boundary';end if;
end $change$;
commit;
