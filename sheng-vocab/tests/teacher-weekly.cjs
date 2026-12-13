const {chromium}=require('playwright'),assert=require('assert'),fs=require('fs');
(async()=>{
 const {studentWeek}=await import('../teacher-weekly.mjs');
 const sample={items:[{date:'2026-11-23',total:10,done:10}],oral:[{date:'2026-11-23',total:3,done:0}]};
 assert.equal(studentWeek(sample,'2026-11-25').percent,50);
 assert.equal(studentWeek(sample,'2026-11-25').overdue,1);
 assert.equal(studentWeek({items:[{total:10,done:9}],oral:[]},'2026-11-25').percent,0);
 assert.equal(studentWeek({items:[{total:0,done:0,skipped:1},{total:2,done:1},{total:2,done:2}],oral:[]},'2026-11-25').percent,67);
 assert.equal(studentWeek({items:[],oral:[]},'2026-11-25').percent,null);
 assert.equal(studentWeek({items:[{date:'2026-11-28',total:10,done:0}],oral:[]},'2026-11-25').overdue,0);
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 try{
 const p=await browser.newPage({viewport:{width:390,height:844}}),errors=[];p.setDefaultTimeout(4800);p.on('pageerror',e=>errors.push(e.message));
 await p.route('http://localhost/**',r=>{const f=new URL(r.request().url()).pathname.slice(1);return r.fulfill(f?{contentType:f.endsWith('.svg')?'image/svg+xml':f.endsWith('.css')?'text/css':'text/javascript',body:fs.readFileSync(f,'utf8')}:{contentType:'text/html',body:'<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="style.css"><style>'+fs.readFileSync('app.html','utf8').split('<style>')[1].split('</style>')[0]+'</style>'})});
 await p.goto('http://localhost/');
 await p.evaluate(async()=>{
  const {teacher}=await import('/teacher.mjs');window.calls=0;window.checks=['s1','s1','other'];window.ticks=new Map();
  window.setInterval=(fn,ms)=>{if(ms===30000)ticks.set(fn,ms);return fn};
  window.clearInterval=id=>ticks.delete(id);window.refresh=()=>Promise.all([...ticks.keys()].map(f=>f()));window.fail=false;
  window.students=[{id:'s1',name:'测试甲',cohort:'七年级',items:[{date:'2026-11-23',title:'完形词汇',kind:'vocabulary',start:1,end:10,total:10,done:10}],oral:[{date:'2026-11-23',total:3,done:0}]},{id:'s2',name:'测试乙',cohort:'八年级青云班',items:[{date:'2026-11-23',title:'阅读词汇',kind:'review',total:10,done:10}],oral:[{date:'2026-11-23',total:3,done:3}]},{id:'s3',name:'未布置学生',cohort:'测试班',items:[],oral:[]}];
  students.push(...Array.from({length:40},(_,i)=>({id:'extra'+i,name:'同学'+(i+1),cohort:['七年级','八年级青云班','八年级强化班','九年级强化班'][i%4],items:[{date:'2026-11-23',title:'词汇',kind:'vocabulary',total:10,done:i%11}],oral:[]})));
  await teacher(async path=>{if(path.endsWith('rw_today_checkin')){if(!checks)throw Error('offline');return checks}
  if(path.endsWith('rw_task_history'))return [{title:'每日口头抽查',date:'2026-11-23',total:3,done:0}];
  if(path.includes('rw_teacher_weekly')){calls++;if(fail)throw Error('模拟断网');return {week:'2026-11-23',end:'2026-11-29',today:'2026-11-25',students}}if(path.includes('rw_teacher_pinned'))return {students:students.map((s,i)=>({id:s.id,tasks:i===0?[{id:'p1',title:'筛选陌生单词',kind:'screening',total:400,done:260,complete:false}]:i===1?[{id:'p2',title:'筛词',kind:'screening',total:400,done:400,complete:true},{id:'p3',title:'周任务',kind:'weekly',total:3,done:1,complete:false}]:i===3?[{id:'p4',title:'筛词',kind:'screening',total:400,done:400,complete:true},{id:'p5',title:'周任务',kind:'weekly',total:3,done:1,complete:false},{id:'p6',title:'提醒',kind:'note',total:null,done:null,complete:false}]:[]}))};if(path.includes('rw_dashboard'))return {members:students.map(s=>({user_id:s.id,display_name:s.name,cohort:s.cohort})),answers:[],learned:[],checked:[]};return []},()=>{},document.createElement('form'));
 });
 await p.getByRole('button',{name:'测试甲 周任务详情'}).waitFor();
 assert.equal(await p.locator('.to-student').count(),43);
 const toggle=p.locator('.to-title'),tools=p.locator('.to-actions'),nav=p.locator('#teacher-main>nav button').first();
 assert.equal(await p.locator('.stats,.to-metrics,.hero,.tile').count(),0);
 assert.equal(await p.getByText('我的班级',{exact:true}).count(),0);
 assert(await tools.isHidden());await toggle.click();assert(await tools.isVisible());
 assert.deepEqual(await tools.locator('button').allTextContents(),['课堂过关','词形考查','发音过关','学生端','＋ 布置任务','每周任务','置顶任务','单词测试']);
 for(const width of [320,390,680,736,768,1024,1280]){
  await p.setViewportSize({width,height:844});
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('.to-group,.to-actions button,.to-result')].every(n=>n.scrollWidth<=n.clientWidth+1)),'overflow '+width);
 }
 await p.setViewportSize({width:390,height:844});assert(await p.locator('nav').evaluate(n=>n.children.length===4&&getComputedStyle(n).position==='fixed'&&Math.abs(n.getBoundingClientRect().bottom-innerHeight)<2));
 await nav.click();assert(await tools.isHidden());assert.equal(await p.evaluate(()=>calls),1);
 const group=p.locator('.to-group').filter({has:p.getByRole('button',{name:'七年级',exact:true})});
 const daily=group.locator('.to-checkin');assert.equal(await daily.innerText(),'今日打卡 1 / 11');
 await daily.click();assert.equal(await p.locator('.to-roster>button').count(),11);
 assert.equal(await p.locator('.to-roster .to-done').count(),1);
 await p.evaluate(()=>{checks=['s1','extra0'];return refresh()});
 assert.equal(await p.locator('.to-roster .to-done').count(),2);assert.equal(await daily.innerText(),'今日打卡 2 / 11');
 await p.locator('.to-roster .tw-head button').click();
 await p.evaluate(()=>{checks=null;return refresh()});assert((await daily.innerText()).includes('重试'));
 await p.evaluate(()=>checks=['s1']);await daily.click();assert.equal(await daily.innerText(),'今日打卡 1 / 11');
 await group.locator('h3 button').first().click();await p.locator('.to-roster>button').first().click();
 await p.locator('.task-history').waitFor();await p.locator('.task-history .tw-head button').click();await p.locator('.to-roster .tw-head button').click();
 await p.getByRole('button',{name:'测试甲 重要任务详情'}).click();assert(await p.locator('.tw-dialog').getByText('已筛选 260 / 400').isVisible());await p.locator('.tw-dialog').getByRole('button',{name:'关闭',exact:true}).click();
 assert((await p.getByRole('button',{name:'测试乙 重要任务详情'}).textContent()).includes('33%'));
 assert((await p.getByRole('button',{name:'同学1 重要任务详情'}).textContent()).includes('1/3 项完成'));
 assert.equal(await p.locator('.to-pin-empty').count(),40);
 
 await p.getByRole('button',{name:'测试甲 周任务详情'}).click();assert(await p.locator('.tw-dialog').getByText('每日口头抽查',{exact:false}).isVisible());await p.getByRole('button',{name:'关闭',exact:true}).click();
 await p.getByRole('button',{name:'截屏视图',exact:true}).click();await p.getByRole('button',{name:'七年级 · 11 人',exact:true}).click();assert.equal(await p.locator('.to-shot .to-student').count(),11);await p.locator('.to-shot').getByRole('button',{name:'测试甲 周任务详情'}).click();await p.locator('.tw-dialog').getByRole('button',{name:'关闭',exact:true}).click();await p.getByRole('button',{name:'更换班级'}).click();await p.getByRole('button',{name:'八年级青云班 · 11 人',exact:true}).click();assert.equal(await p.locator('.to-shot .to-student').count(),11);assert.equal(await p.locator('.to-shot').getByRole('button',{name:'测试甲 周任务详情'}).count(),0);await p.getByRole('button',{name:'关闭截图'}).click();
 for(const width of [320,390,1280]){await p.setViewportSize({width,height:844});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal overflow '+width)}
 await p.setViewportSize({width:390,height:844});await p.getByRole('button',{name:'截屏视图',exact:true}).click();await p.getByRole('button',{name:'七年级 · 11 人',exact:true}).click();await p.waitForTimeout(100);assert(await p.locator('.to-shot .to-student').evaluateAll(rows=>rows.every(r=>{const b=r.getBoundingClientRect();return b.top>=0&&b.bottom<=innerHeight&&b.left>=0&&b.right<=innerWidth})));await p.getByRole('button',{name:'关闭截图'}).click();
 await p.evaluate(()=>fail=true);await p.locator('.tw-panel').evaluate(n=>n.parentElement.dispatchEvent(new Event('weekly-refresh')));await p.getByRole('button',{name:'重试',exact:true}).waitFor();await p.evaluate(()=>fail=false);await p.getByRole('button',{name:'重试',exact:true}).click();await p.getByRole('button',{name:'测试甲 周任务详情'}).waitFor();assert.equal(await p.evaluate(()=>calls),3);await p.locator('#teacher-main>nav button').nth(1).click();assert.equal(await p.evaluate(()=>ticks.size),0);
 await nav.click();assert.equal(await p.evaluate(()=>ticks.size),1);assert(await tools.isHidden());
 assert.deepEqual(errors,[]);
 console.log('PASS weekly aggregation, all students, detail, screenshot, failure/retry, responsive 320/390/1280');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
