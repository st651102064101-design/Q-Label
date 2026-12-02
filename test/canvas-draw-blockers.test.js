'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = file => fs.readFileSync(path.join(__dirname, '../gui', file), 'utf8');

test('opening a document releases everything that pauses canvas drawing', () => {
  const source = read('renderer.js');
  const release = source.slice(source.indexOf('function releaseCanvasDrawBlockers()'), source.indexOf('function openEditor('));
  for (const reset of ['window.pageSetupCanvasSnapshot=null', 'activeObjectGesture=false', 'deferredGestureDraw=false', 'deferredDataEditCanvasDraw=false', "'canvasTextEditor'", 'setup.close()']) assert.ok(release.includes(reset), reset);
  const open = source.slice(source.indexOf('function openEditor('));
  const call = open.indexOf('releaseCanvasDrawBlockers();');
  assert.ok(call > 0 && call < open.indexOf('editing = JSON.parse'), 'released before the document is replaced');
});

test('Page Setup releases the canvas however its dialog is closed', () => {
  assert.match(read('page-setup.js'), /setupDialog\.addEventListener\('close',[^\n]*window\.pageSetupCanvasSnapshot=null/);
});
