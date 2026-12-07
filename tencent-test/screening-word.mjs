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
  const name=encoder.encode(path),data=encoder.encode(xml);let crc=-1;
  for(const b of data){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}crc=~crc;
  const h=header(30,[[0,0x04034b50],[4,20,2],[12,33,2],[14,crc],[18,data.length],[22,data.length],[26,name.length,2]]);
  local.push(h,name,data);
  directory.push(header(46,[[0,0x02014b50],[4,20,2],[6,20,2],[14,33,2],[16,crc],[20,data.length],[24,data.length],[28,name.length,2],[42,offset]]),name);
  offset+=h.length+name.length+data.length;
 }
 const n=Object.keys(parts).length;
 return new Blob([...local,...directory,header(22,[[0,0x06054b50],[8,n,2],[10,n,2],[12,directory.reduce((a,b)=>a+b.length,0)],[16,offset]])],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
const escape=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function wordSheet(student,title,words){
 const rel='http://schemas.openxmlformats.org/package/2006/relationships',o='http://schemas.openxmlformats.org/officeDocument/2006/relationships',w='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const para=(s,style='')=>'<w:p><w:pPr>'+style+'<w:spacing w:before="45" w:after="65"/></w:pPr><w:r><w:t>'+escape(s)+'</w:t></w:r></w:p>';
 const widths=[680,2440,4200,1200];
 function row(values,heading=false){return '<w:tr><w:trPr><w:cantSplit/>'+(heading?'<w:tblHeader/>':'')+'</w:trPr>'+values.map((s,i)=>'<w:tc><w:tcPr><w:tcW w:w="'+widths[i]+'" w:type="dxa"/>'+(heading?'<w:shd w:fill="E2EFFB"/>':'')+'</w:tcPr>'+para(s)+'</w:tc>').join('')+'</w:tr>'}
 const doc='<w:document xmlns:w="'+w+'"><w:body>'+para('生词复习单','<w:pStyle w:val="Title"/>')+para(student+'　｜　'+title+'　｜　'+words.length+' 个生词')+'<w:tbl><w:tblPr><w:tblW w:w="8520" w:type="dxa"/><w:tblBorders><w:bottom w:val="single" w:sz="5" w:color="CAD9E8"/><w:insideH w:val="single" w:sz="4" w:color="D9E4EE"/></w:tblBorders></w:tblPr><w:tblGrid>'+widths.map(n=>'<w:gridCol w:w="'+n+'"/>').join('')+'</w:tblGrid>'+row(['词序','英文','词性与释义','复习打勾'],true)+words.map(v=>row([v.n,v.en,[v.pos,v.zh].filter(Boolean).join('　'),'□'])).join('')+'</w:tbl><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:bottom="1000" w:left="1300" w:right="1300"/></w:sectPr></w:body></w:document>';
 return zip({'[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>','_rels/.rels':'<Relationships xmlns="'+rel+'"><Relationship Id="r1" Type="'+o+'/officeDocument" Target="word/document.xml"/></Relationships>','word/document.xml':doc,'word/_rels/document.xml.rels':'<Relationships xmlns="'+rel+'"><Relationship Id="r1" Type="'+o+'/styles" Target="styles.xml"/></Relationships>','word/styles.xml':'<w:styles xmlns:w="'+w+'"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:eastAsia="宋体"/><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:rPr><w:b/><w:color w:val="000000"/><w:sz w:val="36"/></w:rPr></w:style></w:styles>'});
}
export function saveSheet(student,title,words){
 const url=URL.createObjectURL(wordSheet(student,title,words)),a=document.createElement('a');
 a.href=url;a.download=(student+'-'+title+'-生词复习单.docx').replace(/[/\\:*?"<>|]/g,'_');document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
