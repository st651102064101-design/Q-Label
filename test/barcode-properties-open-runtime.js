'use strict';
const {app}=require('electron'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
app.setPath('appData',fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-properties-open-')));
const timer=setTimeout(()=>{console.error('Properties runtime timeout');app.exit(1);},60000);
app.on('browser-window-created',(_event,win)=>{
  win.webContents.on('console-message',(_e,level,message)=>{if(level>=2&&!message.includes('Electron Security Warning'))console.error('Renderer:',message);});
  win.webContents.once('did-finish-load',async()=>{
    try{
      const run=code=>win.webContents.executeJavaScript(code),wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
      for(let i=0;i<200&&await run('appInitializing');i++)await wait(50);
      await run(`window.prepareHotReload=()=>false;hideProjectHome();autoSaveEnabled=false;current=null;editing=SourceModel.migrate({name:'Barcode Properties',width_mm:100,height_mm:70,dpi:203,elements:[{type:'barcode128',text:'12345678',x_mm:20,y_mm:20,width_mm:40,height_mm:20,bar_height_mm:15,show_text:true}]});editorSel=0;editorSelection=new Set([0]);refreshEditorUI();drawEditorCanvas();`);
      const direct=await run(`(()=>{try{window.openObjectProperties(0);return{open:document.getElementById('objectProperties').open,title:document.querySelector('#objectProperties header strong')?.textContent};}catch(e){return{error:e.stack};}})()`);
      assert.equal(direct.error,undefined,'Properties opener must render without throwing: '+direct.error);assert.equal(direct.open,true);assert.equal(direct.title,'Barcode Properties');
      const close=async()=>{await run(`document.getElementById('objectProperties').close()`);await wait(100);};
      const hitPoint=async(hri=false)=>run(`(()=>{const svg=liveOverlay(),node=${hri?'true':'false'}?(svg.querySelector('[data-label-element="0"] [data-barcode-hri]')||svg.querySelector('[data-label-element="0"] text')):svg.querySelector('.hit[data-hit="0"]'),r=node.getBoundingClientRect();return{x:Math.round(r.x+r.width*.35),y:Math.round(r.y+r.height*${hri?'.5':'.25'})};})()`);
      const mouse=async(p,button='left',count=1)=>{win.webContents.sendInputEvent({type:'mouseDown',button,clickCount:count,...p});win.webContents.sendInputEvent({type:'mouseUp',button,clickCount:count,...p});await wait(80);};
      win.show();win.focus();await wait(150);await close();
      await mouse(await hitPoint(),'right');
      const properties=await run(`(()=>{const menu=document.querySelector('.object-context-menu'),button=[...menu.querySelectorAll('button')].find(b=>b.querySelector('.ocm-label')?.textContent==='Properties…');if(menu.hidden||!button)throw Error('Properties command is not available');const r=button.getBoundingClientRect();return{x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)};})()`);
      await mouse(properties);await wait(200);assert.equal(await run(`document.getElementById('objectProperties').open`),true,'real context-menu Properties opens the modal');
      for(const hri of [false,true]){await close();const point=await hitPoint(hri);await mouse(point,'left',1);await mouse(point,'left',2);await wait(250);assert.equal(await run(`document.getElementById('objectProperties').open`),true,(hri?'HRI':'bars')+' double-click opens Properties');assert.equal(await run(`document.querySelector('#objectProperties header strong').textContent`),'Barcode Properties');}
      assert.equal(await run(`document.querySelector('#objectProperties [name="sym.bcid"]')?.value`),'code128');
      if(process.env.QLABEL_PROPERTIES_SCREENSHOT)fs.writeFileSync(process.env.QLABEL_PROPERTIES_SCREENSHOT,(await win.webContents.capturePage()).toPNG());
      console.log('PASS direct, real context-menu Properties, bars/HRI double-click and Code 128 controls',JSON.stringify({version:await run('zebra.appVersion()')}));clearTimeout(timer);app.exit(0);
    }catch(error){console.error(error.stack);clearTimeout(timer);app.exit(1);}
  });
});
require(path.join(process.env.QLABEL_TEST_APP_ROOT||path.join(__dirname,'..'),'gui/main'));
