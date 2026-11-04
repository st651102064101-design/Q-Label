'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');

function mount(extra = '') {
  const dom = new JSDOM(`<!doctype html><body>
    <button id="edPrintBtn"></button>
    <button id="settingsBtn"></button>
    <div class="ribbon-quick-commands"><button class="ribbon-quick-button"></button><button class="ribbon-quick-button"></button></div>
    <div class="tool-search"><input id="toolSearchInput"></div>
    <div class="ribbon-tabs"><button class="ribbon-tab">Home</button><button class="ribbon-tab">Insert</button>${extra}</div>
    <div id="ribbon-home" class="ribbon-panel">
      <div class="ribbon-group"><div class="ribbon-items"><button class="ribbon-command">Cut</button><button class="ribbon-command">Copy</button></div><div class="ribbon-group-label">Clipboard</div></div>
    </div>
    <div id="ribbon-insert" class="ribbon-panel" hidden><button class="ribbon-command">Text</button></div>
  </body>`);
  const { window } = dom;
  window.ModalWindowStack = { top: () => null };
  window.document.body.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 600 });
  for (const el of window.document.querySelectorAll('button, .tool-search, .ribbon-group, .ribbon-items')) {
    el.getBoundingClientRect = () => ({ left: 10, top: 10, width: 40, height: 24 });
  }
  const path = require.resolve('../gui/ribbon-keytips');
  delete require.cache[path];
  global.window = window;
  global.document = window.document;
  const api = require(path);
  api.ensureInit();
  return { dom, api, document: window.document };
}

test('Alt KeyTips stay off while Project Home is open', () => {
  const { api, document, dom } = mount();
  document.body.insertAdjacentHTML('beforeend', '<section id="projectHome"></section>');
  assert.equal(api.activate(), false);
  const altDown = new dom.window.KeyboardEvent('keydown', { key: 'Alt', bubbles: true, cancelable: true });
  document.dispatchEvent(altDown);
  assert.equal(document.querySelectorAll('.ribbon-keytip').length, 0);
  document.getElementById('projectHome').hidden = true;
  api._setAltHeldForTest(true);
  assert.equal(api.activate({ force: true }), true);
  dom.window.close();
});

test('Alt activates root KeyTips for tabs and quick access', () => {
  const { api, document, dom } = mount();
  api._setAltHeldForTest(true);
  assert.equal(api.activate({ force: true }), true);
  assert.ok(document.querySelectorAll('.ribbon-keytip').length >= 4);
  assert.ok(api._bindings().has('H'));
  assert.ok(api._bindings().has('P'));
  dom.window.close();
});

test('Home tab shows group KeyTips then command KeyTips', () => {
  const { api, document, dom } = mount();
  let clicked = false;
  document.querySelector('#ribbon-home .ribbon-command').addEventListener('click', () => { clicked = true; });
  api._setAltHeldForTest(true);
  api.activate({ force: true });
  api.showRibbonGroups('Home');
  assert.equal(api._stage(), 'groups');
  assert.ok(api._bindings().has('C'));
  assert.ok(api.consumeKey({ key: 'C', ctrlKey: false, metaKey: false, preventDefault() {}, stopImmediatePropagation() {} }));
  assert.equal(api._stage(), 'commands');
  assert.ok(api.consumeKey({ key: '1', ctrlKey: false, metaKey: false, preventDefault() {}, stopImmediatePropagation() {} }));
  assert.equal(clicked, true);
  dom.window.close();
});

test('Escape steps back through KeyTips levels', () => {
  const { api, dom } = mount();
  api._setAltHeldForTest(true);
  api.activate({ force: true });
  api.showRibbonGroups('Home');
  api.consumeKey({ key: 'C', ctrlKey: false, metaKey: false, preventDefault() {}, stopImmediatePropagation() {} });
  assert.equal(api._stage(), 'commands');
  assert.ok(api.retreat());
  assert.equal(api._stage(), 'groups');
  assert.ok(api.retreat());
  assert.equal(api._stage(), 'root');
  dom.window.close();
});

test('KeyTips hide when Alt is released', () => {
  const { api, document, dom } = mount();
  api._setAltHeldForTest(true);
  api.activate({ force: true });
  assert.ok(document.querySelectorAll('.ribbon-keytip').length >= 4);
  api.showRibbonGroups('Home');
  assert.equal(api._stage(), 'groups');
  api._setAltHeldForTest(false);
  document.dispatchEvent(new dom.window.KeyboardEvent('keyup', { key: 'Alt', altKey: false, bubbles: true }));
  assert.equal(document.querySelectorAll('.ribbon-keytip').length, 0);
  assert.equal(api._stage(), 'root');
  dom.window.close();
});

test('Alt+T chord activates Tools without a separate Alt key event', async () => {
  const extraTab = '<button class="ribbon-tab" data-ribbon-tab="Tools">Tools</button>';
  const { api, document, dom } = mount(extraTab);
  document.body.insertAdjacentHTML('beforeend', '<div id="ribbon-tools" class="ribbon-panel"><div class="ribbon-group"><div class="ribbon-items"><button class="ribbon-command">Settings</button></div><div class="ribbon-group-label">Application</div></div></div>');
  let toolsClicked = false;
  const toolsTab = document.querySelector('[data-ribbon-tab="Tools"]');
  toolsTab.addEventListener('click', () => { toolsClicked = true; });
  api.clear();
  const event = new dom.window.KeyboardEvent('keydown', { key: 't', altKey: true, bubbles: true, cancelable: true });
  document.dispatchEvent(event);
  assert.equal(event.defaultPrevented, true);
  assert.equal(toolsClicked, true);
  dom.window.close();
});
