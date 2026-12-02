'use strict';
const {execFile}=require('node:child_process'),path=require('node:path');
function queryAccess(file,payload,{signal}={}){
 if(process.platform!=='win32')return Promise.reject(Error('Access requires Windows and the Access Database Engine.'));
 if(typeof file!=='string'||!/\.(mdb|accdb)$/i.test(file))return Promise.reject(Error('Choose an .mdb or .accdb file.'));
 if(!['schema','describe','preview','read'].includes(payload.operation))return Promise.reject(Error('Unsupported Access operation.'));
 const args=['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.join(__dirname,'../../scripts/query-access.ps1'),'-DatabasePath',path.resolve(file),'-Operation',payload.operation];
 if(payload.operation!=='schema')args.push('-TableName',payload.selection?.name||'');
 if(payload.operation==='preview')args.push('-Limit',String(payload.limit));
 return new Promise((resolve,reject)=>execFile(path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),args,{windowsHide:true,timeout:60000,maxBuffer:30*1024*1024,encoding:'utf8',signal},(error,stdout)=>{
  try{const result=JSON.parse(stdout.trim());if(!result.ok)throw Error(result.error);if(error)throw error;resolve(result.data);}
  catch(parseError){reject(Error(error?.killed?'Access import timed out.':error?.name==='AbortError'?'Access request cancelled.':parseError.message));}
 }));
}
module.exports={queryAccess};
