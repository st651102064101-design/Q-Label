'use strict';
// Refresh must work after the app is started again, but only for the files that a person picked in the native dialog of the app.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{EventEmitter}=require('node:events'),{spawn}=require('node:child_process');
const {registerDatabaseIpc}=require('../gui/database-ipc'),{createProviderRegistry}=require('../lib/database/provider-registry');
const store=file=>require('../lib/database/approved-files').createApprovedFiles({file}),windows=process.platform==='win32';
function folder(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-approved-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return dir;}
const saved=file=>JSON.parse(fs.readFileSync(file,'utf8')).files;
// One run of the app: its own window and handlers, with the profile of the test.
function run(approvedFiles,pick=()=>null){
 const handlers=new Map(),window=()=>Object.assign(new EventEmitter(),{isDestroyed:()=>false}),owner=window();
 registerDatabaseIpc({ipcMain:{handle:(name,fn)=>handlers.set(name,fn)},dialog:{showOpenDialog:async()=>{const file=pick();return file?{canceled:false,filePaths:[file]}:{canceled:true,filePaths:[]};}},registry:createProviderRegistry({timeLeadingZero:async()=>true}),...(approvedFiles&&{approvedFiles})});
 let id=0;const call=(name,request,sender=owner)=>handlers.get('database-'+name)({sender},request);
 return {owner,window,call,open:(typeId,filePath,name='open',sender)=>call(name,{sessionId:'s'+(++id),generation:1,typeId,config:{filePath,options:{}}},sender)};
}

