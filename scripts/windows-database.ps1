$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false)
[Console]::InputEncoding=[System.Text.UTF8Encoding]::new($false)
$taskConnection=$null;$taskReader=$null;$taskCommand=$null;$taskQuotes=$null;$taskOpening=$false;$taskFailureCode='DATABASE_PROVIDER_FAILED'
try {
 Add-Type -AssemblyName System.Data
 $taskInput=[Console]::In.ReadToEnd()|ConvertFrom-Json
 if($taskInput.typeId -notin @('odbc','oledb')){throw 'Unsupported provider'}
 . (Join-Path $PSScriptRoot 'database-windows-connection.ps1')
 if($taskInput.operation -eq 'detect'){
  if($taskInput.typeId -eq 'odbc'){
   $taskDrivers=@(Get-OdbcDriver -Platform '64-bit' | ForEach-Object {[string]$_.Name})
   $taskSources=@(Get-OdbcDsn -Platform '64-bit' | ForEach-Object {@{name=[string]$_.Name;type=[string]$_.DsnType;driver=[string]$_.DriverName}})
   $taskResult=@{drivers=$taskDrivers;dataSources=$taskSources}
  }else{
   $taskEnumerator=[System.Data.OleDb.OleDbEnumerator]::GetRootEnumerator()
   $taskProviders=@() # MSDASQL, the provider for ODBC drivers, is left out: .NET refuses it, ODBC Connection does the same.
   try{while($taskEnumerator.Read()){if([int]$taskEnumerator['SOURCES_TYPE'] -eq 1 -and [string]$taskEnumerator['SOURCES_NAME'] -ne 'MSDASQL'){$taskProviders+=@(@{id=[string]$taskEnumerator['SOURCES_NAME'];name=[string]$taskEnumerator['SOURCES_DESCRIPTION']})}}}finally{$taskEnumerator.Dispose()}
   $taskResult=@{providers=$taskProviders}
  }
 }elseif($taskInput.operation -eq 'servers'){
  # PowerShell turns a list of one into the thing itself, so @() makes it a list again.
  $taskServers=Get-QLabelSqlServers (Get-QLabelBroadcastAddresses)
  $taskResult=@{servers=@($taskServers)}
 }elseif($taskInput.operation -eq 'databases'){
  $taskConfig=$taskInput.config
  if(!$taskConfig.server){throw 'Missing server'}
  $taskDrivers=if($taskConfig.driver){@([string]$taskConfig.driver)}else{@(Get-OdbcDriver -Platform '64-bit' | ForEach-Object {[string]$_.Name})}
  $taskCatalogConfig=@{database='master'};foreach($taskField in @('server','driver','integratedSecurity','userName','password','encrypt','trustServerCertificate')){$taskCatalogConfig[$taskField]=$taskConfig.$taskField}
  $taskBuilder=New-SqlOdbcBuilder $taskCatalogConfig $taskDrivers
  $taskOpening=$true;$taskConnection=New-SqlServerConnection $taskBuilder ([pscustomobject]$taskCatalogConfig);$taskConnection.Open();$taskOpening=$false
  $taskCommand=$taskConnection.CreateCommand();$taskCommand.CommandTimeout=20;$taskCommand.CommandText='SELECT name FROM sys.databases ORDER BY name'
  $taskReader=$taskCommand.ExecuteReader();$taskNames=@()
  while($taskReader.Read()){$taskNames+=@([string]$taskReader.GetValue(0))}
  $taskReader.Dispose();$taskCommand.Dispose();$taskConnection.Dispose();$taskConnection=$null
  $taskResult=@{databases=$taskNames}
 }elseif($taskInput.operation -eq 'read'){
  $taskConfig=$taskInput.config
  $taskOpening=$true;$taskPair=New-QLabelWindowsConnection $taskInput.typeId $taskConfig;$taskConnection=$taskPair.Connection;$taskQuotes=$taskPair.Quotes;$taskConnection.Open();$taskOpening=$false
  $taskExcel=Get-QLabelExcelSource $taskConnection
  $taskObjects=@($taskConnection.GetSchema('Tables').Rows);$taskTables=@();$taskSeen=New-Object 'System.Collections.Generic.HashSet[string]'
  # The same tables and views as Get-TaskDatabaseTables in windows-database-metadata.ps1 lists; the reasons are there.
  if($taskInput.typeId -eq 'odbc'){try{$taskObjects+=@($taskConnection.GetSchema('Views').Rows)}catch{}}
  $taskServerSchemas=@('INFORMATION_SCHEMA');try{if($taskConnection.GetSchema('DataSourceInformation').Rows[0].DataSourceProductName -match 'SQL Server'){$taskServerSchemas+='sys'}}catch{}
  foreach($taskTable in $taskObjects){
   $taskKind=Get-QLabelTableKind $taskConnection ([string]$taskTable.TABLE_NAME) $taskTable.TABLE_TYPE;if(!$taskKind){continue}
   # OLE DB and ODBC name these columns differently; the one a driver does not have is empty.
   $taskName=[string]$taskTable.TABLE_NAME;$taskSchemaName=[string]$taskTable.TABLE_SCHEMA+[string]$taskTable.TABLE_SCHEM;$taskCatalog=[string]$taskTable.TABLE_CATALOG+[string]$taskTable.TABLE_CAT
   if($taskKind -eq 'view' -and $taskServerSchemas -contains $(if($taskSchemaName){$taskSchemaName}else{$taskCatalog})){continue}
   if(!$taskSeen.Add("$taskCatalog`0$taskSchemaName`0$taskName`0$taskKind")){continue}
   if($taskTables.Count -ge 64){if($taskKind -eq 'view'){break};throw 'Too many tables'}
   $taskIdentifier=Get-QLabelQuotedName $taskQuotes $taskName $taskConnection
   $taskDisplayName=$taskName
   if($taskSchemaName){$taskIdentifier=(Get-QLabelQuotedName $taskQuotes $taskSchemaName $taskConnection)+'.'+$taskIdentifier;$taskDisplayName=$taskSchemaName+'.'+$taskName}
   $taskCommand=$taskConnection.CreateCommand();$taskCommand.CommandTimeout=20;$taskCommand.CommandText='SELECT * FROM '+$taskIdentifier
   $taskReader=$taskCommand.ExecuteReader();$taskColumns=@();$taskRows=New-Object 'System.Collections.Generic.List[object]'
   for($taskIndex=0;$taskIndex -lt $taskReader.FieldCount;$taskIndex++){$taskColumns+=@($taskReader.GetName($taskIndex))}
   $taskPlan=Get-QLabelReadPlan $taskCommand $taskReader $taskColumns;$taskReader=$taskPlan.Reader
   while($taskReader.Read()){
    $taskRow=[ordered]@{}
    for($taskIndex=0;$taskIndex -lt $taskReader.FieldCount;$taskIndex++){
     if($taskPlan.Special.ContainsKey($taskIndex)){$taskRow[$taskColumns[$taskIndex]]=Get-QLabelSpecialText $taskReader $taskIndex $taskPlan.Special[$taskIndex];continue}
     $taskValue=$taskReader.GetValue($taskIndex);$taskRow[$taskColumns[$taskIndex]]=if($taskValue -is [string]){$taskValue}else{ConvertTo-QLabelText $taskValue}
    }
    $taskRows.Add($taskRow)
   }
   $taskReader.Dispose();$taskReader=$null;$taskCommand.Dispose();$taskCommand=$null
   $taskTables+=@(@{name=$taskDisplayName;columns=$taskColumns;rows=$taskRows.ToArray()})
  }
  if(!$taskTables.Count){throw 'No tables'}
  $taskResult=@($taskTables)
 }else{throw 'Invalid operation'}
 $taskResponse=@{ok=$true;data=$taskResult}
 if($taskExcel){$taskResponse.excel=$taskExcel}
 $taskResponse | ConvertTo-Json -Depth 12 -Compress
}catch{
 # Never serialize exception text: some drivers include passwords/connection strings.
 if($taskFailureCode -eq 'DATABASE_PROVIDER_FAILED'){try{$taskCause=Get-QLabelFailureCode $_ -Opening:$taskOpening;if($taskCause){$taskFailureCode=$taskCause}}catch{}}
 @{ok=$false;error=$taskFailureCode}|ConvertTo-Json -Compress
}finally{
 if($taskReader){$taskReader.Dispose()};if($taskCommand){$taskCommand.Dispose()};if($taskQuotes){$taskQuotes.Dispose()};if($taskConnection){$taskConnection.Dispose()}
}
