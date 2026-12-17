-- Apply after weekly-recall.sql. One additional launch week, using the same
-- frozen personal pool, dates and permissions. From Dec 21 the Monday 10:00
-- timetable and Mon-Thu retry window remain unchanged.
begin;
set local lock_timeout='5s';
do $change$
declare
 src text:=pg_get_functiondef('rw_private.publish_recall(timestamp)'::regprocedure);
 old_guard text:=$old$monday<date '2026-12-21'$old$;
 new_guard text:=$new$local_time<timestamp '2026-12-17 16:00'$new$;
begin
 if strpos(src,new_guard)=0 then
  if array_length(string_to_array(src,old_guard),1)<>2 then
   raise exception 'Unexpected weekly recall scheduler version';
  end if;
  execute replace(src,old_guard,new_guard);
 end if;
 if (now() at time zone 'Asia/Shanghai')::date=date '2026-12-17' then
  perform rw_private.publish_recall(now() at time zone 'Asia/Shanghai');
 end if;
end$change$;
commit;
