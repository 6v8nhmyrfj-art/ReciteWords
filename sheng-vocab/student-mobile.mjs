// Static artwork from the approved mobile layout. Student text is set via DOM properties.
const icons={
 home:'M3 10.5 12 3l9 7.5V21h-6v-7H9v7H3Z',
 open:'M12 6Q6 2 2 5v15q5-3 10 0 5-3 10 0V5Q18 2 12 6v14',
 write:'M14 4H6q-2 0-2 2v12q0 2 2 2h12q2 0 2-2v-5M10 14l1-4 8-8 3 3-8 8z',
 me:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-1a8 6 0 0 1 16 0v1Z',
 book:'M5 18V5q0-2 2-2h12v18H7a2 2 0 0 1 0-4h12M9 8h6',
 errors:'M6 3h10q3 0 3 3v15H6V3zM3 7h4M3 12h4M3 17h4M11 8l5 5m0-5-5 5',
 repeat:'M4 9a8 8 0 0 1 14-3l2 3m0-5v5h-5M20 15a8 8 0 0 1-14 3l-2-3m0 5v-5h5',
 target:'M20 11a8.5 8.5 0 1 1-7-7M15.5 12a4 4 0 1 1-4-4M12 12l8-8m0-2v3h3',
 clock:'M4 9a8.5 8.5 0 1 1 .5 8M3 4v6h6M12 8v5l3 2',
 list:'M8 5H5v16h14V5h-3M9 3h6v4H9zM8.5 13l2.5 2.5 5-5',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
 shield:'M12 2 4 5v6q0 7 8 11 8-4 8-11V5l-8-3ZM9 11l2 2 4-4',
 exit:'M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5M9 12h12m-5-5 5 5-5 5',
 mic:'M9 5a3 3 0 1 1 6 0v6a3 3 0 1 1-6 0ZM5 10v1a7 7 0 0 0 14 0v-1M12 18v4M9 22h6',
 right:'M9 5l7 7-7 7',close:'M5 5l14 14M5 19 19 5',extra:'M12 4v16M4 12h16'
};
export function icon(key,n=18){return '<svg width="'+n+'" height="'+n+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true"><path d="'+icons[key]+'"/></svg>'}
const tint={blue:['#135dbf','#e9f3ff'],red:['#d04f51','#fff0f0'],gold:['#bd680e','#fff3e2'],green:['#068061','#e3f7f0'],violet:['#6d58bf','#f0edff'],slate:['#4b6a91','#eef3f9']};
export const bioMarkup='<div class="sh-bio"> <svg class="sh-face" viewBox="0 0 64 64" aria-hidden="true"> <rect width="64" height="64" fill="#adcfff"/><circle cx="50" cy="12" r="4" fill="#d9efff"/> <path d="M8 65Q9 48 28 46H36Q54 48 56 65" fill="#1b61c4"/><path d="M22 47L31 57L42 47L36 46H27" fill="white"/><path d="M27 41V49Q31 54 37 49V40" fill="#edab84"/> <path d="M15 31Q8 20 17 13Q19 9 27 10Q39 1 44 11Q54 10 50 32L43 37H21Z" fill="#192f51"/> <circle cx="16" cy="33" r="4" fill="#fac7a4"/><circle cx="48" cy="33" r="4" fill="#fac7a4"/> <path d="M16 28Q26 26 30 19Q33 23 39 23L37 19Q42 23 48 26V34Q47 47 32 48Q17 47 16 34Z" fill="#ffdab6"/> <g fill="#173051"><ellipse cx="25" cy="32" rx="1.6" ry="2.2"/><ellipse cx="39" cy="32" rx="1.6" ry="2.2"/></g> <path d="M29 39Q32 42 35 39" stroke="#b96247" stroke-width="1.6" fill="none" stroke-linecap="round"/> <path d="M19 36h4m18 0h4" stroke="#f6a78f" stroke-width="2.8" stroke-linecap="round"/> </svg> <div><h2 class="sh-name"></h2><small class="sh-class"></small></div> <button class="sh-today cursor-interaction" ><svg width="17" height="17" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="8.5" fill="#0c9c78"/><path d="m5 9 2.7 2.6L13 6" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>今日已过关 <b></b> 词</button> </div> <div class="sh-streak"><svg width="14" height="16" viewBox="0 0 16 18" aria-hidden="true"><path d="M6 0C8 5 2 5 2 11A6 6 0 0 0 15 11Q15 8 12 5Q13 9 10 9Q12 4 6 0Z" fill="#ff923e"/><path d="M8 9Q9 11 11 13Q12 16 8 17Q4 16 6 13Z" fill="#ffdf87"/></svg><span>连续学习 <b></b> 天</span><i></i><span>累计学习 <b></b> 天</span></div>';
export const brandMarkup='<svg width="27" height="22" viewBox="194 196 867 678" aria-hidden="true"><path fill="#1764C0" d="M1037 220 956 368H640C558 368 518 394 518 430C518 462 542 468 600 468H778C918 468 974 508 974 593C974 734 849 850 677 850H218L317 698H666C729 698 769 676 769 639C769 609 746 606 690 606H526C402 606 323 567 323 477C323 335 461 220 626 220Z"/></svg>盛老师英语 <svg class="sh-wing" viewBox="0 0 140 45" aria-hidden="true"><path d="M3 30C28 8 49 43 67 29S51 9 54 23S80 41 111 17" fill="none" stroke="#88b5e5" stroke-width="1.4" stroke-dasharray="3 4" stroke-linecap="round"/><path d="M102 15L136 4L125 30L118 21L112 26L112 19Z" fill="#94bff3"/><path d="M102 15L136 4L112 19Z" fill="#fff"/><path d="M112 19L136 4L117 21L112 26Z" fill="#5492e2"/><path d="M117 21L136 4L125 30Z" fill="#76adf1"/></svg>';
export function el(tag,text,cls){
 const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;
}
export function screen(app){
 const root=el('div',null,'sh-phone'),main=el('div',null,'sh-main');
 root.append(main);app.replaceChildren(root);window.scrollTo(0,0);return main
}
export function panel(title){
 const d=el('dialog',null,'sh-pop'),head=el('div',null,'sh-head'),close=el('button','关闭'),body=el('div',null,'sh-content');
 d.setAttribute('aria-label',title);close.onclick=()=>d.close();
 head.append(el('h2',title),close);d.append(head,body);document.body.append(d);
 d.onclose=()=>d.remove();d.showModal();return {d,body}
}
export function line(button,symbol,name,meta,fn,tone='blue',sub){
 const b=button('',fn,'sh-link'),g=el('span',null,'sh-glyph'),end=el('span',null,'sh-end'),label=el('span',name);
 const [fg,bg]=tint[tone];g.style.setProperty('--fg',fg);g.style.setProperty('--bg',bg);g.innerHTML=icon(symbol);
 const txt=el('small',meta);if(['red','gold','green'].includes(tone))txt.style.color=fg;
 if(sub)label.append(el('span',sub,'sh-sub'));
 end.append(txt);end.insertAdjacentHTML('beforeend',icon('right',14));b.append(g,label,end);return b
}
export function menu(...nodes){
 const section=el('div',null,'sh-paper sh-list');section.append(...nodes);return section
}
export function banner(button,title,description,action,fn){
 const bar=el('div',null,'sh-banner sh-between'),left=el('div');left.append(el('h2',title),el('p',description));
 bar.append(left,button(action,fn,'sh-primary'));return bar
}
export function pages(parent,items,render,empty='暂无记录'){
 let page=0;
 const count=Math.ceil(items.length/10),list=el('div'),controls=el('div',null,'sh-pages'),prev=el('button','上一页'),next=el('button','下一页'),label=el('span');
 controls.append(prev,label,next);
 if(count>1)parent.append(controls);
 parent.append(list);
 function draw(){
  label.textContent='第 '+(page+1)+' / '+count+' 页';prev.disabled=!page;next.disabled=page+1>=count;
  list.replaceChildren(...items.slice(page*10,page*10+10).map(render));
  if(!items.length)list.append(el('p',empty))
 }
 prev.onclick=()=>{page--;draw()};next.onclick=()=>{page++;draw()};draw()
}
export const readProfile=(api,p_view)=>api('/rest/v1/rpc/rw_learning_profile','POST',{p_view});
export async function recordsPanel(title,load){
 const {d,body}=panel(title);body.textContent='正在读取…';
 try{await load(body,d)}catch(e){if(d.open)body.replaceChildren(el('p',e.message||'记录读取失败，请重新打开。'))}
}
export async function wordList(api,view,title){
 return recordsPanel(title,async(body,d)=>{
  const words=await readProfile(api,view);if(!d.open)return;
  const {audible}=await import('./reading-audio.mjs?v=media-volume-1213');
  const hints={today:'当天学习、复习、筛词和口答等活动中的词汇去重统计。',wrong:'按历史答错次数排序，点英文可听发音。',unknown:'首次筛词标记为不熟悉的词，按词书查看。'};
  body.replaceChildren(el('p',hints[view]||'只计算筛为生词后首次过关的词。重复过关不再累计。'));
  const group=el('select',null,'sh-group'),area=el('div');group.setAttribute('aria-label','选择词书');
  if(view==='unknown'){
   group.add(new Option('全部词书 · '+words.length+' 词',''));
   const books=new Map();
   for(const w of words)books.set(w.bookId,w.book);
   for(const [id,name] of books)group.add(new Option(name,id));
   body.append(group)
  }
  body.append(area);
  function draw(){
   const rows=words.filter(w=>!group.value||w.bookId===group.value);
   area.replaceChildren(el('strong','共 '+rows.length+' 词'));
   pages(area,rows,w=>{
    const row=el('div',null,'sh-pair'),left=el('div');
    left.append(audible(w.en,'word'));
    if(w.zh)left.append(el('small',[w.pos,w.zh].filter(Boolean).join(' ')));
    row.append(left);
    if(w.misses)row.append(el('small','错 '+w.misses+' 次'));
    else if(w.at)row.append(el('small',new Date(w.at).toLocaleDateString('zh-CN',{timeZone:'Asia/Shanghai'})));
    return row
   },'暂无词汇')
  }
  group.onchange=draw;draw()
 })
}

// Keep the original grade, purpose and folder filters available on demand.
export function bookSection(main,title,button){
 const heading=el('div',null,'sh-between'),container=el('div',null,'sh-filter');
 const toggle=button('筛选 ▾',()=>{
  const expanded=container.classList.toggle('sh-expanded');
  toggle.setAttribute('aria-expanded',String(expanded));toggle.textContent=expanded?'收起 ▴':'筛选 ▾'
 },'sh-add');
 toggle.setAttribute('aria-expanded','false');
 heading.append(el('h2',title,'sh-title'),toggle);main.append(heading,container);return container
}
