begin;
do $$
declare teacher uuid;student uuid;t public.rw_weekly_targets;k uuid:=gen_random_uuid();r jsonb;n int;
begin
 select user_id into teacher from public.rw_members where role='teacher' limit 1;
 select wt.* into t from public.rw_weekly_targets wt where exists(select 1 from public.rw_members m where m.role='student' and m.password_changed and m.cohort=wt.cohort) limit 1;
 if t.id is null then raise exception 'Requires a weekly target fixture';end if;
 select user_id into student from public.rw_members where role='student' and password_changed and cohort=t.cohort limit 1;
 perform set_config('request.jwt.claim.sub',teacher::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',teacher,'role','authenticated')::text,true);
 perform public.rw_pinned('save',jsonb_build_object('id',k,'title','QA rollback weekly pin','kind','weekly','cohort',t.cohort,'target',t.id,'starts_on',(now() at time zone 'Asia/Shanghai')::date));
 perform set_config('request.jwt.claim.sub',student::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',student,'role','authenticated')::text,true);
 r:=public.rw_pinned('items',jsonb_build_object('id',k));select count(*) into n from public.rw_weekly_items where target=t.id;
 if jsonb_array_length(r->'items')<>n or n=0 then raise exception 'Missing weekly items';end if;
 if exists(select 1 from jsonb_array_elements(r->'items') x where not(x ? 'done' and x ? 'total' and x ? 'date' and x ? 'screening_signature')) then raise exception 'Missing original progress';end if;
 raise notice 'PASS weekly pinned original items/progress (% items), rollback only',n;
end $$;
rollback;
