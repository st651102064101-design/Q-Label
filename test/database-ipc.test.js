'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {EventEmitter}=require('node:events');

test('database prerequisites warm after readiness and expose only the separate metadata operations',async()=>{
 const {registerDatabaseIpc}=require('../gui/database-ipc'),handlers=new Map(),calls=[];let resolve;
 const registry={prerequisites:async options=>{calls.push(options||{});return {checkedAt:1,types:[]};},discoverServers:async()=>({servers:['FIXTURE']})};
 registerDatabaseIpc({ipcMain:{handle:(name,fn)=>handlers.set(name,fn)},dialog:{},registry,ready:new Promise(r=>resolve=r)});
 assert.equal(calls.length,0);resolve();await new Promise(r=>setImmediate(r));assert.equal(calls.length,1);
 assert.deepEqual(await handlers.get('database-prerequisites')({}, {force:true,password:'do-not-forward'}),{checkedAt:1,types:[]});assert.deepEqual(calls[1],{force:true});
 assert.deepEqual(await handlers.get('database-discover-servers')({}),{servers:['FIXTURE']});
});
test('SQL Server and Azure SQL DSN connections cross the IPC boundary without file approval',async()=>{
 const {registerDatabaseIpc}=require('../gui/database-ipc'),handlers=new Map(),owner=new EventEmitter();owner.isDestroyed=()=>false;
 const registry={detect:async()=>({available:true}),open:async(type,config)=>({schema:async()=>[{id:'table:Orders',name:'Orders',columns:['id']}],read:async()=>({columns:['id'],rows:[{id:type+':'+(config.server||config.dsn)}]}),dispose:async()=>{}})};
 registerDatabaseIpc({ipcMain:{handle:(name,fn)=>handlers.set(name,fn)},dialog:{showOpenDialog:async()=>({canceled:true})},registry});
 for(const typeId of ['sqlserver','azure-sql']){const request={sessionId:typeId,generation:1,typeId,config:{server:'localhost',database:'SalesDB',integratedSecurity:true}};const result=await handlers.get('database-open')({sender:owner},request);assert.equal(result.ok,true);assert.equal(result.data.tables[0].rows[0].id,typeId+':localhost');await handlers.get('database-dispose')({sender:owner},request);}
 const oracleRequest={sessionId:'oracle',generation:1,typeId:'oracle',config:{dsn:'Sales'}};assert.equal((await handlers.get('database-open')({sender:owner},oracleRequest)).ok,true);
});
test('database IPC opens a selected file, refreshes it and rejects unapproved paths and owners',async t=>{
 const {registerDatabaseIpc}=require('../gui/database-ipc');
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'qlabel-db-ipc-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 const file=path.join(directory,'records.csv');await fs.writeFile(file,'id\n001');
 const handlers=new Map(),owner=new EventEmitter(),foreign=new EventEmitter();owner.isDestroyed=()=>false;
 registerDatabaseIpc({ipcMain:{handle:(key,fn)=>handlers.set(key,fn)},dialog:{showOpenDialog:async()=>({filePaths:[file]})}});
 const call=(key,args,sender=owner)=>handlers.get('database-'+key)({sender},args);
 const picked=await call('pick',{typeId:'text',options:{}});assert.equal(picked.ok,true);assert.deepEqual(picked.data.tables[0].rows,[{id:'001'}]);
 assert.equal((await call('open',{sessionId:'unapproved',generation:1,typeId:'text',config:{filePath:path.join(directory,'private.csv')}})).error.code,'SOURCE_NOT_SELECTED');
 assert.equal((await call('read',picked,foreign)).error.code,'SESSION_NOT_FOUND');
 await fs.writeFile(file,'id\n002');const refreshed=await call('refresh',{sessionId:picked.sessionId,generation:2});
 assert.equal(refreshed.ok,true);assert.deepEqual(refreshed.data.tables[0].rows,[{id:'002'}]);
 await call('dispose',picked);assert.equal((await call('read',picked)).ok,false);
});
test('cancelled native file selection creates no session or result rows',async()=>{
 const {registerDatabaseIpc}=require('../gui/database-ipc');const handlers=new Map();
 registerDatabaseIpc({ipcMain:{handle:(key,fn)=>handlers.set(key,fn)},dialog:{showOpenDialog:async()=>({canceled:true,filePaths:[]})}});
 assert.deepEqual(await handlers.get('database-pick')({sender:new EventEmitter()},{typeId:'text'}),{ok:false,canceled:true});
});


