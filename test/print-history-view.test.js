const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {JSDOM}=require('jsdom');
test('print history defaults to rows, switches to grid, and searches printed text',async()=>{
 const dom=new JSDOM('<div id="historyBox"><div id="historyList"></div></div>');
 const document=dom.window.document;
 const history=[{ts:1,templateName:'Shipping',count:2,payload:{template:{elements:[{text:'Blue widget'}]}}},{ts:2,templateName:'Inventory',count:1,payload:{template:{elements:[{text:'Red carton'}]}}}];
 const source=fs.readFileSync(require.resolve('../gui/renderer'),'utf8');
 const code=source.slice(source.indexOf('function renderHistory() {'),source.indexOf('\nasync function reprint(',source.indexOf('function renderHistory() {')));
 let viewed=-1;
 const ctx={document,history,HISTORY_ROW_HEIGHT:34,HISTORY_GRID_PAGE:60,setTimeout,clearTimeout,requestAnimationFrame:fn=>fn(),el:id=>document.getElementById(id),t:key=>key,liveHistorySvg:()=>'',showHistoryPreview:index=>{viewed=index;},reprint(){}};
 vm.runInNewContext(code+';renderHistory()',ctx);
 const list=document.getElementById('historyList');
 assert.equal(list.dataset.view,'list');assert.equal(list.querySelectorAll('.hist-row').length,2);
 document.querySelector('[data-history-view="grid"]').click();assert.equal(list.dataset.view,'grid');
 const search=document.querySelector('#historySearch');search.value='blue widget';search.dispatchEvent(new dom.window.Event('input'));await new Promise(r=>setTimeout(r,200));
 assert.equal(list.querySelectorAll('.hist-item').length,1);assert.match(list.textContent,/Shipping/);
 search.value='red carton';search.dispatchEvent(new dom.window.Event('input'));await new Promise(r=>setTimeout(r,200));
 list.querySelector('.hist-thumb').click();assert.equal(viewed,1,'filtered actions retain the original history index');
 search.value='no matches';search.dispatchEvent(new dom.window.Event('input'));await new Promise(r=>setTimeout(r,200));assert.equal(list.querySelectorAll('.hist-item').length,0);assert.match(list.textContent,/No matching/i);
 dom.window.close();
});

test('history search reads printed data without inspecting embedded bitmap content',async()=>{
 const dom=new JSDOM('<div id="historyBox"><div id="historyList"></div></div>');
 const document=dom.window.document;
 const image={type:'image'};
 const largeBitmap='AB'.repeat(2_000_000);let bitmapReads=0;
 Object.defineProperty(image,'bitmap_hex',{enumerable:true,get(){bitmapReads++;return largeBitmap;}});
 Object.defineProperty(image,'color_image_data',{enumerable:true,get(){throw new Error('embedded image must not be inspected');}});
 const history=[{ts:1,templateName:'Shipment',count:1,payload:{template:{elements:[image,{type:'text',text:'Packed goods'}]},data:{sku:'SKU-987'},rows:[{customer:'Orchid market'}],multiItems:[{value:'Carton twelve'}]}}];
 const source=fs.readFileSync(require.resolve('../gui/renderer'),'utf8');
 const code=source.slice(source.indexOf('function renderHistory() {'),source.indexOf('\nasync function reprint(',source.indexOf('function renderHistory() {')));
 const ctx={document,history,HISTORY_ROW_HEIGHT:34,HISTORY_GRID_PAGE:60,setTimeout,clearTimeout,requestAnimationFrame:fn=>fn(),el:id=>document.getElementById(id),t:key=>key,liveHistorySvg:()=>'',showHistoryPreview(){},reprint(){}};
 vm.runInNewContext(code+';renderHistory()',ctx);
 const search=document.querySelector('#historySearch');
 for(const term of ['packed goods','sku-987','orchid market','carton twelve']){
   search.value=term;search.dispatchEvent(new dom.window.Event('input'));await new Promise(r=>setTimeout(r,200));
   assert.equal(document.querySelectorAll('.hist-row').length,1,term);
 }
 assert.equal(bitmapReads,0,'search never reads the multi-megabyte bitmap');
 dom.window.close();
});
