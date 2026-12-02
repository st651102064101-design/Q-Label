'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {launch}=require('./helpers/chrome-runtime');
(async()=>{const browser=await launch();try{
  const ribbon=fs.readFileSync(path.join(__dirname,'../gui/ribbon.js'),'utf8');
  const suffixScript=ribbon.slice(ribbon.indexOf('// System measurement suffixes'));
  const renderer=fs.readFileSync(path.join(__dirname,'../gui/renderer.js'),'utf8');
  const start=renderer.indexOf('window.setMeasurementUnit=function');
  const end=renderer.indexOf('\n};',start)+3;
  await browser.evaluate(`document.body.innerHTML='<div class="field"><label>Paper width</label><input id="pageW" type="number"></div><div class="field"><label>Width</label><input id="dynamic" data-measure-unit="system" type="number"></div><div class="field"><label>Font width</label><input id="fixed" data-measure-unit="pt" type="number"></div><select id="setUnit"></select>';
    window.settings={unit:'mm'};window.editing={dpi:203,page:{width_mm:25.4}};window.UNITS={mm:{label:'mm'},in:{label:'in'},cm:{label:'cm'},mil:{label:'mil'},pt:{label:'pt'},dots:{label:'dots'}};
    window.el=id=>document.getElementById(id);window.measureUnit=()=>settings.unit;window.unitSuffix=u=>u||settings.unit;window.zebra={saveSettings:value=>window.saved=value};window.updateMeasureLabels=()=>{};window.readEditorIntoDraft=()=>{};window.touchEditor=()=>{};window.updateEditorPreview=()=>{};window.measurementUnitChanging=false;window.refreshEditorUI=()=>{document.getElementById('pageW').value=editing.page.width_mm/(settings.unit==='in'?25.4:1)};
    ${renderer.slice(start,end)}
    ${suffixScript}`);
  const result=await browser.evaluate(`(async()=>{await new Promise(r=>setTimeout(r,20));const picker=document.querySelector('#pageW + .unit-suffix select');picker.focus();picker.value='in';picker.dispatchEvent(new Event('change',{bubbles:true}));await new Promise(r=>setTimeout(r,20));const late=document.createElement('div');late.className='field';late.innerHTML='<label>Height</label><input data-measure-unit="system" type="number">';document.body.append(late);await new Promise(r=>setTimeout(r,20));return {unit:settings.unit,saved:window.saved.unit,physical:editing.page.width_mm,shown:Number(document.getElementById('pageW').value),dynamic:document.querySelector('#dynamic + .unit-suffix select')?.value,late:late.querySelector('select')?.value,fixed:!!document.querySelector('#fixed + .unit-suffix select'),label:picker.getAttribute('aria-label')};})()`);
  assert.deepEqual(result,{unit:'in',saved:'in',physical:25.4,shown:1,dynamic:'in',late:'in',fixed:false,label:'Measurement unit for Paper width'});
  assert.equal(browser.exceptions.length,0);console.log('PASS unit selectors save the preference, preserve dimensions, and update dynamic fields');
}finally{await browser.close();}})().catch(error=>{console.error(error);process.exitCode=1;});
