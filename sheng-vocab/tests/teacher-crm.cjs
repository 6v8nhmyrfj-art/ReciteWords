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
    const roster=['甲同学','乙同学','丙同学'].map((name,i)=>({uid:'id'+i,name}))
    const members=roster.map(m=>({user_id:m.uid,display_name:m.name,cohort:'七年级青云班'}))
    members.push({cohort:'九年级强化班',display_name:'其他',user_id:'other'})
    window.data={grade:'七年级',members:roster,exams:[],templates:[],profiles:{}}
    const stub=async(path,method,params)=>{
     if(path.endsWith('rw_dashboard'))return {members,answers:[],checked:[]}
     if(path.endsWith('rw_teacher_weekly'))return {students:[],week:'2026-12-21',end:'2026-12-27',today:'2026-12-21'}
     if(!path.endsWith('rw_teacher_crm'))return []
     const {p_action:a,p}=structuredClone(params)
     if(a==='load'&&p.cohort==='九年级强化班')return {members:[{uid:'other',name:'其他'}],profiles:{},grade:'九年级',exams:[],templates:[]}
     if(a==='load')return structuredClone(data)
     if(a==='profile')data.profiles[p.uid]={body:p.body,rev:p.rev+1}
     if(a==='template')data.templates.push(p.body)
     if(a==='exam'){
      if(window.fail){window.fail=false;throw Error('保存失败模拟')}
      if(p.id){const e=data.exams.find(e=>e.id===p.id);Object.assign(e,{...p,rows:{...e.rows,...p.rows}})}
      else data.exams.push({...p,id:String(data.exams.length+1)})
     }
     return {rev:1,id:p.id||String(data.exams.length)}
    }
    await teacher(stub,()=>{},()=>{},'demo',stub)
   })
   page.on('pageerror',e=>console.log(e.message))
   const el=s=>page.locator(s),btn=name=>page.getByRole('button',{name,exact:true}),click=async name=>btn(name).click()
   const fits=async()=>{assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));const overflow=await el('#se-students').evaluate(n=>n.scrollWidth-n.clientWidth);assert(overflow<2,'overflow '+overflow)}
   await click('班级与学生');await click('学生档案');await el('.empty').first().waitFor();await fits()
   await click('分值模板');assert.match(await el('.meta-sum').innerText(),/100 分/);assert.match(await el('.meta-sum').innerText(),/7.5 \/ 7.5 \/ 7.5/);await fits()
   await el('.scope-head button').first().click()
   await el('[aria-label="书面表达 题量"]').fill('0')
   assert.match(await el('.meta-sum').innerText(),/60 分/)
   assert.match(await el('.meta-sum').innerText(),/45 小题/)
   await click('另存为新模板')
   assert.equal(await page.evaluate(()=>data.templates.at(-1).parts.length),7)
   await click('分值模板')
   await el('.scope-tools select').selectOption('6')
   assert.match(await el('.meta-sum').innerText(),/7.5 分/)
   await click('另存为新模板')
   assert.equal(await page.evaluate(()=>data.templates.at(-1).parts.length),1)
   await el('#se-input').click()
   assert.equal(await el('.score-row').count(),1)
   await click('返回')
   await el('#se-input').click()
   await el('#se-editor .fields').first().locator('select').first().selectOption('0')
   const level=el('select').locator('option[value="A+"]').locator('..')
   assert.deepEqual(await level.locator('option').allTextContents(),['未登记','A+','A','B+','B','C+','C'])
   await el('[aria-label="考试名称"]').fill('第一次')
   await level.selectOption('C+');await el('#se-editor textarea').fill('登记备注')
   const student=el('#se-editor .fields').first().locator('select').last()
   await student.selectOption('1');await el('[aria-label="英语总分"]').fill('0')
   await student.selectOption('2');await el('[aria-label="班级排名"]').fill('2')
   await el('[aria-label="英语总分"]').fill('90')
   await el('.score-row summary').nth(6).click()
   await el('[aria-label="阅读 A 第 1 题"]').fill('1.5');await fits()
   await page.evaluate(()=>window.fail=true)
   await click('保存成绩');await page.getByText('保存失败模拟').waitFor()
   await click('保存成绩');await el('#se-body').waitFor()
   assert.equal(await el('#se-students .score').innerText(),'45')
   await click('小题');assert.equal(await el('#se-students .score').innerText(),'1.5')
   await el('#se-board button').first().click()
   assert.match(await el('#se-ranks').innerText(),/C\+.*登记备注/)
   await el('[data-edit="focus"]').click();await el('textarea[name=care]').fill('<test>');await click('保存')
   assert.equal(await el('#se-care').innerText(),'<test>')
   await el('#se-hide').click();await click('编辑家庭记录');await el('[name=f0]').fill('每月');await click('保存')
   await el('#se-hide').click();assert.match(await el('#se-family').innerText(),/每月/)
   await el('#se-person').selectOption('1');assert(!await el('#se-family').isVisible())
   await click('改成绩');await el('[aria-label="英语总分"]').fill('80');await click('保存成绩')
   await click('全班学情');assert.equal(await el('#se-students .score').innerText(),'85')
   await click('分值模板');await el('#se-editor select').first().selectOption('0');await el('.tr input[type=number]').first().fill('2');await click('另存为新模板')
   await el('#se-input').click();await el('[aria-label="考试名称"]').fill('第二次')
   await el('[aria-label="英语总分"]').fill('95');await click('保存成绩')
   await el('#se-rate').click();assert.equal(await el('.g-hit').count(),2)
   await el('.g-hit').first().click();assert.match(await el('#se-students .tot').innerText(),/100/)
   await fits();await el('#se-back').click();await click('学生档案')
   await el('#se-choose').selectOption('0');await click('个人档案')
   assert.equal(await el('#se-care').innerText(),'<test>')
   await el('#se-class').selectOption('九年级强化班')
   await el('#se-graph .empty').waitFor()
   assert.equal(await el('#se-ranks').textContent(),'')
   assert(!await el('.filters').isVisible())
   await el('#se-input').click()
   await el('[aria-label="考试名称"]').fill('缺考登记')
   await el('#se-editor .fields').nth(1).locator('select').selectOption('absent')
   await click('保存成绩');await el('#se-body').waitFor()
   assert.equal(await el('#se-students .score').innerText(),'—')
   await click('分值模板');await click('仅录总分')
   await el('[aria-label="考试满分"]').fill('75');await fits()
   await click('另存为新模板')
   await el('#se-input').click()
   assert(!await el('.score-row').first().isVisible())
   await el('[aria-label="考试名称"]').fill('无题型')
   await el('[aria-label="英语总分"]').fill('69')
   await click('保存成绩')
   assert(!await el('#se-kind').isVisible())
   assert.equal(await el('#se-students .score').innerText(),'69')
   await el('#se-input').click();await click('全班登记表')
   await el('[aria-label="考试名称"]').fill('表格录入')
   const raw=el('.cg-box textarea')
   await raw.fill('其他 99')
   assert.match(await el('.cg-box div').innerText(),/核对/)
   await raw.fill('姓名\t总分\t班排\n其他\t73\t2')
   await click('确认填入');await click('撤销填入')
   await raw.fill('其他 72分，等级 A，班排 2')
   await click('确认填入');await click('保存成绩')
   assert.equal(await el('#se-students .score').innerText(),'72')
   assert.deepEqual(errors,[]);console.log('PASS CRM',width);await page.close()
  }
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
