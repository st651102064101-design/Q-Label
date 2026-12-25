'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const bitmap = require('../gui/bitmap');
const history = require('../gui/edit-history');

test('hidden record controls never measure layout and visible controls reset their inset on close', t => {
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM('<div id="previewFrame"></div><div id="insertSidebar"><div class="insert-data-sources"><div id="sidebarDataFields"></div></div></div>',{runScripts:'outside-only'});
  t.after(() => dom.window.close());
  const w = dom.window;
  let layouts = 0;
  w.Element.prototype.getBoundingClientRect = () => { layouts++;return {top:10}; };
  w.eval(fs.readFileSync(require.resolve('../gui/database-record-navigator'),'utf8'));
  w.DatabaseRecordNavigator.sync({});
  assert.equal(layouts,0);
  const rows = [{},{}];
  w.DatabaseRecordNavigator.sync({data_sources:{a:{type:'table',row:'auto',rows}}});
  assert.ok(layouts > 0);
  const data = w.document.querySelector('#sidebarDataFields');
  assert.equal(data.style.paddingTop,'36px');
  w.databasePreviewRecord=10002;
  w.DatabaseRecordNavigator.sync({data_sources:{a:{type:'table',row:'auto',rows:new Array(10003)}}});
  const count=w.document.querySelector('.database-record-count');
  assert.equal(count.textContent,'10003 of 10003');
  assert.equal(w.getComputedStyle(count).gridColumn,'1 / -1');
  assert.equal(data.style.paddingTop,'56px');
  layouts = 0;
  w.DatabaseRecordNavigator.sync({});
  assert.equal(data.style.paddingTop,'0px');
  assert.equal(layouts,0);
});

test('preview reuses decoded images only for the same bits and dimensions', () => {
  let renders = 0, scans = 0;
  const context = { LabelBitmap: {...bitmap, isValidRaster(item) { scans++;return bitmap.isValidRaster(item); }},
    document:{createElement:()=>({
      getContext:()=>({createImageData:(w,h)=>({data:new Uint8Array(w*h*4)}),putImageData(){}}),
      toDataURL:()=>{renders++;return 'data:image/png;base64,AAAA';}
    })} };
  vm.runInNewContext(fs.readFileSync(require.resolve('../gui/picture-color'),'utf8'),context);
  const paint = item => context.PictureColor.inkMarkup(item, 0, 0, 5, 6);
  const item = {bitmap_width:8,bitmap_height:1,bitmap_hex:'80'};
  assert.match(paint(item),/image\/png/);
  paint({...item});
  assert.equal(renders,1);
  assert.equal(scans,1);
  paint({...item,bitmap_width:7});
  paint({...item,bitmap_hex:'81'});
  assert.equal(renders,3);
  assert.equal(paint({...item,bitmap_hex:'zz'}),'');
});

test('Home limits thumbnail reads, discards closed cards and refreshes externally changed artwork', async t => {
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM('<body></body>', {runScripts:'outside-only',pretendToBeVisual:true,url:'http://localhost'});
  const w = dom.window, waiting = [];
  t.after(() => w.close());
  const templates = Array.from({length:8}, (_, n) => ({file:n+'.json', name:'P'+n, previewRevision:'v1'}));
  w.projectHomeData = () => ({templates});
  w.LabelPreview = {renderPreviewSVG: data => '<svg><text>'+data.name+'</text></svg>'};
  const reads = [];
  w.zebra = {loadTemplateRaw: file => {reads.push(file);return new Promise(r => waiting.push(r));}};
  w.eval(fs.readFileSync(require.resolve('../gui/project-home'),'utf8'));
  const opened = w.showProjectHome();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(reads.length,2);
  w.hideProjectHome();
  waiting.forEach(resolve => resolve(null));
  await opened;
  assert.equal(reads.length,2);
  templates.splice(1);
  let name = 'original';
  w.zebra.loadTemplateRaw = async file => {reads.push(file);return {name,elements:[]};};
  await w.showProjectHome();
  await new Promise(resolve => setImmediate(resolve));
  const thumbnail = () => w.document.querySelector('.ph-thumb text')?.textContent;
  assert.equal(thumbnail(),name);
  w.refreshProjectHome();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(reads.length,3);
  name='updated';
  templates[0].previewRevision='v2';
  w.refreshProjectHome();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(thumbnail(),name);
});

