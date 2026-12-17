-- Run inside a transaction against the installed read-only profile RPC.
begin;
do $$
declare u uuid; other_id uuid; t uuid; key text; s jsonb; n int:=0; mismatches int:=0;
begin
 if has_function_privilege('anon','public.rw_learning_profile(text,uuid)','execute')
 or has_function_privilege('authenticated','rw_private.profile_attempts(uuid)','execute')
 or not has_function_privilege('authenticated','public.rw_learning_profile(text,uuid)','execute')
 then raise exception 'profile privileges';end if;
 select user_id into strict t from public.rw_members where role='teacher' limit 1;
 for u in select user_id from public.rw_members where role='student' and password_changed and (not is_test or test_active)
 loop
  perform set_config('request.jwt.claim.sub',u::text,true);
  s:=public.rw_learning_profile();
  foreach key in array array['today','week','month','year','wrong','unknown','weekly'] loop
   if (s->>key)::int is distinct from jsonb_array_length(public.rw_learning_profile(key)) then
    mismatches:=mismatches+1;raise notice 'mismatch %',key;
   end if;
  end loop;
  if s->'today' is distinct from public.rw_passed_periods()->'day'->'total' then raise exception 'daily mismatch';end if;
  if other_id is not null then
   begin
    perform public.rw_learning_profile('summary',other_id);
    raise exception 'cross-student read was allowed';
   exception when insufficient_privilege then null; end;
  end if;
  if not (select is_test from public.rw_members where user_id=u) then
   perform set_config('request.jwt.claim.sub',t::text,true);
   if public.rw_learning_profile('summary',u)<>s then raise exception 'teacher summary mismatch';end if;
  end if;
  other_id:=u;n:=n+1;
 end loop;
 if n<2 or mismatches>0 then raise exception 'students %, mismatches %',n,mismatches;end if;
 raise notice 'verified % active profiles',n;
end$$;
rollback;
