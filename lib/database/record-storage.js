'use strict';
// A connected label holds the same records in the active connection, its table, the query result and every field. They are ONE
// list: frozen once and shared by reference in every copy of the label (editor, undo, history, print job). A list per field made
// a label with 100,003 records too big to open, save or undo. Whoever changes records makes a new list; writing into a shared
// list throws, so a change can never reach another field or an undo step.
// Only known record lists are replaced, never arbitrary text or user column names.
const numbers=new WeakMap();
let last=0;
const isShared=value=>value!==null&&typeof value==='object'&&numbers.has(value);
const idOf=value=>isShared(value)?numbers.get(value):0;
// Marks a list of records (or of stored cell forms) as shared. The list itself is frozen, it is not copied.
function share(rows){
 if(!Array.isArray(rows)||numbers.has(rows))return rows;
 for(const row of rows)if(row&&typeof row==='object')Object.freeze(row);
 numbers.set(Object.freeze(rows),++last);
 return rows;
}
// A copy with the rules of JSON.parse(JSON.stringify(value)). A shared list stays the same list, long texts are not copied.
function copyOf(value,inList){
 if(value===null)return null;
 if(typeof value==='number')return Number.isFinite(value)?value:null;
 if(typeof value!=='object')return typeof value==='function'||typeof value==='symbol'||value===undefined?(inList?null:undefined):value;
 if(numbers.has(value))return value;
 if(typeof value.toJSON==='function')return copyOf(value.toJSON(),inList);
 if(Array.isArray(value))return value.map(item=>copyOf(item,true));
 const copy={};
 for(const key of Object.keys(value)){
  const item=copyOf(value[key]);
  if(item===undefined)continue;
  if(key==='__proto__')Object.defineProperty(copy,key,{enumerable:true,writable:true,configurable:true,value:item});
  else copy[key]=item;
 }
 return copy;
}
const isLabel=value=>!!value&&typeof value==='object'&&!Array.isArray(value)&&!!(value.database_connection||value.database_connections||value.data_sources||value.sourceDefinitions);
// A deep copy. In a label, equal record lists become one shared list; the lists of the original are left as they are.
function clone(value){
 return isLabel(value)&&!isShared(value)?copyOf(unite(value,rows=>share(copyOf(rows)))):copyOf(value);
}
// The same for a label that nobody else holds (just read, just committed): its lists are shared without a copy.
function adopt(doc){return isLabel(doc)?unite(doc,share):doc;}
function unite(doc,own){
 const lists=[],made=new Map(),keep=rows=>{lists.push(rows);return rows;};
 const one=(rows,add)=>{if(!made.has(rows))made.set(rows,lists.find(other=>same(rows,other))||keep(add(rows)));return made.get(rows);};
 // The shared lists come first: an equal list that is not shared yet takes their place without a copy.
 visit(doc,rows=>isShared(rows)?one(rows,list=>list):rows);
 return visit(doc,rows=>Array.isArray(rows)?one(rows,own):rows);
}
// Two shared lists never change, so a comparison that found a difference holds for good.
const different=new WeakMap();
// The text of a label for a comparison. A shared list is written as its number, not as text of up to hundreds of megabytes.
const text=value=>JSON.stringify(value,(key,item)=>isShared(item)?'#records '+numbers.get(item):item);
function large(rows){
 if(rows.length>=4096)return true;
 let size=0;
 for(const row of rows){
  if(typeof row==='string')size+=row.length;
  else if(row)for(const value of Object.values(row))size+=typeof value==='string'?value.length:8;
  if(size>=512*1024)return true;
 }
 return false;
}
// Compare actual scalar values, including column order. A filtered row set
// or a change in the last cell must never alias the original source.
function same(rows,other){
 if(rows===other)return true;
 if(rows.length!==other.length||different.get(rows)?.has(other))return false;
 if(sameRecords(rows,other))return true;
 if(isShared(rows)&&isShared(other)){if(!different.has(rows))different.set(rows,new WeakSet());different.get(rows).add(other);}
 return false;
}
function sameRecords(rows,other){
 for(let i=0;i<rows.length;i++){
  const a=rows[i],b=other[i];
  if(a===b)continue;
  if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
  const keys=Object.keys(a),right=Object.keys(b);
  if(keys.length!==right.length||keys.some((k,j)=>k!==right[j]||a[k]!==b[k]))return false;
 }
 return true;
}
const map=(obj,fn)=>Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,fn(v)]));
const isReference=value=>!!value&&typeof value==='object'&&!Array.isArray(value)&&Object.hasOwn(value,'$recordSetV1');
function visit(doc,convert){
 function table(source){
  if(!source||typeof source!=='object')return source;
  const copy={...source};
  for(const key of ['rows','rawRows'])if(Object.hasOwn(copy,key))copy[key]=convert(copy[key]);
  if(source.stored&&typeof source.stored==='object')copy.stored=Array.isArray(source.stored)||isReference(source.stored)
   &&Number.isInteger(source.stored.$recordSetV1)?convert(source.stored):map(source.stored,convert);
  if(Array.isArray(source.tables))copy.tables=source.tables.map(table);
  return copy;
 }
 const out={...doc};
 if(doc.database_connection)out.database_connection=table(doc.database_connection);
 if(Array.isArray(doc.database_connections))out.database_connections=doc.database_connections.map(table);
 if(doc.data_sources)out.data_sources=map(doc.data_sources,table);
 if(doc.sourceDefinitions)out.sourceDefinitions=map(doc.sourceDefinitions,d=>d?.config?.source?
  {...d,config:{...d.config,source:table(d.config.source)}}:d);
 return out;
}
// Label files keep small lists in place, so other programs can read them. The edit history (shared given) repeats each list up to
// a hundred times and keeps every list of 20 records or more once.
function packProject(doc,shared){
 if(!doc||typeof doc!=='object'||Object.hasOwn(doc,'recordSetsV1'))return doc;
 const sets=shared||[];
 let changed=false;
 const copy=visit(doc,rows=>{
  if(!Array.isArray(rows)||!(shared&&rows.length>=20||large(rows)))return rows;
  let id=sets.indexOf(rows);
  if(id<0)id=sets.findIndex(other=>same(rows,other));
  if(id<0)id=sets.push(rows)-1;
  changed=true;
  return {$recordSetV1:id};
 });
 if(!changed)return doc;
 if(!shared)copy.recordSetsV1=sets;
 return copy;
}
function unpackProject(doc,shared){
 if(!isLabel(doc))return doc;
 const sets=shared||doc.recordSetsV1;
 let changed=!shared&&Object.hasOwn(doc,'recordSetsV1');
 const copy=visit(doc,ref=>{
  if(!isReference(ref))return ref;
  const index=ref.$recordSetV1,rows=Array.isArray(sets)&&Number.isSafeInteger(index)&&index>=0?sets[index]:null;
  if(!Array.isArray(rows))throw Error('The records of this label are damaged. Restore the file from a copy, or connect the data file again.');
  changed=true;
  return share(rows);
 });
 if(!changed)return doc;
 if(!shared)delete copy.recordSetsV1;
 return copy;
}

// Compare a draft without flattening its tables into one giant string.
function equal(a,b){
 if(a===b)return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
 if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>equal(v,b[i]));
 const keys=Object.keys(a).filter(k=>a[k]!==undefined);
 return keys.length===Object.keys(b).filter(k=>b[k]!==undefined).length&&keys.every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]));
}
// After resolving a page the renderer only needs its artwork and values.
function artwork(doc){return visit(doc,()=>[]);}
module.exports={artwork,clone,adopt,share,isShared,idOf,text,packProject,unpackProject,equal};
