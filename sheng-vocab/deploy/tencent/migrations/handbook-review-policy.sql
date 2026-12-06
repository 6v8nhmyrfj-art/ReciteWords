begin;
alter table rw_private.personal_batches add column if not exists handbook_plan boolean not null default false;
do $$declare src text;a text;b text;begin
src:=pg_get_functiondef('rw_private.personal_card(rw_private.cycle_runs,rw_private.personal_batches,text,jsonb)'::regprocedure);
a:='if r.queue is null and b.screen_first and not b.review then';
b:=$part$if r.queue is null and b.handbook_plan then
 if r.stage in (4,5) then
  select jsonb_build_object('blocked',true,'remaining',1,'next',jsonb_build_object('id',prior.id,'cycle',true,'title',pb.title)) into res
  from rw_private.cycle_runs prior join rw_private.personal_batches pb on pb.run=prior.id
  where prior.student=r.student and prior.lib=r.lib and prior.anchor=r.anchor and prior.stage=r.stage-4 and not prior.finished;
  if found then return res;end if;
  select coalesce(jsonb_agg(w||jsonb_build_object('phase','昨日生词复习') order by n),'[]') into r.queue
  from rw_private.cycle_runs prior cross join lateral jsonb_array_elements(prior.queue) with ordinality e(w,n)
  where prior.student=r.student and prior.lib=r.lib and prior.anchor=r.anchor and prior.stage=r.stage-4 and w->>'phase'='学习';
 else
  with entries as materialized(select w,n,rw_private.screen_signature(w) sig,s.decided,s.familiar
   from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) with ordinality e(w,n)
   left join public.rw_book_screening s on s.student=r.student and s.library=r.lib and s.signature=rw_private.screen_signature(w) where l.id=r.lib),
  picked as(select *,row_number() over(partition by familiar order by md5(r.id::text||n::text)) rank,count(*) over(partition by familiar) qty from entries where n=any(b.indices)),
  pool as(select w||jsonb_build_object('sig',sig,'phase',phase) card,n,phase from picked cross join lateral(
   select '学习' phase where not b.review and not familiar union all select '检测' where not b.review and not familiar union all select '周四总复习' where b.review and (not familiar or rank<=ceil(qty*.25)))p)
  select (select jsonb_agg(n-1 order by n) from entries where not coalesce(decided,false)),coalesce((select jsonb_agg(card order by (phase='检测'),case when phase='学习' then lpad(n::text,6,'0') else md5(r.id::text||n::text) end) from pool),'[]') into missing,r.queue;
  if missing is not null then return jsonb_build_object('screen',missing,'library',r.lib,'whole_book',true);end if;
 end if;
 r.finished:=jsonb_array_length(r.queue)=0;
 if not readonly then update rw_private.cycle_runs set queue=r.queue,finished=r.finished where id=r.id;end if;
end if;
if r.queue is null and b.screen_first and not b.review then$part$;
if strpos(src,b)=0 then if strpos(src,a)=0 then raise exception 'Unexpected card entry';end if;execute replace(src,a,b);end if;
end $$;
commit;
