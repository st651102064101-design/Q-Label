'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createProviderRegistry}=require('../lib/database/provider-registry'),api=require('../lib/database-import');
test('XML repeated nested groups form one complete table in document order',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-xml-nested-')),file=path.join(dir,'data.xml');let resource;
 try{
  fs.writeFileSync(file,'<orders><order><id>001</id><items><item><sku>A</sku></item><item><sku>B</sku></item></items></order><order><id>002</id><items><item><sku>C</sku></item><item><sku>D</sku></item></items></order></orders>');
  resource=await createProviderRegistry().open('xml',{filePath:file},{metadataOnly:true});const schema=await resource.schema();assert.deepEqual(schema.map(t=>t.name),['orders.order','orders.order.items.item']);
  const table=schema.find(t=>t.name==='orders.order.items.item'),selection={tableIds:[table.id]},data=await resource.materialize({selection});assert.deepEqual(data.tables[0].rows.map(r=>r.sku),['A','B','C','D']);
  const template={width_mm:50,height_mm:30,dpi:203,elements:[{type:'text',x_mm:1,y_mm:1,height_mm:3,text:'{{sku}}'}]},job=require('../lib/print-job').preparePrintJob({template,rows:data.tables[0].rows,copies:2});assert.deepEqual(job.dataList.map(r=>r.sku),['A','A','B','B','C','C','D','D']);
  fs.writeFileSync(file,'<orders><order><id>003</id><items><item><sku>V</sku></item></items></order><order><id>004</id><items><item><sku>W</sku></item><item><sku>X</sku></item></items></order></orders>');const refreshed=await resource.materialize({selection});assert.deepEqual(refreshed.tables[0].rows.map(r=>r.sku),['V','W','X']);
  fs.writeFileSync(file,'<orders><order></orders>');await assert.rejects(()=>resource.materialize({selection}));assert.deepEqual((await resource.read({selection:{tableId:table.id}})).rows,refreshed.tables[0].rows);
 }finally{if(resource)await resource.dispose();assert.ok(dir.startsWith(path.join(os.tmpdir(),'qlabel-xml-nested-')));fs.rmSync(dir,{recursive:true,force:true});}
});
test('XML nested groups preserve every record across groups larger than 10000 in total',()=>{
 const items='<item><sku>A</sku></item>'.repeat(5001),xml='<orders><order><items>'+items+'</items></order><order><items>'+items+'</items></order></orders>';
 assert.equal(api.xmlTables(xml).find(t=>t.name==='orders.order.items.item').rows.length,10002);
});
test('XML nested table retains a singleton child from a later parent',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-xml-nested-')),file=path.join(dir,'data.xml');let resource;
 try{
  fs.writeFileSync(file,'<orders><order><id>001</id><items><item><sku>A</sku></item><item><sku>B</sku></item></items></order><order><id>002</id><items><item><sku>C</sku></item></items></order></orders>');
  resource=await createProviderRegistry().open('xml',{filePath:file},{metadataOnly:true});const schema=await resource.schema(),table=schema.find(t=>t.name==='orders.order.items.item');assert.ok(table);const data=await resource.materialize({selection:{tableIds:[table.id]}});assert.deepEqual(data.tables[0].rows.map(r=>r.sku),['A','B','C']);
 }finally{if(resource)await resource.dispose();assert.ok(dir.startsWith(path.join(os.tmpdir(),'qlabel-xml-nested-')));fs.rmSync(dir,{recursive:true,force:true});}
});
test('XML nested table retains an earlier singleton and later repeated children',()=>{
 const xml='<orders><order><id>001</id><items><item><sku>A</sku></item></items></order><order><id>002</id><items><item><sku>B</sku></item><item><sku>C</sku></item></items></order></orders>';
 const table=api.xmlTables(xml).find(t=>t.name==='orders.order.items.item');assert.deepEqual(table.rows.map(r=>r.sku),['A','B','C']);
});
test('XML nested table preserves empty child elements along with singleton children',()=>{
 const xml='<orders><order><items><item/><item><sku>A</sku></item></items></order><order><items><item><sku>B</sku></item></items></order></orders>';
 const table=api.xmlTables(xml).find(t=>t.name==='orders.order.items.item');assert.ok(table);assert.deepEqual(table.rows.map(r=>r.sku),['','A','B']);
});
test('XML distinct element paths with the same dotted name are never combined',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-xml-nested-')),file=path.join(dir,'data.xml');let resource;
 try{fs.writeFileSync(file,'<root><a.b><v>1</v></a.b><a.b><v>2</v></a.b><a><b><v>3</v></b><b><v>4</v></b></a></root>');await assert.rejects(async()=>{resource=await createProviderRegistry().open('xml',{filePath:file},{metadataOnly:true});},/unique|ambiguous/i);}
 finally{if(resource)await resource.dispose();assert.ok(dir.startsWith(path.join(os.tmpdir(),'qlabel-xml-nested-')));fs.rmSync(dir,{recursive:true,force:true});}
});
test('XML nested scalar records remain available through a text field',()=>{
 const xml='<orders><order><items><item><sku>A</sku></item><item><sku>B</sku></item></items></order><order><items><item>loose</item></items></order></orders>';
 const table=api.xmlTables(xml).find(t=>t.name==='orders.order.items.item');assert.deepEqual(table.rows,[{sku:'A','#text':''},{sku:'B','#text':''},{sku:'','#text':'loose'}]);
});
test('XML nested mixed text and objects retain their values in document order',()=>{
 const xml='<orders><order><items><item>loose</item><item><sku>A</sku></item></items></order><order><items><item><sku>B</sku></item><item><sku>C</sku></item></items></order></orders>';
 const table=api.xmlTables(xml).find(t=>t.name==='orders.order.items.item');assert.deepEqual(table.rows,[{'#text':'loose',sku:''},{'#text':'',sku:'A'},{'#text':'',sku:'B'},{'#text':'',sku:'C'}]);
});
test('XML repeated nested groups each containing scalar and object records are selectable',()=>{
 const xml='<root><order><item><v>A</v></item><item>loose</item></order><order><item><v>B</v></item><item>other</item></order></root>';
 const table=api.xmlTables(xml).find(t=>t.name==='root.order.item');assert.ok(table);assert.deepEqual(table.rows,[{v:'A','#text':''},{v:'','#text':'loose'},{v:'B','#text':''},{v:'','#text':'other'}]);
});
test('XML top-level mixed text, object and empty records remain ordered with legacy table preserved',()=>{
 const xml='<rows><row>loose</row><row><sku>001</sku></row><row/></rows>',tables=api.xmlTables(xml);
 assert.deepEqual(tables.map(t=>t.name),['rows.row','rows']);assert.deepEqual(tables[0].rows,[{'#text':'loose',sku:''},{'#text':'',sku:'001'},{'#text':'',sku:''}]);
});
test('XML distinct nested paths with identical dotted names are rejected',()=>{
 const branch='<a.b><i><v>1</v></i><i><v>2</v></i></a.b><a><b><i><v>3</v></i><i><v>4</v></i></b></a>';
 assert.throws(()=>api.xmlTables('<root><order>'+branch+'</order><order>'+branch+'</order></root>'),/ambiguous/i);
});
test('XML colliding flattened fields are rejected instead of overwriting values',()=>{
 const xml='<root><order><tag/><tag><a.b>x</a.b><a><b>y</b></a></tag></order><order><tag/><tag><a.b>z</a.b></tag></order></root>';
 assert.throws(()=>api.xmlTables(xml),/ambiguous XML field paths/i);
});
