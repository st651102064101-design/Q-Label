'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../gui/renderer.js'), 'utf8');

test('text resize pulls the redrawn selection back onto the dragged box on release', () => {
  const release = source.slice(source.indexOf('const up = (ev) => {'), source.indexOf('const shiftKeyChange='));
  assert.match(release, /mode==='resize'&&elem\.type==='text'&&previewBox/, 'correction only runs for a text resize that produced a preview box');
  assert.match(release, /liveOverlay\(\)\?\._editorBoxes\?\.find\(item=>item\.index===index\)/, 'measures the redrawn box');
  assert.match(release, /previewBox\.w\/box\.w/, 'scales to the dragged width');
  assert.match(release, /previewBox\.h\/box\.h/, 'scales to the dragged height');
  assert.match(release, /elem\.x_mm=\(Number\(elem\.x_mm\)\|\|0\)\+dx/, 'moves the text back to the dragged position');
  assert.ok(release.indexOf('previewBox.w/box.w') > release.indexOf('renderEditorElements();drawEditorCanvas();'), 'runs after the first redraw');
});

test('Background image Remove, Print and Opacity controls are shown only when a background exists', () => {
  assert.match(source, /for\(const id of \['clearBackgroundBtn','printBackground','backgroundOpacity'\]\)/);
  assert.match(source, /target\.style\.display=editing\.background\?'':'none'/);
});
