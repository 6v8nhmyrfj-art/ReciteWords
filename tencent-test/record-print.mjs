// Only the teacher dashboard supplies names. Never persist roster data.
const layouts=[
 {title:'课堂教学情况记录表',headers:['学生姓名','出勤','语音打卡','进门小测得分','基础训练得分','综合训练得分','备注','积分得分'],scores:[3,4,5],widths:[11,7,8,12.5,15,15,21.5,10]},
 {title:'晚辅情况记录表',headers:['学生姓名','出勤','晚练情况','单词过关','备注','积分得分'],scores:[3],widths:[11,8,36,15,19,11]}
];
const compare=new Intl.Collator('zh-CN',{numeric:true}).compare;
const order=['七年级青云班','七年级强化班','八年级青云班','八年级强化班','九年级强化班','1对1班级'];
function roster(members){
 const groups=new Map(),seen=new Set();
 for(const m of members){
  const c=m.cohort?.trim();
  if(!c||['MySelf','待分班','停课学生','历史学生','历史学生档案'].includes(c)||m.is_test||!m.user_id||seen.has(m.user_id))continue;
  if(!groups.has(c))groups.set(c,[]);
  groups.get(c).push(m.display_name?.trim()||'未命名');
  seen.add(m.user_id);
 }
 for(const names of groups.values())names.sort(compare);
 const rank=c=>order.includes(c)?order.indexOf(c):order.length;
 return new Map([...groups].sort(([a],[b])=>rank(a)-rank(b)||compare(a,b)));
}

function sheet(group,names,layout,top,right){
 const paper=document.createElement('div');
 paper.className='sf-paper';
 paper.style.setProperty('--y',top/210*100+'%');
 paper.style.setProperty('--w',(285-right)/297*100+'%');
 paper.style.setProperty('--h',(198-top)/210*100+'%');
 paper.style.setProperty('--ratio',(285-right)+'/'+(198-top));
 const table=document.createElement('table'),cols=document.createElement('colgroup');
 for(const width of layout.widths){
  const col=document.createElement('col');col.style.width=width+'%';cols.append(col);
 }
 table.append(cols);
 const head=table.createTHead(),title=document.createElement('th');
 title.className='sf-ttl';title.colSpan=layout.headers.length;
 title.innerHTML='<span class="sf-date"><b></b>月 <b></b>日</span>';
 title.append(group+'　'+layout.title);
 head.insertRow().append(title);
 const header=head.insertRow();
 layout.headers.forEach((text,i)=>{
  const th=document.createElement('th');th.scope='col';th.textContent=text;
  if(text==='语音打卡')th.innerHTML='语音<br>打卡';
  if(layout.scores.includes(i)){
   const line=document.createElement('span');line.className='sf-score';th.append(line);
  }
  header.append(th);
 });
 const body=table.createTBody(),rows=Math.min(14,Math.max(12,names.length+1));
 for(let i=0;i<rows;i++){
  const row=body.insertRow();row.style.height=82/rows+'%';
  layout.headers.forEach((_,j)=>{row.insertCell().textContent=j?'':names[i]||''});
 }
 paper.append(table);
 return paper;
}

let styles;
function loadStyles(){
 if(!styles)styles=new Promise((resolve,reject)=>{
  const link=document.createElement('link');link.rel='stylesheet';
  link.href='./record-print.css?v=register-1220';
  link.onload=resolve;
  link.onerror=()=>{link.remove();styles=null;reject(Error('打印样式加载失败，请重新打开记录表'))};
  document.head.append(link);
 });
 return styles;
}

