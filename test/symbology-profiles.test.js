'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const profiles = require('../gui/symbology-profiles');
const { catalog, encode } = require('../lib/barcode-catalog');
const { sampleTextForBcid, BARTENDER_SYMBOLOGIES } = require('../gui/object-properties-symbology.js');

const base = { show_text: false, x_mm: 0.254, bar_height_mm: 10 };
const hex = async (bcid, extra = {}) => (await encode({ ...base, bcid, text: sampleTextForBcid(bcid), ...extra })).bitmap_hex;

test('every symbology in the list has a profile entry or the default one, and every control maps to the encoder', async () => {
  const known = new Set(catalog.map(item => item.bcid));
  for (const [bcid] of Object.entries(profiles.profiles)) assert.ok(known.has(bcid), bcid + ' is an encoder symbology');
  // A choice may fail because the sample data does not fit it (too long, not numeric), never because the encoder does not understand it.
  // GS1 Digital Link needs a URI as its data, which the plain GS1 sample is not.
  const capacity = /maximum length|insufficient|too long|numeric|capacity|no valid symbol|Scheme must be|postcode/i;
  const failures = [];
  for (const [bcid, profile] of Object.entries(profiles.profiles)) {
    for (const control of profile.controls) {
      if (control.hold) continue;
      const values = control.type === 'check' ? [true, false] : control.type === 'text' ? ['', '12', '12345'] : control.choices.map(choice => choice[0]);
      for (const value of values) {
        try { await hex(bcid, { sym: { [control.key]: value } }); }
        catch (error) { if (!capacity.test(error.message)) failures.push(`${bcid}.${control.key}=${value}: ${error.message}`); }
      }
    }
  }
  assert.deepEqual(failures, []);
});

test('the choices change the symbol the way their label says', async () => {
  // BWIPP treats the level as a minimum and raises it while the symbol size allows, so use data that fills version 2.
  const long = 'http://goo.gl/0bis';
  assert.notEqual(await hex('qrcode', { text: long, sym: { ec: 'H' } }), await hex('qrcode', { text: long, sym: { ec: 'L' } }), 'QR error correction');
  assert.notEqual(await hex('qrcode', { sym: { version: '5' } }), await hex('qrcode'), 'QR version');
  assert.notEqual(await hex('qrcode', { sym: { mask: '3' } }), await hex('qrcode', { sym: { mask: '5' } }), 'QR mask');
  assert.notEqual(await hex('azteccode', { sym: { type: 'compact' } }), await hex('azteccode'), 'Aztec type');
  assert.notEqual(await hex('pdf417', { sym: { columns: '8' } }), await hex('pdf417'), 'PDF417 columns');
  assert.notEqual(await hex('pdf417', { sym: { truncated: true } }), await hex('pdf417'), 'PDF417 truncated');
  assert.notEqual(await hex('code39', { sym: { check: true } }), await hex('code39', { sym: {} }), 'Code 39 check digit');
  assert.equal(await hex('code39'), await hex('code39', { sym: { check: true } }), 'a document saved before these options keeps its check digit');
  assert.notEqual(await hex('interleaved2of5', { sym: { bearer: 'rect' } }), await hex('interleaved2of5', { sym: {} }), 'Interleaved bearer bars');
  assert.notEqual(await hex('interleaved2of5', { sym: { check: true } }), await hex('interleaved2of5', { sym: {} }), 'Interleaved 2 of 5 check digit is off until chosen');
  assert.notEqual(await hex('datamatrix', { sym: { size: 'rect' } }), await hex('datamatrix'), 'Data Matrix rectangle');
  assert.notEqual(await hex('codablockf', { sym: { columns: '8' } }), await hex('codablockf', { sym: { columns: '4' } }), 'CODABLOCK F columns');
});

test('Telepen numeric uses the numeric encoder and Codabar carries its start and stop characters', async () => {
  assert.equal(profiles.effectiveBcid('telepen', { type: 'numeric' }), 'telepennumeric');
  assert.equal(profiles.effectiveBcid('telepen', {}), 'telepen');
  assert.equal(profiles.transformText('rationalizedCodabar', '12345', { start: 'B', stop: 'C' }), 'B12345C');
  assert.equal(profiles.transformText('rationalizedCodabar', 'A12345B', {}), 'A12345B');
  const numeric = await encode({ ...base, bcid: 'telepen', text: '12345678', sym: { type: 'numeric' } });
  const alpha = await encode({ ...base, bcid: 'telepen', text: '12345678' });
  assert.notEqual(numeric.bitmap_hex, alpha.bitmap_hex);
});

test('postal codes hold their standard height and have no X dimension; matrix codes have no Density or Height', () => {
  for (const bcid of ['postnet', 'planet', 'auspost', 'japanpost', 'kix', 'royalmail', 'onecode']) {
    const p = profiles.profileFor(bcid);
    assert.equal(p.x, false, bcid + ' has no X dimension');
    assert.equal(p.postal, true);
    assert.ok(p.controls.some(c => c.hold), bcid + ' has Hold to specifications');
  }
  assert.equal(profiles.profileFor('postnet').holdHeightMm, 3.175);
  for (const bcid of ['qrcode', 'datamatrix', 'pdf417', 'azteccode', 'maxicode']) {
    const p = profiles.profileFor(bcid);
    assert.equal(p.density, false, bcid);
    assert.equal(p.height, false, bcid);
  }
  assert.equal(profiles.profileFor('code128').code128, true);
});

test('the Barcode Properties script list loads the profiles before the symbology page', () => {
  const defer = require('node:fs').readFileSync(require.resolve('../gui/document-launch-defer.js'), 'utf8');
  assert.ok(defer.indexOf("'symbology-profiles.js'") > 0 && defer.indexOf("'symbology-profiles.js'") < defer.indexOf("'object-properties-symbology.js'"));
  assert.ok(BARTENDER_SYMBOLOGIES.length > 0);
});
