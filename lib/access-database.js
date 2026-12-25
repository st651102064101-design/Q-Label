'use strict';
const {execFile}=require('node:child_process'),fs=require('node:fs/promises'),path=require('node:path');
const {databaseDateText}=require('./database-date-text'),{DatabaseProviderError}=require('./database/provider-error');
const CANCELLED='Access request cancelled.';
// The window shows the sentence of the code. The text beside it can be the engine's: it is for a developer only.
const failure=(code,text)=>Object.assign(new DatabaseProviderError(code),{name:'Error',message:text});
const damaged=()=>failure('FILE_FORMAT','This Access file is damaged or incomplete.'),locked=()=>failure('FILE_PASSWORD','This Access database is password protected. Remove the password in Access and try again.');

// ---- The text of a value: what the engine and .NET write, so that a label does not change when another PC refreshes it ----
const DAY=86400000,ZERO_DAY=Date.UTC(1899,11,30),sorter=new Intl.Collator('en');
// Access keeps a time of day as the day 1899-12-30: only the time is written, as ConvertTo-QLabelText in scripts/database-windows-connection.ps1 does
function dateText(ms){const text=databaseDateText(new Date(ms)).replace(/^\d+/,year=>year.padStart(4,'0'));return ms>ZERO_DAY&&ms<ZERO_DAY+DAY?text.slice(11)||'00:00:00':text;}
// days since 1899-12-30; before that day the fraction still counts forward
function oleDate(value){let ms=Math.trunc(value*DAY+(value<0?-.5:.5));if(ms<0)ms-=ms%DAY*2;return dateText(ZERO_DAY+ms);}
const trim=text=>text.includes('.')?text.replace(/\.?0+$/,''):text;
function decimal(n,scale,negative){const digits=String(n).padStart(scale+1,'0'),cut=digits.length-scale;return (negative&&n?'-':'')+digits.slice(0,cut)+(scale?'.'+digits.slice(cut):'');}
// .NET Single and Double: 7 or 15 digits, 1E+15 and 1E-05 beyond them
function number(value,digits){
  if(value===0)return '0';if(!Number.isFinite(value))return String(value);
  const [mantissa,exponent]=value.toExponential(digits-1).split('e'),power=Number(exponent);
  return power>-5&&power<digits?String(Number(value.toPrecision(digits))):trim(mantissa)+'E'+(power<0?'-':'+')+String(Math.abs(power)).padStart(2,'0');
}
const hex=(value,digits)=>value.toString(16).padStart(digits,'0');

