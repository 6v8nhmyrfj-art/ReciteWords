const labels = {vocabulary:'词汇学习',review:'巩固复习',transform:'词形转换',test:'单词测试',oral:'每日口头抽查'};
function node(tag, text, cls) {
  const n=document.createElement(tag);
  if(text!=null)n.textContent=text;
  if(cls)n.className=cls;
  return n;
}
function button(text,action) {
  const b=node('button',text); b.type='button'; b.onclick=action; return b;
}
function dialog(title,back) {
  const d=node('dialog',null,'tw-dialog task-history');
  d.setAttribute('aria-label',title);
  const head=node('div',null,'tw-head');
  head.append(node('h2',title),button(back,()=>d.close()));
  d.append(head);document.body.append(d);
  d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();return d;
}
const stamp=v=>v?new Date(v).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'';
const complete=t=>t.complete===true||(t.total!=null&&(t.total>0||t.skipped>0)&&t.done>=t.total);
const title=t=>(t.pin?'置顶 · ':'')+[labels[t.kind],t.title].filter(Boolean).join(' · ');
export function taskHistory(api,student,calendar) {
  const d=dialog(student.name+'的任务','关闭');
  const month=calendar.today.slice(0,7),year=month.slice(0,4);
  const lastDay=new Date(Date.UTC(Number(year),Number(month.slice(5)),0)).toISOString().slice(0,10);
  const ranges={'本周':[calendar.week,calendar.end],'本月':[month+'-01',lastDay],'本年':[year+'-01-01',year+'-12-31'],'全部历史':[null,null]};
  let period='本周',status='全部',rows=[],request=0;
  const dates=node('div'),start=node('input'),end=node('input');
  for(const [field,value,label] of [[start,calendar.week,'开始日期'],[end,calendar.end,'结束日期']]){
    field.type='date';field.value=value;field.onchange=load;
    const wrap=node('label',label);wrap.append(field);dates.append(wrap);
  }
  const periods=node('div'),states=node('div'),summary=node('p'),list=node('div');
  for(const name of [...Object.keys(ranges),'自定义']){
    periods.append(button(name,()=>{period=name;load()}));
  }
  for(const name of ['全部','未完成','已完成','已归档']){
    states.append(button(name,()=>{status=name;draw()}));
  }
  function mark(group,value){for(const b of group.children)b.setAttribute('aria-pressed',b.textContent===value)}
  if(student.pool){
   const s=student.pool;
   d.append(node('div','本周生词池 '+s.total+' 词 · 必做已复习 '+s.reviewed+' / '+s.required+' 词 · 待安排 '+s.remaining+' 词 · 自主加量 '+s.extra+' / '+s.chosen+' 词','pool-note'));
  }
  d.append(button('自主词汇测试',async()=>{const {teacherSelfVocab}=await import('./teacher-self-vocab.mjs?v=screen-audio-1213');await teacherSelfVocab(api,student)}),node('small',student.cohort+' · 按计划日期筛选'),periods,dates,summary,states,list);
  function draw(){
    mark(states,status);list.replaceChildren();
    const done=rows.filter(complete).length;
    const archived=rows.filter(t=>t.archived).length;summary.textContent='已完成 '+done+' 项 · 未完成 '+(rows.length-done-archived)+' 项 · 已归档 '+archived+' 项';
    for(const t of rows.filter(t=>status==='全部'||(status==='已归档'?t.archived:!t.archived&&(status==='已完成')===complete(t)))){
      const b=button('',()=>records(t));b.className='tw-detail-row';
      const state=t.archived?'已归档':complete(t)?'✓ 已完成':t.kind==='note'?'仅提醒':t.total==null?'待核验':t.date<calendar.today&&!t.pin?'待补做':t.done?'进行中':'未开始';
      b.append(node('strong',title(t)),node('b',state+' ›',complete(t)?'to-complete':''));
      b.append(node('small',[t.date,t.start?'第 '+t.start+'–'+t.end+' 条':'',t.total!=null?(t.done||0)+'/'+t.total:'',t.skipped?'免学 '+t.skipped+' 项':''].filter(Boolean).join(' · ')));
      if(t.at)b.append(node('small','最近过关 '+stamp(t.at)));
      list.append(b);
    }
    if(!list.children.length)list.append(node('p','该范围内没有符合条件的任务'));
  }
  async function load(){
    const id=++request;mark(periods,period);dates.hidden=period!=='自定义';
    const [a,b]=ranges[period]||[start.value,end.value];
    rows=[];list.replaceChildren();states.hidden=true;
    if(period==='自定义'&&(!a||!b||a>b)){summary.textContent='请选择有效的起止日期';return}
    summary.textContent='正在读取任务…';
    try{
      const result=await api('/rest/v1/rpc/rw_task_history','POST',{p_student:student.id,p_start:a,p_end:b});
      if(id!==request||!d.open)return;
      rows=result;states.hidden=false;draw();
    }catch(e){if(id===request){summary.textContent='读取失败：'+e.message;list.replaceChildren(button('重试',load))}}
  }
  async function records(t){
    if(t.kind==='screening'){const {screeningList}=await import('./screening-list.mjs?v=duplex-1218');return screeningList(api,t,student.id)}
    const sub=dialog(t.kind==='screening'?'筛选记录':'任务记录','返回清单');
    sub.append(node('strong',title(t)),node('p',student.name+' · '+t.date));
    const body=node('div','正在读取…');sub.append(body);
    try{
      const logs=await api('/rest/v1/rpc/rw_task_history','POST',{p_student:student.id,p_key:t.id});
      body.replaceChildren();
      for(const r of logs){
        const row=node('div',null,'tw-detail-row');row.append(node('strong',r.word),node('b',r.status));
        if(r.answer!=null)row.append(node('small','回答：'+(r.answer||'未作答')));
        if(r.at)row.append(node('small',stamp(r.at)));body.append(row);
      }
      if(!logs.length)body.textContent='暂无可查看的作答明细';
    }catch(e){body.textContent='读取失败：'+e.message;body.append(button('重试',()=>{sub.close();records(t)}))}
  }
  load();
}
