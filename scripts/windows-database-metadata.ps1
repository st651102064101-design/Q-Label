$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false)
[Console]::InputEncoding=[System.Text.UTF8Encoding]::new($false)
$taskConnection=$null;$taskReader=$null;$taskCommand=$null;$taskQuotes=$null;$taskFailureCode='DATABASE_PROVIDER_FAILED';$taskOpening=$false
function Stop-TaskDatabase($Code){$script:taskFailureCode=$Code;throw $Code}
function Get-TaskMetadataPart($Row,$Names){
 foreach($taskColumn in $Names){if($Row.Table.Columns.Contains($taskColumn) -and $Row[$taskColumn] -ne [DBNull]::Value){return [string]$Row[$taskColumn]}}
 return $null
}
function Get-TaskDatabaseTables {
 $taskObjects=@($taskConnection.GetSchema('Tables').Rows);$taskTables=New-Object 'System.Collections.Generic.List[object]';$taskSeen=New-Object 'System.Collections.Generic.HashSet[string]';$taskViews=New-Object 'System.Collections.Generic.List[object]';$taskMetadataBytes=0
 # ODBC keeps views in a collection of their own, OLE DB lists them with the tables. A driver that cannot list views still lists its tables.
 if($taskInput.typeId -eq 'odbc'){try{$taskObjects+=@($taskConnection.GetSchema('Views').Rows)}catch{}}
 # Servers list their own views too, hundreds on SQL Server: these schemas hold nothing of the user.
 $taskServerSchemas=@('INFORMATION_SCHEMA');try{if($taskConnection.GetSchema('DataSourceInformation').Rows[0].DataSourceProductName -match 'SQL Server'){$taskServerSchemas+='sys'}}catch{}
 foreach($taskRow in $taskObjects){
  $taskName=Get-TaskMetadataPart $taskRow @('TABLE_NAME')
  $taskKind=Get-QLabelTableKind $taskConnection $taskName $taskRow.TABLE_TYPE;if(!$taskKind){continue}
  $taskSchemaName=Get-TaskMetadataPart $taskRow @('TABLE_SCHEMA','TABLE_SCHEM')
  $taskCatalog=Get-TaskMetadataPart $taskRow @('TABLE_CATALOG','TABLE_CAT')
  if($taskKind -eq 'view' -and $taskServerSchemas -contains $(if($taskSchemaName){$taskSchemaName}else{$taskCatalog})){continue} # A server without schemas has a catalog of that name.
  foreach($taskPart in @($taskName,$taskSchemaName,$taskCatalog)){if($taskPart -and ($taskPart.Length -gt 4096 -or $taskPart.Contains([char]0))){Stop-TaskDatabase 'INVALID_SCHEMA'}}
  if(!$taskName){Stop-TaskDatabase 'INVALID_SCHEMA'}
  $taskItem=@{name=$taskName;schema=$taskSchemaName;catalog=$taskCatalog;kind=$taskKind}
  if(!$taskSeen.Add("$taskCatalog`0$taskSchemaName`0$taskName`0$($taskItem.kind)")){continue}
  if($taskItem.kind -eq 'view'){$taskViews.Add($taskItem);continue}
  if($taskTables.Count -ge 10000){Stop-TaskDatabase 'INVALID_SCHEMA'}
  $taskMetadataBytes+=[Text.Encoding]::UTF8.GetByteCount((ConvertTo-Json -InputObject $taskItem -Depth 4 -Compress))
  if($taskMetadataBytes -gt 33554432){Stop-TaskDatabase 'SNAPSHOT_BYTE_LIMIT'}
  $taskTables.Add($taskItem)
 }
 # Views fill the room that the tables leave. Those that do not fit are not listed: with an error here the tables could not be used either.
 foreach($taskItem in $taskViews){
  if($taskTables.Count -ge 10000){break}
  $taskMetadataBytes+=[Text.Encoding]::UTF8.GetByteCount((ConvertTo-Json -InputObject $taskItem -Depth 4 -Compress))
  if($taskMetadataBytes -gt 33554432){break}
  $taskTables.Add($taskItem)
 }
 return $taskTables.ToArray()
}
function Resolve-TaskDatabaseTable($Selection,$Tables){
 if(!$Selection -or $Selection.name -isnot [string] -or !$Selection.name){Stop-TaskDatabase 'INVALID_TABLE_SELECTION'}
 $taskMatches=@($Tables | Where-Object {
  [string]::Equals([string]$_.name,[string]$Selection.name,[StringComparison]::Ordinal) -and
  [string]::Equals([string]$_.schema,[string]$Selection.schema,[StringComparison]::Ordinal) -and
  [string]::Equals([string]$_.catalog,[string]$Selection.catalog,[StringComparison]::Ordinal) -and
  [string]::Equals([string]$_.kind,[string]$Selection.kind,[StringComparison]::Ordinal)
 })
 if($taskMatches.Count -ne 1){Stop-TaskDatabase 'INVALID_TABLE_SELECTION'}
 return $taskMatches[0]
}
function Get-TaskQuotedTable($Table,$Tables,$TypeId){
 $taskDriver=if($TypeId -eq 'odbc'){[string]$taskConnection.Driver}else{[string]$taskConnection.Provider}
 $taskSqlFamily=$taskDriver -match 'msodbcsql|sqlsrv|sqlncli|SQLOLEDB|MSOLEDBSQL' -or $taskConnection -is [System.Data.SqlClient.SqlConnection]
 $taskMySqlFamily=$taskDriver -match 'myodbc|maodbc'
 $taskCanQualifyCatalog=$taskSqlFamily -or $taskMySqlFamily
 if(!$taskCanQualifyCatalog){
  $taskConflicts=@($Tables | Where-Object {$_.name -ceq $Table.name -and [string]$_.schema -ceq [string]$Table.schema -and [string]$_.catalog -cne [string]$Table.catalog})
  if($taskConflicts.Count){Stop-TaskDatabase 'INVALID_SCHEMA'}
 }
 $taskParts=New-Object 'System.Collections.Generic.List[string]'
 if($taskCanQualifyCatalog -and $Table.catalog){$taskParts.Add((Get-QLabelQuotedName $taskQuotes ([string]$Table.catalog) $taskConnection))}
 if($Table.schema){$taskParts.Add((Get-QLabelQuotedName $taskQuotes ([string]$Table.schema) $taskConnection))}
 $taskParts.Add((Get-QLabelQuotedName $taskQuotes ([string]$Table.name) $taskConnection))
 return $taskParts -join '.'
}
try{
 Add-Type -AssemblyName System.Data
 . (Join-Path $PSScriptRoot 'database-windows-connection.ps1')
 $taskInput=[Console]::In.ReadToEnd() | ConvertFrom-Json
 if($taskInput.typeId -notin @('odbc','oledb') -or $taskInput.operation -notin @('test','schema','describe','preview','read')){Stop-TaskDatabase 'INVALID_SCHEMA'}
 $taskOpening=$true;$taskPair=New-QLabelWindowsConnection $taskInput.typeId $taskInput.config;$taskConnection=$taskPair.Connection;$taskQuotes=$taskPair.Quotes;$taskConnection.Open();$taskOpening=$false
 if($taskInput.operation -eq 'test'){$taskResult=@{connected=$true}}
 else{
  $taskTables=@(Get-TaskDatabaseTables)
  $taskExcel=Get-QLabelExcelSource $taskConnection
  if($taskInput.operation -eq 'schema'){$taskResult=@($taskTables)}
  elseif($taskExcel -and $taskInput.selection.kind -eq 'view' -and !($taskTables | Where-Object {$_.name -ceq $taskInput.selection.name -and $_.kind -eq 'view'})){
   # Excel formula names are not listed by ACE. Node validates these against
   # the opened workbook. A requested name never becomes a SQL identifier.
   $taskExcel.lookup=$true;$taskResult=@($taskTables)
  }
  else{
   $taskSelected=Resolve-TaskDatabaseTable $taskInput.selection $taskTables
   $taskIdentifier=Get-TaskQuotedTable $taskSelected $taskTables $taskInput.typeId
   $taskCommand=$taskConnection.CreateCommand();$taskCommand.CommandTimeout=20;$taskCommand.CommandText='SELECT * FROM '+$taskIdentifier
   if($taskInput.operation -eq 'describe'){$taskReader=$taskCommand.ExecuteReader([System.Data.CommandBehavior]::SchemaOnly)}else{$taskReader=$taskCommand.ExecuteReader()}
   $taskColumns=New-Object 'System.Collections.Generic.List[string]'
   for($taskIndex=0;$taskIndex -lt $taskReader.FieldCount;$taskIndex++){$taskColumns.Add($taskReader.GetName($taskIndex))}
   if($taskInput.operation -eq 'describe'){$taskResult=@{columns=@($taskColumns.ToArray())}}
   else{
    $taskPlan=Get-QLabelReadPlan $taskCommand $taskReader $taskColumns;$taskReader=$taskPlan.Reader
    $taskPreview=$taskInput.operation -eq 'preview'
    if($taskPreview){$taskLimit=[int]$taskInput.limit;if($taskLimit -lt 1 -or $taskLimit -gt 50){Stop-TaskDatabase 'PREVIEW_LIMIT'}}
    $taskRows=New-Object 'System.Collections.Generic.List[object]';$taskSent=0;$taskHasMore=$false
    while($taskReader.Read()){
     if($taskPreview -and $taskRows.Count -ge $taskLimit){$taskHasMore=$true;break}
     $taskRecord=[ordered]@{}
     for($taskIndex=0;$taskIndex -lt $taskReader.FieldCount;$taskIndex++){
      if($taskPlan.Special.ContainsKey($taskIndex)){$taskRecord[$taskColumns[$taskIndex]]=Get-QLabelSpecialText $taskReader $taskIndex $taskPlan.Special[$taskIndex];continue}
      $taskValue=$taskReader.GetValue($taskIndex);$taskRecord[$taskColumns[$taskIndex]]=if($taskValue -is [string]){$taskValue}else{ConvertTo-QLabelText $taskValue}
     }
     $taskRows.Add($taskRecord)
     # Use ordered frames for a full read. The final response commits the
     # number of records sent, including a possible empty last frame.
     if($taskInput.streamRows -eq $true -and !$taskPreview -and $taskRows.Count -ge 256){
      @{offset=$taskSent;records=$taskRows.ToArray()} | ConvertTo-Json -Depth 12 -Compress
      $taskSent+=$taskRows.Count
      $taskRows.Clear()
     }
    }
    $taskResult=@{columns=@($taskColumns.ToArray());rows=@($taskRows.ToArray());complete=(!$taskHasMore);hasMore=$taskHasMore}
   }
  }
 }
 $taskResponse=@{ok=$true;data=$taskResult}
 if($taskInput.streamRows -eq $true -and $taskInput.operation -eq 'read' -and !$taskExcel.lookup){$taskResponse.total=$taskSent+$taskRows.Count}
 if($taskExcel -and ($taskInput.operation -ne 'describe' -or $taskExcel.lookup)){$taskResponse.excel=$taskExcel}
 $taskResponse | ConvertTo-Json -Depth 12 -Compress
}catch{
 if($taskFailureCode -eq 'DATABASE_PROVIDER_FAILED'){try{$taskCause=Get-QLabelFailureCode $_ -Opening:$taskOpening;if($taskCause){$taskFailureCode=$taskCause}}catch{}}
 @{ok=$false;error=$taskFailureCode} | ConvertTo-Json -Compress
}finally{
 if($taskReader){$taskReader.Dispose()};if($taskCommand){$taskCommand.Dispose()};if($taskQuotes){$taskQuotes.Dispose()};if($taskConnection){$taskConnection.Dispose()}
}
