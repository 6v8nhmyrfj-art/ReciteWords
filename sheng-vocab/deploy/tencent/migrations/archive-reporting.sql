begin;
do $$declare s text;begin
 s:=pg_get_functiondef('rw_private.pin_progress(uuid,uuid)'::regprocedure);
 if strpos(s,'if p.kind<>''screening'' and exists')=0 then execute replace(s,'if exists(select from rw_private.personal_batches','if p.kind<>''screening'' and exists(select from rw_private.personal_batches');end if;
 s:=pg_get_functiondef('public.rw_task_history(uuid,date,date,text)'::regprocedure);
 if strpos(s,'rw_private.task_archive')=0 then execute replace(s,'select jsonb_agg(r order by','select jsonb_agg(coalesce((select h.snapshot||jsonb_build_object(''archived'',not h.complete) from rw_private.task_archive h where h.student=p_student and h.id=r->>''id''),r) order by');end if;
end $$;
commit;
