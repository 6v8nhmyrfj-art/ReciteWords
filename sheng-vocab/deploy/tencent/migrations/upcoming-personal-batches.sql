begin;
do $$declare src text:=pg_get_functiondef('public.rw_form_cards(text,jsonb)'::regprocedure);a text:='return rows||added;';b text:=$part$
if p->>'upcoming'='true' then
 select rows||coalesce(jsonb_agg(jsonb_build_object('id',up.id,'upcoming',true,'date',up.day,'title',pb.title,'entries',cardinality(pb.indices),'pin_title',pt.title) order by up.day,up.stage),'[]'::jsonb)
 into rows from rw_private.personal_batches pb join rw_private.cycle_runs up on up.id=pb.run left join public.rw_pinned_tasks pt on pt.id=pb.pin and pt.active where up.student=u and up.day>d and up.day<=d+7;
end if;
return rows||added;$part$;begin
if strpos(src,b)=0 then if strpos(src,a)=0 then raise exception 'Unexpected task list';end if;execute replace(src,a,b);end if;end $$;
commit;
