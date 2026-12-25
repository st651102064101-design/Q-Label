'use strict';
const fs=require('node:fs/promises');
const providerTypes=require('../../gui/database-provider-types');
const {createPrerequisiteDiscovery}=require('./prerequisite-discovery');
const {createTimeSetting}=require('./windows-time-setting');
const {DatabaseProviderError,DatabaseFileError,isDatabaseProviderErrorCode}=require('./provider-error');
const FILE_CODES={ENOENT:'FILE_NOT_FOUND',ENOTDIR:'FILE_NOT_FOUND',EBUSY:'FILE_IN_USE',EPERM:'FILE_IN_USE',EACCES:'FILE_IN_USE'};
// What is wrong with a file, in words for a person. Our own readers throw a plain Error with such words; the words of anything else mean nothing to a person and may hold data.
function fileProblem(error){
 if(error instanceof DatabaseProviderError||error instanceof DatabaseFileError)return error;
 if(isDatabaseProviderErrorCode(error?.code))return new DatabaseProviderError(error.code);
 if(error?.mistake)return new DatabaseFileError(error.mistake);
 return error?.name==='Error'&&!error.code?new DatabaseFileError(error.message):new DatabaseProviderError('FILE_FORMAT');
}
function createProviderRegistry({readFile=fs.readFile,readAccess,platform=process.platform,inspectWindowsProviders,readWindowsDatabase,queryWindowsMetadata,discoverWindowsServers,now,timeLeadingZero=createTimeSetting({platform})}={}){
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
  async function fileBytes(context){
   let size,bytes;
   try{bytes=new Uint8Array(await readFile(filePath,{signal:context?.signal}));size=bytes.length;}
   catch(error){check(context);if(error?.code!=='ERR_FS_FILE_TOO_LARGE')throw new DatabaseProviderError(FILE_CODES[error?.code]||'FILE_FORMAT');size=Infinity;}
   require('../database-import').checkSize(typeId,size);return bytes;
  }
  const walBytes=context=>readFile(filePath+'-wal',{signal:context?.signal}).then(buffer=>new Uint8Array(buffer),()=>null);
  async function importTables(context){
   const bytes=await fileBytes(context),more=typeId==='xml'?{retainScalarTables:[...scalarTables.values()]}:typeId==='sqlite'?{wal:await walBytes(context)}:typeId==='excel'?{timeLeadingZero:await timeLeadingZero(),listProblems:metadataOnly}:{};
   return require('../database-import').importFile(typeId,bytes,{...options,...more});
  }
  // The tables of a file and how to read one of them. A SQLite file stays open for that until it is read again.
  async function openFile(context){
   if(typeId==='sqlite')try{const source=await require('./sqlite-reader').openSqlite(await fileBytes(context),await walBytes(context));return {...source,tables:source.names.map(name=>({name}))};}catch(error){check(context);throw fileProblem(error);}
   const tables=await load(context),find=name=>tables.find(table=>table.name===name);
   return {
    tables:tables.map(table=>({name:table.name,...(table.__xmlScalarSegments?{xmlScalarSegments:table.__xmlScalarSegments}:{})})),close(){},
    describe(name){const table=find(name);if(!table.columns.length)throw table.error;return [...table.columns];},
    read(name,limit){const table=find(name);if(table.error&&(limit==null||!table.columns.length))throw table.error;return limit==null?{...table,more:false}:{columns:table.columns,rows:table.rows.slice(0,limit),more:!!table.error||table.rows.length>limit};},
   };
  }
  async function load(context){
   check(context);
   await validateConfig(context);check(context);
   if(!nativeTypes.has(typeId)&&typeId!=='access')try{return checked(await importTables(context),context);}catch(error){check(context);throw fileProblem(error);}
   return checked(nativeTypes.has(typeId)?await (readWindowsDatabase||require('./windows-provider').readWindowsDatabase)(providerTypes.transport(typeId),nativeConfig,context):await (readAccess||require('../access-database').readAccess)(filePath),context);
  }
  function checked(result,context){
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
   let source=null;
   const release=()=>{source?.close();source=null;};
   const resource=await require('./lazy-table-resource').createLazyTableResource({typeId:'file',provider:typeId,config:{},signal,query:async(payload,context)=>{
    if(payload.operation==='test')return {connected:true};
    if(payload.operation==='schema'){
     const next=await openFile(context);try{check(context);}catch(error){next.close();throw error;}
     release();source=next;return next.tables.map(table=>({name:table.name,schema:null,catalog:null,kind:'table',...(table.xmlScalarSegments?{xmlScalarSegments:table.xmlScalarSegments}:{})}));
    }
    const name=payload.selection?.name;if(!source?.tables.some(table=>table.name===name))throw new DatabaseProviderError('INVALID_TABLE_SELECTION');
    try{
     if(payload.operation==='describe')return {columns:source.describe(name)};
     if(payload.operation==='preview'){const {columns,rows,more}=source.read(name,payload.limit);return {columns,rows,hasMore:more,complete:!more};}
     const {columns,rows,stored,asShown,more}=source.read(name);if(more)throw new DatabaseProviderError('INCOMPLETE_SNAPSHOT');return {columns,rows,stored,asShown,complete:true};
    }catch(error){throw fileProblem(error);}
   }}).catch(error=>{release();throw error;});
   const dispose=resource.dispose;resource.dispose=async()=>{closed=true;release();await dispose();};return resource;
  }
  tables=await load({signal});
  const tableId=table=>`table:${encodeURIComponent(table.name)}`;
  function read(request={},context,source=tables){
   check(context);const id=request.selection?.tableId;
   const index=id==null?0:source.findIndex(table=>tableId(table)===id);
   const table=source[index];if(!table)throw Error('Choose a valid table.');
   return structuredClone({tableId:tableId(table),name:table.name,columns:table.columns,rows:table.rows,...(table.stored&&{stored:table.stored}),...(table.asShown&&{asShown:true})});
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
