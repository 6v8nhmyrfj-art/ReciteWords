begin;
do $$declare src text; a text; b text;begin
src:=pg_get_functiondef('public.rw_task_history(uuid,date,date,text)'::regprocedure);
a:='if not exists(select 1 from public.rw_members where user_id=auth.uid() and role=''teacher'') then';
b:='if not (p_key is null and p_student is not null and auth.uid() is not null and p_student=auth.uid()) and not exists(select 1 from public.rw_members where user_id=auth.uid() and role=''teacher'') then';
if strpos(src,b)=0 then if strpos(src,a)=0 then raise exception 'Unexpected history guard';end if;execute replace(src,a,b);end if;
src:=pg_get_functiondef('public.rw_form_cards(text,jsonb)'::regprocedure);
a:='if p_action=''list'' then';b:=$b$if p_action='list' and p->>'history'='completed' then
 return (select coalesce(jsonb_agg(x order by x->>'date' desc,x->>'title'),'[]') from jsonb_array_elements(public.rw_task_history(u,null,null,null))x where (x->>'complete')::boolean is true or (((x->>'total')::int>0 or (x->>'skipped')::int>0) and (x->>'done')::int>=(x->>'total')::int));
end if;
if p_action='list' then$b$;if strpos(src,b)=0 then if strpos(src,a)=0 then raise exception 'Unexpected card list';end if;execute replace(src,a,b);end if;end $$;
commit;
