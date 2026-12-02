'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'gui', 'formatting-toolbar.js'), 'utf8');

function selectionRule() {
  const match = source.match(/#canvasTextEditor::selection\{([^}]*)\}/);
  assert.ok(match, 'inline text editor must define a ::selection rule');
  return match[1];
}

function backgroundAlpha(rule) {
  const value = (rule.match(/background(?:-color)?:\s*([^;]+)/) || [])[1];
  assert.ok(value, '::selection rule must set a background');
  const color = value.trim();
  const rgba = color.match(/^rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*(?:,\s*([\d.]+)\s*)?\)$/i);
  if (rgba) return rgba[1] === undefined ? 1 : Number(rgba[1]);
  const hex8 = color.match(/^#([0-9a-f]{8})$/i);
  if (hex8) return parseInt(hex8[1].slice(6), 16) / 255;
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color)) return 1;
  assert.fail(`unsupported selection background: ${color}`);
}

test('inline text selection highlight is translucent so a changed text background shows immediately', () => {
  const alpha = backgroundAlpha(selectionRule());
  assert.ok(alpha > 0 && alpha < 1, `selection background alpha must be between 0 and 1, got ${alpha}`);
});

test('inline selection inherits the text color for both normal and inverse text', () => {
  assert.doesNotMatch(selectionRule(), /(?:^|;)\s*color\s*:/);
});
