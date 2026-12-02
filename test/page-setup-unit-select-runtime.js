'use strict';
// Electron runtime check (npx electron test/page-setup-unit-select-runtime.js): the unit selector beside a Page Setup field takes real
// keyboard input and keeps what was chosen. A refresh between its input and change events used to put the old unit back.
const {app}=require('electron'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
app.setPath('appData',fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-unit-select-')));
const timer=setTimeout(()=>{console.error('timeout');app.exit(1);},90000);
app.on('browser-window-created',(_e,win)=>{
  win.webContents.once('did-finish-load',async()=>{
    try{
      win.setSize(1300,900);win.show();win.focus();
      const run=code=>win.webContents.executeJavaScript(code),wait=ms=>new Promise(r=>setTimeout(r,ms));
      for(let i=0;i<200&&await run('appInitializing');i++)await wait(50);
      await run(`window.prepareHotReload=()=>false;hideProjectHome();autoSaveEnabled=false;settings.unit='in';
        const W=73.914,H=53.086;editing={name:'u',width_mm:W-4,height_mm:H-4,dpi:609.6,unit:'in',elements:[],values:{},page:{enabled:true,unit:'in',width_mm:W,height_mm:H,rows:1,columns:1,left_mm:2,right_mm:2,top_mm:2,bottom_mm:2,gap_x_mm:0,gap_y_mm:0,manual_template:false,manual_gap:true}};
        refreshEditorUI();drawEditorCanvas();document.getElementById('pageSetupOpen').click();`);
      await wait(600);
      const focus=()=>run(`(()=>{const d=document.getElementById('pageSetupDialog');d.querySelector('nav [role=tab]:nth-child(2)').click();const s=[...d.querySelectorAll('.unit-suffix select')].find(x=>x.getClientRects().length>0);s.focus();window.__s=s;return document.activeElement===s;})()`);
      const press=async key=>{win.webContents.sendInputEvent({type:'keyDown',keyCode:key});win.webContents.sendInputEvent({type:'keyUp',keyCode:key});await wait(500);return run(`({unit:settings.unit,shown:window.__s.value,w:editing.page.width_mm})`);};
      assert.ok(await focus(),'the selector takes focus');
      const down=await press('Down');assert.deepEqual([down.unit,down.shown],['mil','mil'],'the chosen unit is kept, not reset to the old one');
      assert.equal(down.w,73.914,'the paper keeps its exact millimetres');
      // keys again without focusing the selector in between: it must still hold the focus after each change
      const second=await press('Down'),third=await press('Down'),back=await press('Up');
      assert.deepEqual([second.unit,third.unit,back.unit],['pt','dots','pt'],'consecutive choices keep working');
      assert.ok(await run('document.activeElement===window.__s'),'the selector still has the focus');
      const up=await press('Up');up.unit==='mil'||assert.fail('Up from pt goes to mil');
      console.log('PASS',JSON.stringify({down,second,third,back,up}));clearTimeout(timer);app.exit(0);
    }catch(e){console.error(e.stack);clearTimeout(timer);app.exit(1);}
  });
});
require(path.join(__dirname,'..','gui/main'));
