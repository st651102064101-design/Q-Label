'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Page Setup preview commits form fields on change, not on input', () => {
  const source = fs.readFileSync(path.join(__dirname, '../gui/modal-preview.js'), 'utf8');
  assert.match(source, /event\.type==='change'&&event\.target\.checkValidity\(\)&&typeof readEditorIntoDraft/);
  assert.match(source, /event\.type==='input'&&event\.target\.checkValidity\(\)&&typeof readPageSetup/);
  assert.match(source, /readPageSetup\(\{writeDom:false\}\)/);
});

test('readPageSetup can skip rewriting the focused Page Setup field', () => {
  const source = fs.readFileSync(path.join(__dirname, '../gui/renderer.js'), 'utf8');
  assert.match(source, /function pageSetupFocusedFieldId/);
  assert.match(source, /writeDom=options\.writeDom!==false/);
  assert.match(source, /window\.readPageSetup=readPageSetup/);
});

test('opening a modal dismisses floating canvas editors', () => {
  const modal = fs.readFileSync(path.join(__dirname, '../gui/modal-windows.js'), 'utf8');
  const renderer = fs.readFileSync(path.join(__dirname, '../gui/renderer.js'), 'utf8');
  assert.match(modal, /window\.dismissFloatingCanvasEditors\?\.\(\)/);
  assert.match(renderer, /window\.dismissFloatingCanvasEditors=/);
});
