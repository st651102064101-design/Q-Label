'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const fs = require('node:fs');
const path = require('node:path');

function loadTools(dom) {
  const { window } = dom;
  window.eval(fs.readFileSync(path.join(__dirname, '../gui/keyboard-physical-key.js'), 'utf8'));
  window.eval(fs.readFileSync(path.join(__dirname, '../gui/data-edit-tool.js'), 'utf8'));
  window.eval(fs.readFileSync(path.join(__dirname, '../gui/canvas-home-tools.js'), 'utf8'));
  return window;
}

test('CanvasHomeTools keeps Select active by default and turns off Data Edit', () => {
  const dom = new JSDOM(
    '<!doctype html><html><body><div id="previewFrame"></div><button class="canvas-select-tool-toggle" aria-pressed="false"></button><button class="data-edit-tool-toggle" aria-pressed="false"></button></body></html>',
    { runScripts: 'outside-only' },
  );
  const w = loadTools(dom);
  w.CanvasHomeTools.syncButtons();
  assert.equal(w.document.querySelector('.canvas-select-tool-toggle').getAttribute('aria-pressed'), 'true');
  w.DataEditTool.setActive(true);
  assert.equal(w.document.querySelector('.canvas-select-tool-toggle').getAttribute('aria-pressed'), 'false');
  w.CanvasHomeTools.activateSelect();
  assert.equal(w.DataEditTool.isActive(), false);
  assert.equal(w.document.querySelector('.canvas-select-tool-toggle').getAttribute('aria-pressed'), 'true');
  assert.equal(w.document.getElementById('previewFrame').classList.contains('is-canvas-select-mode'), true);
});

test('T activates Data Edit with Thai IME key character', () => {
  const dom = new JSDOM(
    '<!doctype html><html><body><div id="previewFrame"></div><button class="data-edit-tool-toggle" aria-pressed="false"></button></body></html>',
    { runScripts: 'outside-only' },
  );
  const w = loadTools(dom);
  w.getEditingTemplate = () => ({ elements: [] });
  w.document.body.dispatchEvent(
    new w.KeyboardEvent('keydown', { key: 'ฤ', code: 'KeyT', bubbles: true, cancelable: true }),
  );
  assert.equal(w.DataEditTool.isActive(), true);
});

test('T activates Data Edit when a label document is open', () => {
  const dom = new JSDOM(
    '<!doctype html><html><body><div id="previewFrame"></div><button class="canvas-select-tool-toggle" aria-pressed="true"></button><button class="data-edit-tool-toggle" aria-pressed="false"></button></body></html>',
    { runScripts: 'outside-only' },
  );
  const w = loadTools(dom);
  w.getEditingTemplate = () => ({ elements: [] });
  w.CanvasHomeTools.syncButtons();
  w.document.body.dispatchEvent(
    new w.KeyboardEvent('keydown', { key: 't', bubbles: true, cancelable: true }),
  );
  assert.equal(w.DataEditTool.isActive(), true);
  assert.equal(w.document.querySelector('.data-edit-tool-toggle').getAttribute('aria-pressed'), 'true');
  assert.equal(w.document.querySelector('.canvas-select-tool-toggle').getAttribute('aria-pressed'), 'false');
});

test('A returns to Select from idle Data Edit with Thai IME key', () => {
  const dom = new JSDOM(
    '<!doctype html><html><body><div id="previewFrame"></div><button class="canvas-select-tool-toggle" aria-pressed="false"></button><button class="data-edit-tool-toggle" aria-pressed="false"></button></body></html>',
    { runScripts: 'outside-only' },
  );
  const w = loadTools(dom);
  w.getEditingTemplate = () => ({ elements: [] });
  w.DataEditTool.setActive(true);
  w.document.body.dispatchEvent(
    new w.KeyboardEvent('keydown', { key: 'ฟ', code: 'KeyA', bubbles: true, cancelable: true }),
  );
  assert.equal(w.DataEditTool.isActive(), false);
  assert.equal(w.document.querySelector('.canvas-select-tool-toggle').getAttribute('aria-pressed'), 'true');
});

test('A returns to Select from idle Data Edit', () => {
  const dom = new JSDOM(
    '<!doctype html><html><body><div id="previewFrame"></div><button class="canvas-select-tool-toggle" aria-pressed="false"></button><button class="data-edit-tool-toggle" aria-pressed="false"></button></body></html>',
    { runScripts: 'outside-only' },
  );
  const w = loadTools(dom);
  w.getEditingTemplate = () => ({ elements: [] });
  w.DataEditTool.setActive(true);
  w.document.body.dispatchEvent(
    new w.KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true }),
  );
  assert.equal(w.DataEditTool.isActive(), false);
  assert.equal(w.document.querySelector('.canvas-select-tool-toggle').getAttribute('aria-pressed'), 'true');
});

