import {studentPortal} from './test-students.mjs?v=media-volume-1213';
import {shortBookTitle,bookDescription,shortInstructions} from './book-label.mjs?v=compact-labels-20261129';
import {pinnedTeacher} from './pinned-tasks.mjs?v=media-volume-1213';
import {teacherWeekly} from './teacher-weekly.mjs?v=media-volume-1213';
import {classProgress} from './class-progress.mjs?v=class-modes-20261129';
import {bookFilter} from './book-filter.mjs?v=self-vocab-1210';
import {parseVocabulary} from './vocabulary-import.mjs?v=mastery-20261106';
import {teacherClasses} from './teacher-classes.mjs?v=media-volume-1213';
import {taskHistory} from './teacher-task-history.mjs?v=media-volume-1213';
export async function teacher(api,logout,enroll){
 const css=document.createElement('link');css.rel='stylesheet';css.href='./teacher.css?v=classes-1213';document.head.append(css);
 const body=document.body,main=document.createElement('main');main.id='teacher-main';body.replaceChildren(main);
 const nav=document.createElement('nav'),v=document.createElement('div'),notice=document.createElement('p');notice.id='msg';notice.setAttribute('role','status');main.append(nav,notice,v);
 const tabs=['教学概览','班级与学生','我的词库','单词书','任务管理'];
 const E=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
 const btn=(label,action,cls)=>{const b=E('button',label,cls);b.onclick=async()=>{b.disabled=true;try{await action()}catch(e){notice.textContent=e.message}finally{b.disabled=false}};return b};
 const bookFilters={};
 const get=(name)=>api('/rest/v1/'+name);let data,libs,tasks,groups,checkinTimer;
 async function sync(){[data,libs,tasks]=await Promise.all([api('/rest/v1/rpc/rw_dashboard','POST',{}),api('/rest/v1/rpc/rw_library_catalog','POST',{}),api('/rest/v1/rpc/rw_task_catalog','POST',{})]);groups=[...new Set(['七年级青云班','七年级强化班','八年级青云班','八年级强化班','九年级强化班','MySelf',...data.members.map(m=>m.cohort||'待分班')])]}
 const members=g=>data.members.filter(m=>(m.cohort||'待分班')===g);
 const checked=ms=>ms.filter(m=>data.checked.includes(m.user_id)).length;
 const acc=a=>{let n=a.reduce((s,r)=>s+Number(r.n),0);return n?Math.round(100*a.reduce((s,r)=>s+Number(r.hits),0)/n)+'%':'暂无作答'};
 const rows=(a,id)=>a.filter(r=>(r.student||r.user_id)===id);
 function page(i,title){clearInterval(checkinTimer);nav.replaceChildren(...tabs.map((t,k)=>{const b=btn('',()=>open(k),k===i?'on':'');const icon=E('span',['⌂','♧','▤','▥','☷'][k]);icon.setAttribute('aria-hidden','true');b.append(icon,E('span',t));return b}));v.replaceChildren();notice.textContent='';if(title)v.append(E('h2',title));window.scrollTo(0,0)}
 function stats(items){const box=E('div',null,'stats');for(const [k,x] of items){const s=E('section');s.append(E('small',k),E('b',String(x)));box.append(s)}return box}
 async function resetPassword(m){
 await api('/rest/v1/rpc/rw_reset_student_password','POST',{p_student:m.user_id,p_password:'12345678'});
 notice.textContent=m.display_name+' 的密码已重置为 12345678，下次登录须修改密码。';
 }
 function move(m){const f=form(1,'调整班级 · '+m.display_name),g=field(f,'班级','select',groups.filter(x=>x!=='待分班').map(x=>[x,x]));if(m.cohort)g.value=m.cohort;submit(f,async()=>{await api('/rest/v1/rpc/rw_move_student','POST',{p_student:m.user_id,p_cohort:g.value});await sync();roster(g.value)})}
 function history(m){
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date()),d=new Date(today+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));const week=d.toISOString().slice(0,10);d.setUTCDate(d.getUTCDate()+6);
  taskHistory(api,{id:m.user_id,name:m.display_name,cohort:m.cohort||'待分班'},{today,week,end:d.toISOString().slice(0,10)});
 }
 function legacy(m){
  page(1,m.display_name);classProgress(api,v,m.user_id);
  const a=rows(data.answers,m.user_id),l=rows(data.learned,m.user_id);v.append(btn('‹ '+(m.cohort||'待分班'),()=>roster(m.cohort||'待分班')),stats([['累计已学',l.length],['本周正确率',acc(a)],['今日打卡',checked([m])?'已完成':'待完成']]),E('h3','逐词作答'));if(!a.length)v.append(E('p','本周尚无任务测验记录'));for(const r of a)v.append(E('p',r.word+'　答对 '+r.hits+' / '+r.n));v.append(btn('调整班级',()=>move(m)),btn('重置密码为 12345678',()=>resetPassword(m)),E('h3','已学单词'),E('p',l.map(r=>r.word).join(' · ')||'尚无记录'));
 }
 function roster(g){page(1,'');showClasses(g)}
 function showClasses(g=null){teacherClasses({api,container:v,groups,members,initial:g,onSync:async()=>{api.invalidate?.();await sync()},onMove:move,onReset:resetPassword,onLegacy:legacy,onHistory:history,notice})}

 async function library(l){
  l=await api.loadBook('library',l);
  const {vocabularyList}=await import('./vocab-detail.mjs?v=media-volume-1213');
  const {attachVocabStyles,bookName}=await import('./self-vocab.mjs?v=media-volume-1213');
  attachVocabStyles();page(2,'');v.append(btn('‹ 我的词库',()=>open(2)));
  const overview=E('section',null,'vd-overview'),actions=E('div',null,'vd-actions');
  actions.append(btn('布置任务',()=>publish(l.id),'accent'),btn('编辑词书',()=>create(l)));
  overview.append(E('h2',bookName(l)),E('p',l.words.length+' 个学习条目 · '+(l.category==='writing'?'作文词汇':'阅读词汇')),actions);
  v.append(overview);vocabularyList(v,l.words);
 }

 function form(i,title){page(i,title);const f=E('form');v.append(f);return f}
 function field(f,label,tag,opts){const l=E('label',label),n=E(tag);if(opts)for(const [value,name] of opts){const o=E('option',name);o.value=value;n.append(o)}l.append(n);f.append(l);return n}
 function submit(f,action){const b=E('button','保存');b.className='accent';f.append(b);f.onsubmit=async e=>{e.preventDefault();b.disabled=true;try{await action()}catch(e){notice.textContent=e.message}finally{b.disabled=false}}}
 function create(existing){
  const f=form(2,'制作词书 / 混合导入'),t=field(f,'词库或单元名称','input'),book=field(f,'所属单词书（可选）','input');
  const category=field(f,'测评分类','select',[['reading','阅读词汇 · 英文选中文'],['writing','作文词汇 · 中文默写英文']]);
  const w=field(f,'粘贴表格或文本','textarea');t.required=w.required=true;w.rows=10;
  w.placeholder='apple\tn.\t苹果\tI eat an apple.\nlook after\t照顾\nHow are you?\t你好吗？';
  f.append(E('p','第 6 列可选难度：1 基础、2 常用、3 进阶；不填则暂按常用层抽题。第 7、8 列可选独立测评的英文例句、中文译文。作文词书建议填写中文例句。'));
  if(existing){t.value=existing.title;book.value=existing.book||'';category.value=existing.category||'reading';w.value=existing.words.map(x=>[x.en,x.pos||'',x.zh,x.example||'',x.translation||'',x.difficulty||'',x.test_example||'',x.test_translation||''].map(v=>'"'+String(v).replaceAll('"','""')+'"').join('\t')).join('\n')}
  f.append(E('p','单词：英文、词性、中文、英文例句、例句中文（可选）。短语/句子：英文、中文。可直接粘贴 Excel；支持 CSV、TSV、TXT 文件。'));
  const file=field(f,'选择文本文件','input');file.type='file';file.accept='.csv,.tsv,.txt';
  const preview=E('section'),save=E('button','预览导入');save.className='accent';f.append(preview,save);
  let snapshot=null,parsed=null;
  w.oninput=()=>{snapshot=null;save.textContent='预览导入';preview.replaceChildren()};
  file.onchange=async()=>{try{if(file.files[0]){if(file.files[0].size>1000000)throw Error('文件应小于 1 MB');w.value=await file.files[0].text();if(w.value.includes('�'))throw Error('请保存为 UTF-8 文本或直接从 Excel 复制');w.oninput()}}catch(e){notice.textContent=e.message}};
  const template=btn('下载导入模板',()=>{
   const text='英文\t词性\t中文\t英文例句\t例句中文\t难度\t测评英文例句\t测评例句中文\napple\tn.\t苹果\tI eat an apple.\t我吃一个苹果。\nlook after\t\t照顾\t\t\nHow are you?\t\t你好吗？\t\t\n';
   const url=URL.createObjectURL(new Blob(['\uFEFF'+text],{type:'text/tab-separated-values;charset=utf-8'})),a=E('a');a.href=url;a.download='词书混合导入模板.tsv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
  });template.type='button';f.insertBefore(template,preview);
  f.onsubmit=async e=>{
   e.preventDefault();save.disabled=true;notice.textContent='';
   try{
    if(snapshot!==w.value){
     parsed=parseVocabulary(w.value);preview.replaceChildren(E('h3','识别结果'),E('p',parsed.words.length+' 个条目 · 忽略完全重复 '+parsed.duplicates+' 条'));
     for(const error of parsed.errors)preview.append(E('p',error));
     for(const x of parsed.words.slice(0,20))preview.append(E('p',x.en+'　'+(x.pos||'短语 / 句子')+'　'+x.zh),...(x.example?[E('small',x.example)]:[]));
     if(parsed.words.length>20)preview.append(E('small','预览前 20 条，保存全部 '+parsed.words.length+' 条'));
     if(parsed.errors.length){save.textContent='修正后重新预览';return}
     snapshot=w.value;save.textContent='确认导入 '+parsed.words.length+' 个条目';return
    }
    if(!t.value.trim())throw Error('请填写词库名称');
    await api('/rest/v1/rw_libraries'+(existing?'?id=eq.'+existing.id:''),existing?'PATCH':'POST',{title:t.value.trim(),book:book.value.trim(),category:category.value,words:parsed.words});await sync();open(2)
   }catch(e){notice.textContent=e.message}finally{save.disabled=false}
  }
 }
 function publish(id){if(!libs.length){create();notice.textContent='先保存一个词库，再发布任务。';return}const f=form(4,'布置任务'),t=field(f,'任务名称','input'),g=field(f,'布置给','select',[['','全部班级'],...groups.filter(x=>x!=='待分班').map(x=>[x,x])]),l=field(f,'词库','select',libs.map(l=>[l.id,shortBookTitle(l)]));if(id)l.value=id;t.required=true;submit(f,async()=>{await api('/rest/v1/rw_tasks','POST',{title:t.value.trim(),cohort:g.value||null,category:libs.find(x=>x.id===l.value).category||'reading',words:(await api.loadBook('library',libs.find(x=>x.id===l.value))).words});await sync();open(4);notice.textContent='已发布'})}
 function watchCheckin(overviewStats,cards){
  let loading=false;
  async function update(){
   if(!overviewStats.isConnected){clearInterval(timer);return}
   if(loading||document.hidden)return;loading=true;
   try{
    const ids=await api('/rest/v1/rpc/rw_today_checkin','POST',{});
    if(!overviewStats.isConnected)return;
    if(!Array.isArray(ids))throw Error('无效打卡记录');
    data.checked=ids;overviewStats.querySelector('section b').textContent=checked(data.members)+' / '+data.members.length;
    for(const card of cards){
     const ms=members(card.group),n=checked(ms);
     card.label.textContent='今日打卡 '+n+' / '+ms.length+'　›';
     card.fill.style.width=(100*n/Math.max(ms.length,1))+'%';
    }
   }catch(e){console.warn('今日打卡刷新失败',e.message)}finally{loading=false}
  }
  const timer=setInterval(update,30000);checkinTimer=timer;void update();
 }
 function open(i){page(i,i&&i!==1?tabs[i]:'');if(!i){const hero=E('section',null,'hero');const brand=E('img');brand.src='./assets/brand/logo-s-blue.svg';brand.alt='S 品牌标志';brand.width=36;brand.height=29;hero.append(brand,E('h1','教学概览'),btn('发音过关 · 10词',async()=>{const {speechTrial}=await import('./speech-trial.mjs?v=media-volume-1213');await speechTrial(api)}),btn('学生端',()=>studentPortal(api)),btn('置顶任务',()=>pinnedTeacher(api),'accent'),btn('单词测试',async()=>{const {publishWordTest}=await import('./weekly.mjs?v=media-volume-1213');await publishWordTest(api)},'accent'),btn('每周任务',async()=>{const {weeklyTeacher}=await import('./weekly.mjs?v=media-volume-1213');await weeklyTeacher(api)},'accent'),btn('课堂过关',async()=>{const {classroom}=await import('./classroom.mjs?v=media-volume-1213');await classroom(api)},'accent'),btn('＋ 布置任务',()=>publish()));const more=E('details'),toggle=E('summary','更多功能');more.append(toggle);for(const b of [...hero.querySelectorAll('button')])if(!['课堂过关','＋ 布置任务'].includes(b.textContent))more.append(b);hero.append(btn('词形考查',async()=>{const {teacherForms}=await import('./word-form-cards.mjs?v=media-volume-1213');await teacherForms(api,groups,()=>weeklyHost.dispatchEvent(new Event("weekly-refresh")))},'accent'),more);const overviewStats=stats([['今日打卡',checked(data.members)+' / '+data.members.length],['本周测验正确率',acc(data.answers)],['累计已学词数',new Set(data.learned.map(r=>r.word)).size]]);v.append(hero,overviewStats);const classCards=[];const box=E('section'),grid=E('div',null,'grid');box.append(E('h2','我的班级'),grid);for(const g of groups){const ms=members(g),b=btn('',()=>roster(g),'tile');b.append(E('small',ms.length+' 名学生'),E('h3',g),E('div','今日打卡 '+checked(ms)+' / '+ms.length+'　›'));const bar=E('span',null,'bar'),fill=E('i');fill.style.width=(100*checked(ms)/Math.max(ms.length,1))+'%';bar.append(fill);b.insertBefore(bar,b.lastChild);classCards.push({group:g,fill,label:b.lastChild});grid.append(b)}v.append(box);
    watchCheckin(overviewStats,classCards);const weeklyHost=E('div');v.insertBefore(weeklyHost,box);teacherWeekly(api,weeklyHost,{onStudent:(_id,g)=>roster(g)});const weak=new Map();for(const a of data.answers){const r=weak.get(a.word)||{n:0,hits:0};r.n+=Number(a.n);r.hits+=Number(a.hits);weak.set(a.word,r)}if(weak.size){const details=E('details'),summary=E('summary','本周易错词');details.append(summary);for(const [word,r] of [...weak].filter(([,r])=>r.hits<r.n).sort((a,b)=>a[1].hits/a[1].n-b[1].hits/b[1].n).slice(0,10))details.append(E('p',word+'　答对 '+r.hits+' / '+r.n));v.append(details)}v.append(btn('刷新数据',async()=>{api.invalidate?.();await sync();open(0)}),btn('退出登录',logout));return}
 if(i===1){showClasses();return}
 if(i===2||i===3){v.append(btn(i===2?'＋ 新建词库':'＋ 制作 / 导入词书',create,'accent'));bookFilter({items:libs,container:v,state:bookFilters,render:(visible,list)=>{for(const l of visible)list.append(btn(shortBookTitle(l),()=>library(l),'line'))}});return}
 v.append(btn('置顶任务',()=>pinnedTeacher(api),'accent'),btn('单词测试',async()=>{const {publishWordTest}=await import('./weekly.mjs?v=media-volume-1213');await publishWordTest(api)},'accent'),btn('课堂过关',async()=>{const {classroom}=await import('./classroom.mjs?v=media-volume-1213');await classroom(api)},'accent'),btn('＋ 布置任务',()=>publish()));for(const t of tasks){const d=E('details');d.append(E('summary',t.title+' · '+(t.cohort||'全部班级')),E('p',t.word_count+' 个词'),btn('查看词汇',async()=>{const book=await api.loadBook('task',t);d.append(E('p',book.words.map(w=>w.en).join(' · ')))}));v.append(d)}}
 try{await sync();open(0)}catch(e){notice.textContent=e.message;v.append(btn('重新加载',()=>location.reload()),btn('退出登录',logout))}
}

