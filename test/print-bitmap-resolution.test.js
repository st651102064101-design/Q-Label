'use strict';
// Barcodes from "Choose a barcode" and pictures are bitmaps. The editor may draw them small to stay fast; what leaves
// the program (print, driver print, PDF, exported image) must keep the printer's dots and the data of its own record.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');

// The canvas stub writes the ink it received into the data URL, so a test can read back exactly what was drawn.
function previewWindow(){
  const w=new JSDOM('<body></body>',{runScripts:'outside-only'}).window;
  w.HTMLCanvasElement.prototype.getContext=function(){const canvas=this;canvas.ink||=[];return {measureText:text=>({width:String(text).length*5,actualBoundingBoxDescent:2}),fillRect:(...run)=>canvas.ink.push(run),fillStyle:'#000'};};
  w.HTMLCanvasElement.prototype.toDataURL=function(){return 'data:image/png;base64,'+Buffer.from(JSON.stringify({width:this.width,height:this.height,ink:this.ink})).toString('base64');};
  w.ObjectData=require('../gui/object-data');w.Barcode=require('../gui/barcode');w.LabelBitmap=require('../gui/bitmap');Object.assign(w,require('../gui/barcode-element'));
  w.eval(fs.readFileSync(require.resolve('../gui/preview'),'utf8'));return w;
}
function drawn(w,template,data,extras){
  const svg=w.LabelPreview.renderPreviewSVG(template,data,null,{},extras),image=new w.DOMParser().parseFromString(svg,'image/svg+xml').querySelector('[data-label-element="0"] image');
  assert.ok(image,'the bitmap is drawn as one image');
  return JSON.parse(Buffer.from(image.getAttribute('href').split(',')[1],'base64'));
}
// 240 one-dot columns, black and white in turn, 30 mm wide: exactly the dots of a 203 dpi printer.
const stripes=(first='aa')=>({bitmap_width:240,bitmap_height:4,bitmap_hex:first.repeat(30*4)});
const label=element=>({width_mm:50,height_mm:30,dpi:203,elements:[{id:'b',type:'image',x_mm:2,y_mm:2,width_mm:30,height_mm:.5,...stripes(),...element}]});
const barcode={barcode_spec:{bcid:'code128',text:'12345678',show_text:false}},onScreen={designSheet:true,editorPlaceholders:true},printed={mode:'print',designSheet:true,paperPage:true};

for(const [name,element] of [['barcode',barcode],['picture',{}]])test(`a printed ${name} keeps every dot of the printer`,()=>{
  const picture=drawn(previewWindow(),label(element),{},printed);
  assert.equal(picture.width,240);
  assert.equal(picture.ink.filter(run=>run[1]===0).length,120,'all 120 one-dot lines are still separate');
});

test('an exported image uses the resolution of the export',()=>{
  const viewport={x:0,y:0,w:50,h:30},picture=drawn(previewWindow(),label(barcode),{},{designSheet:true,exportViewport:viewport,exportDpi:406});
  assert.equal(picture.width,480);
});

test('the editor still draws a barcode at screen resolution',()=>{
  assert.equal(drawn(previewWindow(),label(barcode),{},onScreen).width,Math.round(30*96/25.4));
});

for(const [name,extras] of [['print',printed],['editor',onScreen]])test(`each record gets its own barcode picture: ${name}`,()=>{
  const w=previewWindow(),template=label({...barcode,dataSourceRefs:['s']}),record=first=>({'$qlabel.sources':{objects:{b:{text:'x',artwork:stripes(first)}}}});
  const one=drawn(w,template,record('f0'),extras),two=drawn(w,template,record('cc'),extras);
  assert.notDeepEqual(two.ink,one.ink,'the second record must not reuse the picture of the first');
});

test('the page for the printer driver and the PDF keeps every dot of the printer',()=>{
  assert.equal(drawn(previewWindow(),label(barcode),{},{paperPage:true,designSheet:true}).width,240);
});

test('a page thumbnail is drawn at screen resolution',()=>{
  assert.equal(drawn(previewWindow(),label(barcode),{},{designSheet:true,templateThumbnail:true}).width,Math.round(30*96/25.4));
});

