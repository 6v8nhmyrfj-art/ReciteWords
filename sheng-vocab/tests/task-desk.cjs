const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  for(const width of [390,320,768,1280]){
   const p=await browser.newPage({viewport:{width,height:width===320?568:810},isMobile:width<900,hasTouch:width<900});
   const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(7500);
   await p.goto((process.env.RECALL_URL||'http://127.0.0.1:18967/')+'teacher.css?v=desk-1217');
   await p.evaluate(async()=>{
    document.head.innerHTML='<meta name="viewport" content="width=device-width, initial-scale=1">';
    const {teacher}=await import('./teacher.mjs?v=desk-1217');
    window.calls=[];
    const students=['甲同学','乙同学','丙同学'].map((name,id)=>({name,id,cohort:id===2?'八年级强化班':'七年级青云班',
      items:[{date:'2026-12-17',title:'周四生词总复习',pool:true,part:3,done:id?0:5,total:5},{date:'2026-12-17',title:'生词口答 · 第 3 天',recall:true,part:3,done:0,total:2}],oral:[]}));
    const api=async(path,_,body)=>{
     if(path.endsWith('rw_teacher_desk')){
      if(body.p_action==='status')return {rules:{review:true,oral:true,revision:1},today:'2026-12-17',week:'2026-12-14',orders:[]};
      calls.push(body);return {title:'安排',added:1,...body.p}
     }
     if(path.endsWith('rw_teacher_weekly'))return {today:'2026-12-17',week:'2026-12-14',end:'2026-12-20',students};
     if(path.endsWith('rw_teacher_pinned'))return {students:students.map(x=>({...x,tasks:[{kind:'screening',title:'基础突破 · 筛词',library_title:'基础突破',total:512,done:0}]}))};
     if(path.endsWith('rw_dashboard'))return {members:students.map(x=>({...x,user_id:x.id,display_name:x.name})),answers:[],checked:[]};
     if(path.endsWith('rw_library_catalog'))return [{id:'a',title:'基础突破',word_count:512},{id:'b',title:'G7 作文',category:'writing',word_count:80}];
     return []
    };
    await teacher(api)
   });
   const tap=k=>p.locator('[data-do="'+k+'"]').first().click();
   await p.getByText('任务管理',{exact:true}).first().click();await p.locator('.td-task').first().waitFor();
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   if(width===390)await p.screenshot({path:'/tmp/teacher-desk-live.png'});
   await tap('detail:1');assert.match(await p.locator('[data-detail]').innerText(),/乙同学/);await tap('close');
   await tap('scope');await tap('class:1');assert.match(await p.locator('[data-count]').innerText(),/1 人/);
   await tap('scope');await tap('class:0');
   await tap('people');await tap('person:1');await tap('confirmPeople');
   await tap('new:0');await tap('preview');assert.equal(await p.evaluate(()=>calls.length),0);
   await tap('save');await p.locator('.td-overlay').waitFor({state:'hidden'});
   assert.deepEqual(await p.evaluate(()=>calls[0].p.students),[0]);
   for(const i of [1,2,3]){await tap('new:'+i);await tap('preview');await p.locator('[data-do=save]').waitFor();await tap('close')}
   await tap('redo');await tap('confirmPeople');await tap('redoTask:2');await tap('preview');await tap('save');
   assert.equal(await p.evaluate(()=>calls[1].p.part),3);
   await tap('auto');await tap('rules');await tap('history');await tap('close');
   assert.deepEqual(errors,[]);console.log('PASS desk',width);await p.close()
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