test('changing selection keeps existing page controls and updates changed thumbnails', t => {
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM('<body><div id="previewFrame"></div></body>', {runScripts:'outside-only', pretendToBeVisual:true});
  t.after(() => dom.window.close());
  const w = dom.window;
  w.matchMedia = () => ({matches:true});
  w.ResizeObserver = class { observe() {} };
  w.editing = {elements:[{text:'first'}]};
  w.readEditorIntoDraft = () => {};
  w.LabelPreview = {renderPreviewSVG: tpl => '<svg><text>' + tpl.elements[0].text + '</text></svg>'};
  w.eval(fs.readFileSync(require.resolve('../gui/template-pages'), 'utf8'));
  const tab = w.document.querySelector('[role="tab"]');
  const thumb = tab.querySelector('.template-page-thumbnail svg');
  const select = () => w.document.dispatchEvent(new w.Event('editor-selection-changed'));
  select();
  assert.ok(w.document.querySelector('[role="tab"]') === tab);
  assert.ok(tab.querySelector('.template-page-thumbnail svg') === thumb);
  w.editing.elements[0].text = 'changed';
  select();
  assert.equal(tab.querySelector('.template-page-thumbnail text').textContent, 'changed');
});

test('middle pan coalesces moves and flushes only the owning pointer on release', () => {
  const source = fs.readFileSync(require.resolve('../gui/renderer'), 'utf8');
  const start = source.indexOf('function bindPreviewNavigation(');
  const events = new Map(), frames = new Map(), positions = [];
  let id = 0;
  const frame = {
    style:{}, dataset:{}, querySelector: () => ({}),
    addEventListener(type, fn) { events.set(type, fn); },
    removeEventListener(type) { events.delete(type); }
  };
  const state = {
    el: () => frame, document: {body:{dataset:{rulerNavbarObserver:true}}, querySelector: () => null},
    window:{addEventListener(){},removeEventListener(){}},
    requestAnimationFrame: cb => {frames.set(++id, cb);return id;}, cancelAnimationFrame: key => frames.delete(key),
    previewMiddlePan: {begin(){}, end:e=>e.pointerId===1}, previewPan:{x:0,y:0},
    setPreviewNavigating(){}, updatePreviewRuler(){}, schedulePreviewNavigationCommit(){},
    writePreviewTransform() { positions.push([state.previewPan.x, state.previewPan.y]); }
  };
  state.window.FrameInput = require('../gui/frame-input');
  vm.runInNewContext(source.slice(start, source.indexOf('let previewRulerFrame', start)), state);
  state.bindPreviewNavigation();
  const fire = (type, x, pointerId = 1) => events.get(type)({type, pointerId, button:1, clientX:x, clientY:50, preventDefault(){}});
  fire('pointerdown',10);
  for (let i = 0; i < 100; i++) fire('pointermove', i);
  assert.equal(positions.length, 0);
  assert.equal(frames.size, 1);
  const callback = frames.get(id); frames.clear(); callback();
  assert.deepEqual(positions, [[89, 0]]);
  fire('pointermove', 110);
  fire('pointerup', 500, 2);
  fire('pointerup', 120);
  assert.deepEqual(positions, [[89, 0], [110, 0]]);
  assert.equal(frames.size, 0);
});

