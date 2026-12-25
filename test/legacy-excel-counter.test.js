'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const XLSX=require('xlsx');
const Model=require('../gui/source-model'),OD=require('../gui/object-data'),E=require('../gui/database-engine');
const {printTemplate,importFile,connections:C}=require('../lib/database-import');
const {preparePrintJobAsync}=require('../lib/print-job');
const {createStore}=require('../lib/source-serialization');
const clone=x=>JSON.parse(JSON.stringify(x));

async function fixture(dir,day=46024){
 const book=XLSX.utils.book_new();
 const sheet=XLSX.utils.aoa_to_sheet([['id','lot'],['a',day],['b',day],['c',45999.9]]);
 for(const key of ['B2','B3','B4'])sheet[key].z='dd/mm/yyyy';
 XLSX.utils.book_append_sheet(book,sheet,'Stock');
 const bytes=XLSX.write(book,{type:'buffer',bookType:'xls'});
 const table=XLSX.read(bytes).Sheets.Stock;
 const rows=XLSX.utils.sheet_to_json(table,{raw:false});
 const tables=[{name:'Stock',columns:['id','lot'],rows}];
 const connection={name:'c',type:'excel',fileName:'labels.xls',tables,tableIndex:0,rawRows:clone(rows)};
 const q=await E.query(clone(connection));
 const document={name:'demo',sourceDocumentId:'ledger',width_mm:80,height_mm:50,dpi:203,
   elements:[{id:'e',type:'text',x_mm:2,y_mm:2,height_mm:4,font_size:10,text:'{{lot}}'}],data_sources:{}};
 const old=clone(Model.migrate(E.bind(document,{...connection,fields:{id:'id',lot:'lot'}},q)));
 const id=old.elements[0].dataSourceRefs[0];
 old.sourceDefinitions[id].transforms=[{id:'s',kind:'serialization',step:-1}];
 const migrated=C.migrate(clone(old)),next=clone(migrated.database_connections[0]);
 next.tables=await importFile('excel',bytes);next.rawRows=clone(next.tables[0].rows);
 const refreshed=clone(C.commit(migrated,next,await E.query(next)));
 const storeFile=path.join(dir,'ledger.json');
 async function print(doc,jobId){
  const serialStore=createStore(storeFile);
  const payload=clone({template:printTemplate(doc,true),rows:C.effectiveRows(doc),data:{},now:1.7e12,
    serialization:{enabled:true,count:2},connection:{type:'ip',ip:'127.0.0.1'}});
  const job=await preparePrintJobAsync(payload,{}, {serialStore,reserve:true,jobId});
  await serialStore.markAccepted(job.serialReservation.jobId);
  return job.dataList.map(d=>String(OD.resolve(doc.elements[0],d,true)));
 }
 return {old,refreshed,print,id};
}
test('an old .xls date counter keeps its year suffix and reserved position after refresh and reopen',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-xls-date-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const {old,refreshed,print}=await fixture(dir);
 const expected=year=>Array.from({length:6},(_,i)=>'02/01/'+(year-i));
 assert.deepEqual(await print(old,'first'),expected(2026));
 assert.equal(C.effectiveRows(refreshed)[0].lot,'2026-01-02');
 assert.deepEqual(await print(refreshed,'second'),expected(2020));
 assert.deepEqual(await print(clone(refreshed),'third'),expected(2014));
});
