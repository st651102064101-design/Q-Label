'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');

function loadTemplateFindSlice() {
  const source = fs.readFileSync(require.resolve('../gui/renderer'), 'utf8');
  const start = source.indexOf('function countTemplateTextMatches(');
  const end = source.indexOf('async function replaceTemplateText(');
  assert.ok(start >= 0 && end > start, 'renderer find/replace slice bounds');
  return source.slice(start, end);
}

test('countTemplateTextMatches scans text, object names, and table cells', () => {
  const context = { editing: null };
  vm.createContext(context);
  vm.runInContext(loadTemplateFindSlice(), context);
  const elements = [
    { type: 'text', text: 'Hello world', label: 'Text 1' },
    { type: 'text', text: 'Hello', label: 'Hello label' },
    { table_model: { values: [['Hello', 'x'], ['y', 'Hello Hello']] } },
  ];
  assert.equal(context.countTemplateTextMatches('Hello', elements), 6);
  assert.equal(context.countTemplateTextMatches('missing', elements), 0);
});

test('find dialog action buttons render SVG icons in the DOM', async () => {
  const dom = new JSDOM('<body></body>');
  dom.window.HTMLDialogElement.prototype.showModal = function showModal() { this.open = true; };
  dom.window.HTMLDialogElement.prototype.close = function close() { this.open = false; };
  const context = {
    document: dom.window.document,
    editing: { elements: [{ type: 'text', text: 'sample' }] },
  };
  vm.createContext(context);
  vm.runInContext(loadTemplateFindSlice(), context);
  const pending = context.openTemplateFindDialog({ focusReplace: false });
  const dialog = dom.window.document.querySelector('.template-find-dialog');
  assert.ok(dialog, 'dialog is mounted');
  const okButton = dialog.querySelector('[data-ok]');
  const cancelButton = dialog.querySelector('[data-cancel]');
  assert.ok(okButton.querySelector('svg'), 'Find button includes SVG');
  assert.equal(okButton.querySelector('svg').getAttribute('aria-hidden'), 'true');
  assert.match(okButton.querySelector('path')?.getAttribute('d') || '', /M11 19/);
  assert.ok(cancelButton.querySelector('svg'), 'Cancel button includes SVG');
  cancelButton.click();
  assert.equal(await pending, null);
  dom.window.close();
});
