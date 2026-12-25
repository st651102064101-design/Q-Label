'use strict';
// The real PowerShell bridges read a stand-in connection here, so these checks need no driver and no server.
// The rest of database-windows-connection.ps1 stays real: the stand-in only replaces the function that makes a connection.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFile}=require('node:child_process');
const root=path.resolve(__dirname,'..'),options={skip:process.platform!=='win32'};
const standIn=fs.readFileSync(path.join(root,'scripts/database-windows-connection.ps1'),'utf8')+`
Add-Type -AssemblyName System.Data
function New-StandInTable($Name,$Columns,$Rows){$t=New-Object System.Data.DataTable $Name;foreach($c in $Columns){[void]$t.Columns.Add($c[0],[type]$c[1])};foreach($r in $Rows){[void]$t.Rows.Add([object[]]$r)};return ,$t}
$script:standInProducts=New-StandInTable 'Products' @(@('code','string'),@('active','bool'),@('qty','int'),@('price','decimal'),@('note','string')) @(
 ,@('0001',$true,1,[decimal]'12.50','1')
 ,@('0002',$false,0,[decimal]'0.00','')
 ,@('0003',[DBNull]::Value,[DBNull]::Value,[DBNull]::Value,[DBNull]::Value)
)
$script:standInLists=@{Tables=New-StandInTable 'Tables' @(@('TABLE_NAME','string'),@('TABLE_TYPE','string')) @(,@('Products','TABLE'))}
function New-QLabelWindowsConnection($TypeId,$Config){
 $connection=New-Object psobject
 $connection|Add-Member NoteProperty Driver $(if($script:standInDriver){$script:standInDriver}else{'stand-in.dll'})
 $connection|Add-Member NoteProperty Provider 'StandIn'
 $connection|Add-Member ScriptMethod Open {}
 $connection|Add-Member ScriptMethod Dispose {}
 $connection|Add-Member ScriptMethod GetSchema {param($Collection) if(!$script:standInLists.ContainsKey($Collection)){throw 'No such collection here'};return ,$script:standInLists[$Collection]}
 $connection|Add-Member ScriptMethod CreateCommand {$command=New-Object psobject;$command|Add-Member NoteProperty CommandTimeout 0;$command|Add-Member NoteProperty CommandText '';$command|Add-Member ScriptMethod Dispose {};$command|Add-Member ScriptMethod ExecuteReader {if($this.CommandText -ne 'SELECT * FROM [Products]'){return ,(New-StandInTable 'Other' @(,@('statement','string')) @(,@($this.CommandText))).CreateDataReader()};return ,$script:standInProducts.CreateDataReader()};return $command}
 $quotes=New-Object psobject;$quotes|Add-Member ScriptMethod Dispose {};$quotes|Add-Member ScriptMethod QuoteIdentifier {param($Name,$Connection) return '['+$Name+']'}
 return @{Connection=$connection;Quotes=$quotes}
}
`;
// What the stand-in lists: catalog, schema, name and type, under the column names of that kind of driver. A collection that is left out fails, as on a driver without it.
const columns={odbc:['TABLE_CAT','TABLE_SCHEM','TABLE_NAME','TABLE_TYPE'],oledb:['TABLE_CATALOG','TABLE_SCHEMA','TABLE_NAME','TABLE_TYPE']},cell=v=>v==null?'[DBNull]::Value':`'${v}'`,array=rows=>`@(${rows.map(r=>`,@(${r.join(',')})`).join('\n')})`;
const lists=(typeId,{product,driver,setup,...collections})=>`${setup||''}\n$script:standInDriver='${driver||''}'\n$script:standInLists=@{${[...Object.entries(collections).map(([name,rows])=>`${name}=New-StandInTable '${name}' ${array(columns[typeId].map(c=>[cell(c),"'string'"]))} ${typeof rows==='string'?`@(${rows})`:array(rows.map(r=>r.map(cell)))}`),...(product?[`DataSourceInformation=New-StandInTable 'Information' @(,@('DataSourceProductName','string')) @(,@('${product}'))`]:[])].join('\n')}}`;
const many=(count,schema,name,type)=>`1..${count}|ForEach-Object{,@('SalesDB','${schema}',"${name}$_",'${type}')}\n`;
function ask(script,payload,listed){
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-windows-values-'));fs.copyFileSync(path.join(root,'scripts',script),path.join(directory,script));fs.writeFileSync(path.join(directory,'database-windows-connection.ps1'),standIn+(listed?lists(payload.typeId,listed):''));
 return new Promise((resolve,reject)=>{const child=execFile(path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.join(directory,script)],{encoding:'utf8',windowsHide:true,timeout:60000,maxBuffer:64*1024*1024},(error,output)=>{fs.rmSync(directory,{recursive:true,force:true});if(error)return reject(error);try{resolve(JSON.parse(output.trim()));}catch(problem){reject(problem);}});child.stdin.end(JSON.stringify(payload));});
}
const expected=[{code:'0001',active:'True',qty:'1',price:'12.50',note:'1'},{code:'0002',active:'False',qty:'0',price:'0.00',note:''},{code:'0003',active:'',qty:'',price:'',note:''}];
const selection={name:'Products',schema:null,catalog:null,kind:'table'};

