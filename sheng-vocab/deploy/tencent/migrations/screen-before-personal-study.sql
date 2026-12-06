begin;
alter table rw_private.personal_batches add column if not exists screen_first boolean not null default false;
do $$declare src text;a text;b text;begin
src:=pg_get_functiondef('rw_private.personal_card(rw_private.cycle_runs,rw_private.personal_batches,text,jsonb)'::regprocedure);a:='if r.queue is null then';b:=$part$if r.queue is null and b.screen_first and not b.review then
 select jsonb_agg(n-1 order by n) into missing from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) with ordinality e(w,n) where l.id=r.lib and not exists(select from public.rw_book_screening s where s.student=r.student and s.library=r.lib and s.signature=rw_private.screen_signature(w) and s.decided);
 if missing is not null then return jsonb_build_object('screen',missing,'library',r.lib,'whole_book',true);end if;
end if;
if r.queue is null then$part$;if strpos(src,b)=0 then if strpos(src,a)=0 then raise exception 'unexpected study entry';end if;execute replace(src,a,b);end if;
src:=pg_get_functiondef('rw_private.pin_progress(uuid,uuid)'::regprocedure);a:='where pin=p_id)';b:='where pin=p_id and not screen_first)';if strpos(src,b)=0 then if strpos(src,a)=0 then raise exception 'unexpected pin';end if;execute replace(src,a,b);end if;end $$;
commit;
