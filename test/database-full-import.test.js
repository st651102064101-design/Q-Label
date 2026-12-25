'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createLazyTableResource}=require('../lib/database/lazy-table-resource');
const engine=require('../gui/database-engine');
const api=require('../lib/database-import');

const rows=Array.from({length:12003},(_,i)=>({code:String(i+1).padStart(8,'0')}));
const table={name:'Lots',columns:['code'],rows};
test('full text import keeps every row after 10000 including the final record',async()=>{
 const [data]=await api.importFile('text',Buffer.from('code\n'+rows.map(r=>r.code).join('\n')));
 assert.deepEqual(data.rows,rows);
});
test('plain and custom SQL queries read past 10000 and only an enabled limit slices rows',async()=>{
 for(const sql of ['', 'SELECT code FROM Lots ORDER BY code']){
  const input={tables:[table],sql};
  assert.deepEqual((await engine.query(input)).rows,rows);
  assert.deepEqual((await engine.query({...input,limitEnabled:true,limit:10001})).rows,rows.slice(0,10001));
 }
});
test('more than 32 MiB UTF-8 in one file survives preview, Finish, read, refresh and cache isolation',async t=>{
 const memo='ก'.repeat(12000),count=1001;
 const bytes=Buffer.from('id,memo\n'+Array.from({length:count},(_,i)=>i+','+memo).join('\n'));
 assert.ok(bytes.length>32*1024*1024);
 const [data]=await api.importFile('text',bytes);
 const db=await createLazyTableResource({typeId:'file',config:{},query:async({operation,limit})=>
  operation==='schema'?[{name:'Large',kind:'table'}]:operation==='test'?{}:limit?
  {columns:data.columns,rows:data.rows.slice(0,limit),complete:false,hasMore:true}:{...data,complete:true}});
 t.after(()=>db.dispose());
 const [{id:tableId}]=await db.schema(),request={selection:{tableId}};
 assert.equal((await db.preview(request)).rows.length,50);
 const result=await db.materialize({selection:{tableIds:[tableId]}});
 assert.equal(result.complete,true);
 const verify=({rows})=>{assert.equal(rows.length,count);rows.forEach((r,i)=>{assert.equal(r.id,String(i));assert.equal(r.memo,memo);});};
 verify(result.tables[0]);result.tables[0].rows[0].memo='changed';
 verify(await db.read(request));verify(await db.refresh(request));
});

test('large linked projects round trip once per distinct data set and remain independently editable',()=>{
 const {packProject,unpackProject}=require('../lib/database/record-storage');
 const memo='ก'.repeat(1200),data=rows.slice(0,1100).map(r=>({...r,memo}));
 const source={name:'Labels',columns:['code','memo'],rows:data};
 const document=api.connections.commit({elements:[]},{tables:[source],rawRows:data,fields:{a:'code',b:'memo'}},source);
 document.sourceDefinitions={a:{config:{source:document.data_sources.a}}};
 const packed=packProject(document),encoded=JSON.stringify(packed);
 assert.ok(encoded.length<JSON.stringify(data).length*1.1);
 const round=unpackProject(JSON.parse(encoded));
 assert.deepEqual(round,JSON.parse(JSON.stringify(document)));
 assert.throws(()=>{round.data_sources.a.rows[0].memo='edit';},TypeError);
 round.data_sources.a.rows=round.data_sources.a.rows.with(0,{...round.data_sources.a.rows[0],memo:'edit'});
 assert.equal(round.data_sources.a.rows[0].memo,'edit');
 assert.equal(round.data_sources.b.rows[0].memo,memo);
 assert.throws(()=>{document.database_connection.rawRows[0].memo='different';},TypeError);
 document.database_connection.rawRows=document.database_connection.rawRows.with(0,{...document.database_connection.rawRows[0],memo:'different'});
 assert.equal(document.database_connection.rawRows[0].memo,'different');
 const different=unpackProject(JSON.parse(JSON.stringify(packProject(document))));
 assert.equal(different.database_connection.rawRows[0].memo,'different');
 assert.equal(different.data_sources.a.rows[0].memo,memo);
 assert.throws(()=>unpackProject({...packed,recordSetsV1:[]}),/records of this label are damaged/i);
});

