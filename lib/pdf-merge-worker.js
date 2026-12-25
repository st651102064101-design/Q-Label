'use strict';
const {parentPort,workerData}=require('node:worker_threads');
const {PDFDocument}=require('pdf-lib');
const fs=require('node:fs/promises');

async function merge(files){
  const result=await PDFDocument.create();
  for(const file of files){
    const part=await PDFDocument.load(await fs.readFile(file.path));
    if(part.getPageCount()!==file.count)throw Error('Unexpected page count from PDF renderer.');
    const pages=await result.copyPages(part,part.getPageIndices());
    for(const page of pages)result.addPage(page);
  }
  const bytes=await result.save({useObjectStreams:false});
  parentPort.postMessage(bytes.buffer,[bytes.buffer]);
}
merge(workerData).catch(error=>{throw error;});
