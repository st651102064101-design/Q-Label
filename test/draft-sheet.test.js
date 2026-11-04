'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../gui/stock-apply');
const layout = require('../lib/draft-library-layout');
const {fitDraftSheetToArtwork} = require('../gui/draft-sheet');

const stock3666 = {
  manufacturer: 'Zweckform',
  name: '3666 - Ink Jet+Laser',
  width_mm: 38.1,
  height_mm: 21.209,
  printer_type: 'Page',
  shape: 0,
  corners_or_hole: 0,
  border_or_diameter_mm: 0,
  placeholder_or_border_mm: 0,
};

test('a draft label larger than its artwork shrinks to the artwork', () => {
  const template = {
    width_mm: 215.9,
    height_mm: 279.4,
    bartender_library_template: {draft_geometry: true},
    page: {enabled: true, manual_template: false, width_mm: 215.9, height_mm: 279.4, rows: 1, columns: 1},
    elements: [{x_mm: 8, y_mm: 5, width_mm: 200, height_mm: 130}]
  };
  fitDraftSheetToArtwork(template);
  assert.equal(template.width_mm, 215.9);
  assert.equal(template.height_mm, 135);
  assert.equal(template.page.manual_template, true);
  assert.equal(template.page.height_mm, 135);
});

test('a draft already filled by its artwork keeps its size', () => {
  const template = {
    width_mm: 215.9,
    height_mm: 139.7,
    bartender_library_template: {draft_geometry: true},
    elements: [{x_mm: 8, y_mm: 5, width_mm: 200, height_mm: 129.5}]
  };
  fitDraftSheetToArtwork(template);
  assert.equal(template.width_mm, 215.9);
  assert.equal(template.height_mm, 139.7);
});

test('inch-sized draft coordinates on a large sheet are converted to millimeters', () => {
  delete globalThis.QLabelStockCatalog;
  const template = {
    width_mm: 215.9,
    height_mm: 279.4,
    bartender_library_template: {draft_geometry: true},
    elements: [{x_mm: 0.3, y_mm: 0.2, width_mm: 8.2, height_mm: 5.3}]
  };
  fitDraftSheetToArtwork(template);
  assert.ok(template.width_mm > 200);
  assert.ok(template.height_mm > 130);
  assert.ok(Math.abs(template.elements[0].width_mm - 8.2 * 25.4) < 2, 'inch coordinates convert to millimeters before edge fit');
});

test('Zweckform 3666 draft picks catalog stock, rounded shape, and fits barcode', () => {
  globalThis.QLabelStockCatalog = {
    getManufacturers: () => ['Zweckform'],
    getStocks: (manufacturer) => (manufacturer === 'Zweckform' ? [stock3666] : []),
  };
  const template = {
    width_mm: 40,
    height_mm: 24,
    bartender_library_template: {draft_geometry: true, name: 'Asset Label Zweckform 3666'},
    elements: [{
      type: 'barcode128',
      x_mm: 0,
      y_mm: 16,
      width_mm: 42,
      height_mm: 5,
      font_size_pt: 8,
      barcode_spec: {show_text: true},
    }],
  };
  fitDraftSheetToArtwork(template);
  assert.equal(template.width_mm, 38.1);
  assert.equal(template.height_mm, 21.209);
  assert.equal(template.label_shape, 'rounded');
  assert.ok(Number(template.corner_radius_mm) > 0);
  const el = template.elements[0];
  const footprint = layout.barcodeFootprintMm(el);
  assert.ok(el.y_mm + footprint.height <= 21.209 - 1.2 + 0.01);
  delete globalThis.QLabelStockCatalog;
});
