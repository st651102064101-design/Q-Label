'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'gui', 'renderer.js'), 'utf8');

test('multi-run and effect text keep SVG glyphs visible and make the editor text transparent (no double copy)', () => {
  assert.match(source, /const keepSvgGlyphs=!!\(element\.text_runs\?\.length\|\|element\.text_effect\);/,
    'edit path must compute keepSvgGlyphs from text_runs or text_effect');
  assert.match(source, /node\.style\.visibility=keepSvgGlyphs\?'':'hidden';/,
    'SVG glyphs must stay visible only when keepSvgGlyphs is true, otherwise hidden');
  assert.match(source, /if\(keepSvgGlyphs\)input\.style\.color='transparent';/,
    'editor text color must be transparent when SVG glyphs are kept visible');
});

test('plain text still hides the SVG glyphs while editing', () => {
  assert.doesNotMatch(source, /node\.style\.visibility=\(element\.text_runs\?\.length\|\|element\.text_effect\)\?'':'hidden'/,
    'the old condition that left mixed-run glyphs visible beside the textarea must be gone');
});