test('A is ignored when Select is already active', () => {
  const dom = new JSDOM(
    '<!doctype html><html><body><div id="previewFrame"></div><button class="canvas-select-tool-toggle" aria-pressed="true"></button><button class="data-edit-tool-toggle" aria-pressed="false"></button></body></html>',
    { runScripts: 'outside-only' },
  );
  const w = loadTools(dom);
  w.getEditingTemplate = () => ({ elements: [] });
  w.CanvasHomeTools.syncButtons();
  const event = new w.KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });
  w.document.body.dispatchEvent(event);
  assert.equal(event.defaultPrevented, false);
  assert.equal(w.DataEditTool.isActive(), false);
});

test('Data Edit activation clears object selection chrome helpers', () => {
  const source = fs.readFileSync(require.resolve('../gui/canvas-home-tools.js'), 'utf8');
  assert.match(source, /clearEditorObjectSelectionForDataEdit/);
  assert.match(source, /isDataEditIdleForObjectTools/);
  const renderer = fs.readFileSync(require.resolve('../gui/renderer.js'), 'utf8');
  assert.match(renderer, /clearEditorObjectSelectionForDataEdit/);
  assert.match(renderer, /!window\.DataEditTool\?\.isActive/);
  const formatting = fs.readFileSync(require.resolve('../gui/formatting-toolbar.js'), 'utf8');
  assert.match(formatting, /getDataEditIdleDraft/);
  assert.doesNotMatch(formatting, /dataEditIdleForObjectTools\(\)\)\{\s*clearFormatting\.disabled=true[\s\S]*?return;/);
  assert.match(formatting, /formatDisplayNumber/);
  assert.match(formatting, /textFormattingActive/);
  assert.match(formatting, /requiresTextFormatting/);
  assert.doesNotMatch(formatting, /font_size_pt[\s\S]{0,400}\.toFixed\(1\)/);
  assert.match(formatting, /format-font-size-steps/);
  assert.match(formatting, /fontSizeField\.parentElement\?\.after\(fontSizeSteps\)/);
  assert.match(formatting, /viewBox="0 0 22 22"[\s\S]*y="18\.5"/);
  assert.match(formatting, /\.text-format-line:first-child\{[^}]*padding-top:2px/);
  assert.match(formatting, /button\.format-font-size-step\{[^}]*width:30px!important/);
  assert.match(formatting, /stepFontSize\(delta\)/);
});

test('Data Edit text dismiss keeps the tool active unless Esc was used in the inline editor', () => {
  const source = fs.readFileSync(require.resolve('../gui/renderer.js'), 'utf8');
  const start = source.indexOf('function dismissCanvasTextEditor(', source.indexOf('function focusTextProperty('));
  const end = source.indexOf('function shouldKeepCanvasTextEditorForFocus', start);
  assert.ok(start >= 0 && end > start);
  const block = source.slice(start, end);
  assert.match(block, /dataEditEscapeToSelect[\s\S]*returnToSelectAfterDataEdit/);
  assert.match(block, /else if\(clickToType\)window\.CanvasHomeTools\?\.syncButtons/);
});

test('Select commits typed Data Edit text instead of cancelling it', () => {
  const dom = new JSDOM(
    '<!doctype html><html><body><div id="previewFrame"></div><button class="canvas-select-tool-toggle"></button><textarea id="canvasTextEditor">saved text</textarea></body></html>',
    { runScripts: 'outside-only' },
  );
  const w = loadTools(dom);
  let commits = 0;
  w.CanvasTextEditor = { commit() { commits++; w.document.getElementById('canvasTextEditor').remove(); } };
  w.DataEditTool.setActive(true);
  w.CanvasHomeTools.activateSelect({ focusPreview: false });
  assert.equal(commits, 1, 'Select commits the active text editor once');
  assert.equal(w.DataEditTool.isActive(), false);
  dom.window.close();
});

test('Select leaves Data Edit before committing inline text so object commands never flash', () => {
  const dom = new JSDOM(
    '<!doctype html><html><body><div id="previewFrame"></div><button class="canvas-select-tool-toggle"></button><textarea id="canvasTextEditor">saved text</textarea></body></html>',
    { runScripts: 'outside-only' },
  );
  const w = loadTools(dom);
  const order = [];
  const setActive = w.DataEditTool.setActive;
  w.DataEditTool.setActive = function setActiveTracked(value, options) {
    order.push(`data-edit:${value}`);
    return setActive.call(this, value, options);
  };
  w.CanvasTextEditor = { commit() { order.push('commit'); w.document.getElementById('canvasTextEditor').remove(); } };
  w.DataEditTool.setActive(true);
  order.length = 0;
  w.CanvasHomeTools.activateSelect({ focusPreview: false });
  assert.deepEqual(order.slice(0, 2), ['data-edit:false', 'commit']);
  dom.window.close();
});
