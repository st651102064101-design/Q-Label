'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const fs = require('node:fs');
const path = require('node:path');

test('DataEditTool identifies editable text and barcode elements', () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only' });
  const { window } = dom;
  window.isBarcodeElement = (el) => el?.type === 'image' && !!el.barcode_spec;
  window.eval(fs.readFileSync(path.join(__dirname, '../gui/data-edit-tool.js'), 'utf8'));
  const { DataEditTool } = window;
  assert.equal(DataEditTool.isEditableElement({ type: 'text' }), true);
  assert.equal(DataEditTool.isEditableElement({ type: 'qrcode' }), true);
  assert.equal(DataEditTool.isEditableElement({ type: 'box' }), false);
  assert.equal(DataEditTool.isEditableElement({ type: 'text', locked: true }), false);
  assert.equal(DataEditTool.isEditableElement({ type: 'image', barcode_spec: { bcid: 'code128' } }), true);
});

test('DataEditTool toggle updates aria state on the formatting button', () => {
  const dom = new JSDOM('<!doctype html><html><body><div class="preview-pane"><div id="previewFrame"></div></div><button class="data-edit-tool-toggle" aria-pressed="false"></button></body></html>', { runScripts: 'outside-only' });
  const { window } = dom;
  const document = window.document;
  window.eval(fs.readFileSync(path.join(__dirname, '../gui/data-edit-tool.js'), 'utf8'));
  window.DataEditTool.setActive(true);
  assert.equal(window.DataEditTool.isActive(), true);
  assert.equal(document.querySelector('.data-edit-tool-toggle').getAttribute('aria-pressed'), 'true');
  assert.equal(document.getElementById('previewFrame').classList.contains('is-data-edit-mode'), true);
  assert.equal(document.querySelector('.preview-pane').classList.contains('is-data-edit-mode'), true, 'workspace outside paper follows Data Edit');
  window.DataEditTool.setActive(false);
  assert.equal(document.querySelector('.preview-pane').classList.contains('is-data-edit-mode'), false, 'workspace cursor resets when leaving Data Edit');
  assert.equal(document.querySelector('.data-edit-tool-toggle').getAttribute('aria-pressed'), 'false');
});

test('DataEditTool setActive clears sidebar placement when deactivated', () => {
  const dom = new JSDOM(
    '<!doctype html><html><body><button class="data-edit-tool-toggle" aria-pressed="false"><svg viewBox="0 0 24 24"></svg></button></body></html>',
    { runScripts: 'outside-only' },
  );
  const { window } = dom;
  const calls = [];
  window.getEditingTemplate = () => ({ elements: [] });
  window.armSidebarPlacement = () => {
    calls.push({ arm: true });
  };
  window.cancelSidebarPlacement = () => {
    calls.push({ cancel: true });
  };
  window.eval(fs.readFileSync(path.join(__dirname, '../gui/data-edit-tool.js'), 'utf8'));
  window.DataEditTool.setActive(true);
  assert.equal(calls.filter((entry) => entry.cancel).length, 0);
  window.DataEditTool.setActive(false);
  assert.equal(calls.filter((entry) => entry.cancel).length, 1);
});

test('DataEditTool openAtPaper inserts text at a blank paper click', async () => {
  const dom = new JSDOM(
    '<!doctype html><html><body><div id="previewFrame"><div class="canvaswrap"><svg><rect class="paper" width="100" height="50"/></svg></div></div></body></html>',
    { runScripts: 'outside-only' },
  );
  const { window } = dom;
  const editing = { elements: [], width_mm: 50, height_mm: 25, margin_mm: {} };
  window.getEditingTemplate = () => editing;
  window.getEditorSel = () => 0;
  window.captureEditorPastePoint = () => ({ x: 10, y: 12 });
  window.cancelTextClick = () => {};
  let selectCalls = 0;
  window.selectElement = () => { selectCalls++; };
  let focused = false;
  window.focusTextProperty = () => {
    focused = true;
  };
  let inserted = null;
  window.insertEditorElement = (type, point, text, options) => {
    inserted = { type, point, text, options };
    editing.elements.push({ type: 'text', text: '', x_mm: point.x, y_mm: point.y });
    return editing.elements[0];
  };
  window.eval(fs.readFileSync(path.join(__dirname, '../gui/data-edit-tool.js'), 'utf8'));
  window.DataEditTool.setActive(true);
  const svg = window.document.querySelector('#previewFrame .canvaswrap > svg');
  const event = new window.Event('pointerdown', { bubbles: true, cancelable: true });
  Object.defineProperties(event, {
    button: { value: 0 },
    target: { value: svg.querySelector('.paper') },
  });
  assert.equal(window.DataEditTool.openAtPaper(event), true);
  assert.equal(focused, true, 'caret focuses before the pointer handler returns');
  assert.equal(selectCalls, 0, 'insertion already selects its object and needs no second redraw');
  assert.equal(inserted?.type, 'text');
  assert.equal(inserted?.options?.skipTextFocus, true);
  assert.equal(inserted?.options?.alignInkToPoint, true);
  await new Promise((resolve) => queueMicrotask(resolve));
  assert.equal(focused, true);
  window.DataEditTool.setActive(false);
  assert.equal(window.DataEditTool.openAtPaper(event), false);
});

