'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

function loadRulerVisibility(rulerFixed = true) {
  const dom = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only' });
  const { window } = dom;
  window.RulerLabels = { THICKNESS: 20 };
  if (rulerFixed) window.document.body.classList.add('ruler-fixed');
  window.eval(fs.readFileSync(path.join(__dirname, '../gui/ruler-visibility.js'), 'utf8'));
  return { dom, api: window.RulerVisibility };
}

test('edgeClearance shrinks when rulers are hidden', () => {
  const visible = loadRulerVisibility(true);
  const hidden = loadRulerVisibility(false);
  try {
    assert.equal(visible.api.edgeClearance(), 26);
    assert.equal(hidden.api.edgeClearance(), 6);
    assert.equal(hidden.api.navbarChevronAnchorY({ top: 200 }, 0), 218);
    assert.equal(visible.api.navbarChevronAnchorY({ top: 200 }, 48), 200 + 48 + 20 + 6 + 14);
  } finally {
    visible.dom.window.close();
    hidden.dom.window.close();
  }
});

test('index tightens preview zoom inset when rulers are hidden', () => {
  const html = fs.readFileSync(path.join(__dirname, '../gui/index.html'), 'utf8');
  assert.match(html, /body:not\(\.ruler-fixed\) \.preview-pane\{--preview-edge-inset-y:6px/);
  assert.match(html, /body:not\(\.ruler-fixed\) \.navbar-chevron:not\(\[hidden\]\)\{opacity:1/);
});

test('View ribbon keeps ruler numbers command enabled when rulers are hidden', () => {
  const ribbon = fs.readFileSync(path.join(__dirname, '../gui/ribbon.js'), 'utf8');
  assert.match(ribbon, /numbersToggle\.disabled=false/);
  assert.match(ribbon, /applyRulerVisibility\(true,\{persist:true\}\)/);
});
