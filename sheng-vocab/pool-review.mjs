// Weekly pool UI. Counts and permissions always come from the server.
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
function btn(label,action,cls){
 const b=el('button',label,cls);b.type='button';b.onclick=action;return b;
}
function icon(path){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');p.setAttribute('d',path);svg.append(p);return svg;
}
function sheet(title){
 const d=el('dialog',null,'pr-sheet'),head=el('div',null,'wk-between'),close=btn('×',()=>d.close(),'pr-close');
 close.setAttribute('aria-label','关闭');head.append(el('strong',title),close);d.append(head);
 d.setAttribute('aria-label',title);document.body.append(d);d.onclose=()=>d.remove();d.showModal();return d;
}
function stats(s){
 const box=el('div',null,'pr-stats');
 for(const [n,label] of [[s.total,'生词池'],[s.required,'本周必做'],[s.remaining,'可加量']]){
  const cell=el('div');cell.append(el('b',n),el('small',label));box.append(cell);
 }
 return box;
}
export function poolControls({api,summary:s,forms,openRecall,active,refresh,week,today,done,total,otherGoals}){
 async function play(item,status){
  try{
   if(item.recall)return await openRecall(item);
   const {studentForms}=await import('./word-form-cards.mjs?v=screen50-1222b');
   if(active())await studentForms(api,item,()=>{if(active())refresh()});
  }catch(e){status.textContent=e.message||'打开失败，请重试'}
 }
 const plan=()=>{
  const d=sheet('本周安排');
  d.append(stats(s));

  for(const i of forms.filter(i=>(i.pool||i.recall)&&i.date>=week).sort((a,b)=>a.date.localeCompare(b.date))){
   const b=btn('',()=>{d.close();play(i,msg)},'pr-line');
   const a=el('span');a.append(el('b',i.title),el('small',i.date.slice(5)+' · '+i.total+' 词'));
   b.append(a,el('span',i.complete?'✓ 已完成':i.done?i.done+' / '+i.total+' ›':i.date>today?'提前做 ›':i.recall?'去口答 ›':'去复习 ›'));b.disabled=i.complete;d.append(b);
  }
  d.append(el('p','可提前完成。自主加量不计入必做进度。','pr-hint'));
  if(otherGoals.children.length){
   const details=el('details',null,'pr-goals');details.append(el('summary','其他任务与词书'),otherGoals);d.append(details);
  }
 };
 const rate=total?Math.round(100*done/total):0;
 const top=btn('',plan,'pr-top'),ring=el('div',null,'pr-ring'),line=el('div');
 ring.style.setProperty('--pct',rate+'%');ring.append(el('b',rate+'%'));
 line.append(el('strong','本周目标　'+done+' / '+total+' 项'),el('small','已复习 '+s.reviewed+' / '+s.required+' 词'));
 if(s.monthly)line.append(el('small','本月已积累 '+s.monthcount+' / 150 词'));
 top.append(ring,line,el('span','›'));
 const msg=el('p',null,'pr-error');msg.setAttribute('role','status');
 function choose(){
  if(s.resume&&!api.readOnly)return play({cycle:true,id:s.resume,title:'自主加量'},msg);
  const d=sheet(api.readOnly||!s.remaining?'我的生词池':'自主加量');
  d.append(stats(s),el('p','本周自主加量已学 '+s.extra+' / '+s.chosen+' 词','pr-hint'));
  if(api.readOnly||!s.remaining){d.append(el('p',api.readOnly?'教师只读查看，可用测试学生试做。':'本周没有待安排的生词。','pr-hint'));return}
  if(s.monthly&&(s.required!==50||total!==done||+week.slice(8)>21||s.remaining<10)){
   d.append(el('p',+week.slice(8)>21?'错词巩固周不新增任务。':s.remaining<10?'剩余生词不足 10 个。':'完成 50 个新词和本周复习后解锁。'));return
  }
  const choices=el('div',null,'pr-choices'),input=el('input'),feedback=el('p',null,'pr-hint'),error=el('p',null,'pr-error');
  input.type='number';input.inputMode='numeric';input.min='1';input.max=String(s.remaining);input.placeholder='输入 1 至 '+s.remaining+' 的整数';input.setAttribute('aria-label','自定义加量词数');
  let amount=0,busy=false;
  const valid=()=>Number.isInteger(amount)&&amount>=1&&amount<=s.remaining;
  const go=btn('开始加量',async()=>{
   if(busy||!valid())return;busy=true;go.disabled=true;error.textContent='';go.textContent='正在准备…';
   try{
    const item=await api('/rest/v1/rpc/rw_form_cards','POST',{p_action:'pool_add',p:{amount}});
    if(!d.open){if(active())refresh();return}
    d.close();await play(item,msg);
   }catch(e){busy=false;update();error.textContent=e.message||'请刷新后重试'}
  },'pr-main');
  function update(){
   go.disabled=busy||!valid();go.textContent=valid()?'开始加量 · '+amount+' 词':'开始加量';
   feedback.textContent=valid()?'选择后还有 '+(s.remaining-amount)+' 词待安排。':'请输入 1 至 '+s.remaining+' 的整数。';
  }
  function select(n){
   if(busy)return;
   for(const b of choices.children)b.setAttribute('aria-pressed',String(+b.dataset.n===n));
   input.hidden=n!==0;amount=n||input.valueAsNumber;update();if(!n)input.focus();
  }
  input.oninput=()=>{amount=input.valueAsNumber;update()};
  for(const n of (s.monthly?[10]:[10,20,50,0])){
   const b=btn(n?n+' 词':'自定义',()=>select(n));b.dataset.n=n;b.disabled=n>s.remaining;choices.append(b);
  }
  d.append(el('strong','这次想多学多少词？'),choices,input,feedback,el('p','自选练习不计入必做，也不会产生逾期。','pr-note'),error,go);
  select(s.monthly?10:s.remaining>=20?20:s.remaining>=10?10:0);
 }
 const extra=el('div',null,'pr-extra'),info=btn('',plan,'pr-info');
 info.append(el('b','我的生词池 ›'),el('small',s.chosen?'已加量 '+s.extra+' / '+s.chosen+' 词':'共 '+s.total+' 词 · 待安排 '+s.remaining+' 词'));
 extra.append(icon('M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5'),info,
 btn(api.readOnly?'查看详情':s.resume?'继续加量':s.remaining?(s.monthly?'＋ 10 词':'+ 自主加量'):'查看进度',choose,'pr-add'));
 function task(i){
  const box=el('div',null,'pr-task'),line=el('div',null,'pr-line'),t=el('span');
  t.append(el('b',i.title),el('small','跨词书复习'));
  line.append(icon('M12 6q-4-3-10-1v15q5-2 10 1 5-3 10-1V5q-6-2-10 1v15'),t,el('b',i.done+' / '+i.total));
  const b=btn(i.done?'继续复习　›':'开始复习　›',async()=>{b.disabled=true;try{await play(i,msg)}finally{b.disabled=false}},'pr-main');
  box.append(line,b);return box;
 }
 const entry=btn('本周安排',plan,'wk-list-entry pr-plan');entry.append(el('small','周四总复习　›'));
 return {top,extra,task,entry,msg};
}
