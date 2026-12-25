'use strict';
// The records of a connected label are one frozen list that the connection, its table, the query result, every field, every copy
// of the label and every undo step share. A list per field made a label with 100,003 records too big to open, save or undo.
const test=require('node:test'),assert=require('node:assert/strict');
const storage=require('../lib/database/record-storage'),api=require('../lib/database-import'),{connections}=api;
const history=require('../gui/edit-history'),geometry=require('../gui/print-geometry');

const FIELDS=['code','name','qty','lot','note'];
const records=count=>Array.from({length:count},(_,i)=>Object.fromEntries(FIELDS.map(name=>[name,name+'-'+i])));
const listsOf=doc=>[doc.database_connection,...(doc.database_connections||[])].flatMap(c=>[c.rows,c.rawRows,...(c.tables||[]).map(t=>t.rows)])
 .concat(Object.values(doc.data_sources).map(s=>s.rows)).filter(Boolean);
function label(count=30){
 const rows=records(count),table={name:'Products',columns:FIELDS,rows};
 return connections.commit({elements:[{type:'text',text:'{{code}}'}],width_mm:50,height_mm:30,dpi:203},
  {tables:[table],rawRows:rows.map(row=>({...row})),fields:Object.fromEntries(FIELDS.map(name=>[name,name]))},{columns:FIELDS,rows:rows.map(row=>({...row}))});
}
const withImport=run=>{const previous=globalThis.DatabaseImport;globalThis.DatabaseImport=api;try{return run();}finally{globalThis.DatabaseImport=previous;}};

