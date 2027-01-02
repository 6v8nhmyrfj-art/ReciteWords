import {keys,pick,groupPicker,grouped,taskWords} from './sheet-selection.mjs?v=print11';
import {classWordFiles,sheetFilename,classPrintPages} from './screening-word.mjs?v=print11';
const markup=`<dialog id="picker" aria-labelledby="title"><header class="row"><div class="inline hero"><div class="logo" data-icon="doc"></div><div><h2 id="title" autofocus tabindex="-1" style="outline:none">下载生词单</h2><label class="classpick"><select id="grade" aria-label="切换班级"></select><span data-icon="down"></span></label></div></div><button class="close" data-icon="close" aria-label="关闭" id="exit"></button></header>
<div class="scroll" id="scroll"><div class="row"><h4>生词范围</h4><small id="date"></small></div><div class="tabs" id="period"><button>本周任务词汇</button><button>本月累计</button><button>全部生词</button></div><div id="capbox" class="help"><button class="link" id="less">− 10</button>　<span id="cap"></span>　<button class="link" id="more">＋ 10</button></div><div class="help" id="range"></div>
<div id="partsPrint"></div><div class="row head"><h4>选择学生<strong id="selected"></strong></h4><div class="inline tools"><button class="link" id="all">全选</button><i></i><button class="link" id="none">清空</button></div></div>
<div class="grid" id="students"></div><div id="empty" class="help" hidden></div>
<div class="format"><h4>下载方式</h4><div class="tabs" id="format"><button><span data-icon="doc"></span>合并为 Word</button><button><span data-icon="zip"></span>分开打包 ZIP</button></div><div id="desc" class="help"></div></div></div>
<footer><div id="filename" class="muted" hidden></div><div id="notice" role="status"></div><div class="row"><div class="sum" aria-live="polite" id="summary"></div><button class="primary" id="download"><span data-icon="save"></span><span id="verb"></span></button></div></footer></dialog>
`;
export async function openClassSheets(api,initial,classes,signal){
 const host=document.createElement('div'),root=host.attachShadow({mode:'open'});
 root.innerHTML=markup;
 const css=document.createElement('link');
 css.rel='stylesheet';css.href='./class-sheets.css?v=names-1218';
 const ready=new Promise((resolve,reject)=>{css.onload=resolve;css.onerror=()=>reject(Error('样式加载失败，请刷新重试'))});
 root.prepend(css);document.body.append(host);
 try{await ready}catch(e){host.remove();throw e}
 if(signal?.aborted){host.remove();return}
 const $=id=>root.getElementById(id),icons={doc:'M6 2h8l5 5v15H5V2z M14 2v6h5 M8 12h8 M8 16h6',zip:'M3 7V4h7l2 3h9v13H3z M12 8v2m0 3v2m-1 2h2',save:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',close:'M6 6l12 12M18 6 6 18',down:'M5 9l7 7 7-7',check:'M5 12l5 5L20 7'};
const icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[k]+'"/></svg>';
root.querySelectorAll('[data-icon]').forEach(e=>e.innerHTML=icon(e.dataset.icon));

 const dialog=$('picker');
 let cohort=initial,period=0,format=0,allMode=true,marks=new Set(),request=0,busy=false,snapshot=null,logo=null;
 for(const c of classes)$('grade').add(new Option(c,c));
 $('grade').value=initial;
 function close(){dialog.close()}
 signal?.addEventListener('abort',close,{once:true});
 dialog.onclose=()=>{request++;signal?.removeEventListener('abort',close);host.remove()};
 $('exit').onclick=close;
 const eligible=()=>snapshot?.students.filter(s=>s.words.length)||[];
 const picked=()=>eligible().filter(s=>allMode||marks.has(s.id));
 function selection(students){
  const wholeClass=students.length>1&&(allMode||students.length===snapshot.students.length);
  return {...snapshot,students,wholeClass};
 }
 function tabs(id,sel){
  [...$(id).children].forEach((b,j)=>{b.classList.toggle('on',j===sel);b.setAttribute('aria-pressed',String(j===sel))})
 }
 let extra=0,ids=null;
 function refresh(){
  if(!snapshot)return;
  snapshot.scope=keys[period];
  const max=Math.max(0,...snapshot.students.map(s=>pick(s.source,period,extra).length))
  if(max<=50)ids=null
  groupPicker($('partsPrint'),max,ids,next=>{ids=next;refresh()})
  for(const s of snapshot.students){
   s.base=pick(s.source,period,extra);s.words=grouped(s.base,ids);
   s.printPages=classPrintPages(s.words)
  }
  $('cap').textContent=extra?'每人最多加 '+extra+' 词':'按计划打印';
  $('less').disabled=!extra;
  $('more').disabled=!snapshot.students.some(s=>pick(s.source,period,extra+10).length>s.base.length);
  $('notice').textContent='';options();render()
 }
 $('less').onclick=()=>{extra=Math.max(0,extra-10);refresh()};
 $('more').onclick=()=>{extra+=10;refresh()};
 function options(){
  $('capbox').hidden=period===2;
  tabs('period',period);tabs('format',format);
  $('range').textContent=period===2?'汇总各词书中仍不熟悉的词，同词同义只留一次。':'每人按自己的词单分组，每组最多 50 词。加量只影响打印。';
  $('desc').textContent=format?'每人一份 Word，统一压缩为 ZIP，方便单独分发。':'双面打印时，每人从新纸正面开始，奇数页自动补空白。'
 }
 function sync(){
  const ms=picked(),ids=new Set(ms.map(s=>s.id)),n=ms.length,k=eligible().length;
  const total=ms.reduce((v,m)=>v+m.words.length,0);
  [...$('students').children].forEach(b=>b.setAttribute('aria-pressed',String(ids.has(b.dataset.id))));
  $('selected').textContent=snapshot?n+' / '+snapshot.students.length+' 人':'';
  $('all').disabled=allMode||!k;$('none').disabled=!n;
  $('summary').innerHTML=n?'<b>'+n+'</b> 人 · <b>'+total.toLocaleString('en-US')+'</b> 词<small>'+(format?n+' 份 Word · 1 个压缩包':'1 份 Word · 约 '+ms.reduce((a,m)=>a+m.printPages,0)+' 页')+'</small>':snapshot?(k?'请选择学生<small>点击姓名可多选</small>':'暂无可下载的生词'):'';
  const choice=selection(ms);
  $('filename').hidden=!n;
  $('filename').textContent=sheetFilename(choice,!!format);
  $('verb').textContent=choice.wholeClass?'下载全班生词单':n>1?'下载所选生词单':'下载生词单';
  $('download').disabled=busy||!n
 }
 function render(){
  const day=s=>s.slice(5).replace('-','/');
  $('date').textContent=period===2?'所有词书':period===1?snapshot.week.slice(0,7):day(snapshot.week)+' — '+day(snapshot.end);
  $('students').replaceChildren(...snapshot.students.map(m=>{
   const b=document.createElement('button');b.className='person';b.disabled=!m.words.length;b.dataset.id=m.id;
   b.innerHTML='<b></b><small></small><span class="tick">'+icon('check')+'</span>';
   b.querySelector('b').textContent=m.name;
   b.querySelector('small').textContent=m.words.length?m.words.length+' 词':m.base.length?'无所选组':'暂无生词';
   b.onclick=()=>{
    if(allMode){allMode=false;marks=new Set(eligible().map(s=>s.id))}
    if(marks.has(m.id))marks.delete(m.id);else marks.add(m.id);
    $('notice').textContent='';sync()
   };
   return b
  }));
  const skip=snapshot.students.length-eligible().length;
  $('empty').hidden=!skip;$('empty').textContent=skip+' 人没有可打印的所选词汇，自动跳过。';
  sync()
 }
 async function load(){
  const id=++request;
  snapshot=null;$('date').textContent='';$('notice').textContent='正在读取班级生词…';
  $('students').replaceChildren();$('empty').hidden=true;
  $('scroll').scrollTop=0;options();sync();
  extra=0;ids=null;$('partsPrint').replaceChildren();
  try{
   const [result,mark]=await Promise.all([
    api('/rest/v1/rpc/rw_sheet_scopes','POST',{p_cohort:cohort}),
    logo||fetch(new URL('./assets/brand/apple-touch-icon.png',import.meta.url)).then(async r=>{
     if(!r.ok)throw Error('logo');return new Uint8Array(await r.arrayBuffer())
    })
   ]);
   if(id!==request||!dialog.open)return;
   if(result.cohort!==cohort||!Array.isArray(result.students)||
      result.students.some(m=>!m.id||!Array.isArray(m.words)||m.words.some(w=>!w.en||!w.zh)))throw Error('snapshot');
   for(const s of result.students)s.source=taskWords(s.words,result.week);
   result.students.sort((a,b)=>a.name.localeCompare(b.name,'zh-CN'));
   logo=mark;snapshot=result;refresh()
  }catch(e){
   if(id!==request||!dialog.open)return;
   snapshot=null;sync();$('notice').textContent='读取失败，请检查网络或登录状态。';
   const retry=document.createElement('button');retry.className='link';retry.textContent='重试';retry.onclick=load;$('notice').append(retry)
  }
 }
 $('all').onclick=()=>{allMode=true;marks.clear();$('notice').textContent='';sync()};
 $('none').onclick=()=>{allMode=false;marks.clear();$('notice').textContent='';sync()};
 $('grade').onchange=e=>{cohort=e.target.value;allMode=true;marks.clear();load()};
 [...$('period').children].forEach((b,i)=>b.onclick=()=>{if(period!==i){period=i;extra=0;ids=null;options();refresh()}});
 [...$('format').children].forEach((b,i)=>b.onclick=()=>{format=i;options();if(snapshot)$('notice').textContent='';sync()});
 $('download').onclick=async()=>{
  if(busy||!snapshot||!picked().length)return;
  busy=true;const id=request,students=picked();
  $('scroll').inert=true;$('grade').disabled=true;$('download').disabled=true;$('verb').textContent='正在生成…';
  $('notice').textContent='';
  try{
   const file=await classWordFiles(selection(students),!!format,logo);
   if(id!==request||!dialog.open)return;
   const url=URL.createObjectURL(file.blob),a=document.createElement('a');
   a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),60000);
   $('notice').textContent='已生成 '+students.length+' 人的生词单，请查看浏览器下载。'
  }catch(e){$('notice').textContent='生成失败，请重试或减少选择人数。'}
  finally{busy=false;$('scroll').inert=false;$('grade').disabled=false;sync()}
 };
 dialog.showModal();await load()
}
