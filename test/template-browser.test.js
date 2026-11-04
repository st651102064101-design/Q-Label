'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
function setup(t){
 const dom=new JSDOM('<!doctype html><body></body>',{runScripts:'dangerously',pretendToBeVisual:true});t.after(()=>dom.window.close());
 const w=dom.window;w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
 w.QLabelTemplateLibraryCatalog={templates:Array.from({length:480},(_,i)=>({id:String(i),name:'Template '+i,description:'Description',industry:i%2?'Retail':'Automotive',source:'cloud',thumbnail_url:'https://example.test/preview.png'})),page_size:50};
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
test('Add Filter uses Q LABEL category tabs and filters industry tiles immediately',async t=>{
 const {w,d}=setup(t);w.prompt=()=>{throw Error('prompt must not be used');};d.querySelector('#tbAddFilter').click();
 await new Promise(resolve=>setImmediate(resolve));
 const modal=w.document.querySelector('.tb-filter-dialog');assert.ok(modal);assert.deepEqual([...modal.querySelectorAll('[role=tab]')].map(x=>x.textContent.trim()),['Standards and Technology','Industries','Shapes and Orientation']);
 assert.match(modal.querySelector('.tb-filter-tab-icon')?.src,/assets\/template-browser\/tab-icons\/standards\.svg/i);
 assert.match(modal.querySelector('.tb-filter-option-image')?.src,/assets\/template-browser\/item-icons\/aiag\.svg/i);
 assert.doesNotMatch(modal.textContent,/bartendercloud|BarTender|Template Manager/i);
 modal.querySelector('[data-filter-category="Industries"]').click();
 const retail=modal.querySelector('[data-filter-value="Retail"]');assert.ok(retail);retail.click();
 assert.match(d.querySelector('#tbStatus').textContent,/240 templates/);assert.equal(d.querySelector('.tb-tag').textContent,'Retail');assert.equal(w.document.querySelector('.tb-filter-dialog'),null,'choosing a filter closes the dialog');const chip=d.querySelector('.tb-chip');assert.equal(chip.querySelector('span:not(.tb-chip-icon):not(.tb-chip-x)').textContent,'Retail');assert.match(chip.querySelector('img').src,/item-icons\/retail\.svg/i);chip.click();assert.match(d.querySelector('#tbStatus').textContent,/480 templates/);
});
test('the cloud catalog does not repeat an installed copy of the same file',t=>{
 const {w,d}=setup(t);d.close();
 const localId='local:c:\\programdata\\seagull\\printstation\\wwwroot\\templates\\military\\mil-std-130\\a4a label.btw';
 w.QLabelTemplateLibraryCatalog.templates=[
  {id:'cloud:A4A Label',name:'A4A  Label',description:'Example A4A labels for a part (UII Construct #1) with Data Matrix symbols',industry:'Defense',source:'cloud',cloud_name:'A4A Label',btw_file_name:'A4A Label.btw',thumbnail_url:'https://bartender-template-s3-storage-gateway.s3.us-west-2.amazonaws.com/TemplateImages/previewLow/A4A+Label.png'},
  {id:localId,name:'A4A Label',description:'A4A Label (Military)',industry:'Defense',source:'local',relative_path:'C:\\ProgramData\\Seagull\\PrintStation\\wwwroot\\Templates\\Military\\MIL-STD-130\\A4A Label.btw',btw_file_name:'A4A Label.btw',thumbnail_url:''}
 ];
 w.openTemplateBrowser();
 const cards=[...d.querySelectorAll('.tb-card')];
 assert.equal(cards.length,1);
 assert.equal(cards[0].dataset.id,'cloud:A4A Label');
 assert.equal(cards[0].querySelector('small').textContent,'Example A4A labels for a part (UII Construct #1) with Data Matrix symbols');
 assert.equal(cards[0].querySelector('.tb-editability').textContent,'Preview only');
 assert.equal(cards[0].querySelector('.tb-thumb img').src,'https://bartender-images-cdn.bartendercloud.com/TemplateImages/previewLow/A4A+Label.png');
});
test('an installed card without one matching cloud preview keeps the text fallback',t=>{
 const {w,d}=setup(t);d.close();
 const localId='local:c:\\programdata\\seagull\\printstation\\wwwroot\\templates\\military\\mil-std-130\\a4a label.btw';
 const local={id:localId,name:'A4A Label',description:'A4A Label (Military)',industry:'Defense',source:'local',relative_path:'C:\\ProgramData\\Seagull\\PrintStation\\wwwroot\\Templates\\Military\\MIL-STD-130\\A4A Label.btw',thumbnail_url:''};
 w.QLabelTemplateLibraryCatalog.templates=[
  {id:'cloud:one',name:'One',industry:'Defense',source:'cloud',cloud_name:'One',btw_file_name:'Shared.btw',thumbnail_url:'https://example.test/one.png'},
  {id:'cloud:two',name:'Two',industry:'Defense',source:'cloud',cloud_name:'Two',btw_file_name:'Shared.btw',thumbnail_url:'https://example.test/two.png'},
  {...local,btw_file_name:'Shared.btw'}
 ];
 w.openTemplateBrowser();
 assert.equal([...d.querySelectorAll('.tb-card')].find(item=>item.dataset.id===localId),undefined);
 d.close();
 w.QLabelTemplateLibraryCatalog.templates=[
  {id:'cloud:other',name:'Other',industry:'Defense',source:'cloud',cloud_name:'Other',btw_file_name:'Other.btw',thumbnail_url:'https://example.test/other.png'},
  {...local,btw_file_name:'Only.btw'}
 ];
 w.openTemplateBrowser();
 const card=[...d.querySelectorAll('.tb-card')].find(item=>item.dataset.id===localId);
 assert.equal(card.querySelector('.tb-thumb img'),null);
 assert.equal(card.querySelector('.tb-thumb-fallback').textContent,'Label preview');
});
test('browser uses the public CDN for protected S3 preview images',t=>{
 const {w,d}=setup(t);d.close();w.QLabelTemplateLibraryCatalog.templates[0].thumbnail_url='https://bartender-template-s3-storage-gateway.s3.us-west-2.amazonaws.com/TemplateImages/previewLow/A4A+Label.png';w.openTemplateBrowser();
 assert.equal(d.querySelector('.tb-thumb img').src,'https://bartender-images-cdn.bartendercloud.com/TemplateImages/previewLow/A4A+Label.png');
});
test('filter dialog closes with Escape and no matches remains safe',async t=>{
 const {w,d}=setup(t);d.querySelector('#tbAddFilter').click();await new Promise(resolve=>setImmediate(resolve));const modal=w.document.querySelector('.tb-filter-dialog');
 modal.querySelector('[data-filter-category="Shapes and Orientation"]').click();assert.ok(modal.querySelector('[data-filter-value="Horizontal"]'));
 modal.querySelector('.tb-filter-close').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert.equal(w.document.querySelector('.tb-filter-dialog'),null);assert.equal(d.open,true);assert.equal(w.document.activeElement,d.querySelector('#tbAddFilter'));
 const search=d.querySelector('#tbSearch');search.value='no matching template';search.dispatchEvent(new w.Event('input'));assert.equal(d.querySelectorAll('.tb-card').length,0);assert.match(d.querySelector('#tbStatus').textContent,/0 - 0/);assert.equal(d.querySelector('#tbNext').disabled,true);
});
test('standard, industry, and orientation filters combine across categories',async t=>{
 const {w,d}=setup(t);d.close();w.QLabelTemplateLibraryCatalog.templates=[
  {id:'h',name:'Code 128 Horizontal',description:'Barcode',industry:'Automotive',width_in:3,height_in:1,source:'cloud'},
  {id:'v',name:'Data Matrix Vertical',description:'Barcode',industry:'Retail',width_in:1,height_in:3,source:'cloud'}
 ];w.openTemplateBrowser();
 const pick=async(category,value)=>{d.querySelector('#tbAddFilter').click();await new Promise(resolve=>setImmediate(resolve));const modal=w.document.querySelector('.tb-filter-dialog');modal.querySelector(`[data-filter-category="${category}"]`).click();modal.querySelector(`[data-filter-value="${value}"]`).click();assert.equal(w.document.querySelector('.tb-filter-dialog'),null);};
 await pick('Standards and Technology','Code 128');
 await pick('Shapes and Orientation','Horizontal');
 assert.match(d.querySelector('#tbStatus').textContent,/1 templates found/);assert.equal(d.querySelector('.tb-card').dataset.id,'h');
 await pick('Industries','Retail');assert.match(d.querySelector('#tbStatus').textContent,/0 templates found/);
});
test('pagination shows last page, resets scroll and search, and returns selected template once',async t=>{
 const {w,d}=setup(t);assert.equal(d.querySelectorAll('.tb-card').length,50);assert.ok([...d.querySelectorAll('#tbPages button')].some(b=>b.textContent==='10'));
 d.querySelector('#tbGrid').scrollTop=400;d.querySelector('#tbNext').click();assert.equal(d.querySelector('#tbGrid').scrollTop,0);assert.match(d.querySelector('#tbStatus').textContent,/51 - 100/);
 const search=d.querySelector('#tbSearch');search.value='Template 479';search.dispatchEvent(new w.Event('input'));assert.equal(d.querySelectorAll('.tb-card').length,1);assert.equal(d.querySelector('#tbPrev').disabled,true);
 let picked=0;d.close();const result=w.openTemplateBrowser(()=>picked++);d.querySelector('.tb-card').click();assert.equal(picked,1);assert.equal((await result).item.id,'0');
});
test('Label templates keeps scrolling inside the template grid without a dialog gutter',t=>{
 const {d}=setup(t),css=d.ownerDocument.querySelector('style').textContent;
 assert.match(css,/#templateBrowserDialog\.template-browser-dialog\[[^\]]*\]\s*\{[^}]*overflow:hidden!important/,'the open dialog overrides the global footer scrollbar rule');
 assert.match(css,/#templateBrowserDialog \.tb-grid\{[^}]*overflow:auto/,'the template list remains independently scrollable');
});
test('Label templates marks verified editable templates and can show only those cards',t=>{
 const {w,d}=setup(t);d.close();
 const localId='local:c:\\programdata\\seagull\\printstation\\wwwroot\\templates\\military\\mil-std-130\\a4a label.btw';
 w.QLabelTemplateLibraryCatalog.templates=[
  {id:'cloud:A4A Label',name:'A4A  Label',description:'Cloud copy',industry:'Defense',source:'cloud',cloud_name:'A4A Label',btw_file_name:'A4A Label.btw'},
  {id:'cloud:Accessory Box',name:'Accessory Box',description:'Retail box',industry:'Retail',source:'cloud',cloud_name:'Accessory Box'},
  {id:localId,name:'A4A Label',description:'A4A Label (Military)',industry:'Defense',source:'local',relative_path:'C:\\ProgramData\\Seagull\\PrintStation\\wwwroot\\Templates\\Military\\MIL-STD-130\\A4A Label.btw'}
 ];
 w.openTemplateBrowser();
 const cards=[...d.querySelectorAll('.tb-card')];
 assert.equal(cards.length,2);
 assert.equal(cards.find(card=>card.dataset.id===localId),undefined);
 assert.equal(cards.find(card=>card.dataset.id==='cloud:A4A Label').querySelector('.tb-editability').textContent,'Preview only');
 assert.equal(d.querySelector('#tbEditableOnly svg').getAttribute('viewBox'),'0 0 24 24');
 d.querySelector('#tbEditableOnly').click();
 const editable=[...d.querySelectorAll('.tb-card')];
 assert.equal(editable.length,1);
 assert.equal(editable[0].dataset.id,localId);
 assert.equal(editable[0].querySelector('.tb-editability').textContent,'Editable objects');
});
test('an industry filter shows that filter batch without marking a same-name cloud card editable',async t=>{
 const {w,d}=setup(t);d.close();
 const localId='local:c:\\programdata\\seagull\\printstation\\wwwroot\\templates\\military\\mil-std-130\\a4a label.btw';
 w.QLabelTemplateLibraryCatalog.templates=[
  {id:'cloud:A4A Label',name:'A4A  Label',industry:'Defense',source:'cloud',cloud_name:'A4A Label',btw_file_name:'A4A Label.btw'},
  {id:localId,name:'A4A Label',industry:'Defense',source:'local',relative_path:'C:\\ProgramData\\Seagull\\PrintStation\\wwwroot\\Templates\\Military\\MIL-STD-130\\A4A Label.btw',btw_file_name:'A4A Label.btw'},
  {id:'cloud:Accessory Box',name:'Accessory Box',industry:'Retail',source:'cloud',btw_file_name:'Accessory Box.btw'}
 ];
 w.openTemplateBrowser();
 assert.equal(d.querySelector('#tbBatch').hidden,true);
 d.querySelector('#tbAddFilter').click();
 await new Promise(resolve=>setImmediate(resolve));
 let modal=w.document.querySelector('.tb-filter-dialog');
 modal.querySelector('[data-filter-category="Industries"]').click();
 modal.querySelector('[data-filter-value="Retail"]').click();
 assert.equal(w.document.querySelector('.tb-filter-dialog'),null);
 assert.match(d.querySelector('#tbBatch').textContent,/Retail batch: 0 editable, 1 preview-only/);
 assert.match(d.querySelector('#tbBatch').textContent,/barcode 1, text 1/);
 assert.equal(d.querySelector('.tb-editability').textContent,'Preview only');
 d.querySelector('.tb-chip').click();
 d.querySelector('#tbAddFilter').click();
 await new Promise(resolve=>setImmediate(resolve));
 modal=w.document.querySelector('.tb-filter-dialog');
 modal.querySelector('[data-filter-category="Industries"]').click();
 modal.querySelector('[data-filter-value="Defense"]').click();
 assert.match(d.querySelector('#tbBatch').textContent,/Defense batch: 0 editable, 1 preview-only/);
 assert.match(d.querySelector('#tbBatch').textContent,/stays preview-only until its own file hash matches/);
 const defenseCards=[...d.querySelectorAll('.tb-card')];
 assert.equal(defenseCards.length,1);
 assert.equal(defenseCards[0].dataset.id,'cloud:A4A Label');
 assert.equal(defenseCards[0].querySelector('.tb-editability').textContent,'Preview only');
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
