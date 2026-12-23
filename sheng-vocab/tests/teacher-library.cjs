const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 try{
 const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),errors=[];p.setDefaultTimeout(4000);
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('http://localhost/**',r=>{
  const file=new URL(r.request().url()).pathname.slice(1),ext=file.split('.').pop();
  if(!file)return r.fulfill({contentType:'text/html',body:fs.readFileSync('app.html','utf8').split('<script')[0]});
  return r.fulfill({contentType:({css:'text/css',svg:'image/svg+xml'})[ext]||'text/javascript',body:fs.readFileSync(file)})
 });
 await p.goto('http://localhost/');
 await p.evaluate(async()=>{
  const {teacher}=await import('/teacher.mjs'),{createDataClient}=await import('/data-client.mjs');
  window.calls=[];window.writes=[];const libs=['七年级完形','八年级阅读','九年级写作','基础突破词汇手册512','四大基础时态','七上期中'].map((title,i)=>({title,id:'b'+i,category:i===2?'writing':'reading',book:i===5?'七年级｜完型填空｜七中真题预习资料包':'',word_count:12,updated_at:'v1'}));
  const api=createDataClient(async(path,method="GET",payload)=>{
   calls.push(path);
   if(path.endsWith('rw_assign_screening')){window.pick=payload;return {created:1,restarted:0,skipped:0}}
   if(path.endsWith('rw_dashboard'))return {members:[{user_id:'abc',display_name:'学生甲',cohort:'七年级青云班'},{user_id:'def',display_name:'学生乙',cohort:'七年级青云班'},{user_id:'ghi',display_name:'学生丙',cohort:'七年级强化班'}],checked:[],answers:[],learned:[]};
   if(path.endsWith('rw_teacher_weekly'))return {students:[],week:'2026-12-07',end:'2026-12-13',today:'2026-12-13'};
   if(path.endsWith('rw_library_catalog'))return libs;
   if(path.endsWith('rw_search_library'))return payload.p_query==='finally'?[{id:'b3',position_in_book:12,en:'finally',zh:'终于'}]:[];
   if(method==='GET'&&path.includes('/rw_libraries?'))return [{words:Array.from({length:12},(_,idx)=>({en:idx===11?'finally':'word'+idx,zh:'释义',phonetic:'/a/',pos:'n.',kind:'word'}))}];
   if(path.includes('/rw_libraries')||/rw_(pinned|weekly)$/.test(path)){writes.push(payload);return [{id:'b3'}]}
   if(path.endsWith('rw_classroom'))return {goals:[{id:'goal',library:'b3',cohort:'七年级青云班',start:2,end:8}]};
   return [];
  },'demo');await teacher(api,()=>{},null,'demo')
 });
 const btn=name=>p.getByRole('button',{name,exact:true}),close=()=>btn('关闭').click();
 await btn('我的词库').click();assert.equal(await p.locator('nav button').count(),4);assert.equal(await btn('单词书').count(),0);
 assert.equal(await p.locator('.sl-folder').count(),4);assert.equal(await p.locator('.sl-book').count(),3);
 assert.equal(await p.evaluate(()=>calls.filter(x=>x.includes('rw_libraries?')).length),0);
 const noOverflow=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&[...document.querySelectorAll('.sl-folder,.sl-book,dialog[open]')].every(n=>n.scrollWidth<=n.clientWidth+1)));
 for(const width of [320,390,768,1280]){await p.setViewportSize({width,height:800});await noOverflow()}
 await p.setViewportSize({width:320,height:620});
 await p.locator('.sl-folder').first().click();await btn('完形').click();await p.getByText('七中真题预习资料包').waitFor();await btn('七年级').click();
 await p.locator('.sl-folder').last().click();await btn('语法').click();assert.equal(await p.locator('.sl-book').count(),1);
 await btn('通用类').click();await p.getByRole('searchbox').fill('finally');await p.locator('.sl-book').first().click();
 await p.locator('.sl-match').waitFor();assert.equal(await p.locator('.sl-match td').first().textContent(),'12');await noOverflow();
 await btn('上一页').click();assert.equal(await p.locator('td').first().innerText(),'1');await btn('编辑词书').click();
 await p.getByLabel('词书名称').fill('新名称');await btn('预览修改').click();await btn('确认保存').click();
 await p.locator('dialog').waitFor({state:'hidden'});assert.equal(await p.evaluate(()=>writes[0].words),undefined);
 await btn('我的词库').click();await p.getByText('最近打开').waitFor();await p.locator('.sl-book').first().click();
 await btn('布置任务').click();
 const group=p.getByRole('combobox',{name:'班级',exact:true});
 await group.selectOption({label:'七年级青云班'});await btn('指定学生').click();
 await btn('学生甲').click();await btn('学生乙').click();await noOverflow();
 await group.selectOption({label:'七年级强化班'});await btn('预览任务').click();await p.getByText('请勾选本班学生').waitFor();
 await group.selectOption({label:'七年级青云班'});await btn('学生乙').click();await btn('预览任务').click();await btn('调整任务').click();
 assert.equal(await p.locator('.sl-roster [aria-pressed=true]').textContent(),'学生乙');
 await btn('预览任务').click();await btn('确认发布').click();await p.getByText('筛选任务 · 固定置顶').waitFor();
 assert.deepEqual(await p.evaluate(()=>window.pick.p_students),['def']);await close();await p.locator('.sl-book').first().click();
 for(const type of ['生词筛选','单词测试','词汇学习','巩固复习']){
  await btn('布置任务').click();await p.getByRole('combobox',{name:'班级',exact:true}).selectOption({label:'七年级青云班'});await p.getByLabel('任务类型').selectOption({label:type});
  await btn('预览任务').click();await btn('确认发布').click();await p.getByText('任务已发布').waitFor();await close();await p.locator('.sl-book').first().click()
 }
 const writes=await p.evaluate(()=>writes);assert.equal(writes[1].p_payload.library,'b3');assert.equal(writes[1].p_payload.kind,'screening');assert.equal(writes[2].p_action,'publish_test');assert.equal(writes[3].p_payload.goal,'goal');assert.equal(writes[4].p_payload.kind,'review');
 await close();await btn('新建词库').click();await p.getByLabel('词书名称').fill('样例');await p.getByLabel('用途').selectOption('写作');await p.getByLabel('批量录入').fill('apple\tn.\t苹果\tAn apple.\nlook for\t寻找');
 await btn('预览导入').click();await btn('确认导入').click();await p.locator('dialog').waitFor({state:'hidden'});
 const added=await p.evaluate(()=>writes.at(-1));assert.equal(added.category,'writing');assert.equal(added.words.length,2);assert.equal(added.book,'七年级｜写作');
 await p.locator('nav button').first().click();await p.locator('.to-title').click();await btn('＋ 布置任务').click();await p.getByLabel('任务名称').waitFor();assert.deepEqual(errors,[]);
 console.log('PASS four tabs, responsive folders, search & hit pagination, metadata-safe edit, import and all four publication payloads (mock only)');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});

