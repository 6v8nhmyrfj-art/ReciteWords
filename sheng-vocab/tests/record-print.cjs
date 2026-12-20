// Serve a static build at RECALL_URL. The stub never uses a real account.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  for(const width of [320,390,768,1280]){
   const page=await browser.newPage({viewport:{width,height:820},isMobile:width<900,hasTouch:width<900});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(5500);
   await page.route('**/class-ui.mjs*',r=>r.fulfill({contentType:'text/javascript',body:''}));
   await page.goto(process.env.RECALL_URL||'http://127.0.0.1:18973/');
   await page.evaluate(async()=>{
    const {teacher}=await import('./teacher.mjs');
    const members=Array.from({length:12},(_,i)=>({cohort:'九年级强化班',display_name:'同学'+(i+1),user_id:String(i)}));
    members.push({cohort:'九年级强化班',display_name:'测试',is_test:true,user_id:'test'},
     {cohort:'MySelf',user_id:'mine'},{cohort:'停课学生',user_id:'away'},
     {cohort:'七年级青云班',display_name:'<示例>',user_id:'other'});
    window.addStudents=()=>{for(let i=13;i<=16;i++)members.push({cohort:'九年级强化班',display_name:'同学'+i,user_id:String(i)})};
    window.print=()=>window.printClicked=true;
    await teacher(async path=>{
     if(path.endsWith('rw_dashboard'))return {members:structuredClone(members),answers:[],checked:[]};
     if(path.endsWith('rw_teacher_weekly'))return {students:[],week:'2026-12-21',end:'2026-12-27',today:'2026-12-21'};
     return [];
    },()=>{},()=>{},'demo',async path=>{
     if(!path.endsWith('rw_dashboard'))throw Error('unexpected live request');
     window.fresh=(window.fresh||0)+1;
     return {members:structuredClone(members)};
    });
   });
   const el=s=>page.locator(s),button=el('#overview-tools .to-print'),dialog=el('dialog.rw-sf');
   await button.waitFor({state:'attached'});assert(!await button.isVisible());
   await el('.to-title').click();await button.click();await dialog.waitFor();
   assert.equal(await dialog.locator('option').count(),2);
   assert.equal(await dialog.locator('tbody td').first().innerText(),'<示例>');
   await dialog.locator('select').selectOption('九年级强化班');
   assert.equal(await dialog.locator('tbody tr').count(),13);
   assert.equal(await dialog.locator('thead tr:last-child th').count(),8);
   assert(!/测试/.test(await dialog.innerText()));
   assert(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
   assert(await dialog.evaluate(d=>{const a=d.querySelector('.sf-paper').getBoundingClientRect(),b=d.querySelector('table').getBoundingClientRect();return Math.abs((b.top-a.top)/a.height*210-22)<1&&Math.abs((a.right-b.right)/a.width*297-48)<1}));
   const pdf=async name=>{if(width===1280&&process.env.REGISTER_PDF_DIR)await page.pdf({path:process.env.REGISTER_PDF_DIR+'/'+name+'.pdf',printBackground:true,preferCSSPageSize:true})};
   await pdf('class');await el('.sf-choice button').last().click();
   assert.equal(await dialog.locator('thead tr:last-child th').count(),6);
   await el('.sf-meta button').click();await el('.sf-main').click();
   assert(await page.evaluate(()=>window.printClicked));
   await pdf('night');await el('.sf-meta button').click();
   await el('.sf-foot button').click();await el('.sf-edit input').last().fill('56');
   assert.match(await el('.sf-foot').innerText(),/56 mm/);
   await el('.sf-header button').click();await dialog.waitFor({state:'detached'});
   assert.equal(await el('.sf-output').count(),0);
   await page.evaluate(()=>addStudents());await button.click();
   await dialog.locator('select').selectOption('九年级强化班');
   assert.equal(await el('.sf-output table').count(),2);
   assert.equal(await page.evaluate(()=>window.fresh),2);
   await pdf('overflow');await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
   assert.deepEqual(errors,[]);console.log('PASS record print',width);await page.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
