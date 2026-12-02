'use strict';
const {execFile}=require('node:child_process'),fs=require('node:fs'),path=require('node:path');
const MAX_ROWS=10000;
function cell(value){
  if(value===null||value===undefined)return '';
  if(value instanceof Date)return require('./database-date-text').databaseDateText(value);
  if(Buffer.isBuffer(value))return '';
  return String(value);
}
// Built-in reader (no Access Database Engine required).
async function readWithMdbReader(file){
  const MDBReader=require('mdb-reader').default;
  const reader=new MDBReader(fs.readFileSync(file));
  return reader.getTableNames({normalTables:true,systemTables:false,linkedTables:false}).map(name=>{
    const table=reader.getTable(name),columns=table.getColumnNames(),data=table.getData();
    if(data.length>MAX_ROWS)throw Error('Import up to 10,000 records per table.');
    return {name,columns,rows:data.map(record=>Object.fromEntries(columns.map(column=>[column,cell(record[column])])))};
  });
}
// Fallback for files the built-in reader cannot open (needs the Access Database Engine on Windows).
function readWithAce(file){
  if(process.platform!=='win32')return Promise.reject(Error('Access requires Windows and the Access Database Engine.'));
  return new Promise((resolve,reject)=>execFile(path.join(process.env.SystemRoot||'C:\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.join(__dirname,'../scripts/read-access.ps1'),'-DatabasePath',path.resolve(file)],{windowsHide:true,timeout:60000,maxBuffer:30*1024*1024,encoding:'utf8'},(error,stdout)=>{try{const result=JSON.parse(stdout.trim());if(!result.ok)throw Error(result.error);resolve(result.tables);}catch(parseError){reject(Error(error?.killed?'Access import timed out.':parseError.message));}}));
}
async function readAccess(file){
  if(!/\.(mdb|accdb)$/i.test(file))throw Error('Choose an .mdb or .accdb file.');
  let builtInError;
  try{return await readWithMdbReader(path.resolve(file));}catch(error){builtInError=error;}
  if(/Import up to 10,000/.test(builtInError.message))throw builtInError;
  try{return await readWithAce(file);}
  catch(aceError){throw Error(`${builtInError.message||'Cannot read this Access file.'} (${aceError.message})`);}
}
module.exports={readAccess};
