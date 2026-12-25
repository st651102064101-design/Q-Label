'use strict';
// What a person reads when a file cannot be opened: the cause, never "check the connection settings", and never a piece of the data.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{EventEmitter}=require('node:events');
const XLSX=require('xlsx');
const {createProviderRegistry}=require('../lib/database/provider-registry'),{createProviderSessions}=require('../lib/database/provider-sessions');
let session=0;
async function said(type,content,{options,...registry}={}){
 const readFile=async file=>{if(file.endsWith('-wal'))throw Object.assign(Error('none'),{code:'ENOENT'});if(content instanceof Error)throw content;return Buffer.from(content);};
 const sessions=createProviderSessions({registry:createProviderRegistry({readFile,timeLeadingZero:async()=>false,...registry})}),owner=Object.assign(new EventEmitter(),{isDestroyed:()=>false}),texts=[];
 for(const step of ['open','inspect']){
  const request={sessionId:'s'+ ++session,generation:1,typeId:type,config:{filePath:'C:/data',options}},result=await sessions[step](owner,request);assert.equal(result.ok,false,step);texts.push(result.error);await sessions.dispose(owner,request);
 }
 assert.deepEqual(texts[0],texts[1]);return texts[0];
}
test('a missing or locked file is told as such',async()=>{
 for(const [code,wanted]of [['ENOENT','FILE_NOT_FOUND'],['ENOTDIR','FILE_NOT_FOUND'],['EBUSY','FILE_IN_USE'],['EPERM','FILE_IN_USE'],['EACCES','FILE_IN_USE'],['EIO','FILE_FORMAT']])
  for(const type of ['text','excel','sqlite'])assert.equal((await said(type,Object.assign(Error(code+': private path'),{code}))).code,wanted,code);
});
test('the texts of our own readers reach the person',async()=>{
 const cases=[['text','a,b\n1,2,3',/Record 1 contains more values than columns/],['text','a\n'+'1\n'.repeat(10001)+'bad"quote',/Unexpected quote/],['text','',/No records found/],['text','a,b\n"x',/Unclosed quote/],['xml','<!DOCTYPE a><a/>',/DTD/],['xml','<a><b></a>',/Invalid XML/],['json','[]',/No records found/],['json','[1,2]',/named fields/],['sqlite','x'.repeat(200),/not a SQLite database/],['json',Buffer.from([255,254,91,0]),/JSON file ends too early/],['json',Buffer.from([91,255,93]),/UTF-8/]];
 for(const [type,content,text]of cases){const error=await said(type,content);assert.match(error.message,text);assert.equal(error.code,'FILE_UNREADABLE',type);}
 for(const text of ['a,a\n1,2','a,\n1,2'])assert.equal((await said('text',text)).code,'DUPLICATE_COLUMNS');
 assert.equal((await said('text',Buffer.from([255,254,255]))).code,'TEXT_DECODING_FAILED');
});
test('a mistake in JSON is told with its place and without the data',async()=>{
 for(const [text,place,reason]of [['[\n{"password":"s3cret","a":x}]','position 27 (line 2 column 26)',/Unexpected token 'x'/],['[1,]','position 3 (line 1 column 4)',/Unexpected token/],['{"a":1,}','position 7 (line 1 column 8)',/property name/],['{"a":"s3cret','position 12 (line 1 column 13)',/Unterminated string/]]){
  const {code,message}=await said('json',text);assert.equal(code,'FILE_UNREADABLE');assert.ok(message.includes(place),message);assert.match(message,reason);assert.doesNotMatch(message,/s3cret|password/);
 }
 for(const text of ['','[{"a":1}'])assert.match((await said('json',text)).message,/JSON/);assert.doesNotMatch((await said('json','undefined')).message,/undefined/);
});
test('a damaged workbook and one with a password are told apart',async()=>{
 const cfb=files=>{const file=XLSX.CFB.utils.cfb_new();for(const [name,size]of files)XLSX.CFB.utils.cfb_add(file,name,Buffer.alloc(size,1));return XLSX.CFB.write(file,{type:'buffer'});};
 for(const content of ['not a workbook','PK\x03\x04 cut off',Buffer.concat([Buffer.from([0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1]),Buffer.alloc(600)]),cfb([['WordDocument',5000]])])assert.equal((await said('excel',content)).code,'FILE_FORMAT');
 // FILEPASS (0x2F) after the first BOF record of an .xls file, as Excel writes it for a workbook with a password
 const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['a'],['1']]),'S');
 const plain=XLSX.CFB.find(XLSX.CFB.read(XLSX.write(book,{type:'buffer',bookType:'biff8'}),{type:'buffer'}),'Workbook').content,data=Buffer.from(plain),bof=4+data.readUInt16LE(2),pass=Buffer.alloc(58);pass.writeUInt16LE(0x2f,0);pass.writeUInt16LE(54,2);pass.writeUInt16LE(1,4);pass.writeUInt16LE(1,6);pass.writeUInt16LE(1,8);
 const file=XLSX.CFB.utils.cfb_new();XLSX.CFB.utils.cfb_add(file,'Workbook',Buffer.concat([data.subarray(0,bof),pass,data.subarray(bof)]));
 assert.equal((await said('excel',XLSX.CFB.write(file,{type:'buffer'}))).code,'FILE_PASSWORD');
});
test('an unexpected fault is never shown in its own words',async()=>{
 for(const fault of [TypeError("Cannot read properties of undefined (reading 'x')"),RangeError('Offset is outside'),Object.assign(Error('PWD=secret'),{code:'E_DRIVER'})]){const error=await said('text',fault);assert.equal(error.code,'FILE_FORMAT');assert.doesNotMatch(error.message,/undefined|Offset|secret/);}
});
test('a file that is too big is told with the limit',async()=>{
 const big=Object.assign(Error('File size is greater than 2 GiB'),{code:'ERR_FS_FILE_TOO_LARGE'});
 assert.match((await said('sqlite',new Uint8Array(256*1024*1024+1).buffer)).message,/smaller than 256 MB/);assert.match((await said('text',big)).message,/too large to read into memory/);assert.match((await said('sqlite',big)).message,/smaller than 256 MB/);
});
