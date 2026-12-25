'use strict';
const {spawn}=require('node:child_process'),path=require('node:path');
const {DatabaseProviderError,isDatabaseProviderErrorCode}=require('./provider-error');
const validText=value=>typeof value==='string'&&value.length>0&&value.length<=4096&&!value.includes('\0');
function run(payload,{signal}={},bridge='windows-database.ps1'){
 if(process.platform!=='win32')return Promise.reject(Error('This database provider requires Windows.'));
 if(signal?.aborted)return Promise.reject(Error('Database request cancelled.'));
 return new Promise((resolve,reject)=>{
  const child=spawn(path.join(process.env.SystemRoot||'C:\\Windows','System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.join(__dirname,'../../scripts',bridge)],{windowsHide:true,stdio:['pipe','pipe','pipe']});
  const streamRows=bridge==='windows-database-metadata.ps1'&&payload.operation==='read';
  let output='',settled=false,reply;const rows=[];
  function receive(line){
   if(!line.trim())return;
   if(reply)throw Error();
   const frame=JSON.parse(line.trim());
   if(streamRows&&Array.isArray(frame.records)){
    if(frame.offset!==rows.length)throw Error();
    for(const row of frame.records)rows.push(row);
   }else reply=frame;
  }
  const finish=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);if(error)reject(error);else resolve(value);};
  let worker;
  const abort=()=>{child.kill();worker?.terminate();finish(Error('Database request cancelled.'));};
  const timer=setTimeout(()=>{child.kill();worker?.terminate();finish(new DatabaseProviderError('CONNECTION_TIMEOUT'));},streamRows||payload.operation==='read'?300000:60000);
  signal?.addEventListener('abort',abort,{once:true});
  child.on('error',()=>finish(Error('Could not start the Windows database provider.')));
  child.stdin.on('error',()=>{});
  child.stderr.on('data',()=>{}); // Driver diagnostics may contain credentials.
  child.stdout.setEncoding('utf8');
  child.stdout.on('data',chunk=>{
   if(settled)return;
   try{
    timer.refresh();
    let from=0,end;
    while((end=chunk.indexOf('\n',from))>=0){
     receive(output+chunk.slice(from,end));output='';from=end+1;
    }
    output+=chunk.slice(from);
   }catch{child.kill();finish(new DatabaseProviderError('INCOMPLETE_SNAPSHOT'));}
  });
  child.on('close',()=>{
   if(settled)return;
   try{
    receive(output);const result=reply;
    if(!result.ok){
     if(isDatabaseProviderErrorCode(result.error)){finish(new DatabaseProviderError(result.error));return;}
     throw Error();
    }
    if(streamRows&&!result.excel?.lookup){
     if(!Array.isArray(result.data?.rows)||result.total!==rows.length+result.data.rows.length){
      finish(new DatabaseProviderError('INCOMPLETE_SNAPSHOT'));return;
     }
     for(const row of result.data.rows)rows.push(row);
     result.data.rows=rows;
    }
    if(!result.excel){finish(null,result.data);return;}
    // Workbook parsing must not block Electron's main process.
    const {Worker}=require('node:worker_threads');
    worker=new Worker(require.resolve('./windows-excel'),{workerData:{
     kind:'windows-excel',excel:result.excel,data:result.data,operation:payload.operation,
     selection:payload.selection,previewLimit:payload.limit,legacyBatchViews:payload.config?.legacyBatchViews===true
    }});
    worker.once('message',reply=>finish(reply.error?new DatabaseProviderError(reply.error):null,reply.data));
    worker.once('error',()=>finish(new DatabaseProviderError('FILE_FORMAT')));
    worker.once('exit',()=>finish(new DatabaseProviderError('INCOMPLETE_SNAPSHOT')));
   }catch{finish(Error('Could not connect to or read this database. Check its driver and connection settings.'));}
  });
  // Configuration is sent over stdin, never through the process command line.
  child.stdin.end(JSON.stringify(streamRows?{...payload,streamRows}:payload));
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
