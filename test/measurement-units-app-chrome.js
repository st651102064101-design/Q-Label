'use strict';
const assert=require('node:assert/strict'),{launch}=require('./helpers/chrome-runtime');
(async()=>{const b=await launch();try{await b.loadQLabel();
  await b.evaluate(`hideProjectHome();autoSaveEnabled=false;editing={name:'Units',width_mm:25.4,height_mm:50.8,dpi:203,elements:[{type:'box',label:'Box',x_mm:25.4,y_mm:0,width_mm:25.4,height_mm:12.7}],page:{enabled:true,width_mm:101.6,height_mm:76.2,rows:1,columns:1,left_mm:0,right_mm:0,top_mm:0,bottom_mm:0,gap_x_mm:0,gap_y_mm:0,manual_template:true},stock:{type:'die-cut',liner_left_mm:1.27,liner_right_mm:1.27}};refreshEditorUI();document.getElementById('pageSetupOpen').click();document.getElementById('tabPage').click();`);
  await b.wait(100);
  const page=await b.evaluate(`(()=>{const before=editing.page.width_mm,s=document.querySelector('#pageW + .unit-suffix select');if(!s)return {error:'missing page selector'};s.value='in';s.dispatchEvent(new Event('change',{bubbles:true}));return {before,after:editing.page.width_mm,display:Number(document.getElementById('pageW').value),unit:settings.unit};})()`);
  assert.deepEqual(page,{before:101.6,after:101.6,display:4,unit:'in'});
  await b.evaluate(`document.getElementById('setupCancel').click();`);await b.wait(100);
  const restored=await b.evaluate(`({unit:settings.unit,width:editing.page.width_mm})`);assert.deepEqual(restored,{unit:'in',width:101.6});
  await b.evaluate(`openObjectProperties(0);document.querySelector('#objectProperties [data-property-page="Position"]').click();`);await b.wait(100);
  const position=await b.evaluate(`(()=>{const input=document.querySelector('[name="position.x"]'),s=input?.parentElement.querySelector('.unit-suffix select');if(!s)return {error:'missing position selector'};const before=editing.elements[0].x_mm;s.value='mm';s.dispatchEvent(new Event('change',{bubbles:true}));return {before,after:editing.elements[0].x_mm,display:Number(document.querySelector('[name="position.x"]').value),unit:settings.unit};})()`);
  assert.deepEqual(position,{before:25.4,after:25.4,display:25.4,unit:'mm'});
  // Finish the synthetic document before opening the wizard. Otherwise the
  // unit change leaves a dirty draft and navigation waits for Save/Discard.
  await b.evaluate(`new Promise(resolve=>{
    const dialog=document.querySelector('#objectProperties');
    dialog.addEventListener('close',()=>resolve(true),{once:true});
    dialog.querySelector('header [aria-label="Close"]').click();
  })`);
  await b.evaluate(`
    window.finalizeSaveAsCopy({file:'Units.qlabel'});
    openNewLabelWizard();`);await b.wait(100);
  assert.equal(await b.evaluate("document.getElementById('newLabelWizard').open"),true);
  const wizard=await b.evaluate(`(()=>{const w=document.getElementById('nwWidth'),s=w?.parentElement.querySelector('.unit-suffix select');if(!s)return {error:'missing wizard selector'};const before=Number(w.value);s.value='in';s.dispatchEvent(new Event('change',{bubbles:true}));return {before,after:Number(w.value),unit:settings.unit};})()`);
  assert.equal(wizard.unit,'in');assert.ok(Math.abs(wizard.before-101.6)<.001);assert.ok(Math.abs(wizard.after-4)<.001);
  assert.deepEqual(b.exceptions,[]);console.log('PASS Page Setup, Properties and wizard unit changes preserve physical dimensions');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
