'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');

function loadSvgArtwork(){
  const dom=new JSDOM('<!doctype html><html><body></body></html>');
  global.window=dom.window;
  global.document=dom.window.document;
  global.DOMParser=dom.window.DOMParser;
  global.XMLSerializer=dom.window.XMLSerializer;
  delete require.cache[require.resolve('../gui/svg-artwork.js')];
  return require('../gui/svg-artwork.js');
}

test('renderMarkup nests sanitized artwork with viewBox and mm size',()=>{
  const SvgArtwork=loadSvgArtwork();
  const markup=SvgArtwork.renderMarkup(
    {svg_data:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20"><rect width="40" height="20"/><script>alert(1)</script></svg>'},
    5,6,30,12
  );
  assert.match(markup,/data-svg-artwork="true"/);
  assert.match(markup,/viewBox="0 0 40 20"/);
  assert.match(markup,/width="30"/);
  assert.match(markup,/height="12"/);
  assert.match(markup,/transform="translate\(5 6\)"/,"artwork is positioned by a translate of the nested svg");
  assert.doesNotMatch(markup,/script/i);
});

test('preview renders SVG artwork whenever svg_data is present outside print mode',()=>{
  const fs=require('node:fs');
  const path=require('node:path');
  const preview=fs.readFileSync(path.join(__dirname,'../gui/preview.js'),'utf8');
  assert.match(preview,/source_format==='svg'&&el\.svg_data&&options\?\.mode!=='print'/);
  assert.match(preview,/SvgArtwork\.renderMarkup/);
  assert.match(preview,/source_format!=='svg'&&el\.picture_ink_preview!==true&&window\.PictureColor/);
});

test('renderMarkup falls back to a data URL image when the SVG root has no element children',()=>{
  const SvgArtwork=loadSvgArtwork();
  const markup=SvgArtwork.renderMarkup({svg_data:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svg>'},1,2,8,6);
  assert.match(markup,/data-svg-artwork="true"/);
  assert.match(markup,/href="data:image\/svg\+xml/);
});
