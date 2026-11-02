'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const src=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
const body=src.match(/function editorHitRasterTemplate\(template\)\{[\s\S]*?\n\}/);
test('busy draft documents rasterize text hits at screen resolution',()=>{
  assert.ok(body,'editor hit raster helper is present');
  const fn=vm.runInNewContext(body[0]+'\neditorHitRasterTemplate');
  const many={dpi:600,elements:Array.from({length:20},()=>({type:'text'}))};
  assert.equal(fn(many).dpi,96);
  assert.equal(fn({dpi:600,elements:[{type:'text'}]}).dpi,600);
  const small={dpi:96,elements:many.elements};
  assert.equal(fn(small),small);
});