// ---- Built-in reader: reads the file itself, needs no Access Database Engine ----
// An Access file is a row of pages, 2 KB in Access 97 and 4 KB since. Page 0 is the header, page 2 defines MSysObjects, the list of what is
// in the file. A table has definition pages (its columns, and where the map of its data pages is); long texts lie in pages of their own.
const BLOCK=65536,MAX_BLOCKS=1024;
// places in a page: count of records | in a table definition: counts of columns and indexes, first index entry and its size, map of the pages,
// size of a name length and of a column entry | in a column entry: number, place among the variable columns, order, flags, fixed place, length
const ACCESS_97={size:2048,rows:8,columns:25,indexes:31,start:43,index:8,map:35,name:1,entry:18,number:1,variable:3,order:5,flags:13,fixed:14,length:16};
const ACCESS_2000={size:4096,rows:12,columns:45,indexes:51,start:63,index:12,map:55,name:2,entry:25,number:5,variable:7,order:9,flags:15,fixed:21,length:23};
const CODE_PAGES={874:'windows-874',932:'shift_jis',936:'gbk',949:'euc-kr',950:'big5'};
function rc4(key,data){
  const s=Uint8Array.from({length:256},(_,i)=>i);
  for(let i=0,j=0;i<256;i++){j=(j+s[i]+key[i%key.length])&255;const t=s[i];s[i]=s[j];s[j]=t;}
  for(let n=0,i=0,j=0;n<data.length;n++){i=(i+1)&255;j=(j+s[i])&255;const t=s[i];s[i]=s[j];s[j]=t;data[n]^=s[(s[i]+s[j])&255];}
}
async function openAccessFile(handle,signal){
  async function readAt(at,length){const data=Buffer.alloc(length);let size=0;for(let got=1;got&&size<length;size+=got)got=(await handle.read(data,size,length-size,at+size)).bytesRead;return data.subarray(0,size);}
  const head=await readAt(0,2048);if(head.length<2048||!/^Standard (Jet|ACE) DB$/.test(head.toString('latin1',4,19)))throw failure('FILE_FORMAT','This file is not a Microsoft Access database.');
  const version=head[20],old=version===0,at=old?ACCESS_97:ACCESS_2000,size=at.size;
  rc4([0xc7,0xda,0x39,0x6b],head.subarray(24,24+(old?126:128)));
  // An .mdb keeps its password in the header (hidden under the creation date since Access 2000) and can be read without it: refuse it like the engine does.
  // The pages of a protected .accdb are encrypted; an .mdb with a page key and no password is only "encoded" and opens everywhere.
  const cover=Buffer.alloc(4),pageKey=head.readUInt32LE(62);if(!old)cover.writeInt32LE(Math.floor(head.readDoubleLE(114)));
  if(head.subarray(66,66+(old?20:40)).some((byte,i)=>byte!==cover[i%4])||pageKey&&version>1)throw locked();
  // Blocks of 16 pages: a file on a network drive needs few requests.
  const blocks=new Map();
  async function page(n){
    const start=n*size-n*size%BLOCK;let block=blocks.get(start);
    if(!block){
      if(signal?.aborted)throw Error(CANCELLED);
      block=await readAt(start,BLOCK);if(blocks.size>=MAX_BLOCKS)blocks.clear();blocks.set(start,block);
      if(pageKey)for(let from=0;from<block.length;from+=size){const key=Buffer.alloc(4);key.writeUInt32LE(((start+from)/size^pageKey)>>>0);rc4(key,block.subarray(from,from+size));}
    }
    const data=block.subarray(n*size-start,n*size-start+size);if(data.length<size)throw damaged();return data;
  }
  const codePage=head.readUInt16LE(60),decoder=old&&new TextDecoder(CODE_PAGES[codePage]||'windows-'+(codePage>=1250&&codePage<=1258?codePage:1252));
  // Unicode since Access 2000; after FF FE it is packed: a zero byte switches between one and two bytes for a character
  function string(data){
    if(old)return decoder.decode(data);if(data[0]!==0xff||data[1]!==0xfe)return data.toString('utf16le');
    const out=Buffer.alloc(data.length*2);let to=0,packed=true;
    for(let i=2;i<data.length;)if(!data[i]){packed=!packed;i++;}else{out[to]=data[i++];if(!packed)out[to+1]=data[i++];to+=2;}
    return out.toString('utf16le',0,to);
  }
  function record(data,i){if(i>=data.readUInt16LE(at.rows))throw damaged();return data.subarray(data.readUInt16LE(at.rows+2+i*2)&0x1fff,i?data.readUInt16LE(at.rows+i*2)&0x1fff:size);}
  const pointed=async pointer=>record(await page(pointer>>>8),pointer&255);
  // a long text is in the record itself, in one record of another page or in a chain of them
  async function long(data){
    const length=data.readUInt32LE(0)&0x3fffffff,where=data.readUInt32LE(0)>>>30;let pointer=data.readUInt32LE(4);
    if(where){const whole=(where&2?data.subarray(12):await pointed(pointer)).subarray(0,length);if(whole.length<length)throw damaged();return whole;}
    const parts=[];for(let left=length;left>0;){const part=await pointed(pointer);if(part.length<5)throw damaged();pointer=part.readUInt32LE(0);parts.push(part.subarray(4,4+left));left-=part.length-4;}
    return Buffer.concat(parts);
  }
  async function definition(first){
    const parts=[];for(let n=first;n;){const data=await page(n);if(data[0]!==2||parts.length>999)throw damaged();parts.push(data.subarray(parts.length?8:0));n=data.readUInt32LE(4);}
    const table=Buffer.concat(parts),count=table.readUInt16LE(at.columns),columns=[];let entry=at.start+table.readInt32LE(at.indexes)*at.index,name=entry+count*at.entry;
    for(let i=0;i<count;i++,entry+=at.entry){
      const data=table.subarray(entry,entry+at.entry),length=old?table[name]:table.readUInt16LE(name),extra=old?0:data[16];name+=at.name;
      columns.push({name:string(table.subarray(name,name+length)),type:data[0],number:data.readUInt16LE(at.number),variable:data.readUInt16LE(at.variable),order:data.readUInt16LE(at.order),fixed:data[at.flags]&1?data.readUInt16LE(at.fixed):-1,length:data.readUInt16LE(at.length),scale:data[12],list:old?0:data.readInt32LE(11),calculated:(extra&0xc0)===0xc0,history:!!(extra&0x20),key:!!(extra&8)});name+=length;
    }
    columns.sort((a,b)=>a.order-b.order);
    async function pages(){
      const map=await pointed(table.readUInt32LE(at.map)),found=[],add=(bits,from)=>{for(let i=0;i<bits.length*8;i++)if(bits[i>>3]&1<<(i&7))found.push(from+i);};
      // one bit for each page: here, or for a big table in pages of their own
      if(map[0]===0)add(map.subarray(5),map.readUInt32LE(1));else if(map[0]!==1)throw damaged();
      else for(let i=0;1+i*4+4<=map.length;i++){const n=map.readUInt32LE(1+i*4);if(n)add((await page(n)).subarray(4),i*(size-4)*8);}
      return found;
    }
    async function* rows(){
      for(const n of await pages()){
        const data=await page(n);if(data[0]!==1||data.readUInt32LE(4)!==first)continue;   // no longer a data page of this table; the engine passes over it too
        for(let i=0,count=data.readUInt16LE(at.rows);i<count;i++){
          const flags=data.readUInt16LE(at.rows+2+i*2);if(flags&0x8000)continue;   // deleted, or a moved record that is read at its old place
          yield flags&0x4000?await pointed(record(data,i).readUInt32LE(0)):record(data,i);
        }
      }
    }
    return {columns,rows};
  }
  // Where a variable column begins and ends. Access 97 has one byte for a place and a list of the columns after which 256 is added.
  function bounds(row,mask,i){
    if(!old)return [row.readUInt16LE(mask-4-i*2),row.readUInt16LE(mask-6-i*2)];
    const count=row[mask-1];let jumps=(row.length-1)>>8;const last=mask-2-jumps;if((last-count)>>8<jumps)jumps--;
    const place=n=>{let passed=0;for(let k=0;k<=n;k++)while(passed<jumps&&k===row[mask-2-passed])passed++;return row[last-n]+passed*256;};
    return [place(i),place(i+1)];
  }
  // the bytes of a column in a record, null when it is empty; the end of the record tells which are not empty, and there Yes/No has its value
  function raw(row,column){
    const count=old?row[0]:row.readUInt16LE(0),mask=row.length-((count+7)>>3);if(mask<(old?1:2))throw damaged();
    const filled=column.number<count&&!!(row[mask+(column.number>>3)]&1<<(column.number&7));
    if(column.type===1&&!column.calculated)return filled;if(!filled)return null;
    if(column.fixed>=0){const from=(old?1:2)+column.fixed;return row.subarray(from,from+column.length);}
    return row.subarray(...bounds(row,mask,column.variable));
  }
  function text(column,data){
    switch(column.type){
      case 1:return data===true||data[0]?'True':'False';
      case 2:return String(data[0]);case 3:return String(data.readInt16LE(0));case 4:return String(data.readInt32LE(0));case 19:return String(data.readBigInt64LE(0));
      case 5:{const n=data.readBigInt64LE(0);return n?trim(decimal(n<0n?-n:n,4,n<0n)):'0.0000';}
      case 6:return number(data.readFloatLE(0),7);case 7:return number(data.readDoubleLE(0),15);case 8:return oleDate(data.readDoubleLE(0));
      case 10:case 12:return string(data);
      case 15:return [hex(data.readUInt32LE(0),8),hex(data.readUInt16LE(4),4),hex(data.readUInt16LE(6),4),data.toString('hex',8,10),data.toString('hex',10,16)].join('-');
      case 16:{
        if(column.calculated)return trim(decimal(BigInt(data.readUInt32LE(4))<<64n|data.readBigUInt64LE(8),data[2],data[3]&0x80));
        let n=0n;for(let i=1;i<17;i+=4)n=n<<32n|BigInt(data.readUInt32LE(i));return decimal(n,column.scale,data[0]&0x80);
      }
      // days since 0001-01-01, the time of the day and the number of decimals in it: 7, or 0 in a field that SQL added to a table
      case 20:{const [days,time,decimals]=data.toString('latin1').split(':'),start=new Date(0);start.setUTCFullYear(1,0,1);return dateText(start.getTime()+days*DAY+Math.trunc(time/10**parseInt(decimals,10))*1000);}
      default:return '';   // pictures and other binary data
    }
  }
  async function cell(row,column){
    let data=raw(row,column);if(data===null)return '';
    if(column.lists)return column.lists.get(data.readInt32LE(0))||'';
    if(column.type===12&&!column.calculated)data=await long(data);
    if(column.calculated){if(!column.length)data=await long(data);data=data.subarray(20,20+data.readUInt32LE(16));if(!data.length)return '';}
    return text(column,data);
  }
  let objects;
  async function tables(){
    if(objects)return objects;const {columns,rows}=await definition(2),found=[],[id,name,type,flags,properties]=['Id','Name','Type','Flags','LvProp'].map(name=>columns.find(column=>column.name===name));
    for await(const row of rows())if((raw(row,type).readInt16LE(0)&0x7f)===1)found.push({name:string(raw(row,name)),first:raw(row,id).readInt32LE(0)&0xffffff,system:!!((raw(row,flags)?.readInt32LE(0)||0)&0x80000002),properties:properties?raw(row,properties):null});
    return objects=found.sort((a,b)=>sorter.compare(a.name,b.name));
  }
  // A calculated column says only what its expression gives; the type of the stored result is in the properties of the table.
  function resultTypes(data){
    const names=[],types=new Map(),step=n=>{if(!n)throw damaged();return n;};
    for(let from=4,end;from+6<=data.length;from=end){
      end=from+step(data.readUInt32LE(from));let i=from+6;
      if(data.readUInt16LE(from+4)===0x80)for(;i<end;i+=2+data.readUInt16LE(i))names.push(data.toString('utf16le',i+2,i+2+data.readUInt16LE(i)));
      else{const owner=data.toString('utf16le',i+6,i+6+data.readUInt16LE(i+4));for(i+=step(data.readUInt32LE(i));i<end;i+=step(data.readUInt16LE(i)))if(names[data.readUInt16LE(i+4)]==='ResultType')types.set(owner,data[i+8]);}
    }
    return types;
  }
  // Attachments and fields with several values: the record has a number, the values are the records of a hidden table with that number.
  async function valueLists(first,column){
    const index=await definition((await tables()).find(table=>table.name==='MSysComplexColumns').first),field=name=>index.columns.find(column=>column.name===name);let hidden;
    for await(const row of index.rows())if(raw(row,field('ConceptualTableID')).readInt32LE(0)===first&&raw(row,field('ComplexID')).readInt32LE(0)===column.list)hidden=raw(row,field('FlatTableID')).readInt32LE(0);
    const {columns,rows}=await definition(hidden),key=columns.find(column=>column.key),shown=columns.find(column=>column.name==='FileName')||columns.find(column=>column.name==='Value'),lists=new Map();
    for await(const row of rows()){const id=raw(row,key)?.readInt32LE(0),value=await cell(row,shown);if(value)lists.set(id,[...lists.get(id)||[],value]);}
    for(const [id,values]of lists)lists.set(id,values.sort(shown.type===10||shown.type===15?sorter.compare:(a,b)=>a-b).join(';'));
    return lists;
  }
  // the first records of a table; none for its columns only
  async function read(table,limit){
    const {columns,rows}=await definition(table.first),shown=columns.filter(column=>!column.history),found={columns:shown.map(column=>column.name),rows:[],more:false};if(!limit)return found;
    const types=table.properties&&shown.some(column=>column.calculated)?resultTypes(await long(table.properties)):new Map();
    for(const column of shown){if(column.calculated)column.type=types.get(column.name)||column.type;if(column.type===18)column.lists=await valueLists(table.first,column);}
    for await(const row of rows()){
      if(found.rows.length===limit){found.more=true;break;}
      const values=[];for(const column of shown){const value=await cell(row,column);values.push([column.name,value]);}
      found.rows.push(Object.fromEntries(values));
    }
    return found;
  }
  return {tables:async()=>(await tables()).filter(table=>!table.system),read};
}
// The file is opened for reading only and shared, so another program can have it open at the same time, also for writing. Access writes the pages
// of one change one after the other and counts its writes in page 0: a result is used only when nothing was written while it was read.
const NOT_ALLOWED=['FILE_IN_USE','Windows does not allow Q-Label to read this Access file.'],CANNOT_READ={ENOENT:['FILE_NOT_FOUND','This Access file was not found.'],EBUSY:['FILE_IN_USE','Another program has this Access file open for itself only. Close it there and try again.'],EPERM:NOT_ALLOWED,EACCES:NOT_ALLOWED};
const named=error=>CANNOT_READ[error.code]?failure(...CANNOT_READ[error.code]):error;
async function withAccessFile(file,signal,work){
  const handle=await fs.open(file,'r').catch(error=>{throw named(error);}),state=async()=>(await handle.stat()).mtimeMs+(await handle.read(Buffer.alloc(4096),0,4096,0)).buffer.toString('latin1');
  try{
    for(const start=Date.now();;await new Promise(resolve=>setTimeout(resolve,20))){
      const before=await state();let result,fault;
      try{result=await work(await openAccessFile(handle,signal));}catch(error){fault=error instanceof RangeError||error instanceof TypeError?damaged():error;}   // a place outside its page
      if(signal?.aborted)throw Error(CANCELLED);
      if(await state()===before){if(fault)throw fault;return result;}
      if(Date.now()-start>10000)throw failure('FILE_IN_USE','Another program is changing this Access file all the time. Try again when it has finished.');
    }
  }catch(error){throw named(error);}finally{await handle.close();}
}
// The same answers as scripts/query-access.ps1.
function queryBuiltIn(file,{operation,selection,limit},signal){
  return withAccessFile(file,signal,async access=>{
    const tables=await access.tables();if(operation==='schema')return tables.map(({name})=>({name,schema:null,catalog:null,kind:'table'}));
    const table=tables.find(table=>table.name===selection?.name);if(!table)throw failure('INVALID_TABLE_SELECTION','The selected Access table no longer exists.');
    const {columns,rows,more}=await access.read(table,operation==='describe'?0:operation==='preview'?limit:Infinity);
    if(operation==='describe')return {columns};return {columns,rows,complete:!more,hasMore:more};
  });
}
function readBuiltIn(file){
  return withAccessFile(file,undefined,async access=>{const found=[];for(const table of await access.tables()){const {columns,rows}=await access.read(table,Infinity);found.push({name:table.name,columns,rows});}return found;});
}

