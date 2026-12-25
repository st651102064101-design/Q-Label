'use strict';
const {DatabaseProviderError,providerErrorMessage}=require('./provider-error');
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id);
const messages={INVALID_REQUEST:'The database lookup request is invalid.',UNSUPPORTED_OPERATION:'Database listing is unavailable for this source.',CANCELLED:'This database lookup was cancelled.',STALE_REQUEST:'This database lookup has been superseded.',LOOKUP_NOT_FOUND:'This database lookup is not open.',LOOKUP_LIMIT:'Close an existing database lookup first.',LOOKUP_TIMEOUT:'Database listing timed out. You can enter a database name manually.',PROVIDER_ERROR:'Could not list databases. Check the server and connection settings.'};
function createCatalogLookups({list,schedule=setTimeout,unschedule=clearTimeout}={}){
 if(typeof list!=='function')throw TypeError('A database listing function is required.');
 const owners=new WeakMap();
 const failure=(request,code)=>({lookupId:validId(request?.lookupId)?request.lookupId:null,generation:Number.isSafeInteger(request?.generation)?request.generation:null,ok:false,error:{code,message:messages[code]||providerErrorMessage(code)}});
 function prune(owner,state){if(!state.entries.size&&state.listening){owner.removeListener('destroyed',state.destroy);state.listening=false;}}
 function stateFor(owner){let state=owners.get(owner);if(!state){state={entries:new Map(),dead:false,listening:false};owners.set(owner,state);state.destroy=()=>{state.dead=true;for(const entry of state.entries.values())entry.cancel('CANCELLED');state.entries.clear();prune(owner,state);};}return state;}
 async function lookup(owner,request){
  if(!request||!validId(request.lookupId)||!Number.isSafeInteger(request.generation)||request.generation<0||!request.config||typeof request.config!=='object'||Array.isArray(request.config))return failure(request,'INVALID_REQUEST');
  if(!['sqlserver','azure-sql'].includes(request.typeId))return failure(request,'UNSUPPORTED_OPERATION');
  const state=stateFor(owner);if(state.dead||owner.isDestroyed?.())return failure(request,'CANCELLED');
  const previous=state.entries.get(request.lookupId);if(previous&&request.generation<=previous.generation)return failure(request,'STALE_REQUEST');
  if(!previous&&state.entries.size>=8)return failure(request,'LOOKUP_LIMIT');previous?.cancel('CANCELLED');
  const controller=new AbortController();let cancelResolve;const cancelled=new Promise(resolve=>cancelResolve=resolve);
  const entry={generation:request.generation,settled:false,cancel(code){if(!entry.settled){controller.abort();cancelResolve({cancel:code});}}};state.entries.set(request.lookupId,entry);
  if(!state.listening){owner.once('destroyed',state.destroy);state.listening=true;}
  const timer=schedule(()=>entry.cancel('LOOKUP_TIMEOUT'),15000);
  try{
   const pending=Promise.resolve().then(()=>list(request.config,{signal:controller.signal})).then(value=>({value}),error=>({failed:error instanceof DatabaseProviderError?error.code:'PROVIDER_ERROR'}));
   const result=await Promise.race([pending,cancelled]);
   if(result.cancel)return failure(request,result.cancel);
   if(state.dead||state.entries.get(request.lookupId)!==entry||controller.signal.aborted)return failure(request,'CANCELLED');
   if(result.failed)return failure(request,result.failed);
   const databases=result.value?.databases;
   if(!Array.isArray(databases)||databases.length>10000||databases.some(name=>typeof name!=='string'||!name||name.length>4096||name.includes('\0')))return failure(request,'PROVIDER_ERROR');
   return {lookupId:request.lookupId,generation:request.generation,ok:true,data:{databases:[...new Set(databases)]}};
  }finally{entry.settled=true;unschedule(timer);}
 }
 async function cancel(owner,request){if(!validId(request?.lookupId))return failure(request,'INVALID_REQUEST');const state=owners.get(owner),entry=state?.entries.get(request.lookupId);if(!entry)return failure(request,'LOOKUP_NOT_FOUND');if(request.generation!=null&&request.generation!==entry.generation)return failure(request,'STALE_REQUEST');entry.cancel('CANCELLED');state.entries.delete(request.lookupId);prune(owner,state);return {lookupId:request.lookupId,ok:true,data:{cancelled:true}};}
 return Object.freeze({list:lookup,cancel});
}
module.exports={createCatalogLookups};
