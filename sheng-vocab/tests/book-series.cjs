const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'chrome'});
 try{
 const p=await b.newPage({viewport:{width:320,height:700}});p.setDefaultTimeout(12000)
 const base=process.argv[2]||'http://127.0.0.1:8997/'
 await p.goto(base+'teacher.css')
 await p.evaluate(async()=>{
  document.body.replaceChildren()
  for(const file of ['teacher.css','student-mobile.css']){
   const l=document.createElement('link');l.rel='stylesheet';l.href='./'+file;document.head.append(l)
  }
  const {teacherLibrary}=await import('./teacher-library.mjs?v=fold1')
  const items=['雅思5100','基础阅读训练','独立专题'].flatMap((series,i)=>Array.from({length:[9,3,2][i]},(_,k)=>({id:i+'-'+k,title:series+' · 第'+(k+1)+'册 · 600词',book:'通用类｜阅读｜'+series,word_count:600}))).reverse()
  const api=async()=>[]
  api.loadBook=async(type,book)=>({...book,words:[{en:'work',zh:'工作'}]})
  teacherLibrary({api,items,state:{},groups:[],host:document.body})
  window.loadStudent=async()=>{
   const {bookFilter}=await import('./book-filter.mjs?v=fold1')
   document.body.replaceChildren()
   bookFilter({items,container:document.body,render:(rows,box)=>rows.forEach(r=>{const a=document.createElement('button');a.textContent=r.title;box.append(a)})})
  }
 })
 await p.locator('.sl-folder').last().click()
 for(const side of ['teacher','student']){
  if(side==='student')await p.evaluate(()=>window.loadStudent())
  const headers=p.locator('details.rw-series>summary')
  await headers.first().waitFor()
  assert.equal(await headers.count(),2)
  const panel=p.locator('details.rw-series').filter({hasText:'雅思 5100'})
  const summary=panel.locator('summary'),items=panel.locator('button')
  assert.equal(await items.count(),9);assert(!await items.first().isVisible())
  await summary.click()
  assert(await items.first().isVisible());assert.match(await items.first().innerText(),/第1册/)
  for(const width of [320,390,1024]){
   await p.setViewportSize({width,height:810})
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  }
  if(side==='teacher'){
   assert.equal(await p.locator('.sl-book:visible').count(),11)
   await items.first().click();await p.locator('dialog[open] .bp-print').waitFor();await p.getByText('关闭',{exact:true}).click()
  }
  await summary.click();assert(!await items.first().isVisible())
  console.log(side,'PASS')
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)})
