'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

function mountToolbar(w) {
  w.eval(fs.readFileSync(require.resolve('../gui/ribbon-color-icons.js'), 'utf8'));
  w.eval(fs.readFileSync(require.resolve('../gui/formatting-capabilities.js'), 'utf8'));
  require('./helpers/renderer-selection').installWindow(w);
  w.eval(fs.readFileSync(require.resolve('../gui/formatting-toolbar.js'), 'utf8'));
}

test('Select (mouse) and Data Edit canvas tools use distinct icon-only ribbon buttons', () => {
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
  mountToolbar(w);
  const select = w.document.querySelector('.canvas-select-tool-toggle');
  const dataEdit = w.document.querySelector('.data-edit-tool-toggle');
  assert.equal(select?.getAttribute('aria-label'), 'Select (mouse)');
  assert.equal(dataEdit?.getAttribute('aria-label'), 'Data Edit');
  assert.ok(!select?.classList.contains('canvas-home-tool-labeled'));
  assert.ok(!dataEdit?.classList.contains('canvas-home-tool-labeled'));
  assert.equal(select?.querySelector('.canvas-home-tool-label'), null);
  const selectSvg = select.querySelector('svg.ribbon-color-icon');
  const dataEditSvg = dataEdit.querySelector('svg.ribbon-color-icon');
  assert.ok(selectSvg && dataEditSvg);
  assert.notEqual(selectSvg.innerHTML, dataEditSvg.innerHTML);
  assert.match(selectSvg.innerHTML, /stroke="#2f6fd6"|fill="#cfe1fb"/i, 'Select (mouse) shows a pointer arrow');
  assert.match(dataEditSvg.innerHTML, /<text[^>]*>T<\/text>/i, 'Data Edit shows a letter T glyph');
  assert.doesNotMatch(selectSvg.innerHTML, /stroke-dasharray/i, 'Select (mouse) is not a dashed selection box');
  dom.window.close();
});

test('ribbon icon registry keeps canvas tool revisions distinct', () => {
  const icons = require('../gui/ribbon-color-icons');
  const select = icons.iconForLabel('Select (mouse)');
  const dataEdit = icons.iconForLabel('Data Edit');
  assert.notEqual(select, dataEdit);
  assert.match(select, /canvas-select-v3/);
  assert.match(dataEdit, /canvas-data-edit-v4/);
});
