'use strict';
// Microsoft Access: a date and a time have the text that ODBC and OLE DB give, and a file that cannot be read is refused with its cause.
const {test,after}=require('node:test'),assert=require('node:assert/strict'),cp=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),zlib=require('node:zlib'),{EventEmitter}=require('node:events');
const {createProviderSessions}=require('../lib/database/provider-sessions'),{providerErrorMessage}=require('../lib/database/provider-error');
// Written by the real engine and kept compressed: Times (Date/Time), Extended (Date/Time Extended) and Big (16,384 records).
const SAMPLE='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';
const windows=process.platform==='win32',realExecFile=cp.execFile,dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-access-times-'));after(()=>{cp.execFile=realExecFile;fs.rmSync(dir,{recursive:true,force:true});});
const whole=zlib.brotliDecompressSync(Buffer.from(SAMPLE,'base64')),put=(name,data)=>{const file=path.join(dir,name);fs.writeFileSync(file,data);return file;},sample=put('times.accdb',whole);
const engineHere=windows&&(()=>{try{return JSON.parse(cp.execFileSync(path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.join(__dirname,'../scripts/query-access.ps1'),'-DatabasePath',sample,'-Operation','schema'],{encoding:'utf8',windowsHide:true,timeout:60000,stdio:['ignore','pipe','ignore']})).ok;}catch{return false;}})(),needsEngine={skip:!engineHere&&'needs the 64-bit Access Database Engine',timeout:300000};

// PowerShell as Q-Label starts it: engine(args) is the answer of the script; without it the real script runs.
let engine=null;const said=[],SECRET='text of the engine C:\\private\\file';
cp.execFile=(exe,args,options,done)=>{if(!engine)return realExecFile(exe,args,options,(error,output)=>{said.push(output);done(error,output,'');});setImmediate(()=>done(Error('Command failed'),JSON.stringify({ok:false,error:SECRET,...engine(args)}),''));};
const NO_ENGINE=()=>({missing:true});
function onPc(answer){engine=answer;for(const name of ['../lib/access-database','../lib/database/access-query'])delete require.cache[require.resolve(name)];return {query:(file,payload)=>require('../lib/database/access-query').queryAccess(file,payload),readAccess:file=>require('../lib/access-database').readAccess(file)};}
const table=name=>({operation:'read',selection:{name}}),pairs=data=>data.rows.map(row=>[row.what,row.at]);
const TIMES=[['date','2026-01-02'],['both','2026-01-02 13:45:09'],['time','13:45:09'],['last','23:59:59'],['zero','1899-12-30'],['before','1899-12-29 06:00:00'],['after','1899-12-31 06:00:00'],['y9999','9999-12-31 23:59:59'],['empty',''],['part','13:45:09']],EXTENDED=[...TIMES,['year 1','0001-01-01 13:45:09']];

test('the built-in Access reader writes a time of day without the day 1899-12-30',async()=>{
 const pc=onPc(NO_ENGINE);assert.deepEqual(pairs(await pc.query(sample,table('Times'))),TIMES);const read=await pc.query(sample,table('Extended'));assert.deepEqual(pairs(read),EXTENDED);
 // a field that was added later counts whole seconds, not parts of ten millionths
 for(const row of read.rows)assert.equal(row.seconds,'2026-01-02 13:45:09',row.what);
});

test('the engine writes the same dates and times, and reads a Date/Time Extended field',needsEngine,async()=>{
 const pc=onPc(null);assert.deepEqual(pairs(await pc.query(sample,table('Times'))),TIMES);
 const read=await pc.query(sample,table('Extended'));assert.deepEqual(read.columns,['what','at','note','seconds']);assert.deepEqual(pairs(read),EXTENDED);assert.deepEqual(Object.keys(read.rows[0]),read.columns);assert.equal(read.rows[0].note,'n');for(const row of read.rows)assert.equal(row.seconds,'2026-01-02 13:45:09',row.what);
 assert.deepEqual((await pc.query(sample,{operation:'describe',selection:{name:'Extended'}})).columns,read.columns);
 const preview=await pc.query(sample,{operation:'preview',limit:3,selection:{name:'Extended'}});assert.deepEqual(pairs(preview),EXTENDED.slice(0,3));assert.equal(preview.hasMore,true);
});

