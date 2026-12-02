'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

function loadLayoutDom(saved) {
  const dom = new JSDOM(
    `<body class="preview-hide-horizontal-scrollbar preview-hide-vertical-scrollbar">
      <div class="main">
        <aside id="insertSidebar"></aside>
      </div>
      <div class="edbar"></div>
      <div class="preview-pane"></div>
      <input id="showHorizontalPreviewScrollbar" type="checkbox" />
      <input id="showVerticalPreviewScrollbar" type="checkbox" />
    </body>`,
    { runScripts: 'outside-only' },
  );
  const { window } = dom;
  window.requestAnimationFrame = cb => setTimeout(cb, 0);
  window.settings = { ...saved };
  window.zebra = { saveSettings: () => Promise.resolve() };
  window.eval(fs.readFileSync(path.join(__dirname, '../gui/insert-sidebar-collapse.js'), 'utf8'));
  window.eval(fs.readFileSync(path.join(__dirname, '../gui/navbar-collapse.js'), 'utf8'));
  window.RulerVisibility = {
    savedRulerVisible: s => s.rulerVisible === true,
    applyRulerVisibility: (visible, opts) => {
      window.__rulerVisible = visible;
      window.__rulerPersist = opts?.persist;
    },
  };
  window.RulerCoordinates = {
    savedRulerCoordinatesVisible: s => s.rulerCoordinatesVisible !== false,
    applyRulerCoordinates: (visible, opts) => {
      window.__rulerCoords = visible;
      window.__rulerCoordsPersist = opts?.persist;
    },
  };
  window.eval(fs.readFileSync(path.join(__dirname, '../gui/workspace-layout-persistence.js'), 'utf8'));
  window.InsertSidebarCollapse.bind();
  window.NavbarCollapse.bind();
  return window;
}

test('restoreWorkspaceLayout applies saved navbar and sidebar collapse', () => {
  const w = loadLayoutDom({ navbarCollapsed: true, insertSidebarCollapsed: true });
  w.document.querySelector('.edbar').classList.remove('is-navbar-collapsed');
  w.document.getElementById('insertSidebar').classList.remove('is-collapsed');
  w.WorkspaceLayoutPersistence.restoreWorkspaceLayout();
  assert.equal(w.document.querySelector('.edbar').classList.contains('is-navbar-collapsed'), true);
  assert.equal(w.document.getElementById('insertSidebar').classList.contains('is-collapsed'), true);
});

test('qlabel-workspace-settings-hydrated restores layout after async settings load', () => {
  const w = loadLayoutDom({});
  w.settings = { navbarCollapsed: true, insertSidebarCollapsed: false };
  w.dispatchEvent(new w.CustomEvent('qlabel-workspace-settings-hydrated', { detail: { settings: w.settings } }));
  assert.equal(w.document.querySelector('.edbar').classList.contains('is-navbar-collapsed'), true);
});