test('a file picked in the native dialog can be read again after a restart, by open and by inspect',async t=>{
 const dir=folder(t),file=path.join(dir,'profile','approved-files.json'),csv=path.join(dir,'สินค้า.csv'),json=path.join(dir,'b.json');fs.writeFileSync(csv,'code\n001');fs.writeFileSync(json,'[{"code":"001"}]');
 let next=csv;const files=store(file),first=run(files,()=>next);
 assert.equal((await first.call('select-file',{typeId:'text'})).ok,true);next=json;assert.equal((await first.call('pick',{typeId:'json',metadataOnly:true})).ok,true);await files.settled();
 const again=run(store(file));
 for(const name of ['open','inspect']){const output=await again.open('text',csv,name);assert.equal(output.ok,true,name+': '+output.error?.message);assert.equal((await again.open('json',json,name)).ok,true);}
 assert.equal((await again.open('text',csv)).data.tables[0].rows[0].code,'001');
});
test('what a label or the window asks for adds nothing, and a pick is bound to its type and full path',async t=>{
 const dir=folder(t),file=path.join(dir,'approved-files.json'),csv=path.join(dir,'a.csv'),other=path.join(dir,'private.csv');for(const name of [csv,other])fs.writeFileSync(name,'code\n001');
 let next=csv;const files=store(file),first=run(files,()=>next);
 const refused=async(app,type,name)=>{for(const how of ['open','inspect']){const {error}=await app.open(type,name,how);assert.equal(error?.code,'SOURCE_NOT_SELECTED',type+' '+name);assert.match(error.message,/^Select this database file again/);}};
 await refused(first,'text',other);await first.call('refresh',{sessionId:'x',generation:1,typeId:'text',config:{filePath:other}});next=null;assert.equal((await first.call('select-file',{typeId:'text',filePath:other,config:{filePath:other}})).canceled,true);await files.settled();
 assert.equal(fs.existsSync(file),false,'nothing was picked');
 next=csv;await first.call('select-file',{typeId:'text',filePath:other});await files.settled();assert.deepEqual(saved(file).map(entry=>[entry.type,entry.path]),[['text',csv]]);
 const before=fs.readFileSync(file,'utf8'),again=run(store(file));
 for(const [type,name]of [['text',other],['json',csv],['text',csv+'.'],['text',csv+':stream'],['text',path.join(dir,'x','a.csv')],[['text'],csv],['text',null]])await refused(again,type,name);
 assert.equal((await again.open('text',csv)).ok,true);assert.equal(fs.readFileSync(file,'utf8'),before,'reading does not write');
 if(windows)assert.equal((await again.open('text',csv.toUpperCase())).ok,true,'Windows paths ignore case');
 // The Kelvin sign is lower case k in JavaScript but another file name for Windows.
 const files2=store(file);await files2.add('text',path.join(dir,'k.csv'));assert.equal(files2.has('text',path.join(dir,'\u212A.csv')),false);
});
test('a pick for a window that is gone adds nothing',async t=>{
 const file=path.join(folder(t),'approved-files.json'),files=store(file),app=run(files,()=>{app.owner.isDestroyed=()=>true;return 'C:/a.csv';});
 assert.equal((await app.call('select-file',{typeId:'text'})).error.code,'CANCELLED');await files.settled();assert.equal(fs.existsSync(file),false);
});
test('without the store a selection stays with its window and its run',async t=>{
 const csv=path.join(folder(t),'a.csv');fs.writeFileSync(csv,'code\n001');const app=run(null,()=>csv);await app.call('select-file',{typeId:'text'});
 assert.equal((await app.open('text',csv)).ok,true);assert.equal((await app.open('text',csv,'open',app.window())).error.code,'SOURCE_NOT_SELECTED');assert.equal((await run(null).open('text',csv)).error.code,'SOURCE_NOT_SELECTED');
});
test('the newest 500 picks are kept, and picking a file again makes it the newest',async t=>{
 const dir=folder(t),file=path.join(dir,'approved-files.json'),name=i=>path.join(dir,i+'.csv');fs.writeFileSync(file,JSON.stringify({version:1,files:Array.from({length:500},(_,i)=>({type:'text',path:name(i)}))}));
 const files=store(file);await files.add('text',name(0));assert.equal(saved(file).length,500);await files.add('text',name('new'));
 const list=saved(file);assert.equal(list.length,500);assert.deepEqual(list.slice(-2).map(entry=>entry.path),[name(0),name('new')]);
 const again=store(file);assert.equal(again.has('text',name(1)),false);assert.equal(again.has('text',name(2)),true);assert.equal(again.has('text',name(0)),true);
});
test('a missing or damaged file is like an empty one, and the next pick repairs it',async t=>{
 const dir=folder(t),file=path.join(dir,'approved-files.json'),csv=path.join(dir,'a.csv');assert.equal(store(file).has('text',csv),false);
 for(const text of ['','{"files":[{"type"','null','[]','{"files":{}}','\0\0\0\0','{"files":[null,1,{"type":"text"},{"type":"text","path":"a.csv"},{"type":["text"],"path":'+JSON.stringify(csv)+'}]}']){
  fs.writeFileSync(file,text);const files=store(file);assert.equal(files.has('text',csv),false,text);await files.add('text',csv);assert.deepEqual(saved(file),[{type:'text',path:csv}]);assert.equal(store(file).has('text',csv),true);
 }
 assert.deepEqual(fs.readdirSync(dir),['approved-files.json'],'no temporary or lock file stays');
});
test('a file that cannot be written never fails or delays the pick, and the pick counts in this run',async t=>{
 const dir=folder(t),file=path.join(dir,'approved-files.json'),csv=path.join(dir,'a.csv');fs.writeFileSync(csv,'code\n001');fs.mkdirSync(file);
 const files=store(file),app=run(files,()=>csv),started=Date.now();assert.equal((await app.call('select-file',{typeId:'text'})).ok,true);assert.ok(Date.now()-started<500);
 assert.equal((await app.open('text',csv)).ok,true);assert.equal(files.has('text',csv),true);await files.settled();
 assert.deepEqual(fs.readdirSync(dir).sort(),['a.csv','approved-files.json']);
 // As soon as the file can be written, the earlier pick is saved with the next one.
 fs.rmdirSync(file);await files.add('text',path.join(dir,'b.csv'));assert.deepEqual(saved(file).map(entry=>path.basename(entry.path)),['a.csv','b.csv']);
});
test('a read-only file keeps what it has and breaks nothing',async t=>{
 const dir=folder(t),file=path.join(dir,'approved-files.json'),a=path.join(dir,'a.csv');await store(file).add('text',a);fs.chmodSync(file,0o444);t.after(()=>{try{fs.chmodSync(file,0o666);}catch{}});
 const files=store(file);await files.add('text',path.join(dir,'b.csv'));assert.equal(files.has('text',path.join(dir,'b.csv')),true);assert.equal(store(file).has('text',a),true);
});
test('copies of the app that pick at the same moment keep the entries of each other',async t=>{
 const dir=folder(t),file=path.join(dir,'approved-files.json'),start=Date.now()+1200;
 const code=`const files=require(${JSON.stringify(require.resolve('../lib/database/approved-files'))}).createApprovedFiles({file:process.argv[1]});setTimeout(async()=>{for(let i=0;i<15;i++)await files.add('text',require('node:path').join(process.argv[2],process.argv[3]+'-'+i+'.csv'));},${start}-Date.now());`;
 const codes=await Promise.all(['a','b','c','d'].map(name=>new Promise((resolve,reject)=>{const child=spawn(process.execPath,['-e',code,file,dir,name],{windowsHide:true,stdio:'inherit'});child.on('error',reject);child.on('exit',resolve);})));
 assert.deepEqual(codes,[0,0,0,0]);assert.equal(new Set(saved(file).map(entry=>entry.path)).size,60);assert.deepEqual(fs.readdirSync(dir),['approved-files.json']);
});
test('a lock left by a copy that was ended does not stop the next pick for good',async t=>{
 const dir=folder(t),file=path.join(dir,'approved-files.json');fs.writeFileSync(file+'.lock','');const old=new Date(Date.now()-60000);fs.utimesSync(file+'.lock',old,old);fs.writeFileSync(file+'.tmp','{"fi');
 await store(file).add('text',path.join(dir,'a.csv'));assert.equal(saved(file).length,1);assert.deepEqual(fs.readdirSync(dir),['approved-files.json']);
});
test('the app keeps the picks in a file of its own in the profile, not in the settings that the window writes',()=>{
 const main=fs.readFileSync(path.join(__dirname,'../gui/main.js'),'utf8'),line=main.split(/\r?\n/).find(text=>text.includes('registerDatabaseIpc('));
 assert.match(line,/approvedFiles:.*app\.getPath\('userData'\),'approved-files\.json'/);assert.ok(main.indexOf("app.setPath('userData'")<main.indexOf(line));
});
