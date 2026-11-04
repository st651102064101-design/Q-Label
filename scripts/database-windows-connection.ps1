function Get-SqlOdbcDriver($Drivers){
 foreach($Name in @('ODBC Driver 18 for SQL Server','ODBC Driver 17 for SQL Server','ODBC Driver 13 for SQL Server','SQL Server Native Client 11.0','SQL Server')){if($Drivers -contains $Name){return $Name}}
 return ($Drivers | Where-Object {$_ -match 'SQL Server'} | Select-Object -First 1)
}
function New-SqlOdbcBuilder($Config,$Drivers){
 $taskBuilder=New-Object System.Data.Odbc.OdbcConnectionStringBuilder
 $taskDriver=[string]$Config.driver;if(!$taskDriver){$taskDriver=Get-SqlOdbcDriver $Drivers};if(!$taskDriver){throw 'No SQL Server ODBC driver'}
 $taskBuilder['Driver']=$taskDriver;$taskBuilder['Server']=[string]$Config.server
 if($Config.database){$taskBuilder['Database']=[string]$Config.database}
 if($Config.integratedSecurity){$taskBuilder['Trusted_Connection']='yes'}else{if($Config.userName){$taskBuilder['UID']=[string]$Config.userName};if($Config.password){$taskBuilder['PWD']=[string]$Config.password}}
 if($null -ne $Config.encrypt){if([string]$Config.encrypt -notin @('driver-default','yes','no')){throw 'Invalid encryption setting'};if($Config.encrypt -ne 'driver-default'){$taskBuilder['Encrypt']=[string]$Config.encrypt}}
 if($null -ne $Config.trustServerCertificate){if($Config.trustServerCertificate -isnot [bool]){throw 'Invalid certificate setting'};$taskBuilder['TrustServerCertificate']=if($Config.trustServerCertificate){'yes'}else{'no'}}
 return $taskBuilder
}
function New-QLabelWindowsConnection($TypeId,$Config){
 $taskNewConnection=$null;$taskNewQuotes=$null
 try{
  if($TypeId -eq 'odbc'){
   $taskBuilder=New-Object System.Data.Odbc.OdbcConnectionStringBuilder
   if($Config.server){
    $taskDrivers=if($Config.driver){@([string]$Config.driver)}else{@(Get-OdbcDriver -Platform '64-bit' | ForEach-Object {[string]$_.Name})}
    $taskBuilder=New-SqlOdbcBuilder $Config $taskDrivers
   }else{
    if($Config.fileDsn){$taskBuilder['FILEDSN']=[string]$Config.fileDsn}else{$taskBuilder['DSN']=[string]$Config.dsn}
    if($Config.userName){$taskBuilder['UID']=[string]$Config.userName};if($Config.password){$taskBuilder['PWD']=[string]$Config.password}
   }
   $taskNewConnection=New-Object System.Data.Odbc.OdbcConnection;$taskNewQuotes=New-Object System.Data.Odbc.OdbcCommandBuilder
  }elseif($TypeId -eq 'oledb'){
   $taskBuilder=New-Object System.Data.OleDb.OleDbConnectionStringBuilder
   if($Config.udl){$taskBuilder['File Name']=[string]$Config.udl}else{
    $taskBuilder.Provider=[string]$Config.provider;$taskBuilder['Data Source']=[string]$Config.dataSource
    if($Config.database){$taskBuilder['Initial Catalog']=[string]$Config.database}
    if($Config.integratedSecurity){$taskBuilder['Integrated Security']='SSPI'}
    if($Config.userName){$taskBuilder['User ID']=[string]$Config.userName};if($Config.password){$taskBuilder['Password']=[string]$Config.password}
    if($Config.provider -match '^Microsoft\.ACE\.'){$taskBuilder['Mode']='Read'}
   }
   $taskNewConnection=New-Object System.Data.OleDb.OleDbConnection;$taskNewQuotes=New-Object System.Data.OleDb.OleDbCommandBuilder
  }else{throw 'Unsupported provider'}
  $taskNewConnection.ConnectionString=$taskBuilder.ConnectionString
  return @{Connection=$taskNewConnection;Quotes=$taskNewQuotes}
 }catch{if($taskNewQuotes){$taskNewQuotes.Dispose()};if($taskNewConnection){$taskNewConnection.Dispose()};throw}
}
