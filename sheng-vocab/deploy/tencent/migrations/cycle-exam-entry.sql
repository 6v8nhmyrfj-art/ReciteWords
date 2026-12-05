begin;
do $patch$
declare src text:=pg_get_functiondef('public.rw_form_cards(text,jsonb)'::regprocedure);
old text:='raise exception ''请先完成本周前三天任务，再开始测试'';';
replacement text:=$code$if p_action='open' and p->>'entry'='guided' then
 select jsonb_build_object('blocked',true,'remaining',count(*) over(),'next',jsonb_build_object('id',z.id,'cycle',true,'title',(case when z.mode='writing' then '作文话题1默写' else '完形词汇' end)||' · 第'||(z.stage+1)||'天'))
 into res from rw_private.cycle_runs z where z.student=u and z.lib=r.lib and z.anchor=r.anchor and z.stage<3 and not z.finished order by z.stage limit 1;
 return res;
 end if;raise exception '请先完成本周前三天任务，再开始测试';$code$;
begin
 if strpos(src,replacement)>0 then return;end if;
 if strpos(src,old)=0 then raise exception 'Unexpected weekly exam guard';end if;
 execute replace(src,old,replacement);
end $patch$;
commit;