function projects(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'qlabel-project-index-'));
  const docs = path.join(root, 'docs'), bundled = path.join(root, 'samples');
  for (const dir of [docs, bundled]) fs.mkdirSync(dir);
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const reads = [], settings = {};
  const source = fs.readFileSync(require.resolve('../gui/main'), 'utf8');
  const context = {
    fs: { ...fs,
      readFileSync(file, ...args) { reads.push(file); return fs.readFileSync(file, ...args); },
      promises: { ...fs.promises, readFile(file, ...args) { reads.push(file); return fs.promises.readFile(file, ...args); } }
    },
    path, USER_TEMPLATES_DIR: docs, BUNDLED_TEMPLATES_DIR: bundled,
    loadSettings: () => settings, require: require('node:module').createRequire(require.resolve('../gui/main')),
    extractPlaceholders: require('../lib/render').extractPlaceholders
  };
  vm.runInNewContext(source.slice(source.indexOf('function readTemplateFile('), source.indexOf('function saveTemplate(')), context);
  const save = (file, name, dir = docs) => fs.writeFileSync(path.join(dir, file),
    JSON.stringify({name, elements: [{type:'text', text:'{{sku}}'}]}));
  save('one.json', 'sample', bundled);
  save('one.json', 'user');
  save('two.qlabel', 'second');
  fs.writeFileSync(path.join(docs, 'other.json'), '{}');
  return { ...context, docs, reads, settings, save };
}

test('a single project load reads only that project and rejects paths and hidden samples', t => {
  const p = projects(t);
  assert.equal(p.loadTemplateRaw('two.qlabel').name, 'second');
  assert.deepEqual(p.reads, [path.join(p.docs, 'two.qlabel')]);
  p.reads.length = 0;
  assert.equal(p.readTemplateFromAbsolutePath(path.join(p.docs, 'one.json')).name, 'user');
  assert.deepEqual(p.reads, [path.join(p.docs, 'one.json')]);
  for (const invalid of ['../samples/one.json', '..\\samples\\one.json', 'other.json']) {
    assert.throws(() => p.loadTemplateRaw(invalid), /not found/);
  }
  p.settings.hiddenFactoryTemplates = ['one.json'];
  assert.throws(() => p.loadTemplateRaw('one.json'), /not found/);
});

test('list refresh reuses summaries and notices changed, deleted, hidden and invalid projects', async t => {
  const p = projects(t);
  const first = await p.listTemplates();
  assert.equal(first.length, 2);
  assert.equal(first.find(item => item.file === 'one.json').name, 'user');
  assert.equal(first[0].fields[0].name, 'sku');
  p.reads.length = 0;
  assert.deepEqual(await p.listTemplates(), first);
  assert.deepEqual(p.reads, []);
  p.save('two.qlabel', 'edited');
  const file = path.join(p.docs, 'two.qlabel');
  fs.utimesSync(file, new Date(1000), new Date(1000));
  assert.equal((await p.listTemplates()).find(item => item.file === 'two.qlabel').name, 'edited');
  fs.writeFileSync(path.join(p.docs, 'one.json'), 'broken');
  assert.equal((await p.listTemplates()).find(item => item.file === 'one.json').name, 'sample');
  assert.equal(p.loadTemplateRaw('one.json').name, 'sample');
  fs.unlinkSync(file);
  p.settings.recentTemplateFiles = [{file:'two.qlabel',path:file}];
  p.settings.hiddenFactoryTemplates = ['one.json'];
  const last = await p.listTemplates();
  assert.equal(last.length, 1);
  assert.equal(last[0].missing, true);
});

test('editor starts script downloads together, executes in order and waits even on error', async () => {
  const scripts = [], ready = [], errors = [];
  const context = { window: {initializeQlabelApplication: () => ready.push('init'), zebra: {documentReady: e => errors.push(e)}},
    document: {createElement: () => ({}), body: {appendChild: s => scripts.push(s)}}, console: {error() {}} };
  vm.runInNewContext(fs.readFileSync(require.resolve('../gui/document-launch-defer'), 'utf8'), context);
  assert.ok(scripts.length > 60, 'avoid one disk/network round trip per script');
  assert.ok(scripts.every(s => s.async === false));
  scripts[0].onerror();
  for (const script of scripts.slice(1, -1)) script.onload();
  assert.deepEqual(ready, []);
  scripts.at(-1).onload();
  assert.deepEqual(ready, ['init']);
  assert.equal(errors.length, 1);
});

