'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const fs = require('node:fs');
const path = require('node:path');

function load(dom) {
  const { window } = dom;
  window.eval(fs.readFileSync(path.join(__dirname, '../gui/keyboard-physical-key.js'), 'utf8'));
  return window;
}

test('shortcutKey uses physical KeyT when IME produces Thai character', () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only' });
  const w = load(dom);
  const event = new w.KeyboardEvent('keydown', { key: 'ฤ', code: 'KeyT', bubbles: true });
  assert.equal(w.KeyboardPhysicalKey.shortcutKey(event), 't');
  assert.equal(w.KeyboardPhysicalKey.matchesPhysicalLetter(event, 't'), true);
});

test('physicalKeyUpper maps KeyA for ribbon KeyTips under Thai layout', () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only' });
  const w = load(dom);
  const event = new w.KeyboardEvent('keydown', { key: 'ฟ', code: 'KeyA', bubbles: true });
  assert.equal(w.KeyboardPhysicalKey.physicalKeyUpper(event), 'A');
  assert.equal(w.KeyboardPhysicalKey.matchesPhysicalLetter(event, 'a'), true);
});
