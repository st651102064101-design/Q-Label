'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PNG } = require('pngjs');
const { DOCUMENT_ICON_FILE, DOCUMENT_SVG_FILE } = require('../lib/application-brand');

const build = (name) => path.join(__dirname, '../build', name);
const docSvg = fs.readFileSync(build(DOCUMENT_SVG_FILE), 'utf8');
const appSvg = fs.readFileSync(build('icon.svg'), 'utf8');

// The user chose this design on 2 November 2026 and asked for it again on 29 December 2026:
// a page with a folded corner, a green square with a white Q, and four lines from dark to light green.
test('.qlabel files use the design that the user chose: page, green Q and four green lines', () => {
  assert.equal(DOCUMENT_ICON_FILE, 'qlabel-file-v1458.ico');
  assert.match(docSvg, /data-document-icon="q-page-v1458"/);
  assert.match(docSvg, /d="M72 20H316l108 108v356H72z"/, 'page with the large folded corner');
  assert.match(docSvg, /<rect x="10" y="129" width="246" height="246" rx="46" fill="#185c37"\/>/, 'green square at the left');
  assert.deepEqual([...docSvg.matchAll(/<rect x="266" y="(\d+)" width="134" height="13" fill="(#\w+)"\/>/g)].map((line) => line.slice(1)),
    [['196', '#0a4228'], ['229', '#145c37'], ['262', '#3a9460'], ['295', '#8ed4ad']], 'four lines from dark to light green');
  assert.doesNotMatch(docSvg, /tagBody|label-tag|<text[\s>]/i, 'not the tilted tag of v0.1490');
  assert.equal(fs.readFileSync(build('qlabel-document.svg'), 'utf8'), docSvg);
});

test('every icon file that Windows may show holds the unchanged picture of that design', () => {
  const icon = fs.readFileSync(build(DOCUMENT_ICON_FILE));
  for (const name of ['qlabel-project.ico', 'qlabel-document.ico']) assert.equal(fs.readFileSync(build(name)).equals(icon), true, name);
  const saved = PNG.sync.read(fs.readFileSync(build('qlabel-project-256.png')));
  const entry = Array.from({ length: icon.readUInt16LE(4) }, (_, i) => 6 + i * 16).find((at) => icon[at] === 0);
  const start = icon.readUInt32LE(entry + 12), pixels = start + icon.readUInt32LE(start);
  let different = 0;
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const from = pixels + ((255 - y) * 256 + x) * 4, to = (y * 256 + x) * 4;
    const alpha = icon[from + 3];
    if (alpha !== saved.data[to + 3] || (alpha && (icon[from + 2] !== saved.data[to] || icon[from + 1] !== saved.data[to + 1] || icon[from] !== saved.data[to + 2]))) different++;
  }
  assert.equal(different, 0, 'the 256 px picture in the icon is the saved original, pixel by pixel');
});

test('the installer and the installed app take the same icon file', () => {
  const { build: config } = require('../package.json');
  assert.equal(config.fileAssociations.find((entry) => [].concat(entry.ext).includes('qlabel')).icon, 'build/' + DOCUMENT_ICON_FILE);
  assert.ok(config.extraResources.some((entry) => entry.from === 'build/' + DOCUMENT_ICON_FILE && entry.to === DOCUMENT_ICON_FILE));
});

test('document and application icons remain different silhouettes', () => {
  assert.match(appSvg, /rx="110"/);
  assert.doesNotMatch(docSvg, /rx="110"/);
  assert.notEqual(docSvg, appSvg);
});
