'use strict';
const {app}=require('electron'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const requestRendererDialog=require('../gui/renderer-dialog-bridge');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-modern-dialogs-'));
fs.mkdirSync(path.join(profile,'Documents'),{recursive:true});app.setPath('appData',profile);app.setPath('documents',path.join(profile,'Documents'));
setTimeout(()=>{console.error('Modern dialog runtime timed out');app.exit(1);},60000).unref();
app.on('browser-window-created',(_event,win)=>{
 win.webContents.setBackgroundThrottling(false);win.on('show',()=>win.hide());
 win.webContents.once('did-finish-load',async()=>{
  try{
   for(let i=0;i<400;i++){if(await win.webContents.executeJavaScript('!appInitializing'))break;await new Promise(resolve=>setTimeout(resolve,25));}
   const result=await win.webContents.executeJavaScript(`(async()=>{
     templates=[{file:'gone.json',name:'Gone',path:'C:\\\\Labels\\\\gone.json',missing:true,editable:true}];
     const previous=current?.file,opening=window.selectProjectTemplate('gone.json');
     for(let i=0;i<100&&!document.querySelector('.modern-confirm-dialog');i++)await new Promise(r=>setTimeout(r,10));
     const modal=document.querySelector('.modern-confirm-dialog');if(!modal||!modal.open)throw Error('Missing file did not open the in-app modal');
     const title=modal.querySelector('h2').textContent,message=modal.querySelector('p').textContent,cancel=modal.querySelector('[data-cancel]'),ok=modal.querySelector('[data-confirm]');
     if(title!=='File not found'||!message.includes('gone.json')||!cancel.hidden||document.activeElement!==ok)throw Error('Missing file modal content or focus is wrong');
     ok.click();if(await opening!==false||current?.file!==previous)throw Error('Missing file changed the active project');
     return {title,message,oneButton:true,activeProjectPreserved:true};
   })()`);
   for(const answer of [false,true]){
    const pending=requestRendererDialog(win.webContents,{title:'Table content does not fit',message:'Table A',confirmLabel:'Continue',cancelLabel:'Abort print job'});
    for(let i=0;i<100;i++){if(await win.webContents.executeJavaScript("!!document.querySelector('.modern-confirm-dialog[open]')"))break;await new Promise(resolve=>setTimeout(resolve,10));}
    await win.webContents.executeJavaScript(`document.querySelector('.modern-confirm-dialog [data-${answer?'confirm':'cancel'}]').click()`);
    if(await pending!==answer)throw Error('Main-to-renderer dialog returned the wrong result');
   }
   console.log('Modern dialogs runtime PASS '+JSON.stringify(result));win.destroy();app.exit(0);
  }catch(error){console.error(error.stack||error);win.destroy();app.exit(1);}
 });
});
require('../gui/main');
