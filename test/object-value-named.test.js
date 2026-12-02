'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../gui/object-value-tree.js'), 'utf8');
const sandbox = { window: {}, document: undefined, globalThis: {} };
vm.runInNewContext(source, sandbox);
const Tree = sandbox.window.ObjectValueTree || sandbox.globalThis.ObjectValueTree;

test('an object whose Name is <none> is not listed in Object Values', () => {
  const doc = { sourceDefinitions: { a: { name: '' }, b: { name: 'Lot number' } } };
  assert.equal(Tree.isNamed({ type: 'text', text: 'x', dataSourceRefs: ['a'] }, doc), false, 'unnamed data source');
  assert.equal(Tree.isNamed({ type: 'text', text: 'x', dataSourceRefs: ['b'] }, doc), true, 'named data source');
  assert.equal(Tree.isNamed({ type: 'text', text: 'x', name: 'Title' }, doc), true, 'named object');
  assert.equal(Tree.isNamed({ type: 'text', text: 'x', label: 'Text 1' }, doc), false, 'a default label is not a name');
});

test('the sidebar lists objects through the named check', () => {
  const renderer = fs.readFileSync(path.join(__dirname, '../gui/renderer.js'), 'utf8');
  const sources = fs.readFileSync(path.join(__dirname, '../gui/data-sources.js'), 'utf8');
  assert.ok(renderer.includes('window.ObjectValueTree?.isNamed?.(element,editing)'));
  assert.ok(sources.includes('window.ObjectValueTree?.isNamed?.(element,editing)'));
});
