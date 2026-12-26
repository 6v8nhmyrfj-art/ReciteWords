// Serve deploy/tencent/build.py's site and set SHEET_URL to its origin/path.
// Mock the read-only roster. No real students or credentials required.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
 for(const width of [390,320,1024]){
 const page=await b.newPage({viewport:{width,height:width===320?568:800},isMobile:width<680,hasTouch:width<680});
 page.setDefaultTimeout(8000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',async d=>{errors.push(d.message());await d.dismiss()});
 await page.goto((process.env.SHEET_URL||'http://127.0.0.1:8956/')+'teacher.css?v=class-sheets-1216');
 await page.evaluate(async()=>{
  document.body.replaceChildren();const v=document.createElement('meta');v.name='viewport';v.content='width=device-width,initial-scale=1';document.head.append(v);
  const {teacher}=await import('./teacher.mjs?v=names-1218');
  const students=Array.from({length:10},(_,i)=>({id:String(i),name:i<2?'同名同学':'学生'+i,cohort:i===9?'九年级强化班':'八年级青云班',items:[],oral:[]}));
  window.failOnce=true;
  const api=async(path,method,params)=>{
   const key=path.split('/').pop();
   if(key==='rw_class_word_sheets'){
    if(window.failOnce){window.failOnce=false;throw Error('offline')}
    const {p_cohort:cohort,p_scope:scope}=params;
    return {week:'2026-12-14',end:'2026-12-20',cohort,scope,students:students.filter(s=>s.cohort===cohort).map(s=>({...s,words:Array.from({length:s.id==='8'&&scope==='month'?0:scope==='month'?51:102},(_,j)=>({current:j<50,n:j+1,en:'go'+s.id+'_'+j,zh:'去',pos:'v.'}))}))};
   }
   return ({rw_dashboard:{members:[],answers:[],checked:[]},rw_teacher_weekly:{week:'2026-12-14',end:'2026-12-20',today:'2026-12-16',students},rw_teacher_pinned:{students:students.map(s=>({id:s.id,tasks:[]}))}})[key]||[]
  };
  await teacher(api);
 });
 const q=s=>page.locator('#picker '+s);
 const wait=async n=>{await page.waitForFunction(n=>[...document.querySelectorAll('body>div')].some(d=>d.shadowRoot?.querySelectorAll('.person[aria-pressed="true"]').length===n),n)};
 await page.locator('.to-sheets').first().click();await q('#notice button').click();await wait(8);
 assert.equal(await q('.person:disabled').count(),1);
 assert(await q('#download').evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight));
 assert(await q('#scroll').evaluate(e=>e.scrollWidth<=e.clientWidth));
 if(process.env.QA_DIR)await page.screenshot({path:process.env.QA_DIR+'/picker'+width+'.png'});
 async function download(expected){
  const ext=expected.slice(expected.lastIndexOf('.'));
  assert.equal(await q('#filename').textContent(),expected);
  const [d]=await Promise.all([page.waitForEvent('download'),q('#download').click()]);
  assert.equal(d.suggestedFilename(),expected);assert.equal(await d.failure(),null);
  if(process.env.QA_DIR)await d.saveAs(process.env.QA_DIR+'/out'+width+ext)
 }
 await download('八年级青云班全班的生词单.docx');await q('#none').click();assert(await q('#download').isDisabled());
 assert(await q('#filename').isHidden());
 await q('.person').nth(0).click();
 await download('同名同学的生词单.docx');
 for(let i=1;i<5;i++)await q('.person').nth(i).click();
 await download('同名同学、同名同学（2）、学生2、学生3、学生4的生词单.docx');
 await q('.person').nth(5).click();
 await download('八年级青云班（6人）的生词单.docx');
 for(let i=2;i<6;i++)await q('.person').nth(i).click();
 await q('#period button').last().click();await q('#format button').last().click();
 await wait(2);assert((await q('#summary').textContent()).includes('204'));await download('同名同学、同名同学（2）的生词单.zip');
 await q('#grade').selectOption('九年级强化班');await wait(1);await download('学生9的生词单.zip');await q('#exit').click();
 await page.getByRole('button',{name:'截屏视图'}).click();await page.locator('.to-class-picker button').first().click();
 assert.equal(await page.locator('.to-shot .to-sheets').count(),0);
 assert.deepEqual(errors,[]);console.log(width,'PASS');await page.close()
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
