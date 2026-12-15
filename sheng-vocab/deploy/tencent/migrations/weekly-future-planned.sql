begin;
do $patch$
declare s text:=pg_get_functiondef('rw_private.weekly_small_tasks(uuid,date,date)'::regprocedure);
a text:='''planned'',z.queue is null';
b text:='''planned'',z.queue is null or z.day>(now() at time zone ''Asia/Shanghai'')::date';
begin
 if strpos(s,b)=0 then
  if strpos(s,a)=0 then raise exception 'Unexpected weekly task definition'; end if;
  execute replace(s,a,b);
 end if;
end $patch$;
commit;