test('True keeps its text in the preview and in the records, and only an empty value is empty',options,async()=>{
 const [read,preview]=await Promise.all([ask('windows-database-metadata.ps1',{typeId:'odbc',operation:'read',config:{dsn:'x'},selection}),ask('windows-database-metadata.ps1',{typeId:'oledb',operation:'preview',limit:50,config:{provider:'x',dataSource:'x'},selection})]);
 assert.equal(read.ok,true);assert.deepEqual(read.data.rows,expected);assert.deepEqual(preview.data.rows,expected);
});
test('reading every table at once keeps True as well',options,async()=>{
 const result=await ask('windows-database.ps1',{typeId:'odbc',operation:'read',config:{dsn:'x'}});
 assert.equal(result.ok,true);assert.deepEqual(result.data[0].rows,expected);
});

const metadata='windows-database-metadata.ps1',odbc=(operation,extra)=>({typeId:'odbc',operation,config:{dsn:'x'},...extra}),oledb=(operation,extra)=>({typeId:'oledb',operation,config:{provider:'x',dataSource:'x'},...extra});
const item=(schema,name,kind,catalog='SalesDB')=>({name,schema,catalog,kind}),named=result=>result.ok?result.data.map(t=>[t.catalog,t.schema,t.name].join('/')):result;
const serverViews=[['SalesDB','sys','objects','VIEW'],['SalesDB','INFORMATION_SCHEMA','TABLES','VIEW'],['SalesDB','SYS','all_columns','VIEW'],['SalesDB','information_schema','COLUMNS','VIEW']];
test('ODBC views come from a collection of their own and are listed after the tables, every object once',options,async()=>{
 const result=await ask(metadata,odbc('schema'),{Tables:[['SalesDB','dbo','sysdiagrams','SYSTEM TABLE'],['SalesDB','dbo','Products','TABLE'],['SalesDB','dbo','Products','TABLE'],['SalesDB','dbo','products','TABLE']],Views:[['SalesDB','dbo','vLabel','VIEW'],['SalesDB','sales','Products','VIEW'],['SalesDB','dbo','vLabel','VIEW'],['Archive','dbo','vLabel','VIEW'],['SalesDB','dbo','Products','TABLE']]});
 assert.deepEqual(result,{ok:true,data:[item('dbo','Products','table'),item('dbo','products','table'),item('dbo','vLabel','view'),item('sales','Products','view'),item('dbo','vLabel','view','Archive')]});
});
test('a view is described, previewed and read like a table, also beside a table of that name in another schema',options,async()=>{
 const listed={Tables:[['SalesDB','dbo','Products','TABLE']],Views:[['SalesDB','sales','Products','VIEW']]},view={selection:item('sales','Products','view')},rows=[{statement:'SELECT * FROM [sales].[Products]'}];
 const [described,previewed,read,table]=await Promise.all([ask(metadata,odbc('describe',view),listed),ask(metadata,odbc('preview',{...view,limit:50}),listed),ask(metadata,odbc('read',view),listed),ask(metadata,odbc('read',{selection:item('dbo','Products','table')}),listed)]);
 assert.deepEqual(described,{ok:true,data:{columns:['statement']}});assert.deepEqual(previewed.data?.rows,rows);assert.deepEqual(read.data?.rows,rows);assert.deepEqual(table.data?.rows,[{statement:'SELECT * FROM [dbo].[Products]'}]);
});
test('a driver that cannot list views still lists its tables',options,async()=>{
 assert.deepEqual(await ask(metadata,odbc('schema'),{Tables:[['SalesDB','dbo','Products','TABLE']]}),{ok:true,data:[item('dbo','Products','table')]});
});
test('the own views of the server stay out, and the name of a view never keeps it out',options,async()=>{
 const users=[['SalesDB','dbo','sys','VIEW'],['SalesDB','dbo','INFORMATION_SCHEMA','VIEW'],['SalesDB','dbo','sysLabels','VIEW'],['SalesDB','system','vLabel','VIEW']],shown=['SalesDB/dbo/Products',...users.map(u=>u.slice(0,3).join('/'))],Tables=[['SalesDB','dbo','Products','TABLE']],product='Microsoft SQL Server';
 const [sql,ole,other,database]=await Promise.all([ask(metadata,odbc('schema'),{Tables,Views:[...serverViews,...users],product}),ask(metadata,oledb('schema'),{Tables:[...Tables,...serverViews,...users],Views:users,product}),
  ask(metadata,odbc('schema'),{Tables,Views:[['SalesDB','information_schema','tables','VIEW'],['SalesDB','sys','vLabel','VIEW']],product:'PostgreSQL'}),ask(metadata,odbc('schema'),{Tables:[],Views:[['information_schema',null,'TABLES','VIEW'],['shop',null,'vLabel','VIEW']],product:'MySQL'})]);
 assert.deepEqual(named(sql),shown);assert.deepEqual(named(ole),shown);assert.deepEqual(named(other),['SalesDB/dbo/Products','SalesDB/sys/vLabel']);assert.deepEqual(named(database),['shop//vLabel']);
});
test('views that do not fit in the list are left out, tables that do not fit are an error',options,async()=>{
 const Tables=many(9999,'dbo','t','TABLE'),big=(count,type)=>`$big='&'*4096;1..${count}|ForEach-Object{,@($big,$big,($big.Substring(8)+$_),'${type}')}`;
 const [full,over,large]=await Promise.all([ask(metadata,odbc('schema'),{Tables,Views:many(300,'sys','s','VIEW')+many(1,'dbo','v','VIEW'),product:'Microsoft SQL Server'}),ask(metadata,odbc('schema'),{Tables,Views:many(2,'dbo','v','VIEW')}),ask(metadata,odbc('schema'),{Tables:big(300,'TABLE'),Views:big(200,'VIEW')})]);
 assert.equal(full.ok,true);assert.equal(full.data.length,10000);assert.deepEqual(full.data.at(-1),item('dbo','v1','view'));
 // Before views were listed at all, such a database could be used; its tables must stay available.
 assert.deepEqual([over.ok,over.data?.length,over.data?.at(-1)],[true,10000,item('dbo','v1','view')]);
 assert.equal(large.ok,true);assert.equal(large.data.filter(t=>t.kind==='table').length,300);const views=large.data.filter(t=>t.kind==='view').length;assert.ok(views>0&&views<200,`${views} views`);
 const [tables,heavy,mixed]=await Promise.all([ask(metadata,odbc('schema'),{Tables:many(10001,'dbo','t','TABLE')}),ask(metadata,odbc('schema'),{Tables:big(500,'TABLE')}),ask(metadata,oledb('schema'),{Tables:many(9000,'dbo','v','VIEW')+many(2000,'dbo','t','TABLE')})]);
 assert.deepEqual([tables.ok,tables.error],[false,'INVALID_SCHEMA']);assert.deepEqual([heavy.ok,heavy.error],[false,'SNAPSHOT_BYTE_LIMIT']);
 assert.equal(mixed.ok,true,'OLE DB gives views and tables in one list');assert.equal(mixed.data.length,10000);assert.equal(mixed.data.filter(t=>t.kind==='table').length,2000);
});
test('reading everything at once reads the views too, each object once and from its own schema',options,async()=>{
 const everything='windows-database.ps1',product='Microsoft SQL Server',Tables=[['SalesDB','dbo','Products','TABLE'],['SalesDB','dbo','Products','TABLE']],Views=[...serverViews,['SalesDB','sales','Products','VIEW'],['SalesDB','sales','Products','VIEW']],shown=[['dbo.Products','SELECT * FROM [dbo].[Products]'],['sales.Products','SELECT * FROM [sales].[Products]']];
 const [read,ole,full,over,tables]=await Promise.all([ask(everything,odbc('read'),{Tables,Views,product}),ask(everything,oledb('read'),{Tables:[...Tables,...Views],Views,product}),ask(everything,odbc('read'),{Tables:many(63,'dbo','t','TABLE'),Views:many(300,'sys','s','VIEW')+many(1,'dbo','v','VIEW'),product}),ask(everything,odbc('read'),{Tables:many(63,'dbo','t','TABLE'),Views:many(2,'dbo','v','VIEW')}),ask(everything,odbc('read'),{Tables:many(65,'dbo','t','TABLE')})]);
 for(const result of [read,ole])assert.deepEqual(result.ok?result.data.map(t=>[t.name,t.rows[0].statement]):result,shown);
 assert.equal(full.ok,true);assert.equal(full.data.length,64);assert.equal(full.data.at(-1).name,'dbo.v1');assert.deepEqual([over.ok,over.data?.length,over.data?.at(-1).name],[true,64,'dbo.v1']);assert.equal(tables.ok,false);
});