export async function recordPrint(api,signal){
 if(document.querySelector('dialog.rw-sf'))return;
 const [data]=await Promise.all([api('/rest/v1/rpc/rw_dashboard','POST',{}),loadStyles()]);
 if(signal?.aborted||document.querySelector('dialog.rw-sf'))return;
 const groups=roster(data.members);
 if(!groups.size)throw Error('暂无可打印的在课班级');
 const dialog=document.createElement('dialog'),output=document.createElement('div');
 dialog.className='rw-sf';dialog.setAttribute('aria-label','记录表打印');
 output.className='rw-sf sf-output';output.setAttribute('aria-hidden','true');
 // Scope page size to this dialog, so word-book and vocabulary printing stay unchanged.
 const pageSize=document.createElement('style');pageSize.textContent='@page{size:A4 landscape;margin:0}';
 dialog.innerHTML=`<div class="sf-header"><h2>记录表打印</h2><button type="button">关闭</button></div>
<div class="sf-wrap" id="sf-panel">
<div class="sf-line">
<div class="sf-choice" role="group" aria-label="记录表类型"><button aria-pressed="true">课堂记录</button><button aria-pressed="false">晚辅记录</button></div>
<label class="sf-pick"><select aria-label="选择在课班级"></select></label>
<button class="sf-main"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM16 11.5h2"/></svg><span>打印</span></button>
</div>
<div class="sf-stage">
<div class="sf-meta"><span aria-live="polite"></span><button>放大表格</button></div>
<div class="sf-stack"></div>
</div>
<div class="sf-foot"><span class="sf-stamp"></span><button aria-expanded="false">调整留白</button></div>
<div class="sf-edit" hidden>
<label>顶部装订<output></output><input type="range" min="15" max="35" step="1" value="22"></label>
<label>右侧随记<output></output><input type="range" min="30" max="65" step="1" value="48"></label>
</div>
</div>`;
 const get=sel=>dialog.querySelector(sel),pick=get('select'),bar=get('.sf-edit');
 const choices=[...dialog.querySelectorAll('.sf-choice button')],sliders=[...bar.querySelectorAll('input')];
 for(const [group,names] of groups)pick.add(new Option(group+' · '+names.length+'人',group));
 let type=0;
 function render(){
  const group=pick.value,names=groups.get(group),[top,right]=sliders.map(el=>el.valueAsNumber);
  choices.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===type)));
  sliders.forEach(input=>input.previousElementSibling.value=input.value+' mm');
  get('.sf-stamp').textContent='顶部留白 '+top+' mm　右侧留白 '+right+' mm';
  const pages=[];
  for(let i=0;i<names.length;i+=14)pages.push(sheet(group,names.slice(i,i+14),layouts[type],top,right));
  get('.sf-meta span').textContent='A4 横向　共 '+pages.length+' 页';
  get('.sf-stack').replaceChildren(...pages);
  output.replaceChildren(...pages.map(p=>p.cloneNode(true)));
 }
 choices.forEach((b,i)=>b.onclick=()=>{type=i;render()});
 pick.onchange=render;
 for(const slider of sliders)slider.oninput=render;
 get('.sf-foot button').onclick=e=>{
  bar.hidden=!bar.hidden;
  e.currentTarget.setAttribute('aria-expanded',String(!bar.hidden));
  e.currentTarget.textContent=bar.hidden?'调整留白':'收起设置';
  if(!bar.hidden)bar.scrollIntoView({block:'nearest'});
 };
 get('.sf-meta button').onclick=e=>{
  const zoom=get('.sf-stage').classList.toggle('sf-lens');
  e.currentTarget.textContent=zoom?'查看整页':'放大表格';
 };
 get('.sf-main').onclick=()=>window.print();
 const close=()=>dialog.close();
 get('.sf-header button').onclick=close;
 dialog.onclose=()=>{
  signal?.removeEventListener('abort',close);
  document.body.classList.remove('sf-active');
  output.remove();pageSize.remove();dialog.remove();
 };
 render();
 document.head.append(pageSize);document.body.append(dialog,output);
 document.body.classList.add('sf-active');
 signal?.addEventListener('abort',close,{once:true});
 dialog.showModal();
}
