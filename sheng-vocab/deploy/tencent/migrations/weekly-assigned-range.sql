begin;
do $migration$
declare
 definition text := pg_get_functiondef('rw_private.weekly(text,jsonb)'::regprocedure);
 old_guard text := $old$if t.kind<>'test' and (it.start_index<g.start_index or it.end_index>g.end_index) then raise exception '课堂范围已调整，请老师恢复该任务范围后继续';end if;$old$;
 new_guard text := $new$if g.id is null or it.start_index<1 or it.end_index<it.start_index or it.end_index>coalesce(jsonb_array_length(g.words),0) then raise exception '原任务词条超出词书范围，请联系老师检查词书';end if;$new$;
begin
 if strpos(definition,new_guard)>0 then return;end if;
 if strpos(definition,old_guard)=0 then raise exception 'Unexpected weekly assignment validation';end if;
 execute replace(definition,old_guard,new_guard);
end
$migration$;
commit;
