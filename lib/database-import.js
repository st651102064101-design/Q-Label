'use strict';
const ExcelJS=require('exceljs/dist/exceljs.min.js');
const XLSX=require('xlsx');
const {XMLParser,XMLValidator}=require('fast-xml-parser');
const {getDatabaseTypes}=require('./database/catalog');
const {databaseDateText}=require('./database-date-text');
const {DatabaseProviderError}=require('./database/provider-error');
const fileTypes=new Set(['text','xml','excel','json','builder','import','sqlite']);
const types=getDatabaseTypes().map(type=>({...type,supported:fileTypes.has(type.id)}));
const reserved=new Set(['__proto__','constructor','prototype']);
function fieldName(value){return String(value).normalize('NFKC').replace(/[^A-Za-z0-9_.-]/g,'_').replace(/^[^A-Za-z]+/,'field_');}
// JSON.parse makes a double of a number: it rounds 106141412345678908 and drops the zero of 12.50. A plain number is kept as rawJSON,
// the characters of the file, which JSON.stringify writes without quotes inside an array.
const isRawNumber=value=>!!JSON.isRawJSON?.(value);
function parseJson(text){
  try{return JSON.parse(text,(key,value,context)=>typeof value==='number'&&/^-?\d+(\.\d+)?$/.test(context?.source)?JSON.rawJSON(context.source):value);}
  catch(error){if(error instanceof SyntaxError)error.mistake=jsonMistake(text,error.message);throw error;}
}
// The mistake with its place. JSON.parse tells the place of some mistakes only, and shows a piece of the data for the others: there the shortest part of the text that has the mistake ends at it.
function jsonMistake(text,message){
  const place=message=>Number(/ at position (\d+)/.exec(message)?.[1]??NaN),wrong=size=>{try{JSON.parse(text.slice(0,size));return false;}catch({message}){const at=place(message);return at>=0?at<size:!/^Unexpected end/.test(message);}};
  const reason=/^Unexpected token '[^]{1,2}'|^(?:Bad|Expected|Exponent|No|Unexpected|Unterminated) [^]*?(?= in JSON| at position|$)/.exec(message)?.[0]||'Unexpected text';let at=place(message);
  if(!(at>=0)){if(/^Unexpected end/.test(message))return 'The JSON file ends too early.';let low=0,high=text.length;while(high-low>1){const middle=(low+high)>>1;if(wrong(middle))high=middle;else low=middle;}at=low;}
  const lines=text.slice(0,at).split(/\r\n?|\n/);return 'The JSON file has a mistake: '+reason+' at position '+at+' (line '+lines.length+' column '+(lines.at(-1).length+1)+').';
}
// The sentence for a person, and a code when the names are blank or repeated: then the window can say what to do.
function checkNames(names,message){
  if(names.some(name=>!name)||new Set(names).size!==names.length)throw Object.assign(Error(message),{code:'DUPLICATE_COLUMNS'});
  if(names.some(name=>reserved.has(name)))throw Error(message);
}
// The first table is taken when nobody chose one, so it must be one that can be read. The others stay in their order.
function usableFirst(tables,isUsable){const at=tables.findIndex(isUsable);return at>0?[tables[at],...tables.slice(0,at),...tables.slice(at+1)]:tables;}
function flatten(value,prefix='',out={}){
  for(const [key,item] of Object.entries(value)){
    if(reserved.has(key))throw Error('Reserved field name: '+key);
    const name=prefix?prefix+'.'+key:key;
    if(Object.hasOwn(out,name))throw new DatabaseProviderError('DUPLICATE_COLUMNS');
    if(isRawNumber(item))out[name]=item.rawJSON;
    else if(item&&typeof item==='object'&&!Array.isArray(item))flatten(item,name,out);
    else out[name]=item==null?'':Array.isArray(item)?JSON.stringify(item):String(item);
  }
  return out;
}
function records(rows){
  if(!Array.isArray(rows)||!rows.length)throw Error('No records found.');
  if(rows.some(row=>!row||typeof row!=='object'||Array.isArray(row)||isRawNumber(row)))throw Error('Each record must be an object with named fields.');
  const result=rows.map(row=>flatten(row));
  const columns=[...new Set(result.flatMap(row=>Object.keys(row)))];
  if(!columns.length||columns.some(name=>!name.trim()))throw Error('Fields need non-empty names.');
  return {rows:result,columns};
}
function parseText(text,{delimiter='auto',headers=true}={}){
  text=String(text).replace(/^\uFEFF/,'');
  if(delimiter==='auto'){
    const candidates=[',',';','\t','|'],counts=new Map(candidates.map(sep=>[sep,0]));let quoted=false,hasContent=false;
    for(let i=0;i<text.length;i++){
      const c=text[i];
      if(c==='"'){hasContent=true;if(quoted&&text[i+1]==='"')i++;else quoted=!quoted;}
      else if(!quoted&&(c==='\r'||c==='\n')){if(hasContent)break;}
      else if(!quoted&&counts.has(c)){counts.set(c,counts.get(c)+1);hasContent=true;}
      else if(!/\s/.test(c))hasContent=true;
    }
    delimiter=candidates.sort((a,b)=>counts.get(b)-counts.get(a))[0];
  }
  if(![',',';','\t','|'].includes(delimiter))throw Error('Choose a supported delimiter.');
  const table=[];let row=[],cell='',quoted=false,closed=false,explicitRecord=false;
  const push=()=>{row.push(cell);if(explicitRecord||row.some(v=>v.trim())){table.push(row);}row=[];cell='';closed=false;explicitRecord=false;};
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else{const next=text.indexOf('"',i),end=next<0?text.length:next;cell+=text.slice(i,end);i=end-1;}}
    else if(c==='"'){if(cell||closed)throw Error('Unexpected quote in text file.');quoted=true;explicitRecord=true;}
    else if(c===delimiter){row.push(cell);cell='';closed=false;explicitRecord=true;}
    else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;push();}
    else{if(closed&&!/\s/.test(c))throw Error('Unexpected text after closing quote.');if(!closed){let end=i+1;while(end<text.length&&text[end]!==delimiter&&text[end]!=='"'&&text[end]!=='\r'&&text[end]!=='\n')end++;cell+=text.slice(i,end);i=end-1;}}
  }
  if(quoted)throw Error('Unclosed quote in text file.');
  if(cell||row.length||explicitRecord)push();
  if(!table.length)throw Error('No records found.');
  const names=headers?table.shift().map(s=>s.trim()):table[0].map((_,i)=>'Field_'+(i+1));
  checkNames(names,'Column names must be unique, non-empty and not reserved.');
  return records(table.map((cells,i)=>{if(cells.length>names.length)throw Error('Record '+(i+1)+' contains more values than columns.');return Object.fromEntries(names.map((name,j)=>[name,cells[j]??'']));}));
}
function parseFixedWidth(text,{widths,headers=true}){if(!Array.isArray(widths)||!widths.length||widths.some(n=>!Number.isInteger(n)||n<1))throw Error('Enter positive fixed field widths.');const lines=String(text).replace(/^\uFEFF/,'').split(/\r?\n/).filter(line=>line.trim()),cells=lines.map(line=>{let pos=0;return widths.map(w=>{const value=line.slice(pos,pos+w).trim();pos+=w;return value;});});if(!cells.length)throw Error('No records found.');const names=headers?cells.shift():widths.map((_,i)=>'Field_'+(i+1));checkNames(names,'Invalid or duplicate field names.');return records(cells.map(row=>Object.fromEntries(names.map((name,i)=>[name,row[i]]))));}
function decode(bytes,encoding='utf-8'){
  let decoder;try{decoder=new TextDecoder(encoding,{fatal:true});}catch{throw Error('Q-Label does not know the encoding "'+String(encoding).slice(0,60)+'". Save the file as UTF-8, then try again.');}
  try{return decoder.decode(bytes);}catch{throw Error('This file is not valid '+encoding+' text. Save it as UTF-8, then try again.');}
}
// The encoding that the first line of an XML file without a byte order mark names. A file that can be read byte by byte is not UTF-16, whatever it says.
function declaredEncoding(bytes){
  if(bytes[0]===0x3c&&bytes[1]===0)return 'utf-16le';if(bytes[0]===0&&bytes[1]===0x3c)return 'utf-16be';
  const name=/^\s*<\?xml\s[^>]*?\bencoding\s*=\s*(["'])\s*([^"'>]+?)\s*\1/.exec(String.fromCharCode(...bytes.subarray(0,1024)))?.[2];
  return !name||bytes[0]===239||/^(utf-?16|ucs-?2|iso-10646-ucs-2|unicode$)/i.test(name)?'utf-8':name;
}
function decodeXml(bytes,encoding){
  if(encoding!=null&&String(encoding).toLowerCase()!=='auto')return decode(bytes,encoding);
  if((bytes[0]===255&&bytes[1]===254&&bytes[2]===0&&bytes[3]===0)||(bytes[0]===0&&bytes[1]===0&&bytes[2]===254&&bytes[3]===255))throw Error('XML UTF-32 encoding is not supported.');

  let name=bytes[0]===255&&bytes[1]===254?'utf-16le':bytes[0]===254&&bytes[1]===255?'utf-16be':declaredEncoding(bytes);
  if(/^(?:cp874|tis620|x-windows-874)$/i.test(name))name='windows-874';
  if(/^utf_8$/i.test(name))name='utf-8';
  if(/^ansi$/i.test(name))name='windows-1252';
  // Some applications keep a legacy declaration after saving the XML as UTF-8.
  if(/^(?:windows-|tis-|iso-8859-|cp)/i.test(name)){
    try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{}
  }
  return decode(bytes,name);
}
// The parser leaves &#3594; as it is. CDATA, comments and instructions keep their text, and a sign of XML stays escaped.
const xmlSigns={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'};
function xmlCharacters(text){
  return text.replace(/<!\[CDATA\[[^]*?\]\]>|<!--[^]*?-->|<\?[^]*?\?>|&#(?:x([0-9a-f]+)|(\d+));/gi,(all,hex,digits)=>{
    const code=hex?parseInt(hex,16):digits?Number(digits):0;if(!code||code>0x10ffff||code>=0xd800&&code<=0xdfff)return all;
    const character=String.fromCodePoint(code);return xmlSigns[character]??character;
  });
}
// The tables that a label uses, {name, columns} of each. The list comes from a label file: what does not fit is left out.
function recordHints(list){
  const text=value=>typeof value==='string'&&value.length>0&&value.length<=4096;
  return (Array.isArray(list)?list.slice(0,64):[]).filter(hint=>text(hint?.name)&&Array.isArray(hint.columns)&&hint.columns.length>0&&hint.columns.length<=16384&&hint.columns.every(column=>text(column)&&!reserved.has(column)&&column.split('.').length<=128)&&new Set(hint.columns).size===hint.columns.length);
}
// Records with a field that others do not have: it is empty there.
function filledTable(table,kind){
  if(!table.rows.some(row=>Object.keys(row).length!==table.columns.length))return table;
  // Bound newly allocated cells, including sparse, adversarial sets of unrelated keys.
  const missing=table.rows.reduce((sum,row)=>sum+table.columns.length-Object.keys(row).length,0);
  if(missing>1000000&&missing>table.rows.length*table.columns.length/2)throw Error(kind+' records have too many fields to import safely.');
  return {...table,rows:table.rows.map(row=>Object.fromEntries(table.columns.map(column=>[column,Object.hasOwn(row,column)?row[column]:''])))};
}
const isPackedTabColumn=lines=>!lines.some(row=>row.length>1)&&lines.some(row=>String(row[0]??'').includes('\t')),splitTabs=lines=>lines.map(row=>String(row[0]??'').split('\t'));
function xmlTables(text,{retainScalarTables=[],retainRecordTables}={}){
  if(/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('XML DTD and external entities are not supported.');
  const valid=XMLValidator.validate(text);if(valid!==true)throw Error('Invalid XML: '+valid.err.msg);
  const tree=new XMLParser({ignoreAttributes:false,attributeNamePrefix:'@',parseTagValue:false,parseAttributeValue:false,ignoreDeclaration:true}).parse(xmlCharacters(text));
  const tables=[],hints=recordHints(retainRecordTables),listPaths=new Map();let legacyArrays=false,newArrays=false,wholeRoot;const nestedTargets=new Map(),nestedNames=new Map(),scalarPending=[];
  function check(node,prefix,seen){for(const [key,value]of Object.entries(node)){const name=prefix?prefix+'.'+key:key;if(value&&typeof value==='object'&&!Array.isArray(value))check(value,name,seen);else{if(seen.has(name))throw Error('Ambiguous XML field paths: '+name);seen.add(name);}}}
  function xmlRecords(rows){
    for(const row of rows)check(row,'',new Set());return records(rows);
  }
  function registerNested(path,segments){
    const key=JSON.stringify(segments),previous=nestedNames.get(path);
    if(previous&&previous!==key)throw Error('Ambiguous XML record paths: '+path);
    nestedNames.set(path,key);if(!nestedTargets.has(key)){nestedTargets.set(key,{name:path,rows:[]});tables.push({name:path,__xmlNestedKey:key});}
  }
  function walk(node,path,inRepeatedParent=false,segments=[]){
    if(Array.isArray(node)){
      const objects=node.every(v=>v&&typeof v==='object');
      const mixed=node.some(v=>v&&typeof v==='object'&&!Array.isArray(v))&&node.every(v=>typeof v==='string'||(v&&typeof v==='object'&&!Array.isArray(v)));
      if(objects||mixed)listPaths.set(path,JSON.stringify(segments));
      if(objects){legacyArrays=true;if(inRepeatedParent)registerNested(path,segments);else tables.push({name:path,...xmlRecords(node)});}
      else if(mixed){newArrays=true;if(inRepeatedParent)registerNested(path,segments);else tables.push({name:path,...xmlRecords(node.map(v=>v===''?{}:typeof v==='string'?{'#text':v}:v))});}
      else if(node.length>1&&node.every(v=>typeof v==='string'))scalarPending.push({name:segments.map(segment=>segment.replace(/%/g,'%25').replace(/\./g,'%2E')).join('.'),segments:[...segments],values:node,inRepeatedParent});
      for(const v of node)if(v&&typeof v==='object')for(const [k,value] of Object.entries(v))if(value&&typeof value==='object')walk(value,path+'.'+k,true,[...segments,k]);
    }else if(node&&typeof node==='object')for(const [k,value]of Object.entries(node))if(value&&typeof value==='object')walk(value,path?path+'.'+k:k,inRepeatedParent,[...segments,k]);
  }
  walk(tree,'');
  if(!tables.length||(!legacyArrays&&newArrays)){const root=Object.entries(tree).find(([,v])=>v&&typeof v==='object');if(root)tables.push(wholeRoot={name:root[0],...xmlRecords([root[1]])});}
  const scalarKeys=new Map(),usedNames=new Set(tables.map(table=>table.name));
  for(const item of scalarPending){const key=JSON.stringify(item.segments);if(!scalarKeys.has(item.name))scalarKeys.set(item.name,new Set());scalarKeys.get(item.name).add(key);}
  for(const item of scalarPending){
    const key=JSON.stringify(item.segments),existing=nestedTargets.get(key);
    if(existing){existing.scalarSeen=true;continue;}
    if(scalarKeys.get(item.name).size>1||usedNames.has(item.name))continue;
    if(item.inRepeatedParent){registerNested(item.name,item.segments);nestedTargets.get(key).scalarSeen=true;}
    else{const table={name:item.name,...xmlRecords(item.values.map(value=>({'#text':value})))};Object.defineProperty(table,'__xmlScalarSegments',{value:[...item.segments]});tables.push(table);}
    usedNames.add(item.name);
  }
  function collect(node,segments=[],inRepeatedParent=false){
    const group=inRepeatedParent?nestedTargets.get(JSON.stringify(segments)):null;
    if(group){for(const value of Array.isArray(node)?node:[node]){group.rows.push(value===''?(group.scalarSeen?{'#text':''}:{}):value&&typeof value==='object'&&!Array.isArray(value)?value:{'#text':String(value??'')});}}
    if(Array.isArray(node)){for(const value of node)if(value&&typeof value==='object'&&!Array.isArray(value))for(const [key,child]of Object.entries(value))collect(child,[...segments,key],true);}
    else if(node&&typeof node==='object')for(const [key,child]of Object.entries(node))collect(child,[...segments,key],inRepeatedParent);
  }
  if(nestedTargets.size){collect(tree);for(let i=0;i<tables.length;i++)if(tables[i].__xmlNestedKey){const key=tables[i].__xmlNestedKey,group=nestedTargets.get(key);tables[i]={name:group.name,...xmlRecords(group.rows)};if(group.scalarSeen)Object.defineProperty(tables[i],'__xmlScalarSegments',{value:JSON.parse(key)});}}
  for(const hint of retainScalarTables){
    if(!hint||typeof hint.name!=='string'||!Array.isArray(hint.segments)||hint.segments.some(s=>typeof s!=='string'))continue;
    const existing=tables.find(t=>t.name===hint.name);
    if(existing){
      if(listPaths.get(hint.name)===JSON.stringify(hint.segments)&&hints.some(({name})=>name===hint.name))continue; // the same list, now with attributes or fields
      if(JSON.stringify(existing.__xmlScalarSegments)!==JSON.stringify(hint.segments))throw Error('Ambiguous XML record paths: '+hint.name);continue;
    }
    let nodes=[tree];for(const segment of hint.segments){const next=[];for(const node of nodes){for(const parent of Array.isArray(node)?node:[node])if(parent&&typeof parent==='object'&&Object.hasOwn(parent,segment)){const value=parent[segment];for(const child of Array.isArray(value)?value:[value])next.push(child);}}nodes=next;}
    if(!nodes.length)continue;
    const rows=nodes.map(value=>typeof value==='string'?{'#text':value}:value&&typeof value==='object'&&!Array.isArray(value)?(Object.hasOwn(value,'#text')||Object.keys(value).some(key=>!key.startsWith('@'))?value:{'#text':'',...value}):{'#text':String(value??'')});
    const table={name:hint.name,...xmlRecords(rows)};Object.defineProperty(table,'__xmlScalarSegments',{value:[...hint.segments]});tables.push(table);
  }
  const kept=[];
  for(const hint of hints){
    // The root stands as one record for lists that have an empty record. A label that used the fields of one record needs them again.
    const at=tables.findIndex(table=>table.name===hint.name);if(kept.some(table=>table.name===hint.name)||at>=0&&(tables[at]!==wholeRoot||hint.columns.every(column=>wholeRoot.columns.includes(column))))continue;
    const table=retainedTable(tree,hint,check,at>=0);if(!table)continue;
    if(at>=0)tables.splice(at,1);kept.push(table);
  }
  tables.unshift(...kept);

  if(!tables.length)throw Error('No record elements found in XML.');
  return tables.map(table=>{
    const filled=filledTable(table,'XML');if(filled!==table&&table.__xmlScalarSegments)Object.defineProperty(filled,'__xmlScalarSegments',{value:table.__xmlScalarSegments});return filled;
  });
}
// XML does not say what is a list: one <product> is a field of <products>, two are records. Gives the table that a label used by its name and columns when the number has
// changed: each element at that place is a record, or each record of the one list in the root that has grown. undefined when that is not certain.
function retainedTable(tree,{name,columns},check,onlyList){
  const found=new Map(),wanted=new Set(columns),parents=new Set(),list=value=>Array.isArray(value)?value:[value];
  for(const column of columns)for(let at=column.indexOf('.');at>0;at=column.indexOf('.',at+1))parents.add(column.slice(0,at));
  (function look(node,rest,segments){
    for(const item of list(node))if(item&&typeof item==='object')for(const [key,child]of Object.entries(item)){
      if(rest===key){const place=JSON.stringify([...segments,key]),values=found.get(place)||[];for(const value of list(child))values.push(value);found.set(place,values);}
      else if(rest.startsWith(key+'.'))look(child,rest.slice(key.length+1),[...segments,key]);
    }
  })(tree,name,[]);
  if(found.size!==1)return;
  // The lists in a record that hold wanted fields: [the keys to it, its records]
  const listsIn=(node,prefix,keys=[])=>Object.entries(node).flatMap(([key,value])=>{
    const path=prefix+key;if(!value||typeof value!=='object')return [];
    if(Array.isArray(value))return parents.has(path)||!prefix&&isRoot&&wanted.has(path)&&value.some(item=>item&&typeof item==='object')?[[[...keys,key],value]]:[];
    return parents.has(path)?listsIn(value,path+'.',[...keys,key]):[];
  });
  const isRoot=Object.hasOwn(tree,name)&&!Array.isArray(tree[name]),flat=(node,prefix)=>{check(node,prefix,new Set());return flatten(node,prefix);},without=(node,[key,...rest])=>({...node,[key]:rest.length?without(node[key],rest):{}});
  let items=[...found.values()][0],prefix='',shared={};
  if(isRoot&&items[0]&&typeof items[0]==='object'){
    const lists=listsIn(items[0],'');if(lists.length>1||onlyList&&!lists.length)return;
    if(lists.length){const [keys,values]=lists[0];shared=flat(without(items[0],keys),'');items=values;prefix=keys.join('.');}
  }
  // Check the number of missing cells in filledTable, after observing the actual fields.
  const rows=[];
  for(const item of items){
    const node=item&&typeof item==='object'?item:item===''?{}:{'#text':String(item)};if(listsIn(node,prefix&&prefix+'.').length)return; // a list in a record: which of its values is meant?
    const values={...shared,...flat(node,prefix)};if(prefix&&Object.hasOwn(node,'#text'))values[prefix]=node['#text']; // the element was a plain text

    const keys=Object.keys(values);
    if(columns.some(c=>!Object.hasOwn(values,c)&&keys.some(key=>key.startsWith(c+'.')))){
      throw Error('The source fields changed. Review the nested XML columns before replacing records.');
    }
    rows.push(Object.fromEntries(columns.filter(column=>Object.hasOwn(values,column)).map(column=>[column,values[column]])));
  }
  if(rows.some(row=>Object.keys(row).length))return {name,columns:[...columns],rows};
}
const {excelText,storedText,isDateFormat}=require('./database/excel-text');
const noSavedResult=()=>Error('Excel formula has no saved result. Recalculate and save the workbook first.');
// Whether ExcelJS makes a date of a number with this format, as version 0.2046 did in an .xlsx file: not of [h], and also of 0\ \m\m.
const isExcelJSDate=code=>/[ymdhMsb]/.test(code.replace(/\[[^\]]*]/g,'').replace(/"[^"]*"/g,''));
// A built-in date or time format of another language, such as the Thai number 71, has no code in the file. SheetJS gives the text of an English one.
const dateCode=(value,text,date1904)=>['m/d/yy','d-mmm-yy','d-mmm','mmm-yy','h:mm','h:mm:ss','m/d/yy h:mm','mm:ss','[h]:mm:ss','mmss.0','hh:mm','hh:mm:ss'].find(code=>text===XLSX.SSF.format(code,value,{date1904}))?.replace('hh','h');
// SheetJS does not know the numbers 41 and 43, the accounting formats without a currency. 5-8, 42 and 44 stay plain: their currency is that of the region.
const accountingCodes={41:'_(* #,##0_);_(* \\(#,##0\\);_(* "-"_);_(@_)',43:'_(* #,##0.00_);_(* \\(#,##0.00\\);_(* "-"??_);_(@_)'};
// Excel shows the numbers 20 and 21 as the time of Windows, 08:30 or 8:30. A format h:mm that somebody typed has another number and stays 8:30.
const timeCodes={20:'hh:mm',21:'hh:mm:ss'},clockCodes={'h:mm':'hh:mm','h:mm:ss':'hh:mm:ss'};
const ownCodes={...XLSX.SSF.get_table()};
// SheetJS gives the code of a format, not its number, so the codes for the built-in numbers go into the styles before it reads them. They come first: a code in the file wins.
function addBuiltInCodes(zip,codes){
  const styles=XLSX.CFB.find(zip,'/xl/styles.xml');if(!styles?.content)return zip;
  const list=Object.entries(codes).map(([id,code])=>'<numFmt numFmtId="'+id+'" formatCode="'+code.replace(/"/g,'&quot;')+'"/>').join('');
  const xml=new TextDecoder().decode(new Uint8Array(styles.content)).replace(/<numFmts\b[^<>]*\/>/,''),has=/<numFmts\b/.test(xml);
  styles.content=new TextEncoder().encode(xml.replace(has?/<numFmts\b[^<>]*>/:/<styleSheet\b[^<>]*>/,tag=>has?tag+list:tag+'<numFmts>'+list+'</numFmts>'));styles.size=styles.content.length;
  return zip;
}
// SheetJS takes the sizes and places in an archive only from the fields of 32 bits. A copy of an archive with ZIP64 fields in which those are filled in.
function withoutZip64(bytes){
  const file=new Uint8Array(bytes),view=new DataView(file.buffer),u16=at=>view.getUint16(at,true),u32=at=>view.getUint32(at,true),u64=at=>Number(view.getBigUint64(at,true)),set=(at,value)=>view.setUint32(at,value,true);
  const need=(at,mark)=>{if(u32(at)!==mark)throw Error('Not a ZIP64 archive.');return at;};
  // Reads the ZIP64 fields in the order of the given 32-bit ones, for those that are full, and takes away their mark.
  const fill=(at,size,fields)=>{for(const end=at+size;at+4<=end;at+=4+u16(at+2))if(u16(at)===1){let from=at+4;for(const field of fields)if(u32(field)===0xffffffff){set(field,u64(from));from+=8;}view.setUint16(at,0xffff,true);}};
  let end=file.length-22;while(u32(end)!==0x06054b50)end--; // a RangeError when there is none
  if(u32(end-20)===0x07064b50){const more=need(u64(end-12),0x06064b50),count=u64(more+32);if(count>=0xffff)throw Error('Too many files in the archive.');view.setUint16(end+8,count,true);view.setUint16(end+10,count,true);set(end+12,u64(more+40));set(end+16,u64(more+48));}
  const count=u16(end+10);let at=u32(end+16);
  for(let i=0;i<count;i++){
    const name=u16(need(at,0x02014b50)+28),size=u16(at+30);fill(at+46+name,size,[at+24,at+20,at+42]);
    const local=need(u32(at+42),0x04034b50);view.setUint16(local+6,u16(local+6)&~8,true);for(const [to,from]of [[14,16],[18,20],[22,24]])set(local+to,u32(at+from)); // without the bit for sizes that follow the data
    fill(local+30+u16(local+26),u16(local+28),[]);at+=46+name+size+u16(at+32);
  }
  return file;
}
// {stored:{column:[text or null per record]}} beside the texts that are seen: what version 0.2046 gave for the cell where that is another text, because labels made with it
// calculate, compare and choose records by it. {} when there is none. value(r,c) is the stored text of a cell.
function storedForms(names,lines,value,asShown){
  const stored={};names.forEach((name,c)=>{const list=lines.map((line,r)=>{const own=value(r,c);return own===(line[c]??'')?null:own;});if(list.some(own=>own!==null))stored[name]=list;});
  return Object.keys(stored).length?{stored,...(asShown&&{asShown})}:{};
}
// The stored values of a saved connection. A column that does not fit its table is left out.
function savedForms(table){
  const stored={};if(!table.stored||typeof table.stored!=='object')return {};
  for(const column of table.columns){const list=Object.hasOwn(table.stored,column)&&table.stored[column];if(Array.isArray(list)&&list.length===table.rows.length&&list.every(value=>value===null||typeof value==='string')&&list.some(value=>value!==null))stored[column]=list;}
  return Object.keys(stored).length?{stored,...(table.asShown===true&&{asShown:true})}:{};
}
// The name of a column in an .xlsx file as version 0.2046 made it, its mistakes included, because a saved label finds its fields by it. undefined where it refused the file.
function columnName(cell){
  try{const {value}=cell,own=value&&typeof value==='object'&&('formula'in value||'sharedFormula'in value)?value.result:value instanceof Date?value:cell.text;return own instanceof Date?databaseDateText(own):own==null?undefined:String(own);}catch{} // no text in a merged cell
}
// A library that cannot read a workbook says so in words of its own.
const workbookError=error=>new DatabaseProviderError(/password|ECMA-376|^Encryption/i.test(error?.message)?'FILE_PASSWORD':'FILE_FORMAT');
function sheetTable(name,names,lines,forms){
  const rowsOf=lines=>records(lines.map(values=>Object.fromEntries(names.map((column,i)=>[column,values[i]??'']))));
  return {name,...rowsOf(lines),...forms()};
}
// Reads the sheets one by one, so that a bad one does not close the workbook. With listProblems it is in the list too, with its error, else only the usable ones are.
function readSheets(sheets,read,listProblems){
  const tables=[];
  for(const [name,sheet]of sheets)try{const table=read(name,sheet);if(table)tables.push(table);}catch(error){tables.push({name,columns:[],rows:[],error});}
  if(!tables.length)throw Error('No worksheets with headers and records found.');
  if(listProblems)return usableFirst(tables,table=>!table.error);
  const usable=tables.filter(table=>!table.error);if(!usable.length)throw tables[0].error;return usable;
}
function checkSize(type,size){if(type==='sqlite'&&size>256*1024*1024)throw Error('Import a file smaller than 256 MB.');if(!Number.isSafeInteger(size)||size<0)throw Error('This file is too large to read into memory.');}
async function importFile(type,bytes,options={}){
  // Legacy Data Builder files can still be decoded without advertising a new wizard connector.
  if(!fileTypes.has(type))throw Error(types.find(t=>t.id===type)?.description||'Unsupported database type.');
  checkSize(type,bytes.byteLength);
  if(type==='excel'){
    // SheetJS supplies the legacy binary Excel reader; retain ExcelJS for .xlsx fidelity.
    if(bytes[0]===0xD0&&bytes[1]===0xCF){
      // SheetJS keeps the format codes of the file read before, and a number without a code in this file would get one of those.
      const codes=XLSX.SSF.get_table(),read=(more,options)=>{for(const id in codes)delete codes[id];Object.assign(codes,ownCodes,more);try{return XLSX.read(bytes,{type:'array',...options});}catch(error){throw workbookError(error);}};
      const book=read({...accountingCodes,...(options.timeLeadingZero&&timeCodes)},{cellNF:true}),date1904=!!book.Workbook?.WBProps?.date1904;let plain;return readSheets(book.SheetNames.map(name=>[name,book.Sheets[name]]),(name,sheet)=>{const range=XLSX.utils.decode_range(sheet['!ref']||'A1'),stored={};
      for(const [address,cell]of Object.entries(sheet)){
        if(cell?.f&&cell.v==null)throw noSavedResult();
        if(!/^[nbes]$/.test(cell?.t)||cell.v==null)continue;
        const code=cell.z??(cell.t==='n'?dateCode(cell.v,cell.w,date1904):undefined);let text=cell.t==='e'?cell.w:excelText(cell.v,code,date1904);
        stored[address]=cell.t==='e'?text:storedText(cell.v,cell.t==='n'&&isDateFormat(code)&&isExcelJSDate(code),date1904); // an error has a number too
        // A column has the name that SheetJS gives with its own codes, as in version 0.2046, because a saved label finds its fields by it. A hidden name is still a name.
        if(XLSX.utils.decode_cell(address).r===range.s.r)text=(cell.t==='n'||cell.t==='b'?XLSX.utils.format_cell((plain??=read()).Sheets[name][address]):cell.t==='s'?XLSX.utils.format_cell(cell):text).trim()||stored[address];
        sheet[address]={t:'s',v:text,w:text};
      }
      let lines=XLSX.utils.sheet_to_json(sheet,{header:1,raw:false,defval:''}),own=lines.map((line,r)=>line.map((text,c)=>stored[XLSX.utils.encode_cell({r:range.s.r+r,c:range.s.c+c})]??text));if(lines.length<2)return;
      if(isPackedTabColumn(lines)){lines=splitTabs(lines);own=splitTabs(own);}
      // Strip formatting-only columns on the right. Keep row positions for stored Excel values.
      let width=lines[0].length;
      while(width&&lines.every(row=>row[width-1]===''||row[width-1]==null))width--;
      lines[0].length=width;
      const names=lines.shift().map(v=>String(v).trim());checkNames(names,'Worksheet '+name+' has invalid or duplicate column names.');return sheetTable(name,names,lines,()=>storedForms(names,lines,(r,c)=>own[r+1][c]??'',true));},options.listProblems);}
    const book=new ExcelJS.Workbook();try{await book.xlsx.load(bytes);}catch(error){throw workbookError(error);}
    // ExcelJS changes format codes (0\% becomes 0%) and makes dates of numbers with a unit (0\ \m\m); SheetJS gives the number and the format as the file holds them.
    const read=more=>({type:'array',cellHTML:false,cellFormula:false,...more});
    let stored,texts,file=bytes;const parse=()=>{stored=XLSX.parse_zip(addBuiltInCodes(XLSX.CFB.read(file,{type:'buffer'}),{...accountingCodes,...(options.timeLeadingZero&&timeCodes)}),read({cellNF:true,cellText:false}));};
    try{parse();}catch{try{file=withoutZip64(bytes);parse();}catch{}} // for the rest ExcelJS knows most formats too
    const date1904=!!(stored?stored.Workbook?.WBProps:book.properties)?.date1904;
    // [the text that is seen, the stored one]. dated: ExcelJS made a date of the number, as in version 0.2046, also of 25 with 0\ \m\m.
    const fromNumber=(value,code,dated)=>[excelText(value,code,date1904),storedText(value,dated&&(!code||code==='General'||isDateFormat(code)),date1904)],fromText=(text,code)=>[excelText(text,code),String(text)];
    const readCell=(cell,name)=>{
      const kept=stored?.Sheets[name]?.[cell.address],style=stored?kept?.z:options.timeLeadingZero&&clockCodes[cell.numFmt]||cell.numFmt;
      const formula=cell.type===ExcelJS.ValueType.Formula,value=formula?cell.result:cell.value?.hyperlink?cell.value.text:cell.value,dated=value instanceof Date;
      if(kept?.t==='n'||kept?.t==='b')return fromNumber(kept.v,kept.z??dateCode(kept.v,(texts??=XLSX.read(file,read())).Sheets[name][cell.address].w,date1904),dated);
      if(formula&&typeof value!=='string'&&kept?.t==='s')return fromText(kept.v,style); // the empty text of =IF(A2="","",A2) is a saved result too
      if(formula&&value==null)throw noSavedResult();
      if(value==null)return ['',''];if(value.error)return [value.error,value.error];
      // ExcelJS makes 0% of 0\% too, so without SheetJS nobody knows whether 15 or 0.15 is 15%.
      if(typeof value==='number')return fromNumber(value,!stored&&/%/.test(style?.replace(/"[^"]*"/g,''))?undefined:style);
      if(dated&&style&&style!=='General')return fromNumber(+(value/86400000+25569-(date1904?1462:0)).toFixed(7),style,true); // ExcelJS makes dates of numbers
      if(dated)return [databaseDateText(value),databaseDateText(value)];
      return fromText(value.richText?.map(part=>part.text).join('')??value,style);
    };
    const sheets=[];
    for(const sheet of book.worksheets){
      const tables=sheet.getTables?.()||[];
      const multiple=tables.length>1&&tables.every(t=>t.table?.tableRef);
      if(!multiple){sheets.push([sheet.name,{sheet}]);continue;}
      for(const table of tables)sheets.push([table.name,{sheet,range:XLSX.utils.decode_range(table.table.tableRef),totals:table.totalsRow}]);
    }
    return readSheets(sheets,(name,{sheet,range,totals})=>{
      if(!sheet.actualRowCount)return;
      const start=range?range.s.c+1:1,end=range?range.e.c+1:sheet.columnCount;
      let lines=[],own=[];
      const first=sheet.findRow(1),third=sheet.findRow(3);
      const title=!range&&first?.actualCellCount===1&&!sheet.findRow(2)?.actualCellCount&&third?.actualCellCount>1;
      sheet.eachRow((row,n)=>{
        if(range&&(n<=range.s.r||n>range.e.r+1-(totals?1:0))||title&&n===1)return;
        const line=[],values=[];
        for(let i=start;i<=end;i++){
          const cell=row.getCell(i).master,[text,value]=readCell(cell,sheet.name);
          const header=lines.length?undefined:columnName(cell)??value;
          line.push(header??text);values.push(header??value);
        }
        lines.push(line);own.push(values);
      });
      if(!lines.length)return;
      if(isPackedTabColumn(own)){lines=splitTabs(lines);own=splitTabs(own);}
      while(lines[0]?.at(-1)==='')lines[0].pop();
      const names=lines.shift().map(s=>s.trim());if(!names.length)return;
      checkNames(names,'Worksheet '+sheet.name+' has invalid or duplicate column names.');
      if(lines.length)return sheetTable(name,names,lines,()=>storedForms(names,lines,(r,c)=>own[r+1][c]??''));
    },options.listProblems);
  }
  if(type==='sqlite')return require('./database/sqlite-reader').readSqlite(bytes,options.wal);
  if(type==='json'&&bytes[0]===255&&bytes[1]===254)options={...options,encoding:'utf-16le'};
  if(type==='json'&&bytes[0]===254&&bytes[1]===255)options={...options,encoding:'utf-16be'};
  const text=type==='text'?require('./database/text-encoding').decodeText(bytes,options.encoding):type==='xml'?decodeXml(bytes,options.encoding):decode(bytes,options.encoding);
  if(type==='import'){
    if(text.trimStart().startsWith('<'))throw Error('BarTender DatabaseSetup XML is not supported yet. Choose a Q LABEL connection snapshot (.json).');
    const value=parseJson(text);
    if(value?.format!=='ZebraBarConnection'||(isRawNumber(value.version)?Number(value.version.rawJSON):value.version)!==1||!Array.isArray(value.connection?.tables)||!value.connection.tables.length)throw Error('Invalid or unsupported connection snapshot.');
    const names=new Set();
    return value.connection.tables.map(table=>{
      if(typeof table?.name!=='string'||!table.name.trim()||reserved.has(table.name)||names.has(table.name))throw Error('Connection tables need unique non-empty names.');
      names.add(table.name);
      if(!Array.isArray(table.columns)||!table.columns.length||table.columns.some(c=>typeof c!=='string'||!c.trim()||reserved.has(c))||new Set(table.columns).size!==table.columns.length)throw Error('Connection columns must be unique, non-empty and not reserved.');
      if(!Array.isArray(table.rows))throw Error('Connection rows must be an array.');
      const parsed=table.rows.length?records(table.rows):{columns:[],rows:[]};
      if(parsed.columns.some(c=>!table.columns.includes(c)))throw Error('Connection rows contain unknown columns.');
      return {name:table.name,columns:[...table.columns],rows:parsed.rows.map(row=>Object.fromEntries(table.columns.map(c=>[c,row[c]??'']))),...savedForms(table)};
    });
  }
  if(type==='builder')return require('./database/databuilder').parseDataBuilder(text);
  if(type==='text')return [{name:'Records',...(options.widths?parseFixedWidth(text,options):parseText(text,options))}];
  if(type==='xml')return xmlTables(text,{retainScalarTables:options.retainScalarTables,retainRecordTables:options.retainRecordTables});
  const value=parseJson(text);
  const wrapped=!Array.isArray(value)&&Array.isArray(value?.data)&&value.data.length&&value.data.every(row=>row&&typeof row==='object'&&!Array.isArray(row)&&!isRawNumber(row));
  const rows=wrapped?value.data:Array.isArray(value)?value:[value];
  return [filledTable({name:'Records',...records(rows)},'JSON')];
}
// The name of the field for each column. A column in Thai has no character that a field name may hold, so it is named by its place in the file: Field_2.
function fieldNames(table,columns,prefix){
  const letters=value=>/[A-Za-z]/.test(String(value).normalize('NFKC')),names=new Map();
  const wanted=columns.map(column=>[column,fieldName(prefix+(letters(column)||letters(prefix)&&/\d/.test(column.normalize('NFKC'))?column:'Field_'+(table.columns.indexOf(column)+1)))]);
  // Two columns can lead to one name. The column that has this very name keeps it, the other gets a number.
  const used=new Set();for(const own of [true,false])for(const [column,base] of wanted)if((prefix+column===base)===own){let name=base,number=2;while(used.has(name))name=base+'_'+number++;used.add(name);names.set(column,name);}
  return names;
}
function createSources(table,columns,{prefix='',row='auto',fileName=''}={},existing={}){
  if(!columns.length)throw Error('Choose at least one field.');
  for(const column of columns)if(!table.columns.includes(column))throw Error('Unknown column: '+column);
  const sources={},names=fieldNames(table,columns,prefix);
  for(const column of columns){
    const name=names.get(column);if(!name||reserved.has(name)||Object.hasOwn(existing,name))throw Error('Field name already exists or is invalid: '+name);
    sources[name]={category:'Database Fields',type:'table',rows:table.rows,column,row,fileName};
  }
  return sources;
}
function printTemplate(template,useRecords){
  if(!useRecords||!template.database_connection)return template;
  const fields=Object.assign({},...(template.database_connections||[]).map(c=>c.fields||{}),template.database_connection.fields||{});
  const sources={...template.data_sources};
  for(const name of Object.keys(fields))if(sources[name]?.type==='table'&&sources[name].row==='auto')sources[name]={...sources[name],type:'entry',value:sources[name].rows[0]?.[sources[name].column]??''};
  return {...template,data_sources:sources};
}
class Wizard{
  constructor(){this.step=0;this.type=null;this.tables=[];this.tableIndex=0;this.columns=[];this.fileName='';}
  select(type){if(!types.find(t=>t.id===type)?.supported)throw Error('This database connector is unavailable.');if(this.type!==type){this.tables=[];this.columns=[];}this.type=type;}
  load(tables,name){if(!tables.length)throw Error('No tables found.');this.tables=tables;this.fileName=name;this.chooseTable(0);}
  chooseTable(index){if(!this.tables[index])throw Error('Choose a valid table.');this.tableIndex=index;this.columns=[...this.tables[index].columns];}
  next(){if(this.step===0&&!this.type)throw Error('Select a database type.');if(this.step===1&&!this.tables.length)throw Error('Load a data file first.');if(this.step>=2)throw Error('Already on the last step.');this.step++;}
  back(){this.step=Math.max(0,this.step-1);}
  finish(options,existing){if(this.step!==2)throw Error('Complete the setup steps first.');return createSources(this.tables[this.tableIndex],this.columns,{...options,fileName:this.fileName},existing);}
}
module.exports={types,usableFirst,checkSize,parseText,parseFixedWidth,records,xmlTables,importFile,createSources,printTemplate,Wizard,connections:require('./database/connections')};
