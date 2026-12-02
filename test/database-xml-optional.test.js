'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createProviderRegistry}=require('../lib/database/provider-registry');
test('XML optional fields yield blank cells without dropping records',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-xml-optional-')),file=path.join(dir,'data.xml');let resource;
 try{
  fs.writeFileSync(file,'<rows><row><sku>001</sku><name>ชา</name></row><row><sku>002</sku></row><row><sku>003</sku><name>Coffee</name></row></rows>');
  resource=await createProviderRegistry().open('xml',{filePath:file},{metadataOnly:true});const schema=await resource.schema(),selection={tableIds:[schema[0].id]};
  const preview=await resource.preview({selection:{tableId:schema[0].id},limit:2});assert.deepEqual(preview.rows,[{sku:'001',name:'ชา'},{sku:'002',name:''}]);
  const data=await resource.materialize({selection});
  assert.deepEqual(data.tables[0].rows,[{sku:'001',name:'ชา'},{sku:'002',name:''},{sku:'003',name:'Coffee'}]);
  fs.writeFileSync(file,'<rows><row><sku>004</sku></row><row><sku>005</sku><name>น้ำ</name></row></rows>');
  const refreshed=await resource.materialize({selection});assert.deepEqual(refreshed.tables[0].rows,[{sku:'004',name:''},{sku:'005',name:'น้ำ'}]);
  fs.writeFileSync(file,'<rows><row></rows>');await assert.rejects(()=>resource.materialize({selection}));assert.deepEqual((await resource.read({selection:{tableId:schema[0].id}})).rows,refreshed.tables[0].rows);
 }finally{if(resource)await resource.dispose();assert.ok(dir.startsWith(path.join(os.tmpdir(),'qlabel-xml-optional-')));fs.rmSync(dir,{recursive:true,force:true});}
});
test('XML sparse tables reject excessive dense expansion before allocation',()=>{
 const api=require('../lib/database-import'),xml='<rows>'+Array.from({length:1001},(_,i)=>'<row><f'+i+'>x</f'+i+'></row>').join('')+'</rows>';
 assert.throws(()=>api.xmlTables(xml),/too many fields/i);
});
test('XML optional attributes and nested fields stay available beyond preview',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-xml-optional-')),file=path.join(dir,'data.xml');let resource;
 try{
  const rows=Array.from({length:51},(_,i)=>i===50?'<row id="0050"><late>ท้าย</late></row>':i===0?'<row id="0000"><detail><name>ชา</name></detail></row>':'<row id="'+String(i).padStart(4,'0')+'"/>');
  fs.writeFileSync(file,'<rows>'+rows.join('')+'</rows>');resource=await createProviderRegistry().open('xml',{filePath:file},{metadataOnly:true});const schema=await resource.schema(),id=schema[0].id;
  const preview=await resource.preview({selection:{tableId:id},limit:50}),result=await resource.materialize({selection:{tableIds:[id]}});
  assert.equal(preview.rows.length,50);assert.ok(preview.columns.includes('late'));assert.equal(preview.rows[0]['detail.name'],'ชา');assert.equal(preview.rows[1]['detail.name'],'');assert.equal(result.tables[0].rows[50].late,'ท้าย');assert.equal(result.tables[0].rows[50]['@id'],'0050');
 }finally{if(resource)await resource.dispose();assert.ok(dir.startsWith(path.join(os.tmpdir(),'qlabel-xml-optional-')));fs.rmSync(dir,{recursive:true,force:true});}
});
