'use strict';
const {randomUUID}=require('node:crypto');
const {printPlan,preparePrintJobAsync}=require('../lib/print-job');
function request(sender,part){
  const {ipcMain}=require('electron'),id=randomUUID();
  return new Promise((resolve,reject)=>{
    if(!sender||sender.isDestroyed())return reject(Error('Print window closed.'));
    const closed=()=>end(Error('Print window closed.'));
    const timeout=setTimeout(()=>end(Error('Print window did not respond.')),180000);
    function reply(event,key,value){if(key===id&&event.sender===sender)end(null,value);}
    function end(error,value){
      clearTimeout(timeout);
      ipcMain.removeListener('print-part-result',reply);
      sender.removeListener('destroyed',closed);
      if(error)reject(error);else resolve(value);
    }
    ipcMain.on('print-part-result',reply);
    sender.once('destroyed',closed);
    try{sender.send('print-part',{id,part});}catch(error){end(error);}
  });
}

// The database crosses IPC once. Return resolved pages to the originating
// renderer for artwork only. Never accept the output path from the renderer.
async function vectors(job,driver,render,settings,serialStore){
  if(driver&&job.serialization?.enabled)throw Error('Print serialized jobs with the ZPL button.');
  const model=require('../gui/source-model');
  const template=model.needsSources(job.template)?model.migrate(job.template):job.template;
  job={...job,template:require('../lib/database/record-storage').adopt(template),now:job.now??Date.now()};
  const {total}=printPlan(job),fileCache=new Map();
  let start=0,size;
  const preflight=[];
  async function next(){
    const range={start,length:32};
    const {dataList,previewTemplates,previewIndexes,count,preflight:issues}=await preparePrintJobAsync(job,settings,{serialStore,fileCache,previewOnly:true,range});
    if(driver&&issues?.length&&preflight.length<8)preflight.push(...issues.slice(0,8-preflight.length));
    const reply=await render({start,total,count,vector:true,driver,job:{dataList,previewTemplates:previewTemplates.map(require('../lib/database/record-storage').artwork),previewIndexes,count,
      enabledIndices:job.enabledIndices,offsetX:job.offsetX,offsetY:job.offsetY}});
    if(reply?.canceled)throw Error('Cancelled before sending.');
    if(!reply?.ok||reply.svgPages?.length!==count)throw Error(reply?.error||'Incomplete pages.');
    const {w,h}=require('../lib/export-pdf').validateSize(reply.width_mm,reply.height_mm);
    if(size&&(Math.abs(size.w-w)>.01||Math.abs(size.h-h)>.01))throw Error('Pages have different sizes.');
    size={w,h};start+=count;
    return reply.svgPages;
  }
  const first=await next();
  async function* batches(){
    yield first;
    while(start<total)yield await next();
    if(!(await render({sending:true,total,...(preflight.length?{preflight}:{})}))?.ok)throw Error('Cancelled before sending.');
  }
  return {batches:batches(),width_mm:size.w,height_mm:size.h,expectedPages:total};
}
module.exports={request,vectors};
