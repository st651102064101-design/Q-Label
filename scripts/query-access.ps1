param(
  [Parameter(Mandatory=$true)][string]$DatabasePath,
  [Parameter(Mandatory=$true)][ValidateSet('schema','describe','preview','read')][string]$Operation,
  [string]$TableName,
  [int]$Limit=50
)
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false)
$taskConnection=$null
$taskCommand=$null
$taskReader=$null
$taskMissing=$false
$taskOpened=$false
$taskState=''
$taskCode=''
try {
  Add-Type -AssemblyName System.Data
  . (Join-Path $PSScriptRoot 'database-windows-connection.ps1')
  $taskMissing=$true
  foreach($taskProvider in @('Microsoft.ACE.OLEDB.16.0','Microsoft.ACE.OLEDB.12.0')) {
    try {
      $taskBuilder=New-Object System.Data.OleDb.OleDbConnectionStringBuilder
      $taskBuilder.Provider=$taskProvider
      $taskBuilder['Data Source']=$DatabasePath
      $taskBuilder['Mode']='Read'
      $taskConnection=New-Object -TypeName System.Data.OleDb.OleDbConnection -ArgumentList $taskBuilder.ConnectionString
      $taskConnection.Open()
      $taskMissing=$false
      break
    } catch {
      # A provider that is not installed gives no OleDbException. The first installed one tells what is wrong with the file.
      $taskFault=$_.Exception.GetBaseException()
      if($taskMissing){$taskLastError=$taskFault.Message}
      if($taskMissing -and $taskFault -is [System.Data.OleDb.OleDbException]){$taskMissing=$false;if($taskFault.Errors.Count){$taskState=$taskFault.Errors[0].SQLState}}
      if($taskConnection){$taskConnection.Dispose();$taskConnection=$null}
    }
  }
  if(!$taskConnection){throw ('Could not open Access database. '+$taskLastError)}
  $taskOpened=$true
  $taskSchema=$taskConnection.GetSchema('Tables')
  $taskNames=@($taskSchema.Rows | Where-Object { $_.TABLE_TYPE -eq 'TABLE' } | ForEach-Object { [string]$_.TABLE_NAME })
  if($Operation -eq 'schema') {
    $taskData=@($taskNames | ForEach-Object { @{name=$_;schema=$null;catalog=$null;kind='table'} })
  } else {
    if(!$TableName -or !($taskNames -ccontains $TableName)){$taskCode='INVALID_TABLE_SELECTION';throw 'The selected Access table no longer exists.'}
    if($Operation -eq 'preview' -and ($Limit -lt 1 -or $Limit -gt 50)){throw 'Preview limit must be between 1 and 50.'}
    $taskTop=if($Operation -eq 'describe'){1}elseif($Operation -eq 'preview'){$Limit+1}else{$null}
    $taskCommand=$taskConnection.CreateCommand()
    $taskCommand.CommandText='SELECT '+$(if($taskTop){'TOP '+$taskTop+' '})+'* FROM ['+$TableName.Replace(']',']]')+']'
    $taskReader=$taskCommand.ExecuteReader()
    $taskColumns=@();for($i=0;$i -lt $taskReader.FieldCount;$i++){$taskColumns+=@($taskReader.GetName($i))}
    # .NET cannot read a Date/Time Extended field: its time is asked for as a number, 20260102134509.
    $taskTimes=@(for($i=0;$i -lt $taskReader.FieldCount;$i++){$taskReader.GetDataTypeName($i) -eq 'DBTYPE_DBTIMESTAMP'})
    if($taskTimes -contains $true -and $Operation -ne 'describe'){
      $taskFields=for($i=0;$i -lt $taskColumns.Count;$i++){if($taskTimes[$i]){'Year({0})*1E10+Month({0})*1E8+Day({0})*1E6+Hour({0})*10000.0+Minute({0})*100+Second({0})' -f ('['+$taskColumns[$i]+']')}else{'['+$taskColumns[$i]+']'}}
      $taskReader.Close();$taskStar=$taskCommand.CommandText.IndexOf('*')
      $taskCommand.CommandText=$taskCommand.CommandText.Remove($taskStar,1).Insert($taskStar,$taskFields -join ',')
      $taskReader=$taskCommand.ExecuteReader()
    }
    if($Operation -eq 'describe'){$taskData=@{columns=$taskColumns}}
    else {
      $taskRows=New-Object 'System.Collections.Generic.List[object]';$taskHasMore=$false
      while($taskReader.Read()) {
        if($Operation -eq 'preview' -and $taskRows.Count -ge $Limit){$taskHasMore=$true;break}
        $taskRecord=[ordered]@{}
        for($i=0;$i -lt $taskReader.FieldCount;$i++){
          $value=$taskReader.GetValue($i)
          if($taskTimes[$i] -and $value -isnot [DBNull]){$value=[DateTime]::ParseExact(([decimal]$value).ToString('00000000000000'),'yyyyMMddHHmmss',[Globalization.CultureInfo]::InvariantCulture)}
          $taskRecord[$taskColumns[$i]]=if($value -is [DBNull] -or $value -is [byte[]]){''}elseif($value -is [DateTime]){ConvertTo-QLabelText $value}else{[Convert]::ToString($value,[Globalization.CultureInfo]::InvariantCulture)}
        }
        $taskRows.Add($taskRecord)
      }
      $taskData=@{columns=$taskColumns;rows=$taskRows.ToArray();complete=(!$taskHasMore);hasMore=$taskHasMore}
    }
  }
  @{ok=$true;data=$taskData}|ConvertTo-Json -Depth 20 -Compress
} catch {
  $taskFault=$_.Exception.GetBaseException()
  if($taskFault -is [System.Data.OleDb.OleDbException] -and $taskFault.Errors.Count){$taskState=$taskFault.Errors[0].SQLState}
  @{ok=$false;error=$taskFault.Message;missing=$taskMissing;opened=$taskOpened;state=$taskState;code=$taskCode}|ConvertTo-Json -Depth 20 -Compress
  exit 1
} finally {
  if($taskReader){$taskReader.Close();$taskReader.Dispose()}
  if($taskCommand){$taskCommand.Dispose()}
  if($taskConnection){$taskConnection.Close();$taskConnection.Dispose()}
}
