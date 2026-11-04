'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');

function loadStatusApi() {
  const src = fs.readFileSync(require.resolve('../gui/renderer.js'), 'utf8');
  const start = src.indexOf('let documentSaveHint = ');
  const end = src.indexOf('\nasync function saveEditor(', start);
  const dom = new JSDOM('<!doctype html><body><span id="edTitle"></span><input id="edName" value="new-label"><div id="editorStatus" hidden></div></body>');
  const context = {
    documentSaveHint: undefined,
    document: dom.window.document,
    el: id => dom.window.document.getElementById(id),
    current: { name: 'new-label', file: 'new-label.qlabel' },
    editing: { name: 'new-label' },
    t: (key, opts) => (key === 'dyn.editTitle' ? `Editing: ${opts.n}` : key === 'dyn.savedToThisPc' ? 'Saved to this PC' : key),
    statusBadgeTimer: undefined,
    clearTimeout: () => {},
  };
  vm.runInNewContext(src.slice(start, end), context);
  return { ...context, dom };
}

test('save success updates ribbon title and skips visible toast', () => {
  const api = loadStatusApi();
  api.setEditorStatus('ok', 'Saved successfully.');
  assert.equal(api.el('edTitle').textContent, 'Editing: new-label • Saved to this PC');
  const announcer = api.el('editorStatus');
  assert.equal(announcer.className, 'toolbar-status');
  assert.equal(announcer.style.cssText, '');
  assert.doesNotMatch(announcer.style.cssText, /position:fixed/);
  api.dom.window.close();
});

test('save success with path uses the same title hint', () => {
  const api = loadStatusApi();
  api.setEditorStatus('ok', 'Saved successfully: C:\\Users\\x\\new-label.qlabel');
  assert.match(api.el('edTitle').textContent, /Saved to this PC$/);
  api.dom.window.close();
});

test('editing clears saved hint from title', () => {
  const api = loadStatusApi();
  api.setEditorStatus('ok', 'Saved successfully.');
  api.clearDocumentSaveHint();
  assert.equal(api.el('edTitle').textContent, 'Editing: new-label');
  api.dom.window.close();
});
