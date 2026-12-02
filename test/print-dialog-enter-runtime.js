'use strict';
// Electron runtime: Enter prints from the Print dialog (the button shows an Enter key), a held Enter prints once, and another focused button keeps its own Enter.
const {app}=require('electron');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-print-enter-'));
const documents=path.join(profile,'Documents');fs.mkdirSync(documents);
app.setPath('appData',profile);app.setPath('documents',documents);
fs.writeFileSync(path.join(documents,'Enter fixture.json'),JSON.stringify({name:'Enter fixture',width_mm:100,height_mm:60,dpi:203,elements:[{type:'text',label:'Text 1',text:'Hello',font_family:'Arial',font_size_pt:12,x_mm:10,y_mm:10,text_box_width_mm:30}]}));
fs.mkdirSync(path.join(profile,'Bratender'),{recursive:true});
fs.writeFileSync(path.join(profile,'Bratender','settings.json'),JSON.stringify({autoSaveEnabled:false,connType:'ip',ip:'127.0.0.1'}));
const timer=setTimeout(()=>{console.error('Print dialog Enter runtime timed out');app.exit(1);},90000);
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
app.on('browser-window-created',(_,win)=>{
  win.on('show',()=>win.hide());
  win.webContents.setBackgroundThrottling(false);
  win.webContents.once('did-finish-load',async()=>{
    try{
      const run=code=>win.webContents.executeJavaScript(code);
      for(let i=0;i<200;i++){if(await run('!appInitializing'))break;await wait(50);}
      await run(`(async()=>{hideProjectHome();openEditor(await window.zebra.loadTemplateRaw('Enter fixture.json'));editorSel=null;editorSelection=new Set();drawEditorCanvas();})()`);
      await wait(300);
      await run(`window.openPrintDialog()`);
      for(let i=0;i<100&&!await run(`!!document.getElementById('printDialog')?.open`);i++)await wait(50);
      assert.equal(await run(`!!document.getElementById('printDialog')?.open`),true,'the Print dialog is open');
      assert.equal(await run(`document.activeElement?.id`),'pdCopies','the dialog opens with focus in Copies, so Enter prints and does not press Cancel');
      const button=await run(`(()=>{const b=document.getElementById('pdPrint');return{key:!!b.querySelector('.pd-enter-key svg path'),icon:!!b.querySelector(':scope>svg path'),shortcut:b.getAttribute('aria-keyshortcuts'),text:b.textContent,title:b.title};})()`);
      assert.equal(button.key,true,'the Print button shows an Enter key icon: '+JSON.stringify(button));
      assert.equal(button.shortcut,'Enter');
      assert.match(button.text,/^Print ZPL/);
      assert.match(button.title,/\(Enter\)$/);
      // The icon is a small glyph on one line with the label, not a block that fills the button.
      const box=await run(`(()=>{const b=document.getElementById('pdPrint'),r=x=>{const q=x.getBoundingClientRect();return{w:q.width,h:q.height,top:q.top};};return{button:r(b),icon:r(b.querySelector(':scope>svg')),text:r(b.querySelector(':scope>span')),key:r(b.querySelector('.pd-enter-key')),cancel:r(document.getElementById('pdCancel'))};})()`);
      assert.ok(box.icon.w<=20&&box.icon.h<=20,'the printer icon is small: '+JSON.stringify(box));
      assert.ok(box.button.h<=48,'the Print button keeps a normal height: '+JSON.stringify(box));
      assert.ok(Math.abs(box.button.top-box.cancel.top)<=6||Math.abs(box.button.h-box.cancel.h)<=12,'the Print button lines up with Cancel: '+JSON.stringify(box));
      assert.ok(Math.abs((box.icon.top+box.icon.h/2)-(box.text.top+box.text.h/2))<=4&&Math.abs((box.key.top+box.key.h/2)-(box.text.top+box.text.h/2))<=4,'icon, label and Enter key sit on one line: '+JSON.stringify(box));
      // Count submits without sending anything to a printer.
      await run(`window.__submits=0;window.addEventListener('submit',e=>{if(e.target.id==='pdForm'){window.__submits++;e.preventDefault();e.stopImmediatePropagation();}},true);document.getElementById('pdPrint').disabled=false;`);
      win.webContents.focus();
      const press=(modifiers=[])=>win.webContents.sendInputEvent({type:'keyDown',keyCode:'Return',modifiers});
      const release=()=>win.webContents.sendInputEvent({type:'keyUp',keyCode:'Return'});
      const submits=()=>run(`window.__submits`);
      // Enter in a field prints.
      await run(`document.getElementById('pdCopies').focus()`);
      press();win.webContents.sendInputEvent({type:'char',keyCode:'\r'});release();await wait(150);
      assert.equal(await submits(),1,'Enter in the Copies field prints once');
      // Enter on a drop-down list prints too (it did nothing before).
      await run(`document.getElementById('pdPrinter').focus()`);
      press();release();await wait(150);
      assert.equal(await submits(),2,'Enter on the printer list prints');
      // A held Enter prints once.
      await run(`document.getElementById('pdCopies').focus()`);
      press();win.webContents.sendInputEvent({type:'char',keyCode:'\r'});await wait(100);
      for(let i=0;i<4;i++){press(['isAutoRepeat']);win.webContents.sendInputEvent({type:'char',keyCode:'\r'});await wait(30);}
      release();await wait(150);
      assert.equal(await submits(),3,'a held Enter prints once');
      // Another focused button keeps its own Enter: Cancel closes the dialog and does not print.
      await run(`document.getElementById('pdCancel').focus()`);
      press();win.webContents.sendInputEvent({type:'char',keyCode:'\r'});release();await wait(200);
      assert.equal(await submits(),3,'Enter on Cancel does not print');
      assert.equal(await run(`!!document.getElementById('printDialog')?.open`),false,'Enter on Cancel closes the dialog');
      console.log(JSON.stringify({passed:true}));
      clearTimeout(timer);app.exit(0);
    }catch(error){console.error(error.stack||error);clearTimeout(timer);app.exit(1);}
  });
});
require('../gui/main');
