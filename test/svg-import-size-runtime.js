'use strict';
const {app}=require('electron');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
app.setPath('appData',fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-svg-import-size-')));
const timer=setTimeout(()=>app.exit(1),60000);
app.on('browser-window-created',(_event,win)=>{
  win.webContents.once('did-finish-load',async()=>{
    try{
      const run=code=>win.webContents.executeJavaScript(code),wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
      for(let i=0;i<100;i++){if(await run('!appInitializing'))break;await wait(100);}
      await run("hideProjectHome();editing={name:'SVG import sizing',width_mm:100,height_mm:60,dpi:203,margin_mm:{left:0,top:0},elements:[],values:{}};refreshEditorUI();drawEditorCanvas();");
      const result=await run(`(async()=>{
        const input=document.getElementById('imageFile'),svg='<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="#000"/></svg>',file=new File([svg],'small.svg',{type:'image/svg+xml'});
        Object.defineProperty(input,'files',{configurable:true,value:[file]});pendingImageFormat='svg';await input.onchange();
        const image=editing.elements[0];return{width_mm:image?.width_mm,height_mm:image?.height_mm,format:image?.source_format,bitmap:image?.bitmap_width};
      })()`);
      assert.equal(result.format,'svg');assert.equal(result.bitmap,1024);
      assert.ok(Math.abs(result.width_mm-16*25.4/96)<0.00005,'SVG width reflects its 16 CSS-pixel intrinsic size: '+JSON.stringify(result));
      assert.ok(Math.abs(result.height_mm-16*25.4/96)<0.00005,'SVG height reflects its 16 CSS-pixel intrinsic size: '+JSON.stringify(result));
      console.log('PASS SVG file import size',JSON.stringify(result));clearTimeout(timer);app.exit(0);
    }catch(error){console.error(error);clearTimeout(timer);app.exit(1);}
  });
});
require('../gui/main.js');
