'use strict';
const fs=require('node:fs/promises');
const providerTypes=require('../../gui/database-provider-types');
const {createPrerequisiteDiscovery}=require('./prerequisite-discovery');
function createProviderRegistry({readFile=fs.readFile,readAccess,platform=process.platform,inspectWindowsProviders,readWindowsDatabase,queryWindowsMetadata,discoverWindowsServers,now}={}){
 const nativeTypes=new Set(providerTypes.nativeTypes);
 const discovery=createPrerequisiteDiscovery({platform,inspectWindowsProviders,discoverWindowsServers,now});
 const detect=discovery.detect;
 async function open(typeId,config,{signal,owner,metadataOnly=false}={}){
  const availability=await detect(typeId);if(!availability.available)throw Error(availability.reason||'Database provider is unavailable.');
  if(!config||(!nativeTypes.has(typeId)&&(typeof config.filePath!=='string'||!config.filePath||config.filePath.includes('\0'))))throw Error('Choose a database file.');
  const filePath=config.filePath,options=structuredClone(config.options||{}),nativeConfig=nativeTypes.has(typeId)?structuredClone(config):null;let tables,closed=false;const scalarTables=new Map();
  if(typeId==='xml'&&Array.isArray(options.retainScalarTables))for(const hint of options.retainScalarTables){if(!hint||!Array.isArray(hint.segments)||!hint.segments.length||hint.segments.length>128||hint.segments.some(s=>typeof s!=='string'||!s||s.length>4096))continue;const name=hint.segments.map(s=>s.replace(/%/g,'%25').replace(/\./g,'%2E')).join('.');if(name===hint.name)scalarTables.set(name,{name,segments:[...hint.segments]});}
  async function validateConfig(context){if(providerTypes.transport(typeId)==='odbc'&&typeId!=='odbc'){
   if(config.server){
    if(!['sqlserver','azure-sql'].includes(typeId)||!availability.drivers.includes(config.driver))throw Error('Choose a compatible installed database driver.');
   }else if(config.fileDsn){
    const bytes=await readFile(config.fileDsn,{signal:context?.signal});if(bytes.length>65536)throw Error('The File DSN is too large.');
    const text=bytes[0]===255&&bytes[1]===254?Buffer.from(bytes).subarray(2).toString('utf16le'):Buffer.from(bytes).toString('utf8');
    let section='',driver='';for(const line of text.replace(/^\uFEFF/,'').split(/\r?\n/)){const group=line.trim().match(/^\[([^\]]+)\]$/);if(group){section=group[1].toLowerCase();continue;}if(section==='odbc'){const field=line.match(/^\s*driver\s*=\s*(.*?)\s*$/i);if(field)driver=field[1].replace(/^\{(.*)\}$/,'$1');}}
    if(!providerTypes.matchesDriver(typeId,driver)||!availability.drivers.some(name=>name.toLowerCase()===driver.toLowerCase()))throw Error('Choose a File DSN using the matching installed database driver.');
   }else if(!availability.dataSources.some(source=>source.name===config.dsn))throw Error('Choose a matching database DSN.');
  }}
  const check=context=>{if(closed)throw Error('Database connection is closed.');if(context?.signal?.aborted)throw Error('Database request cancelled.');};
  async function load(context){
   check(context);
   await validateConfig(context);check(context);
   const result=nativeTypes.has(typeId)?await (readWindowsDatabase||require('./windows-provider').readWindowsDatabase)(providerTypes.transport(typeId),nativeConfig,context):typeId==='access'?await (readAccess||require('../access-database').readAccess)(filePath):await require('../database-import').importFile(typeId,new Uint8Array(await readFile(filePath,{signal:context?.signal})),typeId==='xml'?{...options,retainScalarTables:[...scalarTables.values()]}:typeId==='sqlite'?{...options,wal:await readFile(filePath+'-wal',{signal:context?.signal}).then(buffer=>new Uint8Array(buffer),()=>null)}:options);
   check(context);
   if(!result.length||new Set(result.map(table=>table.name)).size!==result.length)throw Error('Database tables need unique names.');
   if(typeId==='xml')for(const table of result)if(table.__xmlScalarSegments)scalarTables.set(table.name,{name:table.name,segments:table.__xmlScalarSegments});
   return result;
  }
  if(metadataOnly&&nativeTypes.has(typeId))return require('./lazy-windows-resource').createLazyWindowsResource({typeId:providerTypes.transport(typeId),provider:typeId,config,query:queryWindowsMetadata||require('./windows-provider').queryWindowsMetadata,validate:validateConfig,signal});
  if(metadataOnly&&typeId==='access'&&!readAccess){
   const query=require('./access-query').queryAccess;
   const resource=await require('./lazy-table-resource').createLazyTableResource({typeId:'file',provider:typeId,config:{},signal,query:async(payload,context)=>payload.operation==='test'?{connected:true}:query(filePath,payload,context)});
   const dispose=resource.dispose;resource.dispose=async()=>{closed=true;await dispose();};return resource;
  }
  if(metadataOnly){
   let imported=[];
   const resource=await require('./lazy-table-resource').createLazyTableResource({typeId:'file',provider:typeId,config:{},signal,query:async(payload,context)=>{
    if(payload.operation==='test')return {connected:true};
    if(payload.operation==='schema'){const next=await load(context);imported=next;return next.map(table=>({name:table.name,schema:null,catalog:null,kind:'table',...(table.__xmlScalarSegments?{xmlScalarSegments:table.__xmlScalarSegments}:{})}));}
    const table=imported.find(table=>table.name===payload.selection?.name);if(!table)throw new (require('./provider-error').DatabaseProviderError)('INVALID_TABLE_SELECTION');
    if(payload.operation==='describe')return {columns:[...table.columns]};
    if(payload.operation==='preview')return {columns:table.columns,rows:table.rows.slice(0,payload.limit),hasMore:table.rows.length>payload.limit,complete:table.rows.length<=payload.limit};
    return {columns:table.columns,rows:table.rows,complete:true};
   }});
   const dispose=resource.dispose;resource.dispose=async()=>{closed=true;imported=[];await dispose();};return resource;
  }
  tables=await load({signal});
  const tableId=table=>`table:${encodeURIComponent(table.name)}`;
  function read(request={},context,source=tables){
   check(context);const id=request.selection?.tableId;
   const index=id==null?0:source.findIndex(table=>tableId(table)===id);
   const table=source[index];if(!table)throw Error('Choose a valid table.');
   return structuredClone({tableId:tableId(table),name:table.name,columns:table.columns,rows:table.rows});
  }
  return {
   async schema(_request,context){check(context);return tables.map(table=>({id:tableId(table),name:table.name,columns:[...table.columns]}));},
   async read(request,context){return read(request,context);},
   async refresh(request,context){const next=await load(context),result=read(request,context,next);tables=next;return result;},
   async dispose(){closed=true;tables=null;if(nativeConfig)for(const key of Object.keys(nativeConfig))delete nativeConfig[key];}
  };
 }
 return Object.freeze({detect,open,prerequisites:discovery.prerequisites,discoverServers:discovery.discoverServers});
}
module.exports={createProviderRegistry};
