'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('completed fast document launch survives later application initialization',async()=>{
 const source=fs.readFileSync(require.resolve('../gui/renderer'),'utf8'),start=source.indexOf('async function init()'),end=source.indexOf('  window.projectHomeData =',start);
 const context={documentLaunchCorePromise:Promise.resolve(),labelDocumentLaunchActive:false,current:{file:'fixture.qlabel'},editing:{name:'Fixture'},rawTemplate:{},beginStartupRequests(){throw Error('Document launch was replaced by Home startup');}};
 vm.runInNewContext(source.slice(start,end)+'}finally{}}',context);await context.init();assert.equal(context.current.file,'fixture.qlabel');assert.equal(context.editing.name,'Fixture');
});
test('showing an already rendered editor does not rebuild all document artwork',()=>{
 const source=fs.readFileSync(require.resolve('../gui/renderer'),'utf8'),start=source.indexOf('function ensureEditorPreviewVisible('),end=source.indexOf('\nfunction ',start+1);let draws=0;
 const context={isLabelDocumentLaunchPresentation:()=>true,appInitializing:false,editing:{},el:()=>({classList:{remove(){}},removeAttribute(){},querySelector:()=>({})}),drawEditorCanvas(){draws++;}};vm.runInNewContext(source.slice(start,end),context);context.ensureEditorPreviewVisible();assert.equal(draws,0);
});
test('simultaneous preview requests reuse the same QR encoding and keep returned artwork',async()=>{
 const source=fs.readFileSync(require.resolve('../gui/renderer'),'utf8'),start=source.indexOf('async function ensureQR('),end=source.indexOf('\nfunction ',start+1);let calls=0,resolve;
 const context={qrCache:{},window:{zebra:{qrMatrix:()=>{calls++;return new Promise(r=>resolve=r);}}}};vm.runInNewContext(source.slice(start,end),context);
 const a=context.ensureQR(['same'],()=>{}),b=context.ensureQR(['same'],()=>{});await Promise.resolve();assert.equal(calls,1);resolve({size:1,data:[1]});await Promise.all([a,b]);assert.equal(context.qrCache.same.size,1);
});
test('startup printer controls do not dirty the document or require a save before warm opening',()=>{
 const source=fs.readFileSync(require.resolve('../gui/renderer'),'utf8'),start=source.indexOf('function onConnTypeChange('),end=source.indexOf('// Riepilogo',start);let touches=0;
 const context={el:id=>({value:'printer',style:{}}),window:{zebra:{saveSettings(){}}},updateConnSummary(){},editing:{},readEditorIntoDraft(){},refreshEditorUI(){},touchEditor(){touches++;}};
 vm.runInNewContext(source.slice(start,end),context);context.onConnTypeChange(false);assert.equal(touches,0);context.onConnTypeChange();assert.equal(touches,1);
});
test('optional scripts share one pending load and retry after a failed request',async()=>{
 const appended=[],context={window:{},performance:{now:()=>1},document:{createElement:()=>({remove(){}}),body:{append:script=>appended.push(script)}}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../gui/startup-performance'),'utf8'),context);
 const api=context.window.QLabelStartup,first=api.loadScript('catalog.js');assert.equal(first,api.loadScript('catalog.js'));assert.equal(appended.length,1);appended[0].onerror();await assert.rejects(first,/Could not load/);
 const retry=api.loadScript('catalog.js');assert.equal(appended.length,2);appended[1].onload();await retry;
});
test('document script loader prepares geometry and chrome before core and yields optional work until paint',async()=>{
 const source=fs.readFileSync(require.resolve('../gui/document-launch-defer'),'utf8'),scripts=[],frames=[],order=[];
 const document={createElement:()=>({}),body:{appendChild(script){scripts.push(script.src);queueMicrotask(()=>script.onload());}}};
 const context={document,window:{__QLABEL_OPENING_DOCUMENT__:true,__qlabelRunDocumentLaunchCore:async()=>order.push('core'),initializeQlabelApplication:()=>order.push('init')},requestAnimationFrame:cb=>frames.push(cb)};
 vm.runInNewContext(source,context);for(let i=0;i<40;i++)await Promise.resolve();
 assert.ok(scripts.includes('ribbon.js'));assert.ok(scripts.includes('shape-tools.js'));assert.ok(scripts.includes('table-design.js'));
 assert.deepEqual(order,['core']);assert.ok(!scripts.includes('word-symbols.js'),'8 MB symbol catalog must not precede the document paint');
});