// Bug 12: a date of Access, SQL Server, ODBC or OLE DB must not depend on the driver, on the region of the PC or on its calendar.
const moments=`$script:standInProducts=New-StandInTable 'Products' @(@('made','datetime'),@('made_time','datetime'),@('exact','datetime'),@('clock','datetime'),@('span','timespan'),@('zoned','DateTimeOffset'),@('weight','double'),@('none','datetime')) @(
 ,@([datetime]'2026-01-02',[datetime]'2026-12-31T13:45:09',[datetime]'2026-01-02T00:00:09.987',[datetime]'1899-12-30T13:45:09',[timespan]'13:45:09.5000000',[DateTimeOffset]'2026-01-02T13:45:09+07:00',1.5,[DBNull]::Value)
)`;
test('dates and times have one text on every PC, without a time that nobody entered',options,async()=>{
 const text={made:'2026-01-02',made_time:'2026-12-31 13:45:09',exact:'2026-01-02 00:00:09',clock:'13:45:09',span:'13:45:09',zoned:'2026-01-02 13:45:09 +07:00',weight:'1.5',none:''},Tables=[[null,null,'Products','TABLE']];
 const region=name=>({Tables,setup:`${moments}\n[Threading.Thread]::CurrentThread.CurrentCulture=New-Object Globalization.CultureInfo '${name}'`});
 const answers=await Promise.all([ask(metadata,odbc('read',{selection}),region('en-US')),ask(metadata,oledb('preview',{selection,limit:50}),region('th-TH')),ask(metadata,oledb('read',{selection}),region('de-DE')),ask('windows-database.ps1',odbc('read'),region('ar-SA'))]);
 for(const answer of answers)assert.deepEqual(answer.ok?(Array.isArray(answer.data)?answer.data[0]:answer.data).rows:answer,[text]);
});
// Bug 20: the ODBC driver for Excel calls the worksheets system tables, but not one whose name needs quotes.
test('worksheets of an Excel data source are listed and read, the system tables of other databases stay out',options,async()=>{
 const sheet=(name,type)=>[null,null,name,type],Tables=[sheet('Products$','SYSTEM TABLE'),sheet("''It''''s new$''",'TABLE'),sheet('Prices','TABLE'),sheet('hidden','SYSTEM TABLE')],excel={Tables,driver:'ACEODBC.DLL'};
 const [listed,quoted,access,server,all]=await Promise.all([ask(metadata,odbc('schema'),excel),ask(metadata,odbc('read',{selection:{...selection,name:"'It''s new$'"}}),excel),
  ask(metadata,odbc('schema'),{Tables:[sheet('MSysObjects','SYSTEM TABLE'),sheet('Products','TABLE')],driver:'ACEODBC.DLL'}),ask(metadata,odbc('schema'),{Tables:[sheet('spt$','SYSTEM TABLE'),sheet('Products','TABLE')],driver:'SQLSRV32.DLL'}),ask('windows-database.ps1',odbc('read'),{Tables:Tables.slice(0,2),driver:'ACEODBC.DLL'})]);
 assert.deepEqual(named(listed),['//Products$',"//'It''s new$'",'//Prices']);assert.deepEqual(named(access),['//Products']);assert.deepEqual(named(server),['//Products']);
 assert.deepEqual(quoted.data?.rows,[{statement:"SELECT * FROM ['It's new$']"}]);assert.deepEqual(all.ok?all.data.map(t=>[t.name,t.rows[0].statement]):all,[['Products$','SELECT * FROM [Products$]'],["'It''s new$'","SELECT * FROM ['It's new$']"]]);
});
