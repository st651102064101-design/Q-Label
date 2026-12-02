'use strict';
// Electron runtime: a repeating key (held or stuck) must not paste or duplicate many times.
const {app}=require('electron');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-stuck-input-'));
const documents=path.join(profile,'Documents');fs.mkdirSync(documents);
app.setPath('appData',profile);app.setPath('documents',documents);
fs.writeFileSync(path.join(documents,'Stuck fixture.json'),JSON.stringify({name:'Stuck fixture',width_mm:100,height_mm:60,dpi:203,elements:[
  {type:'box',label:'Box 1',x_mm:10,y_mm:10,width_mm:40,height_mm:30,thickness_mm:.5},
  {type:'text',label:'Text 1',text:'Hello',font_family:'Arial',font_size_pt:12,x_mm:60,y_mm:20,text_box_width_mm:25}]}));
fs.mkdirSync(path.join(profile,'Bratender'),{recursive:true});
fs.writeFileSync(path.join(profile,'Bratender','settings.json'),JSON.stringify({autoSaveEnabled:false,printer:'Fixture printer'}));
const timer=setTimeout(()=>{console.error('Stuck input runtime timed out');app.exit(1);},90000);
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
app.on('browser-window-created',(_,win)=>{
  win.on('show',()=>win.hide());
  win.webContents.setBackgroundThrottling(false);
  win.webContents.once('did-finish-load',async()=>{
    try{
      const run=code=>win.webContents.executeJavaScript(code);
      for(let i=0;i<200;i++){if(await run('!appInitializing'))break;await wait(50);}
      const open=()=>run(`(async()=>{hideProjectHome();openEditor(await window.zebra.loadTemplateRaw('Stuck fixture.json'));editorSel=null;editorSelection=new Set();drawEditorCanvas();})()`);
      await open();await wait(300);
      win.webContents.focus();
      // 1. A repeating Ctrl+V pastes once.
      await open();await wait(300);
      await run(`editorSel=0;editorSelection=new Set([0]);copySelectedElement();`);
      const count=()=>run(`editing.elements.length`);
      const start=await count();
      const key=(type,modifiers)=>win.webContents.sendInputEvent({type,keyCode:'V',modifiers});
      key('keyDown',['control']);key('keyUp',['control']);
      await wait(100);
      for(let i=0;i<4;i++){key('keyDown',['control','isAutoRepeat']);await wait(30);}
      key('keyUp',['control']);
      await wait(200);
      assert.equal(await count(),start+1,'one press and four key repeats paste once');
      // 2. Holding Enter on a focused Duplicate button duplicates once.
      await run(`editorSel=0;editorSelection=new Set([0]);refreshEditorUI();`);
      const base=await count();
      await run(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^\\s*Duplicate\\s*$/.test(x.textContent)&&x.offsetParent);b.focus();return !!b;})()`);
      await run(`window.__enterSeen=[];document.addEventListener('keydown',e=>{if(e.key==='Enter')window.__enterSeen.push({repeat:e.repeat,prevented:e.defaultPrevented});},true);`);
      const enter=(modifiers)=>win.webContents.sendInputEvent({type:'keyDown',keyCode:'Return',modifiers});
      enter([]);win.webContents.sendInputEvent({type:'char',keyCode:'\r'});await wait(100);
      for(let i=0;i<4;i++){enter(['isAutoRepeat']);await wait(30);}
      win.webContents.sendInputEvent({type:'keyUp',keyCode:'Return'});
      await wait(200);
      const seen=await run(`window.__enterSeen`);
      assert.ok(seen.filter(e=>e.repeat).length>=4&&seen.filter(e=>e.repeat).every(e=>e.prevented),'every repeated Enter is stopped: '+JSON.stringify(seen));
      assert.ok(seen.filter(e=>!e.repeat).every(e=>!e.prevented),'the first Enter is not blocked');
      const got=await count();
      assert.equal(got,base+1,'Enter held on Duplicate duplicates once (from '+base+' to '+got+')');
      console.log(JSON.stringify({passed:true}));
      clearTimeout(timer);app.exit(0);
    }catch(error){console.error(error.stack||error);clearTimeout(timer);app.exit(1);}
  });
});
require('../gui/main');
