begin;
do $$
declare teacher uuid; pupil uuid; c text; args jsonb; tpl jsonb; entry jsonb; result jsonb; loaded jsonb; l text; x jsonb;
begin
 select user_id into strict teacher from public.rw_members where role='teacher' limit 1;
 select user_id,cohort into strict pupil,c from public.rw_members where role='student' and not is_test and rw_private.in_class(user_id) and cohort like '%年级%' limit 1;
 args:=jsonb_build_object('cohort',c);
 if has_function_privilege('anon','public.rw_teacher_crm(text,jsonb)','execute') or has_table_privilege('authenticated','rw_private.crm_exams','select') then raise exception 'unexpected access'; end if;
 perform set_config('request.jwt.claim.sub',pupil::text,true);
 begin perform public.rw_teacher_crm('load',args);raise exception 'student could load';exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',teacher::text,true);
 perform set_config('rw.student_view_teacher',teacher::text,true);
 begin perform public.rw_teacher_crm('profile',args);raise exception 'teacher preview could write';exception when insufficient_privilege then null; end;
 perform set_config('rw.student_view_teacher','',true);
 x:=args||jsonb_build_object('uid',pupil,'rev',0,'body','{"care":"test","weak":["","",""],"fee":["","","",""],"logs":[]}'::jsonb);
 x:=x||jsonb_build_object('rev',coalesce((select rev from rw_private.crm_profiles a where a.owner_id=teacher and a.pupil=(x->>'uid')::uuid),0));
 perform public.rw_teacher_crm('profile',x);
 perform public.rw_teacher_crm('profile',x||jsonb_build_object('rev',(x->>'rev')::int+1));
 begin perform public.rw_teacher_crm('profile',x||jsonb_build_object('rev',(x->>'rev')::int+1));raise exception 'stale accepted';exception when others then if sqlerrm not like '记录已更新%' then raise; end if;end;
 tpl:='{"name":"test-only-rollback","parts":[{"group":"阅读与完形","name":"阅读 A","n":2,"pts":1.5,"key":6}]}';
 perform public.rw_teacher_crm('template',args||jsonb_build_object('body',tpl));
 entry:='{"total":null,"points":[[null,null]],"sections":[null],"absent":false,"level":"C+"}';
 x:=args||jsonb_build_object('date','2026-01-02','title','test-only-rollback','template',tpl,'rows',jsonb_build_object(pupil,entry));
 result:=public.rw_teacher_crm('exam',x);
 foreach l in array array['A+','A','B+','B','C+','C',''] loop
  result:=public.rw_teacher_crm('exam',x||result||jsonb_build_object('template','{}'::jsonb,'rows',jsonb_build_object(pupil,entry||jsonb_build_object('level',l,'total',0))));
 end loop;
 loaded:=public.rw_teacher_crm('load',args);
 if not exists(select from jsonb_array_elements(loaded->'exams') e where e->>'id'=result->>'id' and e->'template'=tpl and e->'rows'->pupil::text->>'total'='0') then raise exception 'bad snapshot';end if;
 foreach l in array array['{"level":"D"}','{"classRank":0}','{"total":3.1}','{"points":[[2,null]]}','{"sections":[2],"total":0}'] loop
  begin
   perform public.rw_teacher_crm('exam',x||result||jsonb_build_object('rows',jsonb_build_object(pupil,entry||l::jsonb)));
   raise exception 'invalid accepted' using errcode='22000';
  exception when raise_exception then null;end;
 end loop;
 raise notice 'CRM access, conflicts, snapshots, levels, optional fields and bounds OK';
end $$;
rollback;
