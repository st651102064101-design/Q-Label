$ErrorActionPreference='Stop'
[Console]::InputEncoding=New-Object Text.UTF8Encoding($false)
[Console]::OutputEncoding=New-Object Text.UTF8Encoding($false)
$request=[Console]::In.ReadToEnd()|ConvertFrom-Json
$resources=New-Object 'System.Collections.Generic.List[object]'
$created=$false;$response=$null
function Open-OwnedConnection($Database){$config=@{server='localhost\BARTENDER';database=$Database;driver='ODBC Driver 17 for SQL Server';integratedSecurity=$true};$bundle=New-QLabelWindowsConnection 'odbc' $config;$null=$resources.Add($bundle);$bundle.Connection.Open();return $bundle.Connection}
function Scalar($Connection,$Sql,$Value=$null){$command=$Connection.CreateCommand();try{$command.CommandTimeout=15;$command.CommandText=$Sql;if($null -ne $Value){$null=$command.Parameters.AddWithValue('p1',$Value)};return $command.ExecuteScalar()}finally{$command.Dispose()}}
function Execute($Connection,$Sql,$Value=$null){$command=$Connection.CreateCommand();try{$command.CommandTimeout=15;$command.CommandText=$Sql;if($null -ne $Value){$null=$command.Parameters.AddWithValue('p1',$Value)};$null=$command.ExecuteNonQuery()}finally{$command.Dispose()}}
try{
 if([string]$request.database -notmatch '^QLABEL_TEST_[a-f0-9]{32}$' -or [string]$request.owner -notmatch '^[a-f0-9]{32}$'){throw 'Invalid fixture identity'}
 $name=[string]$request.database;$marker=[string]$request.owner
 $recordPath=[IO.Path]::GetFullPath([string]$request.recordPath);$tempRoot=[IO.Path]::GetFullPath([IO.Path]::GetTempPath())
 if(!$recordPath.StartsWith($tempRoot,[StringComparison]::OrdinalIgnoreCase) -or [IO.Path]::GetFileName($recordPath) -ne 'owner.json' -or [IO.Path]::GetFileName([IO.Path]::GetDirectoryName($recordPath)) -notlike 'qlabel-sql-owned-*'){throw 'Invalid fixture record path'}
 . ([string]$request.connectionFactory)
 if($request.operation -ne 'create'){$record=Get-Content -LiteralPath $recordPath -Raw|ConvertFrom-Json;if(!$record.created -or $record.database -cne $name -or $record.owner -cne $marker){throw 'Fixture ownership mismatch'}}
 if($request.operation -eq 'dropOwned'){
  if(!$record.cleanupGuid){throw 'Ownership must be verified in a separate process'}
  $master=Open-OwnedConnection 'master';$actualGuid=Scalar $master 'SELECT CONVERT(nvarchar(36),service_broker_guid) FROM sys.databases WHERE name=?' $name
  if([string]$actualGuid -cne [string]$record.cleanupGuid){throw 'Database identity changed; refusing cleanup'}
  Execute $master ('DROP DATABASE ['+$name+']');[IO.File]::WriteAllText($recordPath,(@{database=$name;owner=$marker;created=$false;disposed=$true}|ConvertTo-Json -Compress))
 }elseif($request.operation -eq 'create'){
  $master=Open-OwnedConnection 'master';$existing=Scalar $master 'SELECT DB_ID(?)' $name;if($existing -isnot [DBNull] -and $null -ne $existing){throw 'Fixture identity already exists'}
  Execute $master ('CREATE DATABASE ['+$name+']');$created=$true
  [IO.File]::WriteAllText($recordPath,(@{database=$name;owner=$marker;created=$true}|ConvertTo-Json -Compress))
  $database=Open-OwnedConnection $name;Execute $database "EXEC sys.sp_addextendedproperty @name=N'QLABEL_TEST_OWNER', @value=?" $marker
  Execute $database 'CREATE SCHEMA alpha AUTHORIZATION dbo';Execute $database 'CREATE SCHEMA beta AUTHORIZATION dbo'
  Execute $database 'CREATE TABLE alpha.Products ([code] nvarchar(10) PRIMARY KEY,[name] nvarchar(40),[qty] int,[price] decimal(10,2),[made] date,[note] nvarchar(20)); CREATE TABLE beta.Products ([code] nvarchar(10),[name] nvarchar(40)); CREATE TABLE alpha.Groups ([code] nvarchar(10),[department] nvarchar(40));'
  Execute $database "INSERT alpha.Products VALUES (N'0001',N'ชา',2,12.50,'2026-11-02',N''),(N'0002',N'กาแฟ',3,20.00,'2026-11-03',N'B'); INSERT beta.Products VALUES (N'B01',N'Beta'); INSERT alpha.Groups VALUES (N'0001',N'First'),(N'0002',N'Second');"
 }else{
  $record=Get-Content -LiteralPath $recordPath -Raw|ConvertFrom-Json
  if(!$record.created -or $record.database -cne $name -or $record.owner -cne $marker){throw 'Fixture ownership mismatch'}
  $database=Open-OwnedConnection $name;$actual=Scalar $database "SELECT CAST(value AS nvarchar(128)) FROM sys.extended_properties WHERE class=0 AND name=N'QLABEL_TEST_OWNER'"
  if([string]$actual -cne $marker){throw 'Database ownership marker mismatch'}
  switch([string]$request.operation){
   'changeRows' {Execute $database "UPDATE alpha.Products SET [name]=N'ใหม่' WHERE code=N'0001'; UPDATE beta.Products SET [name]=N'Beta new' WHERE code=N'B01'; UPDATE alpha.Groups SET department=N'Updated' WHERE code=N'0001';"}
   'changeAgain' {Execute $database "UPDATE alpha.Products SET [name]=N'ใหม่กว่า' WHERE code=N'0001'"}
   'restoreName' {Execute $database "ALTER TABLE alpha.Products ADD [name] nvarchar(40) NULL";Execute $database "UPDATE alpha.Products SET [name]=CASE WHEN code=N'0001' THEN N'ใหม่กว่า' ELSE N'กาแฟ' END;"}
   'changeThird' {Execute $database "UPDATE alpha.Products SET [name]=N'รอบใหม่' WHERE code=N'0001'; UPDATE alpha.Groups SET department=N'Third' WHERE code=N'0001';"}
   'dropGroups' {Execute $database 'DROP TABLE alpha.Groups'}
   'dropBeta' {Execute $database 'DROP TABLE beta.Products'}
   'removeName' {Execute $database 'ALTER TABLE alpha.Products DROP COLUMN [name]'}
   'verifyCleanup' {$guid=Scalar $database 'SELECT CONVERT(nvarchar(36),service_broker_guid) FROM sys.databases WHERE name=DB_NAME()';$record|Add-Member -NotePropertyName cleanupGuid -NotePropertyValue ([string]$guid) -Force;[IO.File]::WriteAllText($recordPath,($record|ConvertTo-Json -Compress))}
   default {throw 'Unsupported fixture operation'}
  }
 }
 $response=@{ok=$true;created=$created}
}catch{$inner=$_.Exception;while($inner.InnerException){$inner=$inner.InnerException};$codes=@();if($inner -is [Data.Odbc.OdbcException]){$codes=@($inner.Errors|ForEach-Object {$_.NativeError})};$response=@{ok=$false;created=$created;errorType=$_.Exception.GetType().Name;nativeCodes=$codes}}
finally{foreach($bundle in $resources){if($bundle.Quotes){$bundle.Quotes.Dispose()};if($bundle.Connection){$bundle.Connection.Dispose()}}}
$response|ConvertTo-Json -Compress
