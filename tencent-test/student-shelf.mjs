import {seriesPanel,studentSeries} from './book-series.mjs?v=fold1';
import {bookSection,screen,banner,line,menu,wordList,readProfile} from './student-mobile.mjs?v=profile-1217';
import {printBookButton} from './book-print.mjs?v=book-print-1216';
import {shortBookTitle,bookDescription,shortInstructions} from './book-label.mjs?v=exam-pack-1213';
import {bookScreening} from './book-screening.mjs?v=screen50-1222b';
import {selfVocab,bookName,percentage,testCount,dateLabel,startSelfVocab,attachVocabStyles} from './self-vocab.mjs?v=recall-range-1216';
import {vocabularyList} from './vocab-detail.mjs?v=screen-audio-1213';
import {bookFilter} from './book-filter.mjs?v=fold1';
export async function shelf({api,app,E,button,row,active,start,basic,due,review,preferredGrade,checks,check,pickTest,backToQuiz,backToShelf}){
 const [catalog,saved,initial]=await Promise.all([
  api('/rest/v1/rpc/rw_library_catalog','POST',{}),
  api('/rest/v1/rw_bookshelf?select=library&order=added_at.desc'),selfVocab(api,'list')
 ]);
 if(!active())return;
 attachVocabStyles();
 const filters=initial.some(b=>/基础突破|进阶提升|高分冲刺/.test(b.title))?{grade:'通用',purpose:'完型'}:{};
 const chosen=new Set(saved.map(x=>x.library));
 let stats=initial;
 const reload=async()=>{stats=await selfVocab(api,'list')};
 const books=()=>stats.slice().sort((a,b)=>{const order=t=>/基础突破/.test(t)?1:/进阶提升/.test(t)?2:/高分冲刺/.test(t)?3:4;return order(a.title)-order(b.title)||a.title.localeCompare(b.title,'zh-CN')});
 const lookup=id=>stats.find(b=>b.id===id);
 function home(){
  if(!active())return;
  if(pickTest)return backToShelf();
  const main=screen(app);
  const wrong=line(button,'errors','我的错词本','',()=>wordList(api,'wrong','我的错词本'),'red');
  readProfile(api,'counts').then(x=>{wrong.querySelector('small').textContent=x.wrong+' 词'}).catch(()=>{});
  const links=menu(line(button,'repeat','待巩固词汇',due.length+' 词',review,'gold'),wrong);
  if(checks)links.append(line(button,'target','熟词抽查',checks+' 词',check,'green'));
  main.append(banner(button,'生词口答','看英文，说中文 · 自选范围','选词练习',async()=>{
   const {studentRecall}=await import('./teacher-recall.mjs?v=meaning-1219-v2');
   if(active())await studentRecall(api);
  }),links);
  const container=bookSection(main,'我的词书',button);
  const visible=books();
  if(!visible.length)main.append(E('p','从老师制作的词书中选择，添加后就能开始学习。'));
  else bookFilter({items:visible,container,state:filters,preferredGrade,render:(visible,list)=>{
   list.classList.add('sh-books');
   visible.forEach((b,i)=>list.append(line(button,'book',bookName(b),b.unknown+' 个生词',()=>detail(b),['blue','green','violet'][i%3],'已筛选 '+(Number(b.known)+Number(b.unknown))+' / '+b.word_count+' 词')))
  }});
  const practice=E('div',null,'bp-heading');
  practice.append(line(button,'book',basic.title,'',()=>start(basic,'self'),'slate','内置练习 · '+basic.words.length+' 词'),printBookButton(basic.title,basic.words));
  main.append(menu(line(button,'extra','添加单词书','',picker)),menu(practice))
 }
 async function refreshHome(){await reload();home()}
 function result(book,r){
  if(!active())return;
  const card=E('section',null,'vd-overview');
  card.append(E('h2',percentage(r.correct,r.total)),E('p','自评认识 '+r.correct+' / '+r.total+' 词'),E('p','原生词已认识 '+r.unknown_correct+' / '+r.unknown_total+' 词'),E('p','熟词抽查认识 '+r.known_correct+' / '+r.known_total+' 词'),E('small','本次结果已保存'));
  app.replaceChildren(E('h1',bookName(book)+' · 测试结果'),card,button('返回词库',refreshHome,'primary'));
 }
 async function launch(book){
  if(api.readOnly)throw Error('当前为教师只读查看');
  await startSelfVocab(api,book,r=>result(book,r),()=>{if(active())void refreshHome()});
 }
 function testPicker(selected){
  if(!active())return;
  app.replaceChildren(button(pickTest?'‹ 返回测单词':'‹ 返回词库',pickTest?backToQuiz:home,'back'),E('h1','选择要测试的词书'));
  const list=E('div'),hint=E('p'),go=button('开始测试',async()=>{
   const book=lookup(selected);if(!book)return;if(book.pending&&!book.in_progress)return detail(book);await launch(book);
  },'primary vd-test-start');
  const draw=()=>{
   list.replaceChildren();
   studentSeries(list,books(),filters,(entries,box)=>{
   for(const b of entries){
    const card=button('',()=>{selected=b.id;draw()},'vd-choose');
    card.append(E('strong',bookName(b)),E('small',b.pending?'尚有 '+b.pending+' 词待筛选':b.unknown+' 个生词 · '+(b.history[0]?'上次 '+percentage(b.history[0].correct,b.history[0].total):'尚未测试')));
    card.setAttribute('aria-pressed',String(b.id===selected));box.append(card);
   }
   });
   const b=lookup(selected);go.disabled=!b||(!b.in_progress&&!b.pending&&!testCount(b))||api.readOnly;
   go.textContent=b?.in_progress?'继续上次测试':b?.pending?'先完成筛词':'开始测试';
   hint.textContent=b?bookName(b)+' · '+(b.in_progress?'本次测试尚未完成，将继续原题目':b.pending?'先完成筛词后即可测试':'全部生词 '+b.unknown+' 词 + 熟词随机抽查 '+Math.ceil(b.known*.2)+' 词，共 '+testCount(b)+' 词'):'请选择词书';
  };
  selected=selected||books().find(b=>b.in_progress||(!b.pending&&testCount(b)))?.id;
  app.append(list,hint,go);if(!books().length)list.append(E('p','暂无可选词书'));draw();
 }
 async function detail(b){
  if(!active())return;
  app.replaceChildren(button('‹ 返回词库',refreshHome,'back'),E('p','正在读取词书…'));
  const [book,screen]=await Promise.all([api.loadBook('library',b),api('/rest/v1/rpc/rw_screen_book','POST',{p_action:'list',p_library:b.id})]);
  if(!active())return;
  const decisions=new Map(screen.rows.filter(r=>r.decided&&book.words[r.index]?.en===r.word&&book.words[r.index]?.zh===r.meaning).map(r=>[r.index,r.familiar]));
  const known=[...decisions.values()].filter(Boolean).length,unknown=decisions.size-known,pending=book.words.length-decisions.size;
  const overview=E('section',null,'vd-overview'),metrics=E('div',null,'vd-metrics'),actions=E('div',null,'vd-actions');
  const heading=E('div',null,'bp-heading'),summary=E('div');
  summary.append(E('h2',bookName(book)),E('small',book.words.length+' 个学习条目'));
  heading.append(summary,printBookButton(bookName(book),book.words,decisions));
  overview.append(heading);
  for(const [title,value] of [['熟悉',known],['生词',unknown],['待筛选',pending]]){
   const block=E('div',null,title==='生词'?'vd-unknown':'');block.append(E('b',value),E('small',title));metrics.append(block)
  }
  const bar=E('div',null,'bp-progress'),knownBar=E('i'),unknownBar=E('span');
  bar.setAttribute('role','progressbar');bar.setAttribute('aria-label','已筛选');
  bar.setAttribute('aria-valuemax',book.words.length||1);bar.setAttribute('aria-valuenow',decisions.size);
  knownBar.style.width=known*100/(book.words.length||1)+'%';
  unknownBar.style.width=unknown*100/(book.words.length||1)+'%';bar.append(knownBar,unknownBar);
  overview.classList.add('bp-overview');
  const learn=button('学习生词',()=>start(book,'self'),'primary');
  const test=button('测试词汇',()=>testPicker(book.id));
  const screenButton=button('筛词',()=>bookScreening({api,book,finishLabel:'返回词书',onLearn:async()=>{await reload();if(active())await detail(lookup(book.id)||b)},onClose:async()=>{await reload();if(active())await detail(lookup(book.id)||b)}}));
  if(api.readOnly)learn.disabled=screenButton.disabled=true;
  actions.append(learn,test,screenButton);overview.append(metrics,bar,actions);
  app.replaceChildren(button('‹ 返回词库',refreshHome,'back'),overview);
  const history=lookup(b.id)?.history||[];
  if(history.length){const recent=E('section',null,'vd-overview');recent.append(E('h3','自主测试记录'));for(const r of history.slice(0,5))recent.append(E('p',dateLabel(r.at)+' · '+r.correct+'/'+r.total+' · '+percentage(r.correct,r.total)+' · 原生词 '+r.unknown_correct+'/'+r.unknown_total));app.append(recent)}
  vocabularyList(app,book.words,decisions);
  if(chosen.has(b.id)&&!api.readOnly)app.append(button('移出书架',async()=>{if(!confirm('将这本词书移出书架？已保存的学习记录仍可查看。'))return;await api('/rest/v1/rw_bookshelf?library=eq.'+b.id,'DELETE');chosen.delete(b.id);await refreshHome()},'back'));
 }
 function picker(){
  if(!active())return;app.replaceChildren(button('‹ 返回书架',home,'back'),E('h1','选择老师的单词书'));
  const groups=new Map();
  for(const b of catalog){const k=b.book?.trim()||b.title;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(b)}
  if(!groups.size)app.append(E('p','老师还没有制作词书，制作完成后会显示在这里。'));
  const grouped=[...groups].map(([title,units])=>({...units[0],title,units}));
  bookFilter({items:grouped,container:app,state:filters,preferredGrade,render:(visible,list)=>{for(const {title,units} of visible){
   const box=E('section'),pending=units.filter(b=>!chosen.has(b.id));
   const add=button(pending.length?'添加到我的书架':'已添加',async()=>{
    try{await api('/rest/v1/rw_bookshelf','POST',pending.map(b=>({library:b.id})))}catch(e){
     if(e.status!==409)throw e;
     const current=await api('/rest/v1/rw_bookshelf?select=library');current.forEach(x=>chosen.add(x.library));await reload();picker();return
    }
    pending.forEach(b=>chosen.add(b.id));await refreshHome()
   },'primary');add.disabled=!pending.length;
   if(units.length>=3){
    const panel=seriesPanel(list,title,units.length,filters,'add:'+title)
    panel.style.padding='0 14px 14px'
    const ordered=units.slice().sort((a,b)=>a.title.localeCompare(b.title,'zh-CN',{numeric:true}))
    for(const unit of ordered)panel.append(E('p',unit.title))
    panel.append(add);continue
   }
   const details=E('details');details.append(E('summary',shortBookTitle({...units[0],title,word_count:units.reduce((n,b)=>n+b.word_count,0)})),E('p',units.map(bookDescription).join(' · ')),E('p',units.reduce((n,b)=>n+b.word_count,0)+' 个条目'),add);box.append(details);list.append(box)
  }}});
 }
 if(pickTest)testPicker();else home()
}
