import {studentSeries} from './book-series.mjs?v=fold1';
import {bookSubcategory} from './book-label.mjs?v=exam-pack-1213';
const E=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n};
export function classifyBook(b){const text=[b.title,b.book].filter(Boolean).join(' ');return {grade:(b.grade==='通用类'?'通用':b.grade)||text.match(/[七八九]年级/)?.[0]||'通用',purpose:/完[型形]|基础突破词汇手册|进阶提升词汇手册|高分冲刺词汇手册/.test(text)?'完型':b.category==='writing'||/写作|作文/.test(text)?'写作':'阅读',subcategory:bookSubcategory(b)}}
export function bookFilter({items,container,state={},preferredGrade,render}){
 if(!document.getElementById('book-filter-css')){const l=E('link');l.id='book-filter-css';l.rel='stylesheet';l.href='./book-filter.css?v=exam-pack-1213';document.head.append(l)}
 const root=E('div');root.className='bf-root';container.append(root);
 function draw(){
  root.replaceChildren();const grades=['七年级','八年级','九年级','通用'].filter(g=>g==='通用'||items.some(b=>classifyBook(b).grade===g));
  if(!grades.length){root.append(E('p','暂无词书'));return}
  if(!grades.includes(state.grade))state.grade=grades.includes(preferredGrade)?preferredGrade:grades[0];
  const gradeBooks=items.filter(b=>classifyBook(b).grade===state.grade),purposes=['完型','阅读','写作'];
  if(!gradeBooks.some(b=>classifyBook(b).purpose===state.purpose))state.purpose=purposes.find(p=>gradeBooks.some(b=>classifyBook(b).purpose===p))||'阅读';
  function buttons(label,values,selected,onSelect,count){const bar=E('div');bar.className='bf-bar';bar.setAttribute('role','group');bar.setAttribute('aria-label',label);for(const value of values){const n=count(value),b=E('button',value==='通用'?'通用类':value);b.type='button';b.setAttribute('aria-pressed',String(value===selected));b.disabled=!n&&value!=='通用';b.onclick=()=>{onSelect(value);draw()};bar.append(b)}root.append(bar)}
  buttons('按年级筛选',grades,state.grade,g=>{state.grade=g;state.subcategory=''},g=>items.filter(b=>classifyBook(b).grade===g).length);
  buttons('按用途筛选',purposes,state.purpose,p=>{state.purpose=p;state.subcategory=''},p=>gradeBooks.filter(b=>classifyBook(b).purpose===p).length);
  const filtered=gradeBooks.filter(b=>classifyBook(b).purpose===state.purpose),folders=new Map();
  for(const b of filtered){const name=bookSubcategory(b);if(name){if(!folders.has(name))folders.set(name,[]);folders.get(name).push(b)}}
  for(const [name,entries] of folders)if(entries.length>=3)folders.delete(name);
  if(!folders.has(state.subcategory))state.subcategory='';
  const selected=state.subcategory?folders.get(state.subcategory):filtered.filter(b=>!folders.has(bookSubcategory(b)));
  const caption=E('small',(state.grade==='通用'?'通用类':state.grade)+' · '+state.purpose+(state.subcategory?' · '+state.subcategory:'')+' · '+(state.subcategory?selected.length:filtered.length)+' 本'),list=E('div');caption.className='bf-caption';list.className='bf-list';
  if(state.subcategory){const back=E('button','‹ 返回'+state.purpose+'词书');back.type='button';back.className='bf-folder-back';back.onclick=()=>{state.subcategory='';draw()};root.append(back)}
  root.append(caption);
  if(!state.subcategory&&folders.size){const grid=E('div');grid.className='bf-folders';for(const [name,entries] of folders){const folder=E('button');folder.type='button';folder.className='bf-folder';folder.append(E('span','▱'),E('strong',name),E('small',entries.length+' 本 ›'));folder.onclick=()=>{state.subcategory=name;draw()};grid.append(folder)}root.append(grid)}
  root.append(list);studentSeries(list,selected,state,render);if(!filtered.length)list.append(E('p','暂无'+(state.grade==='通用'?'通用类':state.grade)+'词书；可从老师的词书中添加。'));

 }draw();return root;
}
