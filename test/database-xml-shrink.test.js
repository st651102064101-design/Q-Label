'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createProviderRegistry}=require('../lib/database/provider-registry');
async function fixture(first,tableName,run){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-xml-shrink-')),file=path.join(dir,'data.xml');let resource;
 try{fs.writeFileSync(file,first);resource=await createProviderRegistry().open('xml',{filePath:file},{metadataOnly:true});const table=(await resource.schema()).find(t=>t.name===tableName);assert.ok(table);const selection={tableIds:[table.id]};await resource.materialize({selection});await run({resource,selection,file,id:table.id});}
 finally{if(resource)await resource.dispose();fs.rmSync(dir,{recursive:true,force:true});}
}
test('XML selected scalar table refreshes when only one text record remains',async()=>{
 await fixture('<rows><row>A</row><row>B</row></rows>','rows.row',async({resource,selection,file})=>{fs.writeFileSync(file,'<rows><row>ชา</row></rows>');const s=await resource.materialize({selection});assert.deepEqual(s.tables[0].rows,[{'#text':'ชา'}]);});
});
test('XML selected nested scalar table refreshes when each group has one record',async()=>{
 await fixture('<orders><order><tags><tag>A</tag><tag>B</tag></tags></order><order><tags><tag>C</tag></tags></order></orders>','orders.order.tags.tag',async({resource,selection,file})=>{fs.writeFileSync(file,'<orders><order><tags><tag>X</tag></tags></order><order><tags><tag>Y</tag></tags></order></orders>');const s=await resource.materialize({selection});assert.deepEqual(s.tables[0].rows,[{'#text':'X'},{'#text':'Y'}]);});
});
test('XML selected scalar table missing entirely retains previous data',async()=>{
 await fixture('<rows><row>A</row><row>B</row></rows>','rows.row',async({resource,selection,file,id})=>{fs.writeFileSync(file,'<rows><other>X</other></rows>');await assert.rejects(()=>resource.materialize({selection}),error=>error.code==='INVALID_TABLE_SELECTION');assert.deepEqual((await resource.read({selection:{tableId:id}})).rows,[{'#text':'A'},{'#text':'B'}]);});
});
test('XML saved scalar selection refreshes after reopening a connection with one remaining record',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-xml-shrink-')),file=path.join(dir,'data.xml');let first,second;
 try{fs.writeFileSync(file,'<rows><row>A</row><row>B</row></rows>');first=await createProviderRegistry().open('xml',{filePath:file},{metadataOnly:true});const table=(await first.schema()).find(t=>t.name==='rows.row');const snapshot=await first.materialize({selection:{tableIds:[table.id]}});assert.deepEqual(snapshot.tables[0].xmlScalarSegments,['rows','row']);await first.dispose();first=null;fs.writeFileSync(file,'<rows><row>X</row></rows>');second=await createProviderRegistry().open('xml',{filePath:file,options:{retainScalarTables:[{name:snapshot.tables[0].sourceName,segments:snapshot.tables[0].xmlScalarSegments}]}},{metadataOnly:true});const again=(await second.schema()).find(t=>t.id===table.id);assert.ok(again);assert.deepEqual((await second.materialize({selection:{tableIds:[table.id]}})).tables[0].rows,[{'#text':'X'}]);}
 finally{if(first)await first.dispose();if(second)await second.dispose();fs.rmSync(dir,{recursive:true,force:true});}
});
test('XML changed record structure does not silently replace text with blank',async()=>{
 await fixture('<rows><row>A</row><row>B</row></rows>','rows.row',async({resource,selection,file,id})=>{fs.writeFileSync(file,'<rows><row><value>Replacement</value></row></rows>');await assert.rejects(()=>resource.materialize({selection}),error=>error.code==='SCHEMA_CHANGED');assert.deepEqual((await resource.read({selection:{tableId:id}})).rows,[{'#text':'A'},{'#text':'B'}]);});
});
test('XML scalar path is recovered after a temporarily missing source element',async()=>{
 await fixture('<rows><row>A</row><row>B</row></rows>','rows.row',async({resource,selection,file})=>{fs.writeFileSync(file,'<rows><other>X</other></rows>');await assert.rejects(()=>resource.materialize({selection}));fs.writeFileSync(file,'<rows><row>Restored</row></rows>');assert.deepEqual((await resource.materialize({selection})).tables[0].rows,[{'#text':'Restored'}]);});
});
