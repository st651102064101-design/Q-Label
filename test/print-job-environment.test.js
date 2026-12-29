'use strict';
// The expected values are the ones BarTender 12.2 (257271) showed for the same fields on 28 December 2026.
const {test}=require('node:test'),assert=require('node:assert/strict'),os=require('node:os'),fs=require('node:fs'),path=require('node:path');
const Model=require('../gui/source-model'),Resolver=require('../gui/source-resolver'),Preview=require('../gui/source-preview');
const {collectInputs}=require('../lib/source-adapters'),{preparePrintJobAsync}=require('../lib/print-job');
const printers=async()=>[{name:'ZT411',driver:'ZDesigner ZT411-600dpi ZPL',port:'LAN_ZT411'}];
function label(keys,extra={}){
  let n=0;const doc=Model.migrate({name:'box',width_mm:60,height_mm:40,elements:keys.map((key,i)=>({type:'text',text:key,x_mm:2,y_mm:2+i*4,font_size:8})),...extra},{newId:()=>`s${++n}`});
  doc.elements.forEach((element,i)=>{Object.assign(doc.sourceDefinitions[element.dataSourceRefs[0]],{kind:'job',config:{key:keys[i]}});});return doc;
}
async function values(keys,context={},extra){
  const doc=label(keys,extra),inputs=await collectInputs(doc,context,{printers}),result=Resolver.evaluateDocument(doc,{...context,...inputs});
  assert.deepEqual(result.diagnostics,[]);return doc.elements.map(e=>result.objects[e.id].text);
}
const connection=(rows,fileName='C:\\data\\stock.xlsx')=>({database_connection:{type:'excel',fileName,fields:{sku:'sku'},rows}});

test('computer, user, version, printer driver and port are the real ones',async()=>{
  assert.deepEqual(await values(['computerName','userName','applicationVersion','printer','printerDriver','printerPort'],{printer:'ZT411'}),
    [os.hostname(),os.userInfo().username,String(require('../package.json').displayVersion),'ZT411','ZDesigner ZT411-600dpi ZPL','LAN_ZT411']);
});
test('a printer that Windows does not know leaves driver and port empty',async()=>{
  assert.deepEqual(await values(['printerDriver','printerPort'],{printer:'other'}),['','']);
});
test('record fields count the database, and are 0 without one as in BarTender',async()=>{
  const keys=['recordNumber','recordNumbersOnPage','totalRecords','databaseFileName'];
  assert.deepEqual(await values(keys,{index:1,recordIndex:1},connection([{sku:'a'},{sku:'b'},{sku:'c'}])),['2','2-2','3','stock.xlsx']);
  assert.deepEqual(await values(keys,{index:1}),['0','0-0','0','']);
});
test('page and item fields follow the label, not the number of copies',async()=>{
  assert.deepEqual(await values(['page','printedTemplateNumber','printedTemplateNumbersOnPage','total','totalPrintedItems'],{index:1,total:2,copies:1}),['2','2','2-2','2','2']);
});
test('the start time is shown in local time, and a date type can still format it',async()=>{
  const now=new Date(2026,11,28,16,41,51).getTime();
  assert.deepEqual(await values(['printJobStartTime'],{now}),['12/28/26 04:41:51 PM']);
  const doc=label(['printJobStartTime']),definition=doc.sourceDefinitions[doc.elements[0].dataSourceRefs[0]];definition.dataType={kind:'date',pattern:'yyyy-MM-dd'};
  assert.equal(Resolver.evaluateDocument(doc,{now}).objects[doc.elements[0].id].text,'2026-12-28');
});
test('a print job gives the same fields to every label',async()=>{
  const doc=label(['recordNumber','totalRecords','totalPrintedItems','computerName'],connection([{sku:'a'},{sku:'b'}]));
  const job=await preparePrintJobAsync({template:doc,rows:[{sku:'a'},{sku:'b'}],copies:2,connection:{type:'printer',printer:'ZT411'}},{},{printers});
  assert.deepEqual(job.dataList.map(data=>doc.elements.map(e=>data['$qlabel.sources'].objects[e.id].text)),[['1','2','4',os.hostname()],['1','2','4',os.hostname()],['2','2','4',os.hostname()],['2','2','4',os.hostname()]]);
});
test('a preview asks for the job values, and only then',async()=>{
  assert.equal(Preview.needsPrepared(label(['computerName'])),true);
  assert.equal(Object.hasOwn(await collectInputs(Model.migrate({elements:[{text:'x'}]}),{}),'jobFields'),false);
});
test('Windows printers are asked only for driver and port',async()=>{
  let asked=0;const count=async()=>{asked++;return[];};
  await collectInputs(label(['computerName']),{printer:'ZT411'},{printers:count});assert.equal(asked,0);
  await collectInputs(label(['printerPort']),{printer:'ZT411'},{printers:count});assert.equal(asked,1);
});
test('a field dragged from the Data Sources list gets the same values',async()=>{
  let n=0;const doc=Model.migrate({name:'box',data_sources:{pc:{type:'job',key:'computerName'},start:{type:'job',key:'printJobStartTime'}},elements:[{type:'text',text:'{{pc}}'},{type:'text',text:'{{start}}'}]},{newId:()=>`s${++n}`});
  const now=new Date(2026,0,2,0,5,9).getTime();assert.equal(Preview.needsPrepared(doc),true);
  const inputs=await collectInputs(doc,{now},{printers}),result=Resolver.evaluateDocument(doc,{now,...inputs});
  assert.deepEqual(doc.elements.map(e=>result.objects[e.id].text),[os.hostname(),'01/02/26 12:05:09 AM']);
});
