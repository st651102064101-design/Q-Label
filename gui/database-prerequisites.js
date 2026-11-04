(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory();
 else{
  const api=factory();
  root.DatabasePrerequisites=api.createPrerequisiteCache({probe:options=>{
   if(typeof root.zebra?.database?.prerequisites!=='function')return Promise.reject(Error('Database prerequisites are unavailable.'));
   return root.zebra.database.prerequisites(options);
  }});
  const start=()=>{void root.DatabasePrerequisites.start();};
  if(root.document.readyState==='complete')start();else root.addEventListener('load',start,{once:true});
 }
})(typeof window==='undefined'?globalThis:window,function(){
 'use strict';
 const clone=value=>value==null?value:JSON.parse(JSON.stringify(value));
 const ERROR='Could not refresh database prerequisites; showing last-known information.';
 function createPrerequisiteCache({probe,now=()=>Date.now()}={}){
  const types=new Map(),listeners=new Set();let generation=0,flight=null,completedAt=null,checkedAt=null,error=null;
  const snapshot=()=>({checkedAt,types:[...types.values()].map(clone),...(error?{error}:{})});
  function notify(){for(const listener of listeners){try{listener(snapshot());}catch{console.error('Database prerequisite listener failed.');}}}
  function refresh(force=true){
   if(!force&&flight)return flight;
   if(!force&&completedAt!==null&&now()-completedAt<60000)return Promise.resolve(snapshot());
   const token=++generation;
   const task=Promise.resolve().then(()=>probe({force})).then(result=>{
    if(token!==generation)return snapshot();
    if(!Array.isArray(result?.types)||result.types.some(type=>typeof type?.typeId!=='string'||typeof type.available!=='boolean'))throw Error('Invalid prerequisite metadata.');
    types.clear();for(const type of result.types)types.set(type.typeId,clone(type));
    checkedAt=Number.isFinite(result.checkedAt)?result.checkedAt:now();error=null;notify();return snapshot();
   }).catch(()=>{
    if(token!==generation)return snapshot();
    error=ERROR;for(const [id,type]of types)types.set(id,{...type,stale:true,reason:ERROR});
    notify();return snapshot();
   }).finally(()=>{if(token===generation){completedAt=now();flight=null;}});
   flight=task;return task;
  }
  return Object.freeze({start:()=>refresh(false),refresh:()=>refresh(true),get:id=>clone(types.get(id)||null),subscribe(listener){listeners.add(listener);return()=>listeners.delete(listener);}});
 }
 return {createPrerequisiteCache};
});
