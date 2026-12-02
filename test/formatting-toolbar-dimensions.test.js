'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

test('Home formatting row omits line spacing and text box height inputs', () => {
  const dom = new JSDOM('<!doctype html><body><div id="ribbon-home"></div></body>', { runScripts: 'dangerously', url: 'http://localhost' });
  const w = dom.window;
  w.mmToUnit = (v) => Number(v);
  w.unitToMm = (v) => Number(v);
  w.unitSuffix = () => 'mm';
  w.measureUnit = () => 'mm';
  w.measureDpi = () => 203;
  w.editing = { dpi: 203, elements: [] };
  w.editorSel = -1;
  w.editorSelection = new Set();
  w.readEditorIntoDraft = () => {};
  w.pushSnapshot = () => {};
  w.renderEditorElements = () => {};
  w.drawEditorCanvas = () => {};
  w.touchEditor = () => {};
  w.persistEditor = async () => {};
  w.sampleData = () => ({});
  w.eval(fs.readFileSync(require.resolve('../gui/formatting-capabilities.js'), 'utf8'));
  require('./helpers/renderer-selection').installWindow(w);
  w.eval(fs.readFileSync(require.resolve('../gui/formatting-toolbar.js'), 'utf8'));
  const panel = w.document.querySelector('.text-format-tools');
  assert.ok(panel);
  assert.equal(panel.querySelector('[aria-label="Line spacing"]'), null);
  assert.equal(panel.querySelector('[aria-label="Text box height"]'), null);
  assert.equal(panel.querySelector('[aria-label="Width"]'), null, 'width input was removed from the ribbon');
  assert.equal(panel.querySelector('[aria-label="Vertical alignment"]'), null, 'vertical alignment menu was removed from the ribbon');
  dom.window.close();
});
