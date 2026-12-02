'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

function fixture(collapsed = false) {
  const dom = new JSDOM(
    '<div class="main"><aside id="insertSidebar"><section><button>Object</button></section></aside><div id="editorView"></div></div>',
    { runScripts: 'outside-only', pretendToBeVisual: true }
  );
  const { window } = dom;
  window.settings = { insertSidebarCollapsed: collapsed };
  window.zebra = { saveSettings: () => Promise.resolve() };
  window.RulerLabels = { THICKNESS: 19.5 };
  const main = window.document.querySelector('.main');
  const sidebar = window.document.getElementById('insertSidebar');
  main.getBoundingClientRect = () => ({ left: 10, top: 20, width: 1000, height: 700 });
  sidebar.getBoundingClientRect = () => ({ left: 10, right: 174, top: 140, bottom: 700, width: 164, height: 560 });
  Object.defineProperties(sidebar, { offsetParent: { value: main }, offsetLeft: { value: 0 }, offsetWidth: { value: 164, configurable: true } });
  window.eval(fs.readFileSync(path.join(__dirname, '../gui/insert-sidebar-collapse.js'), 'utf8'));
  window.InsertSidebarCollapse.bind();
  const hide = window.document.getElementById('insertSidebarHide');
  const reveal = window.document.getElementById('insertSidebarShow');
  const move = (x, y, target = main) => {
    const init = { bubbles: true, clientX: x, clientY: y, pointerType: 'mouse' };
    const event = window.PointerEvent ? new window.PointerEvent('pointermove', init) : new window.MouseEvent('pointermove', init);
    target.dispatchEvent(event);
    window.document.dispatchEvent(event);
  };
  return { dom, window, main, sidebar, hide, reveal, move };
}

