import {pick,ranges,taskWords,grouped,groupPicker} from './sheet-selection.mjs?v=print11';
import {saveSheet,sheetFaces} from './screening-word.mjs?v=print11';
export async function weeklyPrint(api,name){
 const d=document.createElement('dialog');
 d.style.cssText='border:0;border-radius:18px;width:min(92vw,380px);padding:18px;color:#16375a;background:white';
 d.innerHTML='<div style="display:flex;align-items:center;justify-content:space-between"><strong>打印生词单</strong><button class="soft">关闭</button></div><p role="status">正在读取生词…</p><section hidden><div id="choices" style="display:grid;gap:6px"></div><div id="partsPrint"></div><div id="adjust" style="margin-top:10px;text-align:center"><button class="soft">− 10</button>　<span></span>　<button class="soft">＋ 10</button></div><p style="text-align:center"></p><button class="primary" style="width:100%">下载 Word</button></section>';
 document.body.append(d);d.onclose=()=>d.remove();d.showModal();
 const [exit,less,more,save]=d.querySelectorAll('button'),status=d.querySelector('p');
 const lab=document.createElement('button');lab.textContent='生词记忆练习　›';lab.className='primary';lab.style.cssText='width:100%;margin-top:12px'
 d.append(lab);lab.onclick=async()=>{try{const {practice}=await import('./practice-sheet.mjs?v=print11');d.close();practice(api,null,name)}catch{status.textContent='加载失败，请重试'}}
 exit.onclick=()=>d.close();
 try{
  const data=await api('/rest/v1/rpc/rw_sheet_scopes','POST',{});
  if(!d.open)return;
  const rows=taskWords(data.students[0]?.words||[],data.week);
  status.textContent=data.week+' — '+data.end;
  const panel=d.querySelector('section');
  panel.hidden=false;
  let ids=null,i=0,extra=0,selected=[];
  const tabs=ranges.map((title,j)=>{
   const b=document.createElement('button');b.textContent=title+'　'+pick(rows,j).length+' 词';
   b.onclick=()=>{i=j;extra=0;ids=null;render()};panel.firstChild.append(b);return b
  });
  function render(){
   tabs.forEach((b,j)=>{b.className=j===i?'primary':'soft';b.setAttribute('aria-pressed',j===i)});
   const base=pick(rows,i,extra)
   if(base.length<=50)ids=null
   groupPicker(d.querySelector('#partsPrint'),base.length,ids,next=>{ids=next;render()})
   selected=grouped(base,ids);
   d.querySelector('#adjust').hidden=i===2;
   less.disabled=!extra;more.disabled=pick(rows,i,extra+10).length===base.length;
   d.querySelector('#adjust span').textContent=extra?'已加 '+(base.length-pick(rows,i).length)+' 词':'仅打印加量';
   panel.querySelector('p').textContent=selected.length?selected.length+' 词 · '+sheetFaces(selected)+' 面':base.length?'请选择打印分组':'该范围暂无生词';
   save.disabled=!selected.length
  }
  less.onclick=()=>{extra=Math.max(0,extra-10);render()};
  more.onclick=()=>{extra+=10;render()};render();
  save.onclick=async()=>{panel.inert=true;try{await saveSheet(name||data.students[0].name,['本周','本月','全部'][i]+'生词表',selected)}catch(e){status.textContent=e.message}finally{panel.inert=false}}
 }catch(e){status.textContent=e.message}
}
