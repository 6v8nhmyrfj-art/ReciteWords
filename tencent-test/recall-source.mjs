import {shortBookTitle} from './book-label.mjs?v=exam-pack-1213';
const arrow='<svg class="sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 5l7 7-7 7"/></svg>';
const bookIcon='<span class="ev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1Zm0 0v14"/></svg></span>';

export const rangeTemplate=`<div class="tabs"><button id="weekTab">本周生词</button><button id="bookTab">按词书练习</button></div>
<div id="weekly" class="sheet"><div class="titlebox"><span class="ev"><svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="5" height="16" width="18" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5 3 3 5-5"/></svg></span><div><strong>本周生词</strong><small id="dates"></small></div></div>
<div class="heroStats"><b id="amount"></b> 个生词<small id="origin"></small></div><div id="sources"></div></div>
<div class="sheet" id="book" hidden><h3>选择词书</h3><button id="pick" class="bookrow" aria-haspopup="dialog"></button>
<h3 class="mt">口答内容</h3><div class="modes"><button id="mine">只练我的生词<small>我标记为不熟悉的词</small></button><button id="all">全部词汇<small>含熟词和未筛选词</small></button></div>
<div class="row"><h3>练习范围<small>按原书序号</small></h3><button class="link" id="whole">选全书</button></div>
<div class="bounds"><label>第<input id="lo" type="number" inputmode="numeric" min="1" aria-label="起始序号">词</label><span>—</span><label>第<input id="hi" type="number" inputmode="numeric" min="1" aria-label="结束序号">词</label></div>
<div class="pills" id="quick"></div></div>
<div class="result" id="resultBox"><div role="status"><div id="numbers"></div><small id="reason"></small></div><button class="link" id="peek"></button></div>
<button id="start" disabled class="blue launch"></button><p class="dirnote">每组 10 词，最后一组按实际数量练习</p>
<div class="note">自主练习 · 不计入作业成绩</div></div>
<dialog id="picker"><div class="heading"><h3>选择词书</h3><button>关闭</button></div><input id="search" type="search" placeholder="搜索词书" aria-label="搜索词书"><div class="selectbooks" id="catalog"></div></dialog>
<dialog id="details"><div class="heading"><h3 id="detailTitle"></h3><button>关闭</button></div><small><span id="listInfo"></span></small><div class="wordlist" id="wordlist"></div></dialog>
`;
const escape=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const short=b=>shortBookTitle(b).replace('词汇手册','');
const colors=['#2879eb','#35b3b1','#9379de','#ef994d','#5489aa'];
function bookRow(b,action){
 return bookIcon+'<div><b>'+escape(short(b))+'</b><small>共 '+b.word_count+' 词 · 已筛 '+b.done+' · 生词 '+b.unknown+'</small></div><span class="swap">'+action+'</span>';
}
export function recallSource({$,api,teacher,signal,launch}){
 let byBook=false,mine=true,student,books=[],book=null,week=null,rows=[],current=[],stamp=0,retry=null;
 const sessions=new Map();
 const source=(p_mode,id)=>api('/rest/v1/rpc/rw_recall_source','POST',{p_mode,p_student:student||null,p_library:id||null});
 const valid=n=>n===stamp&&!signal.aborted;
 const key=()=>JSON.stringify([student,byBook?[book.id,book.version,mine,$('lo').valueAsNumber,$('hi').valueAsNumber]:week.week,
  current.map(w=>[w.n,w.en,w.zh])]);
 function select(id,pressed){$(id).setAttribute('aria-pressed',String(pressed))}
 function message(text,detail='',error=false){
  $('resultBox').classList.toggle('err',error);
  $('numbers').textContent=text;$('reason').textContent=detail;
  $('peek').hidden=true;$('start').disabled=true;
  $('start').textContent=teacher?'开始试练':'开始口答';
 }
 function refresh(){
  select('mine',mine);select('all',!mine);
  const l=$('lo').valueAsNumber,r=$('hi').valueAsNumber;
  let description='';
  if(byBook){
   for(const b of $('quick').children)b.setAttribute('aria-pressed',String(+b.dataset.lo===l&&+b.dataset.hi===r));
   current=[];
   if(!book||!rows.length)return;
   if(!(Number.isInteger(l)&&Number.isInteger(r)&&l>=1&&l<=r&&r<=rows.length))
    return message('请检查原书序号','请输入 1–'+rows.length+'，起始序号不能大于结束序号。',true);
   book.lo=l;book.hi=r;
   const slice=rows.slice(l-1,r),unknown=slice.filter(w=>w.familiar===false),known=slice.filter(w=>w.familiar===true).length;
   current=mine?unknown:slice;
   if(!current.length)return message('这段范围内没有已标记的生词','可更换范围，或切换到「全部词汇」。',true);
   description='范围内　生词 '+unknown.length+' · 熟词 '+known+' · 未筛选 '+(slice.length-known-unknown.length);
  }else{
   if(!week)return;
   current=week.words;
   if(!current.length)return message('本周暂无生词','可切换到「按词书练习」。');
   description='本周全部生词'+(week.extra?'（含加量 '+week.extra+' 词）':'')+' · 最后一组 '+(current.length%10||10)+' 词';
  }
  const n=current.length;
  $('resultBox').classList.remove('err');
  $('numbers').innerHTML='本次 <b>'+n+'</b> 词　共 <b>'+Math.ceil(n/10)+'</b> 组';
  $('reason').textContent=description;
  $('peek').hidden=false;$('peek').innerHTML='查看词单'+arrow;
  $('start').disabled=false;
  $('start').innerHTML=(sessions.has(key())?'继续口答':teacher?'开始试练':'开始口答')+arrow;
 }
 function range(a,b){$('lo').value=a;$('hi').value=b;refresh()}
 function showWeek(){
  $('weekly').hidden=false;
  $('dates').textContent=week.week+' 起';$('amount').textContent=week.words.length;
  const counts=new Map();
  for(const w of week.words){
   const name=w.title?w.title.replace('词汇手册',''):'本周生词';
   counts.set(name,(counts.get(name)||0)+1);
  }
  $('origin').textContent='来自 '+counts.size+' 本词书';
  const entries=[...counts];
  $('sources').innerHTML='<div class="dist">'+entries.map(([,count],i)=>'<i style="flex:'+count+';background:'+colors[i%5]+'"></i>').join('')+'</div>'+
   entries.map(([name,count],i)=>'<div class="sourceLine"><i style="background:'+colors[i%5]+'"></i><span>'+escape(name)+'</span><small>'+count+' 词</small></div>').join('');
  refresh();
 }
 function showBook(){
  $('book').hidden=false;
  $('pick').innerHTML=bookRow(book,'换书'+arrow);
  $('lo').max=$('hi').max=rows.length;
  $('quick').replaceChildren();
  for(let i=1;i<=rows.length;i+=20){
   const b=document.createElement('button'),last=Math.min(rows.length,i+19);
   b.dataset.lo=i;b.dataset.hi=last;b.textContent=i+'–'+last;b.onclick=()=>range(i,last);
   $('quick').append(b);
  }
  $('quick').scrollLeft=0;
  if(book.hi>rows.length){book.lo=1;book.hi=rows.length}
  range(book.lo||1,book.hi||rows.length);
 }
 async function load(chosen=book){
  const token=++stamp;
  retry=null;current=[];$('weekly').hidden=$('book').hidden=true;
  select('weekTab',!byBook);select('bookTab',byBook);
  if(teacher&&!student)return message('暂无可选学生');
  message(byBook?'正在读取词书…':'正在读取本周词单…');
  try{
   if(!byBook){
    const result=await source('week');
    if(!valid(token))return;
    week=result;showWeek();return;
   }
   if(!books.length){
    const catalog=await source('catalog');
    if(!valid(token))return;
    books=catalog;
   }
   chosen=chosen||books[0];
   if(!chosen)return message('暂无可练习的词书');
   const data=await source('book',chosen.id);
   if(!valid(token))return;
   if(!data.words?.length)throw Error('empty');
   book=chosen;rows=data.words;
   Object.assign(book,{title:data.title,version:data.version,word_count:rows.length,
    unknown:rows.filter(w=>w.familiar===false).length,done:rows.filter(w=>typeof w.familiar==='boolean').length});
   showBook();
  }catch{
   if(!valid(token))return;
   message('读取失败，请重试。','',true);
   retry=()=>{books=[];book=null;load()};$('start').textContent='重新读取';$('start').disabled=false;
  }
 }
 function renderBooks(){
  const query=$('search').value.trim().toLowerCase();
  const items=books.filter(b=>(b.title+' '+short(b)+' '+b.book).toLowerCase().includes(query));
  $('catalog').replaceChildren(...items.map(b=>{
   const btn=document.createElement('button');
   btn.className='bookrow'+(b===book?' chosen':'');
   btn.innerHTML=bookRow(b,b===book?'✓':arrow);
   if(books.some(other=>other.id!==b.id&&short(other)===short(b)))btn.querySelector('b').textContent=b.title;
   btn.onclick=()=>{$('picker').close();if(book!==b)load(b)};
   return btn;
  }));
  if(!items.length)$('catalog').textContent='未找到匹配的词书';
 }
 $('pick').onclick=()=>{$('search').value='';renderBooks();$('picker').showModal();$('catalog').scrollTop=0};
 $('search').oninput=renderBooks;
 for(const id of ['details','picker'])$(id).querySelector('button').onclick=()=>$(id).close();
 $('peek').onclick=()=>{
  $('detailTitle').textContent=(byBook?short(book):'本周生词')+' · '+current.length+' 词';
  $('listInfo').textContent=byBook?'保留原书序号，按顺序分组':'本周练习顺序';
  $('wordlist').innerHTML=current.map((w,i)=>'<div class="row"><small>'+String(byBook?w.n:i+1).padStart(3,'0')+'</small><b>'+escape(w.en)+
   (!byBook&&w.title?'<br><small>'+escape(w.title.replace('词汇手册',''))+'</small>':'')+'</b><span>'+escape(w.zh)+'</span></div>').join('');
  $('details').showModal();$('wordlist').scrollTop=0;
 };
 $('weekTab').onclick=()=>{if(byBook){byBook=false;load()}};
 $('bookTab').onclick=()=>{if(!byBook){byBook=true;load()}};
 $('mine').onclick=()=>{mine=true;refresh()};$('all').onclick=()=>{mine=false;refresh()};
 $('lo').oninput=$('hi').oninput=refresh;$('whole').onclick=()=>range(1,rows.length);
 $('start').onclick=()=>{
  if(retry)return retry();
  if(!current.length)return;
  const id=key();
  if(!sessions.has(id))sessions.set(id,{dir:0,groups:[0,0]});
  launch(current,sessions.get(id),byBook?short(book)+' · '+$('lo').valueAsNumber+'–'+$('hi').valueAsNumber+' · '+(mine?'我的生词':'全部词汇'):'本周生词',byBook);
 };
 return {refresh,change(id){
  student=id;books=[];week=book=null;rows=[];mine=true;load();
 }};
}
