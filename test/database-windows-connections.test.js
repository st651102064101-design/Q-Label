'use strict';
// What the bridges ask Windows for: the text of the connection, the lists to choose from and the client that is used. Nothing connects to a server here.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFile}=require('node:child_process');
const root=path.resolve(__dirname,'..'),options={skip:process.platform!=='win32'},scripts=path.join(root,'scripts');
const shell=(args,input)=>new Promise((resolve,reject)=>{const child=execFile(path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass',...args],{encoding:'utf8',windowsHide:true,timeout:60000},(error,output)=>error?reject(error):resolve(JSON.parse(output.trim())));child.stdin.end(input||'');});
async function run(text,input){const directory=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-windows-connections-'));try{for(const name of ['database-windows-connection.ps1','windows-database-metadata.ps1'])fs.copyFileSync(path.join(scripts,name),path.join(directory,name));fs.writeFileSync(path.join(directory,'run.ps1'),text);return await shell(['-File',path.join(directory,'run.ps1')],JSON.stringify(input));}finally{fs.rmSync(directory,{recursive:true,force:true});}}
// The connection that each configuration makes, taken apart by the reader of that kind of text.
const made=configs=>run(`$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Data;. (Join-Path $PSScriptRoot 'database-windows-connection.ps1')
$cases=[Console]::In.ReadToEnd()|ConvertFrom-Json
ConvertTo-Json -Depth 5 -Compress -InputObject @(foreach($case in $cases){
 $pair=New-QLabelWindowsConnection $case.typeId $case.config;$text=New-Object System.Data.Common.DbConnectionStringBuilder ($pair.Connection -is [System.Data.Odbc.OdbcConnection]);$text.set_ConnectionString($pair.Connection.ConnectionString) # a dictionary for PowerShell: = would add an entry
 $parts=@{};foreach($key in $text.Keys){$parts[[string]$key.ToLowerInvariant()]=[string]$text[$key]};@{client=$pair.Connection.GetType().Name;quotes=$pair.Quotes.GetType().Name;parts=$parts}
})`,configs);
const file={provider:'Microsoft.ACE.OLEDB.99.0',dataSource:'C:\\Data\\Products.accdb'},password='pa;ss=\'"{1}';
test('the password of an Access file goes to the file, the one of a user goes to the login',options,async()=>{
 const oledb=config=>({typeId:'oledb',config}),[alone,admin,user,jet,server,none]=(await made([{...file,password},{...file,password,userName:'Admin'},{...file,password,userName:'label'},{...file,provider:'Microsoft.Jet.OLEDB.4.0',password},{provider:'MSOLEDBSQL',dataSource:'sales',password,userName:'label'},file].map(oledb))).map(c=>c.parts);
 for(const parts of [alone,admin,jet]){assert.equal(parts['jet oledb:database password'],password);assert.equal(parts.password,undefined);}
 for(const parts of [user,server]){assert.equal(parts.password,password);assert.equal(parts['jet oledb:database password'],undefined);}
 assert.equal(admin['user id'],'Admin');assert.equal(user['user id'],'label');assert.equal(none.password??none['jet oledb:database password'],undefined);assert.equal(alone['extended properties'],undefined);
});
test('the Access provider is told that a file is a workbook, by the kind of workbook',options,async()=>{
 const names={'Prices.xlsx':'Excel 12.0 Xml','Prices.XLSM':'Excel 12.0 Macro','a.b.xlsb':'Excel 12.0','สินค้า ใหม่.xls':'Excel 8.0'},all=Object.entries(names),results=await made([...all.map(([name])=>({typeId:'oledb',config:{...file,dataSource:'C:\\Data\\'+name}})),{typeId:'oledb',config:{provider:'MSOLEDBSQL',dataSource:'server.xls'}}]);
 assert.deepEqual(results.map(r=>r.parts['extended properties']),[...all.map(([,kind])=>kind+';HDR=YES;IMEX=1'),undefined]);assert.equal(results[3].parts['data source'],'C:\\Data\\สินค้า ใหม่.xls');
});
// Bug 18: the driver of Windows itself ignores Trust server certificate. Anything else keeps its driver, and nothing is ever sent without the encryption that was asked for.
test('Trust server certificate works with the driver of Windows, every other choice stays as it is',options,async()=>{
 const sql={server:'sales\\LABEL,1433',database:'Sales DB',driver:'SQL Server',integratedSecurity:false,userName:'label',password,encrypt:'yes',trustServerCertificate:true},odbc=change=>({typeId:'odbc',config:{...sql,...change}});
 const [trusted,windows,...others]=await made([odbc({}),odbc({integratedSecurity:true,userName:undefined,password:undefined}),odbc({trustServerCertificate:false}),odbc({encrypt:'no'}),odbc({encrypt:'driver-default'}),odbc({driver:'ODBC Driver 18 for SQL Server'}),odbc({driver:'ODBC Driver 17 for SQL Server'})]);
 assert.equal(trusted.client,'SqlConnection');assert.equal(trusted.quotes,'SqlCommandBuilder');assert.deepEqual(trusted.parts,{'data source':'sales\\LABEL,1433','initial catalog':'Sales DB','user id':'label',password,encrypt:'True',trustservercertificate:'True',pooling:'False'});
 assert.equal(windows.client,'SqlConnection');assert.equal(windows.parts['integrated security'],'True');assert.equal(windows.parts.password??windows.parts['user id'],undefined);assert.equal(windows.parts.encrypt,'True');
 assert.deepEqual(others.map(o=>[o.client,o.parts.driver.replace(/[{}]/g,''),o.parts.encrypt,o.parts.trustservercertificate]),[['OdbcConnection','SQL Server','yes','no'],['OdbcConnection','SQL Server','no','yes'],['OdbcConnection','SQL Server',undefined,'yes'],['OdbcConnection','ODBC Driver 18 for SQL Server','yes','yes'],['OdbcConnection','ODBC Driver 17 for SQL Server','yes','yes']]);
});
test('names of tables are quoted by the client that is used',options,async()=>{
 const names=await run(`Add-Type -AssemblyName System.Data;. (Join-Path $PSScriptRoot 'database-windows-connection.ps1');[void][Console]::In.ReadToEnd();$quotes=New-Object System.Data.SqlClient.SqlCommandBuilder
ConvertTo-Json -Compress -InputObject @((Get-QLabelQuotedName $quotes 'a]b; DROP' $null),(Get-QLabelQuotedName $quotes 'Order Lines' $null))`,{});
 assert.deepEqual(names,['[a]]b; DROP]','[Order Lines]']);
});
// Bug 17: PowerShell turns a list of one into the thing itself, and the search of .NET takes 15 seconds while the window gives up after 3.
// The stand-in answers like the SQL Server Browser of each PC (MS-SQLR), on this PC only.
test('SQL Servers on the network are offered, one like two, before the window gives up',options,async()=>{
 const answer=(...instances)=>{const text=Buffer.from(instances.map(([server,name])=>`ServerName;${server};InstanceName;${name};IsClustered;No;Version;15.0.2000.5;tcp;1433;;`).join(''),'latin1'),head=Buffer.from([5,0,0]);head.writeUInt16LE(text.length,1);return Buffer.concat([head,text]);};
 async function network(...answers){
  const browser=require('node:dgram').createSocket('udp4'),asked=[];browser.on('message',(message,from)=>{asked.push([...message]);for(const packet of answers)browser.send(packet,from.port,from.address);});
  await new Promise(done=>browser.bind(0,'127.0.0.1',done));
  try{
   const text=fs.readFileSync(path.join(scripts,'windows-database.ps1'),'utf8'),call='(Get-QLabelBroadcastAddresses)';assert.equal(text.split(call).length,2);
   const result=await run(text.replace(call,()=>`([Net.IPAddress]::Loopback) ${browser.address().port}`),{typeId:'odbc',operation:'servers'});assert.equal(result.ok,true);assert.deepEqual(asked,[[2]]);return result.data;
  }finally{browser.close();}
 }
 const {createPrerequisiteDiscovery}=require('../lib/database/prerequisite-discovery'),shown=async data=>(await createPrerequisiteDiscovery({platform:'win32',discoverWindowsServers:async()=>data}).discoverServers()).servers;
 const one=await network(answer(['PC1','SQLEXPRESS'])),many=await network(answer(['PC1','MSSQLSERVER'],['PC1','LABEL']),Buffer.from([5]),Buffer.from('not an answer'),answer(['PC2','SQLEXPRESS']),answer(['PC2','SQLEXPRESS'])),none=await network();
 assert.deepEqual(await Promise.all([one,many,none].map(shown)),[['PC1\\SQLEXPRESS'],['PC1','PC1\\LABEL','PC2\\SQLEXPRESS'],[]]);
 assert.deepEqual(await shown({servers:'PC1'}),['PC1']);
 const {time,own}=await run(`Add-Type -AssemblyName System.Data;. (Join-Path $PSScriptRoot 'database-windows-connection.ps1');[void][Console]::In.ReadToEnd();$watch=[Diagnostics.Stopwatch]::StartNew();[void]@(Get-QLabelSqlServers ([Net.IPAddress]::Loopback) 9);$time=$watch.ElapsedMilliseconds;@{time=$time;own=@(Get-QLabelBroadcastAddresses|ForEach-Object {[string]$_})}|ConvertTo-Json -Compress`,{});
 assert.ok(time<2500,'nobody answers: '+time+' ms');assert.ok(own.includes('127.0.0.1')&&own.includes('255.255.255.255')&&own.every(address=>/^\d+(\.\d+){3}$/.test(address)),own.join());
});
// Bug 20: .NET refuses the OLE DB provider for ODBC drivers, so nobody could ever connect with it.
test('the list of OLE DB providers holds none that cannot be used',options,async()=>{
 const answer=await shell(['-File',path.join(scripts,'windows-database.ps1')],JSON.stringify({typeId:'oledb',operation:'detect'}));
 assert.equal(answer.ok,true);assert.ok(answer.data.providers.length>0);assert.equal(answer.data.providers.some(p=>/^MSDASQL/i.test(p.id)),false);
});

test('Windows special values keep significant currency places and SQL decimal precision',options,async()=>{
 const values=await run(`$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Data;. (Join-Path $PSScriptRoot 'database-windows-connection.ps1')
$reader=New-Object psobject
$reader|Add-Member ScriptMethod IsDBNull {param($i) return $i -eq 3}
$reader|Add-Member ScriptMethod GetValue {param($i) return @([decimal]'12.5000',[decimal]'7.1234',[decimal]'0')[($i)]}
$reader|Add-Member ScriptMethod GetSqlDecimal {param($i) return [System.Data.SqlTypes.SqlDecimal]::Parse('1234567890123456789012345678901234.5678')}
$reader|Add-Member ScriptMethod GetStream {param($i) return [IO.MemoryStream]::new([byte[]]@(88,12,99))}
[Threading.Thread]::CurrentThread.CurrentCulture=New-Object Globalization.CultureInfo 'de-DE'
$results=@(foreach($i in 0..3){Get-QLabelSpecialText $reader $i currency})
$results+=@(Get-QLabelSpecialText $reader 0 decimal)
$results+=@(Get-QLabelSpecialText $reader 0 udt)
ConvertTo-Json -InputObject $results -Compress`);
 assert.deepEqual(values,['12.50','7.1234','0.00','','1234567890123456789012345678901234.5678','WAxj']);
});