{
'use strict';const test=require('node:test'),assert=require('node:assert/strict'),{EventEmitter}=require('node:events');
const {registerDatabaseIpc}=require('../gui/database-ipc');
test('metadata picking and inspect require owner-approved paths while legacy open stays compatible',async()=>{
 const handlers=new Map(),owner=new EventEmitter(),other=new EventEmitter(),calls=[];const descriptor={id:'a',name:'Products',kind:'table'},table={...descriptor,columns:['sku'],rows:[{sku:'001'}],complete:true};
 const registry={detect:async()=>({available:true}),open:async(t,c,o)=>{calls.push(o);return {schema:async()=>[descriptor],read:async()=>{calls.push('legacy-read');return table;},preview:async()=>({...table,tableId:'a',complete:false,hasMore:true}),materialize:async()=>({tables:[table],complete:true}),dispose:async()=>{}};}};
 registerDatabaseIpc({ipcMain:{handle:(key,fn)=>handlers.set(key,fn)},dialog:{showOpenDialog:async()=>({filePaths:['C:/fixture.csv']})},registry});
 assert.equal(typeof handlers.get('database-inspect'),'function');assert.equal(typeof handlers.get('database-preview'),'function');assert.equal(typeof handlers.get('database-materialize'),'function');
 const call=(op,r,sender=owner)=>handlers.get('database-'+op)({sender},r);
 const picked=await call('pick',{typeId:'text',metadataOnly:true});assert.equal(picked.ok,true);assert.equal(calls[0].metadataOnly,true);assert.equal(calls.includes('legacy-read'),false);assert.equal(Object.hasOwn(picked.data.tables[0],'rows'),false);
 const req={sessionId:picked.sessionId,generation:2,selection:{tableId:'a',tableIds:['a']},limit:1};assert.equal((await call('preview',req)).ok,true);assert.equal((await call('materialize',req)).data.complete,true);assert.equal((await call('preview',req,other)).error.code,'SESSION_NOT_FOUND');await call('dispose',req);
 const open={sessionId:'again',generation:1,typeId:'text',config:{filePath:'C:/fixture.csv'}};assert.equal((await call('inspect',open,other)).error.code,'SOURCE_NOT_SELECTED');assert.equal((await call('inspect',{...open,config:{filePath:'C:/private.csv'}})).error.code,'SOURCE_NOT_SELECTED');assert.equal((await call('inspect',open)).ok,true);await call('dispose',open);
 const legacy=await call('open',{...open,sessionId:'legacy'});assert.equal(legacy.ok,true);assert.deepEqual(legacy.data.tables[0].rows,[{sku:'001'}]);assert.equal(calls.includes('legacy-read'),true);
});

}

test('catalog lookup IPC owns generations, cancellation and legacy result compatibility',async()=>{
 const {registerDatabaseIpc}=require('../gui/database-ipc'),handlers=new Map(),owner=new EventEmitter(),foreign=new EventEmitter(),calls=[];let resolve;
 registerDatabaseIpc({ipcMain:{handle:(n,f)=>handlers.set(n,f)},dialog:{},registry:{},listDatabases:async(config,context)=>{calls.push({config,signal:context.signal});return config.server==='slow'?new Promise(r=>resolve=r):{databases:['Fixture'],password:'never-return'};}});
 assert.equal(typeof handlers.get('database-cancel-lookup'),'function');const call=(name,r,sender=owner)=>handlers.get('database-'+name)({sender},r);
 const base={lookupId:'catalog',generation:1,typeId:'sqlserver',config:{server:'slow',password:'private'}};
 const pending=call('list-databases',base);await Promise.resolve();assert.equal((await call('cancel-lookup',{lookupId:'catalog'},foreign)).error.code,'LOOKUP_NOT_FOUND');
 const next=await call('list-databases',{...base,generation:2,config:{server:'new',password:'secret'}});assert.equal(next.ok,true);assert.deepEqual(next.data,{databases:['Fixture']});assert.equal(calls[0].signal.aborted,true);resolve({databases:['Old']});assert.equal((await pending).error.code,'CANCELLED');assert.doesNotMatch(JSON.stringify(next),/private|secret|never-return/);
 await call('cancel-lookup',{lookupId:'catalog',generation:2});const legacy=await call('list-databases',{typeId:'azure-sql',config:{server:'fixture'}});assert.deepEqual(legacy,{ok:true,data:{databases:['Fixture']}});assert.equal(owner.listenerCount('destroyed'),0);
});

