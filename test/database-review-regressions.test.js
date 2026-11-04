'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process'),{EventEmitter}=require('node:events');
const root=path.resolve(__dirname,'..'),head='b22994a6',out=require('node:os').tmpdir();
const test=require('node:test');
const {JSDOM}=require(root+'/node_modules/jsdom'),api=require(root+'/lib/database-import'),engine=require(root+'/gui/database-engine'),{createProviderRegistry}=require(root+'/lib/database/provider-registry'),{createProviderSessions}=require(root+'/lib/database/provider-sessions');
const source=f=>fs.readFileSync(root+'/'+f,'utf8');
const tick=()=>new Promise(r=>setTimeout(r,10));
async function until(predicate){for(let i=0;i<300;i++){if(predicate())return;await tick();}throw Error('Probe timed out');}
function base(){const dom=new JSDOM('<!doctype html><html><head></head><body></body></html>',{runScripts:'outside-only'}),w=dom.window;
 w.DatabaseImport=api;w.DatabaseProviderTypes=require(root+'/gui/database-provider-types');w.DatabaseTableSelection=require(root+'/gui/database-table-selection');w.DatabaseEngine=engine;w.editing={elements:[],data_sources:{}};w.undoStack=[];w.redoStack=[];w.lastValueNames='';w.settings={};
 for(const name of ['readEditorIntoDraft','touchEditor','renderEditorValues','updateEditorPreview'])w[name]=()=>{};w.pushSnapshot=()=>w.undoStack.push(JSON.stringify(w.editing));w.persistEditor=async()=>{};w.DataSourcesUI={render(){}};
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
 return {dom,w};
}
async function nativeMutation(){const {dom,w}=base();let resolveInspect,request;
 try{w.zebra={database:{detect:async type=>({available:type==='odbc',dataSources:[{name:'Old',type:'User'},{name:'New',type:'User'}]}),inspect:r=>{request=r;return new Promise(resolve=>resolveInspect=resolve);},preview:async r=>({ok:true,data:{tableId:r.selection.tableId,columns:['sku'],rows:[{sku:'OLD'}],complete:true,hasMore:false}}),materialize:async()=>({ok:true,data:{complete:true,tables:[{id:'a',name:'Products',columns:['sku'],rows:[{sku:'OLD'}],complete:true}]}}),dispose:async()=>{}}};
  w.eval(source('gui/database-native-flow.js'));w.eval(source('gui/database-field-names.js'));w.eval(source('gui/database-setup.js'));const q=s=>w.document.querySelector('#databaseSetupDialog '+s);
  w.DatabaseSetupUI.open();await tick();q('[data-type=odbc]').click();q('.db-next').click();const field=q('[name=dsn]');field.value='Old';field.dispatchEvent(new w.Event('change'));q('.db-next').click();await until(()=>!!resolveInspect);
  const editableWhilePending=!field.disabled;field.value='New';field.dispatchEvent(new w.Event('change'));resolveInspect({ok:true,sessionId:request.sessionId,generation:request.generation,data:{tables:[{id:'a',name:'Products',schema:null,catalog:null,kind:'table'}]}});await tick();await tick();assert.equal(w.editing.database_connection,undefined);assert.equal(q('.db-fields'),null);assert.equal(q('[name=dsn]').value,'New');return;
  const result={probe:'native edit during inspect',editableWhilePending,lastUserChoice:'New',savedDsn:w.editing.database_connection.providerOptions.dsn,savedRow:w.editing.database_connection.rows[0]};console.log(JSON.stringify(result));
  try{assert.equal(result.savedDsn,'New');console.log('unexpected PASS');}catch(e){console.log('RED: old DSN was committed after a newer input');}
 }finally{dom.window.close();}
}
async function managerProbe(failPersist=false){const {dom,w}=base(),file=path.join(out,'review-own-source-'+(failPersist?'save':'schema')+'.csv'),owner=new EventEmitter(),sessions=createProviderSessions({registry:createProviderRegistry()});
 const table={name:'Records',columns:['id','name'],rows:[{id:'001',name:'Old'}]};fs.writeFileSync(file,'id,name\n001,Old');
 try{w.DatabaseSetupUI={open(){}};w.editing={elements:[{type:'text',text:'{{product}}'}],data_sources:{sku:{type:'table',column:'id',row:'auto'},product:{type:'table',column:'name',row:'auto'}},database_connection:{name:'Records',type:'text',fileName:path.basename(file),sourcePath:file,tables:[table],tableIndex:0,rows:table.rows,fields:{sku:'id',product:'name'}}};
  w.zebra={database:Object.fromEntries(['inspect','preview','materialize','dispose'].map(op=>[op,r=>sessions[op](owner,r)]))};w.eval(source('gui/database-manager.js'));const q=s=>w.document.querySelector('#databaseManagerDialog '+s);w.DatabaseSetupUI.open();await until(()=>!q('[data-ok]').disabled);const before=JSON.stringify(w.editing);
  fs.writeFileSync(file,failPersist?'id,name\n002,New':'id\n002');if(failPersist)w.persistEditor=async()=>{throw Error('Fixture disk save failed');};q('[aria-label=Refresh]').click();await until(()=>!q('[data-ok]').disabled);
  const result={probe:failPersist?'manager failed persistence':'manager removed bound column',documentUnchanged:JSON.stringify(w.editing)===before,fields:w.editing.database_connection.fields,productSourcePresent:Object.hasOwn(w.editing.data_sources,'product'),error:q('.dbm-error').textContent,undoCount:w.undoStack.length};console.log(JSON.stringify(result));
  if(failPersist){assert.equal(result.undoCount,0);[...q('nav').querySelectorAll('button')].find(b=>b.textContent==='Record Browser').click();await tick();assert.match(q('main').textContent,/Old/);assert.doesNotMatch(q('main').textContent,/New/);}else {assert.equal(result.documentUnchanged,true);assert.ok(result.error);}
 }finally{owner.emit('destroyed');dom.window.close();fs.unlinkSync(file);}
}
test('native configuration edits invalidate pending inspect',nativeMutation);
test('removed bound field preserves complete snapshot and reports error',()=>managerProbe());
test('failed refresh save preserves undo history',()=>managerProbe(true));
