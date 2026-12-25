'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const api=require('../lib/database-import');
const {createProviderRegistry}=require('../lib/database/provider-registry');
const json=value=>api.importFile('json',new TextEncoder().encode(typeof value==='string'?value:JSON.stringify(value)));
test('a field that a JSON record does not have is empty',async()=>{
 const [table]=await json([{code:'0001',maker:{city:'กรุงเทพ'}},{code:'0002',price:12.5}]);
 assert.deepEqual(table,{name:'Records',columns:['code','maker.city','price'],rows:[{code:'0001','maker.city':'กรุงเทพ',price:''},{code:'0002','maker.city':'',price:'12.5'}]});
 assert.deepEqual((await json([{a:1,b:2}]))[0].rows,[{a:'1',b:'2'}]);
});
test('such a file goes through the provider: list, preview and records',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-json-')),file=path.join(dir,'a.json');t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));fs.writeFileSync(file,'[{"a":1},{"b":2},{}]');
 const resource=await createProviderRegistry().open('json',{filePath:file},{metadataOnly:true}),id=(await resource.schema())[0].id,rows=[{a:'1',b:''},{a:'',b:'2'},{a:'',b:''}];
 assert.deepEqual((await resource.preview({selection:{tableId:id}})).rows,rows);assert.deepEqual((await resource.materialize({selection:{tableIds:[id]}})).tables[0].rows,rows);await resource.dispose();
});
test('records with ever new fields cannot fill the memory',async()=>{
 await assert.rejects(json(Array.from({length:2000},(_,i)=>({['f'+i]:1}))),/JSON records have too many fields/);
});
test('a mostly complete file below the row limit can fill a missing cell even above one million cells',async()=>{
  const record=Object.fromEntries(Array.from({length:101},(_,n)=>['f'+n,1]));
  const [table]=await json([...Array(9999).fill(record),{...record,f2:undefined}]);
  assert.equal(table.rows.length,10000);assert.equal(table.rows.at(-1).f2,'');
});
test('UTF-16 JSON, wrapped records and conflicting flattened keys',async()=>{
  const source=Buffer.from('\ufeff{"status":"ok","data":[{"name":"ชา"},{"name":"กาแฟ"}]}','utf16le');
  const [table]=await api.importFile('json',source,{encoding:'utf-8'});
  assert.deepEqual(table.rows.map(r=>r.name),['ชา','กาแฟ']);
  for(const data of [{'a.b':1,a:{b:2}},{a:{b:2},'a.b':1}])await assert.rejects(json([data]),/duplicate|repeated/i);
});
