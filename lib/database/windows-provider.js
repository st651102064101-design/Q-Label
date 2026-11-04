'use strict';
const {spawn}=require('node:child_process'),path=require('node:path');
const {DatabaseProviderError,isDatabaseProviderErrorCode}=require('./provider-error');
const validText=value=>typeof value==='string'&&value.length>0&&value.length<=4096&&!value.includes('\0');
function run(payload,{signal}={},bridge='windows-database.ps1'){
 if(process.platform!=='win32')return Promise.reject(Error('This database provider requires Windows.'));
 if(signal?.aborted)return Promise.reject(Error('Database request cancelled.'));
 return new Promise((resolve,reject)=>{
  const child=spawn(path.join(process.env.SystemRoot||'C:\\Windows','System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.join(__dirname,'../../scripts',bridge)],{windowsHide:true,stdio:['pipe','pipe','pipe']});
  let output='',bytes=0,settled=false;
  const finish=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);if(error)reject(error);else resolve(value);};
  const abort=()=>{child.kill();finish(Error('Database request cancelled.'));};
  const timer=setTimeout(()=>{child.kill();finish(Error('Database request timed out.'));},60000);
  signal?.addEventListener('abort',abort,{once:true});
  child.on('error',()=>finish(Error('Could not start the Windows database provider.')));
  child.stdin.on('error',()=>{});
  child.stderr.on('data',()=>{}); // Driver diagnostics may contain credentials.
  child.stdout.setEncoding('utf8');child.stdout.on('data',chunk=>{bytes+=Buffer.byteLength(chunk);if(bytes>32*1024*1024){child.kill();finish(Error('Database results exceed the supported size.'));}else output+=chunk;});
  child.on('close',()=>{if(settled)return;try{const result=JSON.parse(output.trim().replace(/^\uFEFF/,''));if(!result.ok){if(isDatabaseProviderErrorCode(result.error)){finish(new DatabaseProviderError(result.error));return;}throw Error();}finish(null,result.data);}catch{finish(Error('Could not connect to or read this database. Check its driver and connection settings.'));}});
  // Configuration is sent over stdin, never through the process command line.
  child.stdin.end(JSON.stringify(payload));
 });
}
async function inspectWindowsProviders(typeId,options){
 if(!['odbc','oledb'].includes(typeId))throw Error('Unknown Windows database provider.');
 return run({operation:'detect',typeId},options);
}
async function discoverWindowsServers(options){return run({operation:'servers',typeId:'odbc'},options);}
async function queryWindowsDatabase(payload,options){
 return run(payload,options);
}
function validateWindowsConfig(typeId,config){
 if(!['odbc','oledb'].includes(typeId))throw Error('Unknown Windows database provider.');
 if(!config||typeof config!=='object'||Array.isArray(config))throw Error('Database connection settings are invalid.');
 if(config.encrypt!=null&&!['driver-default','yes','no'].includes(config.encrypt))throw Error('Choose a valid database encryption setting.');
 for(const name of ['integratedSecurity','trustServerCertificate'])if(config[name]!=null&&typeof config[name]!=='boolean')throw Error('Database connection settings are invalid.');
 if(typeId==='odbc'&&validText(config.server)){
  if(!validText(config.database))throw Error('Select or enter a database name.');
  if(!config.integratedSecurity&&!validText(config.userName))throw Error('Enter a database user name.');
 }else if(typeId==='odbc'&&!validText(config.dsn)&&!validText(config.fileDsn))throw Error('Select a DSN or File DSN.');
 if(typeId==='oledb'&&!config.udl&&(!validText(config.provider)||!/^[A-Za-z0-9_.-]{1,180}$/.test(config.provider)))throw Error('Choose an installed OLE DB provider.');
 if(typeId==='oledb'&&!config.udl&&!validText(config.dataSource))throw Error('Enter a database data source.');
 if(config.udl&&(!validText(config.udl)||!config.udl.toLowerCase().endsWith('.udl')))throw Error('Choose a UDL connection file.');
 for(const field of ['dsn','fileDsn','udl','provider','dataSource','database','server','driver','userName','password'])if(config[field]!=null&&(typeof config[field]!=='string'||config[field].length>4096||config[field].includes('\0')))throw Error('Database connection settings are invalid.');
}
async function readWindowsDatabase(typeId,config,options){validateWindowsConfig(typeId,config);return run({operation:'read',typeId,config},options);}
async function queryWindowsMetadata(payload,options){
 if(!payload||!['test','schema','describe','preview','read'].includes(payload.operation))throw new DatabaseProviderError('INVALID_SCHEMA');
 validateWindowsConfig(payload.typeId,payload.config);
 if(!['test','schema'].includes(payload.operation)&&(!payload.selection||typeof payload.selection!=='object'||Array.isArray(payload.selection)))throw new DatabaseProviderError('INVALID_TABLE_SELECTION');
 if(payload.operation==='preview'&&(!Number.isInteger(payload.limit)||payload.limit<1||payload.limit>50))throw new DatabaseProviderError('PREVIEW_LIMIT');
 return run({operation:payload.operation,typeId:payload.typeId,config:payload.config,selection:payload.selection,limit:payload.limit},options,'windows-database-metadata.ps1');
}
async function listSqlServerCatalog(config,options){
 if(!validText(config?.server))throw Error('Enter a server name.');
 validateWindowsConfig('odbc',{...config,database:config.database||'master'});
 return queryWindowsDatabase({operation:'databases',typeId:'odbc',config},options);
}
module.exports={validateWindowsConfig,inspectWindowsProviders,discoverWindowsServers,readWindowsDatabase,queryWindowsMetadata,listSqlServerCatalog,queryWindowsDatabase};
