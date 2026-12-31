import {zip,distinctNames,escape,sheetFilename} from './screening-word.mjs?v=batch8'
function build(list,cfg,answer){
 const rel='http://schemas.openxmlformats.org/package/2006/relationships',o='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
 const p=(t,size=23,color='183657',bold=false,next=false)=>'<w:p><w:pPr>'+(next?'<w:keepNext/>':'')+'<w:keepLines/><w:spacing w:after="120" w:line="290" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:eastAsia="Microsoft YaHei" w:hAnsi="Arial"/>'+(bold?'<w:b/>':'')+'<w:color w:val="'+color+'"/><w:sz w:val="'+size+'"/></w:rPr><w:t xml:space="preserve">'+escape(t)+'</w:t></w:r></w:p>'
 const sec='<w:sectPr><w:type w:val="nextPage"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="840" w:bottom="880" w:left="920" w:right="920"/></w:sectPr>'
 const body=list.map(({name,sets},index)=>{
  const header=n=>p('S   /   SHANE ENGLISH      '+name+'   ·   '+cfg.stamp+'   ·   第 '+n+' 页   ·   '+(answer?'参考答案':'学生卷'),21,'175CAB',true,true)
  const br='<w:p><w:pPr><w:spacing w:line="20" w:lineRule="exact"/></w:pPr><w:r><w:br w:type="page"/></w:r></w:p>'
  let pages=0,s='',cost=0
  for(const {qs,passage,source,title,detail} of sets){
  s+=(pages?br:'')+header(++pages)
  cost=detail?2:0
  const lines=t=>Math.ceil([...String(t||'')].reduce((n,ch)=>n+(ch.charCodeAt(0)>255?2:1),0)/64)
  s+=p(cfg.scope+'生词 · '+cfg.label+'　'+title,26,'174D89',true,true)
  if(detail)s+=p(detail,19,'537390',false,true)
  if(cfg.mode<2)s+=p(['英译中','中译英'][cfg.dir],20,'537390',false,true)
  if(passage){
   cost+=lines(passage)*1.25+2; s+=p(source,19,'537390',false,true)+p(passage)
  }
  qs.forEach(({w,en,zh,opts,heading,ref},i)=>{
   if(heading)cost+=2
   const height=opts?Math.max(0,lines(en))+lines(opts.map(o=>o.en).join('       '))+1.6+(answer?1.5:0):Math.max(lines(en||w.en),lines(zh||w.zh))+2.3
   if(cost&&cost+height>32){s+=br+header(++pages);cost=0}
   cost+=height
   if(heading)s+=p(heading,22,'175CAB',true,true)
   const no=String(i+1).padStart(2,'0')+'.  '
   if(opts){
    if(en)s+=p(no+en,23,'183657',false,true)
    s+=p((en?'      ':no)+opts.map((x,j)=>'ABCD'[j]+'. '+x.en).join('       '),22,'25476B',false,answer)
    if(answer)s+=p('答案　'+'ABCD'[opts.indexOf(w)]+'   '+w.en+ref,22,'AD262E',true)
   }else{
    const pair=en?[en,zh]:[w.en,w.zh]
    s+=p(no+pair[cfg.dir],23,'183657',false,true)+p(answer?pair[1-cfg.dir]+ref:'_______________________________________________________',21,answer?'AD262E':'98AAC0')
   }
  })
  }
  if(pages%2&&index<list.length-1)s+='<w:p><w:pPr>'+sec+'</w:pPr></w:p><w:p/>'
  return s+(index===list.length-1?sec:'<w:p><w:pPr>'+sec+'</w:pPr></w:p>')
 }).join('')
 return zip({'[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
 '_rels/.rels':'<Relationships xmlns="'+rel+'"><Relationship Id="rDoc" Type="'+o+'/officeDocument" Target="word/document.xml"/></Relationships>',
 'word/document.xml':'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'</w:body></w:document>'})
}
export async function batchPractice(roster,initial,answer,get,cfg){
 const host=document.createElement('div'),root=host.attachShadow({mode:'open'})
 root.innerHTML='<dialog id="picker"><header class="row"><div><h2>多人下载练习卷</h2><select id="grade" aria-label="班级"></select></div><button class="close" id="exit" aria-label="关闭">×</button></header><div class="scroll"><h4 id="params"></h4><div class="tabs" id="version"><button>学生卷</button><button>参考答案</button></div><div class="row head"><h4>选择学生 <strong id="n"></strong></h4><div class="inline tools"><button class="link" id="all">全选</button><button class="link" id="none">清空</button></div></div><div class="grid" id="students"></div><div class="help">每人独立分组，末组按实际词数。缺少语境时附补充题，零题跳过。</div><div class="format"><h4>下载方式</h4><div class="tabs" id="format"><button>合并为 Word</button><button>分开打包 ZIP</button></div><div class="help" id="desc"></div></div></div><footer><div id="filename"></div><div id="notice" role="status"></div><div class="row"><div class="sum" id="summary"></div><button class="primary" id="download">下载练习卷</button></div></footer></dialog>'
 const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('./class-sheets.css?v=names-1218',import.meta.url)
 const ready=new Promise((ok,no)=>{css.onload=ok;css.onerror=no});root.prepend(css);document.body.append(host)
 try{await ready}catch(e){host.remove();throw e}
 const $=id=>root.getElementById(id),d=$('picker')
 let rows=[],selected=new Set(),format=0,token=0,busy=false
 for(const g of new Set(roster.map(s=>s.cohort||initial)))$('grade').add(new Option(g,g))
 $('grade').value=initial
 $('params').textContent=cfg.stamp+' · '+cfg.scope+' · '+cfg.label+(cfg.auto?' · 全部生词':' · 每人最多 '+cfg.requested+' 题')+' · 50 词一组'
 const picked=()=>rows.filter(s=>selected.has(s.id))
 function fileName(){
  const students=picked()
  return sheetFilename({students,cohort:$('grade').value,wholeClass:students.length===rows.length},format).replace(/的生词单\./,'的'+cfg.stamp+' '+cfg.scope+cfg.label+(answer?'答案':'练习卷')+'.')
 }
 function sync(){
  const a=picked()
  rows.forEach((s,i)=>$('students').children[i]?.setAttribute('aria-pressed',String(selected.has(s.id))))
  $('n').textContent=a.length+' / '+rows.length+' 人'
  $('summary').textContent=a.length+' 人 · '+a.reduce((n,s)=>n+s.qs.length,0)+' 题'
  $('filename').textContent=fileName()
  $('download').disabled=busy||!a.length
  $('download').textContent='下载'+(a.length===rows.length&&a.length>1?'全班':'所选')+(answer?'答案':'练习卷')
  $('desc').textContent=format?'每位学生单独一份 Word。':'合并为一份 Word，每人从新纸正面开始，方便双面打印。'
  for(const [k,v] of [['format',format],['version',answer]])[...$(k).children].forEach((b,i)=>b.classList.toggle('on',i===+v))
 }
 async function load(){
  const t=++token
  rows=[];selected.clear();busy=true;$('students').replaceChildren();sync()
  const members=roster.filter(s=>(s.cohort||initial)===$('grade').value)
  $('notice').textContent='正在生成个人练习卷…'
  let errors=0
  for(let i=0;i<members.length;i+=3){
   const part=await Promise.all(members.slice(i,i+3).map(async s=>{try{return {...s,...await get(s)}}catch{errors++;return {...s,qs:[],failed:true}}}))
   if(t!==token)return
   rows.push(...part);$('notice').textContent='已生成 '+rows.length+' / '+members.length
  }
  for(const s of rows){
   const b=document.createElement('button');b.className='person';b.dataset.id=s.id;b.disabled=!s.qs.length
   if(!b.disabled)selected.add(s.id)
   b.innerHTML='<b></b><small></small><span class="tick">✓</span>'
   b.firstChild.textContent=s.name;b.children[1].textContent=s.failed?'加载失败':s.qs.length?s.sets.length+' 组 · '+s.qs.length+' 题':'暂无生词'
   b.onclick=()=>{if(selected.has(s.id))selected.delete(s.id);else selected.add(s.id);sync()}
   $('students').append(b)
  }
  $('notice').textContent=''
  if(errors){const retry=document.createElement('button');retry.textContent=errors+' 人加载失败，重试';retry.onclick=load;$('notice').append(retry)}
  busy=false;sync()
 }
 $('grade').onchange=load;$('all').onclick=()=>{selected=new Set(rows.filter(s=>s.qs.length).map(s=>s.id));sync()}
 $('none').onclick=()=>{selected.clear();sync()}
 for(let i=0;i<2;i++){
  $('format').children[i].onclick=()=>{format=i;sync()}
  $('version').children[i].onclick=()=>{answer=i;sync()}
 }
 $('exit').onclick=()=>d.close();d.onclose=()=>{token++;host.remove()}
 $('download').onclick=async()=>{
  if(busy)return
  busy=true;const names=distinctNames(picked(),48),list=picked().map((s,i)=>({...s,name:names[i]}))
  root.querySelector('.scroll').inert=true;$('grade').disabled=true;sync()
  try{
   let blob
   if(!format)blob=build(list,cfg,answer)
   else{
    const files=Object.create(null)
    for(const s of list)files[s.name+'的'+cfg.stamp+' '+cfg.label+(answer?'答案':'练习卷')+'.docx']=new Uint8Array(await build([s],cfg,answer).arrayBuffer())
    blob=zip(files,'application/zip')
   }
   if(!d.open)return
   const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=fileName();d.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)
  }catch{$('notice').textContent='导出失败，请重试。'}finally{busy=false;root.querySelector('.scroll').inert=false;$('grade').disabled=false;sync()}
 }
 d.showModal();await load()
}
