'use strict';
const {app}=require('electron'),assert=require('node:assert/strict');
let started=false;
app.on('browser-window-created',(_,win)=>win.webContents.once('did-finish-load',async()=>{
 if(started||!win.webContents.getURL().endsWith('/gui/index.html'))return;started=true;
 try{
 const result=await win.webContents.executeJavaScript(`(async()=>{
  const nap=ms=>new Promise(r=>setTimeout(r,ms)),el=id=>document.getElementById(id),check=(ok,what)=>{if(!ok)throw Error(what)};
  while(appInitializing)await nap(35);
  hideProjectHome();settings.unit='mm';autoSaveEnabled=false;editing={name:'Layout fixture',dpi:203,width_mm:24,height_mm:20,margin_mm:{},elements:[{type:'text',text:'Kriangkrai',font_size_pt:24,x_mm:2,y_mm:2}],page:{enabled:true,manual_template:true,manual_gap:true,rows:2,columns:2,left_mm:3,right_mm:3,top_mm:2,bottom_mm:2,gap_x_mm:3,gap_y_mm:4,width_mm:75,height_mm:65}};
  refreshEditorUI();selectElement(0);drawEditorCanvas();await nap(80);
  const svg=liveOverlay(),ink=textInkBounds(svg,0,'Kriangkrai'),frame=svg.querySelector('[data-editor-overlay="0"] .sel');
  check(ink&&frame,'text frame missing');
  const y=Number(frame.getAttribute('y')),height=Number(frame.getAttribute('height'));
  check(Math.abs((ink.y-y)-(y+height-ink.y-ink.h))<.03,'Invisible text padding is unequal');
  el('pageSetupOpen').click();await nap(80);check(el('setupWizard').parentElement.classList.contains('setup-footer-start'),'Wizard should be in left action group');
  check(!el('pageRight').disabled&&!el('pageBottom').disabled,'Manual margins must be editable');
  el('tabPage').click();el('pageFitPaper').click();check(editing.page.width_mm===57&&editing.page.height_mm===48,'Fit paper must retain template size');
  check(el('pageFitPaperStatus').textContent==='Paper size: 75 × 65 mm → 57 × 48 mm.' && el('pageFitPaperStatus').getBoundingClientRect().height>0,'Changed paper size feedback must be visible on Page tab');
  el('pageFitPaper').click();check(el('pageFitPaperStatus').textContent==='Paper already fits: 57 × 48 mm.','Unchanged paper size feedback missing');
  check(!el('pagePreset')&&!el('pageFit'),'Removed Layout buttons should not be present');
  el('pageTemplateManual').click();
  check(el('pageRight').disabled&&el('pageBottom').disabled,'Automatic margins must mirror');
  const top=el('pageTop');top.value='1.789';top.dispatchEvent(new Event('input',{bubbles:true}));
  check(top.value==='1.78'&&editing.page.top_mm===1.78&&editing.page.bottom_mm===1.78,'Margin was not truncated and mirrored');
  el('setupWizard').click();check(el('pageSetupWizard').open,'Wizard did not open');
  check(document.querySelector('[name=pswMode]:checked').value==='custom','Wizard changed working stock by default');
  el('pswCols').value='3';el('pswRows').value='2';el('pswWidth').value='15';el('pswHeight').value='18';el('pswLeft').value='2';el('pswTop').value='3';el('pswGapX').value='2';el('pswGapY').value='1';
  el('pswFinish').click();check(!el('pageSetupWizard').open&&el('pageSetupDialog').open,'Finish must return to Page Setup');
  check(editing.page.width_mm===53&&editing.page.height_mm===43&&editing.page.manual_gap,'Wizard did not apply custom layout');
  el('setupCancel').click();check(editing.page.width_mm===75&&editing.page.rows===2,'Page Setup cancel did not restore document');
  return {passed:true};
 })()`);
 assert.equal(result.passed,true);console.log(result);app.exit(0);
 }catch(e){console.error(e.stack||e);app.exit(1);}
}));
const appRoot=process.env.QLABEL_PROBE_APP;
if(appRoot){
 const p=require('node:path');
 require(p.join(appRoot,'gui/startup-association')).startRegistration=()=>null;
 require(p.join(appRoot,'gui/main'));
}else require('../gui/main');
