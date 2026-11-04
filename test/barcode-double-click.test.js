'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('barcode canvas hits defer move drag and handle double-click editing', () => {
  const renderer = fs.readFileSync(require.resolve('../gui/renderer.js'), 'utf8');
  const properties = fs.readFileSync(require.resolve('../gui/object-properties.js'), 'utf8');
  assert.match(renderer, /openBarcodeOnDoubleClick/);
  assert.match(renderer, /window\.isBarcodeElement\?\.\(editing\?\.elements\?\.\[index\]\)\)/);
  assert.match(renderer, /addEventListener\('dblclick'/);
  assert.match(renderer, /noteBarcodeClickPulse/);
  assert.match(renderer, /scheduleBarcodeHriEdit/);
  assert.match(renderer, /openObjectFromCanvasDoubleClick/);
  assert.match(renderer, /_qlabelObjectDblClickBound/);
  assert.doesNotMatch(renderer, /barcodeHumanReadableAt[\s\S]{0,120}focusBarcodeData\(index/);
  const openBlock=renderer.match(/function openBarcodeOnDoubleClick[\s\S]*?^}/m)?.[0]||'';
  assert.match(openBlock, /openObjectProperties/);
  assert.doesNotMatch(openBlock, /focusBarcodeData/);
  assert.match(properties, /openBarcodeOnDoubleClick\?\.\(at\)/);
  assert.match(properties, /#canvasBarcodeEditor/);
});
