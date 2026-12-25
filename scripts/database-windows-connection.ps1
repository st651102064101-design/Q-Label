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
# One text for each value, whatever the driver, the region and the time zone of the PC: 2026-01-02, 2026-01-02 13:45:09, 13:45:09, 12.50, True.
function ConvertTo-QLabelText($Value){
 if($null -eq $Value -or $Value -is [DBNull]){return ''}
 $taskCulture=[Globalization.CultureInfo]::InvariantCulture
 if($Value -is [DateTime]){
  # Access keeps a time of day as the day 1899-12-30.
  if($Value.Date -eq [DateTime]::new(1899,12,30) -and $Value.TimeOfDay.Ticks){return $Value.ToString('HH:mm:ss',$taskCulture)}
  if($Value.TimeOfDay.Ticks -lt [TimeSpan]::TicksPerSecond){return $Value.ToString('yyyy-MM-dd',$taskCulture)}
  return $Value.ToString('yyyy-MM-dd HH:mm:ss',$taskCulture)
 }
 if($Value -is [DateTimeOffset]){return $Value.ToString('yyyy-MM-dd HH:mm:ss zzz',$taskCulture)}
 if($Value -is [TimeSpan]){return [TimeSpan]::new($Value.Ticks-$Value.Ticks%[TimeSpan]::TicksPerSecond).ToString('c',$taskCulture)}
 if($Value -is [byte[]]){return [Convert]::ToBase64String($Value)}
 if($Value -is [IFormattable]){return $Value.ToString($null,$taskCulture)}
 return [string]$Value
}
# Names the cause of a failure by the numbers of the driver. Its text never leaves the script: it can hold a password or a connection string.
function Get-QLabelFailureCode($Failure,[switch]$Opening){
 $taskProblem=if($Failure -is [Management.Automation.ErrorRecord]){$Failure.Exception}else{$Failure}
 $taskTypes=@{};$taskStates=@{};$taskNumbers=@{}
 for($taskDepth=0;$taskProblem -and $taskDepth -lt 8;$taskDepth++){
  $taskTypes[$taskProblem.GetType().Name]=$true
  foreach($taskItem in @($taskProblem.Errors)){
   if($null -eq $taskItem){continue}
   if($taskItem.SQLState){$taskStates[[string]$taskItem.SQLState]=$true}
   if($null -ne $taskItem.Number){$taskNumbers[[string]$taskItem.Number]=$true}elseif($null -ne $taskItem.NativeError){$taskNumbers[[string]$taskItem.NativeError]=$true}
  }
  if($taskProblem -is [ComponentModel.Win32Exception]){$taskNumbers[[string]$taskProblem.NativeErrorCode]=$true}
  $taskProblem=$taskProblem.InnerException
 }
 function Test-Any($Set,$Keys){foreach($taskKey in $Keys){if($Set.ContainsKey([string]$taskKey)){return $true}};return $false}
 # Access Database Engine: the number is in SQLState (OLE DB) or, negative, in the native error (ODBC).
 if((Test-Any $taskStates @('3031')) -or (Test-Any $taskNumbers @('-1905'))){return 'FILE_PASSWORD'}
 if((Test-Any $taskStates @('3028','3029')) -or (Test-Any $taskNumbers @('-1902','-1903'))){return 'LOGIN_FAILED'}
 if((Test-Any $taskStates @('3024','3044')) -or (Test-Any $taskNumbers @('-1811','-1023'))){return 'FILE_NOT_FOUND'}
 if((Test-Any $taskStates @('3045','3051','3356','3008')) -or (Test-Any $taskNumbers @('-1024','-1032','-1302'))){return 'FILE_IN_USE'}
 if((Test-Any $taskStates @('3343','3274','3049')) -or (Test-Any $taskNumbers @('-1028','-1206'))){return 'FILE_FORMAT'}
 # The old "SQL Server" driver calls a certificate that Windows does not trust an SSL security error, number 18.
 if((Test-Any $taskStates @('08001')) -and (Test-Any $taskNumbers @('18'))){return 'CERTIFICATE_NOT_TRUSTED'}
 # SQL Server, by its own error numbers.
 if((Test-Any $taskNumbers @('18456','18452','18470','18486','18487','18488')) -or (Test-Any $taskStates @('28000'))){return 'LOGIN_FAILED'}
 if(Test-Any $taskNumbers @('4060','911','40532')){return 'DATABASE_NOT_FOUND'}
 if(Test-Any $taskNumbers @('229','230','262','297','300','371','916')){return 'PERMISSION_DENIED'}
 if(Test-Any $taskNumbers @('-2146893019','-2146893022','-2146762487','-2146762481')){return 'CERTIFICATE_NOT_TRUSTED'}
 if(Test-Any $taskNumbers @('-2')){return 'CONNECTION_TIMEOUT'}
 if((Test-Any $taskStates @('IM002','IM003','IM014'))){return 'DRIVER_NOT_FOUND'}
 if((Test-Any $taskStates @('08001','08S01')) -or (Test-Any $taskNumbers @('2','53','258','10053','10054','10060','10061','11001','1326','-1','40'))){return 'SERVER_UNREACHABLE'}
 # The newer drivers add a time-out to a server that does not answer at all, so this comes last.
 if(Test-Any $taskStates @('HYT00','HYT01')){return 'CONNECTION_TIMEOUT'}
 # .NET itself refuses an OLE DB provider that is not registered (InvalidOperation) or not supported (Argument), before any driver is asked.
 if($Opening -and !$taskStates.Count -and !$taskNumbers.Count -and ($taskTypes.ContainsKey('InvalidOperationException') -or $taskTypes.ContainsKey('ArgumentException'))){return 'DRIVER_NOT_FOUND'}
 return $null
}
# "SQL Server", the driver that comes with Windows, has no Trust server certificate: it refuses every certificate that a server made itself.
# .NET has a client for the same servers that can trust it, so only this choice goes through that client. The connection stays encrypted.
function New-SqlServerConnection($Builder,$Config){
 if([string]$Builder['Driver'] -ne 'SQL Server' -or $Config.encrypt -ne 'yes' -or $Config.trustServerCertificate -ne $true){
  $taskOdbc=New-Object System.Data.Odbc.OdbcConnection;$taskOdbc.ConnectionString=$Builder.ConnectionString;return $taskOdbc
 }
 $taskClient=New-Object System.Data.SqlClient.SqlConnectionStringBuilder
 $taskClient['Data Source']=[string]$Config.server;if($Config.database){$taskClient['Initial Catalog']=[string]$Config.database}
 if($Config.integratedSecurity){$taskClient['Integrated Security']=$true}else{$taskClient['User ID']=[string]$Config.userName;$taskClient['Password']=[string]$Config.password}
 $taskClient['Encrypt']=$true;$taskClient['TrustServerCertificate']=$true;$taskClient['Pooling']=$false
 return New-Object System.Data.SqlClient.SqlConnection $taskClient.ConnectionString
}
# table, view, or nothing for an entry that is not the user's. The ODBC driver for Excel calls most worksheets (Products$) system tables.
function Get-QLabelTableKind($Connection,$Name,$Type){
 if($Type -in @('TABLE','BASE TABLE') -or ($Type -eq 'SYSTEM TABLE' -and [string]$Name -match "\$'?$" -and [string]$Connection.Driver -match '^(ACEODBC|ODBCJT32)')){return 'table'}
 if($Type -eq 'VIEW'){return 'view'}
}
# The ODBC and OLE DB builders ask the connection for its quotes, the one for SQL Server knows them.
# The drivers for Excel list the worksheet It's new as 'It''s new$', but their SQL wants its apostrophe once.
function Get-QLabelQuotedName($Quotes,$Name,$Connection){
 if($Quotes -is [System.Data.SqlClient.SqlCommandBuilder]){return $Quotes.QuoteIdentifier($Name)}
 if($Name -match "''.*\$" -and ([string]$Connection.Driver+[string]$Connection.Provider) -match '^(ACEODBC|ODBCJT32|Microsoft\.(ACE|Jet)\.)'){$Name=$Name.Replace("''","'")}
 return $Quotes.QuoteIdentifier($Name,$Connection)
}
# Where to ask for SQL Servers: on this PC, and everybody in each network that it is connected to.
function Get-QLabelBroadcastAddresses {
 [Net.IPAddress]::Loopback;[Net.IPAddress]::Broadcast
 foreach($taskCard in [Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()){
  if($taskCard.OperationalStatus -ne 'Up'){continue}
  foreach($taskItem in $taskCard.GetIPProperties().UnicastAddresses){
   if($taskItem.Address.AddressFamily -ne 'InterNetwork' -or !$taskItem.IPv4Mask -or [Net.IPAddress]::IsLoopback($taskItem.Address)){continue}
   $taskBytes=$taskItem.Address.GetAddressBytes();$taskMask=$taskItem.IPv4Mask.GetAddressBytes()
   for($taskIndex=0;$taskIndex -lt 4;$taskIndex++){$taskBytes[$taskIndex]=$taskBytes[$taskIndex] -bor (255-$taskMask[$taskIndex])}
   [Net.IPAddress]::new($taskBytes)
  }
 }
}
# Asks the SQL Server Browser of each PC for its instances (MS-SQLR): one byte goes out, every PC answers by itself, a second is enough.
# .NET does the same in SqlDataSourceEnumerator, but then waits for the old list of Windows networks: 15 seconds, and the window gives up after 3.
function Get-QLabelSqlServers($Addresses,$Port=1434,$Wait=1000){
 $taskFound=New-Object 'System.Collections.Generic.List[string]';$taskSocket=New-Object System.Net.Sockets.UdpClient
 try{
  $taskSocket.EnableBroadcast=$true
  foreach($taskAddress in $Addresses){try{[void]$taskSocket.Send([byte[]]@(2),1,(New-Object System.Net.IPEndPoint $taskAddress,$Port))}catch{}}
  $taskWatch=[Diagnostics.Stopwatch]::StartNew()
  while($taskWatch.ElapsedMilliseconds -lt $Wait -and $taskFound.Count -lt 1000){
   try{
    if(!$taskSocket.Available){Start-Sleep -Milliseconds 20;continue}
    $taskFrom=New-Object System.Net.IPEndPoint ([Net.IPAddress]::Any),0;$taskAnswer=$taskSocket.Receive([ref]$taskFrom)
   }catch{continue} # A PC without SQL Server may refuse. The others still answer.
   if($taskAnswer.Length -lt 4 -or $taskAnswer[0] -ne 5){continue}
   foreach($taskInstance in ([Text.Encoding]::Default.GetString($taskAnswer,3,$taskAnswer.Length-3) -split ';;')){
    $taskParts=$taskInstance -split ';';$taskNames=@{};for($taskIndex=0;$taskIndex+1 -lt $taskParts.Count;$taskIndex+=2){$taskNames[$taskParts[$taskIndex]]=$taskParts[$taskIndex+1]}
    if($taskNames.ServerName){$taskFound.Add($taskNames.ServerName+$(if($taskNames.InstanceName -and $taskNames.InstanceName -ne 'MSSQLSERVER'){'\'+$taskNames.InstanceName}))}
   }
  }
 }catch{}finally{$taskSocket.Close()}
 return $taskFound|Select-Object -Unique
}
# The Access engine exposes Date/Time Extended as an unreadable OLE DB
# timestamp or an unnamed 42-byte ODBC field. Ask Access for the components
# just as the direct Access reader does. Never apply this to Excel or SQL.
function Get-QLabelReadPlan($Command,$Reader,$Columns){
 $connection=$Command.Connection
 $access=($connection -is [System.Data.Odbc.OdbcConnection] -and $connection.Driver -match '^(ACEODBC|ODBCJT32)\.DLL$' -and $connection.Database -match '\.(accdb|mdb)$') -or
         ($connection -is [System.Data.OleDb.OleDbConnection] -and $connection.Provider -match '^Microsoft\.ACE\.' -and $connection.DataSource -match '\.(accdb|mdb)$')
 $special=@{}
 if($access){
  $schema=$Reader.GetSchemaTable()
  $projection=for($i=0;$i -lt $Reader.FieldCount;$i++){
   $name='['+$Columns[$i].Replace(']',']]')+']'
   $typeName=$Reader.GetDataTypeName($i)
   if($typeName -eq 'DBTYPE_DBTIMESTAMP' -or (!$typeName -and $Reader.GetFieldType($i) -eq [byte[]] -and $schema.Rows[$i].ColumnSize -eq 42)){
    $special[$i]='extended'
    'Year({0})*1E10+Month({0})*1E8+Day({0})*1E6+Hour({0})*10000.0+Minute({0})*100+Second({0})' -f $name
   }else{
    if($typeName -in 'CURRENCY','DBTYPE_CY'){$special[$i]='currency'}
    $name
   }
  }
  if($special.Values -contains 'extended'){
   $Reader.Dispose()
   $star=$Command.CommandText.IndexOf('*')
   $Command.CommandText=$Command.CommandText.Remove($star,1).Insert($star,$projection -join ',')
   $Reader=$Command.ExecuteReader()
  }
 }elseif($Reader -is [System.Data.SqlClient.SqlDataReader]){
  for($i=0;$i -lt $Reader.FieldCount;$i++){
   $typeName=$Reader.GetDataTypeName($i)
   if($typeName -in 'decimal','numeric'){$special[$i]='decimal'}
   elseif($typeName -match '(^|\.)(hierarchyid|geometry|geography)$'){$special[$i]='udt'}
  }
 }
 return @{Reader=$Reader;Special=$special}
}

function Get-QLabelSpecialText($Reader,$Index,$Type){
 if($Reader.IsDBNull($Index)){return ''}
 $culture=[Globalization.CultureInfo]::InvariantCulture
 if($Type -eq 'currency'){return ([decimal]$Reader.GetValue($Index)).ToString('0.00##',$culture)}
 if($Type -eq 'extended'){
  $stamp=([decimal]$Reader.GetValue($Index)).ToString('00000000000000',$culture)
  return ConvertTo-QLabelText ([DateTime]::ParseExact($stamp,'yyyyMMddHHmmss',$culture))
 }
 if($Type -eq 'decimal'){
  # SqlDecimal carries up to 38 digits. GetValue converts to the smaller CLR Decimal.
  return $Reader.GetSqlDecimal($Index).ToString().Replace([Globalization.CultureInfo]::CurrentCulture.NumberFormat.NumberDecimalSeparator,'.')
 }
 # Read SQL CLR values as bytes, like varbinary. This does not require a
 # SQL Server Types assembly, or loading any code supplied by the server.
 $stream=$Reader.GetStream($Index);$bytes=[IO.MemoryStream]::new()
 try{
  $chunk=New-Object byte[] 8192
  while(($n=$stream.Read($chunk,0,$chunk.Length)) -gt 0){
   $bytes.Write($chunk,0,$n)
  }
  return [Convert]::ToBase64String($bytes.ToArray())
 }finally{$stream.Dispose();$bytes.Dispose()}
}

# Only the opened Excel driver identifies the workbook. Never use a table name,
# a caller-provided catalog or a connection string as a file path.
function Get-QLabelExcelSource($Connection){
 if($Connection -is [System.Data.Odbc.OdbcConnection] -and $Connection.Driver -match '^(ACEODBC|ODBCJT32)\.DLL$'){
  $taskPath=$Connection.Database
 }elseif($Connection -is [System.Data.OleDb.OleDbConnection] -and $Connection.Provider -match '^Microsoft\.(ACE|Jet)\.OLEDB\.'){
  $taskPath=$Connection.DataSource
 }else{return $null}
 if($taskPath -notmatch '\.xls[xmb]?$' -or ![IO.Path]::IsPathRooted($taskPath)){return $null}
 $taskFile=[IO.FileInfo]::new($taskPath)
 return @{file=$taskFile.FullName;size=$taskFile.Length;modified=([DateTimeOffset]$taskFile.LastWriteTimeUtc).ToUnixTimeMilliseconds()}
}

function New-QLabelWindowsConnection($TypeId,$Config){
 $taskNewConnection=$null;$taskNewQuotes=$null
 try{
  if($TypeId -eq 'odbc'){
   $taskBuilder=New-Object System.Data.Odbc.OdbcConnectionStringBuilder
   if($Config.server){
    $taskDrivers=if($Config.driver){@([string]$Config.driver)}else{@(Get-OdbcDriver -Platform '64-bit' | ForEach-Object {[string]$_.Name})}
    $taskBuilder=New-SqlOdbcBuilder $Config $taskDrivers;$taskNewConnection=New-SqlServerConnection $taskBuilder $Config
    if($taskNewConnection -is [System.Data.SqlClient.SqlConnection]){return @{Connection=$taskNewConnection;Quotes=(New-Object System.Data.SqlClient.SqlCommandBuilder)}}
   }else{
    if($Config.fileDsn){$taskBuilder['FILEDSN']=[string]$Config.fileDsn}else{$taskBuilder['DSN']=[string]$Config.dsn}
    if($Config.userName){$taskBuilder['UID']=[string]$Config.userName};if($Config.password){$taskBuilder['PWD']=[string]$Config.password}
   }
   if(!$taskNewConnection){$taskNewConnection=New-Object System.Data.Odbc.OdbcConnection};$taskNewQuotes=New-Object System.Data.Odbc.OdbcCommandBuilder
  }elseif($TypeId -eq 'oledb'){
   $taskBuilder=New-Object System.Data.OleDb.OleDbConnectionStringBuilder
   if($Config.udl){$taskBuilder['File Name']=[string]$Config.udl}else{
    $taskBuilder.Provider=[string]$Config.provider;$taskBuilder['Data Source']=[string]$Config.dataSource
    if($Config.database){$taskBuilder['Initial Catalog']=[string]$Config.database}
    if($Config.integratedSecurity){$taskBuilder['Integrated Security']='SSPI'}
    if($Config.userName){$taskBuilder['User ID']=[string]$Config.userName}
    $taskFileProvider=$Config.provider -match '^Microsoft\.(ACE|Jet)\.'
    # Password is the one of a user in a workgroup file. The password of the Access file itself, which is what people have, goes elsewhere.
    if($Config.password){$taskBuilder[$(if($taskFileProvider -and (!$Config.userName -or $Config.userName -eq 'Admin')){'Jet OLEDB:Database Password'}else{'Password'})]=[string]$Config.password}
    if($Config.provider -match '^Microsoft\.ACE\.'){$taskBuilder['Mode']='Read'}
    # A workbook is no Access file: the provider has to be told, and IMEX alone cannot prevent type inference.
    if($taskFileProvider -and $Config.dataSource -match '\.(xlsx|xlsm|xlsb|xls)$'){$taskBuilder['Extended Properties']=@{xlsx='Excel 12.0 Xml';xlsm='Excel 12.0 Macro';xlsb='Excel 12.0';xls='Excel 8.0'}[$Matches[1]]+';HDR=YES;IMEX=1'}
   }
   $taskNewConnection=New-Object System.Data.OleDb.OleDbConnection;$taskNewQuotes=New-Object System.Data.OleDb.OleDbCommandBuilder
  }else{throw 'Unsupported provider'}
  $taskNewConnection.ConnectionString=$taskBuilder.ConnectionString
  return @{Connection=$taskNewConnection;Quotes=$taskNewQuotes}
 }catch{if($taskNewQuotes){$taskNewQuotes.Dispose()};if($taskNewConnection){$taskNewConnection.Dispose()};throw}
}
