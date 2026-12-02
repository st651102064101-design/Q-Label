'use strict';
// Automatic serialization counts up the number at the end of a value: ABCDE9 -> ABCDE10, not ABCDF0.
const test = require('node:test'), assert = require('node:assert/strict');
const Counter = require('../gui/source-counter');
const { preparePrintJobAsync } = require('../lib/print-job');

test('a value ending in digits counts its trailing number and leaves the letters alone', () => {
  assert.equal(Counter.advance('ABCDE9', 1, { method: 'auto' }), 'ABCDE10');
  assert.equal(Counter.advance('ABCDE9', 1), 'ABCDE10', 'auto is the default');
  assert.equal(Counter.advance('A099', 1), 'A100', 'zero padding is kept and grows');
  assert.equal(Counter.advance('AB9', 2), 'AB11');
  assert.equal(Counter.advance('A1B2', 1), 'A1B3', 'only the trailing number counts');
  assert.equal(Counter.advance('AB10', -1), 'AB09');
});

test('values with no trailing digits and the other methods keep their behavior', () => {
  assert.equal(Counter.advance('AB', 1), 'AC');
  assert.equal(Counter.advance('Z', 1), 'AA');
  assert.equal(Counter.advance('123', 1), '124');
  assert.equal(Counter.advance('ABCDE9', 1, { method: 'alphanumeric' }), 'ABCDEA', 'alphanumeric still carries across characters');
});

test('rollover applies to the trailing number', () => {
  assert.equal(Counter.advance('AB9', 1, { rollover: '9', resetValue: '1' }), 'AB1');
});

test('through a real print job a data source serial runs ABCDE8, ABCDE9, ABCDE10, ABCDE11', async () => {
  const template = {
    name: 't', width_mm: 60, height_mm: 20, dpi: 203, margin_mm: { top: 0, bottom: 0, left: 0, right: 0 }, media_tracking: 'Y',
    elements: [{ type: 'text', label: 'Text 1', id: 'e1', x_mm: 1, y_mm: 1, width_mm: 50, height_mm: 6, text: '', font_family: 'Arial', font_size_pt: 10, dataSourceRefs: ['S'] }],
    sourceDefinitions: { S: { id: 'S', name: 'Serial', description: '', kind: 'embedded', config: { value: 'ABCDE8' }, dataType: { kind: 'text' }, transforms: [{ kind: 'serialization', enabled: true, method: 'auto', step: 1, interval: 1 }] } },
    dataSourceSchemaVersion: 1, sourceDocumentId: 'doc-serial-trailing',
  };
  const job = await preparePrintJobAsync({ template, connection: { type: 'network', host: '127.0.0.1', port: 9100 }, copies: 4, data: {} }, {}, {});
  assert.deepEqual([...job.zpl.toString().matchAll(/\^FD([^^]*)\^FS/g)].map(m => m[1]), ['ABCDE8', 'ABCDE9', 'ABCDE10', 'ABCDE11']);
});