// ---- The engine when it is installed, the built-in reader when it is not or when it fails ----
// The numbers of the engine, as Get-QLabelFailureCode in scripts/database-windows-connection.ps1 reads them, and those for damage and permissions.
const CAUSES={3031:'FILE_PASSWORD',3028:'LOGIN_FAILED',3029:'LOGIN_FAILED',3024:'FILE_NOT_FOUND',3044:'FILE_NOT_FOUND',3008:'FILE_IN_USE',3045:'FILE_IN_USE',3051:'FILE_IN_USE',3356:'FILE_IN_USE',3011:'FILE_FORMAT',3049:'FILE_FORMAT',3274:'FILE_FORMAT',3343:'FILE_FORMAT',3033:'PERMISSION_DENIED',3110:'PERMISSION_DENIED',3111:'PERMISSION_DENIED',3112:'PERMISSION_DENIED'};
let noEngine=process.platform!=='win32';   // remembered until Q-Label closes: starting PowerShell for each step to hear the same answer takes a second
function askEngine(script,args,signal){
  return new Promise((resolve,reject)=>execFile(path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.join(__dirname,'../scripts',script),...args],{windowsHide:true,timeout:300000,maxBuffer:require('node:buffer').constants.MAX_STRING_LENGTH,encoding:'utf8',signal},(error,stdout)=>{
    if(error?.name==='AbortError')return reject(Error(CANCELLED));
    try{resolve(JSON.parse(stdout.trim()));}catch{resolve({error:error?.killed?'Access import timed out.':'The Access Database Engine gave no answer.'});}   // the engine itself can crash on a file
  }));
}
async function readFrom(script,args,builtIn,signal){
  if(signal?.aborted)throw Error(CANCELLED);let answer={};const cause=()=>answer.code||CAUSES[answer.state];
  if(!noEngine){
    answer=await askEngine(script,args,signal);if(answer.ok)return answer;
    if(answer.state==='3031')throw locked();
    // Once the engine has opened the file its answer is final, and so is its word that the file is damaged (3011, 3049): the built-in reader checks less, from a damaged page it gave wrong letters or left records out.
    // The other numbers stand for a missing permission.
    if(answer.opened||/^(3011|3049|3029|3033|311[0-2])$/.test(answer.state))throw failure(cause(),answer.error);
    if(answer.missing){noEngine=true;answer={};}
  }
  try{return await builtIn();}
  catch(error){throw answer.error&&![CANCELLED,answer.error].includes(error.message)?failure(error instanceof DatabaseProviderError?error.code:cause(),`${error.message} (${answer.error})`):error;}
}
const notAccess=()=>failure('FILE_FORMAT','Choose an .mdb or .accdb file.');
async function readAccess(file){
  if(!/\.(mdb|accdb)$/i.test(file))throw notAccess();
  const full=path.resolve(file);return (await readFrom('read-access.ps1',['-DatabasePath',full],async()=>({tables:await readBuiltIn(full)}))).tables;
}
module.exports={readAccess,readFrom,queryBuiltIn,notAccess};
