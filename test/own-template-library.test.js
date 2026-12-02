'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const bwip=require('bwip-js');
const library=require('../gui/own-template-library');

test('Q LABEL ships five original label designs plus two sticker size rulers, each its own work',()=>{
 assert.ok(library.templates.length>=1&&library.templates.length<=7,`${library.templates.length} templates`);
 assert.deepEqual(library.templates.filter(item=>item.ruler_unit).map(item=>[item.id,item.ruler_unit,item.print_actual_size]),[['qlabel:sticker-ruler-mm','mm',true],['qlabel:sticker-ruler-in','in',true]]);
 assert.equal(library.count,library.templates.length);
 assert.equal(new Set(library.templates.map(item=>item.id)).size,library.templates.length,'ids are unique');
 for(const item of library.templates){
  assert.match(item.id,/^qlabel:/);assert.equal(item.source,'qlabel');
  assert.ok(item.name&&item.description&&item.industry,item.id);
  assert.ok(item.elements.length>=3,`${item.id} has objects`);
  assert.ok(Math.abs(item.width_in*25.4-item.width_mm)<0.01&&Math.abs(item.height_in*25.4-item.height_mm)<0.01,`${item.id} inch and mm sizes agree`);
 }
});
test('every object sits on its label and every barcode encodes its own sample',()=>{
 for(const item of library.templates){
  const names=new Set();
  for(const element of item.elements){
   assert.ok(element.x_mm>=0&&element.y_mm>=0&&element.x_mm+element.width_mm<=item.width_mm+0.01&&element.y_mm+element.height_mm<=item.height_mm+0.01,`${item.id} ${element.name} fits the label`);
   assert.ok(!names.has(element.name),`${item.id} ${element.name} is unique`);names.add(element.name);
   if(element.barcode_spec)assert.doesNotThrow(()=>bwip.raw({bcid:element.barcode_spec.bcid,text:element.barcode_spec.text}),`${item.id} ${element.name}`);
  }
 }
});
test('the shipping label carries a GS1-128 SSCC whose check digit is correct',()=>{
 const shipping=library.templates.find(item=>item.id==='qlabel:shipping-4x6');
 const barcode=shipping.elements.find(element=>element.barcode_spec?.bcid==='gs1-128');
 const digits=barcode.barcode_spec.text.replace(/\D/g,'').slice(2);
 assert.equal(digits.length,18);
 let sum=0;[...digits.slice(0,17)].reverse().forEach((digit,index)=>{sum+=Number(digit)*(index%2===0?3:1);});
 assert.equal(Number(digits[17]),(10-sum%10)%10);
});
test('the library names no third-party product, brand or file format',()=>{
 const text=JSON.stringify(library);
 assert.doesNotMatch(text,/bartender|seagull|zebra|amazon|walmart|\.btw|bartendercloud/i);
});
test('no colour is stored: Zebra prints black and white',()=>{
 for(const item of library.templates)for(const element of item.elements)for(const key of ['fill_color','stroke_color','text_color','text_background']){
  if(element[key]!==undefined)assert.ok(['#000000','none'].includes(element[key]),`${item.id} ${element.name} ${key}=${element[key]}`);
 }
});
test('startup loads the own library and no longer loads the third-party catalog',()=>{
 const source=fs.readFileSync(require.resolve('../gui/document-launch-defer.js'),'utf8');
 assert.match(source,/'own-template-library\.js'/);
 assert.doesNotMatch(source,/template-library-catalog/);
});

function browser(t){
 const dom=new JSDOM('<!doctype html><body></body>',{runScripts:'dangerously',pretendToBeVisual:true});t.after(()=>dom.window.close());
 const w=dom.window;w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
 w.fetch=async()=>({ok:false,status:404,json:async()=>({})});
 w.eval(fs.readFileSync(require.resolve('../gui/own-template-library'),'utf8'));
 w.QLabelTemplateLibraryCatalog={templates:[{id:'cloud:Third party',name:'Third party',description:'x',industry:'Retail',source:'cloud',btw_file_name:'Third party.btw'}],page_size:50};
 for(const file of ['library-editability','qlabel-brand-ui','template-browser'])w.eval(fs.readFileSync(require.resolve('../gui/'+file),'utf8'));
 return w;
}
test('the browser lists only the own templates, all editable, even if a third-party catalog is present',t=>{
 const w=browser(t);void w.openTemplateBrowser();
 const cards=[...w.document.querySelectorAll('.tb-card')];
 assert.equal(cards.length,library.templates.length);
 assert.ok(cards.every(card=>card.dataset.id.startsWith('qlabel:')),'no third-party card is listed');
 assert.ok(cards.every(card=>card.querySelector('.tb-editability').textContent==='Editable objects'));
 assert.match(w.document.querySelector('#tbStatus').textContent,new RegExp(`of ${library.templates.length} templates found`));
});
test('clicking an own card returns the template with its objects',async t=>{
 const w=browser(t);const result=w.openTemplateBrowser();
 w.document.querySelector('.tb-card[data-id="qlabel:asset-tag-2x1"]').click();
 const picked=(await result).item;assert.equal(picked.id,'qlabel:asset-tag-2x1');assert.ok(picked.elements.length>=3);
});
test('every barcode carries its own valid bitmap so no print or preview path needs outside data',()=>{
 const bitmap=require('../gui/bitmap');
 for(const item of library.templates)for(const element of item.elements.filter(entry=>entry.barcode_spec)){
  assert.equal(bitmap.isValidRaster(element),true,`${item.id} ${element.name} has a valid bitmap`);
  assert.ok(element.bitmap_hex.replace(/0/g,'').length>0,`${item.id} ${element.name} bitmap is not empty`);
 }
});
test('search narrows the list and an empty search result stays safe',t=>{
 const w=browser(t);void w.openTemplateBrowser();
 const search=w.document.querySelector('#tbSearch');
 search.value='shipping';search.dispatchEvent(new w.Event('input'));
 assert.deepEqual([...w.document.querySelectorAll('.tb-card')].map(card=>card.dataset.id),['qlabel:shipping-4x6']);
 search.value='nothing matches this';search.dispatchEvent(new w.Event('input'));
 assert.equal(w.document.querySelectorAll('.tb-card').length,0);
 assert.match(w.document.querySelector('#tbStatus').textContent,/0 - 0, of 0 templates found/);assert.equal(w.document.querySelector('#tbNext').disabled,true);
});
test('each card draws its own label from the template objects, with no picture file or network request',t=>{
 const w=browser(t);void w.openTemplateBrowser();
 for(const card of w.document.querySelectorAll('.tb-card')){
  assert.ok(card.querySelector('.tb-thumb svg'),`${card.dataset.id} has a drawn thumbnail`);
  assert.equal(card.querySelector('.tb-thumb img'),null);
 }
 assert.doesNotMatch(w.document.documentElement.innerHTML.split('http://www.w3.org/2000/svg').join(''),/https?:\/\//,'the dialog references no outside address');
});
test('the browser offers no third-party filter, catalog or preview controls',t=>{
 const w=browser(t);void w.openTemplateBrowser();
 for(const id of ['#tbAddFilter','#tbEditableOnly','#tbFilterToggle','#tbBatch'])assert.equal(w.document.querySelector(id),null,id);
 assert.equal(w.QLabelTemplateBrowserFilters,undefined);assert.equal(w.QLabelLibraryMedia,undefined);
});
