'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
function setup(t,library=require('../gui/own-template-library')){
 const dom=new JSDOM('<!doctype html><body></body>',{runScripts:'dangerously',pretendToBeVisual:true});t.after(()=>dom.window.close());
 const w=dom.window;w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
 w.QLabelOwnTemplateLibrary=library;
 w.QLabelTemplateLibraryCatalog={templates:library.templates.map(item=>({...item,id:'cloud:'+item.id,source:'cloud',thumbnail_url:'https://example.test/preview.png'}))};
 const standards=require('../gui/assets/template-browser/filters/standards.json');
 const industries=require('../gui/assets/template-browser/filters/industries.json');
 const shapes=require('../gui/assets/template-browser/filters/shapes.json');
 w.fetch=async url=>{const target=String(url);if(target.includes('Standards-Technology')||target.includes('standards.json'))return{ok:true,json:async()=>standards};if(target.includes('Industries.json')||target.includes('industries.json'))return{ok:true,json:async()=>industries};if(target.includes('FilterItems')||target.includes('shapes.json'))return{ok:true,json:async()=>shapes};return{ok:false,status:404,json:async()=>({})};};
 w.eval(fs.readFileSync(require.resolve('../gui/library-editability'),'utf8'));
 w.eval(fs.readFileSync(require.resolve('../gui/library-industry-batches-data'),'utf8'));
 w.eval(fs.readFileSync(require.resolve('../gui/library-industry-batches'),'utf8'));
 w.eval(fs.readFileSync(require.resolve('../gui/qlabel-brand-ui'),'utf8'));
 w.eval(fs.readFileSync(require.resolve('../gui/template-library-media'),'utf8'));
 w.eval(fs.readFileSync(require.resolve('../gui/template-browser-filter-catalog'),'utf8'));
 w.eval(fs.readFileSync(require.resolve('../gui/template-browser'),'utf8'));w.openTemplateBrowser();return {w,d:w.document.querySelector('dialog')};
}
// v0.1803 retired the external catalog. Test the installed library and keep
// legacy metadata checks separate so a passing search never requires a network.
function search(w,d,term){
 const input=d.querySelector('#tbSearch');
 input.value=term;input.dispatchEvent(new w.Event('input',{bubbles:true}));
 return [...d.querySelectorAll('.tb-card')];
}
test('industry search filters immediately and the packaged category metadata stays local',async t=>{
 const {w,d}=setup(t), filters=w.QLabelTemplateBrowserFilters;
 const data=await filters.loadCategories();
 assert.deepEqual(Object.keys(data),['Standards and Technology','Industries','Shapes and Orientation']);
 assert.match(filters.filterCategoryIconUrl('Standards and Technology'),/tab-icons\/standards\.svg$/);
 assert.match(filters.filterItemIconUrl('','AIAG'),/item-icons\/aiag\.svg$/);
 assert.match(filters.filterItemIconUrl('','Retail'),/item-icons\/retail\.svg$/);
 assert.ok(data.Industries.FilterItems.some(item=>item.Name==='Retail'));
 assert.equal(d.querySelector('#tbAddFilter'),null);
 assert.deepEqual(search(w,d,' Retail ').map(c=>c.dataset.id),['qlabel:shelf-3x2']);
 assert.equal(search(w,d,'').length,w.QLabelOwnTemplateLibrary.templates.length);
});
test('a same-name cloud catalog cannot duplicate or replace an installed card',t=>{
 const {w,d}=setup(t),local=w.QLabelOwnTemplateLibrary.templates;
 const cards=[...d.querySelectorAll('.tb-card')];
 assert.deepEqual(cards.map(c=>c.dataset.id).sort(),local.map(item=>item.id).sort());
 for(const item of local){
   const card=cards.find(c=>c.dataset.id===item.id);
   assert.equal(card.querySelector('strong').textContent,item.name);
   assert.equal(card.querySelector('small').textContent,item.description||'');
   assert.equal(card.querySelector('.tb-thumb img'),null);
 }
});
test('local previews use label geometry and accessible names without image files',t=>{
 const {w,d}=setup(t);
 for(const item of w.QLabelOwnTemplateLibrary.templates){
   const svg=d.querySelector('[data-id="'+item.id+'"] .tb-thumb svg');
   assert.equal(svg.getAttribute('aria-label'),item.name);
   assert.equal(svg.getAttribute('viewBox'),'0 0 '+item.width_mm+' '+item.height_mm);
   assert.equal(svg.getAttribute('role'),'img');
   assert.equal(svg.querySelector('image'),null);
   assert.ok(svg.querySelector('rect'));
 }
});
test('legacy S3 URLs normalize to the CDN without loading remote images in the browser',t=>{
 const {w,d}=setup(t);
 const url='https://bartender-template-s3-storage-gateway.s3.us-west-2.amazonaws.com/TemplateImages/previewLow/A4A+Label.png';
 assert.equal(w.QLabelLibraryMedia.normalizeLibraryMediaUrl(url),'https://bartender-images-cdn.bartendercloud.com/TemplateImages/previewLow/A4A+Label.png');
 assert.equal(d.querySelector('img[src^="https:"],image[href^="https:"]'),null);
});
test('no matches disables pagination and cancel closes without choosing an item',async t=>{
 const {w,d}=setup(t);d.close();
 const result=w.openTemplateBrowser(()=>assert.fail('unexpected pick'));
 assert.equal(search(w,d,'no matching template').length,0);
 assert.match(d.querySelector('#tbStatus').textContent,/0 - 0, of 0/);
 for(const id of ['#tbPrev','#tbNext'])assert.equal(d.querySelector(id).disabled,true);
 d.dispatchEvent(new w.Event('cancel'));d.close('cancel');
 assert.equal((await result).mode,'cancel');
 assert.equal(d.open,false);
});
test('search covers the label name, description, industry and size without changing the catalog',t=>{
 const library={templates:[
  {id:'h',name:'Code 128 Horizontal',description:'Barcode',industry:'Automotive',sizes:'3 x 1',source:'qlabel'},
  {id:'v',name:'Data Matrix Vertical',description:'Barcode',industry:'Retail',sizes:'1 x 3',source:'qlabel'}
 ]};
 const {w,d}=setup(t,library);
 for(const [term,ids] of [['code 128',['h']],['Horizontal',['h']],['retail',['v']],['Barcode',['h','v']],['1 x 3',['v']],['Barcode Automotive',['h']],['Automotive Retail',[]]]){
   assert.deepEqual(search(w,d,term).map(card=>card.dataset.id),ids,term);
 }
 assert.equal(library.templates.length,2);
});
test('pagination shows last page, resets scroll and search, and returns selected template once',async t=>{
 const {w,d}=setup(t,{templates:Array.from({length:480},(_,i)=>({id:String(i),name:'Template '+i,source:'qlabel'})),page_size:50});assert.equal(d.querySelectorAll('.tb-card').length,50);assert.ok([...d.querySelectorAll('#tbPages button')].some(b=>b.textContent==='10'));
 d.querySelector('#tbGrid').scrollTop=400;d.querySelector('#tbNext').click();assert.equal(d.querySelector('#tbGrid').scrollTop,0);assert.match(d.querySelector('#tbStatus').textContent,/51 - 100/);
 const search=d.querySelector('#tbSearch');search.value='Template 479';search.dispatchEvent(new w.Event('input'));assert.equal(d.querySelectorAll('.tb-card').length,1);assert.equal(d.querySelector('#tbPrev').disabled,true);
 let picked=0;d.close();const result=w.openTemplateBrowser(()=>picked++);d.querySelector('.tb-card').click();assert.equal(picked,1);assert.equal((await result).item.id,'0');
});
test('Label templates keeps scrolling inside the template grid without a dialog gutter',t=>{
 const {d}=setup(t),css=d.ownerDocument.querySelector('style').textContent;
 assert.match(css,/#templateBrowserDialog\.template-browser-dialog\[[^\]]*\]\s*\{[^}]*overflow:hidden!important/,'the open dialog overrides the global footer scrollbar rule');
 assert.match(css,/#templateBrowserDialog \.tb-grid\{[^}]*overflow:auto/,'the template list remains independently scrollable');
});
test('only verified Q-Label objects receive the editable badge',t=>{
 const {w,d}=setup(t);
 for(const card of d.querySelectorAll('.tb-card')){
  assert.equal(card.querySelector('.tb-editability').dataset.state,'editable');
  assert.equal(card.querySelector('.tb-editability').textContent,'Editable objects');
 }
 assert.equal(d.querySelectorAll('.tb-card').length,w.QLabelOwnTemplateLibrary.templates.length);
 for(const item of w.QLabelTemplateLibraryCatalog.templates)assert.equal(w.QLabelLibraryEditability.status(item),'preview-only');
});
test('industry batches preserve preview-only status for a cloud namesake',t=>{
 const {w,d}=setup(t),batches=w.QLabelIndustryBatches;
 const [installed]=search(w,d,'Retail');
 const cloud=w.QLabelTemplateLibraryCatalog.templates.find(item=>item.industry==='Retail');
 assert.equal(installed.querySelector('strong').textContent,cloud.name);
 const rows=[{...cloud,btw_file_name:'A4A Label.btw'}];
 const counts=batches.summarize(rows,w.QLabelLibraryEditability.status);
 assert.equal(counts.preview,1);assert.equal(counts.editable,0);
 assert.match(batches.sentence(['Retail'],counts),/Retail batch: 0 editable, 1 preview-only/);
 assert.notEqual(installed.dataset.id,cloud.id);
 assert.equal(search(w,d,'Defense').length,0);
});
test('Label templates dialog and Q LABEL product icon use green brand colors',t=>{
 const {d}=setup(t),css=d.ownerDocument.querySelector('style').textContent,svg=fs.readFileSync(require.resolve('../build/icon.svg'),'utf8');
 assert.match(d.querySelector('.tb-header strong')?.textContent,/Label templates/i);
 assert.doesNotMatch(d.textContent,/Template Manager/i);
 assert.match(css,/#16a34a|#15803d|#22c55e/i);assert.doesNotMatch(css,/#4f46e5|#4338ca|#6366f1/i);
 assert.match(svg,/#16a34a|#15803d|#22c55e/i);assert.doesNotMatch(svg,/#4f46e5|#818cf8/i);
 assert.ok(fs.existsSync(require.resolve('../build/icon.png')),'window icon png is present');
 const ico=fs.readFileSync(require.resolve('../build/icon.ico'));assert.equal(ico.readUInt16LE(2),1);assert.equal(ico.readUInt16LE(4),7);
});

test('The thumbnail and card body keep their size when many template rows share a short window',t=>{
 const {w}=setup(t);
 const css=[...w.document.querySelectorAll('style')].map(s=>s.textContent).join(' ');
 assert.match(css,/#templateBrowserDialog \.tb-grid\{[^}]*grid-auto-rows:max-content/);
 assert.match(css,/#templateBrowserDialog \.tb-thumb\{[^}]*flex:none/);
});
