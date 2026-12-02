'use strict';
const fs=require('node:fs'),path=require('node:path');
const MAX_ROWS=10000,MAX_TABLES=64;
let sqlPromise=null;
function loadEngine(){
  if(!sqlPromise){
    const initSqlJs=require('sql.js');
    const dist=path.dirname(require.resolve('sql.js'));
    sqlPromise=initSqlJs({wasmBinary:fs.readFileSync(path.join(dist,'sql-wasm.wasm'))}).catch(error=>{sqlPromise=null;throw error;});
  }
  return sqlPromise;
}
function cell(value){
  if(value===null||value===undefined)return '';
  if(value instanceof Uint8Array)return '';
  return String(value);
}
const quote=name=>'"'+String(name).replace(/"/g,'""')+'"';
// Reads every table and view of a SQLite file (read-only, in memory). No driver or install needed.
async function readSqlite(bytes,walBytes){
  let data=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);
  if(data.length<100||Buffer.from(data.subarray(0,16)).toString('latin1')!=='SQLite format 3\0')throw Error('This is not a SQLite database file, or it is encrypted (SQLCipher is not supported).');
  if(walBytes&&walBytes.length)data=require('./sqlite-wal').applyWal(data,walBytes instanceof Uint8Array?walBytes:new Uint8Array(walBytes)).bytes;
  const SQL=await loadEngine();
  let db;
  try{db=new SQL.Database(data);}catch(error){throw Error('Cannot open this SQLite database.');}
  try{
    let names;
    try{
      const list=db.exec("SELECT name FROM sqlite_master WHERE type IN ('table','view') AND substr(name,1,7)<>'sqlite_' ORDER BY name");
      names=list.length?list[0].values.map(row=>String(row[0])):[];
    }catch(error){throw Error('Cannot read this SQLite database. It may be encrypted or damaged. ('+error.message+')');}
    if(!names.length)throw Error('This SQLite database has no tables.');
    if(names.length>MAX_TABLES)throw Error('Too many tables.');
    return names.map(name=>{
      const statement=db.prepare('SELECT * FROM '+quote(name));
      try{
        const columns=statement.getColumnNames(),rows=[];
        while(statement.step()){
          if(rows.length>=MAX_ROWS)throw Error('Import up to 10,000 records per table.');
          const values=statement.get();
          rows.push(Object.fromEntries(columns.map((column,index)=>[column,cell(values[index])])));
        }
        return {name,columns,rows};
      }finally{statement.free();}
    });
  }finally{db.close();}
}
module.exports={readSqlite};
