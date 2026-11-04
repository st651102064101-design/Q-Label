'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
function fixture(open){
 const {createProviderSessions}=require('../lib/database/provider-sessions');
 const owner=new EventEmitter();owner.isDestroyed=()=>false;
 const resource={schema:async()=>[{name:'Records',columns:['id']}],read:async()=>({rows:[{id:'1'}],columns:['id']}),refresh:async()=>({rows:[{id:'2'}],columns:['id']}),dispose:async()=>{resource.closed=(resource.closed||0)+1;}};
 const registry={detect:async id=>({available:id==='text',capabilities:['schema','read','refresh']}),open:open|| (async()=>resource)};
 return {owner,resource,sessions:createProviderSessions({registry})};
}
const request=(generation=1)=>({sessionId:'fixture-session',generation,typeId:'text',config:{}});
test('provider sessions deliver real results only to their owner and dispose once',async()=>{
 const {owner,resource,sessions}=fixture();
 assert.equal((await sessions.open(owner,request())).ok,true);
 assert.deepEqual((await sessions.schema(owner,request())).data,[{name:'Records',columns:['id']}]);
 assert.deepEqual((await sessions.read(owner,request())).data.rows,[{id:'1'}]);
 assert.deepEqual((await sessions.refresh(owner,request(2))).data.rows,[{id:'2'}]);
 const foreign=new EventEmitter();
 assert.equal((await sessions.read(foreign,request(2))).error.code,'SESSION_NOT_FOUND');
 assert.equal((await sessions.dispose(foreign,request(2))).error.code,'SESSION_NOT_FOUND');
 assert.equal(resource.closed,undefined);
 await sessions.dispose(owner,request(2));await sessions.dispose(owner,request(2));assert.equal(resource.closed,1);
 assert.equal(owner.listenerCount('destroyed'),0);
});
test('closing owner during open aborts work and disposes a late resource',async()=>{
 const wait=deferred();let signal;
 const f=fixture(async(_type,_config,context)=>{signal=context.signal;return wait.promise;});
 const opening=f.sessions.open(f.owner,request());await Promise.resolve();await Promise.resolve();
 f.owner.emit('destroyed');wait.resolve(f.resource);
 assert.equal((await opening).error.code,'CANCELLED');assert.equal(signal.aborted,true);assert.equal(f.resource.closed,1);
 assert.equal((await f.sessions.read(f.owner,request())).error.code,'SESSION_NOT_FOUND');
});
test('new generations cancel pending operations and suppress superseded results',async()=>{
 const f=fixture(),slow=deferred();let readSignal;
 f.resource.read=async(_request,context)=>{readSignal=context.signal;return slow.promise;};
 await f.sessions.open(f.owner,request());
 const reading=f.sessions.read(f.owner,request());await Promise.resolve();
 const refreshing=f.sessions.refresh(f.owner,request(2));
 assert.equal((await refreshing).ok,true);assert.equal(readSignal.aborted,true);
 slow.resolve({rows:[{id:'old'}]});assert.equal((await reading).error.code,'CANCELLED');
 assert.equal((await f.sessions.read(f.owner,request(1))).error.code,'STALE_REQUEST');
 await f.sessions.dispose(f.owner,request(2));
});
test('duplicate IDs cannot replace a live connection and input is validated before provider access',async()=>{
 const f=fixture();await f.sessions.open(f.owner,request());
 assert.equal((await f.sessions.open(f.owner,request(2))).error.code,'SESSION_EXISTS');
 for(const bad of [{},{sessionId:'a',generation:-1},{sessionId:'a',generation:1.5},{sessionId:'a',generation:1,typeId:'text',config:[]}])assert.equal((await f.sessions.open(f.owner,bad)).error.code,'INVALID_REQUEST');
 assert.equal((await f.sessions.open(f.owner,{...request(),sessionId:'other',typeId:'unknown'})).error.code,'PROVIDER_UNAVAILABLE');
 await f.sessions.dispose(f.owner,request());
});
test('untrusted provider errors cannot expose passwords or connection strings',async()=>{
 const f=fixture(async()=>{throw Error('Password=private;Token=secret;Data Source=C:/private/data');});
 const result=await f.sessions.open(f.owner,request());
 assert.equal(result.ok,false);assert.equal(result.error.code,'PROVIDER_ERROR');
 assert.doesNotMatch(JSON.stringify(result),/private|secret|Password|Token|Data Source/);
 assert.equal(f.owner.listenerCount('destroyed'),0);
});