test('ODBC and OLE DB read actual Access Date/Time Extended as dates in both preview and snapshot',needsEngine,async()=>{
 const {queryWindowsMetadata}=require('../lib/database/windows-provider');
 const fileDsn=sample+'.dsn';
 fs.writeFileSync(fileDsn,'[ODBC]\r\nDRIVER=Microsoft Access Driver (*.mdb, *.accdb)\r\nDBQ='+sample+'\r\n');
 const selection={name:'Extended',schema:null,catalog:null,kind:'table'};
 const results=[];
 for(const typeId of ['odbc','oledb']){
  const config=typeId==='odbc'?{fileDsn}:{provider:'Microsoft.ACE.OLEDB.16.0',dataSource:sample};
  const schema=await queryWindowsMetadata({typeId,config,operation:'schema'});
  const table=schema.find(row=>row.name===selection.name);
  assert.ok(table);
  for(const operation of ['preview','read']){
   const data=await queryWindowsMetadata({typeId,config,selection:table,operation,limit:3});
   assert.deepEqual(data.columns,['what','at','note','seconds']);
   results.push([pairs(data),operation==='preview'?EXTENDED.slice(0,3):EXTENDED]);
   for(const row of data.rows)assert.equal(row.seconds,'2026-01-02 13:45:09',typeId+' '+operation);
  }
 }
 for(const [actual,expected]of results)assert.deepEqual(actual,expected);
});

test('Access and OLE DB give the same text for each date and time of a file',needsEngine,async()=>{
 const {rows}=await require('../lib/database/windows-provider').queryWindowsMetadata({typeId:'oledb',operation:'read',config:{provider:'Microsoft.ACE.OLEDB.16.0',dataSource:sample},selection:{name:'Times',schema:null,catalog:null,kind:'table'}});
 assert.deepEqual(pairs({rows}),TIMES);
});

