begin;
do $$
declare t uuid; u uuid; c text; mode text; data jsonb; n int:=0; missing int:=0; bad int:=0; a int; b int; roster int:=0;
begin
 if has_function_privilege('anon','public.rw_class_word_sheets(text,text)','execute') or
 has_function_privilege('anon','public.rw_learning_profile(text,uuid)','execute') then raise exception 'anonymous access';end if;
 select user_id into strict t from public.rw_members where role='teacher' limit 1;
 perform set_config('request.jwt.claim.sub',t::text,true);
 for c in select distinct coalesce(cohort,'待分班') from public.rw_members where role='student' and not is_test and rw_private.in_class(user_id)
 loop
  foreach mode in array array['week','all'] loop
   data:=public.rw_class_word_sheets(c,mode);
   roster:=roster+1;
   if exists(select from jsonb_array_elements(data->'students') m join public.rw_members r on r.user_id=(m->>'id')::uuid
       where r.is_test or coalesce(r.cohort,'待分班')<>c) then raise exception 'roster mismatch';end if;
   with refs as materialized (
    select l.title,i,rw_private.screen_signature(w) sig from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) with ordinality e(w,i)
   ) select count(*),count(*) filter(where not exists(select from refs where title=v->>'book' and i=(v->>'sourceNo')::int and sig=rw_private.screen_signature(v)))
    into a,b from jsonb_array_elements(data->'students') m cross join lateral jsonb_array_elements(m->'words') v;
   n:=n+a;missing:=missing+b;
  end loop;
 end loop;
 for u in select user_id from public.rw_members where role='student' and password_changed and (not is_test or test_active) loop
  perform set_config('request.jwt.claim.sub',u::text,true);
  begin
   perform public.rw_class_word_sheets(c,'week');raise exception 'student allowed';
  exception when insufficient_privilege then null;end;
  foreach mode in array array['weekly','unknown','wrong'] loop
   data:=public.rw_learning_profile(mode);
   if mode<>'wrong' and exists(select from jsonb_array_elements(data) v where nullif(v->>'book','') is null or coalesce((v->>'sourceNo')::int,0)<1)
    then bad:=bad+1;end if;
  end loop;
 end loop;
 raise notice 'class scopes %, words %, invalid sources %, invalid profiles %',roster,n,missing,bad;
 if n=0 or missing>0 or bad>0 then raise exception 'source mismatch';end if;
end$$;
rollback;
