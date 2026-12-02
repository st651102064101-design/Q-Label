'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const renderer = fs.readFileSync(path.join(__dirname, '../gui/renderer.js'), 'utf8');
const modals = fs.readFileSync(path.join(__dirname, '../gui/workspace-modals.js'), 'utf8');

test('print history list view is compact, has no pictures and only puts the rows in view into the page', () => {
  const list = renderer.slice(renderer.indexOf("if (listEl.dataset.view === 'list')"), renderer.indexOf('// Grid keeps its pictures'));
  assert.ok(list.includes('hist-spacer') && list.includes('HISTORY_ROW_HEIGHT') && list.includes('listEl.onscroll'), 'windowed rows');
  assert.ok(!list.includes('hist-thumb') && !list.includes('liveHistorySvg') && !list.includes("createElement('img')"), 'no pictures in list rows');
  assert.ok(renderer.includes('HISTORY_LIMIT = 300, HISTORY_PREVIEWS = 20, HISTORY_ROW_HEIGHT = 34'));
  assert.ok(renderer.includes('const whenOf = entry =>'), 'dates are formatted only for shown or searched rows');
});

test('List and Grid are one toggle: a single pressed button, clicking the active one does nothing', () => {
  assert.ok(renderer.includes('<div class="hist-toggle" role="group" aria-label="View">'));
  assert.ok(renderer.includes('if (listEl.dataset.view === button.dataset.historyView) return;'));
  assert.ok(modals.includes('.hist-toggle button[aria-pressed=true]{background:#16a34a!important'));
});
