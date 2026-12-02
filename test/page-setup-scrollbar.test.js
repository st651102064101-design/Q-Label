'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../gui/page-setup.js'), 'utf8');

test('Page Setup settings column has a visible scroll bar and the paper preview beside it does not scroll', () => {
  assert.ok(source.includes('#pageSetupDialog .modal-preview-layout>main{overflow-y:scroll!important'), 'the column scrolls');
  assert.ok(source.includes('scrollbar-width:thin!important') && source.includes('main::-webkit-scrollbar{display:block!important;width:8px!important'), 'with a visible thin scroll bar');
  assert.ok(source.includes('#pageSetupDialog .modal-preview-layout>aside{position:sticky;top:0;align-self:start;overflow:hidden}'), 'the preview stays in place');
});
