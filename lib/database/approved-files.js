'use strict';
const fs=require('node:fs'),path=require('node:path');
// The data files that a person picked in the native dialog of the app. They are kept in the profile, so Refresh can read them again after a restart.
// A label from someone else can name any path: only the main process may add a file, and only after such a pick.
const LIMIT=500,STALE=5000,PATIENCE=15000;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),busy=error=>['EPERM','EACCES','EBUSY'].includes(error.code);
// Windows ignores case, but only between letters that belong together in both directions: the Kelvin sign is not a k in a file name.
const fold=process.platform==='win32'?file=>file.replace(/\p{Lu}/gu,letter=>{const lower=letter.toLowerCase();return lower.toUpperCase()===letter?lower:letter;}):file=>file;
const keyOf=(type,file)=>JSON.stringify([type,fold(path.resolve(file))]);
function parse(text){
 // A damaged file is like an empty one: the person picks the file again.
 try{return JSON.parse(text).files.filter(entry=>typeof entry?.type==='string'&&typeof entry.path==='string'&&path.resolve(entry.path)===entry.path).map(({type,path})=>({type,path}));}catch{return [];}
}
// Another copy of the app or a virus scanner can hold a file for a moment.
async function steady(run){for(let tries=0;;tries++)try{return await run();}catch(error){if(!busy(error)||tries>=40)throw error;await wait(25);}}
function createApprovedFiles({file}){
 // The picks that are not in the file yet. They count in this run also when the file cannot be written.
 const pending=new Map(),lock=file+'.lock',temporary=file+'.tmp';let queue=Promise.resolve();
 async function acquire(){
  for(const end=Date.now()+PATIENCE;;await wait(20+Math.random()*30))try{await (await fs.promises.open(lock,'wx')).close();return;}catch(error){
   if((error.code!=='EEXIST'&&!busy(error))||Date.now()>end)throw error;
   // A copy that was ended while it wrote leaves its lock behind.
   const held=await fs.promises.stat(lock).catch(()=>null);if(held&&Math.abs(Date.now()-held.mtimeMs)>STALE)await fs.promises.rm(lock,{force:true}).catch(()=>{});
  }
 }
 async function save(){
  if(!pending.size)return;
  await fs.promises.mkdir(path.dirname(file),{recursive:true});await acquire();
  try{
   // Read again under the lock, because another copy of the app may have added files. When it cannot be read it is not replaced.
   const text=await steady(()=>fs.promises.readFile(file,'utf8')).catch(error=>{if(error.code==='ENOENT')return '';throw error;});
   const added=[...pending],entries=new Map(parse(text).map(entry=>[keyOf(entry.type,entry.path),entry]));
   for(const [key,entry]of added){entries.delete(key);entries.set(key,entry);}
   await fs.promises.writeFile(temporary,JSON.stringify({version:1,files:[...entries.values()].slice(-LIMIT)},null,1),{encoding:'utf8',flush:true});
   await steady(()=>fs.promises.rename(temporary,file));
   for(const [key,entry]of added)if(pending.get(key)===entry)pending.delete(key);
  }finally{await fs.promises.rm(temporary,{force:true}).catch(()=>{});await steady(()=>fs.promises.rm(lock,{force:true})).catch(()=>{});}
 }
 return Object.freeze({
  // Saves in the background: the pick does not wait for it and cannot fail because of it.
  add(type,picked){const key=keyOf(type,picked);pending.delete(key);pending.set(key,{type,path:path.resolve(picked)});return queue=queue.then(save).catch(()=>{});},
  // Always from the file, so what the other copies of the app added or a person deleted counts at once.
  has(type,wanted){const key=keyOf(type,wanted);if(pending.has(key))return true;try{return parse(fs.readFileSync(file,'utf8')).some(entry=>keyOf(entry.type,entry.path)===key);}catch{return false;}},
  settled:()=>queue,
 });
}
module.exports={createApprovedFiles};
