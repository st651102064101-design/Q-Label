'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const brand = require('../lib/application-brand');
const brandUi = require('../lib/qlabel-brand-ui');

test('application brand constants stay on Q Label identity', () => {
  assert.equal(brand.APP_NAME, 'Q Label');
  assert.equal(brand.APP_ID, 'com.qlabel.app');
  assert.equal(brand.DOCUMENT_PROG_ID, 'QLabel.LabelDocument');
  assert.equal(brand.DOCUMENT_TYPE_LABEL, 'Q Label document');
  assert.equal(brand.DOCUMENT_ICON_FILE, 'qlabel-file-v1490.ico');
  assert.equal(brand.DOCUMENT_SVG_FILE, 'qlabel-project.svg');
});

test('brand UI copy avoids BarTender product naming in library chrome', () => {
  assert.equal(brandUi.TEMPLATE_LIBRARY.title, 'Label templates');
  assert.match(brandUi.TEMPLATE_LIBRARY.subtitle, /Q LABEL/i);
  assert.doesNotMatch(brandUi.TEMPLATE_LIBRARY.title, /BarTender|Template Manager/i);
  assert.equal(brandUi.STOCK_UI.importedCatalogOption, 'Manufacturer catalog');
  assert.equal(brandUi.TEMPLATE_LIBRARY_MEDIA.usePackagedFilterIcons, true);
});

test('runtime and association block Electron and Node executables', () => {
  assert.equal(brand.isRuntimeFallbackTitle('Electron'), true);
  assert.equal(brand.isRuntimeFallbackTitle('Q Label (1.0)'), false);
  assert.equal(brand.isBlockedAssociationExecutable('C:\\electron\\Electron.exe'), true);
  assert.equal(brand.isBlockedAssociationExecutable('D:\\Projects\\QLabel\\Q Label.exe'), false);
});
