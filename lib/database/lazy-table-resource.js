'use strict';
const {describeTables}=require('./table-identity');
const {DatabaseProviderError}=require('./provider-error');
const MAX_TABLES=64;
const clone=value=>structuredClone(value);
const snapshot=tables=>({tables,complete:true,consistency:tables.length>1?'per-table':'single-table'});
// Fields are validated scalars. Copy containers without recoding every string
// or measuring an additional JSON representation of the entire data set.
function copyTable(t){
 return {...t,columns:t.columns.slice(),rows:t.rows.map(row=>({...row})),
  ...(t.stored&&{stored:Object.fromEntries(Object.entries(t.stored).map(([k,v])=>[k,v.slice()]))}),
  ...(t.xmlScalarSegments&&{xmlScalarSegments:t.xmlScalarSegments.slice()})};
}
async function createLazyTableResource({typeId,provider=typeId,config,query,validate=async()=>{},signal}={}){
 if(!['odbc','oledb','file'].includes(typeId)||!config||typeof config!=='object'||Array.isArray(config)||typeof query!=='function')throw new DatabaseProviderError('INVALID_SCHEMA');
 const privateConfig=clone(config);let closed=false,tables=[],cache=new Map(),columnsSeen=new Map();
 function check(context={}){if(closed)throw new DatabaseProviderError('DATABASE_CLOSED');if(context.signal?.aborted)throw new DatabaseProviderError('DATABASE_CANCELLED');}
 async function operation(operation,extra={},context={}){
  check(context);await validate(context);check(context);
  const result=await query({operation,typeId,config:privateConfig,...extra},context);check(context);return result;
 }
 function selection(request={},source=tables){
  const id=request.selection?.tableId,table=id==null&&source.length===1?source[0]:source.find(t=>t.id===id);
  if(!table)throw new DatabaseProviderError('INVALID_TABLE_SELECTION');return table;
 }
 const selectedDescriptor=table=>({name:table.name,schema:table.schema,catalog:table.catalog,kind:table.kind});
 function fields(raw){
  if(!Array.isArray(raw)||!raw.length||raw.length>16384||raw.some(c=>typeof c!=='string'||!c||c.includes('\0'))||new Set(raw).size!==raw.length)throw new DatabaseProviderError('INVALID_SCHEMA');return [...raw];
 }
 // The stored values beside the texts of an Excel table: one text or null per record for each column named. asShown marks those of an .xls file.
 function formsOf({stored,asShown,rows},columns){
  if(asShown!=null&&(asShown!==true||stored==null))throw new DatabaseProviderError('INVALID_SCHEMA');if(stored==null)return {};
  if(typeof stored!=='object'||Array.isArray(stored)||Object.entries(stored).some(([column,list])=>!columns.includes(column)||!Array.isArray(list)||list.length!==rows.length||!Array.from(list).every(value=>value===null||typeof value==='string')))throw new DatabaseProviderError('INVALID_SCHEMA');
  return Object.keys(stored).length?{stored:Object.fromEntries(Object.entries(stored).map(([k,v])=>[k,v.slice()])),...(asShown&&{asShown})}:{};
 }
 function records(table,raw,{preview=false,limit=50}={}){
  const columns=fields(raw?.columns);
  if(!Array.isArray(raw.rows))throw new DatabaseProviderError('INVALID_SCHEMA');
  if(preview&&raw.rows.length>limit)throw new DatabaseProviderError('PREVIEW_LIMIT');
  if(!preview&&raw.complete!==true)throw new DatabaseProviderError('INCOMPLETE_SNAPSHOT');
  const previous=columnsSeen.get(table.id);
  if(!preview&&previous?.some(c=>!columns.includes(c)))throw new DatabaseProviderError('SCHEMA_CHANGED');
  const rows=raw.rows.map(row=>{
   if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).some(c=>!columns.includes(c))||columns.some(c=>!Object.hasOwn(row,c)))throw new DatabaseProviderError('INVALID_SCHEMA');
   return Object.fromEntries(columns.map(c=>{
    const value=row[c];if(value!=null&&!['string','number','boolean'].includes(typeof value)||typeof value==='number'&&!Number.isFinite(value))throw new DatabaseProviderError('INVALID_SCHEMA');
    return [c,value??''];
   }));
  });
  return {id:table.id,tableId:table.id,name:table.schema?table.schema+'.'+table.name:table.name,sourceName:table.name,schema:table.schema,catalog:table.catalog,kind:table.kind,...(table.xmlScalarSegments?{xmlScalarSegments:[...table.xmlScalarSegments]}:{}),columns,rows,...(preview?{}:formsOf(raw,columns)),complete:raw.complete===true,...(preview?{hasMore:raw.hasMore===true}:{})};
 }
 async function readTable(table,context){return records(table,await operation('read',{selection:selectedDescriptor(table)},context));}
 async function materialize(request={},context={}){
  check(context);const ids=request.selection?.tableIds;
  if(!Array.isArray(ids)||!ids.length||ids.length>MAX_TABLES)throw new DatabaseProviderError('SNAPSHOT_TABLE_LIMIT');
  if(ids.some(id=>typeof id!=='string')||new Set(ids).size!==ids.length)throw new DatabaseProviderError('INVALID_TABLE_SELECTION');
  const nextTables=describeTables(provider,await operation('schema',{},context)),chosen=ids.map(id=>selection({selection:{tableId:id}},nextTables));
  const staged=[],names=new Set();
  for(const table of chosen){
   const result=await readTable(table,context);
   if(names.has(result.name))throw new DatabaseProviderError('INVALID_SCHEMA');names.add(result.name);
   staged.push(result);
  }
  check(context);const nextCache=new Map(staged.map(table=>[table.id,table]));
  for(const table of staged)columnsSeen.set(table.id,[...table.columns]);
  tables=nextTables;cache=nextCache;
  return snapshot(staged.map(copyTable));
 }
 try{
  const initial={signal};await operation('test',{},initial);tables=describeTables(provider,await operation('schema',{},initial));
 }catch(error){for(const key of Object.keys(privateConfig))delete privateConfig[key];throw error;}
 return {
  async schema(_request,context={}){check(context);return clone(tables);},
  async describe(request={},context={}){const table=selection(request),result=await operation('describe',{selection:selectedDescriptor(table)},context),columns=fields(result?.columns);columnsSeen.set(table.id,columns);return clone({tableId:table.id,columns});},
  async preview(request={},context={}){
   check(context);const limit=request.limit??50;if(!Number.isInteger(limit)||limit<1||limit>50)throw new DatabaseProviderError('PREVIEW_LIMIT');
   const table=selection(request),result=records(table,await operation('preview',{selection:selectedDescriptor(table),limit},context),{preview:true,limit});
   columnsSeen.set(table.id,[...result.columns]);return result;
  },
  async read(request={},context={}){
   check(context);const table=selection(request);if(cache.has(table.id))return copyTable(cache.get(table.id));
   const result=await readTable(table,context);check(context);cache.set(table.id,result);columnsSeen.set(table.id,[...result.columns]);return copyTable(result);
  },
  async refresh(request={},context={}){const table=selection(request),result=await materialize({selection:{tableIds:[table.id]}},context);return result.tables[0];},
  materialize,
  async dispose(){closed=true;tables=[];cache.clear();columnsSeen.clear();for(const key of Object.keys(privateConfig))delete privateConfig[key];},
 };
}
module.exports={createLazyTableResource,MAX_TABLES};
