'use strict';
// Next on a file-based source opens its file dialog at once; it does not wait for another Browse press.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '../gui/database-setup.js'), 'utf8');

test('pressing Next on the source list opens the file picker of the chosen source', () => {
  assert.match(src, /const openFilePicker=\(\)=>\{const browse=dialog\.querySelector\('\.db-native-browse'\);if\(browse\)\{browse\.click\(\);return;\}/);
  assert.match(src, /const fromSource=state\.step===0;try\{state\.next\(\);render\(\);if\(fromSource&&state\.step===1&&!state\.filePath&&!file\)openFilePicker\(\);\}/);
});

test('the Access browse button is marked so the same picker path opens it', () => {
  assert.match(src, /browse\.className='db-native-browse';browse\.onclick=async\(\)=>\{const token=\+\+epoch;/);
});
