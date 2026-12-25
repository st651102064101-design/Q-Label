'use strict';
// The bridges name the cause by the numbers of the driver. Its text never leaves them: it can hold a password.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFile}=require('node:child_process');
const {isDatabaseProviderErrorCode,providerErrorMessage,DatabaseProviderError}=require('../lib/database/provider-error');
const root=path.resolve(__dirname,'..'),options={skip:process.platform!=='win32'},connection=fs.readFileSync(path.join(root,'scripts/database-windows-connection.ps1'),'utf8');
const shell=(args,input)=>new Promise((resolve,reject)=>{const child=execFile(path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass',...args],{encoding:'utf8',windowsHide:true,timeout:60000},(error,output)=>error?reject(error):resolve(JSON.parse(output.trim())));child.stdin.end(input||'');});
// [what happened, SQLState, number of the driver, wanted code]; -Opening tells an error of Open apart from one while reading.
const cases=[
 ['SQL Server refuses the password','28000',18456,'LOGIN_FAILED'],['SQL Server does not trust this Windows account','28000',18452,'LOGIN_FAILED'],['the login was made for another state','42000',18456,'LOGIN_FAILED'],
 ['no such database','42000',4060,'DATABASE_NOT_FOUND'],['no such database, older driver','37000',4060,'DATABASE_NOT_FOUND'],
 ['no permission to read the table','42000',229,'PERMISSION_DENIED'],
 ['nobody listens','08001',17,'SERVER_UNREACHABLE'],['unknown host','08001',11001,'SERVER_UNREACHABLE'],['the connection was cut','08S01',10054,'SERVER_UNREACHABLE'],
 ['no answer in time','HYT00',0,'CONNECTION_TIMEOUT'],['the query took too long','',-2,'CONNECTION_TIMEOUT'],
 ['certificate, old driver','08001',18,'CERTIFICATE_NOT_TRUSTED'],['certificate, new drivers','08001',-2146893019,'CERTIFICATE_NOT_TRUSTED'],
 ['no such DSN or driver','IM002',0,'DRIVER_NOT_FOUND'],['32-bit DSN','IM014',0,'DRIVER_NOT_FOUND'],
 ['Access file is gone, OLE DB','3024',-534578963,'FILE_NOT_FOUND'],['Access file is gone, ODBC','HY000',-1811,'FILE_NOT_FOUND'],
 ['Access file has a password, OLE DB','3031',-124782449,'FILE_PASSWORD'],['Access file has a password, ODBC','42000',-1905,'FILE_PASSWORD'],
 ['password sent as a login','3028',-124520301,'LOGIN_FAILED'],
 ['file is locked','3045',0,'FILE_IN_USE'],['file is not a database, OLE DB','3343',-536544260,'FILE_FORMAT'],['workbook is damaged or has a password','3274',-328602519,'FILE_FORMAT'],
 ['a mistake in the query','42S02',208,null],['something unknown','HY000',999999,null],
];
test('the number of the driver decides, whatever its text says',options,async()=>{
 const script=connection+`
$cases=[Console]::In.ReadToEnd()|ConvertFrom-Json
$both=Get-QLabelFailureCode ([pscustomobject]@{Errors=@([pscustomobject]@{SQLState='HYT00';NativeError=0},[pscustomobject]@{SQLState='08001';NativeError=10060});InnerException=$null}) -Opening
$wrapped=Get-QLabelFailureCode ([pscustomobject]@{InnerException=[pscustomobject]@{Errors=@([pscustomobject]@{Number=18456});InnerException=$null}}) -Opening
$provider=$null;$reading=$null;try{$c=New-Object System.Data.OleDb.OleDbConnection 'Provider=QLabel.No.Such.Provider;Data Source=x';$c.Open()}catch{$provider=Get-QLabelFailureCode $_ -Opening;$reading=Get-QLabelFailureCode $_}
$driver=$null;try{$c=New-Object System.Data.Odbc.OdbcConnection 'Driver={QLabel no such driver};Server=x';$c.Open()}catch{$driver=Get-QLabelFailureCode $_ -Opening}
@{codes=@(foreach($case in $cases){[string](Get-QLabelFailureCode ([pscustomobject]@{Message='x';Errors=@([pscustomobject]@{SQLState=$case.state;NativeError=$case.number});InnerException=$null}) -Opening)});both=$both;wrapped=$wrapped;provider=$provider;reading=$reading;driver=$driver}|ConvertTo-Json -Compress`;
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-failure-codes-')),file=path.join(directory,'codes.ps1');
 try{
  fs.writeFileSync(file,'Add-Type -AssemblyName System.Data\n'+script);const result=await shell(['-File',file],JSON.stringify(cases.map(([,state,number])=>({state,number}))));
  assert.deepEqual(cases.map(([name],i)=>[name,result.codes[i]||null]),cases.map(([name,,,code])=>[name,code]));
  assert.equal(result.both,'SERVER_UNREACHABLE','a server that does not answer is more than a time-out');assert.equal(result.wrapped,'LOGIN_FAILED');
  assert.equal(result.provider,'DRIVER_NOT_FOUND');assert.equal(result.reading,null);assert.equal(result.driver,'DRIVER_NOT_FOUND');
  for(const [,,,code] of cases)if(code)assert.ok(isDatabaseProviderErrorCode(code),code);
 }finally{fs.rmSync(directory,{recursive:true,force:true});}
});
// The real bridge with a connection that fails while it opens, or while its records are read.
const failing=(when,state,number)=>`
Add-Type -TypeDefinition 'public class StandInError{public string SQLState;public int NativeError;} public class StandInException:System.Exception{public StandInError[] Errors;public StandInException(string text,string state,int number):base(text){Errors=new[]{new StandInError{SQLState=state,NativeError=number}};}}'
function New-StandIn{
 $c=New-Object psobject;$c|Add-Member NoteProperty Driver 'stand-in.dll';$c|Add-Member NoteProperty ConnectionString ''
 $c|Add-Member ScriptMethod Open {if('${when}' -eq 'open'){throw (New-Object StandInException 'Login failed, PWD=private','${state}',${number})}};$c|Add-Member ScriptMethod Dispose {}
 $c|Add-Member ScriptMethod GetSchema {param($n) if($n -ne 'Tables'){throw 'none'};$t=New-Object System.Data.DataTable 'Tables';[void]$t.Columns.Add('TABLE_NAME',[string]);[void]$t.Columns.Add('TABLE_TYPE',[string]);[void]$t.Rows.Add('Products','TABLE');return ,$t}
 $c|Add-Member ScriptMethod CreateCommand {$q=New-Object psobject;$q|Add-Member NoteProperty CommandTimeout 0;$q|Add-Member NoteProperty CommandText '';$q|Add-Member ScriptMethod Dispose {};$q|Add-Member ScriptMethod ExecuteReader {throw (New-Object StandInException 'Denied, PWD=private','${state}',${number})};return $q};return $c}
function New-QLabelWindowsConnection($TypeId,$Config){$q=New-Object psobject;$q|Add-Member ScriptMethod Dispose {};$q|Add-Member ScriptMethod QuoteIdentifier {param($n,$c) return '['+$n+']'};return @{Connection=(New-StandIn);Quotes=$q}}
function New-SqlServerConnection($Builder,$Config){return New-StandIn}
`;
async function bridge(script,payload,...failure){
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-failure-bridge-'));
 try{fs.copyFileSync(path.join(root,'scripts',script),path.join(directory,script));fs.writeFileSync(path.join(directory,'database-windows-connection.ps1'),connection+failing(...failure));return await shell(['-File',path.join(directory,script)],JSON.stringify(payload));}finally{fs.rmSync(directory,{recursive:true,force:true});}
}
test('each bridge answers with the cause and nothing of the driver text',options,async()=>{
 const sql={server:'x',database:'x',driver:'SQL Server',userName:'a',password:'private'},read={typeId:'odbc',operation:'read',config:{dsn:'x'},selection:{name:'Products',schema:null,catalog:null,kind:'table'}};
 const answers=await Promise.all([
  bridge('windows-database-metadata.ps1',{typeId:'odbc',operation:'test',config:sql},'open','28000',18456),bridge('windows-database-metadata.ps1',read,'read','42000',229),bridge('windows-database-metadata.ps1',{typeId:'odbc',operation:'test',config:sql},'open','HY000',999999),
  bridge('windows-database.ps1',{typeId:'odbc',operation:'read',config:{dsn:'x'}},'open','IM002',0),bridge('windows-database.ps1',{typeId:'odbc',operation:'databases',config:sql},'open','08001',17),
 ]);
 assert.deepEqual(answers,['LOGIN_FAILED','PERMISSION_DENIED','DATABASE_PROVIDER_FAILED','DRIVER_NOT_FOUND','SERVER_UNREACHABLE'].map(error=>({ok:false,error})));
});
test('the list of databases says why it is empty, without the text of the driver',async()=>{
 const {EventEmitter}=require('node:events'),{createCatalogLookups}=require('../lib/database/catalog-lookups'),owner=Object.assign(new EventEmitter(),{isDestroyed:()=>false});
 const ask=async error=>(await createCatalogLookups({list:async()=>{throw error;}}).list(owner,{lookupId:'one',generation:1,typeId:'sqlserver',config:{server:'x'}})).error;
 assert.deepEqual(await ask(new DatabaseProviderError('LOGIN_FAILED')),{code:'LOGIN_FAILED',message:providerErrorMessage('LOGIN_FAILED')});
 const hidden=await ask(Object.assign(Error('PWD=private'),{code:'LOGIN_FAILED'}));assert.equal(hidden.code,'PROVIDER_ERROR');assert.doesNotMatch(hidden.message,/private/);
});