test('every field, the connection, its table and the raw result hold the same list after a commit',()=>{
 const lists=listsOf(label());
 assert.ok(lists.length>=11);
 assert.equal(new Set(lists).size,1);
 assert.deepEqual(lists[0],records(30));
});
test('select, migrate, remove of a field and a copy of the label keep that one list',()=>{
 const doc=label(),rows=doc.database_connection.rows;
 for(const next of [connections.migrate(doc),connections.select(doc,doc.active_database_connection_id),connections.unbind(doc,'lot'),storage.clone(doc)]){
  assert.notEqual(next,doc);assert.notEqual(next.elements,doc.elements);
  for(const list of listsOf(next))assert.equal(list,rows);
 }
});
test('a filtered result is a second list and never replaces the records of the table',()=>{
 const doc=label(),some=doc.database_connection.rows.slice(3,9);
 const next=connections.commit(doc,doc.database_connection,{columns:FIELDS,rows:some});
 assert.deepEqual(next.database_connection.rows,records(30).slice(3,9));
 assert.deepEqual(next.database_connection.tables[0].rows,records(30));
 for(const name of FIELDS)assert.equal(next.data_sources[name].rows,next.database_connection.rows);
 assert.deepEqual(doc.data_sources.code.rows,records(30),'the earlier label keeps its own records');
});
test('a change in the last cell of one list keeps two different lists',()=>{
 const doc=label();
 const rows=records(30);rows[29].note='changed';
 const mixed=storage.clone({...doc,data_sources:{...doc.data_sources,note:{...doc.data_sources.note,rows}}});
 assert.equal(mixed.data_sources.note.rows[29].note,'changed');
 assert.equal(mixed.data_sources.code.rows[29].note,'note-29');
 assert.equal(mixed.data_sources.code.rows,doc.data_sources.code.rows);
});
test('shared records cannot be written in place, so a change never reaches another field or an undo step',()=>{
 const doc=label();
 assert.throws(()=>{doc.data_sources.code.rows[0].code='x';},TypeError);
 assert.throws(()=>{doc.data_sources.code.rows.push({});},TypeError);
 // A change makes a new list.
 doc.data_sources.code.rows=doc.data_sources.code.rows.map((row,i)=>i?row:{...row,code:'edit'});
 assert.equal(doc.data_sources.code.rows[0].code,'edit');
 assert.equal(doc.data_sources.name.rows[0].code,'code-0');
});
test('a copy follows JSON for everything that is not a record list',()=>{
 const source={a:undefined,b:null,c:NaN,d:Infinity,e:new Date(0),f:[undefined,()=>1,NaN],g:()=>1,h:{toJSON(){return {x:1};}},i:'t',j:-0,k:[[1,{z:2}]]};
 Object.defineProperty(source,'__proto__',{value:{safe:1},enumerable:true,configurable:true,writable:true});
 const copy=storage.clone(source);
 assert.equal(JSON.stringify(copy),JSON.stringify(source));
 assert.deepEqual(Object.keys(copy),Object.keys(JSON.parse(JSON.stringify(source))));
 assert.equal(Object.getPrototypeOf(copy),Object.prototype);
 assert.equal(copy.f[0],null);assert.equal(copy.c,null);
 source.k[0][1].z=3;assert.equal(copy.k[0][1].z,2);
 // Records that nobody shares yet are copied; the original stays free for its owner.
 const rows=records(3),free=storage.clone({rows});rows[0].code='later';
 assert.equal(free.rows[0].code,'code-0');
});
test('a label read from a file or another process gets one list again without copying it',()=>{
 const doc=JSON.parse(JSON.stringify(label()));
 assert.ok(new Set(listsOf(doc)).size>1);
 const first=doc.database_connection.rows,own=storage.adopt(doc);
 assert.equal(new Set(listsOf(own)).size,1);
 assert.ok(listsOf(own).includes(first)||listsOf(doc).includes(own.database_connection.rows));
 assert.ok(storage.isShared(own.database_connection.rows));
 assert.deepEqual(JSON.parse(JSON.stringify(own)),JSON.parse(JSON.stringify(doc)));
});
test('pack, JSON and unpack give one list back',()=>{
 const doc=label(4100),packed=storage.packProject(doc),text=JSON.stringify(packed);
 assert.equal(packed.recordSetsV1.length,1);
 assert.ok(text.length<JSON.stringify(records(4100)).length*1.1);
 const round=storage.unpackProject(JSON.parse(text));
 assert.equal(new Set(listsOf(round)).size,1);
 assert.deepEqual(JSON.parse(JSON.stringify(round)),JSON.parse(JSON.stringify(doc)));
});
test('the text for comparing two labels does not hold the records',()=>{
 const doc=label(4100),same=storage.clone(doc);
 assert.equal(storage.text(doc),storage.text(same));
 assert.ok(storage.text(doc).length<20000,String(storage.text(doc).length));
 assert.notEqual(storage.text(doc),storage.text(connections.commit(doc,doc.database_connection,{columns:FIELDS,rows:doc.database_connection.rows.slice(1)})));
 assert.notEqual(storage.text(doc),storage.text({...doc,name:'other'}));
 assert.equal(storage.text({a:1,rows:[{x:1}]}),JSON.stringify({a:1,rows:[{x:1}]}));
});
test('normalizing the label for a printer keeps the list and does not touch the label',()=>{
 const doc=label(),before=storage.text(doc);
 for(const out of [geometry.normalizeTemplate(doc,{resolution_dpi:300}),geometry.fitToPrinterPrintableArea(doc),withImport(()=>geometry.normalizeTemplate(doc,null))]){
  for(const list of listsOf(out))assert.equal(list,doc.database_connection.rows);
  assert.notEqual(out.elements[0],doc.elements[0]);
 }
 assert.equal(storage.text(doc),before);
});
test('no step of the editor writes the records of a label as text',()=>withImport(()=>{
 // A string of all copies went over the 512 MB that a string can hold ("Invalid string length") from 11 MB of data on.
 const doc=label(200),stringify=JSON.stringify;let seen=0;
 JSON.stringify=function(value,...rest){const text=stringify.call(this,value,...rest);if(typeof text==='string'&&text.includes('code-199'))seen++;return text;};
 try{
  geometry.normalizeTemplate(doc,{resolution_dpi:300});storage.clone(doc);storage.text(doc);connections.migrate(doc);
  const {undoStack}=history.pushUndoSnapshot([],[],doc);history.recordRevision([],doc,'x');history.serializeHistoryPayload([],undoStack,[]);
 }finally{JSON.stringify=stringify;}
 assert.equal(seen,0);
}));
test('an undo step shares the records and copies what the editor changes in place',()=>withImport(()=>{
 const doc=label();doc.elements.push({type:'table',table_model:{rows:[{cells:[{text:'a'}]}]}});
 const {undoStack:[step]}=history.pushUndoSnapshot([],[],doc);
 for(const list of listsOf(step))assert.equal(list,doc.database_connection.rows);
 assert.notEqual(step.elements[1].table_model.rows,doc.elements[1].table_model.rows);
 doc.elements[1].table_model.rows[0].cells[0].text='b';doc.elements[0].text='new';
 assert.equal(step.elements[1].table_model.rows[0].cells[0].text,'a');
 assert.equal(step.elements[0].text,'{{code}}');
 const back=history.reviveUndoEntry(step);
 assert.equal(back.database_connection.rows,doc.database_connection.rows);
}));
test('the history of 50 steps holds a small list once and reads no cell of a shared list',()=>withImport(()=>{
 let doc=label(1000),undo=[],redo=[];
 for(let i=0;i<50;i++){doc.elements[0].x_mm=i;({undoStack:undo}=history.pushUndoSnapshot(undo,[],doc));}
 const own={keys:Object.keys,values:Object.values,entries:Object.entries};let read=0;
 for(const name of Object.keys(own))Object[name]=function(value){if(typeof value?.code==='string'&&/^code-\d/.test(value.code))read++;return own[name].call(this,value);};
 let payload;try{payload=history.serializeHistoryPayload(history.recordRevision([],doc,'x'),undo,redo);}finally{Object.assign(Object,own);}
 assert.equal(read,0);
 assert.equal(payload.recordSetsV1.length,1);
 assert.ok(JSON.stringify(payload).length<3e6,String(JSON.stringify(payload).length));
 const saved=history.restoreStacks(JSON.parse(JSON.stringify(payload)));
 assert.equal(saved.undoStack.length,50);
 assert.equal(new Set(saved.undoStack.flatMap(listsOf)).size,1);
 assert.equal(saved.undoStack[7].elements[0].x_mm,7);
 assert.deepEqual(saved.undoStack[49].data_sources.code.rows,records(1000));
}));
test('a damaged label file says so instead of opening without its records',()=>{
 const packed=JSON.parse(JSON.stringify(storage.packProject(label(4100))));
 for(const sets of [undefined,null,[],{},'x',[null],[{}]]){
  const broken={...packed,recordSetsV1:sets};if(sets===undefined)delete broken.recordSetsV1;
  assert.throws(()=>storage.unpackProject(broken),/records of this label are damaged/i,JSON.stringify(sets));
 }
 const plain={elements:[],data_sources:{a:{type:'entry',value:'1'}}};
 assert.equal(storage.unpackProject(plain),plain,'a label without stored records is returned as it is');
});

test('print layout shares the record lists while the graphic output carries only its resolved artwork',()=>withImport(()=>{
 const {forPrint}=require('../gui/page-design-options');
 const original=label(4097),draft=forPrint(original);
 assert.notEqual(draft.elements[0],original.elements[0]);
 assert.ok(draft.data_sources.code.rows===original.data_sources.code.rows,'print draft copied all records');
 const image={type:'image',width_mm:50,height_mm:30,bitmap_width:8,bitmap_height:1,bitmap_hex:'FF'};
 const graphic=geometry.fitSheetToMeasuredMedia(draft,image);
 assert.deepEqual(graphic.elements,[image]);
 assert.equal(graphic.database_connection,undefined);
 assert.equal(graphic.database_connections,undefined);
 assert.equal(graphic.data_sources,undefined);
 assert.ok(original.data_sources.code.rows.length===4097);
}));
