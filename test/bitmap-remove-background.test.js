'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const LabelBitmap=require('../gui/bitmap');

test('removeBackground clears embedded color PNG so the canvas uses ink-only preview',()=>{
  const element={
    type:'image',
    transparent_background:false,
    text_background:'#fff',
    bitmap_width:2,
    bitmap_height:2,
    bitmap_hex:'8000',
    color_image_data:'data:image/png;base64,iVBORw0KGgo=',
  };
  LabelBitmap.removeBackground(element);
  assert.equal(element.transparent_background,true);
  assert.equal(element.text_background,'none');
  assert.equal(element.color_image_data,undefined);
  assert.equal(element.picture_ink_preview,true);
});
