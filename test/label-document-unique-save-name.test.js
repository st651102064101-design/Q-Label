'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const labelDocument = require('../lib/label-document');

const DOCS = path.join('C:', 'Users', 'me', 'Documents');

test('a free default name is suggested unchanged', () => {
  const p = path.join(DOCS, 'new-label.qlabel');
  assert.equal(labelDocument.uniqueLabelDocumentDefaultPath(p, () => false), p);
});

test('an existing default name gets " (1)" like Word', () => {
  const existing = new Set([path.join(DOCS, 'new-label.qlabel')]);
  assert.equal(
    labelDocument.uniqueLabelDocumentDefaultPath(path.join(DOCS, 'new-label.qlabel'), p => existing.has(p)),
    path.join(DOCS, 'new-label (1).qlabel'),
  );
});

test('the next free number is used when (1) also exists', () => {
  const existing = new Set([
    path.join(DOCS, 'new-label.qlabel'),
    path.join(DOCS, 'new-label (1).qlabel'),
    path.join(DOCS, 'new-label (2).qlabel'),
  ]);
  assert.equal(
    labelDocument.uniqueLabelDocumentDefaultPath(path.join(DOCS, 'new-label.qlabel'), p => existing.has(p)),
    path.join(DOCS, 'new-label (3).qlabel'),
  );
});

test('numbered names like new-label2 are not renamed; only exact duplicates are', () => {
  const existing = new Set([path.join(DOCS, 'new-label2.qlabel')]);
  assert.equal(
    labelDocument.uniqueLabelDocumentDefaultPath(path.join(DOCS, 'new-label.qlabel'), p => existing.has(p)),
    path.join(DOCS, 'new-label.qlabel'),
  );
});

test('non-document names are returned unchanged', () => {
  assert.equal(labelDocument.uniqueLabelDocumentDefaultPath('', () => true), '');
  assert.equal(labelDocument.uniqueLabelDocumentDefaultPath('note.txt', () => true), 'note.txt');
});

test('the save-file handler uses the unique suggestion', () => {
  const fs = require('node:fs');
  const main = fs.readFileSync(path.join(__dirname, '..', 'gui', 'main.js'), 'utf8');
  assert.match(main, /uniqueLabelDocumentDefaultPath\(/);
});
