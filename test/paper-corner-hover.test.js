'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('paper corner icon stays visible; outline and tooltip show on hover', () => {
  const source = fs.readFileSync(path.join(__dirname, '../gui/renderer.js'), 'utf8');
  assert.match(source, /\.paper-corner-hit/);
  assert.match(source, /data-paper-corner="true"/);
  assert.match(source, /followPaperCorner/);
  assert.match(source, /paper-corner-hit \.paper-corner-control\{[^}]*opacity:1/);
  assert.match(source, /paper-corner-value\{display:none/);
  assert.match(source, /paper-corner-hit:hover \.paper-corner-control \.paper-corner-value/);
  assert.match(source, /paper-corner-value\{display:none/);
  assert.match(source, /paper-corner-control\{[^}]*outline:none/);
  assert.match(source, /syncPaperCornerHover/);
  assert.doesNotMatch(source, /paper-corner-hit \.paper-corner-control\{[^}]*opacity:0/);
  assert.match(source, /paintLivePaperCornerRadius/);
  assert.match(source, /if\(!paperCornerDragging\)renderPaperCornerControl/);
  assert.match(source, /cornerWrap&&!paperCornerDragging/);
  assert.match(source, /paper-corner-drag-guide/);
  assert.match(source, /cornerRadiusFromDrag/);
  assert.match(source, /paper-corner-original-tag/);
});

test('corner drag original guide uses page setup design radius', () => {
  const source = fs.readFileSync(path.join(__dirname, '../gui/renderer.js'), 'utf8');
  assert.match(source, /corner_radius_design_mm/);
  assert.match(source, /paperCornerDesignReferenceMm/);
  assert.match(source, /refClientX=startClientX\+\(origin-startMm\)\*pixelsPerMm/);
  assert.match(source, /guideX=startX\+\(originMm-startMm\)\*ppm/);
  assert.match(source, /referenceRadiusMm:paperCornerDesignReferenceMm/);
  assert.match(source, /drag back here/);
});
