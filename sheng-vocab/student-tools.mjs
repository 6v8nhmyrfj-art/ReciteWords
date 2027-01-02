import {screen,icon,bioMarkup,line,menu,panel,pages,wordList,readProfile,recordsPanel} from './student-mobile.mjs?v=profile-1217';
import {audible} from './reading-audio.mjs?v=media-volume-1213';
import {partOfSpeech} from './word-context.mjs?v=books-periods-20261106';
import {securityFields} from './account-security.mjs?v=profile-1217';
const day=value=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(value?new Date(value):new Date());
function shortDate(value){const [,m,d]=day(value).split('-');return Number(m)+' 月 '+Number(d)+' 日'}
function monday(){
 const date=new Date(day()+'T00:00:00Z');date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);return date.toISOString().slice(0,10)
}
function corrections(rows,E){
 const box=E('div'),missed=rows.filter(a=>!a.correct);
 box.append(E('p',missed.length?'需复习':'本轮词汇全对'));
 for(const a of missed)box.append(audible(a.word),E('small',partOfSpeech({en:a.word,zh:a.meaning,pos:a.pos})));
 return box
}
function score(rows){return [...new Set(rows.map(x=>x.type))].map(type=>{const a=rows.filter(x=>x.type===type);return type+' '+a.filter(x=>x.correct).length+' / '+a.length}).join('　·　')}

