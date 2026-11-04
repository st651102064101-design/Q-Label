'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const {
  savedRulerCoordinatesVisible,
  applyRulerCoordinates,
  toggleRulerCoordinates,
  isRulerCoordinatesVisible
} = require('../gui/ruler-coordinates');

test('savedRulerCoordinatesVisible defaults to showing pointer numbers', () => {
  assert.equal(savedRulerCoordinatesVisible({}), true);
  assert.equal(savedRulerCoordinatesVisible({ showRulerCoordinates: false }), false);
});

test('applyRulerCoordinates toggles ruler-coordinates-hidden and checkbox label', () => {
  const dom = new JSDOM(
    '<!doctype html><html><body class="ruler-fixed"><label><input type="checkbox" id="showRulerCoordinates" checked><span id="showRulerCoordinatesLabel"></span></label></body></html>',
    { pretendToBeVisual: true }
  );
  const { window } = dom;
  globalThis.document = window.document;
  globalThis.Event = window.Event;
  window.updateRulerPointerMarkers = () => {};
  try {
    applyRulerCoordinates(false, { persist: false });
    assert.equal(isRulerCoordinatesVisible(), false);
    assert.equal(window.document.body.classList.contains('ruler-coordinates-hidden'), true);
    assert.match(window.document.getElementById('showRulerCoordinatesLabel').textContent, /without pointer numbers/);
    toggleRulerCoordinates({ persist: false });
    assert.equal(isRulerCoordinatesVisible(), true);
    assert.match(window.document.getElementById('showRulerCoordinatesLabel').textContent, /3\.28 in/);
  } finally {
    dom.window.close();
  }
});

test('View ribbon exposes rulers with/without numbers toggle', () => {
  const ribbon = fs.readFileSync(path.join(__dirname, '../gui/ribbon.js'), 'utf8');
  assert.match(ribbon, /RulerCoordinates\.toggleRulerCoordinates/);
  assert.match(ribbon, /Rulers with numbers/);
  assert.match(ribbon, /Rulers without numbers/);
});
