'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

function fixture(collapsed = false) {
  const dom = new JSDOM(
    `<body class="ruler-fixed"><div class="edbar" id="editorRibbon"></div><div class="preview-pane"><div id="previewFrame" style="width:800px;height:600px"><canvas id="previewRuler" data-pointer-top="48"></canvas></div></div></body>`,
    { runScripts: 'outside-only', pretendToBeVisual: true }
  );
  const { window } = dom;
  window.settings = { navbarCollapsed: collapsed };
  window.zebra = { saveSettings: () => Promise.resolve() };
  window.RulerLabels = { THICKNESS: 19.5 };
  window.updatePreviewRuler = () => {};
  const frame = window.document.getElementById('previewFrame');
  frame.getBoundingClientRect = () => ({ left: 100, top: 200, width: 800, height: 600, right: 900, bottom: 800 });
  window.eval(fs.readFileSync(path.join(__dirname, '../gui/navbar-collapse.js'), 'utf8'));
  window.NavbarCollapse.bind();
  const nav = window.document.querySelector('.edbar');
  nav.getBoundingClientRect = () => ({ left: 100, top: 8, width: 800, height: 118, right: 900, bottom: 126 });
  const hide = window.document.getElementById('navbarCollapseHide');
  const reveal = window.document.getElementById('navbarCollapseShow');
  const move = (x, y) => {
    const init = { bubbles: true, clientX: x, clientY: y, pointerType: 'mouse' };
    const event = window.PointerEvent ? new window.PointerEvent('pointermove', init) : new window.MouseEvent('pointermove', init);
    window.document.dispatchEvent(event);
  };
  return { dom, window, nav, hide, reveal, move };
}

test('navbar chevrons match sidebar styling and hover-only visibility', () => {
  const html = fs.readFileSync(path.join(__dirname, '../gui/index.html'), 'utf8');
  assert.match(html, /\.navbar-chevron\[data-hover-visible="true"\]/);
  assert.match(html, /navbar-collapse\.js/);
});

test('ribbon hide chevron sits below ruler clearance and shows on ribbon or full-width band hover', () => {
  const { dom, window, hide, move } = fixture();
  try {
    const bandTop = 200 + 48 + 19.5 + 6;
    const anchorY = bandTop + 14;
    assert.equal(hide.style.top, `${anchorY}px`);
    assert.equal(hide.dataset.hoverVisible, 'false');
    move(500, 60);
    assert.equal(hide.dataset.hoverVisible, 'true', 'hover anywhere on ribbon reveals chevron');
    move(500, bandTop + 10);
    assert.equal(hide.dataset.hoverVisible, 'true');
    move(500, 267);
    assert.equal(hide.dataset.hoverVisible, 'true', 'hover on horizontal ruler reveals chevron');
    move(500, 245);
    assert.equal(hide.dataset.hoverVisible, 'false', 'above horizontal ruler does not reveal chevron');
    move(500, bandTop + 50);
    assert.equal(hide.dataset.hoverVisible, 'false', 'canvas below chevron strip does not reveal chevron');
    move(500, 400);
    assert.equal(hide.dataset.hoverVisible, 'false', 'main workspace hover must not show navbar chevron');
    move(150, bandTop + 10);
    assert.equal(hide.dataset.hoverVisible, 'true', 'full-width grey band below ruler reveals chevron');
    move(850, bandTop + 10);
    assert.equal(hide.dataset.hoverVisible, 'true');
  } finally { dom.window.close(); }
});

test('measureNavBar follows the measured ribbon height and the collapsed ribbon stays visible', () => {
  const source = fs.readFileSync(path.join(__dirname, '../gui/workspace-modals.js'), 'utf8');
  const html = fs.readFileSync(path.join(__dirname, '../gui/index.html'), 'utf8');
  assert.match(source, /--visible-navbar-height/);
  assert.match(source, /navBar\.getBoundingClientRect\(\)/, 'height comes from layout, not a constant');
  assert.match(html, /\.edbar\.is-navbar-collapsed\{[^}]*visibility:visible!important/, 'collapsed ribbon keeps its quick-access row visible');
  assert.match(source, /navbar-collapsed-changed/);
});

test('collapse and reveal ribbon preserve settings', () => {
  const { dom, window, nav, hide, reveal, move } = fixture();
  try {
    const bandTop = 200 + 48 + 19.5 + 6;
    move(500, bandTop + 10);
    hide.click();
    assert.equal(nav.classList.contains('is-navbar-collapsed'), true);
    assert.equal(window.settings.navbarCollapsed, true);
    assert.equal(hide.hidden, true);
    assert.equal(reveal.hidden, false);
    // Only the quick-access row stays when collapsed, so the reserved height follows the measured layout.
    nav.getBoundingClientRect = () => ({ left: 100, top: 8, width: 800, height: 36, right: 900, bottom: 44 });
    window.NavbarCollapse.setCollapsed(nav, hide, reveal, true, false);
    assert.equal(window.document.documentElement.style.getPropertyValue('--visible-navbar-height').trim(), '36px');
    nav.getBoundingClientRect = () => ({ left: 100, top: 8, width: 800, height: 118, right: 900, bottom: 126 });
    move(500, bandTop + 10);
    reveal.click();
    assert.equal(nav.classList.contains('is-navbar-collapsed'), false);
    assert.equal(reveal.hidden, true);
  } finally { dom.window.close(); }
});