test('Data Edit still opens a caret after the canvas frame is rebuilt between Select and Data Edit', () => {
  const dom = new JSDOM(
    '<!doctype html><html><body><div id="previewFrame"><div class="canvaswrap"><svg><rect class="paper"/></svg></div></div></body></html>',
    { runScripts: 'outside-only' },
  );
  const { window } = dom, editing = { elements: [] };
  window.getEditingTemplate = () => editing;
  window.getEditorSel = () => editing.elements.length - 1;
  window.captureEditorPlacementPoint = () => ({ x: 8, y: 9 });
  window.insertEditorElement = () => { const item = { type: 'text', text: '' }; editing.elements.push(item); return item; };
  window.focusTextProperty = () => { const input = window.document.createElement('textarea'); input.id = 'canvasTextEditor'; window.document.body.append(input); input.focus(); };
  window.eval(fs.readFileSync(path.join(__dirname, '../gui/data-edit-tool.js'), 'utf8'));
  window.DataEditTool.setActive(true);
  window.DataEditTool.setActive(false);
  window.document.getElementById('previewFrame').replaceWith(window.document.createRange().createContextualFragment('<div id="previewFrame"><div class="canvaswrap"><svg><rect class="paper"/></svg></div></div>'));
  window.DataEditTool.setActive(true);
  const paper = window.document.querySelector('.paper');
  const event = new window.Event('pointerdown', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'button', { value: 0 });
  paper.dispatchEvent(event);
  assert.equal(editing.elements.length, 1, 'the new frame receives the Data Edit paper click');
  assert.equal(window.document.activeElement.id, 'canvasTextEditor', 'the new caret is focused for typing');
  dom.window.close();
});

test('DataEditTool openAt uses renderer window APIs for text', () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only' });
  const { window } = dom;
  window.getEditingTemplate = () => ({ elements: [{ type: 'text', text: 'Hi' }] });
  window.liveOverlay = () => null;
  let focused = null;
  window.focusTextProperty = (index, select, initial, caret) => {
    focused = { index, select, initial, caret };
  };
  window.eval(fs.readFileSync(path.join(__dirname, '../gui/data-edit-tool.js'), 'utf8'));
  window.DataEditTool.setActive(true);
  assert.equal(window.DataEditTool.openAt(0, 10, 20), true);
  assert.deepEqual(focused, { index: 0, select: false, initial: null, caret: null });
});

test('Data Edit hit pointerdown does not re-select after openAt', () => {
  const source = fs.readFileSync(path.join(__dirname, '../gui/renderer.js'), 'utf8');
  const start = source.indexOf('window.DataEditTool?.openAt?.(index,e.clientX,e.clientY)');
  assert.ok(start >= 0);
  const end = source.indexOf('if(e.altKey){startAltDuplicateDrag', start);
  const block = source.slice(start, end > start ? end : start + 720);
  assert.doesNotMatch(block, /selectElement\(index\)/);
  assert.match(block, /textEditor\.focus\(\{preventScroll:true\}\)/);
  assert.doesNotMatch(block, /queueMicrotask\(focusCanvas\)/);
});

