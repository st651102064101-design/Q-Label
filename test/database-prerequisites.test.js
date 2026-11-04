'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const root=process.env.QLABEL_TEST_ROOT||path.resolve(__dirname,'..');
const {createProviderRegistry}=require(path.join(root,'lib/database/provider-registry'));
const {getDatabaseTypes}=require(path.join(root,'lib/database/catalog'));
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const odbc={drivers:['ODBC Driver 17 for SQL Server'],dataSources:[]};
const ole={providers:[{id:'Microsoft.ACE.OLEDB.16.0',name:'Access'}]};
const find=(result,id)=>result.types.find(type=>type.typeId===id);

test('local prerequisites do not await slow network discovery and preserve every catalog choice',async()=>{
 const network=deferred();let networkSignal;
 const registry=createProviderRegistry({platform:'win32',inspectWindowsProviders:async type=>type==='odbc'?odbc:ole,discoverWindowsServers:({signal})=>{networkSignal=signal;return network.promise;}});
 assert.equal(typeof registry.prerequisites,'function');assert.equal(typeof registry.discoverServers,'function');
 const servers=registry.discoverServers();const status=await registry.prerequisites();
 assert.deepEqual(status.types.map(type=>type.typeId),getDatabaseTypes().map(type=>type.id));
 assert.equal(find(status,'sqlserver').available,true);assert.equal((await registry.detect('text')).available,true);
 assert.ok(networkSignal);network.resolve({servers:['LOCAL-FIXTURE']});assert.deepEqual(await servers,{servers:['LOCAL-FIXTURE']});
});

test('parallel prerequisite callers share local discovery and TTL starts on completion',async()=>{
 let time=0;const calls=[],wait=deferred();
 const registry=createProviderRegistry({platform:'win32',now:()=>time,inspectWindowsProviders:type=>{calls.push(type);return type==='odbc'?wait.promise:Promise.resolve(ole);}});
 assert.equal(typeof registry.prerequisites,'function');
 const first=registry.prerequisites();const second=registry.prerequisites();await flush();assert.equal(calls.filter(x=>x==='odbc').length,1);
 time=65000;wait.resolve(odbc);await first;await second;await registry.prerequisites();assert.equal(calls.filter(x=>x==='odbc').length,1);
 time=125001;await registry.prerequisites();assert.equal(calls.filter(x=>x==='odbc').length,2);
});

test('an older force-refresh generation cannot replace newer prerequisite metadata',async()=>{
 const old=deferred(),newer=deferred();let calls=0;
 const registry=createProviderRegistry({platform:'win32',inspectWindowsProviders:type=>type==='oledb'?Promise.resolve(ole):(++calls===1?old.promise:newer.promise)});
 assert.equal(typeof registry.prerequisites,'function');
 const first=registry.prerequisites();await flush();const fresh=registry.prerequisites({force:true});await flush();
 newer.resolve(odbc);assert.equal(find(await fresh,'sqlserver').available,true);
 old.resolve({drivers:[],dataSources:[]});await first;
 assert.equal(find(await registry.prerequisites(),'sqlserver').available,true);assert.equal((await registry.detect('sqlserver')).available,true);
});

test('failed refresh retains truthful last-known metadata with a stale flag and no driver secrets',async()=>{
 let fail=false;const registry=createProviderRegistry({platform:'win32',inspectWindowsProviders:async type=>{if(fail)throw Error('Password=private;Token=secret');return type==='odbc'?odbc:ole;}});
 assert.equal(typeof registry.prerequisites,'function');await registry.prerequisites();fail=true;
 const result=await registry.prerequisites({force:true}),sql=find(result,'sqlserver');
 assert.equal(sql.available,true);assert.equal(sql.stale,true);assert.match(sql.reason,/refresh|last.known|enumerate/i);assert.doesNotMatch(JSON.stringify(result),/private|secret|Password|Token/);
});

test('best-effort server discovery expires in three seconds and aborts its owned helper',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date']});let signal;
 const registry=createProviderRegistry({platform:'win32',discoverWindowsServers:options=>{signal=options.signal;return new Promise(()=>{});}});
 assert.equal(typeof registry.discoverServers,'function');const pending=registry.discoverServers();await Promise.resolve();
 t.mock.timers.tick(3000);assert.deepEqual(await pending,{servers:[]});assert.equal(signal.aborted,true);
});
