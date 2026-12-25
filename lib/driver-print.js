'use strict';
// Printing through the Windows driver: the label pages (SVG) are drawn by Chromium and handed to the driver of the
// chosen printer. No ZPL is built here; the ZPL path is in gui/print-ipc.js.
const fs=require('fs');
const path=require('path');
const {writePages,validateSize}=require('./export-pdf');

/** Options for webContents.print: silent, one page per label, page size in microns, no margins, no scaling. */
function driverPrintOptions({deviceName,width_mm,height_mm}){
  const {w,h}=validateSize(width_mm,height_mm);
  const name=String(deviceName||'').trim();
  if(!name)throw Error('Select a Windows printer to print through its driver.');
  return {silent:true,deviceName:name,printBackground:true,color:false,margins:{marginType:'none'},pageSize:{width:Math.round(w*1000),height:Math.round(h*1000)},landscape:false,scaleFactor:100,copies:1};
}

/** BrowserWindow is injected so this module stays testable. */
async function printSvgPages({BrowserWindow,tmpDir,deviceName,svgPages,batches,expectedPages,width_mm,height_mm}){
  const options=driverPrintOptions({deviceName,width_mm,height_mm});
  if(!batches&&!Array.isArray(svgPages))throw Error('Driver printing needs label pages.');
  const tmp=path.join(tmpDir,'qlabel-print-'+require('node:crypto').randomUUID()+'.html');
  let win=null;
  try{
    const count=await writePages(tmp,{svgPages,batches,expectedPages,width_mm,height_mm});
    win=new BrowserWindow({show:false,width:800,height:600,webPreferences:{sandbox:true,contextIsolation:true,javascript:false,backgroundThrottling:false}});
    await win.loadFile(tmp);
    await new Promise((resolve,reject)=>win.webContents.print(options,(success,reason)=>success?resolve():reject(Error('The printer driver did not accept the job: '+(reason||'unknown error')))));
    return {count};
  }finally{
    if(win&&!win.isDestroyed())win.destroy();
    try{fs.unlinkSync(tmp);}catch{/* temp file already removed */}
  }
}

module.exports={driverPrintOptions,printSvgPages};
