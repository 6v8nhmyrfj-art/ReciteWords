const markup=` <section class="td-phone" aria-label="教师端任务管理">
  <header>
   <svg viewBox="194 196 867 678" aria-label="盛老师英语"><path fill="currentColor" d="M1037 220 956 368H640C558 368 518 394 518 430C518 462 542 468 600 468H778C918 468 974 508 974 593C974 734 849 850 677 850H218L317 698H666C729 698 769 676 769 639C769 609 746 606 690 606H526C402 606 323 567 323 477C323 335 461 220 626 220Z"/></svg>
   <h1>任务管理</h1><button data-do="history"><i data-lucide="history"></i>发布记录</button>
  </header>
  <div class="td-home">
   <div class="td-who">
    <button data-do="scope" aria-label="选择班级"><i data-lucide="school"></i><strong data-cohort></strong><i data-lucide="chevron-down"></i></button>
    <button data-do="people"><span data-count></span><i data-lucide="users-round"></i></button>
   </div>
   <div class="td-head"><h2>常用任务</h2><button data-do="redo"><i data-lucide="rotate-ccw"></i>指定学生重做</button></div>
   <div class="td-quick"></div>
   <div class="td-smalls"></div>
   <div class="td-head"><h2>本周安排</h2><button data-do="auto"><i data-lucide="calendar-clock"></i>自动发布设置<i data-lucide="chevron-right"></i></button></div>
   <div class="td-week"></div>
   <div class="td-foot" aria-live="polite" data-foot></div>
  </div><div class="td-overlay" hidden><section role="dialog" aria-modal="true" aria-labelledby="td-title">
   <div class="td-grip"></div>
   <div class="td-bar"><h2 id="td-title"></h2><button data-do="close" aria-label="关闭"><i data-lucide="x"></i></button></div>
   <div data-detail></div>
  </section></div>
 </section>
`;
export async function taskDesk({host,api,libs,groups,tools,oldTasks,signal}){
 const root=document.createElement('div'),q=s=>root.querySelector(s);
 root.id='rw-task-desk';
 host.replaceChildren(root);
 const link=document.createElement('link');link.rel='stylesheet';link.href='./teacher-desk.css?v=sunday-1220';
 root.textContent='正在加载班级和本周任务…';
 const styled=new Promise((resolve,reject)=>{link.onload=resolve;link.onerror=()=>reject(Error('样式加载失败'))});
 if(document.getElementById('desk-css')?.sheet){link.onload()}else{link.id='desk-css';document.head.append(link)}
 const call=(p_action,p={})=>api('/rest/v1/rpc/rw_teacher_desk','POST',{p_action,p});
 const read=async()=>{
  api.invalidate?.();
  return Promise.all([call('status'),api('/rest/v1/rpc/rw_teacher_weekly','POST',{}),api('/rest/v1/rpc/rw_teacher_pinned','POST',{})]);
 };
 let [meta,data,pins]=await read();await styled;
 if(signal.aborted)return;
 root.innerHTML=markup;
 const plus=(day,n)=>new Date(Date.parse(day)+86400000*n).toISOString().slice(0,10);
 const overlay=q('.td-overlay'),body=q('[data-detail]'),phone=q('.td-phone');
 const classes=groups.map(g=>[g,data.students.filter(s=>s.cohort===g)]).filter(([,students])=>students.length);
 if(!classes.length){root.textContent='暂无在课班级';return}
 const actions=[
 ['置顶筛词','整本或指定范围','pin','red'],
 ['生词复习','分练＋总复习','book-open-check','blue'],
 ['生词口答','看英文，说中文','mic','mint'],
 ['作文默写','自选词句范围','pen-line','iris'],
 ['单词测试','课堂抽查','clipboard-check','blue'],
 ['词形考查','词性转换','shuffle','iris'],
 ['更多任务','','ellipsis','quiet'],
 ['词汇学习','学习新词','book-open','blue'],
 ['发音过关','逐词跟读','audio-lines','mint'],
 ['置顶提醒','发布班级通知','megaphone','red']
 ];
 const paths={
  'pin':'M14 3l7 7-2 2-2-1-4 5v3l-8-8h3l5-4-1-2zM9 15l-6 6',
  'book-open-check':'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14M15 11l1.4 1.6 3.1-3.7',
  'mic':'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4M9 22h6',
  'pen-line':'M3 18l1-5L15 2q1-1 2 0l3 3q1 1 0 2L9 18l-6 1ZM13 4l5 5M3 22h18',
  'clipboard-check':'M9 4H6q-2 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6q0-2-2-2h-3M9 2h6v4H9zM8 13l3 3 5-6',
  'clipboard-list':'M9 4H6q-2 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6q0-2-2-2h-3M9 2h6v4H9zM8 11h8M8 16h6',
  'shuffle':'M3 6h2c6 0 8 12 14 12h2l-3-3m3 3-3 3M3 18q4 0 6-3M14 9q2-3 5-3h2l-3-3m3 3-3 3',
  'ellipsis':'M4 12h.2M12 12h.2M20 12h.2',
  'house':'M2 11l10-8 10 8M5 10v11h14V10M10 21v-7h4v7',
  'users':'M11 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M1 21v-2q0-5 6-5t6 5v2M15 3a4 4 0 0 1 0 8M17 14q5 1 5 7',
  'folder-open':'M3 20V5h7l2 2h8v4M3 20h16l3-9H6z',
  'history':'M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v5l4 2',
  'school':'M2 10l10-7 10 7M4 9v12h16V9M10 21v-6h4v6M12 8v2',
  'chevron-right':'M9 5l7 7-7 7','chevron-down':'M5 9l7 7 7-7','check':'M4 12l5 5L20 6',
  'rotate-ccw':'M3 4v6h6M3 10a9 9 0 1 1 1 7',
  'calendar-clock':'M9 21H3V5h17v5M7 3v4M16 3v4M3 10h11M22 17a5 5 0 1 1-10 0 5 5 0 1 1 10 0M17 14v3l2 1',
  'audio-lines':'M3 10v4M7 6v12M12 2v20M17 7v10M21 10v4',
  'megaphone':'M3 9h6l11-5v16L9 15H3zM8 15l1 6H6l-1-6M9 9v6',
  'x':'M6 6l12 12M6 18L18 6'
 };
 paths['users-round']=paths.users;paths['book-open']=paths['book-open-check'];
 const icon=n=>'<svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+paths[n]+'"/></svg>';
 root.querySelectorAll('i[data-lucide]').forEach(el=>el.outerHTML=icon(el.dataset.lucide));
 const glyph=i=>'<span class="td-ico" style="--c:var(--'+actions[i][3]+')">'+icon(actions[i][2])+'</span>';
 const btn=(k,s,c='',extra='')=>'<button type="button" class="'+c+'" data-do="'+k+'" '+extra+'>'+s+'</button>';
 const info=(a,b)=>'<div class="td-info"><span>'+a+'</span><b>'+b+'</b></div>';
 const note=(a,b)=>'<div class="td-note"><strong>'+a+'</strong>'+b+'</div>';
 const row=(k,a,b='',end=icon('chevron-right'),left='')=>btn(k,left+'<span class="td-grow"><strong>'+a+'</strong>'+(b?'<small>'+b+'</small>':'')+'</span>'+end,'td-row');
 const action=(name,key,back='close',prev='返回',disabled=false)=>'<div class="td-pair">'+btn(back,prev,'td-flat')+btn(key,name,'td-solid',disabled?'disabled':'')+'</div>';
 const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');

 let c=0,picked=[],staged=[],draft,restoreFocus,redo=false,editRules=[],busy=false,orders=[];
 const group=()=>classes[c][0],cohort=()=>esc(group()),members=()=>classes[c][1],n=()=>members().length;
 const all=()=>members().map((_,i)=>i),targets=()=>picked.length?picked:all();
 const name=i=>esc(members()[i].name);
 const peopleLabel=xs=>xs.length===n()?'全班 '+n()+' 人':xs.length===1?name(xs[0]):'已选 '+xs.length+' 人';
 const listName=xs=>xs.length===n()?peopleLabel(xs):xs.map(name).join('、');
 const books=()=>libs.map(l=>esc(l.title+' · '+l.word_count+' 条'));
 function current(){
  const map=new Map();
  for(const i of targets()){
   const student=members()[i];
   const add=(task,pin)=>{
    const type=pin?({screening:0,note:9,library:7}[task.kind]??6):task.desk??(task.recall?2:task.pool?1:task.title?.startsWith('作文')?3:task.kind==='test'?4:task.kind==='form'?5:7);
    const date=pin?'':task.date;
    const title=task.title||actions[type][0];
    const key=JSON.stringify([pin,type,title,date,task.part,task.library_title,task.target,task.desk_origin,task.start,task.end]);
    const source=meta.orders.find(o=>o.plan.id===task.desk_origin)?.plan;
    const book=libs.findIndex(l=>source?l.id===source.library:l.title===task.library_title||title.includes(l.title));
    if(!map.has(key))map.set(key,{type,source,title:esc(title),sub:pin?'置顶任务':date.slice(5)+' · '+actions[type][0],date,book,part:task.part,rows:[],pin});
    const done=task.complete===true||((task.total>0||task.skipped)&&task.done>=task.total);
    const rows=map.get(key).rows;
    const previous=rows.find(r=>r.i===i);
    if(previous){
     previous.done=previous.done&&done;
     previous.progress+=Number(task.done)||0;
     previous.total+=Number(task.total)||0
    }else rows.push({i,done,progress:Number(task.done)||0,total:Number(task.total)||0});
   };
   for(const pin of pins.students?.find(s=>s.id===student.id)?.tasks||[])add(pin,true);
   for(const t of student.items||[])if(t.date>=data.week&&t.date<=data.end)add(t,false);
  }
  return [...map.values()].sort((x,y)=>Number(y.pin)-Number(x.pin)||y.date.localeCompare(x.date))
 }
 
 function home(){
  q('[data-cohort]').textContent=group();
  q('[data-count]').innerHTML=peopleLabel(targets());
  q('.td-quick').innerHTML=actions.slice(0,4).map(([name,desc],i)=>btn('new:'+i,glyph(i)+'<span><strong>'+name+'</strong><small>'+desc+'</small></span>')).join('');
  q('.td-smalls').innerHTML=actions.slice(4,7).map(([name,,sym],i)=>btn('new:'+(4+i),icon(sym)+name)).join('');

  orders=current();
  q('.td-week').innerHTML=orders.map(({type,title,sub,rows,pin},j)=>{
   const h=rows.filter(s=>s.done).length,total=rows.length;
   return btn('detail:'+j,glyph(type)+'<span><strong>'+title+'</strong><small '+(pin?'class="td-red"':'')+'>'+sub+'</small></span><span class="td-amount">'+(type===9?total+' 人':h+' / '+total+' 人<span class="td-track"><i style="width:'+100*h/total+'%"></i></span>')+'</span>'+icon('chevron-right'),'td-task')
  }).join('');
  q('[data-foot]').textContent=(orders.length?'':'暂无本周安排 · ')+data.week+' — '+data.end;
 }
 function show(title,html){
  if(overlay.hidden){restoreFocus=document.activeElement;host.parentNode.querySelector('nav').inert=true}
  overlay.hidden=false;q('#td-title').textContent=title;body.innerHTML=html;
  phone.querySelectorAll(':scope>header,:scope>.td-home,:scope>nav').forEach(el=>el.inert=true);
  q('.td-overlay>section').scrollTop=0;
  q('[data-do="close"]').focus({preventScroll:true})
 }
 function close(){
  if(signal.aborted)return;host.parentNode.querySelector('nav').inert=false;overlay.hidden=true;body.replaceChildren();
  phone.querySelectorAll(':scope>header,:scope>.td-home,:scope>nav').forEach(el=>el.inert=false);
  restoreFocus?.focus({preventScroll:true})
 }
 function scope(){
  show('选择班级',classes.map(([name,num],i)=>row('class:'+i,esc(name),'',num.length+' 人 '+icon(i===c?'check':'chevron-right'))).join(''))
 }
 function people(again=false){
  redo=again;
  const chips=()=>all().map((i)=>btn('person:'+i,(staged.includes(i)?icon('check'):'')+name(i),'','aria-pressed="'+staged.includes(i)+'"')).join('');
  show(redo?'指定学生重做':'选择布置对象',info(cohort(),staged.length+' / '+n()+' 人')+
    '<div class="td-people">'+chips()+'</div>'+btn('everyone',staged.length===n()?'清空选择':'选择全班','td-link')+
    (redo?note('保留原成绩','单独生成一轮练习，其他同学的任务不变。'):'')+
    action(redo?'选择原任务':'确定对象','confirmPeople','close','取消',!staged.length))
 }

 function details(j){
  const {type,title,sub,rows,book}=orders[j],done=rows.filter(x=>x.done),missing=rows.filter(x=>!x.done);
  const summary=type===9?note('接收名单',rows.map(x=>name(x.i)).join('、')):
   note('已完成 '+done.length+' / '+rows.length+' 人',done.map(x=>name(x.i)).join('、')||'暂无')+
   '<h3>未完成 · '+missing.length+' 人</h3>'+missing.map(x=>info(name(x.i),x.progress?x.progress+' / '+x.total:'尚未开始')).join('');
  show(title,info(cohort(),sub)+summary+(canRepeat(orders[j])?action('按此再布置','again:'+j):''))
 }
 const canRepeat=x=>[1,2].includes(x.type)&&x.part!=null||[0,3,7].includes(x.type)&&x.book>=0;
 const slots=(qty,ratios)=>{let pos=0,sum=0;return ratios.map((r,i)=>{sum+=r;const end=i===ratios.length-1?qty:Math.round(qty*sum);const num=end-pos;pos=end;return num})};
 function plan(t,num=200){
  if(t===1||t===2){
   const sizes=num<=2?[1,...(num===2?[1]:[])]:slots(num,[.3,.3,.4]);
   return sizes.map((v,i)=>info('周'+'一二三四'[i+(t===2?1:0)]+' · '+(t===1?'分段复习':'口答'),v+' 词')).join('')+(t===1?info('周四 · 总复习',num+' 词'):'')
  }
  return ''
 }
 function auto(){
  show('自动发布设置',info('每周日 10:00','北京时间')+
   [1,2].map((t,j)=>'<label class="td-check"><input type="checkbox" data-rule="'+j+'" '+(editRules[j]?'checked':'')+'><strong>'+actions[t][0]+'</strong></label>'+note(t===1?'周一至周四 · 按个人生词安排':'周二至周四 · 看英文，说中文',plan(t))).join('')+
   '<small>全班级规则。以 200 词为例，按实际生词数分配。无生词不发空任务，测试账号独立同步。</small>'+action('保存设置','rules'))
 }

 function begin(t,source=null,repeat=false){
  const grade=({'七':'7','八':'8','九':'9'})[group()[0]]||'9';
  const b=source?.book>=0?source.book:libs.findIndex(l=>t===3?l.category==='writing'&&(l.title.includes('G'+grade)||l.title.includes(group()[0]+'年级')):l.title.includes('基础突破'));
  const choice=b>=0?b:t===3?libs.findIndex(l=>l.category==='writing'):0;
  draft={id:crypto.randomUUID(),t,b:choice,repeat,part:repeat?source?.part:null,who:[...(repeat?staged:targets())],date:meta.today,
   week:source&&!repeat||meta.today>plus(meta.week,3)?1:0,range:'整本词书',lo:1,hi:Math.min(30,libs[choice]?.word_count||1),
   amount:group().includes('青云')?50:30,phrases:10,sentences:0,text:''};
  if(source?.source){
   const {lo,hi,amount,phrases,sentences}=source.source;
   if(t===3)Object.assign(draft,{amount,phrases,sentences});
   else if(t===0||t===7)Object.assign(draft,{range:'指定序号',lo,hi})
  }
  form()
 }
 const field=(name,html)=>'<label class="td-field">'+name+html+'</label>';
 const select=(key,options,idx)=>'<select data-field="'+key+'">'+options.map((v,i)=>'<option value="'+i+'" '+(i===idx?'selected':'')+'>'+v+'</option>').join('')+'</select>';
 const num=(name,key,min=0)=>field(name,'<input type="number" min="'+min+'" max="9999" required data-field="'+key+'" value="'+draft[key]+'">');
 function form(){
  const d=draft,t=d.t,weekly=(t===1||t===2)&&!d.repeat;
  let html=info('布置给',cohort()+' · '+peopleLabel(d.who));
  if(d.who.length<n())html+='<small>'+listName(d.who)+'</small>';
  if(weekly){
   html+=field('任务周',select('week',['本周 · '+meta.week,'下周 · '+plus(meta.week,7)],d.week));
   html+=note(t===2?'个人必做生词 · 看英文，说中文':'个人必做生词 · 每人最多 200 词',plan(t)+'<small>以 200 词为例。每人按实际生词数分配。</small>');
   html+=t===2?'<small>10 词一组，错词重练至全对。过期未做转入补做。</small>':'<small>阅读、完型英译中四选一，作文看中文默写。</small>'
  }else{
   if(t===1||t===2)html+=note('按原批次重做','取每位学生本周对应批次，不重复布置整周。');else if(t===9)html+=field('提醒内容','<input required maxlength="40" data-field="text" value="'+esc(d.text)+'">');
   else{
    html+=field('选择词书',t===3?'<select data-field="b">'+libs.map((l,i)=>l.category==='writing'?'<option value="'+i+'" '+(i===d.b?'selected':'')+'>'+books()[i]+'</option>':'').join('')+'</select>':select('b',books(),d.b));
    if(t===3)html+='<div class="td-pair">'+num('单词','amount')+num('短语','phrases')+num('句子','sentences')+'</div>'+note('三天默写','前两天各练一半，第三天全量过关。');
    else {
     html+=field('词书范围',select('range',['整本词书','指定序号'],d.range==='整本词书'?0:1));
     if(d.range!=='整本词书')html+='<div class="td-pair">'+num('从第几词','lo',1)+num('到第几词','hi',1)+'</div>';
     if(t===0&&d.range!=='整本词书')html+=note('指定范围','在当天任务中单独显示。整本筛词才会置顶。');
     if(t===0)html+=note('筛选后自动安排复习','不熟悉的词进入个人生词池，按周分三次复习，周四总复习。');
     
    }
   }
   html+=field('开始日期','<input type="date" min="'+meta.today+'" max="'+plus(meta.today,90)+'" required data-field="date" value="'+esc(d.date)+'">');
  }
  if(d.repeat)html+=note('重做安排','保留原成绩，单独生成一轮。');
  show((d.repeat?'重做 · ':'')+actions[t][0],html+'<div role="alert" class="td-alert"></div>'+action('预览安排','preview','close','取消'))
 }
 function preview(){
  const d=draft,t=d.t,l=libs[d.b],weekly=(t===1||t===2)&&!d.repeat;
  const invalid=[...body.querySelectorAll('input')].find(el=>!el.checkValidity());
  if(invalid)return invalid.reportValidity();
  const request={id:d.id,kind:t,cohort:group(),students:d.who.map(i=>members()[i].id),
    date:weekly?plus(meta.week,7*d.week):d.date,redo:d.repeat};
  let description='',extra='';
  if(t===9){
   if(!d.text.trim())throw Error('请填写提醒内容');
   request.text=d.text.trim();description=esc(request.text);
  }else if(t===1||t===2){
   if(group()==='MySelf')throw Error('个人备考班沿用专属计划。');
   if(weekly&&!d.week&&meta.today>plus(meta.week,3))throw Error('本周发布窗口已结束，请改选下周。');
   if(d.repeat)request.part=d.part;
   description=d.repeat?'本周个人生词 · 原批次':(d.week?'下周':'本周')+'个人生词';
   extra=d.repeat?'每人按原批次词单重做':plan(t)+'<small>以 200 词为例。已有安排跳过，无生词不发空任务。'+(d.week?'周日 10:00 起生成，可提前做。':'仅补发缺少的计划。')+'</small>';
  }else{
   if(!l)throw Error('请先选择词书。');
   const lo=d.range==='整本词书'?1:d.lo,hi=d.range==='整本词书'?l.word_count:d.hi;
   if(!(lo>0&&lo<=hi&&hi<=l.word_count))throw Error('请检查起止序号，本书共 '+l.word_count+' 条。');
   Object.assign(request,{library:l.id,version:l.updated_at,lo,hi});
   description=esc(l.title);extra=info('练习范围','第 '+lo+'–'+hi+' 条');
   if(t===3){
    if(l.category!=='writing')throw Error('请选择作文词书。');
    if(!(d.amount+d.phrases+d.sentences))throw Error('至少选择一项默写内容。');
    Object.assign(request,{amount:d.amount,phrases:d.phrases,sentences:d.sentences});
    extra=info('默写内容',d.amount+' 词、'+d.phrases+' 短语、'+d.sentences+' 句')+'<small>前两天各一半，第三天全部默写。空批次跳过。</small>';
   }
  }
  const pinned=t===9||t===0&&!d.repeat&&request.lo===1&&request.hi===l.word_count;
  d.request=request;
  const html=info('班级',cohort())+info('对象',listName(d.who))+info(weekly?'任务周起始':'开始日期',request.date)+note(description,extra)+
   info('学生端入口',pinned?'置顶 · 今日任务':'当日任务')+'<small>同步在用测试账号，成绩独立统计。确认后立即记录安排。</small>';
  show((d.repeat?'重做 · ':'')+actions[t][0]+' · 预览',html+action(weekly&&d.week?'确认预约':'确认发布','save','edit','返回修改'))
 }
 function records(){
  const mine=meta.orders.filter(o=>o.plan.cohort===group());
  show('发布记录',info(cohort(),'本周进度')+orders.map(({type,title,sub,rows},j)=>row('detail:'+j,title,sub,rows.filter(x=>x.done).length+' / '+rows.length+' 人',glyph(type))).join('')+
   '<h3>任务管理发布记录</h3>'+mine.map(o=>info(esc(o.receipt.title),esc(o.plan.date)+' · '+o.receipt.added+' 人')).join('')+
   (mine.length?'':'<small>本班暂无新发布记录</small>')+btn('old','查看以往词汇任务','td-link'))
 }
 function warn(e){
  if(signal.aborted)return;
  let el=body.querySelector('.td-alert');
  if(overlay.hidden)el=q('[data-foot]');
  if(!el){el=document.createElement('div');el.className='td-alert';el.setAttribute('role','alert');body.append(el)}
  el.textContent=e.message||'操作未完成，请重试';
 }
 function runTool(k){
  if(picked.length&&['forms','test','oldPublish','weekly','pin'].includes(k))throw Error('此入口单独按班级发布，请先清空个人选择，改为全班。');
  close();return tools[k]()
 }
 async function handle(key,i){
  switch(key){
   case 'close':return close();
   case 'scope':return scope();
   case 'class':c=i;picked=[];home();return close();
   case 'people':staged=targets().slice();return people();
   case 'redo':staged=picked.slice();return people(true);
   case 'everyone':staged=staged.length===n()?[]:all();return people(redo);
   case 'person':staged=staged.includes(i)?staged.filter(x=>x!==i):[...staged,i].sort((a,b)=>a-b);return people(redo);
   case 'confirmPeople':
    if(!staged.length)return;
    if(!redo){picked=staged.length===n()?[]:staged.slice();home();return close()}
    return show('选择重做任务',note('仅限所选学生',listName(staged))+(orders.map((x,j)=>canRepeat(x)&&staged.every(z=>x.rows.some(r=>r.i===z))?row('redoTask:'+j,x.title,x.sub,icon('chevron-right'),glyph(x.type)):'').join('')||'<small>暂无共同的可重做任务。</small>')+btn('redoBack','重新选学生','td-link'));
   case 'redoBack':return people(true);
   case 'redoTask':return begin(orders[i].type,orders[i],true);
   case 'new':
    if(i===6)return show('更多任务',[7,8,9].map(t=>row('new:'+t,actions[t][0],t===8?'教师试练':actions[t][1],icon('chevron-right'),glyph(t))).join('')+
      row('tool:weekly','每周任务','选择课堂目标，按班级布置')+row('tool:pin','置顶管理','编辑、取消置顶')+row('tool:classroom','课堂过关')+row('tool:oldPublish','传统词汇任务'));
    if([4,5,8].includes(i))return runTool(({4:'test',5:'forms',8:'speech'})[i]);
    return begin(i);
   case 'detail':return details(i);
   case 'again':return begin(orders[i].type,orders[i]);
   case 'auto':editRules=[meta.rules.review,meta.rules.oral];return auto();
   case 'rules':
    if(editRules[1]&&!editRules[0])throw Error('口答依赖复习计划，请先开启生词复习。');
    meta.rules=await call('rules',{revision:meta.rules.revision,review:editRules[0],oral:editRules[1]});
    close();q('[data-foot]').textContent='全班级设置已更新 · 已发布任务保留';return;
   case 'edit':return form();
   case 'preview':return preview();
   case 'save':{
    const receipt=await call('publish',draft.request);
    if(signal.aborted)return;
    const text=receipt.title+' · 已安排 '+receipt.added+' 人'+(receipt.existing?' · 已有安排 '+receipt.existing:'')+(receipt.skipped?' · 跳过 '+receipt.skipped:'');
    close();q('[data-foot]').textContent=text;
    api.invalidate?.();
    try{
     [meta,data,pins]=await read();
     if(signal.aborted)return;
     const updated=data.students.filter(s=>s.cohort===group());
     const ids=targets().map(i=>members()[i].id);
     classes[c][1]=updated;
     picked=updated.flatMap((s,i)=>ids.includes(s.id)?[i]:[]);
     if(picked.length===n())picked=[];
     home();q('[data-foot]').textContent=text
    }catch{q('[data-foot]').textContent=text+'，请重新进入查看进度'}
    return;
   }
   case 'history':return records();
   case 'old':return show('以往词汇任务',oldTasks.map((t,j)=>t.cohort&&t.cohort!==group()?'':row('words:'+j,esc(t.title),t.word_count+' 个词')).join('')||'<small>本班暂无记录</small>');
   case 'words':{
    const task=oldTasks[i],book=await api.loadBook('task',task);
    return show(esc(task.title),note('任务词汇',book.words.map(w=>esc(w.en)).join(' · '))+btn('history','返回发布记录','td-link'))
   }
  }
 }
 signal.addEventListener('abort',()=>{const nav=host.parentNode?.querySelector('nav');if(nav)nav.inert=false},{once:true});
 root.addEventListener('input',e=>{
  const el=e.target,k=el.dataset.field;
  if(k&&draft)draft[k]=el.type==='number'?el.valueAsNumber:el.tagName==='SELECT'?(k==='range'?el.selectedOptions[0].textContent:Number(el.value)):el.value;
  if(el.dataset.rule!=null)editRules[Number(el.dataset.rule)]=el.checked
 });
 root.addEventListener('change',e=>{if(e.target.dataset.field==='range')form()});
 root.addEventListener('click',async e=>{
  if(busy)return;
  if(e.target===overlay)return close();
  const b=e.target.closest('button[data-do]');if(!b||b.disabled)return;
  const [key,j]=b.dataset.do.split(':');
  busy=true;b.disabled=true;
  try{if(key==='tool')await runTool(j);else await handle(key,Number(j))}
  catch(err){warn(err)}
  finally{busy=false;b.disabled=false}
 });
 root.addEventListener('keydown',e=>{if(!busy&&e.key==='Escape'&&!overlay.hidden)close()});
 home()
}
