'use strict';
// Behaviour checks for the Transforms panel. They run the real print job (preparePrintJobAsync) and read the text
// that reaches the printer (^FD fields), so a failure here is a value the label would actually print wrongly.
const test = require('node:test'), assert = require('node:assert/strict');
const { preparePrintJobAsync } = require('../lib/print-job');

async function printed(transforms, value = 'ABC') {
  const id = 'd1';
  const template = {
    name: 't', width_mm: 50, height_mm: 20, dpi: 203, margin_mm: { top: 0, bottom: 0, left: 0, right: 0 }, media_tracking: 'Y',
    elements: [{ type: 'text', label: 'Text 1', id: 'e1', x_mm: 1, y_mm: 1, width_mm: 40, height_mm: 6, text: '{{' + id + '}}', font_family: 'Arial', font_size_pt: 10, dataSourceRefs: [id] }],
    sourceDefinitions: { [id]: { id, name: 'Value', description: '', kind: 'embedded', config: { value }, dataType: { kind: 'text' }, transforms } },
    dataSourceSchemaVersion: 1, sourceDocumentId: 'doc-transform-test',
  };
  const job = await preparePrintJobAsync({ template, connection: { type: 'network', host: '127.0.0.1', port: 9100 }, copies: 1, data: {} }, {}, {});
  return [...job.zpl.toString().matchAll(/\^FD([^^]*)\^FS/g)].map(m => m[1]);
}

test('Prefix and Suffix adds the text around the value', async () => {
  assert.deepEqual(await printed([{ kind: 'prefix-suffix', prefix: 'P-', suffix: '-S', enabled: true }]), ['P-ABC-S']);
});

test('a disabled Prefix and Suffix does nothing', async () => {
  assert.deepEqual(await printed([{ kind: 'prefix-suffix', prefix: 'X', suffix: '', enabled: false }]), ['ABC']);
});

test('Number of Characters with a minimum keeps a longer value unchanged', async () => {
  assert.deepEqual(await printed([{ kind: 'length', minimum: 2, enabled: true }], 'ABCD'), ['ABCD']);
});

test('Search and Replace replaces the matched text', async () => {
  const out = await printed([{ kind: 'search-replace', enabled: true, actions: [{ operation: 'replace', syntax: 'literal', search: 'B', replace: 'X' }] }]);
  assert.deepEqual(out, ['AXC']);
});

test('Truncation keeps the requested number of characters', async () => {
  const out = await printed([{ kind: 'truncation', enabled: true, length: 2 }]);
  assert.deepEqual(out, ['AB']);
});
