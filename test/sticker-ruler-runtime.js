// Electron runtime check (not a unit test): rasterizes the sticker ruler in the real renderer at printer
// resolution and checks every millimetre mark lands on its own dot column. Run: npx electron test/sticker-ruler-runtime.js
const {app}=require('electron');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');

app.setPath('appData',fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-ruler-')));
const timeout=setTimeout(()=>{console.error('Sticker ruler runtime timed out');app.exit(1);},60000);
app.on('browser-window-created',(_,win)=>win.webContents.once('did-finish-load',async()=>{
  try{
    const result=await win.webContents.executeJavaScript(`(async()=>{
      const began=performance.now();while(!window.LabelPreview||!window.StickerRuler||appInitializing){if(performance.now()-began>45000)throw Error('Application startup timed out: '+JSON.stringify({preview:!!window.LabelPreview,ruler:!!window.StickerRuler}));await new Promise(resolve=>setTimeout(resolve,50));}
      const out={};
      for(const [unit,w,h] of [['mm',74,60],['in',76.2,50.8]]){
        const template={width_mm:w,height_mm:h,dpi:609.6,elements:StickerRuler.build(w,h,unit)};
        const canvas=await LabelPreview.rasterizeDesignSheetCanvas(template,{},null,{},{mode:'print'}),ctx=canvas.getContext('2d');
        const dpm=24,row=Math.round(0.6*dpm),pixels=ctx.getImageData(0,row,canvas.width,1).data;
        const runs=[];let start=-1;
        for(let x=0;x<=canvas.width;x++){const dark=x<canvas.width&&pixels[x*4]<128&&pixels[x*4+3]>127;if(dark&&start<0)start=x;if(!dark&&start>=0){runs.push((start+x-1)/2);start=-1;}}
        const expected=StickerRuler.marks(w,unit).map(m=>Math.min(Math.max(StickerRuler.TICK_MM/2,m.at),w-StickerRuler.TICK_MM/2)*dpm);
        const worst=expected.reduce((max,e,i)=>Math.max(max,Math.abs((runs[i]??1e9)-e)),0);
        out[unit]={canvas:[canvas.width,canvas.height],marks:runs.length,expected:expected.length,worstOffsetDots:+worst.toFixed(2),firstRuns:runs.slice(0,4)};
        if(runs.length!==expected.length||worst>1.5)throw Error('Ruler marks are not where they belong: '+JSON.stringify(out[unit]));
      }
      return out;
    })()`);
    fs.mkdirSync(path.join(__dirname,'..','test-results'),{recursive:true});
    fs.writeFileSync(path.join(__dirname,'..','test-results','sticker-ruler-runtime.json'),JSON.stringify(result,null,2));
    console.log(JSON.stringify(result,null,2));clearTimeout(timeout);app.exit(0);
  }catch(error){console.error(error.stack||error);clearTimeout(timeout);app.exit(1);}
}));
require('../gui/main');