test('Data Edit toggle clears mouse focus chrome after click', () => {
  const toolbar = fs.readFileSync(path.join(__dirname, '../gui/formatting-toolbar.js'), 'utf8');
  assert.match(toolbar, /dataEditBtn\.onclick=event=>[\s\S]*event\.detail>0[\s\S]*dataEditBtn\.blur\(\)/);
  assert.match(toolbar, /\.text-format-row button\.is-active[\s\S]*border:1px solid #ca8a04!important/);
  assert.doesNotMatch(toolbar, /box-shadow:inset 0 0 0 1px #ca8a04/);
  assert.match(toolbar, /dataEditBtn\.className='data-edit-tool-toggle canvas-home-tool-toggle'/);
  assert.match(toolbar, /selectBtn\.setAttribute\('aria-label','Select \(mouse\)'\)/);
  assert.match(toolbar, /pointerdown[\s\S]*#ribbon-home \.text-format-row[\s\S]*active\.blur\(\)/);
});

test('blank-paper placement leaves keyboard focus in the new text editor', async () => {
  const dom=new JSDOM('<div id="previewFrame" tabindex="0"><svg><rect class="paper"/></svg></div>',{runScripts:'outside-only'});
  const w=dom.window,editing={elements:[]};
  w.getEditingTemplate=()=>editing;w.getEditorSel=()=>0;
  w.captureEditorPastePoint=()=>({x:12,y:20});
  w.insertEditorElement=()=>{const item={type:'text',text:''};editing.elements.push(item);return item;};
  w.focusTextProperty=()=>{const input=w.document.createElement('textarea');input.id='canvasTextEditor';w.document.body.append(input);input.focus();};
  w.eval(fs.readFileSync(path.join(__dirname,'../gui/data-edit-tool.js'),'utf8'));
  w.DataEditTool.setActive(true);
  assert.equal(w.DataEditTool.openAtPaper({button:0,target:w.document.querySelector('.paper')}),true);
  await new Promise(resolve=>queueMicrotask(resolve));
  assert.equal(w.document.activeElement.id,'canvasTextEditor');
  dom.window.close();
});

test('Data Edit finds the editable object under the pointer even while every selection overlay is hidden', () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="previewFrame"><div class="canvaswrap"><svg>'
    + '<rect class="hit" data-hit="0"/><rect class="hit" data-hit="1"/><rect class="hit" data-hit="2"/><rect class="hit" data-hit="3"/></svg></div></div></body></html>', { runScripts: 'outside-only' });
  const { window } = dom;
  const rects = [[0, 0, 100, 40], [20, 10, 80, 30], [200, 0, 260, 40], [0, 100, 50, 140]];
  [...window.document.querySelectorAll('.hit')].forEach((node, i) => { node.getBoundingClientRect = () => ({ left: rects[i][0], top: rects[i][1], right: rects[i][2], bottom: rects[i][3] }); });
  const editing = { elements: [{ type: 'text' }, { type: 'text' }, { type: 'box' }, { type: 'text', locked: true }] };
  window.getEditingTemplate = () => editing;
  window.liveOverlay = () => window.document.querySelector('#previewFrame .canvaswrap > svg');
  window.eval(fs.readFileSync(path.join(__dirname, '../gui/data-edit-tool.js'), 'utf8'));
  const at = (x, y) => window.DataEditTool.editableObjectAt({ clientX: x, clientY: y });
  assert.equal(at(5, 5).index, 0, 'a click inside the first text');
  assert.equal(at(50, 20).index, 1, 'where two texts overlap, the one on top wins');
  assert.equal(at(220, 20), null, 'a box cannot be edited here, so the click is not stolen');
  assert.equal(at(10, 110), null, 'a locked text is skipped');
  assert.equal(at(500, 500), null, 'empty paper');
});

test('Data Edit never loops forever when the previous text editor cannot be closed by blur', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="previewFrame"><div class="canvaswrap"><svg><rect class="paper" width="100" height="50"/></svg></div></div>'
    + '<textarea id="canvasTextEditor"></textarea></body></html>', { runScripts: 'outside-only' });
  const { window } = dom;
  const editing = { elements: [], width_mm: 50, height_mm: 25, margin_mm: {} };
  window.getEditingTemplate = () => editing;
  window.getEditorSel = () => 0;
  window.captureEditorPastePoint = () => ({ x: 10, y: 12 });
  window.cancelTextClick = () => {};
  let commits = 0, inserted = 0;
  window.CanvasTextEditor = { commit() { commits++; } };            // the editor stays open: dismiss did not run
  window.insertEditorElement = () => { inserted++; return null; };
  window.eval(fs.readFileSync(path.join(__dirname, '../gui/data-edit-tool.js'), 'utf8'));
  window.DataEditTool.setActive(true);
  const event = new window.Event('pointerdown', { bubbles: true, cancelable: true });
  Object.defineProperties(event, { button: { value: 0 }, target: { value: window.document.querySelector('.paper') } });
  assert.equal(window.DataEditTool.openAtPaper(event), true);
  for (let i = 0; i < 20; i++) await new Promise((resolve) => queueMicrotask(resolve));
  assert.equal(commits, 3, 'the editor is committed directly (not just blurred) and retried a bounded number of times');
  assert.equal(inserted, 0, 'no text is inserted over an editor that is still open');
});
