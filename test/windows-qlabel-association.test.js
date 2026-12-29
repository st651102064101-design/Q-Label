'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const association = require('../lib/windows-qlabel-association');

test('resolveDocumentIconPath finds the document icon', () => {
  const icon = association.resolveDocumentIconPath({
    iconPath: path.join(__dirname, '../build/qlabel-project.ico'),
  });
  assert.ok(icon);
  assert.equal(fs.existsSync(icon), true);
  assert.equal(association.resolveDocumentIconPath({}), path.join(__dirname, '../build/qlabel-file-v1458.ico'), 'the design that the user chose is registered');
});

test('application and document icons are different assets', () => {
  const appIco = path.join(__dirname, '../build/icon.ico');
  const docIco = path.join(__dirname, '../build/qlabel-project.ico');
  assert.ok(fs.existsSync(appIco));
  assert.ok(fs.existsSync(docIco));
  assert.notEqual(fs.readFileSync(appIco).compare(fs.readFileSync(docIco)), 0);
  const appSvg = fs.readFileSync(path.join(__dirname, '../build/icon.svg'), 'utf8');
  const docSvg = fs.readFileSync(path.join(__dirname, '../build/qlabel-document.svg'), 'utf8');
  assert.match(appSvg, /rx="110"/);
  assert.match(docSvg, /data-document-icon="q-page-v1458"/);
  assert.match(docSvg, /l108 108v356H72z/);
  assert.match(docSvg, /fill="#185c37"/);
  assert.doesNotMatch(docSvg, /rx="110"/);
});

test('resolveApplicationExecutablePath never returns node.exe', () => {
  const exe = association.resolveApplicationExecutablePath({
    appPath: 'C:\\Program Files\\nodejs\\node.exe',
  });
  if (exe) assert.equal(association.isNodeRuntimeExecutable(exe), false);
  assert.equal(association.isNodeRuntimeExecutable('C:\\Program Files\\nodejs\\node.exe'), true);
  assert.equal(association.isNodeRuntimeExecutable('C:\\electron\\electron.exe'), true);
  assert.equal(association.CLIENT_NAME, 'Q-Label');
  assert.equal(association.PROG_ID, 'QLabel.LabelDocument');
});

test('registerWindowsQlabelDocumentType skips non-Windows', () => {
  if (process.platform === 'win32') return;
  assert.deepEqual(association.registerWindowsQlabelDocumentType(), { ok: true, skipped: true, reason: 'not-windows' });
});

test('openCommand gives an unpackaged run the app folder, so Electron does not load the document as its script', () => {
  assert.equal(association.openCommand('C:\app\Q-Label.exe', ''), '"C:\app\Q-Label.exe" "%1"');
  assert.equal(association.openCommand('C:\e\Q-Label.exe', 'D:\src'), '"C:\e\Q-Label.exe" "' + path.resolve('D:\src') + '" "%1"');
});
