'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadCatalog() {
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../gui/standard-symbols.js'), 'utf8'), context);
  return Array.from(context.window.StandardSymbols, font => ({ ...font, ranges: Array.from(font.ranges, range => Array.from(range)) }));
}

test('standard symbol catalog lists the Windows symbol fonts as code point ranges only', () => {
  const catalog = loadCatalog();
  const names = catalog.map(font => font.name);
  for (const name of ['Wingdings', 'Wingdings 2', 'Wingdings 3', 'Webdings', 'Symbol', 'Segoe UI Symbol', 'Segoe UI Emoji', 'Segoe MDL2 Assets']) assert.ok(names.includes(name), name + ' is listed');
  assert.equal(catalog.find(font=>font.name==='Arial Unicode MS (all characters)').font,'Arial Unicode MS','the descriptive label must not be used as a font family');
  let total = 0;
  for (const font of catalog) {
    assert.ok(Array.isArray(font.ranges) && font.ranges.length > 0, font.name + ' has ranges');
    for (const [start, end] of font.ranges) {
      assert.ok(Number.isInteger(start) && Number.isInteger(end) && start <= end, font.name + ' range order');
      assert.ok(start > 0 && end <= 0x1FFFF, font.name + ' range is in the symbol planes');
    }
    assert.equal(font.symbol, undefined, 'no per-symbol data is stored');
    assert.equal(font.path, undefined, 'no glyph path data is stored');
    total += font.ranges.reduce((sum, [start, end]) => sum + (end - start + 1), 0);
  }
  assert.ok(total >= 5000, 'thousands of symbols are listed, got ' + total);
});

test('the catalog file ships no font binaries or glyph outlines', () => {
  const source = fs.readFileSync(path.join(__dirname, '../gui/standard-symbols.js'), 'utf8');
  assert.doesNotMatch(source, /\.(ttf|otf|ttc|woff2?)\b/i);
  assert.doesNotMatch(source, /"d":|<path|glyf/i);
  assert.ok(source.length < 200000, 'the file stays small');
});
