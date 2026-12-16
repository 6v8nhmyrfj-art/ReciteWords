begin read only;
do $$
declare
 t uuid:=(select user_id from public.rw_members where role='teacher' limit 1);
 s uuid:=(select user_id from public.rw_members where role='student' and password_changed and not is_test and rw_private.in_class(user_id) limit 1);
 other uuid:=(select user_id from public.rw_members where role='student' and user_id<>s limit 1);
 r jsonb; old jsonb; a jsonb; b jsonb; total int:=0; cnt int:=0; id uuid;
begin
 assert t is not null and s is not null and other is not null;
 assert not has_function_privilege('anon','public.rw_recall_source(text,uuid,uuid)','execute');
 assert has_function_privilege('authenticated','public.rw_recall_source(text,uuid,uuid)','execute');
 perform set_config('request.jwt.claim.sub',s::text,true);
 begin perform public.rw_recall_source('catalog',other);raise exception 'cross student';exception when insufficient_privilege then null;end;
 begin perform public.rw_recall_source('week',other);raise exception 'cross week';exception when insufficient_privilege then null;end;
 begin perform public.rw_recall_source('book',other);raise exception 'cross book';exception when insufficient_privilege then null;end;
 a:=public.rw_recall_source('catalog');
 for r in select value from jsonb_array_elements(a) loop
   b:=public.rw_recall_source('book',null,(r->>'id')::uuid)->'words';
   assert jsonb_array_length(b)=(r->>'word_count')::int;
   assert (select count(*) from jsonb_array_elements(b) x where x->>'familiar'='false')=(r->>'unknown')::int;
   assert (select count(*) from jsonb_array_elements(b) x where x->>'familiar' is not null)=(r->>'done')::int;
   total:=total+jsonb_array_length(b);
 end loop;
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert public.rw_recall_source('catalog',s)=a;
 for id in select user_id from public.rw_members where role='student' and rw_private.in_class(user_id) and (not is_test or test_active) loop
  old:=public.rw_teacher_recall(id);
  r:=public.rw_recall_source('week',id);
  assert (select jsonb_agg(x->>'en' order by n) from jsonb_array_elements(old->'words') with ordinality f(x,n)) is not distinct from (select jsonb_agg(x->>'en' order by n) from jsonb_array_elements(r->'words') with ordinality f(x,n));
  cnt:=cnt+1;
 end loop;
 raise notice 'PASS catalog %, words %, weekly snapshots %, cross-student reads denied',jsonb_array_length(a),total,cnt;
end $$;
rollback;
