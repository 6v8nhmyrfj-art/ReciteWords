-- A batch can start on Saturday and end in the next ISO week.
-- Align the student list with the teacher's scheduled day, keeping overdue work.
begin;
do $$
declare f regprocedure:='public.rw_form_cards(text,jsonb)'::regprocedure;
 src text:=pg_get_functiondef(f);
 original text:='(z.anchor>=date_trunc(''week'',d::timestamp)::date or not z.finished)';
 revised text:='(z.day>=date_trunc(''week'',d::timestamp)::date or not z.finished)';
begin
 if position(original in src)>0 then execute replace(src,original,revised);
 elsif position(revised in src)=0 then raise exception 'Unexpected weekly card filter';end if;
end$$;
commit;