test('the script that reads all tables gives the same dates and times with and without the engine',needsEngine,async()=>{
 const small=put('small.accdb',whole),drop=cp.spawnSync(path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-Command',"Add-Type -AssemblyName System.Data;$c=New-Object System.Data.OleDb.OleDbConnection('Provider=Microsoft.ACE.OLEDB.16.0;Data Source="+small.replace(/'/g,"''")+"');$c.Open();$m=$c.CreateCommand();$m.CommandText='DROP TABLE Big';[void]$m.ExecuteNonQuery();$c.Close()"],{windowsHide:true});assert.equal(drop.status,0,String(drop.stderr));
 said.length=0;const real=await onPc(null).readAccess(small);assert.equal(JSON.parse(said[0]).ok,true,said[0]);
 assert.deepEqual(real.map(({name,rows})=>[name,pairs({rows})]),[['Extended',EXTENDED],['Times',TIMES]]);assert.deepEqual(await onPc(NO_ENGINE).readAccess(small),real);
});

// What the window shows: the sentence of the code, never the text of the engine or of the file system.
let session=0;
async function shown(file,payload){
 const pc=onPc(engine),owner=new EventEmitter();owner.isDestroyed=()=>false;
 const open=async()=>({schema:async()=>pc.query(file,payload),dispose:async()=>{}}),answer=await createProviderSessions({registry:{detect:async()=>({available:true,capabilities:[]}),open}}).inspect(owner,{sessionId:'s'+(++session),generation:1,typeId:'access',config:{}});
 assert.equal(answer.ok,false);assert.doesNotMatch(JSON.stringify(answer),/private|text of the engine/);if(answer.error.code!=='PROVIDER_ERROR')assert.equal(answer.error.message,providerErrorMessage(answer.error.code));return answer.error.code;
}
const schema={operation:'schema'},cut=()=>put('cut.accdb',whole.subarray(0,200*1024)),other=()=>put('other.accdb','code,name\r\n0001,tea\r\n'.repeat(300));

test('without the engine each problem with an Access file has its own cause',async t=>{
 engine=NO_ENGINE;const locked=Buffer.from(whole);locked[66]^=0x55;
 assert.equal(await shown(put('locked.accdb',locked),schema),'FILE_PASSWORD');
 assert.equal(await shown(path.join(dir,'nothing.accdb'),schema),'FILE_NOT_FOUND');assert.equal(await shown(path.join(dir,'no folder','nothing.accdb'),schema),'FILE_NOT_FOUND');
 assert.equal(await shown(other(),schema),'FILE_FORMAT');assert.equal(await shown(put('empty.accdb',''),schema),'FILE_FORMAT');assert.equal(await shown(cut(),table('Big')),'FILE_FORMAT');assert.equal(await shown(put('times.txt',whole),schema),'FILE_FORMAT');
 assert.equal((await onPc(engine).query(sample,table('Big'))).rows.length,16384);assert.equal(await shown(sample,table('Gone')),'INVALID_TABLE_SELECTION');
 const fsp=require('node:fs/promises'),realOpen=fsp.open;t.after(()=>{fsp.open=realOpen;});
 for(const code of ['EBUSY','EPERM','EACCES']){
  fsp.open=async()=>{throw Object.assign(Error(code+': C:\\private'),{code});};assert.equal(await shown(sample,schema),'FILE_IN_USE',code+' at opening');
  // another program can also hold a part of the file only
  fsp.open=async(...args)=>{const handle=await realOpen(...args);handle.read=async()=>{throw Object.assign(Error(code+': C:\\private'),{code});};return handle;};assert.equal(await shown(sample,schema),'FILE_IN_USE',code+' at reading');
 }
});

test('the number of the engine names the cause when its answer is final',async()=>{
 for(const [state,code]of Object.entries({3031:'FILE_PASSWORD',3029:'LOGIN_FAILED',3011:'FILE_FORMAT',3049:'FILE_FORMAT',3033:'PERMISSION_DENIED',3110:'PERMISSION_DENIED',3111:'PERMISSION_DENIED',3112:'PERMISSION_DENIED'})){
  engine=()=>({missing:false,opened:false,state});assert.equal(await shown(sample,schema),code,state);
 }
 for(const [state,code]of Object.entries({3112:'PERMISSION_DENIED',3049:'FILE_FORMAT',3008:'FILE_IN_USE',3045:'FILE_IN_USE',9999:'PROVIDER_ERROR'})){engine=()=>({missing:false,opened:true,state});assert.equal(await shown(sample,schema),code,state+' in an open file');}
 for(const code of ['SNAPSHOT_ROW_LIMIT','INVALID_TABLE_SELECTION']){engine=()=>({missing:false,opened:true,state:'',code});assert.equal(await shown(sample,schema),code);}
});

test('when the engine cannot open a file and the built-in reader cannot either, the cause is that of the file, or else that of the engine',async t=>{
 engine=()=>({missing:false,opened:false,state:'3343'});assert.equal(await shown(other(),schema),'FILE_FORMAT');assert.equal((await onPc(engine).query(sample,table('Big'))).rows.length,16384);
 engine=()=>({missing:false,opened:false,state:'3045'});assert.equal(pairs(await onPc(engine).query(sample,table('Times'))).length,TIMES.length);
 const fsp=require('node:fs/promises'),realOpen=fsp.open;t.after(()=>{fsp.open=realOpen;});fsp.open=async()=>{throw Object.assign(Error('UNKNOWN: C:\\private'),{code:'UNKNOWN'});};
 for(const [state,code]of Object.entries({3024:'FILE_NOT_FOUND',3044:'FILE_NOT_FOUND',3045:'FILE_IN_USE',3051:'FILE_IN_USE',3356:'FILE_IN_USE',3343:'FILE_FORMAT',3274:'FILE_FORMAT',3028:'LOGIN_FAILED'})){engine=()=>({missing:false,opened:false,state});assert.equal(await shown(sample,schema),code,state);}
 engine=NO_ENGINE;assert.equal(await shown(sample,schema),'PROVIDER_ERROR');
});

test('the real engine gives each problem with an Access file the same cause',needsEngine,async()=>{
 engine=null;assert.equal(await shown(path.join(dir,'nothing.accdb'),schema),'FILE_NOT_FOUND');assert.equal(await shown(other(),schema),'FILE_FORMAT');assert.equal(await shown(cut(),table('Big')),'FILE_FORMAT');
 assert.equal((await onPc(engine).query(sample,table('Big'))).rows.length,16384);assert.equal(await shown(sample,table('Gone')),'INVALID_TABLE_SELECTION');
 assert.equal((await onPc(null).readAccess(sample)).find(t=>t.name==='Big').rows.length,16384);await assert.rejects(()=>onPc(null).readAccess(cut()),{code:'FILE_FORMAT'});
 const held=put('held.accdb',whole),holder=cp.spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',"$s=[IO.File]::Open('"+held.replace(/'/g,"''")+"','Open','ReadWrite','None');'ready';[Console]::In.ReadLine()|Out-Null;$s.Close()"],{windowsHide:true}),closed=new Promise(resolve=>holder.once('exit',resolve));
 try{await new Promise((resolve,reject)=>{holder.stdout.once('data',resolve);holder.once('exit',()=>reject(Error('could not hold the file')));});assert.equal(await shown(held,schema),'FILE_IN_USE');}finally{holder.stdin.end('\n');await closed;}
});
