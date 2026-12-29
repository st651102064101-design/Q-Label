'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {preparePrintJobAsync,preparePrintJob,printPlan}=require('./print-job');
const {adopt}=require('./database/record-storage');
const model=require('../gui/source-model');
const yieldLoop=()=>new Promise(resolve=>setImmediate(resolve));

// Stage the whole job before sending a single byte. A cancelled draw or a
// validation failure on the last record cannot leave a partial run in the queue.
async function spool(payload,{settings,serialStore,dialog,send,render,beginSend}){
 const {total}=printPlan(payload);
 let destination;
 if(payload.toFile){
  const result=await dialog.showSaveDialog({defaultPath:(payload.template.name||'label')+'.zpl',filters:[{name:'Zebra printer commands',extensions:['zpl']}]});
  if(result.canceled||!result.filePath)return {ok:false,canceled:true};
  destination=result.filePath;
 }
 const dir=await fs.promises.mkdtemp(path.join(destination?path.dirname(destination):os.tmpdir(),'.qlabel-print-'));
 const file=path.join(dir,'job.zpl');
 let handle,started=false,reservation,labels=0,bytes=0,count=0;
 try{
  handle=await fs.promises.open(file,'wx',0o600);
  const template=adopt(model.needsSources(payload.template)?model.migrate(payload.template):payload.template);
  payload={...payload,template,now:payload.now??Date.now()};
  const graphics=!!payload.graphicMethods;
  const fileCache=new Map(),preflight=[];
  // Limit outstanding artwork by both page count and the monochrome page size.
  const pixels=(template.width_mm||100)*(template.height_mm||100)*Math.pow((template.dpi||203)/25.4,2);
  const graphicLimit=Math.max(1,Math.min(32,Math.floor(8*1024*1024/Math.max(pixels/4,1))));
  let size=graphics?graphicLimit:64;
  for(let start=0;start<total;){
   const at=performance.now(),range={start,length:size};
   // Reserve against global record/serial totals only once. Later windows
   // use the very same start values and the global index within the run.
   let part=await preparePrintJobAsync(payload,settings,{range,fileCache,previewOnly:graphics,
    ...(reservation?{serialValues:reservation.values,serialPositions:reservation.positions}:{serialStore,reserve:true})});
   if(part.preflight?.length&&preflight.length<8)preflight.push(...part.preflight.slice(0,8-preflight.length));
   if(part.serialReservation)reservation=part.serialReservation;
   if(part.registration&&!graphics&&!payload.recordTemplates&&!(template.elements.length===1&&template.elements[0].bitmap_hex))
    throw Error('Photo alignment requires Graphic Output.');
   if(graphics||payload.reportProgress){
    if(!render)throw Error('The print window is unavailable.');
    const reply=await render({start,total,count:part.count,...(graphics?{template:require('./database/record-storage').artwork(part.template),dataList:part.dataList,methods:payload.graphicMethods,enabledIndices:payload.enabledIndices}:{})});
    if(reply?.canceled)throw Object.assign(Error('Print cancelled before sending.'),{cancelled:true});
    if(!reply?.ok)throw Error(reply?.error||'Unable to prepare the next pages.');
    if(graphics){
     if(!reply.templates?.length)throw Error('No images for the selected pages.');
     part=preparePrintJob({...payload,recordTemplates:reply.templates},settings,{range,resolved:part.dataList});
    }
   }
   if(!part.count||part.pageStart!==start||part.totalPages!==total||!part.zpl?.length)throw Error('Incomplete print data.');
   if(start){await handle.writeFile('\n');bytes++;}
   await handle.writeFile(part.zpl);
   bytes+=part.zpl.length;labels+=part.labels;count+=part.count;start+=part.count;
   if(!graphics){
    const elapsed=performance.now()-at;
    size=elapsed>14?Math.max(4,Math.floor(size/2)):elapsed<6?Math.min(256,size*2):size;
   }
   await yieldLoop();
  }
  await handle.close();handle=null;
  if(count!==total)throw Error('Page count changed during printing.');
  if(payload.reportProgress){
   const last=await render({sending:true,total,...(preflight.length?{preflight}:{})});
   if(!last?.ok)throw Object.assign(Error('Print cancelled before sending.'),{cancelled:true});
  }
  if(destination){
   await fs.promises.rename(file,destination);started=true;
  }else{
   await beginSend?.();
   const data=bytes<=8*1024*1024?await fs.promises.readFile(file):fs.createReadStream(file);
   try{
    started=true;
    await send(payload.connection,data);
   }finally{if(!Buffer.isBuffer(data))data.destroy();}
  }
  if(reservation)await serialStore.markAccepted(reservation.jobId);
  return {ok:true,count,labels,bytes,...(destination?{path:destination,toFile:true}:{})};
 }catch(error){
  if(reservation){
   if(started)await serialStore.markUnknown(reservation.jobId);
   else await serialStore.markFailed(reservation.jobId,{definitelyNotSent:true});
  }
  if(started)throw Error('Print outcome is unknown. Check the printer before retrying. '+error.message);
  if(error.cancelled)return {ok:false,canceled:true,reason:'stopped',error:error.message};
  throw error;
 }finally{
  await handle?.close().catch(()=>{});
  await fs.promises.rm(dir,{recursive:true,force:true,maxRetries:4,retryDelay:80}).catch(e=>console.warn('Print spool cleanup failed:',e.message));
 }
}
module.exports={spool};
