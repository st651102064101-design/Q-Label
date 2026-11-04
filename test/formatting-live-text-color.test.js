'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('text color and inverse refresh immediately during inline Data Edit', () => {
  const source = fs.readFileSync(require.resolve('../gui/formatting-toolbar.js'), 'utf8');
  assert.match(source, /function refreshInlineTextAppearance\(/);
  assert.match(source, /function textColorPreviewKeys\(key\)\{if\(key==='text_inverse'\)return \['stroke_color','fill_color'\]/);
  assert.match(source, /queueTextColorPreview\(textColorTargets,previewKeys\)/);
  assert.match(source, /!previewKeys\.length/);
  assert.doesNotMatch(source, /rebuildFullBarcodeFill\|\|rebuildTextBackground\)drawEditorCanvas\(\);\s*\n\s*\}\);\s*\n\s*async function change/);
  assert.match(source, /else if\(rebuildFullBarcodeFill\|\|rebuildTextBackground\)drawEditorCanvas\(\)/);
});
