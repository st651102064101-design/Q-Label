'use strict';
const {parentPort,workerData}=require('worker_threads');
const {registerWindowsFileAssociations}=require('./app-branding');
try{parentPort.postMessage(registerWindowsFileAssociations(workerData));}
catch(error){parentPort.postMessage({ok:false,error:error.message||String(error)});}
