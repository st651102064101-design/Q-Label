'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {PNG}=require('pngjs');
const {clearSurroundWhite,stripSurroundWhiteFromPngBuffer}=require('../lib/picture-surround-alpha');

test('surround white pixels become transparent while inner ink remains opaque',()=>{
  const png=new PNG({width:4,height:4});
  for(let i=0;i<png.data.length;i+=4){png.data[i]=255;png.data[i+1]=255;png.data[i+2]=255;png.data[i+3]=255;}
  png.data[(1*4+1)*4]=0;png.data[(1*4+1)*4+1]=0;png.data[(1*4+1)*4+2]=0;png.data[(1*4+1)*4+3]=255;
  clearSurroundWhite(png);
  assert.equal(png.data[0+3],0,'corner white is transparent');
  assert.equal(png.data[(1*4+1)*4+3],255,'interior ink stays opaque');
});

test('stripSurroundWhiteFromPngBuffer returns a readable PNG buffer',()=>{
  const png=new PNG({width:2,height:2});
  png.data.fill(255);
  png.data[3]=255;
  const out=stripSurroundWhiteFromPngBuffer(PNG.sync.write(png));
  const decoded=PNG.sync.read(out);
  assert.equal(decoded.data[3],0);
});
