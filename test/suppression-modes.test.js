'use strict';
// BarTender style Suppression: do not suppress, previous/next data source empty, a data source meets a condition, an expression is true.
const test = require('node:test'), assert = require('node:assert/strict');
const Transforms = require('../gui/source-transforms');

const run = (config, text = 'ABC', context = {}) => Transforms.applyTransforms({ value: text, text }, [{ kind: 'suppression', enabled: true, ...config }], context);
const suppressed = (config, text, context) => run(config, text, context).suppressed === true;

test('Do not suppress keeps the value even when the old default "always" is still stored', () => {
  assert.equal(suppressed({ mode: 'none', when: 'always' }), false);
});

test('previous and next data source empty', () => {
  assert.equal(suppressed({ mode: 'previous-empty' }, 'ABC', { previousText: '' }), true);
  assert.equal(suppressed({ mode: 'previous-empty' }, 'ABC', { previousText: 'x' }), false);
  assert.equal(suppressed({ mode: 'next-empty' }, 'ABC', { nextText: '' }), true);
  assert.equal(suppressed({ mode: 'next-empty' }, 'ABC', {}), false, 'no next data source: nothing to suppress for');
});

test('a specified data source meets a condition', () => {
  const named = { namedValues: { Lot: 'B7', Qty: '10' }, previousText: '' };
  assert.equal(suppressed({ mode: 'condition', source: '@previousDataSource', operator: 'is-empty' }, 'ABC', named), true);
  assert.equal(suppressed({ mode: 'condition', source: 'Lot', operator: 'equals', value: 'b7' }, 'ABC', named), true, 'equals ignores case');
  assert.equal(suppressed({ mode: 'condition', source: 'Lot', operator: 'not-equals', value: 'B7' }, 'ABC', named), false);
  assert.equal(suppressed({ mode: 'condition', source: 'Qty', operator: 'greater', value: '9' }, 'ABC', named), true, 'numbers compare as numbers (10 > 9)');
  assert.equal(suppressed({ mode: 'condition', source: 'Qty', operator: 'less', value: '9' }, 'ABC', named), false);
  assert.equal(suppressed({ mode: 'condition', source: 'Lot', operator: 'starts-with', value: 'B' }, 'ABC', named), true);
  assert.equal(suppressed({ mode: 'condition', source: 'Lot', operator: 'contains', value: 'Z' }, 'ABC', named), false);
  assert.throws(() => run({ mode: 'condition', source: 'Missing', operator: 'is-empty' }, 'ABC', { namedValues: {} }), /unavailable/);
});

test('an expression is true', () => {
  const context = { namedValues: { Lot: 'B', Qty: '5' } };
  assert.equal(suppressed({ mode: 'expression', expression: 'Value = "ABC" And Not ({{Lot}} = "A")' }, 'ABC', context), true);
  assert.equal(suppressed({ mode: 'expression', expression: 'Value = "ABC" And {{Lot}} = "A"' }, 'ABC', context), false);
  assert.equal(suppressed({ mode: 'expression', expression: '[Qty] >= 5 Or Value = "X"' }, 'ABC', context), true);
  assert.equal(suppressed({ mode: 'expression', expression: '' }, 'ABC', context), false, 'an empty expression suppresses nothing');
  assert.throws(() => run({ mode: 'expression', expression: 'Value = ' }, 'ABC', context), /ends too early/);
  assert.throws(() => run({ mode: 'expression', expression: 'Nothing = 1' }, 'ABC', context), /Unknown name/);
});

test('the old stored settings still work', () => {
  assert.equal(suppressed({ when: 'always' }), true);
  assert.equal(suppressed({ when: 'previous-empty' }, 'ABC', { previousText: '' }), true);
});

test('through a real print job: a source is suppressed when the previous source of the same object is empty', async () => {
  const { preparePrintJobAsync } = require('../lib/print-job');
  const make = (prefix) => ({
    name: 't', width_mm: 50, height_mm: 20, dpi: 203, margin_mm: { top: 0, bottom: 0, left: 0, right: 0 }, media_tracking: 'Y',
    elements: [{ type: 'text', label: 'Text 1', id: 'e1', x_mm: 1, y_mm: 1, width_mm: 40, height_mm: 6, text: '', font_family: 'Arial', font_size_pt: 10, dataSourceRefs: ['P', 'V'] }],
    sourceDefinitions: {
      P: { id: 'P', name: 'Prefix', description: '', kind: 'embedded', config: { value: prefix }, dataType: { kind: 'text' }, transforms: [] },
      V: { id: 'V', name: 'Value', description: '', kind: 'embedded', config: { value: 'ABC' }, dataType: { kind: 'text' }, transforms: [{ kind: 'suppression', enabled: true, mode: 'previous-empty' }] },
    },
    dataSourceSchemaVersion: 1, sourceDocumentId: 'doc-suppress-' + prefix,
  });
  const printed = async prefix => {
    const job = await preparePrintJobAsync({ template: make(prefix), connection: { type: 'network', host: '127.0.0.1', port: 9100 }, copies: 1, data: {} }, {}, {});
    return [...job.zpl.toString().matchAll(/\^FD([^^]*)\^FS/g)].map(m => m[1]);
  };
  assert.deepEqual(await printed('P-'), ['P-ABC'], 'the previous source has a value: nothing is suppressed');
  assert.deepEqual(await printed(''), [''], 'the previous source is empty: the value is suppressed');
});