test('ink bounds reuse immutable bits across moves, ignore padding and change on replacement or resize', () => {
  const item = {bitmap_width: 10, bitmap_height: 3, bitmap_hex: '003F2080003f'};
  assert.equal(typeof bitmap.inkBounds, 'function');
  const first = bitmap.inkBounds(item);
  assert.deepEqual(first, {x: 2, y: 1, width: 7, height: 1});
  item.x_mm = 15;
  assert.equal(bitmap.inkBounds(item), first);
  item.bitmap_hex = '003f0040003f';
  assert.deepEqual(bitmap.inkBounds(item), {x: 9, y: 1, width: 1, height: 1});
  item.bitmap_width = 9;
  assert.equal(bitmap.inkBounds(item), null);
  item.bitmap_width = 999999999;
  assert.equal(bitmap.inkBounds(item), null);
});

test('packed pixels match nearest-neighbor scaling with odd widths and clear padding on independent outputs', () => {
  for (const width of [1, 3, 8, 9, 13, 23, 150]) {
    const src = {bitmap_width: 13, bitmap_height: 2, bitmap_hex:'a50F5af7'};
    const scaled = bitmap.raster(src, width, 7);
    const expected = new Uint8Array(scaled.stride * 7);
    for (let y = 0; y < 7; y++) for (let x = 0; x < width; x++) {
      const sx = Math.floor(x * 13 / width), sy = Math.floor(y * 2 / 7);
      if ([0xA5,0x0F,0x5A,0xF7][sy * 2 + (sx >> 3)] & (128 >> (sx & 7))) expected[y * scaled.stride + (x >> 3)] |= 128 >> (x & 7);
    }
    assert.deepEqual(scaled.bytes, expected);
    bitmap.raster(src, 13, 2).bytes.fill(0);
    assert.deepEqual([...bitmap.raster(src, 13, 2).bytes], [0xA5, 8, 0x5A, 0xF0]);
  }
});

test('history stores repeated artwork once and restores distinct versions, legacy entries and plain user text', () => {
  const a = 'aa'.repeat(40000), b = 'bb'.repeat(40000);
  const state = i => ({elements:[{x_mm:i, bitmap_hex:i === 4 ? b : a, text:'@image:0'}], background:{color_image_data:a}});
  const undo = Array.from({length: 20}, (_, i) => state(i));
  const legacy = JSON.stringify({elements:[{bitmap_hex:'ff'}]});
  const payload = history.serializeHistoryPayload([{state:state(3), label:'Edit'}], undo, [legacy, state(4)]);
  const disk = JSON.stringify(payload);
  assert.ok(disk.length < 200000, 'shared pixel data should not be serialized per snapshot');
  const loaded = history.restoreStacks(JSON.parse(disk));
  assert.deepEqual(loaded.revisions[0].state, state(3));
  assert.deepEqual(loaded.undoStack.map(entry => history.reviveUndoEntry(entry)), undo);
  assert.deepEqual(history.reviveUndoEntry(loaded.redoStack[0]), JSON.parse(legacy));
  assert.deepEqual(history.reviveUndoEntry(loaded.redoStack[1]), state(4));
  assert.deepEqual(undo[4], state(4));
});

