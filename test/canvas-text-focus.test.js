'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');

test('renderer exposes text focus fallback and relaxed placement points',()=>{
  const source=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
  assert.match(source,/function focusTextScreenBounds/);
  assert.match(source,/function placementPointFromEvent/);
  assert.match(source,/requestAnimationFrame\(\(\)=>focusTextProperty\(focusIndex,true,null,null,null,null,initialInsertionHistoryDepth\)\)/);
});
