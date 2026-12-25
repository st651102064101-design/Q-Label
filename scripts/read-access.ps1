param([Parameter(Mandatory=$true)][string]$DatabasePath)
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false)
$taskMissing=$false
$taskOpened=$false
$taskState=''
$taskCode=''
try {
  Add-Type -AssemblyName System.Data
  . (Join-Path $PSScriptRoot 'database-windows-connection.ps1')
  $taskConnection=$null
  $taskMissing=$true
  # A provider that is not installed gives no OleDbException. The first installed one tells what is wrong with the file.
  foreach($taskProvider in @('Microsoft.ACE.OLEDB.16.0','Microsoft.ACE.OLEDB.12.0')) {
    try { $taskBuilder=New-Object System.Data.OleDb.OleDbConnectionStringBuilder; $taskBuilder.Provider=$taskProvider; $taskBuilder['Data Source']=$DatabasePath;$taskBuilder['Mode']='Read';  $taskConnection=New-Object -TypeName System.Data.OleDb.OleDbConnection -ArgumentList $taskBuilder.ConnectionString; $taskConnection.Open(); $taskMissing=$false; break } catch { $taskFault=$_.Exception.GetBaseException(); if($taskMissing){$taskLastError=$taskFault.Message}; if($taskMissing -and $taskFault -is [System.Data.OleDb.OleDbException]){$taskMissing=$false;if($taskFault.Errors.Count){$taskState=$taskFault.Errors[0].SQLState}}; if($taskConnection){$taskConnection.Dispose();$taskConnection=$null} }
  }
  if(!$taskConnection){throw ('Could not open Access database. '+$taskLastError)}
  $taskOpened=$true
  $taskSchema=$taskConnection.GetSchema('Tables')
  $taskTables=@()
  foreach($taskTable in $taskSchema.Rows){
    if($taskTable.TABLE_TYPE -ne 'TABLE'){continue}
    $taskName=[string]$taskTable.TABLE_NAME
    $taskCommand=$taskConnection.CreateCommand();$taskCommand.CommandText='SELECT * FROM ['+$taskName.Replace(']',']]')+']'
    $taskReader=$taskCommand.ExecuteReader();$taskColumns=@();for($taskIndex=0;$taskIndex -lt $taskReader.FieldCount;$taskIndex++){$taskColumns+=@($taskReader.GetName($taskIndex))}
    # .NET cannot read a Date/Time Extended field: its time is asked for as a number, 20260102134509.
    $taskTimes=@(for($taskIndex=0;$taskIndex -lt $taskReader.FieldCount;$taskIndex++){$taskReader.GetDataTypeName($taskIndex) -eq 'DBTYPE_DBTIMESTAMP'})
    if($taskTimes -contains $true){
      $taskFields=for($taskIndex=0;$taskIndex -lt $taskColumns.Count;$taskIndex++){if($taskTimes[$taskIndex]){'Year({0})*1E10+Month({0})*1E8+Day({0})*1E6+Hour({0})*10000.0+Minute({0})*100+Second({0})' -f ('['+$taskColumns[$taskIndex]+']')}else{'['+$taskColumns[$taskIndex]+']'}}
      $taskReader.Close();$taskStar=$taskCommand.CommandText.IndexOf('*')
      $taskCommand.CommandText=$taskCommand.CommandText.Remove($taskStar,1).Insert($taskStar,$taskFields -join ',')
      $taskReader=$taskCommand.ExecuteReader()
    }
    $taskRows=New-Object 'System.Collections.Generic.List[object]'
    while($taskReader.Read()){
      $taskRecord=[ordered]@{}
      for($taskIndex=0;$taskIndex -lt $taskReader.FieldCount;$taskIndex++){
        $taskValue=$taskReader.GetValue($taskIndex)
        if($taskTimes[$taskIndex] -and $taskValue -isnot [DBNull]){$taskValue=[DateTime]::ParseExact(([decimal]$taskValue).ToString('00000000000000'),'yyyyMMddHHmmss',[Globalization.CultureInfo]::InvariantCulture)}
        $taskRecord[$taskColumns[$taskIndex]]=if($taskValue -is [DBNull] -or $taskValue -is [byte[]]){''}elseif($taskValue -is [DateTime]){ConvertTo-QLabelText $taskValue}else{[Convert]::ToString($taskValue,[Globalization.CultureInfo]::InvariantCulture)}
      }
      $taskRows.Add($taskRecord)
    }
    $taskReader.Close();$taskCommand.Dispose()
    $taskTables+=@(@{name=$taskName;columns=$taskColumns;rows=$taskRows.ToArray()})
  }
  $taskConnection.Close();$taskConnection.Dispose()
  @{ok=$true;tables=$taskTables}|ConvertTo-Json -Depth 20 -Compress
} catch { $taskFault=$_.Exception.GetBaseException(); if($taskFault -is [System.Data.OleDb.OleDbException] -and $taskFault.Errors.Count){$taskState=$taskFault.Errors[0].SQLState}; @{ok=$false;error=$taskFault.Message;missing=$taskMissing;opened=$taskOpened;state=$taskState;code=$taskCode}|ConvertTo-Json -Compress;exit 1 }
