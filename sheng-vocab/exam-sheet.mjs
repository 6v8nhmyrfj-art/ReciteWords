import {backendConfig} from './backend-config.mjs?v=media-volume-1213';
import {metadata} from './teacher-library.mjs?v=exam95a';
import {extract,records} from './exam-file.mjs';
import {analyze,parseExam,grade} from './exam-engine.mjs';
import {wordSheet} from './screening-word.mjs?v=exam95a';

const pct=(a,n)=>(Math.floor(a*1000/n)/10)+'%';
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const wait=()=>new Promise(r=>setTimeout(r,0));
const eligible=w=>w.pos&&w.example&&w.zh!=='待核对'&&w.example.toLowerCase().includes(w.en.toLowerCase());
const catalog=async api=>(await api('/rest/v1/rpc/rw_library_catalog','POST',{})).map(b=>({...b,...metadata(b)}));
export async function updateBooks(api,r,report){
 if(api.readOnly||!grade(r.grade))throw Error('请检查教师权限和年级');
 api.invalidate?.();
 const books=await catalog(api);
 let n=0;
 for(const type of ['完形','阅读']){
  const candidates=r.words.filter(w=>w.types.includes(type)&&eligible(w));
  if(!candidates.length)continue;
  const title='G'+('七八九'.indexOf(r.grade[0])+7)+r.phase+type+'95%真题补充包';
  report('核对 '+title);
  const existing=books.filter(b=>b.title===title&&b.grade===r.grade&&b.purpose===type);
  if(existing.length>1)throw Error('有同名词库，请先核对');
  const old=existing.length?await api.loadBook('library',existing[0]):null;
  const words=old?.words||[],seen=new Set(words.map(x=>x.en.trim().toLowerCase()));
  const fresh=candidates.filter(x=>!seen.has(x.en.trim().toLowerCase())).map(({en,pos,zh,example,translation,phonetic})=>({en,pos,zh,example,translation,phonetic}));
  if(!fresh.length)continue;
  report('正在保存 '+title+' · '+fresh.length+' 词');
  if(old){
   if(!old.updated_at)throw Error('词库版本不明，请刷新');
   const result=await api('/rest/v1/rw_libraries?select=id&id=eq.'+encodeURIComponent(old.id)+'&updated_at=eq.'+encodeURIComponent(old.updated_at),'PATCH',{words:[...words,...fresh]});
   if(!result?.length)throw Error('词库刚刚有变化，请重新分析')
  }else await api('/rest/v1/rw_libraries','POST',{title,category:'reading',book:[r.grade,type,'真题补充'].join('｜'),words:fresh});
  n+=fresh.length
 }
 return n
}
export function examSheet({api,accountId,preferredGrade,refresh,history=false}){
 if(!document.querySelector('#exam-style')){
  const link=node('link');link.id='exam-style';link.rel='stylesheet';link.href='./exam-sheet.css';document.head.append(link)
 }
 const owner=JSON.stringify([backendConfig.environment,accountId]),teacher=!!refresh&&!api.readOnly;
 const d=node('dialog',null,'ex95'),head=node('div',null,'ex95-head'),view=node('section'),status=node('small');
 function btn(label,fn,cls){
  const b=node('button',label,cls);b.type='button';b.onclick=async()=>{
   status.textContent='';
   try{await fn()}catch(e){if(d.open){status.textContent=e.message||'处理失败，请重试';view.append(status);status.scrollIntoView({block:'nearest'})}}
  };return b
 }
 head.append(node('b','真题生词单'),btn('关闭',()=>d.close()));
 d.append(head,view);document.body.append(d);d.setAttribute('aria-label','真题生词单');d.showModal();d.onclose=()=>d.remove();
 function show(...els){view.replaceChildren(...els);d.scrollTop=0}
 function home(){
  const box=node('article'),file=node('input');file.type='file';file.accept='.pdf,.docx';file.hidden=true;
  file.onchange=()=>{if(file.files[0])run(file.files[0])};
  box.append(node('strong','从文章到 95% 生词单'),node('small','自动识别完形与阅读，按正文和选项分别计算。'),file,btn('＋ 上传 PDF / Word',()=>file.click(),'main95'),node('small','仅在本机处理文字版文件，最大 64 MB。'));
  show(box,btn('我的生词单 · 本机记录',list))
 }
 async function list(){
  show(btn('＋ 新建生词单',home));
  const anchor=view.firstChild;
  try{
   const rows=await records(owner);
   if(!anchor.isConnected)return;
   if(!rows.length)view.append(node('small','暂无本机记录'));
   for(const r of rows.reverse()){
    const card=node('article');
    card.append(node('b',r.name),node('small',new Date(r.time).toLocaleString()+' · '+r.words.length+' 词 · '+pct(r.end,r.total)),btn('查看并下载',()=>result(r,true)),btn('删除本机记录',async()=>{if(confirm('删除这份本机生词单？')){await records(owner,'delete',r);list()}}));
    view.append(card)
   }
  }catch{view.append(node('small','浏览器未允许本机存储'))}
 }
 async function run(file){
  const progress=node('progress'),label=node('b','正在识别文件…'),desc=node('small'),pause=btn('暂停',()=>{paused=!paused;pause.textContent=paused?'继续':'暂停'});
  let paused=false;
  progress.max=100;progress.value=1;
  show(node('b',file.name),label,progress,desc,pause);
  async function step(n,title,extra=''){
   do{await (paused?new Promise(r=>setTimeout(r,150)):wait());if(!d.open)throw Error('已关闭')}while(paused);
   progress.value=n;label.textContent=title;desc.textContent=extra
  }
  try{
   const {text,info}=await extract(file,(i,n,u)=>step(3+37*i/n,'正在读取 · '+(i+1)+' / '+n+' '+u));
   await step(41,'正在识别题型',info);
   const parsed=parseExam(text,file.name);
   parsed.grade||=grade(preferredGrade);
   if(!parsed.grade){
    const select=node('select');
    for(const g of ['七年级','八年级','九年级'])select.add(new Option(g,g));
    show(node('b','文章没有标明年级，请选择对照词库'),select);
    await new Promise(ok=>view.append(btn('继续分析',ok)));
    parsed.grade=select.value;show(label,progress,desc,pause)
   }
   const all=await catalog(api),books=all.filter(b=>['完形','阅读'].includes(b.purpose)&&[parsed.grade,'通用类'].includes(b.grade));
   if(!books.some(b=>b.grade===parsed.grade))throw Error('没有找到对应年级词库');
   const loaded=[];
   for(let i=0;i<books.length;i+=4){
    await step(45+40*i/books.length,'比对 '+parsed.grade+' 词库 · '+i+' / '+books.length,info+' · '+parsed.parts.length+' 篇');
    loaded.push(...await Promise.all(books.slice(i,i+4).map(b=>api.loadBook('library',b))))
   }
   await step(86,'按词频补足至 95%');
   let r=analyze(parsed,loaded);
   const fallback=all.filter(b=>!books.includes(b)&&['完形','阅读','写作'].includes(b.purpose));
   for(let i=0;i<fallback.length&&r.words.some(w=>w.zh==='待核对');i+=4){
    await step(87+8*i/fallback.length,'正在补充词义与音标',r.words.filter(w=>w.zh==='待核对').length+' 个词待查');
    const matches=await Promise.allSettled(fallback.slice(i,i+4).map(b=>api.loadBook('library',b)));
    for(const m of matches)if(m.status==='fulfilled')loaded.push({...m.value,lookupOnly:true});
    if(i+4>=fallback.length||i%12===8)r=analyze(parsed,loaded)
   }
   Object.assign(r,{time:Date.now(),info:info+' · '+Math.ceil(file.size/1024)+' KB · '+parsed.parts.length+' 篇',name:file.name});
   await step(97,'准备下载 · 补充 '+r.words.filter(w=>w.added).length+' 词',pct(r.hits,r.total)+' → '+pct(r.end,r.total));
   let saved=false;
   try{if(accountId&&!api.readOnly){await records(owner,'add',r);saved=true}}catch{}
   if(d.open)result(r,saved)
  }catch(e){if(d.open)show(node('b','暂时无法生成'),node('small',e.message),btn('重新上传',home),btn('重试',()=>run(file)))}
 }
 function result(r,saved){
  const extra=r.words.filter(w=>w.added),unknown=r.words.filter(w=>w.zh==='待核对').length;
  const ratio=pct(r.hits,r.total)+' → '+pct(r.end,r.total);
  const types=[...new Set(r.details.map(x=>x.title.split(' · ')[1]))].join(' / ');
  const title=r.grade+r.phase+' · '+types+' 95% 生词单';
  const card=node('article'),detail=node('details'),preview=node('details');
  const download=btn('↓  下载生词单 · Word',async()=>{
   let logo;try{const img=await fetch('./assets/brand/apple-touch-icon.png');if(img.ok)logo=new Uint8Array(await img.arrayBuffer())}catch{}
   const doc=wordSheet(r.grade,'真题',r.words,logo,null,false,{heading:title,caption:'词频覆盖 '+ratio+'    /    共 '+r.words.length+' 词    /    ★ 补充 '+extra.length+' 词'});
   const a=node('a');a.href=URL.createObjectURL(doc);a.download=r.name.replace(/\.[^.]+$/,'').replace(/[\\/:*?"<>|]/g,'_')+'-95%生词单.docx';view.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
  },'main95');
  card.append(node('b',title),node('strong','词频覆盖 '+ratio),node('span',(extra.length?'已补充 '+extra.length+' 词':'原文已达标')+' · 共 '+r.words.length+' 词'),download,node('small',saved?'已保存至本机 · 每列 25 词，每页 50 词':'未保存到本机，请直接下载'));
  if(unknown)card.append(node('small',unknown+' 词暂无释义，已列为待核对。覆盖率按列入清单的词次计算。'));
  detail.append(node('summary','查看分析 · '+r.total+' 词次'),node('div',r.name+' · '+r.info));
  for(const x of r.details)detail.append(node('div',x.title+'　'+pct(x.before,x.n)+' → '+pct(x.after,x.n)+'　+'+x.extra));
  preview.append(node('summary','预览生词单'));
  preview.ontoggle=()=>{if(preview.open&&preview.children.length===1)for(const w of r.words)preview.append(node('div',w.number+'　'+(w.added?'★ ':'')+w.en+'　'+w.pos+' '+w.zh))};
  show(card,detail,preview);
  if(teacher){
   const box=node('article'),msg=node('small'),valid=extra.filter(w=>eligible(w)&&w.types.some(x=>['完形','阅读'].includes(x)));
   box.append(node('b','是否更新词库？'),node('small','仅确认是真题后更新 '+r.grade+r.phase+' 对应补充包。可导入 '+valid.length+' 词，跳过资料不全或题型不明的词。'));
   const yes=btn('是，确认真题并更新',async()=>{
    yes.disabled=no.disabled=true;d.oncancel=e=>e.preventDefault();head.lastChild.disabled=true;
    try{
     const n=await updateBooks(api,r,s=>msg.textContent=s);
     msg.textContent='已保存 '+n+' 条新词';yes.remove();no.remove();await refresh()
    }finally{yes.disabled=no.disabled=false;head.lastChild.disabled=false;d.oncancel=null}
   }),no=btn('否，不更新',()=>box.remove());
   if(valid.length)box.append(yes);
   box.append(no,msg);view.append(box)
  }
  view.append(btn('继续上传',home),btn('本机记录',list))
 }
 history?list():home()
}
