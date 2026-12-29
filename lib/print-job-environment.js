'use strict';
// The Print Job Fields that only the computer knows: its name, the user, the version, the printer driver and port, the database.
const os=require('node:os'),path=require('node:path'),{execFile}=require('node:child_process');
const Job=require('../gui/print-job-fields');
let known=null,knownAt=0;
function windowsPrinters(){
  if(process.platform!=='win32')return Promise.resolve([]);
  if(known&&Date.now()-knownAt<60000)return known;
  knownAt=Date.now();
  const script='[Console]::OutputEncoding=[Text.Encoding]::UTF8; @(Get-CimInstance Win32_Printer | Select-Object Name,DriverName,PortName) | ConvertTo-Json -Compress';
  return known=new Promise(resolve=>execFile('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{timeout:20000,windowsHide:true},(error,stdout)=>{
    try{if(error)throw error;resolve([].concat(JSON.parse(String(stdout).trim()||'[]')).map(p=>({name:p.Name,driver:p.DriverName||'',port:p.PortName||''})));}
    catch(_){known=null;resolve([]);}
  }));
}
function userName(){try{return os.userInfo().username;}catch(_){return process.env.USERNAME||'';}}
async function jobEnvironment(document,context={},{printers=windowsPrinters}={}){
  const keyOf=({kind,config})=>{if(kind==='job')return config?.key;const legacy=kind==='legacy'&&[document.data_sources?.[config?.legacyName],config?.source].find(source=>source?.type==='job');return legacy?legacy.key:null;};
  const keys=new Set(Object.values(document.sourceDefinitions||{}).map(keyOf).filter(Boolean).map(Job.resolveJobKey));
  if(!keys.size)return null;
  const connection=document.database_connections?.find(c=>c.rows)||document.database_connection,fields={applicationVersion:String(require('../package.json').displayVersion),computerName:os.hostname(),userName:userName()};
  if(connection){
    const file=connection.fileName||connection.filePath||connection.file;if(file)fields.databaseFileName=path.win32.basename(String(file));
    fields.totalRecords=context.totalRecords??connection.rows?.length??0;
  }else if(context.totalRecords!=null)fields.totalRecords=context.totalRecords;
  if(keys.has('printerDriver')||keys.has('printerPort')){
    const name=require('./windows-printers').resolveWindowsPrinterQueueName(context.printer),printer=name&&(await printers()).find(p=>p.name===name);
    fields.printerDriver=printer?.driver||'';fields.printerPort=printer?.port||'';
  }
  return fields;
}
module.exports={jobEnvironment,windowsPrinters};
