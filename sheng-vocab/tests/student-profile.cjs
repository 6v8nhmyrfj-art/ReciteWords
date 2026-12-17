// Run against the static Tencent build. All authentication and data requests are fixtures.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const url=process.argv[2]||'http://127.0.0.1:18964/';
const day=new Date().toISOString().slice(0,10),stamp=new Date().toISOString();
const books=['基础突破512','进阶提升243','高分冲刺178'].map((title,i)=>({
 id:String(i+1),title,category:'reading',word_count:[512,243,178][i],known:30,unknown:12,pending:0,history:[],
 summary:{tested:12,total:512,coverage:3,correct:9,delayed:4}
}));
const learner='11111111-1111-4111-8111-111111111111';
const card={en:'through',zh:'穿过',pos:'prep.',at:stamp,activity:'生词复习',ok:true,book:'基础突破512',bookId:'1'};
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 for(const [width,height,preview] of [[390,844,false],[320,568,false],[768,1024,true]]){
 const p=await browser.newPage({viewport:{width,height},timezoneId:'Asia/Shanghai'});
 const errors=[];p.setDefaultTimeout(20000);p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(({preview})=>{
  (preview?sessionStorage:localStorage).setItem((preview?'rw-student-view:':'rw-cloud-session-v2:')+'tencent-test-20261127',JSON.stringify({access_token:'fixture'}))
 },{preview});
 await p.route('**/*',async r=>{
  const q=r.request(),u=new URL(q.url());if(u.origin===new URL(url).origin)return r.continue();
  let key=u.pathname.split('/').pop(),data=q.postDataJSON()||{},result=[];
  if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET, POST'}});
  if(key==='rw_student_view'){key=data.p_path.split('/').pop();data=data.p_body||{}}
  switch(key){
   case 'grant':result={grant:'fixture'};break;
   case 'user':result={id:learner};break;
   case 'rw_members':result=[{role:'student',password_changed:true,cohort:'七年级青云班',display_name:'林同学'}];break;
   case 'rw_student_security':if(data.p_action!=='status')errors.push('unexpected write');result={configured:true};break;
   case 'rw_learning_profile':
    if(preview&&data.p_student!==learner)errors.push('preview not scoped');
    result=data.p_view==='summary'?{today:86,streak:6,days:90,week:78,month:364,year:1213,wrong:13,unknown:36,recent:day,lastClass:stamp}:
     data.p_view==='counts'?{wrong:13}:data.p_view==='recent'?Array(12).fill(card):[card];break;
   case 'rw_class_progress':result={total:0,reading:0,writing:0,books:[],records:[],record_count:0};break;
   case 'rw_weekly':result={week:day,today:day,items:[],targets:[]};break;
   case 'rw_pinned':result={tasks:[]};break;
   case 'rw_form_cards':result=data.p?.history?[{date:day,id:'t',title:'本周练习'}]:[];break;
   case 'rw_self_vocab':case 'rw_mastery_books':case 'rw_library_catalog':result=books;break;
   case 'rw_review_cards':result=[{word:'begin',meaning:'开始'}];break;
   case 'rw_group_tests':case 'rw_book_tests':case 'rw_known_checks':case 'rw_bookshelf':break;
   default:errors.push('unhandled '+key)
  }
  return r.fulfill({json:result,headers:{'access-control-allow-origin':'*'}})
 });
 const click=t=>p.locator('button:visible').filter({hasText:t}).first().click(),nav=t=>p.locator('body>nav button').filter({hasText:t}).click(),wait=t=>p.locator(t).first().waitFor(),close=()=>p.locator('dialog[open] .sh-head button').click();
 async function shot(n){
  await p.waitForTimeout(180);
  const w=await p.evaluate(()=>document.documentElement.scrollWidth);assert(w<=width,'overflow '+n+' '+w);
  if(process.env.SNAP)await p.screenshot({path:'/tmp/profile-'+width+'-'+n+'.png'});
  assert.equal(await p.locator('main h1').count(),0)
 }
 try{
  await p.goto(url+(preview?'?studentView='+learner:''));
  await p.locator('.wk-root button').filter({hasText:'历史完成记录'}).waitFor();
  await p.waitForFunction(()=>document.getElementById('weekly-css')?.sheet!=null&&Array.from(document.querySelectorAll('link[rel=stylesheet]')).every(x=>x.sheet));
  const orig=await p.locator('main').innerText();
  await nav('我的');await wait('.sh-today');await shot('me');
  assert.equal(await p.locator('.sh-today b').innerText(),'86');
  assert.deepEqual(await p.locator('.sh-values b').allTextContents(),['78','364','1213']);
  for(const t of ['今日已过关','本周积累','本月积累','本年积累','我的生词本','我的错词本']){
    await click(t);await wait('dialog .sh-pair');await close()
  }
  await click('课堂过关记录');await wait('dialog details');await close();
  await click('最近学习');await wait('.sh-pages');await click('下一页');await wait('dialog .sh-pair');assert.equal(await p.locator('dialog .sh-pair').count(),2);await close();
  await click('已完成任务');await wait('dialog .sh-pair');await close();
  await click('下载学习资料');const down=p.waitForEvent('download');await click('本周生词表');assert.match((await down).suggestedFilename(),/docx$/);await close();
  await click('账号与安全');
  if(!preview){await click('修改密码和密保');await wait('dialog input[name=current_password]')}
  else assert.equal(await p.locator('dialog form').count(),0);
  await close();
  if(!preview){await click('退出登录');await click('取消')}
  await nav('自主学习');await wait('.sh-banner');await shot('learn');await click('筛选 ▾');await wait('.bf-bar');await click('收起 ▴');await click('添加单词书');await wait('main h1');await click('返回书架');await wait('.sh-banner');
  await nav('测单词');await wait('.sh-banner');await shot('quiz');await click('生词自测');await wait('.vd-choose');await click('返回测单词');
  await wait('.book-compact');await p.locator('.book-compact').first().click();await wait('main .card');await click('返回词书');
  await nav('班级任务');await p.locator('.wk-root button').filter({hasText:'历史完成记录'}).waitFor();assert.equal(await p.locator('main').innerText(),orig);assert.equal(await p.locator('.sh-mode,.sh-dock').count(),0);
  assert.deepEqual(errors,[]);console.log('OK',width,height,preview?'teacher preview':'student')
 }catch(e){console.log(errors,await p.locator('body').innerText().then(x=>x.slice(0,400)));throw e}
 await p.close()
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
