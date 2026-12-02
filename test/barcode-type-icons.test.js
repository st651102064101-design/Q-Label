'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const icons=require('../gui/barcode-type-icons.js');

test('barcode type icons map insert tools and catalog bcids to distinct paths',()=>{
  assert.notEqual(icons.pathForInsertType('barcode128'),icons.pathForInsertType('qrcode'));
  assert.equal(icons.pathForBcid('code128'),icons.pathForInsertType('barcode128'));
  assert.equal(icons.pathForBcid('gs1-128'),icons.pathForBcid('code128'));
  assert.notEqual(icons.pathForBcid('datamatrix'),icons.pathForBcid('qrcode'));
});

test('symbology picker is a text-only list (BarTender style) that is protected from the action-button plus',()=>{
  const sym=require('fs').readFileSync(require.resolve('../gui/object-properties-symbology.js'),'utf8');
  const action=require('fs').readFileSync(require.resolve('../gui/action-button-ui.js'),'utf8');
  assert.doesNotMatch(sym,/BarcodeTypeIcons\.append/,'the list shows names only, no icons');assert.match(sym,/qActionStyled/,'picker buttons stay marked so the action-button plus is not added');
  assert.match(sym,/sym-bcid-option/);
  assert.match(action,/\.sym-bcid/);
  assert.match(require('fs').readFileSync(require.resolve('../gui/object-properties-symbology.css'),'utf8'),/overflow-y:auto/);
});
