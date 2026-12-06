// Display-only names: retain authoritative titles, IDs, editions and progress keys.
export function shortBookTitle(b={}){
 if(/词汇手册\d+$/.test(b.title||''))return b.title;
 const full=[b.title,b.book].filter(Boolean).join(' '),grade=({'七年级':'G7','八年级':'G8','九年级':'G9'})[b.grade||full.match(/[七八九]年级/)?.[0]]||full.match(/\bG[789]\b/i)?.[0]?.toUpperCase()||'通用';
 const explicit=b.word_count??b.count??b.words?.length??b.summary?.total;
 const breakdown=full.includes('｜')?[...full.matchAll(/(\d+)\s*(?:词|短语|句型|条)/g)].map(x=>Number(x[1])):[];
 const count=Number.isFinite(Number(explicit))&&explicit!=null?Number(explicit):breakdown.length?breakdown.reduce((a,b)=>a+b,0):'';
 const purpose=/不规则动词/.test(full)?'不规则动词':/基础时态|核心动词库/.test(full)?'时态动词':/完[型形]/.test(full)?'完型':/写作|作文/.test(full)||b.category==='writing'?'写作':/阅读/.test(full)?'阅读':null;
 if(!purpose)return (b.title||b.book||'未命名词书').replace(/20\d{2}年?[春秋冬夏]季?[｜|·\s]*/g,'').trim();
 return grade+purpose+count+(/动词/.test(purpose)?'词':'高频词');
}
export function bookDescription(b){return [b.title,b.book&&b.book!==b.title?b.book:null].filter(Boolean).join(' · ')}
export function shortInstructions(text='',limit=40){const sentences=text.trim().match(/[^。！？!?]+[。！？!?]?/g)||[];let s=sentences.slice(0,2).join('');if(s.length>limit)s=s.slice(0,limit-1)+'…';return s}
