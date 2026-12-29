'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFile}=require('node:child_process');
const {promisify}=require('node:util'),execFileAsync=promisify(execFile),{createProviderRegistry}=require('../lib/database/provider-registry');
test('Access browses and reads a small selected table alongside a large table',{skip:process.platform!=='win32',timeout:300000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-access-lazy-')),file=path.join(dir,'fixture.accdb'),script=path.join(dir,'fixture.ps1');let resource;
 fs.writeFileSync(script,`param([string]$DatabasePath)
$ErrorActionPreference='Stop'
$cat=New-Object -ComObject ADOX.Catalog
$cat.Create('Provider=Microsoft.ACE.OLEDB.16.0;Data Source='+$DatabasePath)
$db=$cat.ActiveConnection
$db.Execute('CREATE TABLE SmallRecords (sku VARCHAR(10))')|Out-Null
$db.Execute("INSERT INTO SmallRecords VALUES ('001')")|Out-Null
$db.Execute('CREATE TABLE EmptyRecords (sku VARCHAR(10))')|Out-Null
$db.Execute('CREATE TABLE BigRecords (sku VARCHAR(10))')|Out-Null
$db.Execute("INSERT INTO BigRecords VALUES ('999')")|Out-Null
for($i=0;$i -lt 14;$i++){$db.Execute('INSERT INTO BigRecords SELECT * FROM BigRecords')|Out-Null}
$db.Close()
`);
 try{
  await execFileAsync(path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-ExecutionPolicy','RemoteSigned','-File',script,'-DatabasePath',file],{windowsHide:true,timeout:120000});
  resource=await createProviderRegistry().open('access',{filePath:file},{metadataOnly:true});const schema=await resource.schema(),small=schema.find(t=>t.name==='SmallRecords'),big=schema.find(t=>t.name==='BigRecords'),empty=schema.find(t=>t.name==='EmptyRecords');assert.ok(small);assert.ok(big);assert.ok(empty);const emptyPreview=await resource.preview({selection:{tableId:empty.id},limit:2});assert.deepEqual(emptyPreview.columns,['sku']);assert.deepEqual(emptyPreview.rows,[]);assert.equal(emptyPreview.hasMore,false);
  assert.deepEqual((await resource.preview({selection:{tableId:small.id},limit:1})).rows,[{sku:'001'}]);
  assert.deepEqual((await resource.materialize({selection:{tableIds:[small.id]}})).tables[0].rows,[{sku:'001'}]);
  const preview=await resource.preview({selection:{tableId:big.id},limit:2});assert.equal(preview.rows.length,2);assert.equal(preview.hasMore,true);
  const full=await resource.materialize({selection:{tableIds:[big.id]}});assert.equal(full.tables[0].rows.length,16384);assert.ok(full.tables[0].rows.every(row=>row.sku==='999'));assert.deepEqual((await resource.read({selection:{tableId:small.id}})).rows,[{sku:'001'}]);
 }finally{if(resource)await resource.dispose();fs.rmSync(dir,{recursive:true,force:true});}
});
