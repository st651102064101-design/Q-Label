'use strict';
const {app}=require('electron');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
app.setPath('appData',fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-modal-controls-')));
const timer=setTimeout(()=>app.exit(1),60000);
app.on('browser-window-created',(_event,win)=>{
  win.on('show',()=>win.hide());
  win.webContents.once('did-finish-load',async()=>{
    try{
      const setup=await win.webContents.executeJavaScript(`(async()=>{
        while(appInitializing)await new Promise(r=>setTimeout(r,50));
        hideProjectHome();autoSaveEnabled=false;
        editing={width_mm:60,height_mm:40,dpi:203,elements:[{type:'text',text:'Fixture',x_mm:2,y_mm:2,width_mm:20,height_mm:5}]};
        editorSel=0;editorSelection=new Set([0]);refreshEditorUI();openObjectProperties(0);
        const d=document.getElementById('objectProperties'),controls=d.querySelector('.modal-window-controls'),header=d.querySelector('header');
        const close=controls.querySelector('[aria-label="Close window"]');
        const headerRect=header.getBoundingClientRect(),closeRect=close.getBoundingClientRect();
        return {
          count:controls.children.length,
          minimize:!!controls.querySelector('[aria-label="Minimize window"]'),
          maximize:!!controls.querySelector('[aria-label="Maximize window"]'),
          top:Math.abs(closeRect.top-headerRect.top),
          right:Math.abs(headerRect.right-closeRect.right),
          height:closeRect.height
        };
      })()`);
      assert.equal(setup.count,1);
      assert.equal(setup.minimize,false);
      assert.equal(setup.maximize,false);
      assert.ok(setup.top<=1,'close button is flush with the header top');
      assert.ok(setup.right<=1,'close button is flush with the header right');
      assert.ok(setup.height>=30&&setup.height<=34);
      assert.equal(win.isMinimizable(),true,'the main window still allows minimize with a modal open');
      await win.webContents.executeJavaScript(`document.querySelector('#objectProperties header button[aria-label="Close"]').click()`);
      for(let i=0;i<50&&await win.webContents.executeJavaScript(`document.getElementById('objectProperties')?.open`);i++)await new Promise(resolve=>setTimeout(resolve,20));
      assert.equal(win.isDestroyed(),false,'dialog X does not close the main window while a modal is active');
      assert.equal(await win.webContents.executeJavaScript(`!document.getElementById('objectProperties')?.open`),true,'dialog X closes the active modal');
      console.log('PASS modal close-only chrome '+JSON.stringify(setup));
      clearTimeout(timer);app.exit(0);
    }catch(error){console.error(error);clearTimeout(timer);app.exit(1);}
  });
});
require('../gui/main');
