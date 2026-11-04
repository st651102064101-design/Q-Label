'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=process.env.QLABEL_TEST_ROOT||path.resolve(__dirname,'..');
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const reply=available=>({checkedAt:10,types:[{typeId:'sqlserver',available,reason:'',capabilities:available?['schema']:[]}]});
function cache(options){const file=path.join(root,'gui/database-prerequisites.js'),api=fs.existsSync(file)?require(file):{};assert.equal(typeof api.createPrerequisiteCache,'function','renderer prerequisite cache API exists');return api.createPrerequisiteCache(options);}

test('renderer startup prepares prerequisites before the wizard and reuses its pending request',async()=>{
 const wait=deferred();let calls=0;const c=cache({probe:()=>{calls++;return wait.promise;}});
 const first=c.start(),second=c.start();await Promise.resolve();assert.equal(calls,1);assert.equal(c.get('sqlserver'),null);
 wait.resolve(reply(true));await first;await second;assert.equal(c.get('sqlserver').available,true);await c.start();assert.equal(calls,1);
 const view=c.get('sqlserver');view.available=false;assert.equal(c.get('sqlserver').available,true,'UI cannot mutate cached metadata');
});
test('renderer force refresh discards an older response and retains metadata while waiting',async()=>{
 const a=deferred(),b=deferred();let calls=0;const c=cache({probe:()=>++calls===1?a.promise:b.promise});
 const first=c.start();await Promise.resolve();const fresh=c.refresh();await Promise.resolve();b.resolve(reply(true));await fresh;a.resolve(reply(false));await first;assert.equal(c.get('sqlserver').available,true);
});
test('renderer failed refresh reports stale metadata and subscriptions can detach',async()=>{
 let fail=false,notifications=0;const c=cache({probe:async()=>{if(fail)throw Error('Password=private');return reply(true);}});
 const unsubscribe=c.subscribe(()=>notifications++);await c.start();fail=true;const state=await c.refresh();
 assert.equal(c.get('sqlserver').available,true);assert.equal(c.get('sqlserver').stale,true);assert.match(c.get('sqlserver').reason,/refresh|last.known/i);assert.doesNotMatch(JSON.stringify(state),/Password|private/);
 const count=notifications;unsubscribe();await c.refresh();assert.equal(notifications,count);
});
test('expired renderer metadata is immediately readable while replacement is in flight',async()=>{
 let now=0,calls=0;const wait=deferred(),c=cache({now:()=>now,probe:()=>++calls===1?Promise.resolve(reply(true)):wait.promise});
 await c.start();now=60001;const pending=c.start();await Promise.resolve();assert.equal(calls,2);assert.equal(c.get('sqlserver').available,true);
 wait.resolve(reply(false));await pending;assert.equal(c.get('sqlserver').available,false);
});
