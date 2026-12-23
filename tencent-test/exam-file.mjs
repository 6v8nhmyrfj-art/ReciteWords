let scripts;
export async function extract(file,step){
 if(file.size>64*1024**2)throw Error('文件超过 64 MB，请分册上传。');
 const data=new Uint8Array(await file.arrayBuffer());
 if(data[0]===80&&data[1]===75){
  scripts??=new Promise((ok,fail)=>{
   const s=document.createElement('script');s.src='./assets/exam/jszip.min.js';s.onload=ok;s.onerror=()=>{scripts=null;fail(Error('Word 组件加载失败，请重试'))};document.head.append(s)
  });
  await scripts;
  const zip=await window.JSZip.loadAsync(data),doc=zip.file('word/document.xml');
  if(!doc||doc._data.uncompressedSize>32000000)throw Error('无效或过大的 Word 文件，请另存为较小的 DOCX。');
  const xml=new DOMParser().parseFromString(await doc.async('string'),'application/xml');
  if(xml.querySelector('parsererror'))throw Error('无法读取 Word 文档');
  const rows=Array.from(xml.getElementsByTagNameNS('*','p')),lines=[];
  for(const [i,p] of rows.entries()){
   if(i%500===0)await step(i,rows.length,'段');
   lines.push(Array.from(p.getElementsByTagNameNS('*','t'),e=>e.textContent).join(''))
  }
  return {text:lines.join('\n'),info:'Word · '+rows.length+' 段'}
 }
 if(String.fromCharCode(...data.slice(0,4))!=='%PDF')throw Error('请选择 PDF 或 Word（.docx），旧版 .doc 请先另存为 .docx。');
 const pdf=await import('./assets/exam/pdf.min.mjs');
 pdf.GlobalWorkerOptions.workerSrc=new URL('./assets/exam/pdf.worker.min.mjs',import.meta.url).href;
 const task=pdf.getDocument({data,isEvalSupported:false,useSystemFonts:true});
 try{
  const doc=await task.promise,pages=[];
  for(let i=1;i<=doc.numPages;i++){
   await step(i-1,doc.numPages,'页');
   const page=await doc.getPage(i),body=await page.getTextContent();
   pages.push(body.items.map(v=>v.str+(v.hasEOL?'\n':'')).join(''));page.cleanup()
  }
  if(pages.some(s=>!s.trim()))throw Error('含空白页或扫描页，请先转为可复制文字的文件，避免漏词。');
  return {text:pages.join('\n'),info:'PDF · '+pages.length+' 页'}
 }finally{await task.destroy()}
}

export async function records(owner,action='list',data){
 const db=await new Promise((ok,fail)=>{
  const r=indexedDB.open('shane-exam95',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('files',{keyPath:'id'}).createIndex('owner','owner');
  r.onerror=()=>fail(r.error);r.onsuccess=()=>ok(r.result)
 });
 try{
  return await new Promise((ok,fail)=>{
   const tx=db.transaction('files',action==='list'?'readonly':'readwrite'),s=tx.objectStore('files');
   const r=action==='list'?s.index('owner').getAll(owner):action==='delete'?s.delete([owner,data.time]):s.put({...data,id:[owner,data.time],owner});
   tx.oncomplete=()=>ok(r.result);tx.onabort=()=>fail(tx.error)
  })
 }finally{db.close()}
}
