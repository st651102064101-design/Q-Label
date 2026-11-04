'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const docSvg = fs.readFileSync(path.join(__dirname, '../build/qlabel-document.svg'), 'utf8');
const appSvg = fs.readFileSync(path.join(__dirname, '../build/icon.svg'), 'utf8');

test('.qlabel document icon uses label-tag geometry distinct from Word-style page fold', () => {
  assert.match(docSvg, /data-document-icon="label-tag-v1490"/);
  assert.match(docSvg, /id="tagBody"/);
  assert.match(docSvg, /#4338ca|#6366f1/);
  assert.doesNotMatch(docSvg, /v356H72|l108 108|185c37|0a4228|145c37/);
  assert.doesNotMatch(docSvg, /<text[\s>]/i);
});

test('document and application icons remain different silhouettes', () => {
  assert.match(appSvg, /rx="110"/);
  assert.doesNotMatch(docSvg, /rx="110"/);
  assert.notEqual(docSvg, appSvg);
});
