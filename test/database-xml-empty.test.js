'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createProviderRegistry}=require('../lib/database/provider-registry');
for(const [name,body,expected] of [
 ['middle','<row><sku>001</sku></row><row/><row><sku>003</sku></row>',['001','','003']],
 ['first','<row></row><row><sku>002</sku></row><row><sku>003</sku></row>',['','002','003']],
 ['last','<row><sku>001</sku></row><row><sku>002</sku></row><row>   </row>',['001','002','']]
])test('XML keeps empty record '+name+' in order through provider',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-xml-empty-')),file=path.join(dir,'data.xml');let resource;
 try{fs.writeFileSync(file,'<rows>'+body+'</rows>');resource=await createProviderRegistry().open('xml',{filePath:file},{metadataOnly:true});const schema=await resource.schema(),id=schema[0].id;assert.deepEqual(schema.map(t=>t.name),['rows.row','rows']);const preview=await resource.preview({selection:{tableId:id},limit:3});assert.deepEqual(preview.rows.map(r=>r.sku),expected);const snapshot=await resource.materialize({selection:{tableIds:[id]}});assert.deepEqual(snapshot.tables[0].rows.map(r=>r.sku),expected);const legacy=schema.find(t=>t.name==='rows'),oldSnapshot=await resource.materialize({selection:{tableIds:[legacy.id]}});assert.equal(oldSnapshot.tables[0].rows.length,1);assert.equal(oldSnapshot.tables[0].rows[0].row,JSON.stringify(expected.map(value=>value?{sku:value}:'')));assert.equal(legacy.id,require('../lib/database/table-identity').describeTables('xml',[{name:'rows',schema:null,catalog:null,kind:'table'}])[0].id);const {preparePrintJob}=require('../lib/print-job');const template={width_mm:50,height_mm:30,dpi:203,elements:[{type:'text',x_mm:1,y_mm:1,height_mm:3,text:'{{sku}}'}]};const job=preparePrintJob({template,rows:snapshot.tables[0].rows,copies:2});assert.deepEqual(job.dataList.map(r=>r.sku),expected.flatMap(value=>[value,value]));}
 finally{if(resource)await resource.dispose();assert.ok(dir.startsWith(path.join(os.tmpdir(),'qlabel-xml-empty-')));fs.rmSync(dir,{recursive:true,force:true});}
});
test('XML keeps the original parent table and fields when nested empty elements are also selectable',()=>{
 const api=require('../lib/database-import');const tables=api.xmlTables('<rows><row><name>x</name><tag/><tag><v>y</v></tag></row></rows>');
 assert.deepEqual(tables.map(t=>t.name),['rows.row.tag','rows']);assert.equal(tables[1].rows[0]['row.name'],'x');assert.equal(typeof tables[1].rows[0]['row.tag'],'string');assert.deepEqual(tables[0].rows,[{v:''},{v:'y'}]);
});
test('XML keeps the existing parent records when mixed nested children occur in multiple parents',()=>{
 const api=require('../lib/database-import'),xml='<root><order><id>1</id><tag/><tag><v>a</v></tag></order><order><id>2</id><tag/><tag><v>b</v></tag></order></root>';const tables=api.xmlTables(xml);
 assert.equal(tables[0].name,'root.order');assert.deepEqual(tables[0].rows.map(r=>r.id),['1','2']);assert.match(tables[0].rows[0].tag,/a/);assert.match(tables[0].rows[1].tag,/b/);assert.deepEqual(tables.find(t=>t.name==='root.order.tag').rows.map(r=>r.v),['','a','','b']);
});
