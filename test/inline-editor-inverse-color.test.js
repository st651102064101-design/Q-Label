'use strict';
// The inline text editor keeps white text for "white on black" text, and only blends for an Inverse object above the text.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../gui/renderer.js'), 'utf8');

test('text_inverse text stays white in the editor and is not blended', () => {
  assert.match(source, /ownInverse=!!editing\?\.elements\?\.\[index\]\?\.text_inverse/);
  assert.match(source, /input\.style\.color=ownInverse\?'#fff':coveredByInverse\?'#fff':'#111';/);
  assert.match(source, /input\.style\.mixBlendMode=coveredByInverse&&!ownInverse\?'difference':'normal';/);
});

test('the W button toggles the characters that are selected, not the whole text', () => {
  const toolbar = fs.readFileSync(path.join(__dirname, '../gui/formatting-toolbar.js'), 'utf8');
  assert.match(toolbar, /picked&&picked\.end>picked\.start\?picked\.start:0/);
  assert.match(toolbar, /window\.TextRuns\.allHave\(target\.text_runs,target,key,from,to\)/);
});
