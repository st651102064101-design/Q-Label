'use strict';
// PDF export: the label raster (PNG) is placed on pages that match the label's physical size.
// Chromium embeds the PNG losslessly, so bars and text keep the printed dot structure.

const MAX_PAGES=500;

function validateSize(width_mm,height_mm){
  const w=Number(width_mm),h=Number(height_mm);
  if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0||w>2000||h>2000)throw Error('PDF page size is invalid.');
  return {w,h};
}

function validateDataUrl(dataUrl){
  if(typeof dataUrl!=='string'||!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(dataUrl))throw Error('PDF export needs a PNG image.');
  return dataUrl;
}

/** An SVG page produced by the renderer must be plain markup: no scripts, handlers or script URLs. */
function validateSvgPage(svg){
  if(typeof svg!=='string'||!/^<svg[\s>]/.test(svg)||svg.length>40*1024*1024)throw Error('PDF export needs SVG pages.');
  if(/<script|<foreignObject|javascript:|\son[a-z]+\s*=/i.test(svg))throw Error('PDF page contains active content.');
  return svg;
}

/** HTML document with `copies` identical pages (PNG) or one page per SVG string, sized in mm. */
function buildPdfHtml({dataUrl,svgPages,width_mm,height_mm,copies=1}){
  const {w,h}=validateSize(width_mm,height_mm);
  const count=Math.max(1,Math.min(MAX_PAGES,Math.round(Number(copies)||1)));
  let pages;
  if(Array.isArray(svgPages)){
    if(!svgPages.length||svgPages.length>MAX_PAGES)throw Error('PDF page count must be between 1 and '+MAX_PAGES+'.');
    pages=svgPages.map(svg=>'<section>'+validateSvgPage(svg)+'</section>').join('');
  }else{
    const url=validateDataUrl(dataUrl);
    pages=('<section><img alt="" src="'+url+'"></section>').repeat(count);
  }
  return '<!doctype html><html><head><meta charset="utf-8"><style>'
    +`@page{size:${w}mm ${h}mm;margin:0}`
    +'html,body{margin:0;padding:0;background:#fff}'
    +`section{width:${w}mm;height:${h}mm;overflow:hidden;break-after:page;page-break-after:always}`
    +'section:last-child{break-after:auto;page-break-after:auto}'
    +'img,section>svg{display:block;width:100%;height:100%}img{image-rendering:auto}'
    +'</style></head><body>'+pages+'</body></html>';
}

/** Chromium page size option for printToPDF, in inches. */
function pdfOptions({width_mm,height_mm}){
  const {w,h}=validateSize(width_mm,height_mm);
  return {pageSize:{width:w/25.4,height:h/25.4},margins:{top:0,bottom:0,left:0,right:0},printBackground:true,preferCSSPageSize:true,landscape:false};
}

const fs=require('fs');
const path=require('path');

// Keep the Chromium document and its page numbering continuous. Only the
// validated markup of the current batch is held by the main process.
async function writePages(tmp,{svgPages,batches,dataUrl,copies=1,width_mm,height_mm,expectedPages}){
  const size={width_mm,height_mm};
  async function* input(){
    if(batches){yield* batches;return;}
    if(Array.isArray(svgPages)){
      for(let i=0;i<svgPages.length;i+=MAX_PAGES)yield svgPages.slice(i,i+MAX_PAGES);
      return;
    }
    if(!Number.isSafeInteger(Number(copies))||Number(copies)<1)throw Error('Invalid page count.');
    for(let i=0;i<copies;i+=MAX_PAGES)yield Math.min(MAX_PAGES,copies-i);
  }
  const handle=await fs.promises.open(tmp,'wx',0o600);
  let count=0;
  try{
    for await(const part of input()){
      const image=typeof part==='number';
      const html=buildPdfHtml({...size,...(image?{dataUrl,copies:part}:{svgPages:part})});
      await handle.writeFile(html.slice(count?html.indexOf('<body>')+6:0,html.lastIndexOf('</body>')));
      count+=image?part:part.length;
    }
    if(!count||expectedPages!=null&&expectedPages!==count)throw Error('Incomplete page count.');
    await handle.writeFile('</body></html>');
    return count;
  }finally{await handle.close();}
}

// Chromium paginates very long documents slowly. Keep each pass small and
// merge the vector pages off the main thread before writing the chosen file.
async function* pdfParts(options){
  const {batches,svgPages,copies=1,width_mm,height_mm}=options;
  const size={width_mm,height_mm};
  const limit=256;
  if(!batches&&!Array.isArray(svgPages)){
    if(!Number.isSafeInteger(Number(copies))||Number(copies)<1)throw Error('Invalid page count.');
    for(let i=0;i<copies;i+=limit)yield {...size,dataUrl:options.dataUrl,copies:Math.min(limit,copies-i)};
    return;
  }
  let chunk=[],bytes=0;
  for await(const rows of batches||[svgPages]){
    if(!Array.isArray(rows)||!rows.length)throw Error('Invalid PDF page count.');
    for(const svg of rows){
      const n=validateSvgPage(svg).length;
      if(chunk.length&&(chunk.length>=limit||bytes+n>16*1024*1024)){
        yield {...size,svgPages:chunk};chunk=[];bytes=0;
      }
      chunk.push(svg);bytes+=n;
    }
  }
  if(chunk.length)yield {...size,svgPages:chunk};
}

function mergePdf(files){
  const {Worker}=require('node:worker_threads');
  return new Promise((resolve,reject)=>{
    const worker=new Worker(require.resolve('./pdf-merge-worker'),{workerData:files});
    worker.once('error',reject);
    worker.once('message',data=>resolve(Buffer.from(data)));
    worker.once('exit',()=>reject(Error('PDF merge stopped before completion.')));
  });
}
async function renderPdf({BrowserWindow,tmpDir,...options}){
  const dir=await fs.promises.mkdtemp(path.join(tmpDir,'qlabel-pdf-'));
  const files=[];
  let win,total=0;
  try{
    win=new BrowserWindow({show:false,width:800,height:600,webPreferences:{sandbox:true,contextIsolation:true,javascript:false,backgroundThrottling:false}});
    for await(const part of pdfParts(options)){
      const name=path.join(dir,String(files.length));
      const count=await writePages(name+'.html',part);
      await win.loadFile(name+'.html');
      const pdf=await win.webContents.printToPDF(pdfOptions(options));
      await fs.promises.writeFile(name+'.pdf',pdf,{mode:0o600});
      total+=count;files.push({path:name+'.pdf',count});
    }
    if(!total||options.expectedPages!=null&&total!==options.expectedPages)throw Error('Incomplete PDF page count.');
    if(files.length===1)return await fs.promises.readFile(files[0].path);
    return await mergePdf(files);
  }finally{
    if(win&&!win.isDestroyed())win.destroy();
    await fs.promises.rm(dir,{recursive:true,force:true,maxRetries:4,retryDelay:80}).catch(error=>console.warn('PDF cleanup failed',error.message));
  }
}

module.exports={writePages,renderPdf,buildPdfHtml,validateSvgPage,pdfOptions,validateSize,validateDataUrl,MAX_PAGES};
