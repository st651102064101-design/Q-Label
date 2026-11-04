'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=process.env.QLABEL_TEST_ROOT||path.resolve(__dirname,'..');
const tables=[{catalog:'Sales',schema:'a',name:'Products',kind:'table'},{catalog:'Sales',schema:'b',name:'Products',kind:'view'}];
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
test('registry metadata mode never invokes its legacy eager Windows read',async()=>{
 const {createProviderRegistry}=require('../lib/database/provider-registry');let eager=0;const operations=[];
 const registry=createProviderRegistry({platform:'win32',inspectWindowsProviders:async()=>({drivers:['ODBC Driver 17 for SQL Server'],dataSources:[]}),readWindowsDatabase:async()=>{eager++;throw Error('Legacy eager read reached');},queryWindowsMetadata:async p=>{operations.push(p.operation);return p.operation==='test'?{connected:true}:p.operation==='schema'?tables:{columns:['code'],rows:[{code:'001'}],complete:true};}});
 const resource=await registry.open('sqlserver',{server:'fixture',database:'Sales',driver:'ODBC Driver 17 for SQL Server',integratedSecurity:true},{metadataOnly:true});
 assert.equal(eager,0);assert.deepEqual(operations,['test','schema']);const id=(await resource.schema())[0].id;assert.equal((await resource.materialize({selection:{tableIds:[id]}})).tables[0].rows[0].code,'001');await resource.dispose();
});
test('Windows metadata has a distinct validated transport entry point',()=>{
 assert.equal(typeof require('../lib/database/windows-provider').queryWindowsMetadata,'function');
});
async function fixture(overrides={}){
 const file=path.join(root,'lib/database/lazy-windows-resource.js'),api=fs.existsSync(file)?require(file):{};
 assert.equal(typeof api.createLazyWindowsResource,'function','lazy Windows provider API exists');
 const calls=[];const query=async(payload,context)=>{
  calls.push({operation:payload.operation,selection:structuredClone(payload.selection),limit:payload.limit,signal:context?.signal});
  if(overrides.query)return overrides.query(payload,context);
  if(payload.operation==='test')return {connected:true};
  if(payload.operation==='schema')return overrides.tables||tables;
  if(payload.operation==='preview')return {columns:['code','name'],rows:[{code:'0001',name:'ชา'}],hasMore:true,complete:false};
  if(payload.operation==='describe')return {columns:['code','name']};
  return {columns:['code','name'],rows:[{code:payload.selection.schema==='a'?'0001':'0002',name:'ชา'}],complete:true};
 };
 const resource=await api.createLazyWindowsResource({typeId:'odbc',provider:'sqlserver',config:{server:'fixture',database:'Sales',password:'private'},query,...overrides.options});
 return {resource,calls,api};
}
test('opening and schema inspect test connectivity and metadata without reading table records',async()=>{
 const {resource,calls}=await fixture();const schema=await resource.schema();assert.equal(schema.length,2);assert.notEqual(schema[0].id,schema[1].id);assert.deepEqual(calls.map(c=>c.operation),['test','schema']);assert.equal(schema.some(t=>Object.hasOwn(t,'rows')),false);await resource.dispose();
});
test('selected preview is bounded and cannot be reused as a complete print snapshot',async()=>{
 const {resource,calls}=await fixture(),schema=await resource.schema(),id=schema[0].id;
 const preview=await resource.preview({selection:{tableId:id},limit:50});assert.equal(preview.complete,false);assert.equal(preview.rows[0].code,'0001');
 const full=await resource.read({selection:{tableId:id}});assert.equal(full.complete,true);assert.equal(full.rows[0].name,'ชา');assert.equal(calls.filter(c=>c.operation==='read').length,1);assert.equal(calls.find(c=>c.operation==='read').selection.schema,'a');
 await resource.read({selection:{tableId:id}});assert.equal(calls.filter(c=>c.operation==='read').length,1);await resource.dispose();
});
test('materializing one selected table never reads unselected tables',async()=>{
 const {resource,calls}=await fixture(),schema=await resource.schema();const result=await resource.materialize({selection:{tableIds:[schema[1].id]}});
 assert.equal(result.complete,true);assert.equal(result.tables.length,1);assert.equal(result.tables[0].rows[0].code,'0002');assert.deepEqual(calls.filter(c=>c.operation==='read').map(c=>c.selection.schema),['b']);await resource.dispose();
});
test('unknown, duplicate or missing selections and oversized preview limits never reach row reads',async()=>{
 const {resource,calls}=await fixture(),schema=await resource.schema();
 for(const ids of [[],['forged'],[schema[0].id,schema[0].id]])await assert.rejects(resource.materialize({selection:{tableIds:ids}}),/select|table/i);
 await assert.rejects(resource.read({}),/select|table/i);await assert.rejects(resource.preview({selection:{tableId:schema[0].id},limit:51}),/preview|limit/i);
 assert.equal(calls.some(c=>c.operation==='read'||c.operation==='preview'),false);await resource.dispose();
});
test('stable table IDs distinguish schema, catalog and quoted names across reconnects',async()=>{
 const special=[...tables,{catalog:'Other',schema:'a',name:'Products',kind:'table'},{catalog:'Sales',schema:'x] . "',name:'ORDER BY; ไทย',kind:'table'}];
 const a=await fixture({tables:special}),b=await fixture({tables:special});const first=await a.resource.schema(),second=await b.resource.schema();assert.equal(new Set(first.map(t=>t.id)).size,4);assert.deepEqual(first.map(t=>t.id),second.map(t=>t.id));await a.resource.dispose();await b.resource.dispose();
});
test('row overflow and truncated full reads preserve the previously cached snapshot',async()=>{
 let mode='valid';const {resource}=await fixture({query:async p=>p.operation==='test'?{connected:true}:p.operation==='schema'?tables:{columns:['code'],rows:mode==='overflow'?Array.from({length:10001},()=>({code:'x'})):[{code:mode==='valid'?'old':'new'}],complete:mode!=='truncated'}});
 const id=(await resource.schema())[0].id;assert.equal((await resource.read({selection:{tableId:id}})).rows[0].code,'old');
 mode='overflow';await assert.rejects(resource.materialize({selection:{tableIds:[id]}}),error=>error.code==='SNAPSHOT_ROW_LIMIT');
 mode='truncated';await assert.rejects(resource.materialize({selection:{tableIds:[id]}}),error=>error.code==='INCOMPLETE_SNAPSHOT');assert.equal((await resource.read({selection:{tableId:id}})).rows[0].code,'old');await resource.dispose();
});
test('a second table failure cannot publish an incomplete replacement snapshot',async()=>{
 let fail=false;const {resource}=await fixture({query:async p=>{if(p.operation==='test')return {connected:true};if(p.operation==='schema')return tables;if(fail&&p.selection.schema==='b')throw Error('driver Password=private');return {columns:['code'],rows:[{code:fail?'new':'old'}],complete:true};}});
 const ids=(await resource.schema()).map(t=>t.id);await resource.materialize({selection:{tableIds:ids}});fail=true;await assert.rejects(resource.materialize({selection:{tableIds:ids}}));assert.equal((await resource.read({selection:{tableId:ids[0]}})).rows[0].code,'old');await resource.dispose();
});
test('aggregate payload limit is checked before any selected table snapshot is published',async()=>{
 const large='x'.repeat(17*1024*1024);const {resource}=await fixture({query:async p=>p.operation==='test'?{connected:true}:p.operation==='schema'?tables:{columns:['value'],rows:[{value:large}],complete:true}});
 const ids=(await resource.schema()).map(t=>t.id);await assert.rejects(resource.materialize({selection:{tableIds:ids}}),error=>error.code==='SNAPSHOT_BYTE_LIMIT');await resource.dispose();
});
test('individual reads cannot accumulate a cache larger than the snapshot payload limit',async()=>{
 const large='x'.repeat(17*1024*1024);const {resource}=await fixture({query:async p=>p.operation==='test'?{connected:true}:p.operation==='schema'?tables:{columns:['value'],rows:[{value:large}],complete:true}});
 const ids=(await resource.schema()).map(t=>t.id);await resource.read({selection:{tableId:ids[0]}});await assert.rejects(resource.read({selection:{tableId:ids[1]}}),error=>error.code==='SNAPSHOT_BYTE_LIMIT');await resource.dispose();
});
test('empty tables retain their field schema',async()=>{
 const {resource}=await fixture({query:async p=>p.operation==='test'?{connected:true}:p.operation==='schema'?tables:{columns:['code','name'],rows:[],complete:true}});
 const id=(await resource.schema())[0].id;const r=await resource.materialize({selection:{tableIds:[id]}});assert.deepEqual(r.tables[0].columns,['code','name']);assert.deepEqual(r.tables[0].rows,[]);await resource.dispose();
});
test('dispose during a read rejects the late result and makes future operations unavailable',async()=>{
 const wait=deferred();const {resource}=await fixture({query:p=>p.operation==='test'?{connected:true}:p.operation==='schema'?tables:wait.promise});
 const id=(await resource.schema())[0].id,pending=resource.read({selection:{tableId:id}});await Promise.resolve();await resource.dispose();wait.resolve({columns:['code'],rows:[{code:'late'}],complete:true});await assert.rejects(pending,/closed|cancel/i);await assert.rejects(resource.schema(),/closed/i);
});
test('record-shaped schema results are rejected instead of exposing an eager database dump',async()=>{
 await assert.rejects(fixture({tables:[{...tables[0],rows:[{code:'should not be schema'}]}]}),/schema|metadata/i);
});
