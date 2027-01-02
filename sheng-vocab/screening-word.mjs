import {screeningPhonetic} from './screening-phonetics.mjs';
const irregularVerbs = {"be":{"past":"was/were","past_participle":"been"},"do":{"past":"did","past_participle":"done"},"go":{"past":"went","past_participle":"gone"},"buy":{"past":"bought","past_participle":"bought"},"eat":{"past":"ate","past_participle":"eaten"},"get":{"past":"got","past_participle":"got"},"pay":{"past":"paid","past_participle":"paid"},"put":{"past":"put","past_participle":"put"},"run":{"past":"ran","past_participle":"run"},"say":{"past":"said","past_participle":"said"},"see":{"past":"saw","past_participle":"seen"},"win":{"past":"won","past_participle":"won"},"come":{"past":"came","past_participle":"come"},"draw":{"past":"drew","past_participle":"drawn"},"fall":{"past":"fell","past_participle":"fallen"},"feel":{"past":"felt","past_participle":"felt"},"find":{"past":"found","past_participle":"found"},"give":{"past":"gave","past_participle":"given"},"grow":{"past":"grew","past_participle":"grown"},"have":{"past":"had","past_participle":"had"},"hear":{"past":"heard","past_participle":"heard"},"keep":{"past":"kept","past_participle":"kept"},"know":{"past":"knew","past_participle":"known"},"lend":{"past":"lent","past_participle":"lent"},"lose":{"past":"lost","past_participle":"lost"},"make":{"past":"made","past_participle":"made"},"meet":{"past":"met","past_participle":"met"},"read":{"past":"read","past_participle":"read"},"send":{"past":"sent","past_participle":"sent"},"sing":{"past":"sang","past_participle":"sung"},"take":{"past":"took","past_participle":"taken"},"tell":{"past":"told","past_participle":"told"},"wear":{"past":"wore","past_participle":"worn"},"begin":{"past":"began","past_participle":"begun"},"break":{"past":"broke","past_participle":"broken"},"bring":{"past":"brought","past_participle":"brought"},"build":{"past":"built","past_participle":"built"},"catch":{"past":"caught","past_participle":"caught"},"drink":{"past":"drank","past_participle":"drunk"},"drive":{"past":"drove","past_participle":"driven"},"leave":{"past":"left","past_participle":"left"},"speak":{"past":"spoke","past_participle":"spoken"},"spend":{"past":"spent","past_participle":"spent"},"teach":{"past":"taught","past_participle":"taught"},"think":{"past":"thought","past_participle":"thought"},"write":{"past":"wrote","past_participle":"written"},"become":{"past":"became","past_participle":"become"},"choose":{"past":"chose","past_participle":"chosen"},"forget":{"past":"forgot","past_participle":"forgotten"},"understand":{"past":"understood","past_participle":"understood"}};
// A DOCX is an Office Open XML package. Store its UTF-8 parts uncompressed so
// the offline export needs neither a network service nor a third-party script.
function zip(parts,type='application/vnd.openxmlformats-officedocument.wordprocessingml.document'){
 const encoder=new TextEncoder(),local=[],directory=[];let offset=0;
 function header(size,fields){
  const bytes=new Uint8Array(size),v=new DataView(bytes.buffer);
  for(const [at,n,width] of fields)width===2?v.setUint16(at,n,true):v.setUint32(at,n,true);
  return bytes;
 }
 for(const [path,xml] of Object.entries(parts)){
  const name=encoder.encode(path),data=typeof xml==='string'?encoder.encode(xml):xml;let crc=-1;
  for(const b of data){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}crc=~crc;
  const h=header(30,[[0,0x04034b50],[4,20,2],[6,2048,2],[12,33,2],[14,crc],[18,data.length],[22,data.length],[26,name.length,2]]);
  local.push(h,name,data);
  directory.push(header(46,[[0,0x02014b50],[4,20,2],[6,20,2],[8,2048,2],[14,33,2],[16,crc],[20,data.length],[24,data.length],[28,name.length,2],[42,offset]]),name);
  offset+=h.length+name.length+data.length;
 }
 const n=Object.keys(parts).length;
 return new Blob([...local,...directory,header(22,[[0,0x06054b50],[8,n,2],[10,n,2],[12,directory.reduce((a,b)=>a+b.length,0)],[16,offset]])],{type});
}
const irregularPlurals = {hero:'heroes',child:'children',foot:'feet',tooth:'teeth',mouse:'mice',man:'men',woman:'women',person:'people',goose:'geese',ox:'oxen',sheep:'sheep',deer:'deer',fish:'fish',knife:'knives',life:'lives',leaf:'leaves',wolf:'wolves',half:'halves',shelf:'shelves',thief:'thieves',wife:'wives'};
const escape=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function wordChanges(v){
  const key=v.en.trim().toLowerCase();
  const f={...(/(?:^|[\s/])v[.\s/]|^verb$/.test(v.pos||'')?irregularVerbs[key]:null),plural:/(?:^|[\s/])n[.\s/]|^noun$/.test(v.pos||'')?irregularPlurals[key]:null,...v.forms};
  const verb=[f.past,f.past_participle].filter(Boolean).join('–');
  return [verb,f.plural&&'复数 '+f.plural,key==='good'&&/adj/.test(v.pos||'')&&'better – best'].filter(Boolean).join(' · ');
}
const palette=[['1557A0','E5F0FC'],['096B60','E4F4F0'],['65429B','F0EBFA'],['91530A','FFF2DA'],['923966','FDEAF3']];
const levels=['基础突破','进阶提升','高分冲刺'];
const gradeName=t=>t.replace(/([七八九])年级/g,(_,g)=>'G'+('七八九'.indexOf(g)+7));
const bookLabel=t=>gradeName(t).replace('词汇手册','').replace(/^20\d\d年秋季｜/,'').replaceAll('｜',' ').trim();
function prepareSheet(words,defaultBook='',preserve=false){
 const index=new Map(),used=new Set();
 for(const v of words){
  const title=String(defaultBook||v.book||'来源未记录').trim();
  if(!index.has(title)){
   const level=levels.findIndex(x=>title.includes(x)),label=bookLabel(title);
   const tag=level>=0?levels[level].slice(0,2):/雅思/.test(label)?'雅思':
    /95[%％]/.test(label)?(/阅读/.test(label)?'阅补':'完补'):
    /写作|作文/.test(label)?'写作':/阅读/.test(label)?'阅读':/完[形型]/.test(label)?'完形':title==='来源未记录'?'待查':label.slice(0,2);
   let code=tag;
   for(let k=2;used.has(code);k++)code=tag+k;
   used.add(code);
   const [color,fill]=palette[(level>=0?level:index.size+3)%palette.length];
   index.set(title,{code,color,fill,label,count:0,level:level<0?3:level});
  }
  index.get(title).count++;
 }
 const books=[...index.values()].sort((a,b)=>a.level-b.level);
 const entries=words.map(v=>{
  const source=index.get(String(defaultBook||v.book||'来源未记录').trim());
  const num=v.sourceNo??(defaultBook?v.n:undefined)??v.number;
  return {...v,source,original:Number.isInteger(+num)&&+num>0?String(num).padStart(3,'0'):'—',
   change:wordChanges(v)||v.source_forms||'',phonetic:screeningPhonetic(v)};
 });
 // Keep books contiguous, even when the weekly queue mixes several sources.
 if(!preserve)entries.sort((a,b)=>books.indexOf(a.source)-books.indexOf(b.source)||Number(a.original)-Number(b.original));
 return {books,entries};
}
const lineCount=(text,limit)=>String(text||'').split(/\r?\n/).reduce((n,line)=>n+Math.max(1,Math.ceil([...line].reduce((v,c)=>v+(/[^\x00-\xff]/.test(c)?1:/[WMA-Z]/.test(c)?.76:.55),0)/limit)),0);
function entryHeight(v){
 if(!v)return 0;
 return Math.max(445,214*lineCount(v.en,8.4)+(v.phonetic?188*lineCount(v.phonetic,16):0)+(v.change?174*lineCount(v.change,12):0),
  244*lineCount([v.pos,v.zh].filter(Boolean).join(' '),11));
}
const pageBooks=(books,slice)=>books.length<=6?books:books.filter(b=>slice.some(v=>v.source===b));
function layoutSheet(sheet){
 const {books,entries}=sheet,plans=[];
 // Leave room for the source key, the page heading and the section separator.
 const heights=entries.map(entryHeight);
 for(let i=0;i<entries.length;){
  let count=Math.min(50,entries.length-i);
  while(count>2){
   const key=pageBooks(books,entries.slice(i,i+count));
   if(key.length>6){count--;continue}
   const budget=13760-Math.ceil(key.length/3)*(key.some(b=>b.label.length>10)?820:540);
   const half=Math.ceil(count/2);
   let height=0;
   for(let j=0;j<half;j++)height+=Math.max(heights[i+j],j+half<count?heights[i+j+half]:0);
   if(height<=budget)break;
   count-=2;
  }
  const page=entries.slice(i,i+count);
  plans.push(page);i+=count;
 }
 return plans;
}
// Measure in twentieths of a point. Reserve space for headings, key and footer.
function printHeight(v){
 if(!v)return 0;
 const en=222*lineCount(v.en,v.en.length>17?11:9.7);
 const ipa=v.phonetic?194*lineCount(v.phonetic,v.phonetic.length>21?14:12):0;
 const forms=v.change?178*lineCount(v.change,13):0;
 return Math.max(en+ipa+forms,226*lineCount([v.pos,v.zh].filter(Boolean).join(' '),11),510)
}
function printPlan(sheet){
 const pages=[],rank=new Map(sheet.books.map((b,i)=>[b,i]));
 for(let i=0;i<sheet.entries.length;){
  let n=Math.min(50,sheet.entries.length-i);
  const group=sheet.entries[i].printGroup
  while(n>1&&sheet.entries[i+n-1].printGroup!==group)n--
  for(;;){
   const part=sheet.entries.slice(i,i+n).sort((a,b)=>rank.get(a.source)-rank.get(b.source)||Number(a.original)-Number(b.original))
   const key=[...new Set(part.map(w=>w.source))].map(b=>b.label===b.code?b.code:b.code+' · '+b.label).join('     ')
   const split=Math.ceil(n/2)
   let height=260*lineCount(key,58)
   for(let r=0;r<split;r++)height+=Math.max(printHeight(part[r]),printHeight(part[r+split]))
   if(height<=13600||n===1){pages.push({part,key});i+=n;break}
   n--
  }
 }
 return pages
}
export function sheetReferences(words){
 return prepareSheet(words,'',true).entries.map(v=>v.original==='—'?'':' 〔'+v.source.code+' '+v.original+'〕')
}
export function sheetFaces(words){return printPlan(prepareSheet(words,'',true)).length}
export function classPrintPages(words){
 const n=sheetFaces(words);
 return n+n%2;
}
export function wordSheet(student,title,words,logo,groups=null,batch=false,exam=null){
 const fixed=exam||batch||words[0]?.printGroup||['本周生词表','本月生词表','全部生词表'].includes(title);
 const compact=fixed&&!exam;
 const rel='http://schemas.openxmlformats.org/package/2006/relationships',o='http://schemas.openxmlformats.org/officeDocument/2006/relationships',w='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const blue='194A7F',slate='455F77',widths=[794,2211,2380,794,2211,2380];
 const run=(s,size,color,bold=false)=>'<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Microsoft YaHei" w:cs="Arial"/>'+(bold?'<w:b/>':'')+'<w:color w:val="'+color+'"/><w:sz w:val="'+size+'"/></w:rPr><w:t xml:space="preserve">'+escape(s)+'</w:t></w:r>';
 const para=(s,{size=18,bold=false,color='172A3B',line=240,after=0,breakBefore=false,center=false,extra='',sect=''}={})=>
  '<w:p><w:pPr>'+(breakBefore?'<w:pageBreakBefore/>':'')+'<w:widowControl w:val="0"/><w:snapToGrid w:val="0"/>'+
  '<w:spacing w:before="0" w:after="'+after+'" w:line="'+line+'" w:lineRule="exact"/>'+(center?'<w:jc w:val="center"/>':'')+sect+'</w:pPr>'+
  run(s,size,color,bold)+extra+'</w:p>';
 const illustration=logo?'<w:p><w:pPr><w:spacing w:after="20"/></w:pPr><w:r><w:drawing><wp:inline><wp:extent cx="216000" cy="216000"/><wp:docPr id="1" name="盛老师 S 标志"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="brandmark"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="216000" cy="216000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>':'';
 const cell=(body,width,fill='')=>'<w:tc><w:tcPr><w:tcW w:w="'+width+'" w:type="dxa"/>'+(fill?'<w:shd w:val="clear" w:fill="'+fill+'"/>':'')+'<w:vAlign w:val="center"/></w:tcPr>'+body+'</w:tc>';
 const table=(rows,widths)=>'<w:tbl><w:tblPr><w:tblW w:w="10770" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="58" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="58" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>'+widths.map(n=>'<w:gridCol w:w="'+n+'"/>').join('')+'</w:tblGrid>'+rows.join('')+'</w:tbl>';
 const row=(cells,h,header=false)=>'<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="'+h+'" w:hRule="'+(exam?'exact':'atLeast')+'"/>'+(header?'<w:tblHeader/>':'')+'</w:trPr>'+cells.join('')+'</w:tr>';
 function cells(v,fill){
  if(!v)return widths.slice(0,3).map(width=>cell(para(''),width,fill));
  if(compact){
   const en=para(v.en,{bold:true,size:v.en.length>17?16:19,line:222})
   const ipa=v.phonetic?para(v.phonetic,{size:v.phonetic.length>21?14:16,color:slate,line:194}):''
   const forms=v.change?para(v.change,{size:14,color:slate,line:178}):''
   const mark={size:15,line:194,center:true}
   return [cell(para(v.source.code,{...mark,color:blue,bold:true})+para(v.original,{...mark,color:slate}),widths[0],fill),
    cell(en+ipa+forms,widths[1],fill),cell(para(v.pos?v.pos+'  ':'',{size:16,line:226,color:slate,extra:run(v.zh,17,'172A3B')}),widths[2],fill)]
  }
  const mark={size:16,bold:true,line:210,color:v.source.color,center:true};
  const word=fixed?para(v.en,{bold:true,size:v.en.length>17?15:19,line:192})+
   (v.phonetic?para(v.phonetic,{size:v.phonetic.length>21?13:16,color:slate,line:170}):'')+
   (v.change?para(v.change,{size:14,color:slate,line:163}):''):para(v.en,{bold:true,size:21,line:214})+
   (v.phonetic?para(v.phonetic,{size:17,color:slate,line:188}):'')+
   (v.change?para(v.change,{size:16,color:slate,line:174}):'');
  return [cell(para(exam?(v.added?'★':'')+'P'+v.passage:v.source.code,mark)+para(v.original,mark),widths[0],fill),cell(word,widths[1],fill),
   cell(para(v.pos?v.pos+'  ':'',{size:17,line:244,color:slate,extra:run(fixed&&v.zh.length>19?v.zh.slice(0,18)+'…':v.zh,fixed?16:18,'172A3B')}),widths[2],fill)];
 }
 const middle=xml=>compact?xml.replace('<w:vAlign','<w:tcBorders><w:left w:val="single" w:sz="16" w:color="FFFFFF"/></w:tcBorders><w:vAlign'):xml;
 const heads=widths.map((width,i)=>cell(para(['来源','单词 / IPA','词性与释义'][i%3],{size:18,bold:true,color:'FFFFFF',line:260,center:i%3===0}),width,blue));heads[3]=middle(heads[3]);const headings=row(heads,380,true);
 function legend(books){
  const n=Math.min(3,books.length),width=10770/n,rows=[];
  for(let i=0;i<books.length;i+=n){
   rows.push(row(Array.from({length:n},(_,j)=>{
    const b=books[i+j];
    if(!b)return cell(para(''),width);
    const text=(b.label.includes(b.code)?'':b.code+' · ')+b.label;
    return cell(para(text,{color:b.color,center:true,bold:true,line:266,size:text.length>12?17:20,
     extra:run('   '+b.count+' 词',18,b.color)}),width,b.fill);
   }),480));
  }
  return table(rows,Array(n).fill(width));
 }
 const named=['本周生词表','本月生词表','全部生词表','个人错词表'].includes(title);
 const mainTitle=named?title:title+'生词表';
 const packets=batch?groups:[{name:student,words:groups?groups.flatMap(g=>g.words.map(v=>({...v,book:g.title,sourceNo:v.sourceNo??v.n}))):words}];
 const sections=[];
 for(const packet of packets){
  const single=!batch&&!groups&&!named;
  const sheet=prepareSheet(packet.words,single?title:'',fixed&&!exam);
  const plan=compact?printPlan(sheet):null
  const pages=compact?plan.map(p=>p.part):fixed?Array.from({length:Math.ceil(packet.words.length/50)},(_,i)=>sheet.entries.slice(i*50,i*50+50)):layoutSheet(sheet),caption=exam?exam.caption:[packet.subtitle,sheet.books.length+' 本词书',packet.words.length+' 个生词'].filter(Boolean).join('    /    ');
  let body='';
  for(const [k,slice] of pages.entries()){
   const split=exam?25:Math.ceil(slice.length/2);
   const shown=fixed?[]:pageBooks(sheet.books,slice);
   const heading=exam?exam.heading:packet.name+'的'+bookLabel(mainTitle);
   body+=para(heading,{size:heading.length>23?28:40,bold:true,color:blue,line:520,center:true,breakBefore:k>0})+
    para((compact&&slice[0]?.printGroup?'第 '+slice[0].printGroup+' 组（'+(slice[0].printGroup*50-49)+'–'+slice[0].printEnd+'）  /  ':'')+caption,{color:slate,line:355,after:78,center:true})+(fixed?'':legend(shown))+para('',{line:100,size:2})+
    table([headings,...Array.from({length:split},(_,i)=>{
     const fill=i%2?'FFFFFF':'F0F5FA';
     const fields=[...cells(slice[i],fill),...cells(slice[i+split],compact&&!slice[i+split]?'FFFFFF':fill)]
     fields[3]=middle(fields[3]);return row(fields,compact?510:fixed?548:445);
    })],widths)+para(exam?'P 为篇目编号，★ 为补充词。按左列、右列顺序阅读。':compact?plan[k].key:'来源栏的数字为原词书序号。',{size:16,line:238,color:slate});
  }
  if(!pages.length)continue;
  sections.push({body});
  // Keep real blank backs in exported DOCX/PDF, including the final pupil.
  // A standalone one-page download doesn't need an extra sheet.
  if(!exam&&pages.length%2&&(batch||pages.length>1))sections.push({blank:true,body:''});
 }
 // Word can additionally enforce recto starts after a font-driven reflow.
 // Readers without that support use the explicit empty sections above.
 const recto='<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml"><mc:Choice Requires="w15"><w:type w:val="oddPage"/></mc:Choice><mc:Fallback><w:type w:val="nextPage"/></mc:Fallback></mc:AlternateContent>';
 const section=(blank,first)=>'<w:sectPr><w:footerReference w:type="default" r:id="'+(blank?'rEmpty':'rFooter')+'"/>'+
  (blank||first?'<w:type w:val="nextPage"/>':recto)+'<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="510" w:bottom="850" w:footer="340" w:left="566" w:right="566"/>'+
  (blank?'':'<w:pgNumType w:start="1"/>')+'</w:sectPr>';
 const pages=sections.map(({body,blank},i)=>{
  const sect=section(blank,i===0);
  return body+(i===sections.length-1?(blank?para('',{line:20,size:2}):'')+sect:para('',{size:2,line:20,sect}));
 });
 const footerLabel='盛经天 Shane   ·   '+bookLabel(mainTitle);
 const footerText='<w:p><w:pPr><w:jc w:val="right"/><w:spacing w:after="0"/></w:pPr>'+
  '<w:r><w:rPr><w:color w:val="'+slate+'"/><w:sz w:val="17"/></w:rPr><w:t xml:space="preserve">'+escape(footerLabel)+'  |  第 </w:t></w:r>'+
  '<w:fldSimple w:instr=" PAGE "><w:r><w:rPr><w:sz w:val="17"/></w:rPr><w:t>1</w:t></w:r></w:fldSimple>'+
  '<w:r><w:rPr><w:color w:val="'+slate+'"/><w:sz w:val="17"/></w:rPr><w:t xml:space="preserve"> 页</w:t></w:r></w:p>';
 const footer='<w:ftr xmlns:w="'+w+'" xmlns:r="'+o+'" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">'+
  table([row([cell(illustration||para(''),650),cell(footerText,10120)],365)],[650,10120])+'</w:ftr>';
 const doc='<w:document xmlns:w="'+w+'" xmlns:r="'+o+'" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>'+pages.join('')+'</w:body></w:document>';
 return zip({'[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+(logo?'<Override PartName="/word/media/brandmark" ContentType="image/png"/>':'')+'<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/empty.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>','_rels/.rels':'<Relationships xmlns="'+rel+'"><Relationship Id="r1" Type="'+o+'/officeDocument" Target="word/document.xml"/></Relationships>',...(logo?{'word/media/brandmark':logo,'word/_rels/footer1.xml.rels':'<Relationships xmlns="'+rel+'"><Relationship Id="rLogo" Type="'+o+'/image" Target="media/brandmark"/></Relationships>'}:{}),'word/empty.xml':'<w:ftr xmlns:w="'+w+'"><w:p/></w:ftr>','word/footer1.xml':footer,'word/document.xml':doc,'word/_rels/document.xml.rels':'<Relationships xmlns="'+rel+'"><Relationship Id="r1" Type="'+o+'/styles" Target="styles.xml"/><Relationship Id="rEmpty" Type="'+o+'/footer" Target="empty.xml"/><Relationship Id="rFooter"  Type="'+o+'/footer" Target="footer1.xml"/>'+'</Relationships>','word/styles.xml':'<w:styles xmlns:w="'+w+'"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:eastAsia="Hiragino Sans GB" w:hAnsi="Arial"/><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:rPr><w:b/><w:color w:val="000000"/><w:sz w:val="36"/></w:rPr></w:style></w:styles>'});
}
export async function saveSheet(student,title,words,groups=null){
 const combined=!!groups
 if(groups){words=groups.flatMap(g=>g.words.map(v=>({...v,book:g.title,sourceNo:v.sourceNo??v.n})));groups=null;title='全部生词表'}
 if(words.length>50&&!words[0]?.printGroup){
  const {askGroups}=await import('./sheet-selection.mjs?v=print11')
  words=await askGroups(words)
  if(!words)return 0
 }
 const response=await fetch(new URL('./assets/brand/apple-touch-icon.png',import.meta.url));
 if(!response.ok)throw Error('品牌标志加载失败，请重试');
 const logo=new Uint8Array(await response.arrayBuffer());
 const url=URL.createObjectURL(wordSheet(student,title,words,logo,groups)),a=document.createElement('a');
 a.href=url;a.download=(combined?student+'的全部生词表.docx':student+'-'+title+'-生词复习单.docx').replace(/[/\\:*?"<>|]/g,'_');document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);return words.length;
}

const safePart=s=>String(s??'').normalize('NFC').replace(/[\u0000-\u001f\u007f/\\:*?"<>|]/g,'_').replace(/^\.+|\.+$/g,'').trim()||'未命名';

// Shorten unusually long names independently to fit common 255-byte file limits.
function distinctNames(students,limit=60){
 const used=new Set();
 return students.map(s=>{
  const chars=Array.from(safePart(s.name));
  const fit=suffix=>chars.slice(0,limit-Array.from(suffix).length).join('')+suffix;
  let name=fit(''),k=1;
  while(used.has(name.toLowerCase()))name=fit('（'+(++k)+'）');
  used.add(name.toLowerCase());
  return name;
 });
}

export function sheetFilename({cohort,students,wholeClass},separate=false){
 const n=students.length;
 if(!n)return '';
 const group=Array.from(safePart(cohort)).slice(0,50).join('');
 let who=n===1?distinctNames(students,55)[0]
  :wholeClass?group+'全班'
  :n<=5?distinctNames(students,55).join('、')
  :group+'（'+n+'人）';
 if(new TextEncoder().encode(who).length>235)who=distinctNames(students,Math.floor(55/n)).join('、');
 return who+'的生词单'+(separate?'.zip':'.docx');
}

// One immutable roster snapshot. Never join by name; names can repeat.
export async function classWordFiles(selection,separate,logo){
 const {cohort,scope,week,end,students}=selection;
 if(!students.length||students.some(s=>!s.words?.length))throw Error('请选择有生词的学生');
 const title=scope==='week'?'本周':scope==='month'?'本月':'全部';
 const period=scope==='week'?week.replaceAll('-','.')+' — '+end.slice(5).replace('-','.'):'';
 const subtitle=[cohort,period].filter(Boolean).join('    /    ');
 const name=sheetFilename(selection,separate);
 const names=distinctNames(students,55);
 const list=students.map((s,i)=>({name:names[i],subtitle,words:s.words}));
 const build=groups=>wordSheet('',title,[],logo,groups,true);
 if(!separate)return {name,blob:build(list)};
 const files=Object.create(null);
 for(const s of list){
  files[s.name+'的生词单.docx']=new Uint8Array(await build([s]).arrayBuffer());
 }
 return {name,blob:zip(files,'application/zip')};
}

export {zip,distinctNames,escape};
