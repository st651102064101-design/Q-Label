'use strict';
// The line style and line compound pickers must read as clearly clickable: black strokes, no fade when no line is selected.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const css = fs.readFileSync(path.join(__dirname, '../gui/line-menus.js'), 'utf8');

test('the picker icons are drawn in solid black', () => {
  assert.match(css, /\.line-dash-picker svg path,\.line-compound-picker svg path\{stroke:#000\}/);
});

test('a disabled picker is dimmed here and hidden by the global hide-disabled rule', () => {
  assert.match(css, /\.text-format-row \.line-dash-picker:disabled,\.text-format-row \.line-width-arrow:disabled\{opacity:\.4;cursor:default\}/);
  const hide = fs.readFileSync(path.join(__dirname, '../gui/hide-disabled-tools.css'), 'utf8');
  assert.match(hide, /\.edbar :is\(button,input,select,\.ribbon-command\):is\(:disabled/);
});
