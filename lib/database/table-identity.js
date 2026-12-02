'use strict';
const {createHash}=require('node:crypto');
const {DatabaseProviderError}=require('./provider-error');
const valid=(value,optional=false)=>optional&&(value==null||value==='')?null:typeof value==='string'&&value.length>0&&value.length<=4096&&!value.includes('\0')?value:undefined;
function describeTables(provider,rows){
 if(!Array.isArray(rows)||rows.length>10000||!valid(provider))throw new DatabaseProviderError('INVALID_SCHEMA');
 const ids=new Set();
 return rows.map(row=>{
  if(!row||typeof row!=='object'||Object.hasOwn(row,'rows'))throw new DatabaseProviderError('INVALID_SCHEMA');
  const name=valid(row.name),schema=valid(row.schema,true),catalog=valid(row.catalog,true),kind=row.kind||'table';
  if(name===undefined||schema===undefined||catalog===undefined||!['table','view'].includes(kind))throw new DatabaseProviderError('INVALID_SCHEMA');
  const id='table:v2:'+createHash('sha256').update(JSON.stringify([provider,catalog,schema,name,kind])).digest('hex');
  if(ids.has(id))throw new DatabaseProviderError('INVALID_SCHEMA');ids.add(id);
  const segments=row.xmlScalarSegments;
  if(segments!==undefined&&(!Array.isArray(segments)||!segments.length||segments.length>128||segments.some(s=>typeof s!=='string'||!s||s.length>4096)))throw new DatabaseProviderError('INVALID_SCHEMA');
  return {id,name,schema,catalog,kind,...(segments?{xmlScalarSegments:[...segments]}:{})};
 });
}
module.exports={describeTables};