test('undo, redo and revisions reuse one row set and restore independent values',()=>{
 const history=require('../gui/edit-history');
 const previous=globalThis.DatabaseImport;
 globalThis.DatabaseImport=api;
 try{
  const doc={database_connection:{rows},data_sources:{code:{type:'table',rows}}};
  const payload=history.serializeHistoryPayload([{state:doc}],[doc],[doc]);
  assert.equal(payload.recordSetsV1.length,1);
  const restored=history.restoreStacks(JSON.parse(JSON.stringify(payload)));
  assert.deepEqual(restored.revisions[0].state,doc);
  assert.throws(()=>{restored.undoStack[0].database_connection.rows[0].code='changed';},TypeError);
 restored.undoStack[0].database_connection.rows=restored.undoStack[0].database_connection.rows.with(0,{...restored.undoStack[0].database_connection.rows[0],code:'changed'});
 assert.equal(restored.undoStack[0].database_connection.rows[0].code,'changed');
  assert.deepEqual(restored.redoStack[0],doc);
  assert.deepEqual(restored.undoStack[0].data_sources.code.rows,rows);
 }finally{globalThis.DatabaseImport=previous;}
});

test('a large saved XML schema does not reject a dense table with over a million actual cells',()=>{
 const columns=Array.from({length:101},(_,i)=>'product.c'+i);
 const item='<product>'+columns.map((_,i)=>'<c'+i+'>x</c'+i+'>').join('')+'</product>';
 const xml='<products>'+item.repeat(10001)+'</products>';
 const [result]=api.xmlTables(xml,{retainRecordTables:[{name:'products',columns}]});
 assert.equal(result.rows.length,10001);
 assert.equal(result.rows.at(-1)['product.c100'],'x');
});
test('a project with missing record storage fails even when the list container is absent',()=>{
 const storage=api.connections.storage;
 assert.throws(()=>storage.unpackProject({database_connection:{rows:{$recordSetV1:0}}}),/records of this label are damaged/i);
});

test('Table Data Fields loads a whole JSON file and selects the last record without building thousands of options',async()=>{
 const {JSDOM}=require('jsdom'),fs=require('node:fs');
 const dom=new JSDOM('<!doctype html><body></body>',{runScripts:'outside-only'}),w=dom.window;
 try{
  w.editing={elements:[],data_sources:{}};
  w.DatabaseImport=api;w.DataSourceEngine=require('../gui/data-source-engine');w.settings={};w.editorSelection=new Set();w.lastValueNames='';
  for(const name of ['readEditorIntoDraft','pushSnapshot','touchEditor','renderEditorValues','updateEditorPreview'])w[name]=()=>{};
  w.persistEditor=async()=>{};
  w.zebra={pickFile:async()=>({name:'lots.json',content:JSON.stringify(rows)})};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;};
  w.eval(fs.readFileSync(require.resolve('../gui/data-sources.js'),'utf8'));
  w.DataSourcesUI.open('Table Data Fields');
  const form=w.document.querySelector('.data-source-dialog form'),q=name=>form.elements.namedItem(name);
  await form.querySelector('.import-json').onclick();
  assert.equal(form.querySelector('.source-error').textContent,'');
  assert.equal(q('row').options.length,2);
  q('name').value='item';q('recordNumber').value=String(rows.length);
  form.dispatchEvent(new w.Event('submit',{cancelable:true}));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(form.querySelector('.source-error').textContent,'');
  const saved=w.editing.data_sources.item;
  assert.equal(saved.rows.length,rows.length);
  assert.equal(saved.rows[saved.row].code,rows.at(-1).code);
  w.DataSourcesUI.open('Table Data Fields','item');
  assert.equal(q('recordNumber').valueAsNumber,rows.length);
  q('row').value='auto';q('row').onchange();
  assert.equal(q('recordNumber').disabled,true);
 }finally{w.close();}
});
