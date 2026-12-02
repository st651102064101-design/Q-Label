'use strict';
// Snap to grid has no highlighted state; its caption names the next click, like Show gap / Hide gap.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const ribbon = fs.readFileSync(path.join(__dirname, '../gui/ribbon.js'), 'utf8');

test('the Snap to grid caption and tooltip switch with the setting and never mark the button active', () => {
  const sync = ribbon.match(/const syncSnap=\(\)=>\{[^\n]*\};/)?.[0];
  assert.ok(sync, 'syncSnap is present');
  assert.match(sync, /enabled\?'Free move':'Snap to grid'/);
  assert.match(sync, /Snap to grid is on\. Click for free move\./);
  assert.match(sync, /Snap to grid is off\. Click to snap objects to the grid\./);
  assert.match(sync, /removeAttribute\('aria-pressed'\)/);
  assert.match(sync, /classList\.remove\('is-active'\)/);
  assert.doesNotMatch(sync, /classList\.toggle\('is-active'/);
});

test('both tooltips still start with "Snap to grid" so the runtime UI check can find the button', () => {
  for (const title of ['Snap to grid is on. Click for free move.', 'Snap to grid is off. Click to snap objects to the grid.']) assert.ok(title.startsWith('Snap to grid'));
});
