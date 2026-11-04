'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  APP_NAME,
  APP_ID,
  applicationWindowTitle,
  documentWindowTitle,
  isBrandedWindowTitle,
  isDocumentWindowTitle,
  configureApplicationIdentity,
  pinBrowserWindowTitle,
} = require('../gui/app-branding');

test('application window title uses Q Label with version in parentheses', () => {
  assert.equal(applicationWindowTitle('1.110'), 'Q Label (1.110)');
  assert.equal(applicationWindowTitle(''), 'Q Label');
  assert.equal(documentWindowTitle('new-label.qlabel'), 'new-label - Q Label');
  assert.equal(isBrandedWindowTitle('Q Label (1.110)'), true);
  assert.equal(isDocumentWindowTitle('new-label - Q Label'), true);
  assert.equal(isBrandedWindowTitle('Electron'), false);
});

test('configureApplicationIdentity sets app name and Windows AppUserModelId', () => {
  const calls = [];
  const fakeApp = {
    setName(name) { calls.push(['name', name]); },
    setAppUserModelId(id) { calls.push(['id', id]); },
  };
  configureApplicationIdentity(fakeApp, { packaged: true });
  assert.deepEqual(calls, [['name', APP_NAME], ['id', APP_ID]]);
  calls.length = 0;
  configureApplicationIdentity(fakeApp, { packaged: false });
  assert.deepEqual(calls, [['name', APP_NAME], ['id', `${APP_ID}.dev`]]);
});

test('pinBrowserWindowTitle blocks Electron page titles but allows Q Label titles', () => {
  const events = {};
  const contents = { on(event, handler) { events[`wc:${event}`] = handler; } };
  const win = {
    _title: '',
    webContents: contents,
    setTitle(title) { this._title = title; },
    on(event, handler) { events[event] = handler; },
  };
  pinBrowserWindowTitle(win, 'Q Label (1.110)');
  assert.equal(win._title, 'Q Label (1.110)');
  const blocked = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
  events['page-title-updated'](blocked, 'Electron');
  assert.equal(blocked.defaultPrevented, true);
  assert.equal(win._title, 'Q Label (1.110)');
  const { isFallbackProcessTitle, applicationUserModelId } = require('../gui/app-branding');
  assert.equal(isFallbackProcessTitle('Electron'), true);
  assert.equal(isFallbackProcessTitle('node.js'), true);
  assert.equal(isFallbackProcessTitle('Q Label (1.110)'), false);
  assert.equal(applicationUserModelId({ packaged: true }), 'com.qlabel.app');
  assert.equal(applicationUserModelId({ packaged: false }), 'com.qlabel.app.dev');
  const allowed = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
  events['page-title-updated'](allowed, 'Q Label (1.111)');
  assert.equal(allowed.defaultPrevented, false);
  const documentTitle = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
  events['page-title-updated'](documentTitle, 'new-label - Q Label');
  assert.equal(documentTitle.defaultPrevented, false);
});

test('packaged window uses the application icon shipped outside the application archive', () => {
  const { applicationIconPath } = require('../gui/app-branding');
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const resourcesPath = fs.mkdtempSync(path.join(os.tmpdir(), 'qlabel-resources-'));
  fs.writeFileSync(path.join(resourcesPath, 'qlabel-app.ico'), Buffer.from([0, 0]));
  assert.equal(applicationIconPath({ packaged: true, resourcesPath, sourceRoot: 'C:/source' }), path.join(resourcesPath, 'qlabel-app.ico'));
  assert.equal(applicationIconPath({ packaged: false, resourcesPath, sourceRoot: 'C:/source' }), path.join('C:/source', 'build', 'icon.png'));
  fs.rmSync(resourcesPath, { recursive: true, force: true });
});

test('desktop shortcut icon rejects document artwork paths', () => {
  const {
    desktopShortcutIconPath,
    isDocumentTypeIconPath,
  } = require('../gui/app-branding');
  assert.equal(isDocumentTypeIconPath('D:\\\\apps\\\\qlabel-document.ico,0'), true);
  assert.equal(isDocumentTypeIconPath('D:/apps/qlabel-project.ico'), true);
  assert.equal(isDocumentTypeIconPath('D:/apps/qlabel-app.ico,0'), false);
  const icon = desktopShortcutIconPath({
    packaged: true,
    resourcesPath: 'C:/resources',
    sourceRoot: 'C:/source',
    execPath: 'C:/apps/Q Label.exe',
  });
  assert.notEqual(icon.toLowerCase(), 'c:/resources/qlabel-project.ico');
});

test('application icon path never reuses the document icon asset', () => {
  const { applicationIconPath, documentIconPath } = require('../gui/app-branding');
  const { DOCUMENT_ICON_FILE } = require('../lib/application-brand');
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const resourcesPath = fs.mkdtempSync(path.join(os.tmpdir(), 'qlabel-resources-'));
  fs.writeFileSync(path.join(resourcesPath, DOCUMENT_ICON_FILE), Buffer.from([0, 1]));
  fs.writeFileSync(path.join(resourcesPath, 'qlabel-app.ico'), Buffer.from([0, 2]));
  const doc = documentIconPath({ packaged: true, resourcesPath, sourceRoot: 'C:/source' });
  const app = applicationIconPath({ packaged: true, resourcesPath, sourceRoot: 'C:/source' });
  assert.equal(doc, path.join(resourcesPath, DOCUMENT_ICON_FILE));
  assert.equal(app, path.join(resourcesPath, 'qlabel-app.ico'));
  assert.notEqual(app, doc);
  fs.rmSync(resourcesPath, { recursive: true, force: true });
});

test('window title refreshes from a dynamic version provider when Electron resets the page title', () => {
  const events = {};
  const win = {
    webContents: { on() {} },
    setTitle(value) { this.title = value; },
    on(event, fn) { events[event] = fn; },
  };
  let version = '1.338';
  pinBrowserWindowTitle(win, () => applicationWindowTitle(version));
  assert.equal(win.title, 'Q Label (1.338)');
  version = '1.339';
  const blocked = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
  events['page-title-updated'](blocked, 'Electron');
  assert.equal(blocked.defaultPrevented, true);
  assert.equal(win.title, 'Q Label (1.339)');
  const documentTitle = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
  events['page-title-updated'](documentTitle, 'new-label - Q Label');
  assert.equal(documentTitle.defaultPrevented, false);
  assert.equal(win.title, 'new-label - Q Label');
});
