'use strict';
const path=require('path');
function startRegistration(options,{Worker=require('worker_threads').Worker,warn=message=>console.warn(message)}={}){
  try{
    const worker=new Worker(path.join(__dirname,'startup-association-worker.js'),{workerData:options});
    worker.on('message',result=>{if(result&&!result.ok&&!result.skipped)warn('Could not register .qlabel file type: '+result.error);});
    worker.on('error',error=>warn('Could not register .qlabel file type: '+error.message));
    worker.unref();return worker;
  }catch(error){warn('Could not start .qlabel registration: '+error.message);return null;}
}
module.exports={startRegistration};
