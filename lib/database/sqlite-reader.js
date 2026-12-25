'use strict';
const fs=require('node:fs'),path=require('node:path');
const {DatabaseProviderError}=require('./provider-error');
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
// Opens a SQLite file (read-only, in memory). No driver or install needed. The rows of a table are read when they are asked for, and what is wrong with one table or view is told then.
async function openSqlite(bytes,walBytes){
  let data=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);
  if(data.length<100||Buffer.from(data.subarray(0,16)).toString('latin1')!=='SQLite format 3\0')throw Error('This is not a SQLite database file, or it is encrypted (SQLCipher is not supported).');
  if(walBytes&&walBytes.length)data=require('./sqlite-wal').applyWal(data,walBytes instanceof Uint8Array?walBytes:new Uint8Array(walBytes)).bytes;
  const SQL=await loadEngine();
  let db;
  try{db=new SQL.Database(data);}catch(error){throw Error('Cannot open this SQLite database.');}
  // Runs use(statement, its columns) for all records of a table or view.
  function query(name,use){
    let statement;
    try{
      statement=db.prepare('SELECT * FROM '+quote(name));const columns=statement.getColumnNames();
      if(columns.some(column=>!column)||new Set(columns).size!==columns.length)throw new DatabaseProviderError('DUPLICATE_COLUMNS');
      return use(statement,columns);
    }catch(error){
      if(error instanceof DatabaseProviderError)throw error;
      const module=/^no such module: (.+)$/.exec(error.message)?.[1];throw Error(module?`Cannot read "${name}": it needs the SQLite module ${module}, which Q-Label does not have.`:`Cannot read "${name}" in this SQLite database: ${error.message}`);
    }finally{statement?.free();}
  }
  function read(name,limit=Infinity){
    return query(name,(statement,columns)=>{
      const rows=[];
      while(statement.step()){
        if(rows.length>=limit)return {columns,rows,more:true};
        const values=statement.get(null,{useBigInt:true}); // a double holds about 15 digits, an SSCC has 18
        rows.push(Object.fromEntries(columns.map((column,index)=>[column,cell(values[index])])));
      }
      return {columns,rows,more:false};
    });
  }
  // Detect late errors in views before choosing the first usable source.
  const isUsable=name=>{try{return query(name,statement=>{while(statement.step()){}return true;});}catch{return false;}};
  try{
    let names;
    try{
      const list=db.exec("SELECT name FROM sqlite_master WHERE type IN ('table','view') AND substr(name,1,7)<>'sqlite_' ORDER BY name");
      names=(list.length?list[0].values.map(row=>String(row[0])):[]).filter(name=>name&&name.length<=4096);
    }catch(error){throw Error('Cannot read this SQLite database. It may be encrypted or damaged. ('+error.message+')');}
    if(!names.length)throw Error('This SQLite database has no tables.');
    return {names:require('../database-import').usableFirst(names,isUsable),describe:name=>query(name,(_statement,columns)=>columns),read,close(){db.close();}};
  }catch(error){db.close();throw error;}
}
// Reads all tables and views that can be read. An error only when there is none.
async function readSqlite(bytes,walBytes){
  const source=await openSqlite(bytes,walBytes),tables=[];let problem;
  try{
    for(const name of source.names)try{const {columns,rows,more}=source.read(name);if(more)throw new DatabaseProviderError('INCOMPLETE_SNAPSHOT');tables.push({name,columns,rows});}catch(error){problem??=error;}
  }finally{source.close();}
  if(!tables.length)throw problem;return tables;
}
module.exports={openSqlite,readSqlite};
