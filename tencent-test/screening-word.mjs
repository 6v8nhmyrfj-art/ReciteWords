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
const irregularPlurals = {child:'children',foot:'feet',tooth:'teeth',mouse:'mice',man:'men',woman:'women',person:'people',goose:'geese',ox:'oxen',sheep:'sheep',deer:'deer',fish:'fish',knife:'knives',life:'lives',leaf:'leaves',wolf:'wolves',half:'halves',shelf:'shelves',thief:'thieves',wife:'wives'};
const escape=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function wordChanges(v){
  const key=v.en.trim().toLowerCase();
  const f={...(/(?:^|[\s/])v[.\s/]|^verb$/.test(v.pos||'')?irregularVerbs[key]:null),plural:/(?:^|[\s/])n[.\s/]|^noun$/.test(v.pos||'')?irregularPlurals[key]:null,...v.forms};
  const verb=[f.past,f.past_participle].filter(Boolean).join('–');
  return [verb,f.plural&&'复数 '+f.plural].filter(Boolean).join(' · ');
}
export function wordSheet(student,title,words,logo,groups=null,batch=false){
 const rel='http://schemas.openxmlformats.org/package/2006/relationships',o='http://schemas.openxmlformats.org/officeDocument/2006/relationships',w='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const blue='194A7F', slate='496176';
 const para=(s,{size=20,bold=false,color='172A3B',line=220,after=0,keep=false,breakBefore=false,tight=false,center=false}={})=>
  '<w:p><w:pPr>'+(breakBefore?'<w:pageBreakBefore/>':'')+(keep?'<w:keepNext/>':'')+(center?'<w:jc w:val="center"/>':'')+
  '<w:spacing w:before="0" w:after="'+after+'" w:line="'+line+'" w:lineRule="'+(tight?'exact':'atLeast')+'"/></w:pPr>'+
  '<w:r><w:rPr>'+(bold?'<w:b/>':'')+'<w:color w:val="'+color+'"/><w:sz w:val="'+size+'"/><w:szCs w:val="'+size+'"/></w:rPr><w:t xml:space="preserve">'+escape(s)+'</w:t></w:r></w:p>';
 const illustration=logo?'<w:p><w:pPr><w:spacing w:after="20"/></w:pPr><w:r><w:drawing><wp:inline><wp:extent cx="235000" cy="235000"/><wp:docPr id="1" name="盛老师 S 标志"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="brandmark"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="235000" cy="235000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>':'';
 const cell=(body,width,fill='')=>'<w:tc><w:tcPr><w:tcW w:w="'+width+'" w:type="dxa"/>'+(fill?'<w:shd w:val="clear" w:fill="'+fill+'"/>':'')+'<w:vAlign w:val="center"/></w:tcPr>'+body+'</w:tc>';
 const table=(rows,widths)=>'<w:tbl><w:tblPr><w:tblLayout w:type="fixed"/><w:tblW w:w="9900" w:type="dxa"/><w:tblCellMar><w:top w:w="13" w:type="dxa"/><w:left w:w="88" w:type="dxa"/><w:bottom w:w="13" w:type="dxa"/><w:right w:w="88" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>'+widths.map(n=>'<w:gridCol w:w="'+n+'"/>').join('')+'</w:tblGrid>'+rows.join('')+'</w:tbl>';
 const row=(cells,header=false)=>'<w:tr><w:trPr><w:cantSplit/>'+(header?'<w:tblHeader/>':'')+'</w:trPr>'+cells.join('')+'</w:tr>';
 const seq=n=>String(n).padStart(3,'0');
 const widths=[2240,2710,2240,2710];
 function cells(v,i,fill){
  if(!v)return [cell(para(''),widths[i],fill),cell(para(''),widths[i+1],fill)];
  const changes=wordChanges(v);
  const word=para(seq(v.n)+'  '+v.en,{bold:true,size:20,line:195,tight:true})
   +(v.phonetic?para(v.phonetic,{size:17,color:slate,line:165,tight:true}):'')
   +(changes?para(changes,{size:16,color:slate,line:158,tight:true}):'');
  return [cell(word,widths[i],fill),cell(para([v.pos,v.zh].filter(Boolean).join(' ')),widths[i+1],fill)];
 }
 const headings=row(['序号 · 单词 / IPA','中文释义','序号 · 单词 / IPA','中文释义'].map((label,i)=>cell(para(label,{size:19,bold:true,color:'FFFFFF',line:345,keep:true}),widths[i],blue)),true);
 const pages=[];
 const sections=groups??[{title,words}];
 const total=sections.reduce((sum,group)=>sum+group.words.length,0);
 for(const group of sections){
  for(let at=0;at<group.words.length;at+=50){
   const slice=group.words.slice(at,at+50),split=Math.ceil(slice.length/2);
   const rows=Array.from({length:split},(_,i)=>{
    const fill=i%2?'FFFFFF':'EDF3F8';
    return row([...cells(slice[i],0,fill),...cells(slice[i+split],2,fill)]);
   });
   const range=slice.length===1?seq(slice[0].n):seq(slice[0].n)+'—'+seq(slice.at(-1).n);
   const heading=groups&&!batch?para(group.title+'  ·  '+group.words.length+' 个生词',{size:26,bold:true,color:blue,line:300,after:25,keep:true}):'';
   const caption=batch?'本页 '+range+'  |  共 '+group.words.length+' 个生词  |  '+group.subtitle:groups?'原书序号 '+range+'  |  本页 '+slice.length+' 词  |  全部 '+total+' 词':'本页 '+range+'  |  共 '+slice.length+' 个生词';
   pages.push((pages.length?para('',{breakBefore:true,size:2,line:20,keep:true}):'')+
    para((batch?group.name:student)+'的'+title+'生词表',{size:42,bold:true,color:blue,line:500,after:65,keep:true,center:true})+
    heading+para(caption,{size:19,color:slate,line:210,after:70,keep:true})+
    table([headings,...rows],widths));
  }
 }
 const level=[['基础突破','Level 1'],['进阶提升','Level 2'],['高分冲刺','Level 3']].find(([name])=>title.includes(name));
 const footerLabel=['盛经天 Shane',...(level?[level[1],level[0]]:[title]),'生词表'].join(' · ');
 const footerText='<w:p><w:pPr><w:jc w:val="right"/><w:spacing w:after="0"/></w:pPr>'+
  '<w:r><w:rPr><w:color w:val="'+slate+'"/><w:sz w:val="17"/></w:rPr><w:t xml:space="preserve">'+escape(footerLabel)+'  |  第 </w:t></w:r>'+
  '<w:fldSimple w:instr=" PAGE "><w:r><w:rPr><w:sz w:val="17"/></w:rPr><w:t>1</w:t></w:r></w:fldSimple>'+
  '<w:r><w:rPr><w:color w:val="'+slate+'"/><w:sz w:val="17"/></w:rPr><w:t xml:space="preserve"> 页</w:t></w:r></w:p>';
 const footer='<w:ftr xmlns:w="'+w+'" xmlns:r="'+o+'" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">'+
  table([row([cell(illustration||para(''),650),cell(footerText,9250)])],[650,9250])+'</w:ftr>';
 const doc='<w:document xmlns:w="'+w+'" xmlns:r="'+o+'" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>'+pages.join('')+'<w:sectPr><w:footerReference w:type="default" r:id="rFooter"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="620" w:bottom="690" w:footer="300" w:left="1000" w:right="1000"/></w:sectPr></w:body></w:document>';
 return zip({'[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+(logo?'<Override PartName="/word/media/brandmark" ContentType="image/png"/>':'')+'<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>','_rels/.rels':'<Relationships xmlns="'+rel+'"><Relationship Id="r1" Type="'+o+'/officeDocument" Target="word/document.xml"/></Relationships>',...(logo?{'word/media/brandmark':logo,'word/_rels/footer1.xml.rels':'<Relationships xmlns="'+rel+'"><Relationship Id="rLogo" Type="'+o+'/image" Target="media/brandmark"/></Relationships>'}:{}),'word/footer1.xml':footer,'word/document.xml':doc,'word/_rels/document.xml.rels':'<Relationships xmlns="'+rel+'"><Relationship Id="r1" Type="'+o+'/styles" Target="styles.xml"/><Relationship Id="rFooter" Type="'+o+'/footer" Target="footer1.xml"/>'+'</Relationships>','word/styles.xml':'<w:styles xmlns:w="'+w+'"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:eastAsia="宋体"/><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:rPr><w:b/><w:color w:val="000000"/><w:sz w:val="36"/></w:rPr></w:style></w:styles>'});
}
export async function saveSheet(student,title,words,groups=null){
 const response=await fetch(new URL('./assets/brand/apple-touch-icon.png',import.meta.url));
 if(!response.ok)throw Error('品牌标志加载失败，请重试');
 const logo=new Uint8Array(await response.arrayBuffer());
 const url=URL.createObjectURL(wordSheet(student,title,words,logo,groups)),a=document.createElement('a');
 a.href=url;a.download=(groups?student+'的全部生词表.docx':student+'-'+title+'-生词复习单.docx').replace(/[/\\:*?"<>|]/g,'_');document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}

const safePart=s=>String(s).replace(/[\u0000-\u001f\u007f/\\:*?"<>|]/g,'_').replace(/^\.+|\.+$/g,'').trim().slice(0,60)||'未命名';

// One immutable roster snapshot. Never join by name; names can repeat.
export async function classWordFiles({cohort,scope,week,end,students},separate,logo){
 if(!students.length||students.some(s=>!s.words?.length))throw Error('请选择有生词的学生');
 const title=scope==='week'?'本周':'全部';
 const period=scope==='week'?week+' 至 '+end:'全部词书';
 const subtitle=cohort+'  |  '+period;
 const base=safePart(cohort)+'_'+title+'生词单'+(scope==='week'?'_'+week+'_'+end:'');
 const used=new Set();
 const list=students.map(s=>{
  let name=safePart(s.name),k=1;
  while(used.has(name.toLowerCase()))name=safePart(s.name)+'（'+(++k)+'）';
  used.add(name.toLowerCase());
  return {name,subtitle,words:s.words.map((w,i)=>({...w,n:i+1}))};
 });
 const build=groups=>wordSheet('',title,[],logo,groups,true);
 if(!separate)return {name:base+'.docx',blob:build(list)};
 const files=Object.create(null);
 for(const s of list){
  files[s.name+'_'+title+'生词单.docx']=new Uint8Array(await build([s]).arrayBuffer());
 }
 return {name:base+'.zip',blob:zip(files,'application/zip')};
}
