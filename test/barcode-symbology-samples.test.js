'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { catalog, encode } = require('../lib/barcode-catalog');
const { sampleTextForBcid } = require('../gui/object-properties-symbology.js');

// Changing the symbology in Barcode Properties replaces the data with a sample. A sample the encoder rejects
// (for example 12345678 for EAN-5 or USPS Intelligent Mail) made the change silently not apply.
test('every symbology in the catalog has sample data its encoder accepts', async () => {
  const failures = [];
  for (const symbol of catalog) {
    const text = sampleTextForBcid(symbol.bcid);
    try {
      const result = await encode({ bcid: symbol.bcid, text, show_text: true, x_mm: 0.254, bar_height_mm: 10 });
      if (!(result.bitmap_width > 0 && result.bitmap_height > 0)) failures.push(`${symbol.bcid}: empty bitmap`);
    } catch (error) {
      failures.push(`${symbol.bcid} (${text}): ${error.message}`);
    }
  }
  assert.deepEqual(failures, []);
});

test('sample data differs by symbology where the data format differs', () => {
  assert.equal(sampleTextForBcid('ean5'), '90200');
  assert.notEqual(sampleTextForBcid('onecode'), '12345678');
  assert.equal(sampleTextForBcid('code128'), '12345678');
});

// BWIPP rejects an add-on guard mark placed more than 150 modules up, so EAN-2/EAN-5 could not be applied at small X dimensions.
test('EAN-2 and EAN-5 encode at a 3.28 mil X dimension with a 12.9 mm bar height', async () => {
  for (const bcid of ['ean2', 'ean5']) {
    const result = await encode({ bcid, text: sampleTextForBcid(bcid), show_text: true, x_mm: 0.083312, bar_height_mm: 12.91 });
    assert.ok(result.bitmap_width > 0, bcid);
  }
});

test('raster HRI text stays readable at small X dimensions (physically sized, within the BWIPP limit)', async () => {
  const small = await encode({ bcid: 'code128', text: '12345678', show_text: true, x_mm: 0.083312, bar_height_mm: 10 });
  const base = await encode({ bcid: 'code128', text: '12345678', show_text: true, x_mm: 0.083312, bar_height_mm: 10, hri_font_pt: 4 });
  assert.ok(small.bitmap_height > base.bitmap_height, 'the default 9 pt text is taller than a 4 pt text');
});