test('selection-only file IPC approves its owner without parsing or allocating a session',async()=>{
 const {registerDatabaseIpc}=require('../gui/database-ipc'),handlers=new Map(),owner=new EventEmitter(),foreign=new EventEmitter();owner.isDestroyed=foreign.isDestroyed=()=>false;let opens=0,picks=0;
 const registry={detect:async()=>({available:true}),open:async()=>{opens++;return{schema:async()=>[{id:'records',name:'Records'}],dispose:async()=>{}};}};registerDatabaseIpc({ipcMain:{handle:(n,f)=>handlers.set(n,f)},dialog:{showOpenDialog:async()=>{picks++;return{filePaths:['C:/fixture/Products.csv']};}},registry});
 const select=handlers.get('database-select-file');assert.equal(typeof select,'function');const selected=await select({sender:owner},{typeId:'text'});assert.deepEqual(selected,{ok:true,filePath:'C:/fixture/Products.csv',fileName:'Products.csv'});assert.equal(picks,1);assert.equal(opens,0,'selection must not parse');
 const request={typeId:'text',sessionId:'selected',generation:1,config:{filePath:selected.filePath}};assert.equal((await handlers.get('database-inspect')({sender:foreign},request)).error.code,'SOURCE_NOT_SELECTED');assert.equal(opens,0);assert.equal((await handlers.get('database-inspect')({sender:owner},request)).ok,true);assert.equal(opens,1);await handlers.get('database-dispose')({sender:owner},request);
});
test('selection-only file IPC does not approve cancellation, invalid types or a destroyed sender',async()=>{
 const {registerDatabaseIpc}=require('../gui/database-ipc'),handlers=new Map(),owner=new EventEmitter();let dead=false,picks=0,result={canceled:true};owner.isDestroyed=()=>dead;registerDatabaseIpc({ipcMain:{handle:(n,f)=>handlers.set(n,f)},dialog:{showOpenDialog:async()=>{picks++;return result;}},registry:{detect:async()=>({available:true})}});
 const select=handlers.get('database-select-file');assert.equal(typeof select,'function');assert.equal((await select({sender:owner},{typeId:'sqlserver'})).ok,false);assert.equal(picks,0);assert.equal((await select({sender:owner},{typeId:'text'})).canceled,true);dead=true;result={filePaths:['C:/fixture/private.csv']};assert.equal((await select({sender:owner},{typeId:'text'})).error.code,'CANCELLED');dead=false;const inspected=await handlers.get('database-inspect')({sender:owner},{typeId:'text',sessionId:'not-approved',generation:1,config:{filePath:'C:/fixture/private.csv'}});assert.equal(inspected.error.code,'SOURCE_NOT_SELECTED');
});

test('selection-only IPC rejects a sender destroyed during the chooser and sanitizes provider exceptions',async()=>{
 const handlers=new Map(),owner=new EventEmitter();let dead=false,picks=0;owner.isDestroyed=()=>dead;const registry={detect:async()=>({available:true})};require('../gui/database-ipc').registerDatabaseIpc({ipcMain:{handle:(n,f)=>handlers.set(n,f)},dialog:{showOpenDialog:async()=>{picks++;dead=true;return {filePaths:['C:/fixture/selected.csv']};}},registry});
 const select=handlers.get('database-select-file');assert.equal((await select({sender:owner},{typeId:'text'})).error.code,'CANCELLED');dead=false;const request={sessionId:'late-owner',generation:1,typeId:'text',config:{filePath:'C:/fixture/selected.csv'}};assert.equal((await handlers.get('database-inspect')({sender:owner},request)).error.code,'SOURCE_NOT_SELECTED');
 registry.detect=async()=>({available:false,reason:'Source unavailable'});assert.equal((await select({sender:owner},{typeId:'text'})).ok,false);assert.equal(picks,1);registry.detect=async()=>{throw Error('password=private;C:/secret.csv');};const result=await select({sender:owner},{typeId:'text'});assert.equal(result.ok,false);assert.doesNotMatch(JSON.stringify(result),/private|secret/);
});
