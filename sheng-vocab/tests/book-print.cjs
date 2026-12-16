// Run with Playwright. Optional PRINT_SITE points at the built static site directory.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const root=process.env.PRINT_SITE||process.cwd();
 const real=process.env.PRINT_BOOKS?JSON.parse(fs.readFileSync(process.env.PRINT_BOOKS,'utf8')):null;
 try{
 for(const [role,width] of [['student',390],['teacher',320],['teacher',1024],['student',768]]){
  const p=await browser.newPage({viewport:{width,height:width===320?568:830},isMobile:width<=768,hasTouch:width<=768});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(4800);
  await p.route('http://localhost/**',r=>{
   const name=new URL(r.request().url()).pathname.slice(1);
   if(!name)return r.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(root,process.env.PRINT_SITE?'index.html':'app.html'),'utf8').split('<script')[0]});
   return r.fulfill({contentType:({css:'text/css',svg:'image/svg+xml'})[name.split('.').pop()]||'text/javascript',body:fs.readFileSync(path.join(root,name))})
  });
  await p.goto('http://localhost/');
  await p.addStyleTag({url:'/'+role+'.css'});
  await p.evaluate(async role=>{
   window.print=()=>window.printed=true;
   document.body.innerHTML='<main></main>';
   const host=document.querySelector('main');
   const words=Array.from({length:50},(_,i)=>({en:i===0?'go':i===1?'child':'book',pos:i?'n.':'v.',zh:i===0?'走':i===1?'孩子':'书',phonetic:i===0?'/ɡəʊ/':'/a/'}));
   words.push({kind:'phrase',en:'look up',zh:'查阅'},{kind:'sentence',en:'We learn from mistakes.',zh:'我们从错误中学习。'});
   const book={title:'基础突破词汇手册52',id:'example',words,word_count:52};
   const api=async(route,method,body)=>{
    if(route.endsWith('rw_screen_book'))return {rows:[0,1,2,3].map(index=>({index,decided:true,familiar:index===2,word:index===3?'stale':words[index].en,meaning:words[index].zh}))};
    if(route.endsWith('rw_library_catalog')||route.endsWith('rw_self_vocab'))return [book];
    if(route.includes('rw_bookshelf?'))return [];
    throw Error('Unexpected API '+route);
   };
   api.loadBook=async()=>book;
   if(role==='teacher'){
    const {teacherLibrary}=await import('/teacher-library.mjs');
    teacherLibrary({api,host,state:{},groups:[],items:[book]});
   }else{
    const {shelf}=await import('/student-shelf.mjs');
    const E=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text||'';n.className=cls||'';return n};
    const button=(label,action,cls)=>{const b=E('button',label,cls);b.onclick=action;return b};
    await shelf({app:host,api,E,button,row:(label,detail,action)=>button(label,action,'row'),active:()=>true,basic:book,due:[]});
   }
  },role);
  const click=s=>p.locator(s).first().click(),ready=()=>p.waitForSelector('#bp-send:enabled');
  await click(role==='teacher'?'.sl-book':'.bf-list .row');await p.waitForSelector('.bp-print');
  await p.waitForFunction(()=>!!document.querySelector('#bp-style')?.sheet);
  if(process.env.PRINT_QA)await p.screenshot({path:process.env.PRINT_QA+'/detail'+width+'.png'});
  await click('.bp-print');await ready();
  assert.equal(await p.locator('#bp-range button').count(),role==='student'?3:2);
  assert.equal(await p.locator('.bp-pages .bp-paper').count(),2);
  assert.equal(await p.locator('#bp-frame tbody tr').count(),25);
  assert.match(await p.innerText('#bp-frame'),/went–gone/);
  assert.match(await p.innerText('#bp-frame'),/children/);
  assert(await p.evaluate(()=>bp.scrollWidth<=bp.clientWidth+1));
  if(process.env.PRINT_QA){
   await p.screenshot({path:process.env.PRINT_QA+'/preview'+width+'.png'});
   await p.pdf({path:process.env.PRINT_QA+'/sample'+width+'.pdf',preferCSSPageSize:true,printBackground:true});
  }
  await click('#bp-pages button:last-child');assert.match(await p.innerText('#bp-frame'),/mistakes/);
  await click('#bp-frame');assert(await p.locator('.frame.zoom').count());await click('#bp-frame');
  if(role==='student'){
   await click('#bp-range button:last-child');await ready();
   assert.equal(await p.locator('#bp-frame em').count(),2);
   assert.doesNotMatch(await p.innerText('#bp-frame'),/book/);
  }
  await click('#bp-range button:nth-child(2)');await p.fill('#bp-start','30');assert(await p.isDisabled('#bp-send'));
  await p.fill('#bp-start','1');await p.fill('#bp-end','1');await ready();
  await click('#bp-format button:nth-child(2)');await ready();
  assert.doesNotMatch(await p.innerText('#bp-frame'),/go|went|ɡəʊ/);
  await click('#bp-format button:last-child');await ready();assert.doesNotMatch(await p.innerText('#bp-frame'),/走/);
  await click('#bp-send');assert(await p.evaluate(()=>window.printed));
  await click('#bp .close');await p.waitForSelector('#bp',{state:'detached'});
  assert.equal(await p.locator('.bp-pages,.bp-probe').count(),0);
  if(role==='teacher')assert(await p.isVisible('#shane-library dialog[open]'));
  if(real&&width===390){
   const totals=await p.evaluate(async books=>{
    const {printBookButton}=await import('/book-print.mjs');
    const wait=()=>new Promise(r=>setTimeout(r,16));
    const sum=[0,0,0];let words=0;
    for(const b of books){
     const button=printBookButton(b.title,b.words);
     document.body.append(button);button.click();
     for(const [i,tab] of [...document.querySelectorAll('#bp-format button')].entries()){
      if(i)tab.click();
      while(document.querySelector('#bp-send').disabled){const err=document.querySelector('#bp-error').textContent;if(err)throw Error(err);await wait()}
      const out=document.querySelector('.bp-pages');
      out.style.cssText='display:block;position:absolute;visibility:hidden';
      const ids=[...out.querySelectorAll('em')].map(e=>+e.textContent).sort((a,b)=>a-b);
      if(ids.length!==b.words.length||ids.some((id,j)=>id!==j+1))throw Error('Missing or duplicated IDs');
      for(const page of out.children){
       if(page.querySelector('table').getBoundingClientRect().bottom>page.querySelector('footer').getBoundingClientRect().top)throw Error('Footer overlap');
      }
      sum[i]+=out.children.length;
     }
     words+=b.words.length;document.querySelector('#bp').close();while(document.querySelector('#bp'))await wait();button.remove();
    }
    return {books:books.length,words,pages:sum}
   },real);
   console.log('Book checks',totals);
  }
  assert.deepEqual(errors,[]);console.log('PASS',role,width);await p.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
