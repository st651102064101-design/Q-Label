'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../gui/data-source-engine');
const previewApi = require('../gui/source-preview');
const { migrate } = require('../gui/source-model');

test('usesLiveTime detects clock, legacy time, and placeholder time sources', () => {
  assert.equal(Engine.usesLiveTime({ data_sources: { t: { type: 'time' } }, elements: [{ text: '{{t}}' }] }), true);
  const doc = migrate({ elements: [{ type: 'text', text: '' }] });
  const id = doc.elements[0].dataSourceRefs[0];
  doc.sourceDefinitions[id] = { id, kind: 'clock', config: {}, dataType: { kind: 'time', pattern: 'H:mm:ss' } };
  assert.equal(Engine.usesLiveTime(doc), true);
  assert.equal(Engine.elementUsesLiveTime(doc, doc.elements[0]), true);
  assert.equal(Engine.elementUsesLiveTime(doc, { type: 'text', text: 'static' }), false);
});

test('source preview resolves with a fresh now instead of a cached timestamp', () => {
  const fs = require('node:fs');
  const source = fs.readFileSync(require.resolve('../gui/source-preview.js'), 'utf8');
  assert.match(source, /now:context\.now\?\?Date\.now\(\)/);
  assert.doesNotMatch(source, /now:entry\.now/);
  assert.equal(typeof previewApi.create, 'function');
});
