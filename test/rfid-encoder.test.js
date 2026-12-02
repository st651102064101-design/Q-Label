'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Rfid = require('../gui/rfid-encoder');
const { buildZpl } = require('../lib/zpl');
const ObjectNames = require('../gui/object-names');

const label = elements => ({ dpi: 203, width_mm: 50, height_mm: 25, elements });
const encoder = overrides => ({ ...Rfid.defaults(), id: 'rfid-1', ...overrides });

test('encoder defaults match the BarTender RAIN RFID - GS1 EPC object', () => {
  const element = Rfid.defaults();
  assert.equal(element.type, 'rfid');
  assert.equal(element.rfid.technology, 'rain-gs1-epc');
  assert.equal(element.rfid.location, 'epc');
  assert.equal(element.rfid.start_block, 2);
  assert.equal(element.rfid.scheme, 'Hexadecimal');
  assert.equal(element.rfid.security.mode, 'driver');
  assert.equal(element.text, '1234ABCD');
  assert.deepEqual(Rfid.MENU_GROUPS.map(group => group.title), ['RFID Tags', 'Watermarks', 'Information']);
  assert.deepEqual(Rfid.TECHNOLOGIES.map(item => item.label), ['RAIN RFID - GS1 EPC', 'RAIN RFID - ISO']);
  assert.equal(Rfid.SCHEMES.length, 36);
  assert.equal(Rfid.SCHEMES[0], 'Hexadecimal');
  assert.equal(Rfid.ACCESS_LEVELS.length, 7);
  assert.deepEqual(Rfid.ERROR_CONDITIONS.map(item => item.label), ['Data is Empty', 'Data is Invalid', 'File is Not Found', 'Script Error']);
});

test('error handling defaults follow the screenshots', () => {
  const errors = Rfid.errorDefaults();
  assert.equal(errors.data_empty.display_warning, false);
  assert.equal(errors.data_empty.do_not_print, true);
  assert.equal(errors.data_empty.write_log, true);
  assert.equal(errors.data_empty.ask_abort, false);
  assert.equal(errors.file_not_found.display_warning, true);
  assert.equal(errors.file_not_found.ask_abort, true);
  assert.equal(errors.file_not_found.invalidate_label, false);
  assert.equal(errors.file_not_found.invalidate_style, 'Large X');
});

test('using a technology picks it for the next encoder only', () => {
  Rfid.useTechnology('rain-iso');
  assert.equal(Rfid.defaults().rfid.technology, 'rain-iso');
  Rfid.useTechnology(null);
  assert.equal(Rfid.defaults().rfid.technology, 'rain-gs1-epc');
  Rfid.useTechnology('nonsense');
  assert.equal(Rfid.defaults().rfid.technology, 'rain-gs1-epc');
});

test('hexadecimal data is validated before it reaches the printer', () => {
  assert.deepEqual(Rfid.normalizeHex('12 34 ab cd'), { ok: true, hex: '1234ABCD', bytes: 4 });
  assert.equal(Rfid.normalizeHex('').empty, true);
  assert.match(Rfid.normalizeHex('12G4').error, /hexadecimal/i);
  assert.match(Rfid.normalizeHex('123').error, /even number/);
});

test('ZPL writes the hex value to the EPC bank at block 2', () => {
  const zpl = buildZpl(label([encoder({ text: '1234ABCD' })]), [{}]).toString();
  assert.match(zpl, /\^RFW,H,2,4,1\^FD1234ABCD\^FS/);
});

test('user data and attribute bit locations use their own bank and block', () => {
  const user = encoder({ text: 'AABBCCDD', rfid: { ...Rfid.defaults().rfid, location: 'user', start_block: 0 } });
  assert.match(buildZpl(label([user]), [{}]).toString(), /\^RFW,H,0,4,3\^FDAABBCCDD\^FS/);
  const attributes = encoder({ text: '3000', rfid: { ...Rfid.defaults().rfid, location: 'attribute_bits', start_block: 1 } });
  assert.match(buildZpl(label([attributes]), [{}]).toString(), /\^RFW,H,1,2,1\^FD3000\^FS/);
});

test('invalid, odd-length and unsupported-scheme data stop printing with a clear message', () => {
  assert.throws(() => buildZpl(label([encoder({ text: 'ZZ' })]), [{}]), /RFID Encoder: Data must contain only hexadecimal/);
  assert.throws(() => buildZpl(label([encoder({ text: '123' })]), [{}]), /even number/);
  const sgtin = encoder({ rfid: { ...Rfid.defaults().rfid, scheme: 'SGTIN-96' } });
  assert.throws(() => buildZpl(label([sgtin]), [{}]), /SGTIN-96/);
});

test('empty data writes nothing and does not break the label', () => {
  const zpl = buildZpl(label([encoder({ text: '' })]), [{}]).toString();
  assert.doesNotMatch(zpl, /\^RF/);
  assert.match(zpl, /\^XZ/);
});

test('disabled encoder objects are not sent to the printer', () => {
  const zpl = buildZpl(label([encoder({ enabled: false })]), [{}]).toString();
  assert.doesNotMatch(zpl, /\^RF/);
});

test('encoder objects are named RFID Encoder N', () => {
  const list = [];
  const first = { type: 'rfid' }, second = { type: 'rfid' };
  ObjectNames.assign(first, list); list.push(first);
  ObjectNames.assign(second, list);
  assert.equal(first.label, 'RFID Encoder 1');
  assert.equal(second.label, 'RFID Encoder 2');
});

test('the encoder is wired into the app: insert button, design marker, properties and print path', () => {
  const read = file => fs.readFileSync(path.join(__dirname, '..', 'gui', file), 'utf8');
  assert.match(read('index.html'), /rfid-encoder\.js/);
  assert.match(read('index.html'), /rfid-properties\.js/);
  assert.match(read('document-launch-defer.js'), /encoder-tools\.js/);
  assert.match(read('encoder-tools.js'), /insertEncoderTool/);
  assert.match(read('renderer.js'), /get rfid\(\)/);
  assert.match(read('preview.js'), /case 'rfid'/);
  assert.match(read('object-properties.js'), /RfidProperties/);
  // The label is printed as one picture, so encoder objects must be carried along with it.
  assert.match(read('print-dialog.js'), /el\.type==='rfid'/);
});
