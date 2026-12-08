begin;
do $$declare s text;a text;b text;begin
s:=pg_get_functiondef('rw_private.pin_progress(uuid,uuid)'::regprocedure);
if strpos(s,'''familiar'',known')=0 then
 execute replace(replace(replace(s,'n int;done int;','n int;done int;known int;'),'count(*) filter(where s.decided) into n,done','count(*) filter(where s.decided),count(*) filter(where s.decided and s.familiar) into n,done,known'),'''done'',done,''complete''','''done'',done,''familiar'',known,''complete''');
end if;
s:=pg_get_functiondef('public.rw_teacher_pinned()'::regprocedure);
if strpos(s,'''familiar'',familiar')=0 then
 execute replace(replace(replace(s,'sc.done when p.kind=''weekly'' then wk.done end done','sc.done when p.kind=''weekly'' then wk.done end done, sc.familiar'), 'count(*) filter(where s.decided) done','count(*) filter(where s.decided) done,count(*) filter(where s.decided and s.familiar) familiar'),'''done'',done,','''done'',done,''familiar'',familiar,');
end if;
s:=pg_get_functiondef('rw_private.screening_sheet(uuid,uuid)'::regprocedure);
if strpos(s,'''forms'',w->''forms''')=0 then
 execute replace(s,'''pos'',w->>''pos'',','''pos'',w->>''pos'',''phonetic'',coalesce(w->>''phonetic'',w->>''source_phonetic''),''forms'',w->''forms'',');
end if;
s:=pg_get_functiondef('rw_private.cloze_card(uuid,jsonb,text)'::regprocedure);
if strpos(s,'''phonetic'',coalesce')=0 then
 execute replace(s,'''pos'',w->>''pos'',','''pos'',coalesce(w->>''pos'',q->>''pos''),''phonetic'',coalesce(w->>''phonetic'',w->>''source_phonetic'',q->>''phonetic'',q->>''source_phonetic''),');
end if;
end $$;
commit;
