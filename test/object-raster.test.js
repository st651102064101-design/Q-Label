'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),Raster=require('../lib/object-raster');
const fixture=()=>({width_mm:30,height_mm:20,dpi:254,elements:[{type:'image',x_mm:5,y_mm:5,width_mm:10,height_mm:5,transparent_background:true,bitmap_width:1,bitmap_height:1,bitmap_hex:'00',border:{kind:'rectangle',margins:{top:0,left:0,bottom:0,right:0},corner:'rectangular',sides:'all',line:{widthMm:1,color:'#000000',opacity:1,compound:'single'},fill:'none'}}]});
const black=(image,x,y)=>{const bytes=Buffer.from(image.bitmap_hex,'hex');return !!(bytes[y*Math.ceil(image.bitmap_width/8)+(x>>3)]&(128>>(x&7)));};
test('headless shared canvas renders border into a real print bitmap without changing authored data',()=>{
 const template=fixture(),before=structuredClone(template),out=Raster.compileTemplate(template,{}),image=out.elements[0];assert.equal(image.bitmap_width,300);assert.equal(image.bitmap_height,200);assert.equal(black(image,50,75),true);assert.equal(black(image,100,75),false);assert.deepEqual(template,before);const {buildLabel}=require('../lib/render');assert.match(buildLabel(template,[{}]).toString(),/\^GFA,7600,7600,38,/);
});
test('headless canvas preserves actual compound gaps and rejects oversized images',()=>{
 const template=fixture();template.elements[0].border.line.compound='double';const image=Raster.compileTemplate(template,{}).elements[0];assert.equal(black(image,40,75),true);assert.equal(black(image,50,75),false);assert.equal(black(image,60,75),true);assert.throws(()=>Raster.compileTemplate({...template,width_mm:10000},{}),/limit/i);
});
test('the print border draws inside its inset instead of failing the whole raster',()=>{
 const template={...fixture(),print_border:true,border_width_mm:.5},out=Raster.compileTemplate(template,{}),image=out.elements[0];
 assert.equal(out.print_border,false,'the border is in the bitmap, so it is not drawn twice');assert.equal(image.bitmap_width,300);assert.equal(image.bitmap_height,200);
 assert.equal(black(image,17,100),true,'the border line runs 1.5 mm inside the left edge');assert.equal(black(image,5,100),false,'nothing is drawn outside the inset');assert.equal(black(image,50,75),true,'the objects are still drawn');
});
test('the printed picture places the readable text of a barcode with a font by its vertical alignment',()=>{
 // 254 dpi is 10 dots per mm: bars down to 15 mm, a readable text box of 12 mm and one text line of 12 pt (4.23 mm).
 const inkTop=align=>{
  const image=Raster.compileTemplate({width_mm:60,height_mm:40,dpi:254,elements:[{type:'barcode128',text:'12345678',x_mm:5,y_mm:5,bar_height_mm:10,module_width:3,font_family:'Arial',font_size_pt:12,hri_height_mm:4,hri_box_height_mm:12,vertical_align:align}]},{}).elements[0];
  const bytes=Buffer.from(image.bitmap_hex,'hex'),stride=Math.ceil(image.bitmap_width/8);
  for(let y=151;y<image.bitmap_height;y++)if(bytes.subarray(y*stride,(y+1)*stride).some(value=>value!==0))return y;
  return null;
 };
 const top=inkTop('top'),room=(12-12*25.4/72)*10;
 assert.ok(top>151&&top<190,'the readable text starts right under the bars (row '+top+')');
 assert.ok(Math.abs(inkTop('middle')-(top+room/2))<=1.5,'middle: row '+inkTop('middle')+' instead of '+Math.round(top+room/2));
 assert.ok(Math.abs(inkTop('bottom')-(top+room))<=1.5,'bottom: row '+inkTop('bottom')+' instead of '+Math.round(top+room));
});
test('the background of the readable text leaves the bars alone in the printed picture',()=>{
 const bars={bitmap_width:8,bitmap_height:4,bitmap_hex:'AAAAAAAA'},base={x_mm:5,y_mm:5,font_family:'Arial',font_size_pt:12};
 for(const [name,barcode] of [['linear',{type:'barcode128',text:'12345678',bar_height_mm:10,module_width:3,hri_height_mm:4,...base}],['catalog',{type:'image',width_mm:30,height_mm:10,...bars,barcode_bars:bars,bar_height_mm:10,barcode_spec:{bcid:'code128',text:'12345678',show_text:true},...base}]])for(const colours of [{text_inverse:true},{text_background:'#ffffff'}]){
  const image=Raster.compileTemplate({width_mm:60,height_mm:40,dpi:254,elements:[{...barcode,...colours}]},{}).elements[0],stride=Math.ceil(image.bitmap_width/8),row=y=>image.bitmap_hex.slice(y*stride*2,(y+1)*stride*2);
  assert.match(row(60),/[1-9A-F]/,name+': the bars are drawn');
  assert.equal(row(147),row(60),name+' '+Object.keys(colours)[0]+': the bars look the same just above the readable text as at their top');
 }
});
