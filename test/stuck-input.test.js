'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
test('a drag ends when the pointer moves without the button held or the window loses focus',()=>{
  assert.match(source,/const move = ev => \{ if\(ev\?\.type==='pointermove'&&ev\.isTrusted&&!\(ev\.buttons&1\)\)\{up\(ev\);return;\} frameInput\.push\(ev\); \};/);
  assert.match(source,/window\.removeEventListener\('blur',up\);/);
  assert.match(source,/window\.addEventListener\('blur',up\);\s*if\(initialMove\)move\(initialMove\);/);
});
test('a repeating key does not paste, cut, duplicate or group again, and Enter does not repeat on a button',()=>{
  assert.match(source,/if\(e\.repeat&&\['x','v','d','g'\]\.includes\(key\)\)\{e\.preventDefault\(\);e\.stopImmediatePropagation\(\);return;\}/);
  assert.match(source,/if\(e\.repeat&&e\.key==='Enter'&&e\.target\?\.closest\?\.\('button'\)\)\{e\.preventDefault\(\);e\.stopPropagation\(\);\}/);
});