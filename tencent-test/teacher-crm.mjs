// Teacher-only, no browser storage of student profiles or marks.
const levels=['A+','A','B+','B','C+','C']
const model=[
 ['听说','模仿朗读',1,4],['听说','信息获取 · 对话',6,1],['听说','信息获取 · 短文',4,1],['听说','短文复述',1,8],['听说','提问',2,1.5],
 ['阅读与完形','完形填空',10,1],['阅读与完形','阅读 A',5,1.5],['阅读与完形','阅读 B',5,1.5],['阅读与完形','阅读 C',5,1.5],['阅读与完形','六选五',5,2],['阅读与完形','阅读匹配',5,1.5],
 ['语法','语法填空',10,1],['作文','书面表达',1,15]
].map(([group,name,n,pts],i)=>({group,name,n,pts,key:i}))
const el=(tag,text,cl)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cl)n.className=cl;return n}
const md=d=>d.slice(5).replace('-','/')
const calc=a=>a.reduce((s,v)=>s+v,0)
const maxOf=t=>calc(t.map(f=>f.n*f.pts))
const number=v=>v==null?'—':String(Math.round(v*100)/100)
const copy=o=>JSON.parse(JSON.stringify(o))
const base={name:'深圳中考',parts:model}
const shell=`<div class="bar">
 <svg class="brand" viewBox="194 196 867 678" aria-hidden="true"><path d="M1037 220 956 368H640C558 368 518 394 518 430C518 462 542 468 600 468H778C918 468 974 508 974 593C974 734 849 850 677 850H218L317 698H666C729 698 769 676 769 639C769 609 746 606 690 606H526C402 606 323 567 323 477C323 335 461 220 626 220Z"/></svg>
<h1>班级与学生</h1><span class="crumb">/　学生档案</span><button id="se-back" class="link">‹ 返回</button>
<div class="picks"><select id="se-class" aria-label="班级"></select><button id="se-tpl" class="template"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M10 10v10M3 15h18"/></svg>分值模板</button></div>
</div>
<div class="workspace">
<div id="se-actions" class="end tools">
 <div class="row"><div class="tabs" id="se-scope" aria-label="统计范围"><button>全班学情</button><button>个人档案</button></div><select id="se-person" aria-label="切换学生" hidden></select></div>
 <div class="row"><button data-edit="log" id="se-log" hidden>记跟进</button><button class="main" id="se-input">＋ 录成绩</button></div>
</div>
<div id="se-tip" class="aboard" role="status"></div>
<form class="box" id="se-editor" hidden autocomplete="off"></form>
<div id="se-body">
 <div class="exam-pick"><select aria-label="选择考试" id="se-choose"></select><button class="link" id="se-adjust">改成绩</button></div>
 <div class="cols">
 <div class="box trend">
  <div class="end"><h2 id="se-caption">全班均分</h2><div class="tabs" id="se-kind" role="group" aria-label="成绩类型"><button>总分</button><button>题型</button><button>小题</button></div></div>
  <div class="filters" hidden><select id="se-unit" aria-label="选择题型"></select><select id="se-q" aria-label="选择第几小题"></select></div>
  <div class="mini" id="se-ranks"></div><div class="result end"><div class="mark" aria-live="polite"><b class="score"></b><span class="tot"></span><span class="diff"></span></div><button class="link" id="se-rate">看得分率</button></div>
  <div id="se-desc" class="mini"></div>
  <div id="se-graph" aria-label="考试成绩，选择日期查看详情"></div>
  <div class="exam">
   <div class="end"><h3>阅读理解</h3><span id="se-rsum" class="metric-title"></span></div>
   <div class="subjects"></div>
  </div>
 </div>
 <div class="box roster">
  <div class="m-head"><div class="end"><h2 id="se-exam"></h2></div><div class="mini" id="se-stat"></div></div>
  <div id="se-board"></div>
  <div class="base mini"><span>点击姓名查看个人档案</span><span id="se-n"></span></div>
 </div>
 <div class="right">
  <div class="box profile">
   <div class="end"><h3><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--blue)" stroke-width="1.8"><path d="M20 5c-3-3-6-1-8 1C9 3 6 3 4 5s-2 6 0 8l8 8 8-8c2-2 2-6 0-8Z"/></svg>孩子最在意的事</h3><button class="link" data-edit="focus">编辑</button></div>
   <p id="se-care"></p>
   <div class="rule"></div>
   <div class="end"><h3><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--warm)" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></svg>近期薄弱点</h3><button class="link" data-edit="weak">更新</button></div>
   <div class="tags row"></div><p id="se-why"></p>
   <div class="next"><b>下次课</b><span id="se-plan"></span></div>
  </div>
  <div class="box family">
   <div class="end"><h3><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--dim)" stroke-width="1.9"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>家庭沟通与缴费</h3><button class="link" id="se-hide" aria-expanded="false">查看</button></div>
   <div id="se-family" hidden><dl></dl><button class="link" data-edit="home">编辑家庭记录</button></div>
  </div>
 </div>
 </div>

 <div class="box ledger"><details><summary id="se-matrix">各题型得分</summary><div class="ledger-grid"></div></details></div>
 <div class="box ledger" id="se-register"><details><summary>成绩登记记录</summary><div class="journal"></div></details></div>
 <div class="box logs">
  <div class="end"><h2>跟进记录</h2><button class="link" id="se-more"></button></div>
  <div id="se-history"></div>
 </div>
</div>
</div>`
const sumComplete=xs=>xs.every(v=>v!=null)?Math.round(calc(xs)*100)/100:null
function normalize(row){
 if(!row||row.absent)return null
 const sections=row.sections.map((v,i)=>v??sumComplete(row.points[i]))
 return {sections,total:row.total??sumComplete(sections),points:row.points}
}
function rankText(row){
 if(!row)return ''
 if(row.absent)return '缺考'
 return [row.level&&'英语 '+row.level,row.classRank&&'班级第 '+row.classRank+' 名',row.gradeRank&&'年级第 '+row.gradeRank+' 名'].filter(Boolean).join(' · ')
}
export async function teacherCRM(api,container,classes,cohort,uid,onBack){
 const host=el('div'),shadow=host.attachShadow({mode:'open'}),root=el('section')
 root.id='se-students';root.innerHTML=shell
 const style=el('link');style.rel='stylesheet';style.href=new URL('./teacher-crm.css?v=gradegrid1',import.meta.url)
 const styled=new Promise((ok,fail)=>{style.onload=ok;style.onerror=()=>fail(Error('无法加载档案样式'))})
 shadow.append(style,root);root.hidden=true;container.replaceChildren(host)
 const $=sel=>root.querySelector(sel),all=sel=>Array.from(root.querySelectorAll(sel))
const cls=$('#se-class'),student=$('#se-person'),form=$('#se-editor'),unit=$('#se-unit'),question=$('#se-q')
 const rpc=(p_action,details={})=>api('/rest/v1/rpc/rw_teacher_crm','POST',{p_action,p:{cohort,...details}})
 let students=[],book=[],templates=[],groupLabel='',id=0,individual=false,mode=0,section=6,q=0,selected=-1,rate=false,expanded=false,unlocked=false,editor='',serial=Date.now()
 const active=()=>students[id],events=()=>book,nowExam=()=>book[selected],last=()=>book.length-1
 const names=()=>students.map(s=>s.name)
 const getRow=(e,s=active())=>e?.rows?.[s.uid]
 const record=()=>active().body
 function prepare(e){e.scores=students.map(s=>normalize(getRow(e,s)));return e}
 async function loadClass(person){
  const data=await rpc('load')
  students=data.members.map(s=>({...s,...(data.profiles[s.uid]||{rev:0,body:{care:'',weak:['','',''],fee:['','','',''],logs:[]}})}))
  if(!students.length)throw Error('暂无在读学生')
  templates=[base,...data.templates];groupLabel=data.grade
  book=data.exams.map(prepare);selected=last();mode=0;rate=false
  const n=students.findIndex(s=>s.uid===person)
  switchTo(n>=0,Math.max(0,n))
 }
const part=(e,key=section)=>e.template.parts.find(p=>p.key===key)
const upper=(e,m=mode,key=section,pos=q)=>{
 if(!m)return maxOf(e.template.parts)
 const p=part(e,key)
 return !p||m===2&&p.n<=pos?null:m===1?p.n*p.pts:p.pts
}
function metric(e,who=individual?id:-1,m=mode,key=section,pos=q,percent=rate){
 const max=upper(e,m,key,pos)
 if(!max)return null
 const k=e.template.parts.findIndex(p=>p.key===key)
 const points=e.scores.filter((row,i)=>row&&(who<0||who===i)).map(row=>m===0?row.total:m===1?row.sections[k]:row.points[k][pos]).filter(x=>x!=null)
 return points.length?calc(points)/points.length*(percent?100/max:1):null
}
function calcDiff(x,y){
 if(x==null||y==null)return '—'
 const d=Math.round((x-y)*100)/100
 return d>0?'+'+number(d):d===0?'持平':number(d)
}
function valid(e){
 if(!e||upper(e)==null)return false
 if(mode&&part(e).name!==part(nowExam())?.name)return false
 return rate||upper(e)===upper(nowExam())
}
function label(){return !mode?'总分':part(nowExam()).name+(mode===2?' · 第 '+(q+1)+' 小题':'')}
function journal(){
 const list=$('.journal');list.replaceChildren()
 book.forEach((e,i)=>{
  students.forEach((s,j)=>{
   const r=getRow(e,s)
   if(!r||(individual&&id!==j))return
   const b=action('',()=>{selected=i;switchTo(true,j);host.scrollIntoView({block:'start'})},'')
   b.append(el('b',e.date+' · '+e.title+' · '+s.name),el('b',r.absent?'缺考':number(e.scores[j]?.total)))
   const detail=[rankText(r),r.note].filter(Boolean).join('　')
   if(detail)b.append(el('small',detail))
   list.prepend(b)
  })
 })
 if(!list.children.length)list.append(el('p','暂无登记记录','mini'))
}
const graph=$('#se-graph')
function draw(){
 if(!nowExam())return
 const width=Math.floor(graph.getBoundingClientRect().width)
 if(width<1)return
 const start=Math.min(selected,Math.max(0,last()-5)),rows=events().slice(start,start+6),vals=rows.map(e=>valid(e)?metric(e):null)
 const hi=rate?100:upper(nowExam()),numbers=vals.filter(v=>v!=null),pad=hi*.12
 const low=Math.max(0,Math.min(hi*.65,...numbers)-pad),high=Math.min(hi,Math.max(hi*.8,...numbers)+pad)
 const h=graph.clientHeight,step=width/rows.length,x=i=>(i+.5)*step,y=v=>Math.round(30+(high-v)/(high-low)*(h-80))
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('width','100%');svg.setAttribute('height',h);svg.setAttribute('aria-hidden','true')
 const floor=h-36
 let lines='',i=0
 while(i<vals.length){
  if(vals[i]==null){i++;continue}
  const left=i
  let path='M'+x(i)+' '+y(vals[i])
  while(i+1<vals.length&&vals[i+1]!=null){i++;path+=' L'+x(i)+' '+y(vals[i])}
  lines+='<path d="'+path+' V'+floor+' H'+x(left)+' Z" fill="url(#se-fill)"/><path d="'+path+'" fill="none" stroke="var(--blue)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>'
  i++
 }
 svg.innerHTML='<defs><linearGradient id="se-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--blue)" stop-opacity=".16"/><stop offset="100%" stop-color="var(--blue)" stop-opacity=".01"/></linearGradient></defs>'+[0,1,2,3].map(i=>'<path d="M0 '+(30+i*(floor-30)/3)+'h'+width+'" fill="none" stroke="var(--bd)" stroke-dasharray="3 4"/>').join('')+lines+'<path d="M'+x(selected-start)+' 25 V'+floor+'" stroke="var(--blue)" stroke-opacity=".38" stroke-dasharray="3 3"/>'
 graph.replaceChildren(svg)
 rows.forEach((e,i)=>{
  const value=vals[i],b=el('button',null,'g-hit'),n=el('b',value==null?'—':number(Math.round(value*10)/10)+(rate?'%':'')),dot=el('i')
  b.style.left=step*i+'px';b.style.width=step+'px';n.style.top=(value==null?90:y(value)-25)+'px'
  if(step<55)n.style.fontSize='11px'
  b.setAttribute('aria-pressed',String(i+start===selected))
  b.setAttribute('aria-label',e.date+' '+e.title+' '+(value==null?'暂无可比数据':number(value)+(rate?'%':'分')))
  if(value!=null){dot.style.top=y(value)-4.5+'px';b.append(dot)}
  b.append(n,el('span',md(e.date)))
  b.onclick=()=>{selected=i+start;chart()}
  graph.append(b)
 })
}
function changePart(key,m=1){mode=m;section=key;q=0;chart()}
function chart(){
 const choose=$('#se-choose')
 $('.exam-pick').hidden=$('#se-register').hidden=$('.ledger').hidden=!book.length
 choose.replaceChildren(...book.map((e,i)=>new Option(e.date+' · '+e.title,i)).reverse())
 choose.value=String(selected)
 journal()
 if(!book.length){
  $('.filters').hidden=true
  $('#se-n').textContent=$('#se-ranks').textContent=$('#se-desc').textContent=''
  $('.ledger-grid').replaceChildren()
  $('#se-exam').textContent='班级名单';$('#se-stat').textContent='点击姓名打开个人档案'
  $('#se-board').replaceChildren(...students.map((s,i)=>action(s.name+' ›',()=>switchTo(true,i),'rline')))
  $('#se-caption').textContent=individual?active().name+' · 成绩':'全班均分'
  $('#se-kind').hidden=$('.result').hidden=$('.exam').hidden=true
  graph.replaceChildren(el('div','暂无考试，点「录成绩」开始登记','empty'))
  return
 }
 $('#se-kind').hidden=$('.result').hidden=false
 $('#se-ranks').textContent=individual?[rankText(getRow(nowExam())),getRow(nowExam())?.note].filter(Boolean).join('　'):''
 const e=nowExam(),prev=events()[selected-1],t=e.template.parts
 const totals=e.template.totalOnly===true
 if(totals)mode=0
 $('#se-kind').hidden=totals
 $('.ledger').hidden=totals
 if(!part(e)){section=t[0].key;q=0;if(mode)mode=0}
 if(q>=part(e).n)q=0
 all('#se-kind button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===mode)))
 $('.filters').hidden=!mode;question.hidden=mode!==2
 unit.replaceChildren(...t.map(p=>new Option(p.name,p.key)))
 unit.value=String(section)
 question.replaceChildren(...Array.from({length:part(e).n},(_,j)=>new Option('第 '+(j+1)+' 小题',j)));question.value=String(q)
 const v=metric(e),prior=valid(prev)?metric(prev):null,d=calcDiff(v,prior)
 $('#se-caption').textContent=individual?active().name+' · '+(rate?'得分率':'成绩'):rate?'全班得分率':'全班均分'
 $('.score').textContent=number(v)+(rate&&v!=null?'%':'')
 $('.tot').textContent=rate?'满分 '+number(upper(e)):' / '+number(upper(e))+' 分'
 $('.diff').textContent=d==='—'?'':d==='持平'?'与上次持平':'较上次 '+d+(rate?' 个百分点':' 分')
 $('.diff').classList.toggle('down',d.startsWith('-'))
 $('#se-rate').textContent=rate?'看原始分':'看得分率'
 const visible=events().slice(Math.min(selected,Math.max(0,last()-5)),Math.min(selected,Math.max(0,last()-5))+6)
 const info=visible.some(a=>!valid(a))?'不同满分或缺项断开显示':mode===2?'同一题型内按题序对比':'点日期查看当次成绩'
 $('#se-desc').textContent=e.template.name+' · '+md(e.date)+' · '+info
 $('#se-exam').textContent=md(e.date)+' '+e.title
 $('#se-stat').textContent=label()+' · '+(rate?'得分率':'满分 '+number(upper(e))+' 分')
 $('#se-n').textContent=students.filter((_,j)=>metric(e,j)!=null).length+' / '+names().length+' 人有分数'
 const board=$('#se-board');board.replaceChildren()
 const head=el('div',null,'rline head')
 for(const name of ['学生','上次','本次','变化'])head.append(el('span',name))
 board.append(head)
 names().forEach((name,j)=>{
  const b=el('button',null,'rline'),x=metric(e,j),y=valid(prev)?metric(prev,j):null,diff=calcDiff(x,y)
  const display=v=>number(v)+(rate&&v!=null?'%':'')
  b.append(el('b',name+' ›'),el('span',display(y)),el('b',display(x)),el('span',diff,diff.startsWith('+')?'rise':diff.startsWith('-')?'down':'mini'))
  const r=getRow(e,students[j])
  if(r?.level||r?.absent||r?.classRank)b.firstChild.append(el('small',r.absent?'缺考':[r.level,r.classRank&&'班排 '+r.classRank].filter(Boolean).join(' · ')))
  b.onclick=()=>switchTo(true,j);board.append(b)
 })
 const readings=t.filter(p=>[6,7,8].includes(p.key)),cells=$('.subjects')
 $('.exam').hidden=!readings.length;cells.replaceChildren()
 const reading=readings.map(p=>metric(e,individual?id:-1,1,p.key,0,false))
 const sums=students.map((_,j)=>individual&&id!==j?null:sumComplete(readings.map(p=>metric(e,j,1,p.key,0,false)))).filter(v=>v!=null)
 $('#se-rsum').textContent=(individual?'合计 ':'全班平均 ')+(sums.length?number(calc(sums)/sums.length):'—')+' / '+number(maxOf(readings))+' 分'
 readings.forEach((p,i)=>{
  const b=el('button'),n=el('b',number(reading[i]))
  n.append(el('small',' / '+number(p.n*p.pts)));b.append(el('span',p.name),n)
  b.setAttribute('aria-pressed',String(!!mode&&section===p.key))
  b.onclick=()=>changePart(p.key);cells.append(b)
 })
 $('#se-matrix').textContent='全部题型 · '+t.length+' 项　'+calc(t.map(p=>p.n))+' 小题　满分 '+number(maxOf(t))+' 分'
 const grid=$('.ledger-grid');grid.replaceChildren()
 t.forEach(p=>{
  const b=el('button'),n=metric(e,individual?id:-1,1,p.key,0,false)
  b.append(el('span',p.name),el('strong',number(n)+' / '+number(p.n*p.pts)))
  b.setAttribute('aria-pressed',String(mode===1&&section===p.key))
  b.onclick=()=>changePart(p.key);grid.append(b)
 })
 draw()
}
function history(){
 const h=$('#se-history'),list=record().logs;h.replaceChildren()
 list.slice(0,expanded?list.length:2).forEach(([date,type,msg])=>{
  const entry=el('div',null,'entry')
  entry.append(el('time',md(date)),el('b',type),el('p',msg));h.append(entry)
 })
 if(!list.length)h.append(el('p','暂无跟进记录','mini'))
 $('#se-more').hidden=list.length<=2
 $('#se-more').textContent=expanded?'收起':'查看全部 '+list.length+' 条 ›'
}
function privacy(){
 $('#se-hide').textContent=unlocked?'隐藏':'查看'
 $('#se-hide').setAttribute('aria-expanded',String(unlocked))
 $('#se-family').hidden=!unlocked
 const dl=$('.family dl');dl.replaceChildren()
 if(unlocked)['缴费周期','提醒时间','沟通偏好','缴费习惯'].forEach((title,i)=>dl.append(el('dt',title),el('dd',record().fee[i]||'未记录')))
}

function render(){
 cls.value=cohort
 const a=record()
 student.replaceChildren(...names().map((n,i)=>new Option(n,i)))
 student.value=String(id)
 all('#se-scope button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===Number(individual))))
 student.hidden=$('#se-log').hidden=$('.logs').hidden=$('.right').hidden=!individual
 $('.roster').hidden=individual
 $('#se-care').textContent=a.care||'尚未记录'
 $('.tags').replaceChildren(...a.weak[0].split(/[、，,]/).filter(Boolean).map(text=>el('span',text.trim(),'tag')))
 $('#se-why').textContent=a.weak[1]||'尚未记录';$('#se-plan').textContent=a.weak[2]||'待安排'
 privacy();history();chart()
}
function switchTo(who,j){individual=who;id=j;unlocked=false;expanded=false;$('#se-tip').textContent='';render()}
function closeEditor(){
 $('#se-back').hidden=false;editor='';form.hidden=true;form.onsubmit=null;form.replaceChildren();$('#se-body').hidden=false;$('#se-actions').hidden=false
 cls.disabled=student.disabled=$('#se-tpl').disabled=false;render()
}
function openPanel(type,title){
 editor=type;unlocked=false;privacy()
 $('#se-tip').textContent='';$('#se-body').hidden=$('#se-actions').hidden=true;form.hidden=false
 cls.disabled=student.disabled=$('#se-tpl').disabled=true;$('#se-back').hidden=true
 const h=el('div',null,'end'),close=el('button','返回','link')
 close.type='button';close.onclick=closeEditor
 h.append(el('h2',title),close);form.replaceChildren(h)
}
function finish(label,action){
 const row=el('div',null,'end tfoot'),error=el('span',null,'error'),ok=el('button',label,'main')
 error.setAttribute('role','alert');ok.type='submit'
 row.append(error,ok);form.append(row)
 form.onsubmit=async e=>{
  e.preventDefault();if(form.inert)return
  form.inert=true;error.textContent='保存中…'
  try{error.textContent=await action()||''}catch(err){error.textContent=err.message||'保存失败，请重试'}
  finally{form.inert=false}
 }
}
function edit(type){
 openPanel(type,active().name+' · '+({log:'新增跟进',focus:'孩子最在意的事',weak:'更新近期薄弱点',home:'家庭沟通与缴费'})[type])
 const a=copy(record())
 const fields=el('div',null,'fields');form.append(fields)
 function field(name,label,value,kind='text',wide=true,max=null){
  const l=el('label',label,wide?'full':'')
  const input=el(kind==='area'?'textarea':Array.isArray(kind)?'select':'input')
  if(Array.isArray(kind))kind.forEach(t=>input.add(new Option(t,t)))
  else if(kind!=='area')input.type=kind
  if(kind==='number'){input.step=name.startsWith('num')?'1':'0.5';input.min=name.startsWith('num')?'1':'0';input.max=max}
  if(kind==='area'||kind==='text')input.maxLength=kind==='area'?250:40
  input.name=name;input.value=value;input.required=type==='log'
  l.append(input);fields.append(l);return input
 }
 const now=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date())
 if(type==='focus')field('care','在意的事、适合的反馈方式',a.care,'area')
 if(type==='home')['缴费周期','提醒时间','沟通偏好','缴费习惯'].forEach((name,i)=>field('f'+i,name,a.fee[i],i===3?'area':'text',i>=2))
 if(type==='weak'){
  field('tag','知识点（用顿号分开）',a.weak[0]);field('why','最近的错题表现',a.weak[1],'area');field('plan','下一次课怎么练',a.weak[2],'area')
 }
 if(type==='log'){
  field('date','日期',now,'date',false);field('kind','方式','课堂观察',['课堂观察','课后跟进','家校沟通'],false)
  field('msg','跟进内容','','area')
 }

 finish('保存',async()=>{
  const f=Object.fromEntries(new FormData(form))
  for(const k in f)f[k]=f[k].trim()
  if(type==='log'&&Object.values(f).some(v=>!v))return '请补全记录。'
  if(type==='home'){a.fee=a.fee.map((_,k)=>f['f'+k]);unlocked=false}
  if(type==='focus')a.care=f.care
  if(type==='weak'){a.weak=[f.tag,f.why,f.plan];if(a.weak.some(Boolean))a.logs.unshift([now,'薄弱点',a.weak.filter(Boolean).join(' · ')])}
  if(type==='log'){a.logs.unshift([f.date,f.kind,f.msg]);a.logs.sort((x,y)=>y[0].localeCompare(x[0]))}
  const s=active(),res=await rpc('profile',{uid:s.uid,rev:s.rev,body:a})
  s.body=a;s.rev=res.rev;closeEditor();$('#se-tip').textContent='档案已保存'
 })
}

function fieldLabel(name,control){
 const l=el('label',name);l.append(control);return l
}
function input(value,desc,type='text'){
 const it=el('input');it.type=type;it.value=value;it.required=true;it.setAttribute('aria-label',desc)
 if(type==='text')it.maxLength=32
 return it
}
function action(text,fn,cl='link'){
 const b=el('button',text,cl);b.type='button';b.onclick=fn;return b
}
const plans=()=>templates,gradeLabel=()=>groupLabel
function template(){
 openPanel('tpl',gradeLabel()+' · 分值模板')
 const fields=el('div',null,'fields'),which=el('select'),title=input('','新模板名称'),summary=el('div',null,'meta-sum'),table=el('div',null,'tsheet')
 const groupNames=['听说','阅读与完形','语法','作文']
 plans().forEach((p,i)=>which.add(new Option(p.name+' · '+number(maxOf(p.parts))+' 分',i)))
 which.value=String(plans().length-1)
 fields.append(fieldLabel('复制自',which),fieldLabel('新模板名称',title))
 const tools=el('div',null,'scope-tools'),single=el('select'),full=input(100,'考试满分','number')
 single.setAttribute('aria-label','仅考一个题型')
 full.min=.01;full.max=150;full.step=.01
 const fullBox=fieldLabel('考试满分',full)
 let t,totals=false
 const previous=new Map()
 function toggle(p,on){
  if(p.n>0)previous.set(p.key,p.n)
  p.n=on?(p.n||previous.get(p.key)||1):0
 }
 const all=action('全部题型',()=>{totals=false;t.forEach(p=>toggle(p,true));drawSheet()})
 const only=action('仅录总分',()=>{totals=!totals;drawSheet()})
 single.onchange=()=>{if(single.value==='')return;totals=false;t.forEach(p=>toggle(p,p.key===Number(single.value)));drawSheet()}
 tools.append(all,single,only)
 form.append(fields,tools,summary,fullBox,table)
 full.oninput=()=>update()
 function update(){
  const active=t.filter(p=>p.n>0)
  const count=calc(active.map(p=>p.n))
  summary.replaceChildren(el('strong','满分 '+number(totals?+full.value:maxOf(active))+' 分'),el('span',totals?'仅录总分 · 不分题型':'共 '+count+' 小题'))
  if(totals)return
  const reading=active.filter(p=>[6,7,8].includes(p.key))
  if(reading.length)summary.append(el('span','阅读 '+reading.map(p=>'ABC'[p.key-6]).join(' / ')+'　'+reading.map(p=>number(p.n*p.pts)).join(' / ')))
  groupNames.forEach((g,i)=>{
   const set=table.children[i],list=active.filter(a=>a.group===g)
   set.querySelector('b').textContent=g+(list.length?' '+number(maxOf(list)):' · 不考')
   set.querySelector('button').textContent=list.length?'整组不考':'启用整组'
   set.querySelector('button').disabled=!t.some(p=>p.group===g)
  })
  single.value=active.length===1?String(active[0].key):''
 }
 function drawSheet(){
  table.replaceChildren()
  table.hidden=totals;fullBox.hidden=full.disabled=!totals
  only.setAttribute('aria-pressed',String(totals))
  single.replaceChildren(new Option('仅考单项…',''),...t.map(p=>new Option('仅考 '+p.name,p.key)))
  single.value=''
  if(totals){update();return}
  groupNames.forEach(g=>{
   const set=el('div',null,'tset'),cap=el('div',null,'tr cap')
   cap.append(el('b',g),el('span','题量'),el('span','每题'),el('span','小计'),el('span',''))
   const bar=el('div',null,'scope-head')
   bar.append(cap.firstChild,action('整组不考',()=>{
    const list=t.filter(p=>p.group===g),enable=!list.some(p=>p.n>0)
    list.forEach(p=>toggle(p,enable));drawSheet()
   }))
   cap.prepend(el('span','题型'))
   set.append(bar,cap)
   t.filter(p=>p.group===g).forEach(p=>{
    const row=el('div',null,'tr'),name=input(p.name,'题型名称'),n=input(p.n,p.name+' 题量','number'),v=input(p.pts,p.name+' 每题分值','number'),sub=el('strong',number(p.n*p.pts))
    n.min=0;n.max=60;n.step=1;v.min=.01;v.max=150;v.step=.01
    const sync=()=>{row.classList.toggle('skipped',!p.n);v.disabled=!p.n;name.required=!!p.n;sub.textContent=p.n?number(p.n*p.pts):'不考'}
    sync()
    name.oninput=()=>{p.name=name.value.trim();[...single.options].find(o=>o.value===String(p.key)).text='仅考 '+p.name}
    n.oninput=v.oninput=()=>{p.n=Number(n.value);p.pts=Number(v.value);sync();update()}
    const del=action('−',()=>{t=t.filter(a=>a!==p);drawSheet()},'remove')
    del.setAttribute('aria-label','移除'+p.name)
    row.append(name,n,v,sub,del);set.append(row)
   })
   set.append(action('＋ 添加题型',()=>{t.push({name:'新题型',group:g,key:serial++,n:1,pts:1});drawSheet();const inputs=table.children[groupNames.indexOf(g)].querySelectorAll('input[type=text]');inputs[inputs.length-1].select()}))
   table.append(set)
  })
  update()
 }
 which.onchange=()=>{
  const src=plans()[Number(which.value)]
  totals=!!src.totalOnly;previous.clear()
  full.value=totals?maxOf(src.parts):100
  t=copy(totals?model:src.parts)
  title.value=gradeLabel()+'期末 · '+(plans().length===1?'本学期':'版本 '+plans().length)
  drawSheet()
 }
 which.onchange()
 form.append(el('p','题量填 0 表示不考，不计入成绩。另存不影响历史考试。','mini smallprint'))
 finish('另存为新模板',async()=>{
  if(!title.value.trim()||plans().some(p=>p.name===title.value.trim()))return '请给新版本起一个不同的名称。'
  const parts=totals?[{key:serial++,name:'英语总分',group:'阅读与完形',n:1,pts:+full.value}]:t.filter(p=>p.n>0)
  if(!parts.length)return '请启用至少一个题型，或选择「仅录总分」。'
  if(parts.length>60)return '最多支持 60 个题型。'
  if(parts.some(p=>!p.name)||new Set(parts.map(p=>p.name)).size!==parts.length)return '请检查题型名称是否为空或重复。'
  if(calc(parts.map(p=>p.n))>200)return '最多支持 200 小题。'
  const body={name:title.value.trim(),parts:copy(parts),totalOnly:totals};await rpc('template',{body});plans().push(body)
  closeEditor();$('#se-tip').textContent='已另存「'+title.value.trim()+'」，录成绩时可选。'
 })
}
function enter(adjust){
 const exam=adjust?nowExam():null
 openPanel('exam',exam?'修改成绩':'登记成绩')
 const date=input(exam?.date||new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date()),'考试日期','date')
 const title=input(exam?.title||'','考试名称');title.placeholder='例如 期末模拟'
 const which=el('select'),person=el('select'),header=el('div',null,'fields'),layout=el('div'),status=el('div',null,'mini')
 const options=exam?[exam.template]:plans()
 options.forEach((t,i)=>which.add(new Option(t.name+' · '+number(maxOf(t.parts))+' 分',i)))
 which.value=String(options.length-1);which.disabled=adjust
 students.forEach((s,i)=>person.add(new Option(s.name,i)))
 person.value=String(id)
 header.append(fieldLabel('考试日期',date),fieldLabel('考试名称',title),fieldLabel('分值模板',which),fieldLabel('学生',person))
 form.append(header,status,layout)
 const current=()=>options[Number(which.value)],draft=new Map()
 let who=id
 function optional(desc,value,max,min=0,step=.01){
  const it=input(value??'',desc,'number')
  it.required=false;it.min=min;it.max=max;it.step=step;it.placeholder='—'
  return it
 }
 function show(){
  const s=students[who],t=current(),old=draft.get(s.uid)||getRow(exam,s)||{}
  const attendance=el('select'),level=el('select'),note=el('textarea'),summary=el('div',null,'fields'),details=el('div'),items=el('div')
  attendance.add(new Option('正常','present'));attendance.add(new Option('缺考','absent'))
  attendance.value=old.absent?'absent':'present'
  level.add(new Option('未登记',''));levels.forEach(l=>level.add(new Option(l,l)));level.value=old.level||''
  note.value=old.note||'';note.maxLength=500;note.rows=2;note.placeholder='选填，可记录成绩来源或当次情况'
  const cr=optional('班级排名',old.classRank,9999999,1,1),gr=optional('年级排名',old.gradeRank,9999999,1,1),total=optional('英语总分',old.total,maxOf(t.parts).toFixed(2))
  const fields=el('div',null,'fields')
  fields.append(fieldLabel('英语总分 / '+number(maxOf(t.parts)),total),fieldLabel('英语等级（选填）',level),fieldLabel('班级排名（选填）',cr),fieldLabel('年级排名（选填）',gr))
  summary.append(fieldLabel('出勤',attendance),fieldLabel('登记记录（选填）',note))
  const preview=el('div',null,'meta-sum')
  items.hidden=!!t.totalOnly
  details.append(fields,preview,el('p',t.totalOnly?'仅录总分。未录分数不计入均分。':'可只填等级或排名。分数留空不计入均分，填齐小题后自动合计。','mini'),items)
  const controls=t.parts.map((f,k)=>{
   const row=el('div',null,'score-row'),d=el('details'),grid=el('div',null,'items')
   const max=number(f.n*f.pts),sub=optional(f.name+' 小计',old.sections?.[k],max)
   const points=Array.from({length:f.n},(_,i)=>{
    const a=optional(f.name+' 第 '+(i+1)+' 题',old.points?.[k]?.[i],f.pts)
    grid.append(fieldLabel((i+1)+' / '+number(f.pts),a));return a
   })
   d.append(el('summary',f.name+' / '+max+' 分'),grid)
   row.append(d,sub);items.append(row)
   return {sub,points}
  })
  layout.replaceChildren(summary,details)
  const val=a=>a.value===''?null:Number(a.value)
  function read(){
   const absent=attendance.value==='absent',baseRow={absent,note:note.value.trim()}
   if(absent)return baseRow
   return {...baseRow,level:level.value,classRank:val(cr),gradeRank:val(gr),total:val(total),
    sections:controls.map(({sub})=>val(sub)),points:controls.map(({points})=>points.map(val))}
  }
  function update(changed){
   details.hidden=attendance.value==='absent'
   details.querySelectorAll('input,select').forEach(a=>a.disabled=details.hidden)
   const r=read(),result=normalize(r)
   if(changed){
    const blank=!r.absent&&!r.note&&!r.level&&!r.classRank&&!r.gradeRank&&r.total==null&&r.sections.every(x=>x==null)&&r.points.flat().every(x=>x==null)
    if(blank&&!getRow(exam,s))draft.delete(s.uid)
    else draft.set(s.uid,r)
    which.disabled=adjust||draft.size>0
   }
   status.textContent=draft.size?'已编辑 '+draft.size+' 人，保存后生效。可切换学生继续录入。':'可切换学生连续录入，最后统一保存。'
   if(!result)return
   controls.forEach(({sub},k)=>sub.placeholder=number(sumComplete(r.points[k])))
   total.placeholder=number(sumComplete(result.sections))
   preview.textContent='总分 '+number(result.total)+' / '+number(maxOf(t.parts))+'　'+(rankText(r)||'')
  }
  layout.oninput=layout.onchange=()=>update(true)
  layout.oninvalid=null
  layout.querySelectorAll('input').forEach(a=>a.oninvalid=()=>{const d=a.closest('details');if(d)d.open=true})
  update(false)
 }
 person.onchange=()=>{
  if(![...layout.querySelectorAll('input')].every(n=>n.reportValidity())){person.value=String(who);return}
  who=Number(person.value);show()
 }
 let batch=false,pending=false,edited=false
 const toggle=action('全班登记表',()=>{
  if(pending||![...layout.querySelectorAll('input')].every(n=>n.reportValidity()))return
  batch=!batch;renderMode()
 },'main')
 header.before(toggle)
 function renderMode(){
  person.parentElement.hidden=batch
  toggle.textContent=batch?'切换单人登记':'全班登记表'
  if(!batch)return show()
  layout.oninput=layout.onchange=null
  const t=current(),parts=t.totalOnly?[]:t.parts
  const cols=['总分',...parts.map(f=>f.name),'等级','班排','年排']
  const limit=[maxOf(t.parts),...parts.map(f=>f.n*f.pts),0,9999999,9999999]
  const box=el('div',null,'cg-box'),area=el('textarea'),report=el('div'),wrap=el('div',null,'cg-wrap'),table=el('table')
  area.placeholder='每人一行，例如 张三 85 分，班排 3，等级 A。也可粘贴首列为姓名的带表头表格。'
  area.rows=3;area.maxLength=30000;area.setAttribute('aria-label','粘贴成绩')
  let patches=new Map(),prior=null,filtered=false
  const row=s=>draft.get(s.uid)||getRow(exam,s)||{}
  const values=r=>[r.total,...parts.map((_,j)=>r.sections?.[j]),r.absent?'缺考':r.level,r.classRank,r.gradeRank].map(v=>String(v??''))
  const record=(s,v)=>{
   const r=row(s),num=x=>x===''?null:Number(x)
   if(v.at(-3)==='缺考')return {absent:true,note:r.note||''}
   return {absent:false,note:r.note||'',level:v.at(-3),gradeRank:num(v.at(-1)),classRank:num(v.at(-2)),total:num(v[0]),sections:t.parts.map((_,i)=>t.totalOnly?null:num(v[i+1])),points:r.points||t.parts.map(f=>Array(f.n).fill(null))}
  }
  function set(s,v){
   const r=record(s,v)
   if(!v.some(Boolean)&&!getRow(exam,s)&&!r.note&&!r.points.flat().some(x=>x!=null))draft.delete(s.uid)
   else draft.set(s.uid,r)
  }
  const apply=action('确认填入',()=>{
   prior=new Map(draft)
   for(const [s,v] of patches)set(s,v)
   patches.clear();area.value='';report.textContent='已填入，请核对后保存。';drawRows()
  },'main')
  const undo=action('撤销填入',()=>{draft.clear();prior.forEach((v,k)=>draft.set(k,v));prior=null;area.value='';parse()})
  const filter=action('只看未录',()=>{filtered=!filtered;filter.textContent=filtered?'显示全班':'只看未录';drawRows()})
  box.append(el('strong','粘贴成绩，自动填表'),area,report,apply,undo,filter)
  wrap.append(table);layout.replaceChildren(box,wrap)
  function sync(){
   pending=patches.size>0;which.disabled=adjust||draft.size>0||pending;toggle.disabled=pending
   apply.disabled=!pending;undo.disabled=!prior||pending
   status.textContent='已登记 '+students.filter(s=>values(row(s)).some(Boolean)||row(s).note).length+' / '+students.length+' 人　·　待确认 '+patches.size+' 人'
  }
  function drawRows(){
   table.replaceChildren()
   const head=table.insertRow()
   ;['姓名',...cols.map((c,i)=>c+(limit[i]&&limit[i]<9999999?' / '+number(limit[i]):''))].forEach(c=>head.append(el('th',c)))
   students.forEach(s=>{
    const orig=values(row(s)),v=patches.get(s)||orig.slice()
    if(filtered&&orig.some(Boolean)&&!patches.has(s))return
    const tr=table.insertRow();tr.insertCell().textContent=s.name
    v.forEach((x,j)=>{
     const a=limit[j]?optional(s.name+' '+cols[j],x,number(limit[j]),limit[j]===9999999?1:0,limit[j]===9999999?1:.01):el('select')
     if(!limit[j]){for(const text of ['','缺考',...levels])a.add(new Option(text||'—',text));a.value=x;a.setAttribute('aria-label',s.name+' 等级')}
     if(x!==orig[j])a.className='cg-new'
     a.disabled=patches.size>0||v.at(-3)==='缺考'&&!!limit[j]
     a.oninput=()=>{prior=null;v[j]=a.value
      if(!limit[j]&&a.value==='缺考'){v.fill('');v[j]='缺考'}
      set(s,v);sync();if(!limit[j])drawRows()
     }
     a.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();tr.nextElementSibling?.cells[j+1].firstChild.focus()}}
     tr.insertCell().append(a)
    })
   });sync()
  }
  function parse(){
   patches.clear()
   const errors=[],seen=new Set(),alias=new Map([['英语','总分'],['英语总分','总分'],['班级排名','班排'],['年级排名','年排'],['完形','完形填空'],['完型','完形填空'],['作文','书面表达'],['语法','语法填空']])
   cols.forEach(k=>alias.set(k.replace(/\s/g,''),k))
   const lines=area.value.normalize('NFKC').split(/[\n;。]/).filter(l=>l.trim())
   const keys=lines[0]?.trim().startsWith('姓名')?lines.shift().replace(/阅读\s+([ABC])/g,'阅读$1').trim().split(/[\s,]+/).slice(1):null
   for(const line of lines){
    const raw=line.trimStart(),match=students.filter(s=>raw.startsWith(s.name))
    if(match.length!==1){errors.push(raw.slice(0,12)+' 姓名需核对');continue}
    const s=match[0],v=values(row(s)),fields=new Set()
    if(seen.has(s)){patches.delete(s);errors.push(s.name+' 重复');continue}
    seen.add(s)
    let src=raw.slice(s.name.length)
    try{
     if(keys){
      const cells=src.startsWith('\t')?src.slice(1).split('\t'):src.trim().replace(/^,/,'').split(/,|\s+/)
      if(cells.length!==keys.length)throw 0
      src=cells.map((x,i)=>x.trim()?keys[i]+x:'').join(',')
     }
     src=src.replace(/\s/g,'').replace(/^[,:]+/,'')
     while(src){
      let label=[...alias.keys()].sort((a,b)=>b.length-a.length).find(k=>src.startsWith(k))
      const k=label?alias.get(label):/^(缺考|[ABC])/.test(src)?'等级':fields.size?'':'总分',i=cols.indexOf(k)
      src=src.slice(label?.length||0).replace(/^:/,'')
      const x=src.match(i===cols.length-3?/^(缺考|[ABC]\+?)/:/^\d+(?:\.\d{1,2})?/)?.[0]
      if(i<0||!x||fields.has(i)||v[i]&&v[i]!==x||limit[i]&&+x>limit[i]||i>=cols.length-2&&(!Number.isInteger(+x)||+x<1))throw 0
      fields.add(i);v[i]=x;src=src.slice(x.length).replace(/^[分名]?[、,]*/,'')
     }
     if(!fields.size||v.at(-3)==='缺考'&&v.filter(Boolean).length>1)throw 0
     patches.set(s,v)
    }catch{errors.push(s.name+' 分值、题型或原成绩需核对')}
   }
   report.textContent=errors.join('　')||(patches.size?'绿色为待填内容，修改原文可重新识别。':'')
   drawRows()
  }
  area.oninput=parse;drawRows()
 }
 which.onchange=renderMode
 show()
 finish('保存成绩',async()=>{
  if(pending)return '请先确认填入或清空粘贴内容'
  const rows=Object.fromEntries(draft)
  if(!draft.size&&exam&&getRow(exam,students[who]))rows[students[who].uid]=getRow(exam,students[who])
  if(!title.value.trim())return '请填写考试名称'
  if(!Object.keys(rows).length)return '请先登记成绩、等级、排名、缺考或记录。'
  for(const [key,row] of Object.entries(rows)){
   if(row.absent)continue
   const name=students.find(s=>s.uid===key).name
   let low=0,high=0
   for(const [k,f] of current().parts.entries()){
    const min=calc(row.points[k].map(x=>x??0)),max=calc(row.points[k].map(x=>x??f.pts))
    const sub=row.sections[k]
    if(sub!=null&&(sub<min-1e-6||sub>max+1e-6))return name+' · '+f.name+' 小计与小题不符'
    low+=sub??min;high+=sub??max
   }
   if(row.total!=null&&(row.total<low-1e-6||row.total>high+1e-6))return name+' · 总分与题型得分不符'
   if(!row.note&&!row.level&&!row.classRank&&!row.gradeRank&&row.total==null&&row.sections.every(x=>x==null)&&row.points.flat().every(x=>x==null))return students.find(s=>s.uid===key).name+' 尚未登记任何信息'
  }
  const body={date:date.value,title:title.value.trim(),template:current(),rows,id:exam?.id,rev:exam?.rev}
  const result=await rpc('exam',body)
  const entry=prepare({...body,...result,rows:{...exam?.rows,...rows}})
  if(exam)book[selected]=entry
  else book.push(entry)
  book.sort((a,b)=>a.date.localeCompare(b.date));selected=book.indexOf(entry)
  if(individual){id=who;unlocked=false;expanded=false}
  rate=false;mode=0;closeEditor();$('#se-tip').textContent='已保存 '+Object.keys(rows).length+' 人的登记记录'
 })
}
classes.forEach(n=>cls.add(new Option(n,n)))
cls.onchange=async()=>{
 const previous=cohort;cohort=cls.value;unlocked=false;privacy()
 root.inert=true;$('#se-tip').textContent='正在读取…'
 try{await loadClass()}catch(e){cohort=cls.value=previous;$('#se-tip').textContent=e.message}finally{root.inert=false}
}
$('#se-back').onclick=onBack
$('#se-choose').onchange=e=>{selected=Number(e.target.value);chart()}
student.onchange=()=>switchTo(true,Number(student.value))
all('#se-scope button').forEach((b,i)=>b.onclick=()=>switchTo(!!i,id))
all('#se-kind button').forEach((b,i)=>b.onclick=()=>{mode=i;chart()})
unit.onchange=()=>changePart(Number(unit.value),mode)
question.onchange=()=>{q=Number(question.value);chart()}
$('#se-rate').onclick=()=>{rate=!rate;chart()}
$('#se-hide').onclick=()=>{unlocked=!unlocked;privacy()}
$('#se-more').onclick=()=>{expanded=!expanded;history()}
all('[data-edit]').forEach(b=>b.onclick=()=>edit(b.dataset.edit))
$('#se-tpl').onclick=template
$('#se-adjust').onclick=()=>enter(true)
$('#se-input').onclick=()=>enter(false)
await Promise.all([styled,loadClass(uid)])
root.hidden=false
const observer=new ResizeObserver(()=>{if(!host.isConnected)observer.disconnect();else draw()})
observer.observe(graph);draw()
}
