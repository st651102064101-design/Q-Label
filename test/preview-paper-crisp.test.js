'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');

test('preview pane avoids ruler backdrop blur and gives the paper a crisp edge',()=>{
  const html=fs.readFileSync(require.resolve('../gui/index.html'),'utf8');
  assert.doesNotMatch(html,/#previewRuler[^}]*backdrop-filter/);
  assert.match(html,/\.preview-pane \.canvaswrap>svg\{[^}]*box-shadow:none/);
  assert.doesNotMatch(fs.readFileSync(require.resolve('../gui/preview.js'),'utf8'),/template-boundary/);
});

test('renderer shares snapped paper geometry between rulers and pointer readouts',()=>{
  const source=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
  assert.match(source,/function snapPreviewCssPx/);
  assert.match(source,/function previewPaperFrameRect/);
  assert.match(source,/const paper=previewPaperFrameRect\(frame,svg\)/);
  assert.match(source,/previewPaperScreenRect\(frame,svg\)/);
  assert.match(source,/previewLabelFaceUserRect\(svg\)/);
});
