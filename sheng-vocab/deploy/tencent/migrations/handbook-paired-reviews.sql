-- A paired screening with its own three reviews already covers the next book.
-- Do not append the same book again when the first screening ends below 100.
begin;
set local lock_timeout='5s';
do $patch$
declare
 def text:=pg_get_functiondef('rw_private.assign_next_handbook(uuid,uuid)'::regprocedure);
 needle text:='where r.student=p_student and r.lib=p.lib and b.handbook_plan';
begin
 if strpos(def,'-- paired screening plan')>0 then return; end if;
 if strpos(def,'rw_private.handbook_restarts')=0 or
    (length(def)-length(replace(def,needle,'')))<>length(needle)
 then raise exception 'Unexpected handbook publication contract';end if;
 execute replace(def,needle,$clause$where r.student=p_student and r.lib=p.lib and (
    b.handbook_plan or (restart_day is not null and b.screening_review_start=base.starts_on
      and exists(select from public.rw_pinned_tasks paired
       where paired.id=b.screening_review_pin and paired.active and paired.kind='screening'
       and paired.recipient=p_student and paired.library=p.lib and paired.starts_on=base.starts_on))
   ) -- paired screening plan
$clause$);
end $patch$;
commit;
