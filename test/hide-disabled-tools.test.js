'use strict';
// Unavailable tools are hidden (ribbon, text format row, right click menu); the line pickers show two different icons.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const css = read('gui/hide-disabled-tools.css'), html = read('gui/index.html'), lines = read('gui/line-menus.js'), menu = read('gui/object-context-menu.js');

test('the stylesheet hides disabled ribbon, format and menu controls and empty groups, and is linked', () => {
  assert.match(html, /<link rel="stylesheet" href="hide-disabled-tools\.css">/);
  assert.match(css, /\.edbar :is\(button,input,select,\.ribbon-command\):is\(:disabled,\[aria-disabled="true"\],\.unavailable-tool\):not\(\.ribbon-tab\)[^{]*\{display:none!important\}/);
  assert.match(css, /\.edbar \.ribbon-group:not\(:has\(/);
  assert.match(css, /\.object-context-menu :is\(button,\.ocm-item\):is\(:disabled/);
  assert.match(css, /\.format-font-size-steps,\.format-align-group,\.format-font-shell/);
});

test('the dash and compound pickers use different fixed icons', () => {
  const dash = lines.match(/const DASH_ICON='([^']*)'/)?.[1], compound = lines.match(/const COMPOUND_ICON='([^']*)'/)?.[1];
  assert.ok(dash && compound);
  assert.notEqual(dash, compound);
  assert.match(dash, /M2 6H11M18 6H27M34 6H42/, 'dashed line');
  assert.match(compound, /M2 3\.2H42M2 8\.8H42/, 'two parallel lines');
  assert.match(lines, /button\.innerHTML=DASH_ICON\+/);
  assert.match(lines, /button\.innerHTML=COMPOUND_ICON\+/);
});

test('the right click menu drops separators left at the edges or doubled up by hidden items', () => {
  assert.match(menu, /function pruneMenuDividers\(\)/);
  assert.match(menu, /pruneMenuDividers\(\);\s*activate\(rememberedToolTab\(\),false\);/);
});
