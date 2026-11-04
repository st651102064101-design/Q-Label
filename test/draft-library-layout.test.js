'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const layout = require('../lib/draft-library-layout');

test('libraryStockHint reads Zweckform stock code from template name', () => {
  const hint = layout.libraryStockHint({bartender_library_template: {name: 'Asset Label Zweckform 3666'}});
  assert.deepEqual(hint, {manufacturer: 'Zweckform', stockCode: '3666'});
});

test('fitDraftElementsToLabel keeps wide barcode inside label with bottom margin', () => {
  const labelH = 21.209;
  const labelW = 38.1;
  const template = {
    width_mm: labelW,
    height_mm: labelH,
    elements: [{
      type: 'barcode128',
      x_mm: 0,
      y_mm: 14,
      width_mm: 42,
      height_mm: 5,
      font_size_pt: 8,
      barcode_spec: {show_text: true},
    }],
  };
  layout.fitDraftElementsToLabel(template);
  const el = template.elements[0];
  const footprint = layout.barcodeFootprintMm(el);
  assert.ok(el.width_mm <= labelW - 1.6 + 0.01, 'barcode width fits inner label');
  assert.ok(el.x_mm >= 0.8 - 0.01);
  assert.ok(el.x_mm + el.width_mm <= labelW - 0.8 + 0.01);
  assert.ok(el.y_mm + footprint.height <= labelH - 1.2 + 0.01, 'HRI stays above bottom margin');
});