{
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{EventEmitter}=require('node:events');
const {createProviderSessions}=require('../lib/database/provider-sessions');
const {DatabaseProviderError}=require('../lib/database/provider-error');
const request=(generation=1)=>({sessionId:'staged',generation,typeId:'text',config:{filePath:'fixture',password:'private',token:'secret'}});
function fixture(){const owner=new EventEmitter(),calls=[];let disposed=0;const table={id:'table:v2:one',name:'Products',schema:null,catalog:null,kind:'table'},complete={...table,columns:['sku'],rows:[{sku:'001'}],complete:true};
 const resource={schema:async()=>[table],preview:async()=>({...complete,complete:false,hasMore:true}),materialize:async()=>({tables:[complete],complete:true}),dispose:async()=>{disposed++;}};
 const registry={detect:async()=>({available:true}),open:async(type,config,context)=>{calls.push(context);return resource;}};return {owner,resource,calls,sessions:createProviderSessions({registry}),disposed:()=>disposed};}
test('inspect returns only owner-bound metadata and opens the lazy contract',async()=>{const f=fixture();const r=await f.sessions.inspect(f.owner,request());assert.equal(r.ok,true);assert.equal(f.calls[0].metadataOnly,true);assert.equal(r.data.tables[0].name,'Products');assert.doesNotMatch(JSON.stringify(r),/private|secret|password|token/);assert.equal((await f.sessions.inspect(f.owner,request())).error.code,'SESSION_EXISTS');for(const op of ['preview','materialize']){const req={...request(),selection:op==='preview'?{tableId:'table:v2:one'}:{tableIds:['table:v2:one']},limit:1};assert.equal((await f.sessions[op](new EventEmitter(),req)).error.code,'SESSION_NOT_FOUND');assert.equal((await f.sessions[op](f.owner,req)).ok,true);}await f.sessions.dispose(f.owner,request());assert.equal(f.disposed(),1);});
for(const op of ['schema','preview','materialize'])test('closing during '+op+' rejects a late result and cleans exactly once',async()=>{const f=fixture();await f.sessions.inspect(f.owner,request());let resolve,signal;f.resource[op]=async(r,c)=>{signal=c.signal;return new Promise(done=>resolve=done);};const req={...request(),selection:{tableId:'table:v2:one',tableIds:['table:v2:one']},limit:1};const pending=f.sessions[op](f.owner,req);await Promise.resolve();f.owner.emit('destroyed');resolve({tables:[],complete:true});assert.equal((await pending).error.code,'CANCELLED');assert.equal(signal.aborted,true);await f.sessions.dispose(f.owner,request());assert.equal(f.disposed(),1);});
test('preview generations supersede late work; limits and unsafe error text cannot escape',async()=>{const f=fixture();await f.sessions.inspect(f.owner,request());let resolve,signal;f.resource.preview=async(r,c)=>{signal=c.signal;return new Promise(done=>resolve=done);};const p=f.sessions.preview(f.owner,{...request(),selection:{tableId:'table:v2:one'},limit:1});await Promise.resolve();assert.equal((await f.sessions.materialize(f.owner,{...request(2),selection:{tableIds:['table:v2:one']}})).ok,true);assert.equal(signal.aborted,true);resolve({rows:[]});assert.equal((await p).error.code,'CANCELLED');assert.equal((await f.sessions.preview(f.owner,{...request(),selection:{tableId:'table:v2:one'}})).error.code,'STALE_REQUEST');
 for(const limit of [0,51,1.5])assert.equal((await f.sessions.preview(f.owner,{...request(2),selection:{tableId:'table:v2:one'},limit})).error.code,'PREVIEW_LIMIT');
 f.resource.materialize=async()=>{throw new DatabaseProviderError('SNAPSHOT_ROW_LIMIT');};assert.equal((await f.sessions.materialize(f.owner,{...request(2),selection:{tableIds:['table:v2:one']}})).error.code,'SNAPSHOT_ROW_LIMIT');
 f.resource.materialize=async()=>{throw Object.assign(Error('Password=private;Token=secret'),{code:'SCHEMA_CHANGED'});};const failed=await f.sessions.materialize(f.owner,{...request(2),selection:{tableIds:['table:v2:one']}});assert.equal(failed.error.code,'PROVIDER_ERROR');assert.doesNotMatch(JSON.stringify(failed),/private|secret/);await f.sessions.dispose(f.owner,request());});
test('renderer complete flag cannot authorize an incomplete provider result',async()=>{const f=fixture();await f.sessions.inspect(f.owner,request());f.resource.materialize=async()=>({tables:[{name:'Products',rows:[],columns:['sku'],complete:false}],complete:false});const result=await f.sessions.materialize(f.owner,{...request(),selection:{tableIds:['table:v2:one']},complete:true});assert.equal(result.error.code,'INCOMPLETE_SNAPSHOT');await f.sessions.dispose(f.owner,request());});

}
