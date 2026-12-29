'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('main process and preload expose no channel that downloads or converts third-party template files', () => {
  for (const file of ['main.js', 'preload.js']) {
    const source = fs.readFileSync(path.join(__dirname, '../gui', file), 'utf8');
    assert.doesNotMatch(source, /bartender-template-cloud|ensure-bartender-library-btw|ensureBarTenderLibraryBtw|openBarTenderTemplateCloud|bartendercloud/i, file);
  }
});

test('local BTW selection only uses the verified package importer',()=>{
  const source=fs.readFileSync(path.join(__dirname,'../gui/main.js'),'utf8');
  assert.match(source,/importNativeDocument\(resolved\)/);
});

test('new document wizard banner shows Zebra ZT410-style printer artwork', () => {
  const svg = fs.readFileSync(path.join(__dirname, '../gui/assets/branding/new-document-banner.svg'), 'utf8');
  assert.match(svg, /ZT410/);
  assert.match(svg, /READY/);
  assert.doesNotMatch(svg, /data:image\/png;base64/);
});
