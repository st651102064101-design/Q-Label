'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm'),{EventEmitter}=require('node:events');
const api=require('../lib/database-import');
const text='code;name\r\n0001;ชา',expected=[{code:'0001',name:'ชา'}];
function utf16be(value){const bytes=Buffer.from(value,'utf16le');for(let i=0;i<bytes.length;i+=2){const first=bytes[i];bytes[i]=bytes[i+1];bytes[i+1]=first;}return bytes;}
const samples=[
 ['UTF8 without BOM',Buffer.from(text)],['UTF8 BOM',Buffer.concat([Buffer.from([239,187,191]),Buffer.from(text)])],
 ['UTF16LE BOM',Buffer.concat([Buffer.from([255,254]),Buffer.from(text,'utf16le')])],['UTF16BE BOM',Buffer.concat([Buffer.from([254,255]),utf16be(text)])]
];
for(const [name,bytes]of samples)test('Text Auto encoding: '+name,async()=>{
 for(const options of [{},{encoding:'auto'}])assert.deepEqual((await api.importFile('text',bytes,options))[0].rows,expected);
});
test('Text Auto encoding: honors an offset byte view and does not inspect bytes outside it',async()=>{
 const backing=Buffer.concat([Buffer.from([0,0,254,255]),samples[2][1],Buffer.from([255])]),view=new Uint8Array(backing.buffer,backing.byteOffset+4,samples[2][1].byteLength);
 assert.deepEqual((await api.importFile('text',view,{encoding:'auto'}))[0].rows,expected);
});
test('Text Auto encoding: never guesses Windows874 after invalid UTF8',async()=>{
 const bytes=Buffer.concat([Buffer.from('code,name\n0001,'),Buffer.from([0xaa,0xd2])]);
 await assert.rejects(api.importFile('text',bytes,{encoding:'auto'}),error=>error.code==='TEXT_DECODING_FAILED'&&/Encoding/.test(error.message));
 assert.deepEqual((await api.importFile('text',bytes,{encoding:'windows-874'}))[0].rows,expected);
});
test('Text manual encoding: remains authoritative instead of silently following a BOM',async()=>{
 await assert.rejects(api.importFile('text',samples[2][1],{encoding:'utf-8'}),error=>error.code==='TEXT_DECODING_FAILED');
 assert.deepEqual((await api.importFile('text',utf16be(text),{encoding:'utf-16be'}))[0].rows,expected);
 assert.deepEqual((await api.importFile('text',Buffer.from(text,'utf16le'),{encoding:'utf-16le'}))[0].rows,expected);
});
test('Text Auto encoding: rejects UTF32 before its prefix can be mistaken for UTF16',async()=>{
 for(const prefix of [[255,254,0,0],[0,0,254,255]])await assert.rejects(api.importFile('text',Buffer.from([...prefix,65,0,0,0]),{encoding:'auto'}),error=>error.code==='TEXT_ENCODING_UNSUPPORTED'&&/UTF-32/.test(error.message));
});
test('Text encoding: invalid labels and incomplete encoded characters are classified safely',async()=>{
 for(const [bytes,encoding]of [[Buffer.from('code\nprivate-value'),'private-invalid-encoding'],[Buffer.from([255,254,65]),'auto'],[Buffer.from([239,187,191,99,10,195]),'auto']])await assert.rejects(api.importFile('text',bytes,{encoding}),error=>error.code==='TEXT_DECODING_FAILED'&&!/private-value|private-invalid/.test(error.message));
});
test('JSON accepts a UTF-16 BOM and defaults to UTF-8 without one',async()=>{
 const json='[{"code":"0001"},{"code":"0002"}]';
 const bytes=Buffer.from(json,'utf16le');
 assert.deepEqual((await api.importFile('json',Buffer.concat([Buffer.from([255,254]),bytes])))[0].rows.map(r=>r.code),['0001','0002']);
 assert.deepEqual((await api.importFile('json',Buffer.concat([Buffer.from([254,255]),Buffer.from(bytes).swap16()])))[0].rows.map(r=>r.code),['0001','0002']);
 await assert.rejects(api.importFile('json',bytes));
 assert.equal((await api.importFile('json',Buffer.from(json)))[0].rows[0].code,'0001');
});
test('Text Auto encoding: renderer bundle and main decoder agree',async()=>{
 const context={TextDecoder,TextEncoder,console,setTimeout,clearTimeout};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../gui/database-import.bundle.js'),'utf8'),context,{timeout:15000});
 for(const [,bytes]of samples)assert.deepEqual(JSON.parse(JSON.stringify((await context.DatabaseImport.importFile('text',bytes,{encoding:'auto'}))[0].rows)),expected);
});
test('Text encoding: actual session boundary retains actionable sanitized decode errors',async()=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-text-encoding-')),file=path.join(directory,'private-source.csv'),owner=new EventEmitter();owner.isDestroyed=()=>false;
 const {createProviderRegistry}=require('../lib/database/provider-registry'),{createProviderSessions}=require('../lib/database/provider-sessions'),sessions=createProviderSessions({registry:createProviderRegistry()});
 try{
  for(const [id,bytes,code]of [['utf32',Buffer.from([255,254,0,0,65,0,0,0]),'TEXT_ENCODING_UNSUPPORTED'],['invalid',Buffer.from([0xaa,0xd2]),'TEXT_DECODING_FAILED']]){
   fs.writeFileSync(file,bytes);const result=await sessions.inspect(owner,{sessionId:id,generation:1,typeId:'text',config:{filePath:file,options:{encoding:'auto'}}});
   assert.equal(result.ok,false);assert.equal(result.error.code,code);assert.doesNotMatch(result.error.message,/private-source|qlabel-text-encoding/);
  }
 }finally{owner.emit('destroyed');assert.ok(path.resolve(directory).startsWith(path.resolve(os.tmpdir())+path.sep+'qlabel-text-encoding-'));fs.rmSync(directory,{recursive:true,force:true});}
});
