begin;
-- Return the translation only after an answer, using the exact saved word/sense.
create or replace function rw_private.cloze_feedback(lib_id uuid,q jsonb) returns jsonb language sql stable set search_path='' as $$
select coalesce((select jsonb_build_object('feedback_example',w->>'example','feedback_translation',w->>'translation')
 from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) w
 where lower(w->>'en')=lower(q->>'en') and w->>'zh'=q->>'zh'
 and nullif(w->>'example','') is not null and nullif(w->>'translation','') is not null
 order by (l.id=lib_id) desc,l.id limit 1),'{}')
$$;
revoke all on function rw_private.cloze_feedback(uuid,jsonb) from public,anon,authenticated;
do $$declare s text;a text;b text;begin
 s:=pg_get_functiondef('rw_private.personal_card(rw_private.cycle_runs,rw_private.personal_batches,text,jsonb)'::regprocedure);
 a:='jsonb_build_object(''ok'',a.ok,''advance'',true,''word'',r.queue->a.idx->>''zh'')';
 b:=a||'||case when not a.ok then rw_private.cloze_feedback(r.lib,r.queue->a.idx) else ''{}''::jsonb end';
 if strpos(s,b)=0 then if strpos(s,a)=0 then raise exception 'Missing retry result';end if; s:=replace(s,a,b);end if;
 a:='return jsonb_build_object(''ok'',ok,''advance'',true,''word'',q->>''zh'');';
 b:='return jsonb_build_object(''ok'',ok,''advance'',true,''word'',q->>''zh'')||case when not ok then rw_private.cloze_feedback(r.lib,q) else ''{}''::jsonb end;';
 if strpos(s,b)=0 then if strpos(s,a)=0 then raise exception 'Missing personal answer';end if;s:=replace(s,a,b);end if;
 execute s;
 s:=pg_get_functiondef('public.rw_form_cards(text,jsonb)'::regprocedure);
 a:='jsonb_build_object(''ok'',a.ok,''word'',case when r.mode=''writing'' then r.queue->a.idx->>''en'' else r.queue->a.idx->>''zh'' end,''advance'',r.stage=3 or a.ok)';
 b:=a||'||case when r.mode=''cloze'' and not a.ok then rw_private.cloze_feedback(r.lib,r.queue->a.idx) else ''{}''::jsonb end';
 if strpos(s,b)=0 then if strpos(s,a)=0 then raise exception 'Missing cycle retry';end if;s:=replace(s,a,b);end if;
 a:='return jsonb_build_object(''ok'',ok,''advance'',ok or r.stage=3,''word'',case when r.mode=''writing'' then q->>''en'' else q->>''zh'' end);';
 b:='return jsonb_build_object(''ok'',ok,''advance'',ok or r.stage=3,''word'',case when r.mode=''writing'' then q->>''en'' else q->>''zh'' end)||case when r.mode=''cloze'' and not ok then rw_private.cloze_feedback(r.lib,q) else ''{}''::jsonb end;';
 if strpos(s,b)=0 then if strpos(s,a)=0 then raise exception 'Missing cycle answer';end if;s:=replace(s,a,b);end if;
 execute s;
end$$;
commit;
