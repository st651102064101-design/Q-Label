'use strict';
// Electron runtime check (run with: npx electron test/page-setup-unit-switch-runtime.js):
// switching the measurement unit inside Page Setup changes only how the numbers are shown, never the stored millimetres.
const {app}=require('electron'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
app.setPath('appData',fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-unit-switch-')));
const timer=setTimeout(()=>{console.error('timeout');app.exit(1);},90000);
app.on('browser-window-created',(_e,win)=>{
  win.webContents.once('did-finish-load',async()=>{
    try{
      win.setSize(1300,900);
      const run=code=>win.webContents.executeJavaScript(code),wait=ms=>new Promise(r=>setTimeout(r,ms));
      for(let i=0;i<200&&await run('appInitializing');i++)await wait(50);
      const result=await run(`(async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms));
        window.prepareHotReload=()=>false;hideProjectHome();autoSaveEnabled=false;settings.unit='in';
        const W=73.914,H=53.086;
        editing={name:'u',width_mm:W-4,height_mm:H-4,dpi:609.6,unit:'in',elements:[{type:'text',x_mm:2,y_mm:2,width_mm:20,height_mm:5,text:'A'}],values:{},
          page:{enabled:true,unit:'in',width_mm:W,height_mm:H,rows:1,columns:1,left_mm:2,right_mm:2,top_mm:2,bottom_mm:2,gap_x_mm:0,gap_y_mm:0,manual_template:false,manual_gap:true}};
        refreshEditorUI();drawEditorCanvas();document.getElementById('pageSetupOpen').click();await wait(500);
        const d=document.getElementById('pageSetupDialog'),pick=()=>[...d.querySelectorAll('select')].filter(s=>[...s.options].some(o=>o.value==='cm'));
        const out={enabledSelects:pick().filter(s=>!s.disabled).length,allSelects:pick().length};
        for(const unit of ['cm','mm','in','cm']){const s=pick()[0];s.value=unit;s.dispatchEvent(new Event('change',{bubbles:true}));await wait(500);out[unit+(out[unit]?'2':'')]={unit:settings.unit,w:editing.width_mm,h:editing.height_mm,pw:editing.page.width_mm,ph:editing.page.height_mm,l:editing.page.left_mm,pageW:document.getElementById('pageW').value};}
        return out;})()`);
      assert.equal(result.enabledSelects,result.allSelects,'every unit selector can be used, also next to a calculated (greyed) size');
      for(const key of ['cm','mm','in','cm2']){const r=result[key];assert.ok(r,key);assert.equal(r.w,69.914,key+' label width keeps its exact millimetres');assert.equal(r.h,49.086,key+' label height');assert.equal(r.pw,73.914,key+' paper width');assert.equal(r.ph,53.086,key+' paper height');assert.equal(r.l,2,key+' margin');}
      assert.equal(result.cm.unit,'cm');assert.equal(result.cm.pageW,'7.39');
      console.log('PASS',JSON.stringify(result.cm));clearTimeout(timer);app.exit(0);
    }catch(e){console.error(e.stack);clearTimeout(timer);app.exit(1);}
  });
});
require(path.join(__dirname,'..','gui/main'));