test('history preserves artwork across pages, literal markers and old serialized entries', () => {
  const state = {
    elements:[{bitmap_hex:'@image:0'}],
    template_pages:[{design:{elements:[{svg_data:'<svg>' + ' '.repeat(10000) + '</svg>'}]}}]
  };
  const old = JSON.stringify(state);
  const saved = history.serializeHistoryPayload([], [state, old], [state]);
  assert.equal(saved.artworkV1.length, 2);
  const restored = history.restoreStacks(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(restored.undoStack.map(entry => history.reviveUndoEntry(entry)), [state,state]);
  assert.deepEqual(history.reviveUndoEntry(restored.redoStack[0]), state);
  assert.deepEqual(history.restoreStacks({undoStack:[old]}).undoStack, [old]);
});

test('local template endpoint waits for the async catalog and reports read errors', async t => {
  const {startServer} = require('../lib/server');
  let fail = false;
  const server = startServer({port:0, host:'127.0.0.1', listTemplateNames:async()=>{
    if (fail) throw Error('Catalog unavailable');
    return ['Label'];
  }});
  t.after(() => new Promise(resolve => server.close(resolve)));
  await require('node:events').once(server,'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/templates';
  assert.deepEqual(await (await fetch(url)).json(), {ok:true, templates:['Label']});
  fail = true;
  const response = await fetch(url);
  assert.equal(response.status, 500);
  assert.equal((await response.json()).error, 'Catalog unavailable');
});

test('held arrow keys mark each edit but update auxiliary panels only at rest',()=>{
  const src=fs.readFileSync(require.resolve('../gui/renderer'),'utf8');
  const pending=new Map(),context={
    current:null,editing:{elements:[]},editorDirty:false,dirty:0,paints:0,Event,
    adoptBarcodeFields(){},clearDocumentSaveHint(){},autoSavePolicy:{markDirty(){context.dirty++;}},
    document:{dispatchEvent(e){assert.equal(e.type,'preview-updated');context.paints++;}},
    setTimeout(fn,delay){assert.ok(delay>33&&delay<=150);pending.set(fn,fn);return fn;},
    clearTimeout(id){pending.delete(id);},queueMicrotask(fn){fn();}
  };
  const fragment=src.slice(src.indexOf('function touchEditor('),src.indexOf('function normalizedEditorSnapshot('));
  vm.runInNewContext('let nudgePanelTimer=null;'+fragment,context);
  for(let i=0;i<30;i++)context.touchEditor(false,'nudge');
  assert.ok(context.editorDirty);
  assert.equal(context.dirty,30);
  assert.equal(context.paints,0);
  assert.equal(pending.size,1);
  const [flush]=pending.values();pending.delete(flush);flush();
  assert.equal(context.paints,1);
  context.touchEditor(false,'nudge');context.touchEditor();
  assert.equal(pending.size,0);
  assert.equal(context.paints,2);
  assert.match(src,/paintKeyboardMove\(e\.repeat\);\s*touchEditor\(false,'nudge'\)/);
});

test('moving a static picture keeps the same handles, moves the outline and only invalidates the ruler at the paper edge',()=>{
 const src=fs.readFileSync(require.resolve('../gui/renderer'),'utf8');
 const start=src.indexOf('function movePictureControls(');
 assert.ok(start>=0);
 let paints=0;
 const context={updatePreviewRuler(){paints++}};
 vm.runInNewContext(src.slice(start,src.indexOf('function moveStaticPictures(',start)),context);
 const nodes=()=>({attrs:{},setAttribute(k,v){this.attrs[k]=String(v)}});
 const frame={dataset:{hasOffPageObjects:'false'}},outline=nodes(),handles=nodes();
 handles.dataset={baseX:'4',baseY:'9'};
 const group={querySelector:s=>s==='.sel'?outline:handles};
 assert.equal(context.movePictureControls(group,{x:7,y:10}),true);
 assert.equal(handles.attrs.transform,'translate(3 1)');
 assert.equal(context.movePictureControls(group,{x:8,y:6}),true);
 assert.equal(handles.attrs.transform,'translate(4 -3)');
 assert.deepEqual(outline.attrs,{x:'8',y:'6'});
 assert.equal(context.movePictureControls({querySelector:()=>null},{x:1,y:1}),false);
 for(const flag of [false,false,true,true,false])context.picturePaperEdge(frame,flag);
 assert.equal(paints,2);assert.equal(frame.dataset.hasOffPageObjects,'false');
});
test('coordinate-only nudges preserve source bindings without reconciling every data field',()=>{
 const src=fs.readFileSync(require.resolve('../gui/renderer'),'utf8');
 let reconciled=0,dirty=0;
 const c={editing:{dataSourceSchemaVersion:1},current:null,window:{SourceModel:{reconcileInPlace(){reconciled++;}}},clearDocumentSaveHint(){},autoSavePolicy:{markDirty(){dirty++;}},setTimeout:()=>1,clearTimeout(){},queueMicrotask(){}};
 vm.runInNewContext('let nudgePanelTimer=null;'+src.slice(src.indexOf('function touchEditor('),src.indexOf('function normalizedEditorSnapshot(')),c);
 for(let i=0;i<30;i++)c.touchEditor(false,'nudge');
 assert.equal(reconciled,0);assert.equal(dirty,30);
 c.touchEditor();assert.equal(reconciled,1);
});

test('repeat keys reuse a measured scale only for the same stable viewport',()=>{
 const src=fs.readFileSync(require.resolve('../gui/renderer'),'utf8');
 const a=src.indexOf('function keyboardMoveUnit(');assert.ok(a>=0);
 let reads=0;
 const c={previewZoom:1,previewLayoutZoom:1,previewZoomAnimation:null,window:{devicePixelRatio:1}};
 vm.runInNewContext(src.slice(a,src.indexOf('function movePictureControls(',a)),c);
 const svg={getScreenCTM(){return {a:++reads*2}}},frame={_layoutVersion:1};
 assert.equal(c.keyboardMoveUnit(svg,frame,false),.5);
 assert.equal(c.keyboardMoveUnit(svg,frame,true),.5);
 c.previewZoom=2;assert.equal(c.keyboardMoveUnit(svg,frame,true),.25);
 frame._layoutVersion++;assert.equal(c.keyboardMoveUnit(svg,frame,true),1/6);
 c.previewZoomAnimation=8;assert.equal(c.keyboardMoveUnit(svg,frame,true),1/8);
 c.previewZoomAnimation=null;assert.equal(c.keyboardMoveUnit(svg,frame,true),1/10);
 assert.equal(c.keyboardMoveUnit(svg,frame,false),1/12);
 assert.equal(c.keyboardMoveUnit(null,frame,true),.1);
});

test('arrow keys commit the cached picture synchronously, retaining a single pending draw for other documents',()=>{
 const src=fs.readFileSync(require.resolve('../gui/renderer'),'utf8'),a=src.indexOf('function paintKeyboardMove(');
 assert.ok(a>=0);
 let rendered=0,queued=0,persisted=0,callback;
 const c={activeObjectGesture:false,window:{},document:{getElementById:()=>null},editHistoryPersistTimer:1,persistEditHistory(){persisted++},el:()=>({}),staticPictureLayout:()=>1,moveStaticPictures(){rendered++;return true;},requestAnimationFrame(cb){callback=cb;return ++queued},drawEditorCanvas(){}};
 vm.runInNewContext('let nudgeFrame=0;'+src.slice(a,src.indexOf('function drawEditorCanvas(',a)),c);
 c.paintKeyboardMove(false);assert.equal(rendered,1);assert.equal(queued,0);assert.equal(persisted,0);
 c.paintKeyboardMove(true);assert.equal(rendered,2);assert.equal(queued,0);assert.equal(persisted,1);
 c.activeObjectGesture=true;c.paintKeyboardMove(true);c.paintKeyboardMove(true);assert.equal(queued,1);assert.equal(rendered,2);
 callback();c.activeObjectGesture=false;c.window.pageSetupCanvasSnapshot={};c.paintKeyboardMove(false);assert.equal(queued,2);assert.equal(rendered,2);
 callback();delete c.window.pageSetupCanvasSnapshot;c.moveStaticPictures=()=>false;
 c.paintKeyboardMove(false);c.paintKeyboardMove(true);assert.equal(queued,3);
});
