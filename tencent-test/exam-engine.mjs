const grades=['七年级','八年级','九年级'];
export function grade(s){
 const g=String(s).match(/(?:g|grade\s*|初)([789])|([七八九])[上下年]|初([一二三])/i);
 return g?grades[g[1]?Number(g[1])-7:g[2]?'七八九'.indexOf(g[2]):'一二三'.indexOf(g[3])]:''
}
export function parseExam(text,name){
 const heading=name+' '+text.slice(0,300);
 let type=/完[型形]|cloze/i.test(name)?'完形':/阅读/i.test(name)?'阅读':'文章',parts=[],current;
 const add=()=>{current={type,正文:[],选项:[],id:parts.length+1};parts.push(current)};
 for(let line of text.normalize('NFKC').replace(/([a-z])-\n([a-z])/g,'$1$2').split(/\n/)){
  line=line.trim();
  if(/^(?:第.{1,4}部分\s*)?(?:参考答案|答案(?:及解析|解析|汇总)?\s*(?:$|[:一二三0-9])|answer key|试题解析)/i.test(line))break;
  const kind=line.match(/^(?:[一二三四五六七八九十IVX\d.、:()第部分题\s-]*)(完[型形](?:填空)?|阅读理解|阅读下面|语法填空|书面表达|听力|cloze|reading comprehension)/i);
  if(kind){
   type=/完|cloze/i.test(kind[1])?'完形':/阅读|reading/i.test(kind[1])?'阅读':'忽略';current=null;continue
  }
  if(/^(?:G[789]|[七八九]年级|初[一二三]).*(?:试卷|考试|期中|期末)/i.test(line))continue;
  if(type==='忽略'||/^(?:解析|答案|【解析|【答案|第\s*\d+\s*页)/.test(line))continue;
  if(/^(?:passage\s*)?[A-F\d][.:]?$/i.test(line)||/^Passage\s+\w+/i.test(line)){current=null;continue}
  const pieces=line.split(/(?:^|\s)(?:\(?\s*\d{1,3}\s*[.)、]?\s*)?[A-D][.)、]\s*/);
  if(!/[A-Za-z]{2}/.test(line))continue;
  if(!current)add();
  if(pieces[0])current.正文.push(pieces[0]);
  current.选项.push(...pieces.slice(1))
 }
 if(!parts.length)throw Error('没有找到可读取的英文正文。请使用可复制文字的 PDF 或 Word 文档。');
 return {grade:grade(heading),phase:heading.match(/期[中末]/)?.[0]||'',parts}
}
const irregular=new Map(Object.entries({went:'go',gone:'go',was:'be',were:'be',is:'be',are:'be',am:'be',been:'be',did:'do',done:'do',had:'have',has:'have',took:'take',taken:'take',saw:'see',seen:'see',made:'make',gave:'give',given:'give',found:'find',children:'child',men:'man',women:'woman',feet:'foot',mice:'mouse',bought:'buy',taught:'teach',wrote:'write',written:'write',ran:'run',said:'say',told:'tell',thought:'think',knew:'know',came:'come',got:'get',felt:'feel',ate:'eat',became:'become',brought:'bring'}));
const names=/^(?:Tom|Mary|Lucy|Mike|Jack|John|Jenny|Lily|Bob|Alice|Jim|David|Peter|Linda|Sam|Lisa|Tony|Paul|Mr|Mrs|Ms|Miss)$/;
const key=w=>w.en.trim().toLowerCase();
function lemma(raw,dict){
 const s=raw.toLowerCase().replace(/['’]s$/,'');
 const stem=s.replace(/(ing|ed)$/,'');
 return [irregular.get(s),s,s.replace(/(ies|ied)$/,'y'),stem,stem!==s?stem+'e':null,stem.replace(/(.)\1$/,'$1'),s.replace(/s$/,''),s.replace(/es$/,'')].find(x=>x&&dict.has(x))||s
}
export function analyze(parsed,books){
 const dict=new Map(),known=new Map(),words=new Map(),details=[];
 for(const b of books)for(const w of b.words){
  if(!w.en||!w.zh)continue;
  const k=key(w);
  if(!dict.has(k)||(!b.lookupOnly&&b.grade===parsed.grade)||(!dict.get(k).example&&w.example&&dict.get(k).zh===w.zh))dict.set(k,w);
  if(!b.lookupOnly&&(b.grade===parsed.grade||b.grade==='通用类')){
   if(!known.has(b.purpose))known.set(b.purpose,new Set());
   known.get(b.purpose).add(k)
  }
 }
 if(!dict.size)throw Error('词库为空，请刷新重试');
 let total=0,hits=0,end=0;
 for(const p of parsed.parts)for(const area of ['正文','选项']){
  const count=new Map();
  for(const line of p[area]){
   for(const raw of line.replace(/\bleft(?=\s+(?:home|school|the\s+(?:room|house)|for|early|yesterday)\b)/gi,'leave').replace(/\bP\s*\.\s*E\.?/gi,'').match(/[A-Za-z]+(?:['’][a-z]+)?/g)||[]){
    if(names.test(raw)||(/^[b-hj-z]$/i.test(raw)))continue;
    const k=lemma(raw,dict);
    count.set(k,(count.get(k)||0)+1)
   }
  }
  const n=[...count.values()].reduce((a,b)=>a+b,0);if(!n)continue;
  const matches=k=>p.type==='文章'?[...known.values()].some(set=>set.has(k)):known.get(p.type)?.has(k);
  const missing=[...count].filter(([k])=>!matches(k)).sort((a,b)=>b[1]-a[1]);
  const before=n-missing.reduce((a,[,freq])=>a+freq,0),extra=new Set();
  let after=before;
  for(const [k,freq] of missing){
   if(after*100>=95*n)break;
   extra.add(k);after+=freq
  }
  for(const k of count.keys()){
   if(!matches(k)&&!extra.has(k))continue;
   if(!words.has(k)){
    const w=dict.get(k);
    words.set(k,{en:w?.en||k,pos:w?.pos||'',zh:w?.zh||'待核对',phonetic:w?.phonetic||w?.source_phonetic,forms:w?.forms,example:w?.example,translation:w?.translation,passage:p.id,number:words.size+1,types:[],added:false})
   }
   const item=words.get(k);
   if(extra.has(k)){item.added=true;if(!item.types.includes(p.type))item.types.push(p.type)}
  }
  total+=n;hits+=before;end+=after;
  details.push({title:'P'+p.id+' · '+p.type+' · '+area,n,before,after,extra:extra.size})
 }
 if(!total)throw Error('没有识别到有效词汇');
 return {total,hits,end,words:[...words.values()],details,grade:parsed.grade,phase:parsed.phase}
}
