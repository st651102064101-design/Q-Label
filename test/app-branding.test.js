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
  const allowed = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
  events['page-title-updated'](allowed, 'Q Label (1.111)');
  assert.equal(allowed.defaultPrevented, false);
  const documentTitle = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
  events['page-title-updated'](documentTitle, 'new-label - Q Label');
  assert.equal(documentTitle.defaultPrevented, false);
});

test('packaged window uses the icon shipped outside the application archive', () => {
  const { applicationIconPath } = require('../gui/app-branding');
  const path = require('node:path');
  assert.equal(applicationIconPath({ packaged: true, resourcesPath: 'C:/app/resources', sourceRoot: 'C:/source' }), path.join('C:/app/resources', 'qlabel-document.ico'));
  assert.equal(applicationIconPath({ packaged: false, resourcesPath: 'C:/app/resources', sourceRoot: 'C:/source' }), path.join('C:/source', 'build', 'icon.png'));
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
