'use strict';
// XML: a table is a list only while it has several records, so the reader is told which tables the label uses when the file is read again.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom');
const copy=value=>JSON.parse(JSON.stringify(value));
const wait=async w=>{for(let i=0;i<300;i++){await new Promise(r=>setTimeout(r,5));if(!w.document.querySelector('#databaseManagerDialog [data-ok]').disabled)return;}throw Error('Manager timed out');};
// The source answers as the reader will: a retained table keeps its name and id, else one record gives the table of the root.
async function fixture(t,connection){
 const w=new JSDOM('<!doctype html><body></body>',{runScripts:'outside-only'}).window,asked=[];t.after(()=>w.close());
 Object.assign(w,{DatabaseImport:require('../lib/database-import'),DatabaseEngine:require('../gui/database-engine'),DatabaseTableSelection:require('../gui/database-table-selection'),DatabaseSetupUI:{open(){}},settings:{},lastValueNames:''});
 w.editing={elements:[],data_sources:{code:{type:'table',column:'code',row:'auto'}},database_connection:{name:'a',type:'xml',fileName:'a.xml',sourcePath:'C:/a.xml',importOptions:{encoding:'auto'},tableIndex:0,rows:[{code:'1'},{code:'2'}],fields:{code:'code'},...connection}};
 for(const name of ['readEditorIntoDraft','pushSnapshot','touchEditor','renderEditorValues','updateEditorPreview'])w[name]=()=>{};w.persistEditor=async()=>{};
 let table;w.zebra={database:{
  inspect:async request=>{asked.push(copy(request));const kept=request.config.options?.retainRecordTables?.[0];table=kept?{id:'id:'+kept.name,name:kept.name,column:'code'}:{id:'id:products',name:'products',column:'product.code'};return {ok:true,data:{tables:[{id:table.id,name:table.name,schema:null,catalog:null,kind:'table'}]}};},
  materialize:async()=>({ok:true,data:{complete:true,tables:[{id:table.id,name:table.name,sourceName:table.name,columns:[table.column],rows:[{[table.column]:'A9'}],complete:true}]}}),dispose:async()=>{},selectFile:async()=>({ok:true,filePath:'C:/b.xml',fileName:'b.xml'})}};
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
 w.eval(fs.readFileSync(require.resolve('../gui/database-manager.js'),'utf8'));w.DatabaseSetupUI.open();await wait(w);const d=w.document.querySelector('#databaseManagerDialog');
 return {w,asked,error:()=>d.querySelector('[role=alert]').textContent,connection:()=>copy(w.editing.database_connection),refresh:async()=>{d.querySelector('[aria-label=Refresh]').click();await wait(w);},choose:async()=>{[...d.querySelectorAll('main button')].find(b=>b.textContent==='Choose file…').click();await wait(w);}};
}
const product=extra=>({id:'id:products.product',name:'products.product',sourceName:'products.product',columns:['code'],rows:[{code:'1'},{code:'2'}],...extra}),chosen={contractVersion:2,selection:{tableIds:['id:products.product']}};

test('Refresh tells the XML reader the tables of the label, so a list that has one record now is still read',async t=>{
 const h=await fixture(t,{tables:[product({name:'Shown name'}),{id:'id:unused',name:'unused',sourceName:'unused',columns:['x'],rows:[]}],providerOptions:chosen});await h.refresh();
 assert.equal(h.error(),'');assert.deepEqual(h.asked[0].config.options,{encoding:'auto',retainRecordTables:[{name:'products.product',columns:['code']}]});
 const c=h.connection();assert.deepEqual(c.rows,[{code:'A9'}]);assert.equal(c.tables[0].name,'Shown name');assert.deepEqual(c.providerOptions,chosen);assert.deepEqual(c.importOptions,{encoding:'auto'},'the request is not kept in the label');
});
test('a label without a saved selection or source name gives all of its tables by name',async t=>{
 const {sourceName,id,...table}=product();const h=await fixture(t,{tables:[table]});await h.refresh();
 assert.equal(h.error(),'');assert.deepEqual(h.asked[0].config.options.retainRecordTables,[{name:'products.product',columns:['code']}]);assert.deepEqual(h.connection().rows,[{code:'A9'}]);
});
test('another XML file chosen on the Connection page is read with the tables of the label too',async t=>{
 const h=await fixture(t,{tables:[product()],providerOptions:chosen});await h.choose();
 assert.equal(h.error(),'');assert.equal(h.asked[0].config.filePath,'C:/b.xml');assert.deepEqual(h.asked[0].config.options.retainRecordTables,[{name:'products.product',columns:['code']}]);assert.deepEqual(h.connection().rows,[{code:'A9'}]);assert.deepEqual(h.connection().fields,{code:'code'});
});
test('a list of plain values is still announced as before, beside the tables',async t=>{
 const h=await fixture(t,{tables:[product({xmlScalarSegments:['products','product']})],providerOptions:chosen});await h.refresh();
 assert.deepEqual(h.asked[0].config.options.retainScalarTables,[{name:'products.product',segments:['products','product']}]);assert.deepEqual(h.asked[0].config.options.retainRecordTables,[{name:'products.product',columns:['code']}]);
});
test('other source types get no XML option',async t=>{
 const h=await fixture(t,{type:'json',tables:[{...product(),id:'id:products',name:'products'}],providerOptions:{contractVersion:2,selection:{tableIds:['id:products']}}});await h.refresh();assert.deepEqual(h.asked[0].config.options,{encoding:'auto'});
});
