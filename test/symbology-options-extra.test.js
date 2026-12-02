'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const profiles = require('../gui/symbology-profiles');
const { encode } = require('../lib/barcode-catalog');
const { sampleTextForBcid } = require('../gui/object-properties-symbology.js');

const base = { show_text: false, x_mm: 0.254, bar_height_mm: 10 };
const enc = (bcid, extra = {}) => encode({ ...base, bcid, text: sampleTextForBcid(bcid), ...extra });
const hex = async (bcid, extra) => (await enc(bcid, extra)).bitmap_hex;

test('QR error correction is the exact level chosen, not a minimum', async () => {
  const levels = [];
  for (const ec of ['L', 'M', 'Q', 'H']) levels.push(await hex('qrcode', { text: 'HELLO', sym: { ec } }));
  assert.equal(new Set(levels).size, 4, 'four levels give four different symbols for short data');
  assert.deepEqual(profiles.bwipOptions('qrcode', { ec: 'Q' }), { eclevel: 'Q', fixedeclevel: true });
  assert.deepEqual(profiles.bwipOptions('qrcode', {}, true), {}, 'documents saved before the options keep their output');
});

test('ECI, GS1 Digital Link, supplemental, guard marks and white on black reach the encoder', async () => {
  assert.equal(profiles.withEci('a^b', 26), '^ECI000026a^094b');
  assert.notEqual(await hex('qrcode', { sym: { eci: '26' } }), await hex('qrcode', { sym: {} }), 'QR ECI');
  assert.notEqual(await hex('datamatrix', { sym: { eci: '3' } }), await hex('datamatrix', { sym: {} }), 'Data Matrix ECI');
  assert.equal(profiles.effectiveBcid('gs1qrcode', { dlink: true }), 'gs1dlqrcode');
  await enc('gs1qrcode', { text: 'https://id.gs1.org/01/09506000134352', sym: { dlink: true } });
  assert.notEqual(await hex('ean13', { sym: { addon: '12' } }), await hex('ean13', { sym: {} }), 'EAN-13 2-digit supplemental');
  assert.notEqual(await hex('upca', { sym: { addon: '12345' } }), await hex('upca', { sym: {} }), 'UPC-A 5-digit supplemental');
  await assert.rejects(enc('ean13', { sym: { addon: '123' } }), /2 or 5 digits/);
  const plain = await enc('code128', { sym: {} }), inverse = await enc('code128', { sym: { inverse: true } });
  assert.notEqual(inverse.bitmap_hex, plain.bitmap_hex);
  assert.ok(profiles.profileFor('code128').controls.some(c => c.key === 'inverse'), 'every symbology offers White on black');
});

test('Data Matrix prefix, MSI check digit types and MaxiCode modes 2 and 3', async () => {
  const plain = await hex('datamatrix', { text: 'ABC', sym: {} });
  const m05 = await hex('datamatrix', { text: 'ABC', sym: { prefix: 'macro05' } }), m06 = await hex('datamatrix', { text: 'ABC', sym: { prefix: 'macro06' } });
  const prog = await hex('datamatrix', { text: 'ABC', sym: { prefix: 'prog' } });
  assert.equal(new Set([plain, m05, m06, prog]).size, 4, 'each prefix gives a different symbol');
  await assert.rejects(enc('datamatrix', { text: 'A', sym: { prefix: 'prog', eci: '26' } }), /cannot be combined/);
  const msi = [];
  for (const checktype of ['none', 'mod10', 'mod1010', 'mod11', 'mod1110']) msi.push(await hex('msi', { text: '80523', sym: { checktype } }));
  assert.equal(new Set(msi).size, 5, 'five MSI check digit choices');
  const mc2 = profiles.composeWizard('maxicode', { postal: '152382802', country: '840', service: '001', message: 'HELLO' });
  assert.equal(mc2.sym.mode, '2');
  const mc3 = profiles.composeWizard('maxicode', { postal: 'B1050', country: '056', service: '999', message: 'HELLO' });
  assert.equal(mc3.sym.mode, '3');
  assert.notEqual(await hex('maxicode', { text: mc2.text, sym: mc2.sym }), await hex('maxicode', { text: mc3.text, sym: mc3.sym }));
  assert.deepEqual(profiles.WIZARDS.maxicode.parse(mc2.text), { postal: '152382802', country: '840', service: '001', message: 'HELLO' });
});

