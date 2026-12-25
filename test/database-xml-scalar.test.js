'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const api=require('../lib/database-import'),{createProviderRegistry}=require('../lib/database/provider-registry');
for(const [name,body,expected] of [['text','<row>ชา</row><row>Coffee</row>',['ชา','Coffee']],['empty','<row/><row></row>',['','']]])test('XML scalar-only '+name+' records stay separate through provider',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-xml-scalar-')),file=path.join(dir,'data.xml');let resource;
 try{fs.writeFileSync(file,'<rows>'+body+'</rows>');resource=await createProviderRegistry().open('xml',{filePath:file},{metadataOnly:true});const schema=await resource.schema(),table=schema.find(t=>t.name==='rows.row');assert.ok(table);const snapshot=await resource.materialize({selection:{tableIds:[table.id]}});assert.deepEqual(snapshot.tables[0].rows.map(row=>row['#text']),expected);const legacy=schema.find(t=>t.name==='rows');assert.ok(legacy);const old=await resource.materialize({selection:{tableIds:[legacy.id]}});assert.equal(old.tables[0].rows[0].row,JSON.stringify(expected));}
 finally{if(resource)await resource.dispose();assert.ok(dir.startsWith(path.join(os.tmpdir(),'qlabel-xml-scalar-')));fs.rmSync(dir,{recursive:true,force:true});}
});
test('XML nested scalar groups retain singleton values in document order',()=>{
 const xml='<orders><order><tags><tag>A</tag><tag>B</tag></tags></order><order><tags><tag>C</tag></tags></order></orders>';const table=api.xmlTables(xml).find(t=>t.name==='orders.order.tags.tag');assert.ok(table);assert.deepEqual(table.rows.map(r=>r['#text']),['A','B','C']);
});
test('XML all-empty nested groups retain each authored record',()=>{
 const xml='<orders><order><tags><tag/><tag/></tags></order><order><tags><tag/></tags></order></orders>';const table=api.xmlTables(xml).find(t=>t.name==='orders.order.tags.tag');assert.ok(table);assert.deepEqual(table.rows.map(r=>r['#text']),['','','']);
});
test('XML scalar records preserve rows beyond 10000 before normalization',()=>{
 const valid='<rows>'+('<row>x</row>'.repeat(10000))+'</rows>';assert.equal(api.xmlTables(valid).find(t=>t.name==='rows.row').rows.length,10000);
 assert.equal(api.xmlTables('<rows>'+('<row>x</row>'.repeat(10001))+'</rows>').find(t=>t.name==='rows.row').rows.length,10001);
 assert.equal(api.xmlTables('<rows><row><value>x</value></row>'+('<row/>'.repeat(10000))+'</rows>').find(t=>t.name==='rows.row').rows.length,10001);
});
test('XML scalar table preserves the original default read',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-xml-scalar-')),file=path.join(dir,'data.xml');let resource;
 try{fs.writeFileSync(file,'<rows><row>A</row><row>B</row></rows>');resource=await createProviderRegistry().open('xml',{filePath:file});const data=await resource.read();assert.equal(data.name,'rows');assert.equal(data.rows[0].row,'["A","B"]');}
 finally{if(resource)await resource.dispose();assert.ok(dir.startsWith(path.join(os.tmpdir(),'qlabel-xml-scalar-')));fs.rmSync(dir,{recursive:true,force:true});}
});
test('XML colliding scalar paths remain distinct and preserve previously readable tables',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-xml-scalar-')),file=path.join(dir,'data.xml');let resource;
 try{fs.writeFileSync(file,'<r><a.b><c>A</c><c>B</c></a.b><a><b><c>C</c><c>D</c></b></a><q><z f="1"/><z f="2"/></q></r>');resource=await createProviderRegistry().open('xml',{filePath:file},{metadataOnly:true});const schema=await resource.schema();assert.deepEqual(schema.map(t=>t.name),['r.q.z','r.a%2Eb.c','r.a.b.c']);const dotted=schema.find(t=>t.name==='r.a%2Eb.c'),selection={tableIds:[dotted.id]};assert.deepEqual((await resource.materialize({selection})).tables[0].rows.map(r=>r['#text']),['A','B']);fs.writeFileSync(file,'<r><a.b><c>X</c><c>Y</c></a.b><q><z f="1"/><z f="2"/></q></r>');assert.deepEqual((await resource.materialize({selection})).tables[0].rows.map(r=>r['#text']),['X','Y']);}
 finally{if(resource)await resource.dispose();assert.ok(dir.startsWith(path.join(os.tmpdir(),'qlabel-xml-scalar-')));fs.rmSync(dir,{recursive:true,force:true});}
});
test('XML empty scalar siblings retain their text field when another sibling has attributes',()=>{
 const xml='<r><p><t/><t/></p><p><t z="1"/></p></r>',table=api.xmlTables(xml).find(t=>t.name==='r.p.t');assert.ok(table);assert.deepEqual(table.rows,[{'#text':'','@z':''},{'#text':'','@z':''},{'#text':'','@z':'1'}]);
});
test('XML scalar table shrink to one record refreshes selected table',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-xml-scalar-')),file=path.join(dir,'data.xml');let resource;
 try{fs.writeFileSync(file,'<rows><row>A</row><row>B</row></rows>');resource=await createProviderRegistry().open('xml',{filePath:file},{metadataOnly:true});const schema=await resource.schema(),table=schema.find(t=>t.name==='rows.row'),selection={tableIds:[table.id]};await resource.materialize({selection});fs.writeFileSync(file,'<rows><row>A</row></rows>');assert.deepEqual((await resource.materialize({selection})).tables[0].rows,[{'#text':'A'}]);}
 finally{if(resource)await resource.dispose();assert.ok(dir.startsWith(path.join(os.tmpdir(),'qlabel-xml-scalar-')));fs.rmSync(dir,{recursive:true,force:true});}
});
