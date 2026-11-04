$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false)
[Console]::InputEncoding=[System.Text.UTF8Encoding]::new($false)
$taskConnection=$null;$taskReader=$null;$taskCommand=$null;$taskQuotes=$null;$taskFailureCode='DATABASE_PROVIDER_FAILED'
function Stop-TaskDatabase($Code){$script:taskFailureCode=$Code;throw $Code}
function Get-TaskMetadataPart($Row,$Names){
 foreach($taskColumn in $Names){if($Row.Table.Columns.Contains($taskColumn) -and $Row[$taskColumn] -ne [DBNull]::Value){return [string]$Row[$taskColumn]}}
 return $null
}
function Get-TaskDatabaseTables {
 $taskSchema=$taskConnection.GetSchema('Tables');$taskTables=New-Object 'System.Collections.Generic.List[object]';$taskMetadataBytes=0
 foreach($taskRow in $taskSchema.Rows){
  $taskKind=[string]$taskRow.TABLE_TYPE;if($taskKind -notin @('TABLE','VIEW','BASE TABLE')){continue}
  if($taskTables.Count -ge 10000){Stop-TaskDatabase 'INVALID_SCHEMA'}
  $taskName=Get-TaskMetadataPart $taskRow @('TABLE_NAME')
  $taskSchemaName=Get-TaskMetadataPart $taskRow @('TABLE_SCHEMA','TABLE_SCHEM')
  $taskCatalog=Get-TaskMetadataPart $taskRow @('TABLE_CATALOG','TABLE_CAT')
  foreach($taskPart in @($taskName,$taskSchemaName,$taskCatalog)){if($taskPart -and ($taskPart.Length -gt 4096 -or $taskPart.Contains([char]0))){Stop-TaskDatabase 'INVALID_SCHEMA'}}
  if(!$taskName){Stop-TaskDatabase 'INVALID_SCHEMA'}
  $taskItem=@{name=$taskName;schema=$taskSchemaName;catalog=$taskCatalog;kind=$(if($taskKind -eq 'VIEW'){'view'}else{'table'})}
  $taskMetadataBytes+=[Text.Encoding]::UTF8.GetByteCount((ConvertTo-Json -InputObject $taskItem -Depth 4 -Compress))
  if($taskMetadataBytes -gt 33554432){Stop-TaskDatabase 'SNAPSHOT_BYTE_LIMIT'}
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
 $taskSqlFamily=$taskDriver -match 'msodbcsql|sqlsrv|sqlncli|SQLOLEDB|MSOLEDBSQL'
 $taskMySqlFamily=$taskDriver -match 'myodbc|maodbc'
 $taskCanQualifyCatalog=$taskSqlFamily -or $taskMySqlFamily
 if(!$taskCanQualifyCatalog){
  $taskConflicts=@($Tables | Where-Object {$_.name -ceq $Table.name -and [string]$_.schema -ceq [string]$Table.schema -and [string]$_.catalog -cne [string]$Table.catalog})
  if($taskConflicts.Count){Stop-TaskDatabase 'INVALID_SCHEMA'}
 }
 $taskParts=New-Object 'System.Collections.Generic.List[string]'
 if($taskCanQualifyCatalog -and $Table.catalog){$taskParts.Add($taskQuotes.QuoteIdentifier([string]$Table.catalog,$taskConnection))}
 if($Table.schema){$taskParts.Add($taskQuotes.QuoteIdentifier([string]$Table.schema,$taskConnection))}
 $taskParts.Add($taskQuotes.QuoteIdentifier([string]$Table.name,$taskConnection))
 return $taskParts -join '.'
}
try{
 Add-Type -AssemblyName System.Data
 . (Join-Path $PSScriptRoot 'database-windows-connection.ps1')
 $taskInput=[Console]::In.ReadToEnd() | ConvertFrom-Json
 if($taskInput.typeId -notin @('odbc','oledb') -or $taskInput.operation -notin @('test','schema','describe','preview','read')){Stop-TaskDatabase 'INVALID_SCHEMA'}
 $taskPair=New-QLabelWindowsConnection $taskInput.typeId $taskInput.config;$taskConnection=$taskPair.Connection;$taskQuotes=$taskPair.Quotes;$taskConnection.Open()
 if($taskInput.operation -eq 'test'){$taskResult=@{connected=$true}}
 else{
  $taskTables=@(Get-TaskDatabaseTables)
  if($taskInput.operation -eq 'schema'){$taskResult=@($taskTables)}
  else{
   $taskSelected=Resolve-TaskDatabaseTable $taskInput.selection $taskTables
   $taskIdentifier=Get-TaskQuotedTable $taskSelected $taskTables $taskInput.typeId
   $taskCommand=$taskConnection.CreateCommand();$taskCommand.CommandTimeout=20;$taskCommand.CommandText='SELECT * FROM '+$taskIdentifier
   if($taskInput.operation -eq 'describe'){$taskReader=$taskCommand.ExecuteReader([System.Data.CommandBehavior]::SchemaOnly)}else{$taskReader=$taskCommand.ExecuteReader()}
   $taskColumns=New-Object 'System.Collections.Generic.List[string]'
   for($taskIndex=0;$taskIndex -lt $taskReader.FieldCount;$taskIndex++){$taskColumns.Add($taskReader.GetName($taskIndex))}
   if($taskInput.operation -eq 'describe'){$taskResult=@{columns=@($taskColumns.ToArray())}}
   else{
    $taskPreview=$taskInput.operation -eq 'preview';$taskLimit=10000
    if($taskPreview){$taskLimit=[int]$taskInput.limit;if($taskLimit -lt 1 -or $taskLimit -gt 50){Stop-TaskDatabase 'PREVIEW_LIMIT'}}
    $taskRows=New-Object 'System.Collections.Generic.List[object]';$taskBytes=0;$taskHasMore=$false
    while($taskReader.Read()){
     if($taskRows.Count -ge $taskLimit){if($taskPreview){$taskHasMore=$true;break}else{Stop-TaskDatabase 'SNAPSHOT_ROW_LIMIT'}}
     $taskRecord=[ordered]@{}
     for($taskIndex=0;$taskIndex -lt $taskReader.FieldCount;$taskIndex++){
      $taskValue=$taskReader.GetValue($taskIndex)
      if($taskValue -eq [DBNull]::Value){$taskRecord[$taskColumns[$taskIndex]]=''}
      elseif($taskValue -is [byte[]]){$taskRecord[$taskColumns[$taskIndex]]=[Convert]::ToBase64String($taskValue)}
      elseif($taskValue -is [IFormattable]){$taskRecord[$taskColumns[$taskIndex]]=$taskValue.ToString($null,[Globalization.CultureInfo]::InvariantCulture)}
      else{$taskRecord[$taskColumns[$taskIndex]]=[string]$taskValue}
     }
     $taskBytes+=[Text.Encoding]::UTF8.GetByteCount((ConvertTo-Json -InputObject $taskRecord -Depth 6 -Compress))+1
     if($taskBytes -gt 33554432){Stop-TaskDatabase 'SNAPSHOT_BYTE_LIMIT'}
     $taskRows.Add($taskRecord)
    }
    $taskResult=@{columns=@($taskColumns.ToArray());rows=@($taskRows.ToArray());complete=(!$taskHasMore);hasMore=$taskHasMore}
   }
  }
 }
 @{ok=$true;data=$taskResult} | ConvertTo-Json -Depth 12 -Compress
}catch{
 @{ok=$false;error=$taskFailureCode} | ConvertTo-Json -Compress
}finally{
 if($taskReader){$taskReader.Dispose()};if($taskCommand){$taskCommand.Dispose()};if($taskQuotes){$taskQuotes.Dispose()};if($taskConnection){$taskConnection.Dispose()}
}
