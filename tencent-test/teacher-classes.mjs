import {shortBookTitle} from './book-label.mjs?v=exam-pack-1213';
import {studentPortal,openStudentPreview} from './test-students.mjs?v=media-volume-1213';
const E=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
const num=x=>Math.max(0,Number(x)||0), title=b=>shortBookTitle(b).replace('词汇手册','');
const modes={reading:'英译中',writing:'中译英',learning:'词义＋发音',transform:'词形变换'};
const rank=b=>/基础突破/.test(b.title)?1:/进阶提升/.test(b.title)?2:/高分冲刺/.test(b.title)?3:4;
function button(label,action,cls='tc-outline'){const b=E('button',label,cls);b.type='button';b.onclick=action;return b}
function table(headers,widths){const wrap=E('div',null,'tc-table-wrap'),t=E('table',null,'tc-table'),cols=E('colgroup'),tr=E('tr'),head=E('thead'),body=E('tbody');widths.forEach(w=>{const c=E('col');c.style.width=w;cols.append(c)});headers.forEach(h=>{const th=E('th',h);th.scope='col';tr.append(th)});head.append(tr);t.append(cols,head,body);wrap.append(t);return {wrap,body}}
function cell(tr,value,cls){const c=E('td',null,cls);if(value instanceof Node)c.append(value);else c.textContent=value??'';tr.append(c);return c}
function empty(body,cols,text){const tr=E('tr'),c=cell(tr,text,'tc-empty');c.colSpan=cols;body.append(tr)}
function modal(headline){const d=E('dialog',null,'tc-dialog'),header=E('div',null,'tc-head'),h=E('h2',headline),content=E('div',null,'tc-detail'),msg=E('p',null,'tc-message');msg.setAttribute('role','status');header.append(h,button('关闭',()=>d.close()));d.append(header,msg,content);d.setAttribute('aria-label',headline);document.body.append(d);d.onclose=()=>d.remove();d.showModal();return {d,h,content,msg}}
function request(api,action,params={}){return api('/rest/v1/rpc/rw_teacher_class_students','POST',{p_action:action,...params})}
function info(n,text,cls){const b=E('div',null,cls);b.append(E('b',String(n)),E('small',text));return b}
function message(box,e,retry){box.replaceChildren(E('p','读取失败：'+e.message,'tc-message'),button('重试',retry))}
export function teacherClasses({api,liveApi=api,container,groups,members,initial=null,onSync,onMove,onReset,onHistory,onLegacy,notice}){
 const root=E('div',null,'tc-root'),top=E('div',null,'tc-top'),actions=E('div',null,'tc-top-actions'),page=E('div');root.append(top,page);container.append(root);
 let selected=initial,revision=0;
 top.append(E('h2','班级与学生'),actions);
 async function openCRM(group,uid){
  const cohorts=groups.filter(g=>members(g).some(m=>!m.is_test&&!m.pause_id))
  const back=()=>{top.style.display='';selected?roster(selected):home()}
  const requestId=++revision
  top.style.display='none'
  const mount=E('div'),info=E('p','正在读取学生档案…','tc-message')
  page.replaceChildren(info,mount)
  try{
   if(!cohorts.length)throw Error('暂无在读学生')
   const {teacherCRM}=await import('./teacher-crm.mjs?v=gradegrid1')
   if(!mount.isConnected||revision!==requestId)return
   await teacherCRM(liveApi,mount,cohorts,cohorts.includes(group)?group:cohorts[0],uid,back)
   info.remove()
  }catch(err){
   if(revision===requestId)page.replaceChildren(button('‹ 返回',back),E('p',err.message,'tc-message'),button('重试',()=>openCRM(group,uid)))
  }
 }
 actions.append(button('学生档案',()=>openCRM(selected)),button('学生端',()=>studentPortal(api)),button('＋ 添加学生',()=>add(),'tc-primary'));
 function home(){revision++;selected=null;page.replaceChildren();const h=E('div',null,'tc-between');h.append(E('h3','我的班级'),E('small',groups.length+' 个班级 · '+groups.reduce((s,g)=>s+members(g).length,0)+' 名学生'));page.append(h);
 const grid=E('div',null,'tc-grid');for(const g of groups){const b=button('',()=>roster(g),'tc-class'),label=E('span',null,'tc-class-label'),people=E('span',null,'tc-class-people');people.append(E('b',members(g).length),E('span','名学生'));label.append(E('strong',g),people);b.append(label,E('span','›','tc-chevron'));grid.append(b)}page.append(grid);records()}
 const enrollment=(p_action='list',s)=>api('/rest/v1/rpc/rw_enrollment','POST',
  s?{p_action,p_student:s.user_id,p_pause:s.pause_id||null}:{p_action});
 const headings={paused:'停课学生',archived:'历史学生档案'};
 function records(status=null){
  const box=E('div',null,'tc-records'),rev=revision;
  page.append(box);
  async function load(){
   box.replaceChildren(E('small','正在读取学生档案…'));
   try{
    const rows=await enrollment();
    if(rev!==revision||!root.isConnected)return;
    if(!Array.isArray(rows))throw Error('学生档案暂时不可用');
    box.replaceChildren();
    if(!status){
     const grid=E('div',null,'tc-record-grid');
     for(const [key,label] of Object.entries(headings)){
      const b=button('',()=>showRecords(key),'tc-record '+key);
      b.append(E('strong',label),E('span',rows.filter(x=>x.status===key).length+' 人  ›'));
      grid.append(b);
     }
     box.append(grid);return;
    }
    const filtered=rows.filter(x=>x.status===status),h=E('div',null,'tc-between');
    h.append(E('h3',headings[status]),E('small',filtered.length+' 人'));
    box.append(h,E('p',status==='paused'?'停课满一个月自动归档，保留背词权限。':'原账号仍可背词，学习记录继续保存。','tc-hint'));
    if(!filtered.length)box.append(E('p','暂无'+headings[status],'tc-empty'));
    for(const s of filtered){
     const row=E('div',null,'tc-record-row'),person=button('',()=>student(s),'tc-person');
     person.append(E('strong',s.display_name+'  ›'),E('small','原班级  '+(s.cohort||'待分班')),
      E('small',s.paused_on+' 停课 · '+s.archive_on+(status==='paused'?' 自动归档':' 已归档')));
     row.append(person,button('恢复上课',()=>changeStatus(s)));box.append(row);
    }
   }catch(e){if(rev===revision)message(box,e,load)}
  }
  load();
 }
 function showRecords(status){
  revision++;selected=null;page.replaceChildren(button('‹ 全部班级',home,'tc-link'));records(status);
 }
 function changeStatus(s,detail){
  const resume=!!s.pause_id,label=resume?'恢复上课':'暂停上课';
  const {d,content,msg}=modal(label+' · '+s.display_name);
  const action=button('确认'+label,async()=>{
   action.disabled=true;msg.textContent='正在保存…';
   try{await enrollment(resume?'resume':'pause',s)}
   catch(e){msg.textContent=e.message;action.disabled=false;return}
   d.close();detail?.close();
   notice.textContent=s.display_name+(resume?' 已恢复上课。':' 已转入停课学生。');
   try{await onSync();if(root.isConnected)home()}
   catch(e){notice.textContent+=' 数据已保存，请刷新名单。'}
  },'tc-primary');
  content.append(E('p',resume?'恢复到'+(s.cohort||'待分班')+'并重新计入班级打卡统计。':
   '移出在课名单和打卡统计。停课满一个月仍未复课，自动转入历史学生档案。'),
   E('p','学生可继续使用原账号背单词，学习记录保留。','tc-hint'),action);
 }

 async function roster(g){const rev=++revision;selected=g;page.replaceChildren(button('‹ 全部班级',home,'tc-link'));const h=E('div',null,'tc-between'),count=E('small',members(g).length+' 名学生');h.append(E('h3',g),count,button('全班学情',()=>openCRM(g)));page.append(h);const box=E('section',null,'tc-section');page.append(box);
 const search=E('input');search.type='search';search.placeholder='搜索学生姓名 / 学号';search.setAttribute('aria-label','搜索学生');box.append(search);const status=E('p','正在读取班级记录…','tc-message');box.append(status);
 const {wrap,body}=table(['学生','累计过关','生词数','详情'],['43%','22%','19%','16%']);box.append(wrap);let students=[];
 function draw(){body.replaceChildren();const q=search.value.trim().toLowerCase(),filtered=students.filter(s=>(s.display_name+' '+(s.account||'')).toLowerCase().includes(q));for(const s of filtered){const tr=E('tr'),person=button('',()=>student(s),'tc-person');person.append(E('strong',s.display_name),E('small',s.account||'—'));cell(tr,person);cell(tr,num(s.passed),'tc-num tc-green');cell(tr,num(s.unknown),'tc-num tc-red');cell(tr,button('查看 ›',()=>student(s),'tc-enter'));body.append(tr)}if(!filtered.length)empty(body,4,'暂无匹配学生')}
 search.oninput=draw;
 async function load(){status.textContent='正在读取班级记录…';try{const rows=await request(api,'roster',{p_cohort:g});if(!root.isConnected||rev!==revision)return;students=rows;count.textContent=rows.length+' 名学生';status.textContent='';draw()}catch(e){if(root.isConnected&&rev===revision){status.replaceChildren(E('span','读取失败：'+e.message),button('重试',load));body.replaceChildren()}}}
 await load();
 }
 async function add(){const {d,msg,content}=modal('添加学生'),f=E('form',null,'tc-form');content.append(f);
 function field(label,control){const l=E('label',label);l.append(control);f.append(l);return control}
 const account=field('学号 / 登录账号',E('input'));account.name='number';account.required=true;account.placeholder='例如：zhangsan';account.pattern='[a-z0-9_\\-]{1,24}';account.autocapitalize='none';account.autocomplete='off';
 const name=field('学生昵称',E('input'));name.name='name';name.required=true;name.maxLength=30;
 const pass=field('初始密码',E('input'));pass.name='password';pass.type='password';pass.required=true;pass.minLength=6;pass.maxLength=72;pass.defaultValue='12345678';pass.autocomplete='new-password';
 const cohort=field('所属班级',E('select'));cohort.name='cohort';cohort.required=true;for(const g of groups.filter(x=>x!=='待分班')){const o=E('option',g);o.value=g;cohort.append(o)}if(selected&&cohort.querySelector('option[value="'+CSS.escape(selected)+'"]'))cohort.value=selected;
 f.append(E('small','首次登录后须修改初始密码并设置密保。'));const save=E('button','创建学生账号','tc-primary');save.type='submit';f.append(save);
 f.onsubmit=async e=>{e.preventDefault();save.disabled=true;msg.textContent='正在创建…';const payload=Object.fromEntries(new FormData(f));payload.name=payload.name.trim();payload.number=payload.number.trim();try{await api('/functions/v1/rw-create-student','POST',payload);f.reset();d.close();notice.textContent='学生账号已创建。';try{await onSync();if(root.isConnected){if(selected)await roster(selected);else home()}}catch(e){notice.textContent='账号已创建，但列表刷新失败，请重新打开班级。'}}catch(e){msg.textContent=e.message;save.disabled=false}}
 }
 function student(s){const {d,content,msg}=modal(s.display_name+' · 学生详情');let tab='pass',pageIndex=0,version=0,books=null;
 const card=E('div',null,'tc-info'),person=E('div');person.append(E('strong',s.display_name),E('small',(s.cohort||'待分班')+' · '+(headings[s.status]||s.account||'—')));card.append(person);if(!s.pause_id)card.append(info(num(s.passed),'累计过关词条','tc-big'));content.append(card);
 const tools=E('div',null,'tc-student-tools');tools.append(button('查看该学生的学生端',async()=>{try{await openStudentPreview(api,{id:s.user_id,name:s.display_name},'real')}catch(e){msg.textContent=e.message}}),button('任务记录',()=>onHistory(s)));if(!s.pause_id)tools.append(button('个人档案',()=>{d.close();openCRM(selected,s.user_id)}));content.append(tools);
 const tabs=E('div',null,'tc-tabs'),panel=E('div');content.append(tabs,panel);
 const extra=E('details',null,'tc-manage');extra.append(E('summary','更多管理'));
 if(!s.pause_id)extra.append(button('调整班级',()=>{d.close();onMove(s)}));
 extra.append(button('重置密码为 12345678',async e=>{const b=e.currentTarget;b.disabled=true;try{await onReset(s);msg.textContent=s.display_name+' 的密码已重置为 12345678，下次登录须修改密码。'}catch(e){msg.textContent=e.message}finally{b.disabled=false}}));
 if(!s.pause_id)extra.append(button('学习与作答明细',()=>{d.close();onLegacy(s)}));
 extra.append(button(s.pause_id?'恢复上课':'暂停上课',()=>changeStatus(s,d)));content.append(extra);
 for(const [id,label] of [['pass','课堂过关记录'],['words','词书生词']]){const b=button(label,()=>{tab=id;draw()},'tc-tab');b.dataset.tab=id;tabs.append(b)}
 async function draw(){const v=++version;for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.tab===tab));panel.replaceChildren(E('p','正在读取…','tc-message'));const valid=()=>d.open&&version===v;
 try{if(tab==='pass'){const data=await request(api,'passes',{p_student:s.user_id,p_page:pageIndex});if(!valid())return;panel.replaceChildren();const head=E('div',null,'tc-between');head.append(E('strong','全部过关记录'),E('small',data.record_count+' 条'));panel.append(head);
 const {wrap,body}=table(['日期','词书 / 范围','方式','过关词数'],['19%','36%','25%','20%']);for(const r of data.records){const tr=E('tr'),b=E('div');b.append(E('strong',r.title),E('small',r.first===r.last?'第 '+r.first+' 词':r.count===r.last-r.first+1?'第 '+r.first+'–'+r.last+' 词':'第 '+r.first+'–'+r.last+' 词内'));cell(tr,r.passed_on||'—');cell(tr,b);const mode=E('div',modes[r.mode]||r.mode);if(r.source==='teacher')mode.append(E('small','教师认定'));cell(tr,mode);cell(tr,num(r.count),'tc-num tc-green');body.append(tr)}if(!data.records.length)empty(body,4,'暂无课堂过关记录');panel.append(wrap);const max=Math.max(1,Math.ceil(num(data.record_count)/20)),pager=E('div',null,'tc-pager'),prev=button('上一页',()=>{pageIndex--;draw()}),next=button('下一页',()=>{pageIndex++;draw()});prev.disabled=pageIndex===0;next.disabled=pageIndex+1>=max;pager.append(prev,E('small',(pageIndex+1)+'/'+max+' 页'),next);if(max>1)panel.append(pager);panel.append(E('small','按过关日期、词书、方式与来源汇总；累计词条数去重。','tc-muted'));
 }else{books=await request(api,'books',{p_student:s.user_id});if(!valid())return;renderBooks()}
 }catch(e){if(valid())message(panel,e,draw)}}
 function renderBooks(){panel.replaceChildren();const header=E('div',null,'tc-between'),download=button('全部生词单',()=>exportWords(books,download));download.disabled=!books.some(b=>num(b.unknown)>0);header.append(E('strong','各词书筛词情况'),download);panel.append(header);const {wrap,body}=table(['词书 / 已筛','生词','生词率','详情'],['46%','18%','20%','16%']);for(const b of books){const tr=E('tr'),known=num(b.known),unknown=num(b.unknown),done=known+unknown,pending=Math.max(0,num(b.word_count)-done),label=button('',()=>wordDetail(b),'tc-person');label.append(E('strong',title(b)),E('small','已筛 '+done+'/'+b.word_count),E('small','熟悉 '+known+' · 待筛 '+pending));cell(tr,label);cell(tr,unknown,'tc-num tc-red');cell(tr,done?(100*unknown/done).toFixed(1)+'%':'—','tc-num');cell(tr,button('查看 ›',()=>wordDetail(b),'tc-enter'));body.append(tr)}if(!books.length)empty(body,4,'暂无词书筛选记录');panel.append(wrap)}
 async function exportWords(list,control){control.disabled=true;msg.textContent='正在生成生词单…';try{const groups=[];for(const b of [...list].sort((a,b)=>rank(a)-rank(b)||a.title.localeCompare(b.title,'zh-CN'))){if(!num(b.unknown))continue;const data=await request(api,'words',{p_student:s.user_id,p_library:b.id});const words=data.words.filter(w=>w.status==='不熟悉');if(words.length)groups.push({title:title(b),words})}if(!groups.length){msg.textContent='暂无已筛出的生词';return}const {saveSheet}=await import('./screening-word.mjs?v=print11');const count=list.length===1?await saveSheet(s.display_name,groups[0].title,groups[0].words):await saveSheet(s.display_name,'全部',[],groups);msg.textContent=count?'生词单已生成。':'已取消'}catch(e){msg.textContent='下载失败：'+e.message}finally{control.disabled=false}}
 async function wordDetail(book){const v=++version;panel.replaceChildren(button('‹ 返回词书列表',draw,'tc-link'),E('h3',title(book)),E('p','正在读取…','tc-message'));try{const data=await request(api,'words',{p_student:s.user_id,p_library:book.id});if(!d.open||v!==version)return;panel.replaceChildren(button('‹ 返回词书列表',draw,'tc-link'),E('h3',title(book)));const all=data.words,unknown=all.filter(w=>w.status==='不熟悉'),known=all.filter(w=>w.status==='熟悉'),pending=all.length-unknown.length-known.length;panel.append(E('div','已筛 '+(unknown.length+known.length)+'/'+all.length+' · 熟悉 '+known.length+' · 生词 '+unknown.length+' · 待筛 '+pending,'tc-summary'));const actions=E('div',null,'tc-between'),download=button('下载生词单',()=>exportWords([{...book,unknown:unknown.length}],download));download.disabled=!unknown.length;actions.append(E('strong','词汇明细'),download);panel.append(actions);const choices=E('div',null,'tc-tabs'),wordsHost=E('div');panel.append(choices,wordsHost);function show(key){for(const b of choices.children)b.setAttribute('aria-pressed',String(b.dataset.key===key));const {wrap,body}=table(['序号','英文 / 音标','词性 · 中文'],['14%','43%','43%']);for(const w of all.filter(w=>key==='已筛选'?w.status!=='待筛选':w.status===key)){const tr=E('tr'),term=E('div');term.append(E('strong',w.en));if(w.phonetic)term.append(E('small',w.phonetic));cell(tr,w.n);cell(tr,term);cell(tr,[w.pos,w.zh].filter(Boolean).join(' '));body.append(tr)}if(!body.children.length)empty(body,3,'暂无'+key+'词条');wordsHost.replaceChildren(wrap)}for(const [key,n] of [['不熟悉',unknown.length],['已筛选',all.length-pending],['待筛选',pending]]){const b=button(key+' '+n,()=>show(key),'tc-tab');b.dataset.key=key;choices.append(b)}show('不熟悉')}catch(e){if(d.open&&v===version)message(panel,e,()=>wordDetail(book))}}
 draw();}
 if(initial)roster(initial);else home();
}
