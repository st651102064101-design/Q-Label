'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');

test('design preview skips PictureColor when picture_ink_preview is set',()=>{
  const preview=fs.readFileSync(require.resolve('../gui/preview.js'),'utf8');
  assert.match(preview,/picture_ink_preview!==true&&window\.PictureColor/);
});

test('draft library picture assets prefer ink preview',()=>{
  const draft=fs.readFileSync(require.resolve('../lib/btw-draft-library.js'),'utf8');
  assert.match(draft,/picture_ink_preview:\s*true/);
});