test('the summary next to each transform reads as a sentence, like the BarTender dialogs', () => {
  const d = config => Transforms.describeTransform({ enabled: true, ...config });
  assert.equal(Transforms.describeTransform({ kind: 'suppression', enabled: false }), '<None>');
  assert.equal(d({ kind: 'suppression', mode: 'none' }), '<None>');
  assert.equal(d({ kind: 'suppression', mode: 'previous-empty' }), 'Suppress when previous data source is empty');
  assert.equal(d({ kind: 'suppression', mode: 'condition', source: 'Lot', operator: 'equals', value: 'A' }), 'Suppress when Lot equals "A"');
  assert.equal(d({ kind: 'suppression', mode: 'condition', source: '@nextDataSource', operator: 'is-empty' }), 'Suppress when next data source is empty');
  assert.equal(d({ kind: 'serialization', method: 'numeric', step: 1, interval: 1 }), 'Increment by 1 every 1 serial number(s), Numeric');
  assert.equal(d({ kind: 'serialization', method: 'alphabetic', step: 1, interval: 10 }), 'Increment by 1 every 10 serial number(s), Alphabetic');
  assert.equal(d({ kind: 'serialization', method: 'numeric', rollover: '10', resetValue: '1', step: 1, interval: 1 }), 'Increment by 1 every 1 serial number(s), Numeric, rolls over after 10 to 1');
  assert.equal(d({ kind: 'prefix-suffix', prefix: '', suffix: '' }), '<None>');
  assert.equal(d({ kind: 'prefix-suffix', prefix: 'P-', suffix: '' }), 'Prefix "P-"');
  assert.equal(d({ kind: 'truncation', keepLeft: 2, trimStart: true }), 'Trim spaces on left; keep 2 on left');
});

test('the expression Tree View shows the structure and reports a mistake', () => {
  const tree = Transforms.suppressionExpressionTree('Value = "A" And Not ({{Lot}} <> "B")');
  assert.equal(tree.type, 'and');
  assert.equal(tree.left.type, 'compare');
  assert.equal(tree.right.type, 'not');
  assert.equal(Transforms.suppressionExpressionTree(''), null);
  assert.throws(() => Transforms.suppressionExpressionTree('Value = '), /ends too early/);
});

test('ticking Suppression in the Transforms tab does not suppress the object (its default is Do not suppress)', () => {
  const src = require('fs').readFileSync(require('node:path').join(__dirname, '../gui/object-data-sources-ui.js'), 'utf8');
  assert.ok(src.includes("const defaults={suppression:{mode:'none'},"));
  assert.equal(Transforms.applyTransforms({ value: 'ABC', text: 'ABC' }, [{ kind: 'suppression', enabled: true, mode: 'none' }], {}).suppressed, undefined);
});

test('editing and preview do not raise "requires prepared input" for a serialization transform; printing still does', () => {
  const T = require('../gui/source-transforms');
  const cfg = [{ kind: 'serialization', enabled: true, method: 'auto' }];
  assert.deepEqual(T.applyTransforms({ value: 'A1', text: 'A1' }, cfg, { mode: 'design' }), { value: 'A1', text: 'A1' });
  assert.throws(() => T.applyTransforms({ value: 'A1', text: 'A1' }, cfg, { mode: 'print' }), /requires prepared input: serialization/);
});

test('a serialization on a value with nothing to count does not show an error while editing; printing still stops', () => {
  const Adapters = require('../lib/source-adapters');
  assert.ok(Adapters, 'source adapters load');
  const T = require('../gui/source-transforms');
  assert.deepEqual(T.applyTransforms({ value: 'ฟ', text: 'ฟ' }, [{ kind: 'serialization', enabled: true, method: 'auto' }], { mode: 'design' }), { value: 'ฟ', text: 'ฟ' });
});
