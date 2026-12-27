begin;
do $$
declare w date; n int;
begin
 foreach w in array array[date '2026-12-28',date '2027-01-04',date '2027-01-11',date '2027-01-18',date '2027-01-25'] loop
 perform rw_private.publish_scheduled(w-1+time '03:00');
 n:=rw_private.publish_scheduled(w-1+time '03:00');
 if n<>0 then raise exception 'duplicate % %',w,n;end if;
 perform rw_private.audit_month50(w);
 raise notice 'pupils %', (select count(distinct student) from rw_private.pool_words where wk=w and personal_volume is null);
 end loop;
end $$;
rollback;
