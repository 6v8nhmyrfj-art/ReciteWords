import {selfVocab,bookName,percentage,dateLabel,attachVocabStyles} from './self-vocab.mjs?v=screen-audio-1213';
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
export async function teacherSelfVocab(api,student){
 attachVocabStyles();
 const d=node('dialog',null,'tw-dialog vd-history'),head=node('div',null,'tw-head'),body=node('div', '正在读取…');
 const button=(text,fn)=>{const b=node('button',text);b.type='button';b.onclick=fn;return b};
 head.append(node('h2',student.name+' · 自主词汇测试'),button('关闭',()=>d.close()));d.append(head,body);document.body.append(d);d.onclose=()=>d.remove();d.showModal();
 async function load(){
  try{
   const books=await selfVocab(api,'list',{p_student:student.id});if(!d.open)return;
   body.replaceChildren();
   const latest=books.flatMap(b=>b.history.map(r=>({...r,title:bookName(b)}))).sort((a,b)=>b.at.localeCompare(a.at))[0];
   if(latest){const summary=node('div',null,'vd-overview');summary.append(node('small','最近测试'),node('h2',percentage(latest.correct,latest.total)),node('p',latest.title+' · '+latest.correct+'/'+latest.total+' · '+dateLabel(latest.at)));body.append(summary)}
   body.append(node('h3','按词书查看'));
   for(const book of books){
    const detail=node('details',null,'vd-choose'),summary=node('summary'),first=book.history[0];
    summary.append(node('strong',bookName(book)),node('small',first?dateLabel(first.at)+' · '+percentage(first.correct,first.total):book.in_progress?'正在测试':'尚未测试'));
    detail.append(summary);
    for(const r of book.history){
     const row=node('div',null,'tw-detail-row');row.append(node('strong',dateLabel(r.at)+' · '+percentage(r.correct,r.total)),node('small','自评认识 '+r.correct+'/'+r.total+' · 原生词 '+r.unknown_correct+'/'+r.unknown_total+' · 熟词抽查 '+r.known_correct+'/'+r.known_total));detail.append(row)
    }
    if(!book.history.length)detail.append(node('p','暂无自主测试记录'));
    body.append(detail);
   }
   if(!books.length)body.append(node('p','暂无词书'));
  }catch(e){body.replaceChildren(node('p','读取失败：'+e.message),button('重试',load))}
 }
 await load();
}
