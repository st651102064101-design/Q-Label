'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');

test('native symbology updates re-encode and live-commit barcode dimensions',()=>{
  const props=fs.readFileSync(require.resolve('../gui/object-properties.js'),'utf8');
  const encode=fs.readFileSync(require.resolve('../gui/barcode-element.js'),'utf8');
  assert.match(props,/await encodeCatalogBarcode\(draft,sampleData\(sourceCandidate\(\)\)\)/);
  assert.match(props,/requestLiveCommit\(\)/);
  assert.match(props,/encoded\.physical_width_mm&&encoded\.physical_height_mm/);
  assert.match(encode,/BWIPP\/full-catalog rasters include HRI/);
});