test('postal Data Source Wizards build data the encoder accepts and reject wrong fields', async () => {
  const cases = {
    onecode: { barcodeId: '01', serviceType: '234', mailerSerial: '567094987654321', routing: '01234567891' },
    postnet: { zip: '55431', plus4: '1234', dp: '01' }, planet: { code: '40123456789' },
    royalmail: { postcode: 'LU1 3TU', dps: '1A' }, kix: { postcode: '2500GG', house: '30', suffix: 'B' },
    japanpost: { zip: '263-0023', address: '1-23-4' }, auspost: { fcc: '11', dpid: '39987520', info: '' }
  };
  for (const [bcid, values] of Object.entries(cases)) {
    const { text } = profiles.composeWizard(bcid, values);
    await enc(bcid, { text, sym: {} });
    const back = profiles.wizardFor(bcid).parse(text);
    assert.equal(profiles.composeWizard(bcid, { ...values, ...back }).text, text, bcid + ' round trip');
  }
  assert.throws(() => profiles.composeWizard('onecode', { ...cases.onecode, barcodeId: '09' }), /Barcode identifier/);
  assert.throws(() => profiles.composeWizard('postnet', { zip: '55431', dp: '01' }), /needs ZIP\+4/);
});

test('Ratio sets the wide to narrow bar width of two-width symbologies', async () => {
  assert.deepEqual(profiles.RATIOS, ['2.0', '2.1', '2.2', '2.3', '2.4', '2.5', '2.6', '2.7', '2.8', '2.9', '3.0']);
  for (const bcid of ['code39', 'interleaved2of5', 'rationalizedCodabar', 'code11', 'industrial2of5']) {
    assert.ok(profiles.profileFor(bcid).ratio, bcid + ' offers Ratio');
    const a = await hex(bcid, { sym: {}, ratio: '2.0' }), b = await hex(bcid, { sym: {}, ratio: '3.0' });
    assert.notEqual(a, b, bcid + ' ratio changes the bars');
    assert.equal(await hex(bcid, { sym: {}, ratio: 'Auto' }), await hex(bcid, { sym: {} }), bcid + ' Auto keeps the default');
  }
  assert.ok(!profiles.profileFor('qrcode').ratio && !profiles.profileFor('code128').ratio, 'no Ratio for symbologies without two widths');
  const opts = profiles.ratioOptions('code39', '2.5', [1, 3, 1]);
  assert.equal(1 + (3 - 1) * opts.barratio, 2.5);
});

test('found by sweeping Symbology and Size: Pharmacode, bearer bars and stacked DataBar', async () => {
  const size = async (bcid, extra = {}) => { const r = await enc(bcid, { show_text: false, sym: {}, x_mm: 0.33, ...extra }); return r; };
  // Pharmacode has no frame, and Height is the height of the whole symbol for both variants
  for (const bcid of ['pharmacode', 'pharmacode2']) {
    const ten = await size(bcid, { bar_height_mm: 10 }), twenty = await size(bcid, { bar_height_mm: 20 });
    assert.ok(Math.abs(ten.physical_height_mm - 10) < 0.5, bcid + ' is 10 mm tall, got ' + ten.physical_height_mm);
    assert.ok(Math.abs(twenty.physical_height_mm - 20) < 0.5, bcid + ' is 20 mm tall, got ' + twenty.physical_height_mm);
  }
  // Top/Bottom bearer bars leave the sides open (a closed frame touching the first bar cannot be scanned)
  const none = await size('interleaved2of5', { text: '01234567' }), tb = await size('interleaved2of5', { text: '01234567', sym: { bearer: 'tb' } }), rect = await size('interleaved2of5', { text: '01234567', sym: { bearer: 'rect' } });
  assert.ok(tb.bitmap_height > none.bitmap_height, 'bars above and below'); assert.notEqual(tb.bitmap_hex, rect.bitmap_hex, 'not the closed rectangle');
  const row = Math.floor(tb.bitmap_height / 2) * Math.ceil(tb.bitmap_width / 8) * 2;
  assert.equal(tb.bitmap_hex.slice(row, row + 2), '00', 'the left edge is open (quiet zone) at mid height');
  // stacked DataBar rows have standard heights, so Height is greyed and changes nothing
  for (const bcid of ['databarstacked', 'databarstackedomni', 'databarexpandedstacked']) {
    assert.equal(profiles.profileFor(bcid).height, false, bcid);
    assert.equal((await size(bcid, { bar_height_mm: 10 })).bitmap_hex, (await size(bcid, { bar_height_mm: 25 })).bitmap_hex, bcid);
  }
});
