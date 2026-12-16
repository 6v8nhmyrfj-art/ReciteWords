import {screeningPhonetic} from './screening-phonetics.mjs';
import {partOfSpeech,singleWord} from './word-context.mjs?v=books-periods-20261106';
import {wordChanges} from './screening-word.mjs?v=book-print-1216';

const printer='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round"><path d="M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zM16 11h2"/></svg>';
const logo='<svg xmlns="http://www.w3.org/2000/svg" viewBox="194 196 867 678" role="img" aria-label="盛老师英语 S 标志"><path fill="#1764C0" d="M1037 220 956 368H640C558 368 518 394 518 430C518 462 542 468 600 468H778C918 468 974 508 974 593C974 734 849 850 677 850H218L317 698H666C729 698 769 676 769 639C769 609 746 606 690 606H526C402 606 323 567 323 477C323 335 461 220 626 220Z"/></svg>';
const formats=['中英对照','默写英文','默写中文'];
const escape=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

export function printBookButton(name,words,decisions){
 let link=document.getElementById('bp-style');
 if(!link){
  link=document.createElement('link');link.id='bp-style';link.rel='stylesheet';
  link.href='./book-print.css?v=book-print-1216';document.head.append(link);
 }
 const button=document.createElement('button');
 button.type='button';button.className='bp-print';button.innerHTML=printer+'打印词书';
 button.disabled=!words?.length;
 button.onclick=()=>{
  if(!link.sheet){alert('打印样式尚未加载，请稍后重试或刷新页面。');return}
  if(!document.getElementById('bp'))openPrint(escape(name),words,decisions);
 };
 return button;
}

function entry(w,index){
 const word=singleWord(w)&&!['phrase','sentence'].includes(w.kind);
 const pos=word?partOfSpeech(w):'';
 const label=pos&&pos!=='词性待补充'&&!w.zh.trim().startsWith(pos)?pos+' ':'';
 return {number:index+1,wide:!word,sentence:w.kind==='sentence'||w.en.length>40,
  en:escape(w.en),zh:escape(label+w.zh),ipa:escape(screeningPhonetic(w)),
  changes:word?escape(wordChanges({...w,pos})):''};
}

function cells(w,format){
 if(!w)return '<td></td><td></td>';
 const no='<em>'+String(w.number).padStart(3,'0')+'</em>';
 const blank='<span class="blank"></span>';
 const info=[w.ipa,w.changes].filter(Boolean).join('　');
 const english=format===1?'<div class="line">'+no+blank+'</div>':
  no+'<b>'+w.en+'</b>'+(info?'<small>'+info+'</small>':'');
 return '<td>'+english+'</td><td>'+(format===2?blank:w.zh)+'</td>';
}

function paper(title,format,wide,description,rows,page){
 const heads='<th>序号 · '+(format===1?'英文默写':'英文 / 音标')+'</th><th>'+(format===2?'中文默写':'中文释义')+'</th>';
 return '<div class="bp-paper"><h1>'+title+'</h1><div class="desc">'+formats[format]+'　·　'+description+'</div>'+
  '<table><thead><tr>'+heads.repeat(wide?1:2)+'</tr></thead><tbody>'+rows+'</tbody></table>'+
  '<footer>'+logo+'<span>盛经天 Shane　·　'+title+'　｜　第 '+page+' 页</span></footer></div>';
}

// Measure in the same physical columns as the printed document. Pair adjacent
// columns only after choosing the page break, retaining top-to-bottom order.
function paginate(title,items,format,personal,probe){
 const chunks=[];
 for(let first=0;first<items.length;){
  // Avoid a new page per short phrase when books alternate entry types.
  const wide=items.slice(first,first+50).some(w=>w.sentence||w.wide&&w.en.length>24);
  let last=first+(wide?25:50);
  if(!wide){
   while(last<items.length&&!items.slice(last,last+50).some(w=>w.sentence||w.wide&&w.en.length>24))last+=50;
  }
  const group=items.slice(first,last);
  const markup=group.map(w=>cells(w,format));
  const tr=(w,content)=>'<tr'+(w.sentence?' class="sentence"':'')+'>'+content+'</tr>';
  const rows=markup.map((html,i)=>tr(group[i],html+(wide?'':cells(null)))).join('');
  probe.innerHTML=paper(title,format,wide,'第 0001–0002 条',rows,'888 / 888');
  const body=probe.querySelector('tbody');
  const available=probe.querySelector('footer').getBoundingClientRect().top-body.getBoundingClientRect().top-15;
  const heights=Array.from(body.rows,r=>r.getBoundingClientRect().height);
  for(let i=0;i<group.length;){
   let count=Math.min(group.length-i,wide?25:50),left;
   while(count>0){
    left=wide?count:Math.ceil(count/2);
    let height=0;
    for(let j=0;j<left;j++)height+=Math.max(heights[i+j],!wide&&j+left<count?heights[i+j+left]:0);
    if(height<=available)break;
    count--;
   }
   if(!count)throw new Error('第 '+group[i].number+' 条内容过长，请缩小范围或联系老师检查词条。');
   let html='';
   for(let j=0;j<left;j++){
    const other=wide?'':j+left<count?markup[i+j+left]:cells(null);
    html+=tr(group[i+j],markup[i+j]+other);
   }
   const description=personal?'我的生词 · '+count+' 条':'第 '+group[i].number+'–'+group[i+count-1].number+' 条';
   chunks.push({wide,description,html});i+=count;
  }
  first=last;
 }
 probe.replaceChildren();
 return chunks.map((c,i)=>paper(title,format,c.wide,c.description,c.html,(i+1)+' / '+chunks.length));
}

