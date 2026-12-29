const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');const api=require('../gui/image-export');
const template={name:'Label',width_mm:25.4,height_mm:12.7,dpi:300,elements:[{type:'text',text:'A'},{type:'text',text:'B',enabled:false},{type:'box',rotation_deg:90}],background:{data:'art'},print_border:true};
const boxes=[{index:0,x:2,y:3,w:4,h:5},{index:1,x:10,y:10,w:2,h:3},{index:2,x:20,y:5,w:6,h:2}];
test('entire template uses physical dimensions and printer DPI',()=>{const p=api.plan(template,[],{resolution:'printer'},boxes);assert.equal(p.width,300);assert.equal(p.height,150);assert.deepEqual(p.indices,[0,1,2]);assert.notEqual(p.template,template);});
test('custom DPI sets output size without mutating design',()=>{const p=api.plan(template,[],{resolution:'custom',dpi:600},boxes);assert.equal(p.width,600);assert.equal(template.dpi,300);});
test('non-printing objects and unchecked print objects are excluded only when requested',()=>{assert.deepEqual(api.plan(template,[],{includeNonPrinting:false},boxes,[0,1]).indices,[0]);assert.deepEqual(api.plan(template,[],{includeNonPrinting:true},boxes,[0]).indices,[0,1,2]);});
test('selected objects crop to combined geometry without template background or border',()=>{const p=api.plan(template,[0,1],{scope:'selected'},boxes);assert.deepEqual(p.viewport,{x:2,y:3,w:10,h:10});assert.equal(p.template.background,null);assert.equal(p.template.print_border,false);assert.deepEqual(p.indices,[0,1]);});
test('rotated selected bounds cover the object',()=>{const v=api.plan(template,[2],{scope:'selected'},boxes).viewport;assert.ok(Math.abs(v.w-2)<1e-10);assert.ok(Math.abs(v.h-6)<1e-10);});
test('selected scope rejects empty, filtered and unmeasurable selections',()=>{assert.throws(()=>api.plan(template,[],{scope:'selected'},boxes));assert.throws(()=>api.plan(template,[1],{scope:'selected',includeNonPrinting:false},boxes));assert.throws(()=>api.plan(template,[0],{scope:'selected'},[]));});
test('paper page uses its dimensions and margin origin',()=>{const p=api.plan({...template,page:{enabled:true,width_mm:50.8,height_mm:25.4,left_mm:2,top_mm:3}},[],{},boxes);assert.deepEqual(p.viewport,{x:-2,y:-3,w:50.8,h:25.4});assert.equal(p.width,600);});
test('resolution and memory limits reject invalid exports',()=>{for(const dpi of [0,-1,71,2401,Infinity,NaN])assert.throws(()=>api.options({dpi}));assert.throws(()=>api.plan({...template,width_mm:2000},[],{dpi:2400},boxes));assert.throws(()=>api.plan({...template,width_mm:0},[],{},boxes));});
for(const colors of ['auto','color','grayscale','mono'])test('pixel mode '+colors+' preserves alpha',()=>{const pixels=new Uint8ClampedArray([255,0,0,123,255,255,255,0]);api.convertPixels(pixels,colors);assert.equal(pixels[3],123);assert.equal(pixels[7],0);assert.equal(pixels[0],colors==='grayscale'?76:colors==='mono'?0:255);});
test('destination routes file and clipboard and handles cancellation/errors',async()=>{const calls=[],bridge={savePng:async p=>{calls.push(['file',p]);return {path:'label.png'};},copyImage:async p=>{calls.push(['clipboard',p]);return {ok:true};}};for(const destination of ['file','clipboard'])await api.deliver(api.plan(template,[],{destination},boxes),'data:image/png;base64,AA==',bridge,'Label');assert.deepEqual(calls.map(c=>c[0]),['file','clipboard']);assert.equal(calls[0][1].dpi,300);assert.equal(calls[0][1].defaultName,'Label.png');assert.equal((await api.deliver(api.plan(template,[],{},boxes),'', {savePng:async()=>({canceled:true})},'Label')).canceled,true);await assert.rejects(()=>api.deliver(api.plan(template,[],{},boxes),'',{savePng:async()=>({error:'disk full'})},'Label'),/disk full/);});
function harness(selection=[0]){
 const dom=new JSDOM('<!doctype html><body></body>',{runScripts:'outside-only'}),w=dom.window;w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};w.editing=template;w.editorSelection=new Set(selection);w.readEditorIntoDraft=()=>{};w.getPreviewJob=()=>({template,data:{},editor:true,enabledIndices:[0,2]});w.LabelPreview={computeBoxes:()=>boxes,rasterizeDesignSheetCanvas:async(t,d,i,c,e)=>{w.rendered={t,i,e};return {width:2,height:1,getContext:()=>({getImageData:()=>({data:new Uint8ClampedArray(8)}),putImageData:p=>w.pixels=p}),toDataURL:()=> 'data:image/png;base64,AA=='};}};w.ensureQR=async()=>{};w.qrValuesOf=w.dmValuesOf=()=>[];w.qrCache={};w.setEditorStatus=(kind,text)=>w.status={kind,text};w.zebra={savePng:async p=>{w.saved=p;return {path:'out.png'};},copyImage:async p=>{w.copied=p;return {ok:true};}};w.alert=()=>{};
 w.eval(fs.readFileSync(require.resolve('../gui/image-export'),'utf8'));w.eval(fs.readFileSync(require.resolve('../gui/image-export-dialog'),'utf8'));return w;
}
const tick=()=>new Promise(r=>setTimeout(r,0));
test('editor PDF exports empty text placeholders while preserving real and source-backed values',async()=>{
 const w=harness();w.eval(fs.readFileSync(require.resolve('../gui/object-data'),'utf8'));
 const original={...template,elements:[{type:'text',text:''},{type:'text',text:'real'},{type:'text',id:'empty',dataSourceRefs:['a']},{type:'text',id:'filled',dataSourceRefs:['b']}]};
 w.editing=original;w.getPreviewJob=()=>({template:original,data:{'$qlabel.sources':{objects:{empty:{text:''},filled:{text:'source'}}}},editor:true,enabledIndices:[0,1,2,3]});
 w.zebra.savePdf=async()=>({path:'out.pdf'});w.openImageExport({destination:'pdf'});w.document.querySelector('form').dispatchEvent(new w.Event('submit',{cancelable:true}));await tick();
 const values=w.rendered.t.elements.map(e=>w.ObjectData.resolve(e,{'$qlabel.sources':{objects:{empty:{text:''},filled:{text:'source'}}}}));
 assert.deepEqual(Array.from(values),['Text','real','Text','source']);assert.equal(original.elements[0].text,'');assert.deepEqual(original.elements[2].dataSourceRefs,['a']);
});
test('a value that cannot be used is asked about before a file is chosen, with the values as they are now',async()=>{
 for(const [answer,expected] of [[false,[]],[true,['choose','save']]])for(const scope of ['template','selected']){
  const w=harness([2]),done=[],asked=[];w.zebra.chooseImageExport=async()=>{done.push('choose');return {token:'t'};};w.zebra.savePng=async()=>{done.push('save');return {path:'out.png'};};
  let state='when the window was opened';w.getPreviewJob=()=>({template:{...template,dataSourceSchemaVersion:1},data:{state},editor:true,enabledIndices:[0,1,2]});w.databasePreviewRecord=0;w.collectData=()=>({state});w.preparedValues=async(document,data)=>({...data,read:true});
  w.SourceProblems={plain:text=>text,exported:require('../gui/source-problems').exported,find:(document,data)=>{asked.push(data);return [0,2].map(index=>({index,name:'Text '+index}));},describe:(problems,action)=>[action,...problems.map(problem=>problem.name)],ask:async notice=>{asked.push(notice);return answer;}};
  w.openImageExport();state='now';const form=w.document.querySelector('form');form.elements.scope.value=scope;form.dispatchEvent(new w.Event('submit',{cancelable:true}));await tick();
  assert.deepEqual(JSON.parse(JSON.stringify(asked)),[{state:'now',read:true},scope==='selected'?['Export','Text 2']:['Export','Text 0','Text 2']]);assert.deepEqual(done,expected);
  assert.equal(w.document.querySelector('dialog').open,!answer,'the window stays open when the user goes back');assert.equal(form.querySelector('[type=submit]').disabled,false);
 }
});
test('the window can be closed while its values are read, and that gives the export up',async()=>{
 for(const close of [(w,d)=>d.querySelector('[data-cancel]').click(),(w,d)=>{if(d.dispatchEvent(new w.Event('cancel',{cancelable:true})))d.close();},(w,d)=>d.close()]){
  const w=harness(),done=[],answers=[];w.zebra.savePng=async()=>{done.push('save');return {path:'out.png'};};
  w.getPreviewJob=()=>({template:{...template,dataSourceSchemaVersion:1},data:{},editor:true,enabledIndices:[0,1,2]});w.databasePreviewRecord=0;w.collectData=()=>({});w.preparedValues=()=>new Promise(resolve=>answers.push(resolve));
  const d=w.document.querySelector('dialog'),form=d.querySelector('form'),send=()=>form.dispatchEvent(new w.Event('submit',{cancelable:true}));
  w.openImageExport();send();await tick();assert.equal(d.open,true);close(w,d);await tick();assert.equal(d.open,false);
  w.openImageExport();send();await tick();assert.equal(answers.length,2,'the next export does not wait for the one that was given up');
  answers[0]({});await tick();assert.deepEqual(done,[]);assert.equal(d.open,true);
  answers[1]({});await tick();assert.deepEqual(done,['save']);assert.equal(d.open,false);
 }
});
test('native file handler writes a valid PNG with DPI, honors cancel and reports write failure',async()=>{
 const vm=require('node:vm'),os=require('node:os'),path=require('node:path'),{PNG}=require('pngjs');const handlers={},dir=fs.mkdtempSync(path.join(os.tmpdir(),'zebrabar-export-test-')),file=path.join(dir,'image.png');
 const source=fs.readFileSync(require.resolve('../gui/main'),'utf8'),start=source.indexOf("function showExportSaveDialog"),end=source.indexOf('// Rasterizza',start);let canceled=false,writeFailure=false,writes=0;
 const mockFs={writeFileSync:(p,b)=>{writes++;if(writeFailure)throw Error('Disk full');fs.writeFileSync(p,b);}};
 vm.runInNewContext(source.slice(start,end),{ipcMain:{handle:(name,fn)=>handlers[name]=fn},BrowserWindow:{fromWebContents:()=>null},dialog:{showSaveDialog:async()=>({canceled,filePath:file})},fs:mockFs,require:name=>(name==='../lib/export-png'||name==='node:crypto')?require(name):{nativeImage:{createFromDataURL:()=>({isEmpty:()=>false})}},clipboard:{writeImage(){}}});
 const png=new PNG({width:1,height:1});png.data.set([255,0,0,123]);const payload={dataUrl:'data:image/png;base64,'+PNG.sync.write(png).toString('base64'),dpi:608};
 try{const event={sender:{}};const picked=await handlers['choose-image-export'](event,{format:'png',defaultName:'image.png'});assert.equal(writes,0);assert.equal((await handlers['save-png'](event,{...payload,exportToken:picked.token})).path,file);assert.deepEqual(PNG.sync.read(fs.readFileSync(file)).data,png.data);canceled=true;assert.equal((await handlers['save-png']({},payload)).canceled,true);assert.equal(writes,1);canceled=false;writeFailure=true;assert.match((await handlers['save-png']({},payload)).error,/Disk full/);}finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('native clipboard handler decodes image and reports empty image or clipboard failures',async()=>{
 const vm=require('node:vm'),source=fs.readFileSync(require.resolve('../gui/main'),'utf8'),start=source.indexOf("ipcMain.handle('copy-image'"),end=source.indexOf('// Rasterizza',start);const handlers=new Map();let empty=false,fail=false,copied=false;const native={isEmpty:()=>empty};
 vm.runInNewContext(source.slice(start,end),{ipcMain:{handle:(name,fn)=>handlers.set(name,fn)},require:()=>({nativeImage:{createFromDataURL:()=>native}}),clipboard:{writeImage:image=>{assert.equal(image,native);if(fail)throw Error('Clipboard unavailable');copied=true;}}});const handler=handlers.get('copy-image');assert.equal(typeof handler,'function');
 assert.equal((await handler({}, {dataUrl:'test'})).ok,true);assert.equal(copied,true);empty=true;assert.match((await handler({}, {dataUrl:'test'})).error,/decode/);empty=false;fail=true;assert.match((await handler({}, {dataUrl:'test'})).error,/Clipboard unavailable/);
});
test('PNG export records DPI and preserves real pixel colors and transparency',()=>{const {PNG}=require('pngjs'),{encodeExportPng}=require('../lib/export-png');const png=new PNG({width:2,height:1});png.data.set([255,0,0,255,0,255,0,0]);const url='data:image/png;base64,'+PNG.sync.write(png).toString('base64');for(const dpi of [72,203,300,608,2400]){const bytes=encodeExportPng(url,dpi),decoded=PNG.sync.read(bytes);assert.deepEqual(decoded.data,png.data);const offset=bytes.indexOf(Buffer.from('pHYs'));assert.equal(bytes.readUInt32BE(offset+4),Math.round(dpi/.0254));assert.equal(bytes[offset+12],1);}assert.throws(()=>encodeExportPng('data:image/png;base64,AA==',300));assert.throws(()=>encodeExportPng(url,0));});
test('actual preview SVG removes only paper fill for transparent export and excludes overlays',()=>{const w=new JSDOM('',{runScripts:'outside-only'}).window;w.eval(fs.readFileSync(require.resolve('../gui/object-data'),'utf8'));w.eval(fs.readFileSync(require.resolve('../gui/preview'),'utf8'));const t={width_mm:25.4,height_mm:12.7,dpi:300,elements:[{type:'box',x_mm:1,y_mm:2,width_mm:3,height_mm:4}]};for(const transparentBackground of [true,false]){const svg=w.LabelPreview.renderPreviewSVG(t,{},[0],{}, {designSheet:true,transparentBackground,exportViewport:{x:1,y:2,w:3,h:4}}),doc=new w.DOMParser().parseFromString(svg,'image/svg+xml');assert.equal(doc.documentElement.getAttribute('viewBox'),'1 2 3 4');assert.equal(Array.from(doc.documentElement.children).some(e=>e.tagName==='rect'&&e.getAttribute('fill')==='#fff'),!transparentBackground);assert.equal(doc.querySelectorAll('[data-label-element]').length,1);assert.equal(doc.querySelectorAll('[data-design-grid],[data-editor-overlay]').length,0);}});
test('dialog defaults, Help, Cancel, keyboard shortcut and disabled selection work',()=>{const w=harness([]);w.document.dispatchEvent(new w.KeyboardEvent('keydown',{key:'e',ctrlKey:true,cancelable:true}));const d=w.document.querySelector('dialog');assert.equal(d.open,true);assert.equal(d.querySelector('[value=selected]').disabled,true);assert.equal(d.querySelector('[name=dpi]').disabled,true);d.querySelector('[data-help]').click();assert.equal(d.querySelector('.export-help').hidden,false);d.querySelector('[data-cancel]').click();assert.equal(d.open,false);});
for(const destination of ['file','clipboard'])for(const transparent of [true,false])test(`dialog exports ${destination} transparent=${transparent}`,async()=>{const w=harness();w.openImageExport();const d=w.document.querySelector('dialog'),f=d.querySelector('form');f.elements.scope.value='selected';f.elements.destination.value=destination;f.elements.transparent.checked=transparent;f.elements.colors.value='grayscale';f.elements.resolution.value='custom';f.elements.resolution.dispatchEvent(new w.Event('change'));assert.equal(f.elements.dpi.disabled,false);f.elements.dpi.value='600';f.dispatchEvent(new w.Event('submit',{cancelable:true}));await tick();assert.equal(d.open,false);assert.equal(w.rendered.e.transparentBackground,transparent);assert.equal(w.rendered.t.dpi,300);assert.equal(w.rendered.e.exportDpi,600);assert.deepEqual(Array.from(w.rendered.i),[0]);assert.ok(w.pixels);assert.ok(destination==='file'?w.saved:w.copied);});
test('dialog stays open on cancellation and exposes destination errors',async()=>{const w=harness();w.zebra.savePng=async()=>({canceled:true});w.openImageExport();const d=w.document.querySelector('dialog'),f=d.querySelector('form');f.dispatchEvent(new w.Event('submit',{cancelable:true}));await tick();assert.equal(d.open,true);w.zebra.savePng=async()=>({error:'Permission denied'});f.dispatchEvent(new w.Event('submit',{cancelable:true}));await tick();assert.match(d.querySelector('[role=alert]').textContent,/Permission denied/);assert.equal(f.querySelector('[type=submit]').disabled,false);});

test('image export keeps original artwork colours before pixel conversion while Zebra preview stays monochrome',t=>{
  const dom=new JSDOM('',{runScripts:'outside-only'}),w=dom.window;
  t.after(()=>w.close());
  w.ObjectData=require('../gui/object-data');
  w.LabelBitmap=require('../gui/bitmap');
  w.eval(fs.readFileSync(require.resolve('../gui/preview'),'utf8'));
  const label={width_mm:20,height_mm:10,dpi:300,elements:[{type:'box',x_mm:1,y_mm:1,width_mm:8,height_mm:6,fill_color:'#ff0000',stroke_color:'#00ff00'}]};
  const plan=api.plan(label,[],{dpi:600});
  function colours(extras){
    const svg=w.LabelPreview.renderPreviewSVG(plan.template,{},plan.indices,{},extras);
    const box=new w.DOMParser().parseFromString(svg,'image/svg+xml').querySelector('[data-label-element="0"] rect');
    return [box.getAttribute('fill'),box.getAttribute('stroke')];
  }
  const exported={designSheet:true,exportViewport:plan.viewport,exportDpi:600};
  assert.deepEqual(colours(exported),['#ff0000','#00ff00']);
  assert.deepEqual(colours({mode:'print'}),['#000000','#ffffff']);
  assert.deepEqual(colours({...exported,mode:'print'}),['#000000','#ffffff']);
  assert.deepEqual(colours({designSheet:true}),['#000000','#ffffff']);
  assert.deepEqual(plan.template,label);
});

test('export forwards the picked location token to PNG and PDF writers',async()=>{
  const imageExport=require('../gui/image-export');
  for(const [destination,method] of [['file','savePng'],['pdf','savePdf']]){
    let request;
    await imageExport.deliver({options:{destination,dpi:203},viewport:{w:2,h:4}},'data:image/png;base64,AAA',{[method]:async payload=>{request=payload;return{path:'chosen'};}},'label','picked-test');
    require('node:assert/strict').equal(request.exportToken,'picked-test');
  }
});
