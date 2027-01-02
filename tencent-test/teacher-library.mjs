import {seriesRows,seriesPanel} from './book-series.mjs?v=fold1';
import {printBookButton} from './book-print.mjs?v=book-print-1216';
import {backendConfig} from './backend-config.mjs?v=media-volume-1213';
import {screeningPhonetic} from './screening-phonetics.mjs';
import {parseVocabulary,vocabularyFields as keys} from './vocabulary-import.mjs?v=library-1213';

const grades=['七年级','八年级','九年级','通用类'], purposes=['完形','阅读','写作','语法'];
const normalize=s=>String(s||'').toLowerCase().replaceAll('完型','完形').trim();
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
const btn=(label,action,cls)=>{const b=el('button',label,cls);b.type='button';b.onclick=action;return b};
const icon=key=>{
 const paths={search:'M19 19l-4-4 M17 10a7 7 0 1 1-14 0a7 7 0 1 1 14 0',folder:'M2 7V5a1 1 0 0 1 1-1h6l3 3h9a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2Z',book:'M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14',next:'M9 6l6 6-6 6',back:'M15 6l-6 6 6 6',plus:'M5 12h14M12 5v14'};
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(svg.namespaceURI,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');p.setAttribute('d',paths[key]);svg.append(p);return svg
};
export function metadata(b){
 const raw=b.book||'',text=normalize(b.title+' '+raw),path=raw.split('｜').map(s=>s.trim());
 const explicit=grades.includes(path[0])&&/^(完[型形](填空)?|阅读(理解)?|写作|作文|语法)$/.test(path[1]);
 const grade=explicit?path[0]:text.includes('通用类')?'通用类':text.match(/[七八九]年级/)?.[0]||grades[Number(text.match(/g([789])/)?.[1])-7]||'通用类';
 const purpose=explicit?normalize(path[1]).replace('作文','写作').slice(0,2):/完形|基础突破|进阶提升|高分冲刺/.test(text)?'完形':/语法|时态|不规则动词/.test(text)?'语法':b.category==='writing'||/写作|作文/.test(text)?'写作':'阅读';
 const pack=explicit?path.slice(2).join('｜'):raw;
 const sub=explicit?pack:/^(基础突破|进阶提升|高分冲刺)词汇手册/.test(b.title)?'完形填空 · 核心系列':/专用补充包/.test(raw)?'八九年级补充包':purpose==='语法'?'语法专项':pack||text.match(/20\d\d年?[春夏秋冬]季?/)?.[0]||'';
 const prefix='G'+(grades.indexOf(grade)+7);
 let name=b.title.replace('词汇手册','').replace(/^2026年秋季｜(?=四大|高频)/,'');
 if(!explicit&&/^2026年秋季｜[七八九]年级｜/.test(b.title))name=prefix+purpose+b.word_count+'高频词';
 else if(!explicit&&text.includes('作文话题1'))name=prefix+'写作话题一';
 return {grade,purpose,sub,name,pack,explicit}
}
export function teacherLibrary({api,host,accountId,state,groups,members=()=>[],items,onSaved}){
 if(!document.getElementById('sl-style')){
  const link=el('link');link.rel='stylesheet';link.id='sl-style';link.href='./teacher-library.css?v=pick1223';document.head.append(link)
 }
 const root=el('div');root.id='shane-library';host.append(root);
 const head=el('div',null,'sl-head'),brand=el('div',null,'sl-brand'),logo=el('img'),create=btn('新建词库',()=>edit(),'sl-primary');
 logo.src='./assets/brand/logo-s-blue.svg';logo.alt='';logo.width=32;logo.height=28;
 brand.append(logo,el('h1','我的词库'));create.prepend(icon('plus'));head.append(brand,create);
 const box=el('div',null,'sl-search'),search=el('input'),main=el('div',null,'sl-content');
 search.type='search';search.maxLength=100;search.setAttribute('aria-label','搜索词书或单词');
 main.setAttribute('aria-live','polite');box.append(icon('search'),search);
 const d=el('dialog'),heading=el('div',null,'sl-line'),title=el('h2'),close=btn('关闭',()=>d.close(),'sl-link'),body=el('div');
 title.id='sl-title';d.setAttribute('aria-labelledby',title.id);heading.append(title,close);d.append(heading,body);root.append(head,btn('真题生词单 · 上传 PDF / Word',async()=>{
  const {examSheet}=await import('./exam-sheet.mjs');
  examSheet({api,accountId,refresh:async()=>{catalog(await onSaved());draw()}})
 },'sl-primary'),box,main,d);
 let books,grade='',purpose='',timer,generation=0;
 const storageKey='rw-library-recent:'+backendConfig.environment+':'+accountId;
 if(!state.recent){
  state.recent=[];
  try{const ids=accountId&&JSON.parse(localStorage.getItem(storageKey));if(Array.isArray(ids))state.recent=ids.slice(0,3)}catch{}
 }
 function catalog(rows){books=rows.map(b=>({...b,...metadata(b)}));state.recent=state.recent.filter(id=>books.some(b=>b.id===id))}
 function remember(id){
  state.recent=[id,...state.recent.filter(i=>i!==id)].slice(0,3);
  try{if(accountId)localStorage.setItem(storageKey,JSON.stringify(state.recent))}catch{}
 }
 function show(label){
  heading.querySelector('.bp-print')?.remove();title.textContent=label;body.replaceChildren();if(!d.open)d.showModal();d.scrollTop=0;
 }
 function jump(g=''){grade=g;purpose='';search.value='';draw()}
 function line(l,r){const row=el('div',null,'sl-line');row.append(l,el('small',r));main.append(row)}
 function list(items,hits=new Map(),parent=main){
  const box=el('div',null,'sl-books');
  for(const book of items){
   const hit=hits.get(book.id),b=btn('',()=>openBook(book,hit),'sl-book'+(book.purpose==='写作'?' sl-write':'')),mark=el('span',null,'sl-icon'),copy=el('span'),end=el('span',null,'sl-next');
   mark.append(icon('book'));end.append(icon('next'));
   copy.append(el('strong',book.name),el('small',hit?hit.en+' · '+hit.zh:book.grade+' · '+book.purpose));
   b.append(mark,copy,el('span',book.word_count+' 词条','sl-count'),end);box.append(b);
  }
  parent.append(box)
 }
 function draw(){
  clearTimeout(timer);const stamp=++generation;
  const key=normalize(search.value),pool=books.filter(b=>!grade||b.grade===grade);
  search.placeholder=grade?'在'+grade+'中搜索词书或单词':'搜索词书或单词，如 512、finally';
  main.replaceChildren();
  if(!grade&&!key){
   line(el('h2','按年级查看'),'共 '+books.length+' 本');
   const grid=el('div',null,'sl-grid');
   for(const g of grades){
    const b=btn('',()=>jump(g),'sl-folder'),m=el('span',null,'sl-icon'),c=el('small');
    m.append(icon('folder'));c.append(el('b',books.filter(x=>x.grade===g).length),'本');
    b.append(m,icon('next'),el('strong',g),c);grid.append(b)
   }
   main.append(grid);
   const recent=state.recent.map(id=>books.find(b=>b.id===id));
   line(el('h2',recent.length?'最近打开':'最近添加'),recent.length?'本机记录':'');
   if(books.length)list(recent.length?recent:books.slice(0,3));else main.append(el('p','还没有词书，可点击右上角新建词库。','sl-empty'));
   return
  }
  function render(matches,pending=false,failed=false){
   main.replaceChildren();
   const back=btn(grade||'全部搜索结果',()=>jump(),'sl-back');back.prepend(icon('back'));
   const hits=new Map(matches.map(h=>[h.id,h]));
   const results=pool.filter(b=>(!purpose||b.purpose===purpose)&&(!key||normalize([b.name,b.title,b.grade,b.purpose,b.book,b.sub].join(' ')).includes(key)||hits.has(b.id)));
   line(back,pending?'搜索中…':results.length+' 本');
   if(grade){
    const chips=el('div',null,'sl-chips');
    for(const t of ['',...purposes.filter(t=>pool.some(b=>b.purpose===t))]){
     const b=btn(t||'全部',()=>{purpose=t;draw()});b.setAttribute('aria-pressed',String(purpose===t));chips.append(b)
    }
    main.append(chips)
   }
   if(failed)main.append(btn('单词搜索失败，点击重试',draw,'sl-link'));
   if(!results.length&&!pending&&!failed)main.append(el('p',key?'未找到匹配词书':'暂无词书','sl-empty'));
   else if(key&&results.length)list(results,hits);
   else for(const {name,items} of seriesRows(results)){
    if(name&&items.length>=3){
     const body=seriesPanel(main,name,items.length,state,JSON.stringify([grade,purpose,name]));
     list(items,hits,body)
    }else{
     if(name)main.append(el('h3',name,'sl-sub'));
     list(items,hits)
    }
   }
  }
  render([],!!key);
  if(key)timer=setTimeout(async()=>{
   if(!root.isConnected)return;
   try{
    const hits=await api('/rest/v1/rpc/rw_search_library','POST',{p_query:search.value.trim()});
    if(stamp===generation&&root.isConnected)render(hits)
   }catch{if(stamp===generation&&root.isConnected)render([],false,true)}
  },230)
 }
 async function openBook(book,hit){
  show(book.name);body.append(el('p','正在读取词条…','sl-empty'));
  const token=body.firstChild;
  try{
   const loaded=await api.loadBook('library',book);
   if(!d.open||!token.isConnected)return;
   remember(book.id);if(!grade&&!search.value)draw();
   detail({...book,...loaded},hit)
  }catch(e){if(token.isConnected)body.replaceChildren(el('p',e.message),btn('重试',()=>openBook(book,hit),'sl-link'))}
 }
 function detail(b,hit){
  show(b.name);
  close.before(printBookButton(b.name,b.words));
  const words=b.words,info=el('div',null,'sl-info'),table=el('table'),pager=el('div',null,'sl-page');
  const counts={word:0,phrase:0,sentence:0};
  for(const w of words)counts[Object.hasOwn(counts,w.kind)?w.kind:/\s/.test(w.en)?'phrase':'word']++;
  info.append(el('span',words.length+' 个词条'),el('span',[counts.word+' 个单词',counts.phrase&&counts.phrase+' 个短语',counts.sentence&&counts.sentence+' 个句子'].filter(Boolean).join(' · ')));
  if(b.name!==b.title)body.append(el('p',b.title,'sl-full'));
  body.append(el('small',[b.grade,b.purpose,b.sub].filter(Boolean).join(' · ')),info,table,pager);
  const size=10,last=Math.max(1,Math.ceil(words.length/size)),index=Number(hit?.position_in_book)||1;
  let page=Math.min(last,Math.ceil(index/size));
  function rows(){
   const head=el('tr');for(const h of ['序号','英文 / 音标','词性','中文释义'])head.append(el('th',h));table.replaceChildren(head);
   const offset=(page-1)*size;
   words.slice(offset,offset+size).forEach((w,i)=>{
    const row=el('tr'),en=el('td');en.append(el('strong',w.en),el('small',screeningPhonetic(w)));
    if(hit&&index===offset+i+1)row.className='sl-match';
    row.append(el('td',offset+i+1),en,el('td',w.pos||({phrase:'短语',sentence:'句子'})[w.kind]||'—'),el('td',w.zh));
    if(w.example){
     const more=el('details'),summary=el('summary',w.en);more.append(summary,el('p',w.example));
     if(w.translation)more.append(el('small',w.translation));en.replaceChildren(more);if(screeningPhonetic(w))en.append(el('small',screeningPhonetic(w)))
    }
    table.append(row)
   });
   const prev=btn('上一页',()=>{page--;rows()},'sl-link'),next=btn('下一页',()=>{page++;rows()},'sl-link');
   prev.disabled=page===1;next.disabled=page===last;pager.replaceChildren(prev,el('small',page+' / '+last),next);d.scrollTop=0
  }
  rows();footer('编辑词书',()=>edit(b),'布置任务',()=>assign(b));
  if(hit)requestAnimationFrame(()=>{const row=table.querySelector('.sl-match');if(row)d.scrollTop=Math.max(0,row.offsetTop-125)})
 }
 function field(parent,label,value,choices){
  const l=el('label',label),f=el(choices?'select':'input');
  if(choices)for(const v of choices)f.append(el('option',v));f.value=value;l.append(f);parent.append(l);return f
 }
 function footer(left,back,right,next){
  const box=el('div',null,'sl-footer'),save=btn(right,next,'sl-primary');box.append(btn(left,back,'sl-secondary'),save);body.append(box);return save
 }
 search.oninput=draw;catalog(items);draw();


 function edit(b){
  show(b?'编辑词书':'新建词库');
  const name=field(body,'词书名称',b?.title||''),row=el('div',null,'sl-fields');
  name.maxLength=100;name.placeholder='如 G7 期末完形专项';body.append(row);
  const g=field(row,'年级',b?.grade||grade||grades[0],grades),t=field(row,'用途',b?.purpose||purpose||purposes[0],purposes);
  const sub=field(body,'子栏目（可选）',b?.pack||'');sub.placeholder='如 七中真题预习资料包';
  const label=el('label','批量录入'),area=el('textarea');
  const serialize=w=>keys.map(k=>'"'+String(w[k]??'').replaceAll('"','""')+'"').join('\t');
  area.rows=6;area.value=b?b.words.map(serialize).join('\n'):'';
  const initial=area.value;
  area.placeholder='apple\tn.\t苹果\tI eat an apple.\nlook after\t照顾';
  label.append(area);body.append(label);
  const help=el('details'),file=el('input'),template=btn('下载导入模板',()=>{
   const text='英文\t词性\t中文\t英文例句\t例句中文\t难度\t测评英文例句\t测评例句中文\napple\tn.\t苹果\tI eat an apple.\t我吃一个苹果。\t1\nlook after\t\t照顾\nHow are you?\t\t你好吗？';
   const url=URL.createObjectURL(new Blob(['\uFEFF'+text],{type:'text/tab-separated-values;charset=utf-8'})),a=el('a');a.href=url;a.download='词书混合导入模板.tsv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
  },'sl-link');
  file.type='file';file.accept='.tsv,.csv,.txt';file.setAttribute('aria-label','选择词汇文件');
  help.append(el('summary','从文件导入 / 查看格式'),el('p','单词按英文、词性、中文、英文例句排列。短语和句子只需英文、中文。可从 Excel 粘贴，或导入 CSV、TSV、TXT。其他可选列见模板。'),template,file);
  const preview=el('div',null,'sl-preview'),message=el('p',null,'sl-message');message.setAttribute('role','status');body.append(help,preview,message);
  let draft;
  const save=footer('返回',()=>b?detail(b):d.close(),b?'预览修改':'预览导入',async()=>{
   if(save.disabled)return;
   message.textContent='';
   try{
    if(!name.value.trim()){name.focus();throw Error('请填写词书名称')}
    if(!draft){
     preview.replaceChildren();
     const same=b&&area.value===initial;
     const parsed=same?{words:b.words,errors:[],duplicates:0}:parseVocabulary(area.value,{originalWords:b?.words});
     if(parsed.errors.length)throw Error(parsed.errors.slice(0,4).join('；'));
     const unchanged=b&&b.grade===g.value&&b.purpose===t.value&&b.pack===sub.value.trim();
     const path=[g.value,t.value,sub.value.trim()].filter(Boolean).join('｜');
     const payload={title:name.value.trim(),book:unchanged?b.book:path,category:t.value==='写作'?'writing':'reading'};
     if(!same){
      const previous=new Map((b?.words||[]).map(w=>[w.en,w]));
      payload.words=parsed.words.map(w=>{
       const meta={...previous.get(w.en)};for(const k of keys)delete meta[k];
       return {...meta,...w}
      });
     }
     preview.append(el('strong',parsed.words.length+' 条 · 忽略重复 '+parsed.duplicates+' 条'));
     for(const w of parsed.words.slice(0,5))preview.append(el('p',[w.en,w.pos,w.zh].filter(Boolean).join('　')));
     draft=payload;save.textContent=b?'确认保存':'确认导入';d.scrollTop=d.scrollHeight;return
    }
    save.disabled=true;close.disabled=true;save.previousElementSibling.disabled=true;d.oncancel=e=>e.preventDefault();
    const params=b?'?select=id&id=eq.'+encodeURIComponent(b.id)+(b.updated_at?'&updated_at=eq.'+encodeURIComponent(b.updated_at):''):'';
    const result=await api('/rest/v1/rw_libraries'+params,b?'PATCH':'POST',draft);
    if(b&&Array.isArray(result)&&result.length===0)throw Error('这本词书已更新，请刷新后重新打开。');
    show('词库已保存');body.append(el('p','正在更新目录…'));
    const refresh=async()=>{
     try{
      const rows=await onSaved();if(!root.isConnected)return;
      catalog(rows);d.close();jump(g.value)
     }catch{body.replaceChildren(btn('已保存，点击重新读取目录',refresh,'sl-link'))}
    };
    await refresh()
   }catch(e){message.textContent=e.message;d.scrollTop=d.scrollHeight}
   finally{save.disabled=false;close.disabled=false;d.oncancel=null;if(save.previousElementSibling)save.previousElementSibling.disabled=false}
  });
  function reset(){draft=null;preview.replaceChildren();message.textContent='';save.textContent=b?'预览修改':'预览导入'}
  for(const f of [g,t,name,sub,area])f.oninput=f.onchange=reset;
  file.onchange=async()=>{
   if(!file.files[0])return;
   reset();save.disabled=true;
   try{if(file.files[0].size>1000000)throw Error('文件应小于 1 MB');const txt=await file.files[0].text();if(txt.includes('�'))throw Error('请使用 UTF-8 文本');area.value=txt;reset()}
   catch(e){message.textContent=e.message}finally{save.disabled=false}
  }
 }
 function assign(b,previous={}){
  show('布置任务');body.append(el('div',b.name+' · '+b.words.length+' 词条','sl-info'));
  if(!groups.length){body.append(el('p','请先在班级与学生中添加学生。'));return}
  const cohort=field(body,'班级',previous.cohort||'',['请选择班级',...groups]);
  cohort.selectedIndex=previous.cohort?groups.indexOf(previous.cohort)+1:0;
  const scope=el('div',null,'sl-scope'),switches=el('div',null,'sl-scope-tabs'),names=el('div',null,'sl-roster');
  let personal=!!previous.students;
  const chosen=new Set(previous.students||[]);
  const everyone=btn('全班',()=>{personal=false;renderScope()}),specific=btn('指定学生',()=>{personal=true;renderScope()});
  switches.append(everyone,specific);scope.append(switches,names);body.append(scope);
  const roster=()=>members(cohort.value).filter(m=>!m.is_test&&m.user_id);
  function renderScope(){
   scope.hidden=method.value!=='生词筛选'||!groups.includes(cohort.value);
   everyone.setAttribute('aria-pressed',String(!personal));specific.setAttribute('aria-pressed',String(personal));
   names.replaceChildren();names.hidden=!personal;
   const count=()=>specific.textContent='指定学生'+(personal?' · '+chosen.size+' 人':'');
   count();if(!personal||scope.hidden)return;
   for(const m of roster()){
    const tag=btn(m.display_name,()=>{
     if(chosen.has(m.user_id))chosen.delete(m.user_id);else chosen.add(m.user_id);
     tag.setAttribute('aria-pressed',String(chosen.has(m.user_id)));count();error.textContent=''
    });
    tag.setAttribute('aria-pressed',String(chosen.has(m.user_id)));names.append(tag)
   }
   if(!names.childElementCount)names.append(el('small','暂无在课学生'))
  }
  cohort.onchange=()=>{chosen.clear();error.textContent='';renderScope()};
  const method=field(body,'任务类型',previous.method||'生词筛选',['生词筛选','词汇学习','巩固复习','单词测试']);
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
  const date=field(body,'开始日期',today),hint=el('div',null,'sl-info'),error=el('p',null,'sl-message');
  date.type='date';date.min=today;body.append(hint,error);
  function adjust(){
   renderScope();error.textContent='';
   const weekly=['词汇学习','巩固复习'].includes(method.value);
   if(weekly){
    const day=new Date(today+'T00:00:00Z');day.setUTCDate(day.getUTCDate()+(8-day.getUTCDay())%7);
    date.value=day.toISOString().slice(0,10);
    hint.textContent='选择周一开始，按课堂目标范围分 5 天完成。'
   }else{date.value=today;hint.textContent=method.value==='生词筛选'?'筛选固定置顶 · 每组 50 词，生词并入每周复习。':'全书范围抽查，熟悉词也参与。'}
  }
  method.onchange=adjust;adjust();if(previous.date)date.value=previous.date;
  const next=footer('返回',()=>detail(b),'预览任务',async()=>{
   const c=cohort.value,m=method.value,start=date.value;
   const kind=({'词汇学习':'vocabulary','巩固复习':'review','生词筛选':'screening','单词测试':'test'})[m];
   const weekly=kind==='review'||kind==='vocabulary';
   if(!groups.includes(c)){error.textContent='请选择班级';return}
   if(!start||start<today||weekly&&new Date(start+'T00:00:00Z').getUTCDay()!==1){error.textContent=weekly?'请选择今天或以后的周一':'请选择今天或以后的日期';return}
   const selected=kind==='screening'&&personal?roster().filter(m=>chosen.has(m.user_id)):null;
   if(selected&&(!selected.length||selected.length!==chosen.size)){error.textContent='请勾选本班学生';return}
   const audience=c+' · '+(selected?selected.map(m=>m.display_name).join('、')+'（'+selected.length+' 人）':'全班');
   next.disabled=true;
   const rpc=(name,action,payload)=>api('/rest/v1/rpc/rw_'+name,'POST',{p_action:action,p_payload:payload});
   try{
    const goal=weekly?(await rpc('classroom','catalog',{})).goals.find(x=>x.cohort===c&&x.library===b.id):null;
    if(!next.isConnected||!d.open)return;
    const plan={cohort:c,method:m,date:start,students:selected?.map(m=>m.user_id)},id=crypto.randomUUID(),first=goal?.start||1,last=goal?.end||b.words.length;
    show('任务预览');
    body.append(el('strong',audience+' · '+m),el('div',b.name+' · 第 '+first+'–'+last+' 条','sl-info'),el('p',start+' 开始'),el('p',hint.textContent));
    if(selected)body.append(el('small','已有置顶不重复发，未筛完接着做。已筛完且已归档的词书会开启新一轮，保留旧记录。'));
    if(weekly&&!goal)body.append(el('p','该班尚无本书课堂目标，确认发布时将创建全书目标。'));
    const status=el('p',null,'sl-message');status.setAttribute('role','status');body.append(status);
    let goalId=goal?.id;
    const send=footer('调整任务',()=>assign(b,plan),'确认发布',async()=>{
     send.disabled=true;send.previousElementSibling.disabled=true;close.disabled=true;d.oncancel=e=>e.preventDefault();
     try{
      const base={cohort:c,library:b.id};
      if(selected){
       const result=await api('/rest/v1/rpc/rw_assign_screening','POST',{p_cohort:c,p_library:b.id,p_students:plan.students,p_start:start});
       api.invalidate?.();show('筛选任务 · 固定置顶');
       body.append(el('strong',audience),el('p',b.name+' · '+start),el('div','新增 '+result.created+' 人，其中重新筛选 '+result.restarted+' 人 · 已置顶跳过 '+result.skipped+' 人','sl-info'));
       return
      }
      if(kind==='screening')await rpc('pinned','save',{...base,id,kind,starts_on:start,ends_on:null,title:b.name.slice(0,66)+' · 全书生词筛选',instructions:'筛选全书词汇，确认熟悉的词会从生词复习中剔除。'});
      else if(kind==='test')await rpc('weekly','publish_test',{...base,id,date:start,start:1,end:last});
      else{
       if(!goalId)goalId=(await rpc('classroom','set_goal',{...base,start:first,end:last,revision:null})).id;
       await rpc('weekly','publish',{id,goal:goalId,week:start,kind,mode:b.category==='writing'?'writing':'reading',start:first,end:last})
      }
      api.invalidate?.();show('任务已发布');body.append(el('p',c+' · '+b.name+' · '+m),el('small',start+' 开始'))
     }catch(e){status.textContent=e.message}
     finally{send.disabled=false;send.previousElementSibling.disabled=false;close.disabled=false;d.oncancel=null}
    })
   }catch(e){error.textContent=e.message}finally{next.disabled=false}
  })
 }
}
