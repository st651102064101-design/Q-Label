'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
test('the anchor is chosen from the standard SVG menu, not a native select list',()=>{
  const source=fs.readFileSync(path.join(__dirname,'../gui/object-properties-position.js'),'utf8');
  assert.match(source,/anchor\.hidden=true;anchor\.after\(anchorButton\)/,'native select is kept only as the value store');
  assert.match(source,/window\.LineMenus;if\(!LM\)return;LM\.show\(anchorButton/,'uses the shared line-menu picker');
  assert.match(source,/<svg viewBox="0 0 22 22"/,'each position is drawn as a 3 x 3 SVG grid');
});
test('database manager toolbar wraps inside the sidebar instead of clipping',()=>{
  const source=fs.readFileSync(path.join(__dirname,'../gui/database-manager.js'),'utf8');
  assert.match(source,/\.dbm-tools\{display:flex;flex-wrap:wrap;gap:4px;padding:8px\}/);
});
