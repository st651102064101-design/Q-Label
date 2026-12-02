'use strict';
// Electron runtime: Ctrl+N opens the new-label wizard in the window it was pressed in and keeps its open document.
// Finishing a label opens it in its own window, taken from the standby window when that is ready.
process.env.QLABEL_STANDBY='1';
const {app,BrowserWindow}=require('electron');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-new-window-'));
app.setPath('appData',profile);
const templates=path.join(profile,'Bratender','templates');fs.mkdirSync(templates,{recursive:true});
fs.writeFileSync(path.join(templates,'Window fixture.json'),JSON.stringify({name:'Window fixture',width_mm:80,height_mm:50,dpi:203,elements:[{type:'text',text:'Original text',x_mm:3,y_mm:3,width_mm:25,height_mm:6,font_size_pt:18}]}));
fs.writeFileSync(path.join(profile,'Bratender','settings.json'),JSON.stringify({autoSaveEnabled:false,lastTemplate:'Window fixture.json',printer:'Fixture printer'}));
const timer=setTimeout(()=>{console.error('New window runtime timed out');app.exit(1);},120000);
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let first=null;
const realWindows=()=>BrowserWindow.getAllWindows().filter(w=>!w.isDestroyed()&&!w.__standby);
app.on('browser-window-created',(_,win)=>{
  win.on('show',()=>win.hide());
  win.webContents.setBackgroundThrottling(false);
  if(!first){first=win;win.webContents.once('did-finish-load',async()=>{
    try{
      const run=code=>win.webContents.executeJavaScript(code);
      for(let i=0;i<200;i++){if(await run('!appInitializing'))break;await wait(50);}
      await run(`(async()=>{hideProjectHome();openEditor(await window.zebra.loadTemplateRaw('Window fixture.json'));editorSel=0;editorSelection=new Set([0]);drawEditorCanvas();focusTextProperty(0,false);const input=document.getElementById('canvasTextEditor');input.value='Unsaved edit';input.dispatchEvent(new Event('input',{bubbles:true}));})()`);
      await wait(200);
      let standby=null;
      for(let i=0;i<300&&!standby;i++){standby=BrowserWindow.getAllWindows().find(w=>!w.isDestroyed()&&w.__standby&&w.__standbyReady)||null;if(!standby)await wait(100);}
      assert.ok(standby,'the standby window is ready');
      // Ctrl+N on an open document with unsaved changes asks about that document first.
      const realBefore=realWindows().length;
      const pressCtrlN=()=>{win.webContents.focus();win.webContents.sendInputEvent({type:'keyDown',keyCode:'N',modifiers:['control']});win.webContents.sendInputEvent({type:'keyUp',keyCode:'N',modifiers:['control']});};
      const waitFor=async code=>{for(let i=0;i<100;i++){if(await run(code))return true;await wait(50);}return false;};
pressCtrlN();
      assert.equal(await waitFor(`!!document.querySelector('[data-close-cancel]')`),true,'Ctrl+N asks about the open document');
      assert.equal(await run(`!!document.getElementById('newLabelWizard')?.open`),false,'the wizard waits for that answer');
await run(`document.querySelector('[data-close-cancel]').click()`);
      await wait(200);
      assert.equal(await run(`!!document.getElementById('newLabelWizard')?.open`),false,'Cancel opens no wizard');
      assert.equal(await run(`editing.elements[0].text`),'Unsaved edit','Cancel keeps the open document');
      // Discard: the wizard opens in this same window; no extra window appears.
      pressCtrlN();
      assert.equal(await waitFor(`!!document.querySelector('[data-close-discard]')`),true,'Ctrl+N asks again');
      await run(`document.querySelector('[data-close-discard]').click()`);
      assert.equal(await waitFor(`!!document.getElementById('newLabelWizard')?.open`),true,'Discard opens the wizard in this window');
      assert.equal(realWindows().length,realBefore,'Ctrl+N opens no extra window');
await run(`document.getElementById('newLabelWizard').close()`);
      // Finish: the finished label opens in its own window, from the standby window.
      const tpl={name:'Finished label',width_mm:80,height_mm:50,dpi:203,elements:[{type:'text',text:'Finished text',x_mm:3,y_mm:3,width_mm:25,height_mm:6,font_size_pt:18}]};
      
      const started=Date.now();
      await run(`window.zebra.openTemplateInNewWindow(${JSON.stringify(tpl)})`);
      let opened=null;
      for(let i=0;i<200&&!opened;i++){await wait(25);opened=realWindows().find(w=>w!==win&&w===standby)||null;if(opened){const text=await opened.webContents.executeJavaScript('(typeof editing!=="undefined"&&editing&&editing.elements[0]?editing.elements[0].text:"")').catch(()=>'');if(text!=='Finished text')opened=null;}}
      assert.ok(opened,'the finished label opened in the standby window');
      const elapsed=Date.now()-started;
      assert.ok(elapsed<1000,'Finish shows the new window in under 1 s, took '+elapsed+' ms');
      assert.notEqual(await run(`(editing&&editing.elements[0])?editing.elements[0].text:null`),'Finished text','the first window does not receive the finished label');
      console.log(JSON.stringify({passed:true,finishToWindowMs:elapsed}));
      clearTimeout(timer);app.exit(0);
    }catch(error){console.error(error.stack||error);clearTimeout(timer);app.exit(1);}
  });}
});
require('../gui/main');
