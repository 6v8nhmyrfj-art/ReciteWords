import {screeningStats} from './screening-stats.mjs';
import {shortBookTitle,bookDescription,shortInstructions} from './book-label.mjs?v=exam-pack-1213';
const E=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
const kinds={screening:'筛选陌生单词',library:'词书学习',weekly:'已布置的周任务',classroom:'课堂过关',note:'自定义文字任务'};
const rpc=(api,action,p={})=>api('/rest/v1/rpc/rw_pinned','POST',{p_action:action,p_payload:p});
function css(){if(document.getElementById('pinned-css'))return;const l=E('link');l.id='pinned-css';l.rel='stylesheet';l.href='./pinned-tasks.css?v=sunday-1220';document.head.append(l)}
function button(text,fn,status){const b=E('button',text);b.type='button';b.onclick=async()=>{b.disabled=true;status.textContent='';try{await fn()}catch(e){status.textContent=e.message||'操作失败，请重试'}finally{b.disabled=false}};return b}
export async function pinnedStudent({api,host,active,start,drawTask,data:provided,onRefresh}){
 css();const status=E('p',null,'pin-status');status.setAttribute('role','status');
 async function openScreen(pin,book){
  const {bookScreening}=await import('./book-screening.mjs?v=screen50-1222b');
  if(!active())return;
  const refresh=()=>{if(active())return onRefresh?.()};
  return bookScreening({api,book,finishLabel:pin.recipient?'返回班级任务':undefined,
   onLearn:()=>pin.recipient?refresh():start(book,'self'),onClose:refresh,
   nextScreen:pin.recipient?async()=>{
    const data=await rpc(api,'list');
    const next=data.tasks.filter(x=>x.kind==='screening'&&x.library!==pin.library&&!x.complete&&x.done<x.total)
     .sort((a,b)=>Number(b.instructions?.startsWith('接续筛词')||false)-Number(a.instructions?.startsWith('接续筛词')||false))[0];
    if(!next)return null;
    return {title:next.title.split(' · ')[0],open:async()=>{
     const nextBook=await api.loadBook('library',{id:next.library});
     if(active())return openScreen(next,nextBook);
    }};
   }:undefined});
 }
 async function load(){host.replaceChildren(status);try{const data=provided||await rpc(api,'list');if(!active())return;if(!data.tasks.length){host.replaceChildren();return}
 for(const t of data.tasks){const card=E('details',null,'pin-compact'),summary=E('summary'),state=t.complete?'✓ 已完成':t.total>0?Math.floor((t.done||0)*100/t.total)+'%':t.kind==='note'?'仅提醒':'待核验';card.dataset.pinId=t.id;summary.append(E('b','重要','pin-red'),E('span',shortInstructions(t.title,24),'pin-title'),E('small',state+' ›'));card.append(summary);
 if(t.kind==='note'&&t.instructions)card.append(E('p',t.instructions));if(t.total>0)card.append(E('small',t.kind==='screening'?screeningStats(t.done,t.total,t.familiar):`${t.done||0}/${t.total} 项已完成`));
 const local=E('p',null,'pin-status');local.setAttribute('role','status');const body=E('div');
 if(t.kind==='note')card.append(E('small','按老师要求完成 · 持续显示至老师取消或到期'));
 else card.append(button(t.kind==='weekly'?'查看任务与进度':'去完成',async()=>{
 if(t.kind==='weekly'){const d=await rpc(api,'items',{id:t.id});if(!active())return;body.replaceChildren(...d.items.map(i=>drawTask(i,d.today)));if(!d.items.length)body.append(E('p','暂无每日任务'));return}
 if(t.kind==='classroom'){const {classroom}=await import('./classroom.mjs?v=exam-pack-1213');return classroom(api)}
 const book=await api.loadBook('library',{id:t.library});if(!active())return;
 if(t.kind==='library')return start(book,'self');
 return openScreen(t,book);
 },local));if(t.kind==='screening')card.append(button('查看筛词与下载生词单',async()=>{const {screeningList}=await import('./screening-list.mjs?v=duplex-1218');await screeningList(api,t)},local));card.append(local,body);host.append(card)}
 }catch(e){if(!active())return;status.textContent='置顶任务加载失败：'+e.message;host.append(button('重试置顶任务',load,status))}}
 await load();
}
export async function pinnedTeacher(api){
 css();const dialog=E('dialog',null,'pin-editor'),status=E('p',null,'pin-status');status.setAttribute('role','status');const head=E('div',null,'pin-head');head.append(E('h2','管理置顶任务'),button('关闭',()=>dialog.close(),status));dialog.append(head,E('p','每天显示在学生「班级任务」最上方，直到取消或到期。重复打开保留原进度，不重复计入过关。'),status);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove());dialog.showModal();const area=E('div');dialog.append(area);
 let catalog;
 async function home(){const [data,cat]=await Promise.all([rpc(api,'list'),rpc(api,'catalog')]);if(!dialog.isConnected)return;catalog=cat;area.replaceChildren(button('＋ 新增置顶任务',()=>edit(null,data.today),status));
 for(const t of data.tasks){const box=E('section',null,'pin-card'),state=!t.active?'已取消':t.starts_on>data.today?'可提前做':t.ends_on&&t.ends_on<data.today?'已到期':'显示中';box.append(E('h3',t.title),E('p',(t.cohort||'全部班级')+' · '+kinds[t.kind]+' · '+state),E('small',t.starts_on+' 起'+(t.ends_on?'，至 '+t.ends_on:'，长期显示')),button('编辑',()=>edit(t,data.today),status),button(t.active?'取消置顶':'重新置顶',async()=>{await rpc(api,'toggle',{id:t.id,revision:t.revision,active:!t.active});await home()},status));area.append(box)}
 if(!data.tasks.length)area.append(E('p','尚无置顶任务。'));
 }
 function edit(t,today){area.replaceChildren();status.textContent='';const form=E('form');area.append(form);const field=(text,tag='input',opts=[])=>{const label=E('label',text),input=E(tag);for(const [v,s] of opts){const o=E('option',s);o.value=v;input.append(o)}label.append(input);form.append(label);return input};
 const title=field('任务标题');title.required=true;title.maxLength=80;title.value=t?.title||'';
 const cohort=field('布置给','select',[['','全部班级'],...catalog.cohorts.map(c=>[c,c])]);cohort.value=t?.cohort||'';
 const kind=field('任务内容','select',Object.entries(kinds));kind.value=t?.kind||'screening';
 const lib=field('选择词书','select',catalog.libraries.map(b=>[b.id,shortBookTitle(b)]));lib.value=t?.library||catalog.libraries[0]?.id||'';
 const target=field('选择已布置的周任务','select');
 const note=field('任务要求（建议两句，30–40字）','textarea');note.maxLength=1000;note.value=t?.instructions||'';
 const begin=field('计划日期（发布后可提前做）');begin.type='date';begin.required=true;begin.value=t?.starts_on||today;
 const end=field('结束日期（留空则持续置顶）');end.type='date';end.value=t?.ends_on||'';
 const updateTargets=()=>{const old=target.value;target.replaceChildren();for(const x of catalog.targets.filter(x=>x.cohort===cohort.value)){const o=E('option',`${x.week} · ${shortBookTitle(x)} · ${x.kind==='vocabulary'?'学习':x.kind==='review'?'复习':'词形转换'} · ${x.start}–${x.end}`);o.value=x.id;target.append(o)}if([...target.options].some(o=>o.value===(t?.target||old)))target.value=t?.target||old};
 const update=()=>{lib.closest('label').hidden=!['screening','library'].includes(kind.value);target.closest('label').hidden=kind.value!=='weekly';if(kind.value==='weekly'&&!cohort.value)cohort.value=catalog.cohorts[0]||'';updateTargets()};kind.onchange=update;cohort.onchange=updateTargets;update();
 const save=E('button','保存置顶任务');save.type='submit';form.append(save,button('返回列表',home,status));const id=t?.id||crypto.randomUUID();
 form.onsubmit=async e=>{e.preventDefault();save.disabled=true;status.textContent='';try{if(kind.value==='weekly'&&!target.value)throw Error('请先为这个班级布置周任务，或选择其他类型');if(['library','screening'].includes(kind.value)&&!lib.value)throw Error('请先制作词书');if(end.value&&end.value<begin.value)throw Error('结束日期不能早于开始日期');await rpc(api,'save',{id,revision:t?.revision,title:title.value.trim(),cohort:cohort.value,kind:kind.value,instructions:note.value.trim(),library:['screening','library'].includes(kind.value)?lib.value:null,target:kind.value==='weekly'?target.value:null,starts_on:begin.value,ends_on:end.value||null});await home();status.textContent='已保存，学生刷新班级任务即可看到。'}catch(e){status.textContent=e.message}finally{save.disabled=false}};
 }
 try{await home()}catch(e){status.textContent=e.message;area.append(button('重新加载',home,status))}
}