function openPrint(title,words,decisions){
 const modal=document.createElement('dialog'),output=document.createElement('div'),probe=document.createElement('div');
 modal.id='bp';modal.setAttribute('aria-labelledby','bp-heading');
 output.className='bp-pages';probe.className='bp-probe';probe.setAttribute('aria-hidden','true');
 modal.innerHTML=`
<div class="controls"><div class="bp-bar"><div><h1 id="bp-heading">打印词书</h1><small>${title}　/　A4 纵向</small></div><button class="close" aria-label="关闭" ><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6L18 18M6 18L18 6"/></svg></button></div>
<h3>打印范围</h3><div class="seg" id="bp-range"></div>
<div id="bp-bounds" class="ranges" hidden>第<input type="number" min="1" max="${words.length}" value="1" aria-label="起始序号" inputmode="numeric" id="bp-start">至<input type="number" min="1" max="${words.length}" value="${Math.min(20,words.length)}" aria-label="结束序号" inputmode="numeric" id="bp-end">条</div>
<h3>打印版式</h3><div class="seg" id="bp-format"></div><div class="err" id="bp-error" role="alert"></div></div>
<div class="preview" id="bp-preview"><div class="pager" id="bp-pages"></div><div tabindex="0" role="button" aria-label="放大或缩小预览" id="bp-frame" class="frame"></div></div>
<div class="foot"><div><b id="bp-summary" aria-live="polite"></b><small>可用系统打印或另存 PDF</small></div><button class="solid" id="bp-send">${printer}打印</button></div>`;
 const $=id=>modal.querySelector('#bp-'+id);
 const pageStyle=document.createElement('style');
 pageStyle.textContent='@page{size:A4 portrait;margin:0}';
 document.head.append(pageStyle);document.body.append(output,modal,probe);
 document.body.classList.add('bp-active');
 let scope=0,format=0,sheet=0,sheets=[],timer;
 function segment(id,labels,change){
  const group=$(id);
  labels.forEach((label,i)=>{
   const button=document.createElement('button');button.type='button';button.textContent=label;
   button.classList.toggle('on',i===0);button.setAttribute('aria-pressed',String(i===0));
   button.onclick=()=>{
    for(const b of group.children){b.classList.toggle('on',b===button);b.setAttribute('aria-pressed',String(b===button))}
    change(i);update();
   };
   group.append(button);
  });
 }
 const frame=$('frame');
 function scale(){
  const p=frame.firstElementChild;
  if(!modal.open||!p)return;
  const k=frame.classList.contains('zoom')?1:Math.min(1,frame.clientWidth/p.offsetWidth);
  p.style.transform='scale('+k+')';frame.style.height=Math.ceil(p.offsetHeight*k)+'px';
 }
 function draw(){
  $('pages').innerHTML='<button>上一页</button><span>预览　'+(sheet+1)+' / '+sheets.length+'</span><button>下一页</button>';
  const [prev,next]=$('pages').querySelectorAll('button');
  prev.disabled=sheet===0;next.disabled=sheet===sheets.length-1;
  prev.onclick=()=>{sheet--;draw()};next.onclick=()=>{sheet++;draw()};
  frame.innerHTML=sheets[sheet];frame.classList.remove('zoom');frame.scrollTo(0,0);scale();
 }
 function update(){
  clearTimeout(timer);
  const l=$('start').valueAsNumber,r=$('end').valueAsNumber;
  $('bounds').hidden=scope!==1;
  $('send').disabled=true;$('preview').hidden=true;$('error').textContent='';
  sheets=[];output.replaceChildren();frame.replaceChildren();
  if(scope===1&&!(Number.isInteger(l)&&Number.isInteger(r)&&l>=1&&r>=l&&r<=words.length)){
   $('error').textContent='请填写 1–'+words.length+' 之间的序号，结束序号不能小于起始序号。';
   $('summary').textContent='请调整范围';return;
  }
  $('summary').textContent='正在排版…';
  timer=setTimeout(()=>{
   if(!modal.open)return;
   try{
    const selected=[];
    words.forEach((w,i)=>{
     if(scope===1&&(i<l-1||i>=r))return;
     if(scope===2&&decisions.get(i)!==false)return;
     selected.push(entry(w,i));
    });
    if(!selected.length){$('summary').textContent='0 个生词';$('error').textContent='这本词书还没有标记为不熟悉的词。';return}
    sheets=paginate(title,selected,format,scope===2,probe);
    output.innerHTML=sheets.join('');sheet=0;
    $('summary').textContent=selected.length+' 个词条 · '+sheets.length+' 页';
    $('preview').hidden=false;draw();$('send').disabled=false;
   }catch(e){
    probe.replaceChildren();$('summary').textContent='暂时无法打印';$('error').textContent=e.message;
   }
  },scope===1?100:0);
 }
 segment('range',decisions?['全书','指定范围','我的生词']:['全书','指定范围'],i=>scope=i);
 segment('format',formats,i=>format=i);
 $('start').oninput=$('end').oninput=update;
 frame.onclick=()=>{frame.classList.toggle('zoom');frame.scrollTo(0,0);scale()};
 frame.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();frame.click()}};
 $('send').onclick=()=>{if(sheets.length)window.print()};
 modal.querySelector('.close').onclick=()=>modal.close();
 window.addEventListener('resize',scale);
 modal.onclose=()=>{
  clearTimeout(timer);window.removeEventListener('resize',scale);
  document.body.classList.remove('bp-active');
  modal.remove();probe.remove();output.remove();pageStyle.remove();
 };
 modal.showModal();update();
}
