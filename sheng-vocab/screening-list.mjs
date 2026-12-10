import {screeningStats} from './screening-stats.mjs';
const node=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text??''});
const screeningData=(api,id,student)=>api('/rest/v1/rpc/rw_pinned','POST',{p_action:'items',p_payload:{view:'screening',id,student}});
export function distinctScreenings(tasks){
 const seen=new Set();
 return tasks.filter(task=>{
  if(task.kind!=='screening')return false;
  const key=task.library||task.library_title||task.id;
  if(seen.has(key))return false;
  seen.add(key);return true;
 });
}
export async function downloadCombinedScreening(api,student,tasks){
 const books=await Promise.all(distinctScreenings(tasks).map(task=>screeningData(api,task.id,student.id)));
 const seen=new Set();
 const rank=title=>/基础突破/.test(title)?1:/进阶提升/.test(title)?2:/高分冲刺/.test(title)?3:4;
 const groups=[];
 for(const book of books){
  if(!Array.isArray(book.words)||!book.title||!book.student)throw Error('筛词数据不完整，请重试');
  if(seen.has(book.title))continue;
  seen.add(book.title);
  const words=book.words.filter(w=>w.status==='不熟悉');
  if(words.length)groups.push({title:book.title.replace('词汇手册',''),words});
 }
 groups.sort((a,b)=>rank(a.title)-rank(b.title)||a.title.localeCompare(b.title,'zh-CN'));
 const total=groups.reduce((sum,g)=>sum+g.words.length,0);
 if(total){
  const {saveSheet}=await import('./screening-word.mjs?v=combined-1210');
  await saveSheet(student.name,'全部',[],groups);
 }
 return {total,books:seen.size};
}
export async function screeningList(api,task,student){
 const d=node('dialog'),title=node('h2',task.title),close=node('button','关闭'),head=node('header'),body=node('section','正在读取…');
 if(!document.querySelector('#screen-list-style')){const css=document.createElement('link');Object.assign(css,{id:'screen-list-style',rel:'stylesheet',href:'./screening-list.css'});document.head.append(css)}
 d.className='screen-list';head.append(title,close);d.append(head,body);document.body.append(d);close.onclick=()=>d.close();d.onclose=()=>d.remove();d.showModal();
 async function load(){
 try{
 const data=await screeningData(api,task.id,student);
 if(!d.open)return;
 const words=data.words||[],unknown=words.filter(w=>w.status==='不熟悉'),pending=words.filter(w=>w.status==='待筛选'),done=words.length-pending.length;
 const counts=node('p',data.student+' · '+screeningStats(done,words.length,done-unknown.length)),tabs=node('nav'),list=node('ol'),download=node('button','下载生词单（Word）'),message=node('small');
 download.disabled=!unknown.length;download.onclick=async()=>{try{const {saveSheet}=await import('./screening-word.mjs?v=combined-1210');await saveSheet(data.student,data.title,unknown)}catch(e){message.textContent='下载失败：'+e.message}};
 body.replaceChildren(counts,tabs,list,download,message);
 function select(key){
 for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.key===key));
 const rows=words.filter(w=>key==='已筛选'?w.status!=='待筛选':w.status===key);
 list.replaceChildren();
 for(const w of rows){const li=node('li'),term=node('div');term.append(node('strong',w.en),node('small',[w.phonetic,w.pos,w.zh].filter(Boolean).join('　')));li.append(node('small',w.n),term,node('span',w.status));list.append(li)}
 if(!rows.length)list.append(node('li','暂无'+key+'词条'));list.scrollTop=0;
 }
 for(const [key,n] of [['不熟悉',unknown.length],['已筛选',done],['待筛选',pending.length]]){const b=node('button',key+' '+n);b.dataset.key=key;b.onclick=()=>select(key);tabs.append(b)}
 select(unknown.length?'不熟悉':done?'已筛选':'待筛选');
 }catch(e){const retry=node('button','重试');retry.onclick=load;body.replaceChildren(node('p',e.message),retry)}
 }
 await load();
}
