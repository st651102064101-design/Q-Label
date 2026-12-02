'use strict';
const {getDatabaseTypes,getDatabaseType}=require('./catalog');
const {getRetiredDatabaseTypeMessage}=require('./retired-types');
const providers=require('../../gui/database-provider-types');
const fileTypes=new Set(['text','xml','json','excel','builder','import','sqlite']);
const TTL_MS=60000;
const REFRESH_ERROR='Could not refresh installed database providers; showing last-known information.';

function createPrerequisiteDiscovery({platform=process.platform,inspectWindowsProviders,discoverWindowsServers,now=()=>Date.now()}={}){
 const entries=new Map(),lastKnown=new Map();let generation=0,batch=null;
 const strings=value=>Array.isArray(value)?value.filter(x=>typeof x==='string'&&x.length>0&&x.length<=4096):[];
 function project(type,raw){
  if(type==='odbc')return {drivers:strings(raw?.drivers),dataSources:Array.isArray(raw?.dataSources)?raw.dataSources.filter(s=>s&&typeof s.name==='string'&&typeof s.driver==='string').map(s=>({name:s.name,type:String(s.type||''),driver:s.driver})):[]};
  return {providers:Array.isArray(raw?.providers)?raw.providers.filter(p=>p&&typeof p.id==='string'&&typeof p.name==='string').map(p=>({id:p.id,name:p.name})):[]};
 }
 function discover(type,token=generation){
  const cached=entries.get(type);
  if(cached&&cached.generation===token&&(cached.pending||now()-cached.time<TTL_MS))return cached.promise;
  const entry={generation:token,pending:true,time:0,promise:null};
  entry.promise=Promise.resolve().then(()=>(inspectWindowsProviders||require('./windows-provider').inspectWindowsProviders)(type)).then(raw=>{
   const data=project(type,raw);
   if(entries.get(type)===entry&&token===generation)lastKnown.set(type,data);
   return data;
  },()=>{
   const previous=lastKnown.get(type);
   if(previous)return {...previous,stale:true,reason:REFRESH_ERROR};
   throw Error('Could not enumerate installed Windows database providers.');
  }).finally(()=>{entry.pending=false;entry.time=now();});
  entries.set(type,entry);return entry.promise;
 }
 async function status(typeId,token=generation){
  const retired=getRetiredDatabaseTypeMessage(typeId);if(retired)return {available:false,reason:retired,capabilities:[]};
  if(!getDatabaseType(typeId))return {available:false,reason:'Unknown database type.',capabilities:[]};
  const transport=providers.transport(typeId);
  if(transport&&platform==='win32'){
   try{
    let details=await discover(transport,token);
    if(transport==='odbc')details={...details,drivers:details.drivers.filter(name=>providers.matchesDriver(typeId,name)),dataSources:details.dataSources.filter(source=>providers.matchesDriver(typeId,source.driver))};
    const available=transport==='odbc'?details.drivers.length>0:details.providers.length>0;
    return {available,reason:details.stale?REFRESH_ERROR:available?'':`Install a compatible 64-bit ${providers.label(typeId)} driver and configure a data source in Windows.`,capabilities:available?['schema','read','refresh']:[],...details};
   }catch{return {available:false,reason:'Could not enumerate installed Windows database providers.',capabilities:[]};}
  }
  const available=fileTypes.has(typeId)||(typeId==='access'&&platform==='win32');
  return {available,reason:available?'':typeId==='access'?'Access requires Windows and an installed Access Database Engine.':'This database connector is not available yet.',capabilities:available?['schema','read','refresh']:[]};
 }
 function prerequisites({force=false}={}){
  if(force){generation++;entries.clear();batch=null;}
  if(batch&&(batch.pending||now()-batch.time<TTL_MS))return batch.promise;
  const token=generation,entry={pending:true,time:0,promise:null};
  entry.promise=Promise.all(getDatabaseTypes().map(async type=>({typeId:type.id,...await status(type.id,token)}))).then(types=>({checkedAt:now(),types})).finally(()=>{entry.pending=false;entry.time=now();});
  batch=entry;return entry.promise;
 }
 async function discoverServers({signal}={}){
  if(platform!=='win32'||signal?.aborted)return {servers:[]};
  const controller=new AbortController();let timer,abort;
  const cancelled=new Promise(resolve=>{
   abort=()=>{controller.abort();resolve({servers:[]});};
   timer=setTimeout(abort,3000);signal?.addEventListener('abort',abort,{once:true});
  });
  const work=Promise.resolve().then(()=>(discoverWindowsServers||require('./windows-provider').discoverWindowsServers)({signal:controller.signal})).then(data=>({servers:[...new Set(strings(data?.servers))]}),()=>({servers:[]}));
  try{return await Promise.race([work,cancelled]);}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
 }
 return Object.freeze({detect:typeId=>status(typeId),prerequisites,discoverServers});
}
module.exports={createPrerequisiteDiscovery,TTL_MS};
