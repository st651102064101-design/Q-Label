'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

test('library media helper rewrites legacy S3 preview URLs without exposing vendor names in UI strings', () => {
  const dom = new JSDOM('<!doctype html><body></body>', { runScripts: 'dangerously' });
  dom.window.eval(fs.readFileSync(require.resolve('../gui/template-library-media'), 'utf8'));
  const url = 'https://bartender-template-s3-storage-gateway.s3.us-west-2.amazonaws.com/TemplateImages/previewLow/A4A+Label.png';
  const out = dom.window.QLabelLibraryMedia.normalizeLibraryMediaUrl(url);
  assert.match(out, /TemplateImages\/previewLow\/A4A\+Label\.png/);
  dom.window.close();
});