test('a picture beyond the bitmap limit is drawn with the most dots that fit',()=>{
  const sheet={width_mm:210,height_mm:297,dpi:600,elements:[{id:'b',type:'image',x_mm:0,y_mm:0,width_mm:210,height_mm:297,bitmap_width:8,bitmap_height:1,bitmap_hex:'f0'}]};
  const picture=drawn(previewWindow(),sheet,{},{paperPage:true,designSheet:true});
  assert.ok(picture.width*picture.height<=16e6,'the bitmap stays below the limit');
  assert.ok(picture.width>210*300/25.4,'and keeps more than 300 dpi, not the 96 dpi of the screen');
});

// Labels with a field in a barcode are drawn before the value is encoded, and labels that are filled in at print time have no value at all.
const fieldBarcode={...barcode,barcode_spec:{...barcode.barcode_spec,text:'{{sscc}}'},dataSourceRefs:['s']},sources=(object,diagnostics=[])=>({'$qlabel.sources':{objects:object?{b:object}:{},diagnostics}});
test('the design view and the page thumbnails keep the bars of the design while a barcode has no value',()=>{
  for(const extras of [onScreen,{designSheet:true,templateThumbnail:true}])for(const data of [{},sources({text:''})]){
    const w=previewWindow(),kept=drawn(w,label(fieldBarcode),data,extras),design=drawn(w,label(barcode),{},extras);assert.ok(design.ink.length);assert.deepEqual(kept.ink,design.ink);
  }
});
test('a barcode without a prepared value leaves an empty place of its own size, never the bars of the design',()=>{
  const place=(w,data,extras)=>{const svg=new w.DOMParser().parseFromString(w.LabelPreview.renderPreviewSVG(label(fieldBarcode),data,null,{},extras),'image/svg+xml').querySelector('[data-label-element="0"]'),back=svg.querySelector('[data-barcode-background]');
    return {ink:[...svg.querySelectorAll('image')].flatMap(image=>JSON.parse(Buffer.from(image.getAttribute('href').split(',')[1],'base64')).ink).length,width:Math.round(Number(back.getAttribute('width'))),height:Math.round(Number(back.getAttribute('height'))*10)/10};};
  for(const extras of [{designSheet:true},{paperPage:true,designSheet:true}])assert.deepEqual(place(previewWindow(),{},extras),{ink:0,width:30,height:.5});
  const wrong=place(previewWindow(),sources(null,[{objectId:'b',severity:'error',message:'wrong check digit'}]),onScreen);assert.equal(wrong.ink,0,'a value that cannot be encoded does not look like a finished barcode');assert.ok(wrong.height<1);
});

test('page thumbnails take a barcode that was drawn before instead of making its picture again',()=>{
  const w=previewWindow();let pictures=0;const make=w.HTMLCanvasElement.prototype.toDataURL;w.HTMLCanvasElement.prototype.toDataURL=function(){pictures++;return make.call(this);};
  const draw=extras=>w.LabelPreview.renderPreviewSVG(label(barcode),{},null,{},extras);
  for(let n=0;n<3;n++)draw({designSheet:true,templateThumbnail:true});assert.equal(pictures,1);
  draw(onScreen);assert.equal(pictures,1,'the design view shows the same dots');
  for(let n=0;n<2;n++)draw(printed);assert.equal(pictures,3,'what is printed is always drawn anew');
});
test('a large picture is written into the canvas in one step',()=>{
  const w=previewWindow(),writes=[];let runs=0;
  w.HTMLCanvasElement.prototype.getContext=function(){const canvas=this;return {measureText:()=>({width:5}),fillStyle:'#000',fillRect(x,y,width,height){if(width>1||x||y)runs++;canvas.inked=true;},
    getImageData:()=>({data:Uint8ClampedArray.of(0,0,0,255)}),createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}),putImageData(image){canvas.image=image;writes.push(image);}};};
  w.HTMLCanvasElement.prototype.toDataURL=()=>'data:image/png;base64,AA==';
  w.LabelPreview.renderPreviewSVG(label(barcode),{},null,{},printed);
  assert.equal(runs,0);assert.equal(writes.length,1);const {width,height,data}=writes[0],dots=new Uint32Array(data.buffer);assert.deepEqual([width,height],[240,4]);
  assert.deepEqual([...data.slice(0,8)],[0,0,0,255,0,0,0,0],'a black dot, then an empty one');assert.equal(dots.filter(Boolean).length,120*4);
});