test('sidebar chevrons use green border only while pointer is over the control', () => {
  const css = fs.readFileSync(path.join(__dirname, '../gui/index.html'), 'utf8');
  assert.match(css, /\[data-chevron-hover="true"\]\{[^}]*border-color:var\(--accent/);
  assert.doesNotMatch(css, /\.insert-sidebar-hide:hover[^}]*border-color:var\(--accent/);
});

test('design status bar inset follows expanded sidebar and reveal tab when collapsed', () => {
  const { dom, window, hide, reveal, move } = fixture();
  try {
    Object.defineProperty(reveal, 'offsetWidth', { value: 28, configurable: true });
    const inset = () => window.document.documentElement.style.getPropertyValue('--insert-sidebar-inset').trim();
    assert.equal(inset(), '164px');
    hide.click();
    assert.equal(inset(), '');
    assert.equal(reveal.style.left, `${19.5 + 6 + 14}px`);
    move(20, 400);
    assert.equal(reveal.dataset.hoverVisible, 'true');
    assert.equal(inset(), `${19.5 + 6 + 28}px`);
    move(200, 400);
    assert.equal(reveal.dataset.hoverVisible, 'false');
    move(20, 400);
    reveal.click();
    assert.equal(inset(), '164px');
  } finally { dom.window.close(); }
});

test('collapsed sidebar shows reveal chevron only over the vertical ruler strip', () => {
  const { dom, hide, reveal, move } = fixture();
  try {
    hide.click();
    assert.equal(reveal.dataset.hoverVisible, 'false');
    move(20, 400);
    assert.equal(reveal.dataset.hoverVisible, 'true');
    move(200, 400);
    assert.equal(reveal.dataset.hoverVisible, 'false');
  } finally { dom.window.close(); }
});

test('sidebar hover shows chevron without accent until pointer is on the control', () => {
  const { dom, main, sidebar, hide, move } = fixture();
  try {
    hide.getBoundingClientRect = () => ({ left: 200, right: 228, top: 380, bottom: 408 });
    move(35, 300, sidebar.querySelector('button'));
    assert.equal(hide.dataset.hoverVisible, 'true');
    assert.equal(hide.dataset.chevronHover, 'false');
    move(214, 394);
    assert.equal(hide.dataset.chevronHover, 'true');
    move(35, 300, sidebar.querySelector('button'));
    assert.equal(hide.dataset.chevronHover, 'false');
  } finally { dom.window.close(); }
});

test('hovering the sidebar or adjacent ruler strip reveals the centered left chevron', () => {
  const { dom, main, sidebar, hide, move } = fixture();
  try {
    assert.equal(hide.dataset.hoverVisible, 'false');
    assert.equal(hide.querySelector('path').getAttribute('d'), 'M15 6l-6 6 6 6');
    assert.equal(hide.style.left, `${164 + (19.5 + 6) + 14}px`);
    assert.equal(hide.style.top, '400px');
    move(35, 300, sidebar.querySelector('button'));
    assert.equal(hide.dataset.hoverVisible, 'true');
    move(210, 500);
    assert.equal(hide.dataset.hoverVisible, 'true');
    move(240, 500);
    assert.equal(hide.dataset.hoverVisible, 'false');
    move(180, 139);
    assert.equal(hide.dataset.hoverVisible, 'false');
    move(180, 500);
    main.dispatchEvent(new dom.window.MouseEvent('pointerleave'));
    assert.equal(hide.dataset.hoverVisible, 'false');
  } finally { dom.window.close(); }
});

test('collapse and reveal keep state without leaving chevron focus accent', () => {
  const { dom, window, sidebar, hide, reveal, move } = fixture();
  try {
    hide.focus();
    hide.click();
    assert.equal(sidebar.dataset.collapsed, 'true');
    assert.equal(window.settings.insertSidebarCollapsed, true);
    assert.equal(hide.hidden, true);
    assert.equal(reveal.hidden, false);
    assert.equal(reveal.style.top, '400px');
    assert.equal(reveal.querySelector('path').getAttribute('d'), 'M9 6l6 6-6 6');
    assert.equal(reveal.dataset.chevronHover, 'false');
    move(20, 400);
    reveal.click();
    assert.equal(sidebar.dataset.collapsed, 'false');
    assert.equal(window.settings.insertSidebarCollapsed, false);
    assert.equal(reveal.hidden, true);
    assert.equal(hide.dataset.chevronHover, 'false');
    assert.equal(hide.getAttribute('aria-controls'), sidebar.id);
  } finally { dom.window.close(); }
});

test('saved collapsed state always offers the reveal control and binding is idempotent', () => {
  const { dom, window, sidebar, hide, reveal, move } = fixture(true);
  try {
    window.InsertSidebarCollapse.bind();
    assert.equal(sidebar.dataset.collapsed, 'true');
    assert.equal(hide.hidden, true);
    assert.equal(reveal.hidden, false);
    assert.equal(window.document.querySelectorAll('#insertSidebarShow').length, 1);
    move(20, 400);
    reveal.click();
    assert.equal(sidebar.dataset.collapsed, 'false');
  } finally { dom.window.close(); }
});

test('reopening positions the chevron at the expanded edge throughout the slide transition', () => {
  const { dom, sidebar, hide, reveal, move } = fixture();
  try {
    hide.click();
    sidebar.getBoundingClientRect = () => ({ left: -154, right: 10, top: 140, bottom: 700, width: 164, height: 560 });
    move(20, 400);
    reveal.click();
    assert.equal(hide.style.left, `${164 + (19.5 + 6) + 14}px`);
  } finally { dom.window.close(); }
});

test('insert sidebar collapse toggles chevron hide and reveal controls', () => {
  const dom = new JSDOM(
    '<div class="main"><aside id="insertSidebar"><section></section></aside><div id="editorView"></div></div>',
    { runScripts: 'outside-only', pretendToBeVisual: true }
  );
  const { window } = dom;
  window.settings = { insertSidebarCollapsed: false };
  window.zebra = { saveSettings: () => Promise.resolve() };
  window.dispatchEvent = window.document.dispatchEvent.bind(window.document);
  window.eval(fs.readFileSync(path.join(__dirname, '../gui/insert-sidebar-collapse.js'), 'utf8'));
  window.InsertSidebarCollapse.bind();
  const sidebar = window.document.getElementById('insertSidebar');
  const hide = window.document.getElementById('insertSidebarHide');
  const reveal = window.document.getElementById('insertSidebarShow');
  assert.ok(hide?.querySelector('svg path[stroke="currentColor"]'));
  assert.ok(reveal?.querySelector('svg path[stroke="currentColor"]'));
  hide.click();
  assert.equal(sidebar.classList.contains('is-collapsed'), true);
  assert.equal(reveal.hidden, false);
  window.document.dispatchEvent(new window.MouseEvent('pointermove', { bubbles: true, clientX: 20, clientY: 400 }));
  reveal.click();
  assert.equal(sidebar.classList.contains('is-collapsed'), false);
  assert.equal(reveal.hidden, true);
  dom.window.close();
});
