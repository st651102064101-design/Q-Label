'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const computeSvgImportSize=require('../gui/svg-import-size');

test('small SVG intrinsic dimensions keep their authored physical size',()=>{
  const size=computeSvgImportSize(16,16,100,50);
  assert.ok(Math.abs(size.width_mm-16*25.4/96)<0.00005);
  assert.ok(Math.abs(size.height_mm-16*25.4/96)<0.00005);
});

test('large SVG dimensions cap at 30 mm and stay inside the label',()=>{
  assert.deepEqual(computeSvgImportSize(2000,1000,100,60),{width_mm:30,height_mm:15});
  assert.deepEqual(computeSvgImportSize(2000,1000,20,10),{width_mm:20,height_mm:10});
});

test('invalid SVG dimensions return no suggested size',()=>{
  assert.equal(computeSvgImportSize(0,24,100,50),null);
});
