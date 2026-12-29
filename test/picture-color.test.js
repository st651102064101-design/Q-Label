'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const Color=require('../gui/picture-color');

test('imported picture color data survives canvas capture and document JSON round trip',()=>{
  const image={type:'image',bitmap_width:1,bitmap_height:1,bitmap_hex:'80'};
  const canvas={toDataURL:mime=>{assert.equal(mime,'image/png');return 'data:image/png;base64,iVBORw0KGgo=';}};
  assert.equal(Color.capture(image,canvas),image);
  assert.equal(JSON.parse(JSON.stringify(image)).color_image_data,'data:image/png;base64,iVBORw0KGgo=');
});

test('design preview shows the original color image while print preview keeps monochrome bitmap',()=>{
  const dom=new JSDOM('',{runScripts:'outside-only'}),w=dom.window;
  w.ObjectData=require('../gui/object-data');
  w.LabelBitmap=require('../gui/bitmap');
  w.PictureColor=Color;
  w.eval(fs.readFileSync(require.resolve('../gui/preview'),'utf8'));
  const template={width_mm:20,height_mm:10,dpi:203,elements:[{type:'image',x_mm:2,y_mm:2,width_mm:8,height_mm:5,bitmap_width:8,bitmap_height:1,bitmap_hex:'80',color_image_data:'data:image/png;base64,iVBORw0KGgo='}]};
  const design=w.LabelPreview.renderPreviewSVG(template,{},[0],{});
  assert.match(design,/<image[^>]*data-color-picture="true"[^>]*href="data:image\/png;base64,iVBORw0KGgo="/);
  assert.doesNotMatch(design,/<rect x="2[^"]*fill="#000"/,'design preview uses the colored source instead of the monochrome print mask');
  const printed=w.LabelPreview.renderPreviewSVG(template,{},[0],{}, {mode:'print'});
  assert.doesNotMatch(printed,/data-color-picture/);
  assert.match(printed,/<rect[^>]*fill="#000"/,'print preview retains the monochrome bitmap');
  dom.window.close();
});

test('the design page paints the same ground behind a picture as the printed label',t=>{
  const dom=new JSDOM('',{runScripts:'outside-only'}),w=dom.window;t.after(()=>w.close());
  // The page draws ink in the resolution of the picture on a canvas of its own (v0.1632), so the module runs inside the page.
  w.HTMLCanvasElement.prototype.getContext=()=>({createImageData:(width,height)=>({data:new Uint8ClampedArray(width*height*4)}),putImageData(){}});
  w.HTMLCanvasElement.prototype.toDataURL=()=>'data:image/png;base64,iVBORw0KGgo=';
  w.ObjectData=require('../gui/object-data');w.LabelBitmap=require('../gui/bitmap');
  for(const file of ['../gui/svg-artwork','../gui/picture-color','../gui/preview'])w.eval(fs.readFileSync(require.resolve(file),'utf8'));
  const mono={type:'image',x_mm:2,y_mm:2,width_mm:8,height_mm:5,bitmap_width:8,bitmap_height:1,bitmap_hex:'80'};
  const color={...mono,color_image_data:'data:image/png;base64,iVBORw0KGgo='};
  const vector={...mono,source_format:'svg',svg_data:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 5"><path d="M0 0h1v5h-1z"/></svg>'};
  const off={transparent_background:false,text_background:'#fff'},on={transparent_background:true,text_background:'none'};
  const draw=(element,mode)=>{
    const svg=w.LabelPreview.renderPreviewSVG({width_mm:20,height_mm:10,dpi:203,elements:[element]},{},[0],{},{mode});
    const object=new w.DOMParser().parseFromString(svg,'image/svg+xml').querySelector('[data-label-element="0"]');
    return {ground:object.querySelector('[data-barcode-background]'),art:object.querySelector('[data-color-picture],[data-svg-artwork]')};
  };
  const ground=node=>node?String(node.getAttribute('fill')).replace(/^#fff$/i,'#ffffff'):'none';
  for(const [name,element,fill] of [
    ['black and white picture on white',{...mono,text_background:'#ffffff'},'#ffffff'],
    ['old file that only stores the switch',{...mono,transparent_background:false},'#ffffff'],
    ['black and white picture, Transparent background off',{...mono,...off},'#ffffff'],
    ['picture with its original pixels, Transparent background off',{...color,...off},'#ffffff'],
    ['SVG picture, Transparent background off',{...vector,...off},'#ffffff'],
    ['picture after Remove background',{...mono,...on,picture_ink_preview:true},'none'],
    ['new picture from a file',{...color,...on},'none'],
    ['new SVG picture',{...vector,...on},'none'],
    ['picture without a setting',mono,'none'],
  ]){
    const design=draw(element,'design'),print=draw(element,'print');
    assert.ok(design.art,name+': the design page shows the smooth picture, not the print raster');
    assert.equal(print.art,null,name+': the label prints the black and white raster');
    assert.equal(ground(print.ground),fill,name+': printed ground');
    assert.equal(ground(design.ground),fill,name+': ground on the design page');
    if(fill==='none')continue;
    assert.deepEqual(['x','y','width','height'].map(key=>Number(design.ground.getAttribute(key))),[2,2,8,5],name+': the ground covers the picture');
    assert.ok(design.ground.compareDocumentPosition(design.art)&w.Node.DOCUMENT_POSITION_FOLLOWING,name+': the picture lies on its ground');
  }
});

test('page background uses its color source on design pages and stays monochrome in print preview',()=>{
  const dom=new JSDOM('',{runScripts:'outside-only'}),w=dom.window;
  w.ObjectData=require('../gui/object-data');w.LabelBitmap=require('../gui/bitmap');w.PictureColor=Color;
  w.eval(fs.readFileSync(require.resolve('../gui/preview'),'utf8'));
  const template={width_mm:20,height_mm:10,dpi:203,background:{bitmap_width:8,bitmap_height:1,bitmap_hex:'80',color_image_data:'data:image/png;base64,iVBORw0KGgo='},elements:[]};
  assert.match(w.LabelPreview.renderPreviewSVG(template,{},[],{}),/data-color-picture="true"/);
  assert.doesNotMatch(w.LabelPreview.renderPreviewSVG(template,{},[],{}, {mode:'print'}),/data-color-picture/);
  dom.window.close();
});

test('Zebra output still reads the monochrome bitmap rather than embedded color data',()=>{
  const {buildZpl}=require('../lib/zpl');
  const template={width_mm:20,height_mm:10,dpi:203,elements:[{type:'image',x_mm:2,y_mm:2,width_mm:8,height_mm:5,bitmap_width:8,bitmap_height:1,bitmap_hex:'80',color_image_data:'data:image/png;base64,iVBORw0KGgo='}]};
  const zpl=buildZpl(template,[{}]).toString();
  assert.match(zpl,/\^GFA,/);
  assert.doesNotMatch(zpl,/data:image\/png;base64/);
});

test('color capture rejects a canvas that cannot provide a PNG data URL',()=>{
  assert.throws(()=>Color.capture({type:'image'},{toDataURL:()=> 'data:image/svg+xml,<svg/>'}),/PNG/);
});
