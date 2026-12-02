'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const TextRuns = require('../gui/text-runs');

test('formatting one character creates a single run for it', () => {
  const runs = TextRuns.apply([], 2, 3, { italic: true }, 6);
  assert.deepEqual(runs, [{ start: 2, end: 3, italic: true }]);
});

test('different styles on overlapping ranges are combined and split at the boundaries', () => {
  let runs = TextRuns.apply([], 1, 4, { bold: true }, 8);
  runs = TextRuns.apply(runs, 3, 6, { italic: true }, 8);
  assert.deepEqual(runs, [
    { start: 1, end: 3, bold: true },
    { start: 3, end: 4, bold: true, italic: true },
    { start: 4, end: 6, italic: true },
  ]);
});

test('neighbouring ranges with equal style merge and style-less ranges disappear', () => {
  let runs = TextRuns.apply([], 0, 2, { bold: true }, 6);
  runs = TextRuns.apply(runs, 2, 4, { bold: true }, 6);
  assert.deepEqual(runs, [{ start: 0, end: 4, bold: true }]);
  runs = TextRuns.apply(runs, 0, 4, { bold: undefined }, 6);
  assert.deepEqual(runs, []);
});

test('an explicit false overrides the object style for that range only', () => {
  const element = { bold: true };
  const runs = TextRuns.apply([], 1, 2, { bold: false }, 4);
  assert.equal(TextRuns.allHave(runs, element, 'bold', 0, 1), true);
  assert.equal(TextRuns.allHave(runs, element, 'bold', 1, 2), false);
  assert.equal(TextRuns.allHave(runs, element, 'bold', 0, 4), false);
});

test('allHave reports whether the whole selection already has a style (used to toggle)', () => {
  const runs = TextRuns.apply([], 0, 3, { italic: true }, 5);
  assert.equal(TextRuns.allHave(runs, {}, 'italic', 0, 3), true);
  assert.equal(TextRuns.allHave(runs, {}, 'italic', 0, 4), false);
  assert.equal(TextRuns.allHave(runs, {}, 'italic', 2, 2), false);
});

test('ranges clamp to the text length', () => {
  const runs = TextRuns.apply([], 2, 99, { underline: true }, 4);
  assert.deepEqual(runs, [{ start: 2, end: 4, underline: true }]);
});

test('typing before a run shifts it, typing inside or at its end keeps the style', () => {
  const runs = [{ start: 2, end: 4, bold: true }];
  assert.deepEqual(TextRuns.adjustForEdit(runs, 'abcdef', 'Xabcdef'), [{ start: 3, end: 5, bold: true }]);
  assert.deepEqual(TextRuns.adjustForEdit(runs, 'abcdef', 'abcXdef'), [{ start: 2, end: 5, bold: true }]);
  assert.deepEqual(TextRuns.adjustForEdit(runs, 'abcdef', 'abcdXef'), [{ start: 2, end: 5, bold: true }]);
  assert.deepEqual(TextRuns.adjustForEdit(runs, 'abcdef', 'abcdefX'), [{ start: 2, end: 4, bold: true }]);
});

test('deleting text shrinks or removes the ranges it covered', () => {
  const runs = [{ start: 2, end: 4, bold: true }, { start: 5, end: 6, italic: true }];
  assert.deepEqual(TextRuns.adjustForEdit(runs, 'abcdef', 'abef'), [{ start: 3, end: 4, italic: true }]);
  assert.deepEqual(TextRuns.adjustForEdit(runs, 'abcdef', 'abdef'), [{ start: 2, end: 3, bold: true }, { start: 4, end: 5, italic: true }]);
});

test('wired into the app: script tag, toolbar range formatting and layout of formatted runs', () => {
  const fs = require('node:fs'), path = require('node:path');
  const read = file => fs.readFileSync(path.join(__dirname, '..', 'gui', file), 'utf8');
  assert.match(read('index.html'), /text-runs\.js/);
  assert.match(read('formatting-toolbar.js'), /TextRuns\.apply/);
  assert.match(read('renderer.js'), /TextRuns\.adjustForEdit/);
});