export async function profile({exam,app,E,button,api,member,due,logout,active,review,classRecords,books}){
 const completed=()=>api('/rest/v1/rpc/rw_form_cards','POST',{p_action:'list',p:{history:'completed'}});
 const s=await readProfile(api,'summary');if(!active())return;
 const main=screen(app);main.innerHTML=bioMarkup;
 const get=key=>main.querySelector('.sh-'+key);
 get('name').textContent=member.display_name;get('class').textContent=member.cohort||'学习档案';
 get('today b').textContent=s.today;
 get('today').onclick=()=>wordList(api,'today','今日已过关');
 main.querySelectorAll('.sh-streak b').forEach((n,i)=>n.textContent=i?s.days:s.streak);
 const metrics=E('div',null,'sh-paper sh-metrics'),head=E('div',null,'sh-between'),values=E('div',null,'sh-values');
 head.append(E('h2','生词积累'),E('small','仅计首次掌握的生词'));
 for(const [key,label] of [['week','本周积累'],['month','本月积累'],['year','本年积累']]){
  const b=button('',()=>wordList(api,key,label),''),txt=E('small',label);
  txt.insertAdjacentHTML('beforeend',icon('right',12));b.append(E('b',s[key]),txt);values.append(b)
 }
 metrics.append(head,values);
 const done=line(button,'list','已完成任务','',showCompleted,'violet');
 let rows;
 const week=monday();
 function update(data){
  rows=[...new Map(data.map(t=>[t.id||[t.kind,t.date,t.title].join(':'),t])).values()].sort((a,b)=>b.date.localeCompare(a.date));
  done.querySelector('small').textContent='本周 '+rows.filter(t=>t.date>=week&&t.date<=day()).length+' 项';
  return rows
 }
 const pending=completed().then(update).catch(()=>null);
 const leave=button(api.readOnly?'返回教师端':'退出登录',()=>{
  if(api.readOnly)return logout();
  const {body,d}=panel('退出登录');
  body.append(E('p','确认退出当前账号？'),button('取消',()=>d.close()),button('确认退出',async()=>{
   try{await api.flushPending?.();d.close();logout()}catch{body.querySelector('p').textContent='有待保存的作答，请联网后再试。'}
  },'primary'))
 },'sh-logout');leave.insertAdjacentHTML('afterbegin',icon('exit',16));
 main.append(metrics,
  menu(line(button,'book','真题生词单','本机记录',()=>exam(true)),line(button,'book','我的生词本',s.unknown+' 词',()=>wordList(api,'unknown','我的生词本')),
   line(button,'errors','我的错词本',s.wrong+' 词',()=>wordList(api,'wrong','我的错词本'),'red'),
   line(button,'repeat','待巩固词汇',due.length+' 词',review,'gold')),
  menu(line(button,'target','课堂过关记录',s.lastClass?'上次 '+shortDate(s.lastClass):'',classRecords,'green'),
   line(button,'clock','最近学习',s.recent?(s.recent===day()?'今天':shortDate(s.recent)):'',recent),done),
  menu(line(button,'download','下载学习资料','',materials),line(button,'shield','账号与安全','',security,'slate')),leave);
 function showCompleted(){
  return recordsPanel('已完成任务',async(body,d)=>{
   const items=rows||await pending||update(await completed());if(!d.open)return;
   const controls=E('div'),list=E('div'),legacy=E('div');
   body.replaceChildren(controls,list,legacy);
   function draw(onlyWeek){
    controls.replaceChildren(...['本周','全部'].map((name,i)=>{
     const b=button(name,()=>draw(!i));b.setAttribute('aria-pressed',String(!i===onlyWeek));return b
    }));
    list.replaceChildren();
    pages(list,items.filter(t=>!onlyWeek||(t.date>=week&&t.date<=day())),t=>{
     const row=E('div',null,'sh-pair');row.append(E('span',t.title||(t.kind==='oral'?'生词口答':'班级任务')),E('small',t.date));return row
    },'暂无已完成的任务');
    legacy.hidden=onlyWeek
   }
   draw(true);
   legacy.append(button('早期打卡记录',()=>recordsPanel('早期打卡记录',async(list,d)=>{
    list.replaceChildren();let offset=0;
    const more=button('查看更多',load);
    async function load(){
     const data=await api('/rest/v1/rpc/rw_completed_tasks','POST',{p_limit:30,p_offset:offset});if(!d.open)return;
     more.remove();for(const task of data)list.append(E('p',task.learned_on+'　'+task.title));
     offset+=data.length;if(data.length===30)list.append(more);
     if(!offset)list.append(E('p','暂无早期记录'))
    }
    await load()
   })))
  })
 }
 function recent(){
  return recordsPanel('最近学习',async(body,d)=>{
   const [answers,bookTests,groupTests]=await Promise.all([
    readProfile(api,'recent'),
    api('/rest/v1/rw_book_tests?select=title,answers,sentence,at&order=at.desc&limit=30'),
    api('/rest/v1/rw_group_tests?select=title,answers,correct,at&order=at.desc&limit=30')
   ]);if(!d.open)return;
 const tests=[...bookTests,...groupTests.map(t=>({...t,title:t.title+' · '+t.answers.length+'题组测',answers:t.answers.map(a=>({...a,type:'填空'})),sentence:{response:'',reference:'正确率 '+Math.round(100*t.correct/t.answers.length)+'% · '+(t.correct/t.answers.length>=0.9?'已通过':'待重测')}}))];

   const controls=E('div'),list=E('div');body.replaceChildren(controls,list);
   const all=[...answers.map(a=>({...a,category:'背词'})),...tests.map(t=>({...t,category:'测评'}))].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
   function draw(filter){
    controls.replaceChildren(...['全部','背词','测评'].map(name=>{
     const b=button(name,()=>draw(name));b.setAttribute('aria-pressed',String(filter===name));return b
    }));
    list.replaceChildren();
    pages(list,all.filter(x=>filter==='全部'||x.category===filter),x=>{
     if(x.category==='背词'){
      const row=E('div',null,'sh-pair'),left=E('div');
      left.append(audible(x.en,'word'),E('small',shortDate(x.at)+' · '+x.activity));
      row.append(left,E('small',x.ok?'答对':'待巩固'));return row
     }
     const item=E('details');item.append(E('summary',shortDate(x.at)+'　'+x.title+' · '+score(x.answers)),corrections(x.answers,E));
     if(x.sentence?.kind!=='mastery'&&x.sentence?.reference)item.append(E('p',x.sentence.response||''),E('p',x.sentence.reference));
     return item
    })
   }
   draw('全部')
  })
 }
 function materials(){
  const {body,d}=panel('下载学习资料'),status=E('p');status.setAttribute('role','status');
  for(const [key,label] of [['weekly','本周生词表'],['unknown','全部生词表'],['wrong','个人错词表']]){
   body.append(button(label+' · Word',async()=>{
    if(key==='weekly'){const {weeklyPrint}=await import('./weekly-print.mjs?v=print11');return weeklyPrint(api,member.display_name)}
    status.textContent='正在准备…';
    try{
     const [words,{saveSheet}]=await Promise.all([readProfile(api,key),import('./screening-word.mjs?v=print11')]);
     if(!d.open)return;
     if(!words.length){status.textContent='暂无可下载的词汇';return}
     const count=await saveSheet(member.display_name,label,words);
     status.textContent=count?'已生成 '+count+' 词的 Word 文档':'已取消'
    }catch(e){status.textContent=e.message}
   },'sh-full'))
  }
  body.append(button('前往词书打印整本',()=>{d.close();return books()},'sh-full'),status)
 }
 function security(){
  const {body,d}=panel('账号与安全');
  body.append(E('strong',member.display_name),E('p',member.cohort||''));
  if(api.readOnly||member.is_test){body.append(E('p','预览或测试账号不支持在这里修改密码。'));return}
  body.append(E('p','登录密码和密保已设置'),button('修改密码和密保',()=>{
   const form=E('form');body.replaceChildren(form);
   const current=securityFields(form,async(action,payload)=>{
    await api.flushPending?.();
    return api('/rest/v1/rpc/rw_student_security','POST',{p_action:action,p_payload:payload})
   },()=>{d.close();alert('密码和密保已更新，请用新密码登录。');logout()},true);
   current.focus()
  },'primary'))
 }
}
