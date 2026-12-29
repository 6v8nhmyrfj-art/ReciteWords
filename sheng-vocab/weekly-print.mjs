import {saveSheet} from './screening-word.mjs?v=month50';
export async function weeklyPrint(api,name){
 const d=document.createElement('dialog');
 d.style.cssText='border:0;border-radius:18px;width:min(92vw,380px);padding:18px;color:#16375a;background:white';
 d.innerHTML='<div style="display:flex;align-items:center;justify-content:space-between"><strong>本周生词单</strong><button class="soft">关闭</button></div><p role="status">正在读取生词…</p><div hidden><label><input type="checkbox" style="width:auto" checked> 包含本月之前的生词</label><p></p><input style="width:100%" aria-label="打印词数" type="range" min="1"><p style="display:flex;gap:10px;align-items:center;justify-content:space-between"><button class="soft">− 10</button><b></b><button class="soft">＋ 10</button></p><button class="primary" style="width:100%">下载 Word · 每面 50 词</button></div>';
 document.body.append(d);d.onclose=()=>d.remove();d.showModal();
 const [exit,less,more,save]=d.querySelectorAll('button'),[month,number]=d.querySelectorAll('input'),status=d.querySelector('p');
 const lab=document.createElement('button');lab.textContent='生词记忆练习　›';lab.className='primary';lab.style.cssText='width:100%;margin-top:12px'
 status.before(lab);lab.onclick=async()=>{try{const {practice}=await import('./practice-sheet.mjs?v=labqty50');d.close();practice(api,null,name)}catch{status.textContent='加载失败，请重试'}}
 exit.onclick=()=>d.close();
 try{
  const rows=await api('/rest/v1/rpc/rw_learning_profile','POST',{p_view:'weekly_sheet'});
  if(!d.open)return;
  if(!rows.length){status.textContent='本月暂无可打印的生词';return}
  const current=rows.filter(w=>w.current);
  status.textContent='本周筛出 '+rows.filter(w=>w.screened).length+' 词 · 本月可选 '+rows.length+' 词';
  d.lastChild.hidden=false;month.disabled=!current.length;
  function count(n){
   const cap=month.checked?rows.length:current.length;
   number.max=cap;number.value=Math.max(1,Math.min(cap,n));
   less.disabled=+number.value<=1;more.disabled=+number.value>=cap;
   d.querySelector('b').textContent=number.value+' 词 · '+Math.ceil(+number.value/50)+' 面'
  }
  less.onclick=()=>count(+number.value-10);more.onclick=()=>count(+number.value+10);
  number.oninput=()=>count(+number.value);month.onchange=()=>count(200);count(200);
  save.onclick=async()=>{save.disabled=true;try{await saveSheet(name||'我的','本周生词表',(month.checked?rows:current).slice(0,+number.value))}catch(e){status.textContent=e.message}finally{save.disabled=false}}
 }catch(e){status.textContent=e.message}
}
