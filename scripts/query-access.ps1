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
try {
  Add-Type -AssemblyName System.Data
  foreach($taskProvider in @('Microsoft.ACE.OLEDB.16.0','Microsoft.ACE.OLEDB.12.0')) {
    try {
      $taskBuilder=New-Object System.Data.OleDb.OleDbConnectionStringBuilder
      $taskBuilder.Provider=$taskProvider
      $taskBuilder['Data Source']=$DatabasePath
      $taskBuilder['Mode']='Read'
      $taskConnection=New-Object -TypeName System.Data.OleDb.OleDbConnection -ArgumentList $taskBuilder.ConnectionString
      $taskConnection.Open()
      break
    } catch {
      $taskLastError=$_.Exception.Message
      if($taskConnection){$taskConnection.Dispose();$taskConnection=$null}
    }
  }
  if(!$taskConnection){throw ('Could not open Access database. Install the Microsoft Access Database Engine (64 bit) and verify the database is not password protected. '+$taskLastError)}
  $taskSchema=$taskConnection.GetSchema('Tables')
  $taskNames=@($taskSchema.Rows | Where-Object { $_.TABLE_TYPE -eq 'TABLE' } | ForEach-Object { [string]$_.TABLE_NAME })
  if($Operation -eq 'schema') {
    $taskData=@($taskNames | ForEach-Object { @{name=$_;schema=$null;catalog=$null;kind='table'} })
  } else {
    if(!$TableName -or !($taskNames -ccontains $TableName)){throw 'The selected Access table no longer exists.'}
    if($Operation -eq 'preview' -and ($Limit -lt 1 -or $Limit -gt 50)){throw 'Preview limit must be between 1 and 50.'}
    $taskTop=if($Operation -eq 'describe'){1}elseif($Operation -eq 'preview'){$Limit+1}else{10001}
    $taskCommand=$taskConnection.CreateCommand()
    $taskCommand.CommandText='SELECT TOP '+$taskTop+' * FROM ['+$TableName.Replace(']',']]')+']'
    $taskReader=$taskCommand.ExecuteReader()
    $taskColumns=@();for($i=0;$i -lt $taskReader.FieldCount;$i++){$taskColumns+=@($taskReader.GetName($i))}
    if($Operation -eq 'describe'){$taskData=@{columns=$taskColumns}}
    else {
      $taskRows=@();$taskHasMore=$false
      while($taskReader.Read()) {
        if($Operation -eq 'preview' -and $taskRows.Count -ge $Limit){$taskHasMore=$true;break}
        if($Operation -eq 'read' -and $taskRows.Count -ge 10000){throw 'Import up to 10,000 records per table.'}
        $taskRecord=[ordered]@{}
        for($i=0;$i -lt $taskReader.FieldCount;$i++){
          $value=$taskReader.GetValue($i)
          $taskRecord[$taskColumns[$i]]=if($value -is [DBNull]){''}elseif($value -is [DateTime]){$value.ToString('o')}else{[Convert]::ToString($value,[Globalization.CultureInfo]::InvariantCulture)}
        }
        $taskRows+=@($taskRecord)
      }
      $taskData=@{columns=$taskColumns;rows=$taskRows;complete=(!$taskHasMore);hasMore=$taskHasMore}
    }
  }
  @{ok=$true;data=$taskData}|ConvertTo-Json -Depth 20 -Compress
} catch {
  @{ok=$false;error=$_.Exception.Message}|ConvertTo-Json -Depth 20 -Compress
  exit 1
} finally {
  if($taskReader){$taskReader.Close();$taskReader.Dispose()}
  if($taskCommand){$taskCommand.Dispose()}
  if($taskConnection){$taskConnection.Close();$taskConnection.Dispose()}
}
