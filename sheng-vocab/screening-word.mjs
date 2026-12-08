const irregularVerbs = {"be":{"past":"was/were","past_participle":"been"},"do":{"past":"did","past_participle":"done"},"go":{"past":"went","past_participle":"gone"},"buy":{"past":"bought","past_participle":"bought"},"eat":{"past":"ate","past_participle":"eaten"},"get":{"past":"got","past_participle":"got"},"pay":{"past":"paid","past_participle":"paid"},"put":{"past":"put","past_participle":"put"},"run":{"past":"ran","past_participle":"run"},"say":{"past":"said","past_participle":"said"},"see":{"past":"saw","past_participle":"seen"},"win":{"past":"won","past_participle":"won"},"come":{"past":"came","past_participle":"come"},"draw":{"past":"drew","past_participle":"drawn"},"fall":{"past":"fell","past_participle":"fallen"},"feel":{"past":"felt","past_participle":"felt"},"find":{"past":"found","past_participle":"found"},"give":{"past":"gave","past_participle":"given"},"grow":{"past":"grew","past_participle":"grown"},"have":{"past":"had","past_participle":"had"},"hear":{"past":"heard","past_participle":"heard"},"keep":{"past":"kept","past_participle":"kept"},"know":{"past":"knew","past_participle":"known"},"lend":{"past":"lent","past_participle":"lent"},"lose":{"past":"lost","past_participle":"lost"},"make":{"past":"made","past_participle":"made"},"meet":{"past":"met","past_participle":"met"},"read":{"past":"read","past_participle":"read"},"send":{"past":"sent","past_participle":"sent"},"sing":{"past":"sang","past_participle":"sung"},"take":{"past":"took","past_participle":"taken"},"tell":{"past":"told","past_participle":"told"},"wear":{"past":"wore","past_participle":"worn"},"begin":{"past":"began","past_participle":"begun"},"break":{"past":"broke","past_participle":"broken"},"bring":{"past":"brought","past_participle":"brought"},"build":{"past":"built","past_participle":"built"},"catch":{"past":"caught","past_participle":"caught"},"drink":{"past":"drank","past_participle":"drunk"},"drive":{"past":"drove","past_participle":"driven"},"leave":{"past":"left","past_participle":"left"},"speak":{"past":"spoke","past_participle":"spoken"},"spend":{"past":"spent","past_participle":"spent"},"teach":{"past":"taught","past_participle":"taught"},"think":{"past":"thought","past_participle":"thought"},"write":{"past":"wrote","past_participle":"written"},"become":{"past":"became","past_participle":"become"},"choose":{"past":"chose","past_participle":"chosen"},"forget":{"past":"forgot","past_participle":"forgotten"},"understand":{"past":"understood","past_participle":"understood"}};
// A DOCX is an Office Open XML package. Store its UTF-8 parts uncompressed so
// the offline export needs neither a network service nor a third-party script.
function zip(parts){
 const encoder=new TextEncoder(),local=[],directory=[];let offset=0;
 function header(size,fields){
  const bytes=new Uint8Array(size),v=new DataView(bytes.buffer);
  for(const [at,n,width] of fields)width===2?v.setUint16(at,n,true):v.setUint32(at,n,true);
  return bytes;
 }
 for(const [path,xml] of Object.entries(parts)){
  const name=encoder.encode(path),data=typeof xml==='string'?encoder.encode(xml):xml;let crc=-1;
  for(const b of data){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}crc=~crc;
  const h=header(30,[[0,0x04034b50],[4,20,2],[12,33,2],[14,crc],[18,data.length],[22,data.length],[26,name.length,2]]);
  local.push(h,name,data);
  directory.push(header(46,[[0,0x02014b50],[4,20,2],[6,20,2],[14,33,2],[16,crc],[20,data.length],[24,data.length],[28,name.length,2],[42,offset]]),name);
  offset+=h.length+name.length+data.length;
 }
 const n=Object.keys(parts).length;
 return new Blob([...local,...directory,header(22,[[0,0x06054b50],[8,n,2],[10,n,2],[12,directory.reduce((a,b)=>a+b.length,0)],[16,offset]])],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
const irregularPlurals = {child:'children',foot:'feet',tooth:'teeth',mouse:'mice',man:'men',woman:'women',person:'people',goose:'geese',ox:'oxen',sheep:'sheep',deer:'deer',fish:'fish',knife:'knives',life:'lives',leaf:'leaves',wolf:'wolves',half:'halves',shelf:'shelves',thief:'thieves',wife:'wives'};
const escape=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function wordSheet(student,title,words,logo){
 const rel='http://schemas.openxmlformats.org/package/2006/relationships',o='http://schemas.openxmlformats.org/officeDocument/2006/relationships',w='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const para=(s,{size=18,bold=false,center=false,title=false,spacing=0}={})=>'<w:p><w:pPr>'+(title?'<w:pStyle w:val="Title"/>':'')+(center?'<w:jc w:val="center"/>':'')+'<w:spacing w:before="0" w:after="'+spacing+'" w:line="195" w:lineRule="exact"/></w:pPr><w:r><w:rPr>'+(bold?'<w:b/>':'')+'<w:sz w:val="'+size+'"/></w:rPr><w:t>'+escape(s)+'</w:t></w:r></w:p>';
 const illustration=logo?'<w:p><w:pPr><w:spacing w:after="20"/></w:pPr><w:r><w:drawing><wp:inline><wp:extent cx="280000" cy="280000"/><wp:docPr id="1" name="盛老师 S 标志"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="brandmark"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="280000" cy="280000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>':'';
 const cell=(body,width)=>'<w:tc><w:tcPr><w:tcW w:w="'+width+'" w:type="dxa"/></w:tcPr>'+body+'</w:tc>';
 const table=(rows,widths,border=false)=>'<w:tbl><w:tblPr><w:tblLayout w:type="fixed"/><w:tblW w:w="9900" w:type="dxa"/>'+(border?'<w:tblBorders><w:insideH w:val="single" w:sz="3" w:color="D9E4EE"/><w:insideV w:val="single" w:sz="4" w:color="CAD9E8"/></w:tblBorders>':'')+'</w:tblPr><w:tblGrid>'+widths.map(n=>'<w:gridCol w:w="'+n+'"/>').join('')+'</w:tblGrid>'+rows.join('')+'</w:tbl>';
 const row=cells=>'<w:tr><w:trPr><w:cantSplit/></w:trPr>'+cells.join('')+'</w:tr>';
 function entry(v){
  if(!v)return cell(para(''),4950);
  const key=v.en.trim().toLowerCase();
  const f={...(/(?:^|[\s/])v[.\s/]|^verb$/.test(v.pos||'')?irregularVerbs[key]:null),plural:/(?:^|[\s/])n[.\s/]|^noun$/.test(v.pos||'')?irregularPlurals[key]:null,...v.forms};
  const changes=[f.past&&'过去式 '+f.past,f.past_participle&&'过去分词 '+f.past_participle,f.plural&&'复数 '+f.plural].filter(Boolean);
  return cell(para(v.n+'. '+v.en,{bold:true,size:20})+((v.phonetic||changes.length)?para([v.phonetic,...changes].filter(Boolean).join('　'),{size:17}):'')+para([v.pos,v.zh].filter(Boolean).join('　'),{spacing:10}),4950);
 }
 const heading=table([row([cell(illustration+para('盛老师词汇训练',{size:15,bold:true})+para('微信公众号 · 抖音',{size:14})+para('微信视频号 · 小红书',{size:14}),2250),cell(para(student+'的'+title+'生词表',{title:true,bold:true,center:true,size:27}),5400),cell(para(''),2250)])],[2250,5400,2250]);
 const pages=[];
 for(let at=0;at<words.length;at+=50){
  const slice=words.slice(at,at+50);
  const rows=Array.from({length:Math.min(25,slice.length)},(_,i)=>row([entry(slice[i]),entry(slice[i+25])]));
  pages.push((at?'<w:p><w:pPr><w:pageBreakBefore/><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr></w:p>':'')+heading+para('共 '+words.length+' 个生词',{center:true,spacing:60})+table(rows,[4950,4950],true));
 }
 const doc='<w:document xmlns:w="'+w+'" xmlns:r="'+o+'" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>'+pages.join('')+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="620" w:bottom="620" w:left="1000" w:right="1000"/></w:sectPr></w:body></w:document>';
 return zip({'[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+(logo?'<Override PartName="/word/media/brandmark" ContentType="image/png"/>':'')+'<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>','_rels/.rels':'<Relationships xmlns="'+rel+'"><Relationship Id="r1" Type="'+o+'/officeDocument" Target="word/document.xml"/></Relationships>',...(logo?{'word/media/brandmark':logo}:{}),'word/document.xml':doc,'word/_rels/document.xml.rels':'<Relationships xmlns="'+rel+'"><Relationship Id="r1" Type="'+o+'/styles" Target="styles.xml"/>'+(logo?'<Relationship Id="rLogo" Type="'+o+'/image" Target="media/brandmark"/>':'')+'</Relationships>','word/styles.xml':'<w:styles xmlns:w="'+w+'"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:eastAsia="宋体"/><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:rPr><w:b/><w:color w:val="000000"/><w:sz w:val="36"/></w:rPr></w:style></w:styles>'});
}
export async function saveSheet(student,title,words){
 const response=await fetch(new URL('./assets/brand/apple-touch-icon.png',import.meta.url));
 if(!response.ok)throw Error('品牌标志加载失败，请重试');
 const logo=new Uint8Array(await response.arrayBuffer());
 const url=URL.createObjectURL(wordSheet(student,title,words,logo)),a=document.createElement('a');
 a.href=url;a.download=(student+'-'+title+'-生词复习单.docx').replace(/[/\\:*?"<>|]/g,'_');document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
