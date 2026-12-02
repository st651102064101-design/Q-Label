'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function preview(){const measure={measureText:t=>({width:String(t).length*8})},window={TextMeasure:{context:()=>measure,width:(_f,t)=>String(t).length*8,graphemes:t=>Array.from(t)},ObjectData:{resolve:e=>e.text}};const context={window,ObjectData:window.ObjectData,document:{createElement:()=>({getContext:()=>measure})},Intl};vm.runInNewContext(fs.readFileSync(require.resolve('../gui/preview'),'utf8'),context);return window.LabelPreview;}
test('native text uses original font baseline and measured line height for SVG and selection',()=>{
 const api=preview(),el={type:'text',text:'UID',font_family:'Arial',font_size_pt:12,x_mm:60.7314,y_mm:12.065,native_text_layout:{reference_point:'Center',ascent_em:1854/2048,line_height_em:4.7498/(12*25.4/72)}};
 const box=api.computeBoxes({elements:[el]},{} )[0],w=24*25.4/96;
 assert.ok(Math.abs(box.x-(60.7314-w/2))<1e-9);assert.ok(Math.abs(box.y-(12.065-4.7498/2))<1e-9);assert.ok(Math.abs(box.h-4.7498)<1e-9);
 const svg=api.renderElement(el,203,{},{});assert.match(svg,/dominant-baseline="alphabetic"/);assert.ok(svg.includes('font-family="Arial"'));
});
test('native text anchor tracks edited content width without changing original position',()=>{
 const api=preview(),el={type:'text',text:'ABC',font_family:'Arial',font_size_pt:12,x_mm:40,y_mm:30,native_text_layout:{reference_point:'TopCenter',ascent_em:.9,line_height_em:1.12}};
 const a=api.computeBoxes({elements:[el]},{} )[0];el.text='ABCDEF';const b=api.computeBoxes({elements:[el]},{} )[0];
 assert.ok(Math.abs((a.x+a.w/2)-40)<1e-9);assert.ok(Math.abs((b.x+b.w/2)-40)<1e-9);assert.equal(b.y,30);assert.ok(b.w>a.w);
});
test('single-line text with Auto Fit shrinks to stay inside its text box width',()=>{
 const api=preview(),el={type:'text',text:'DANGER',font_family:'Arial',font_size_pt:48,bold:true,x_mm:0,y_mm:0,text_wrap:false,text_auto_fit:true,text_box_width_mm:8,text_box_height_mm:12,width_mm:8,height_mm:12};
 const svg=api.renderElement(el,203,{},{}),size=Number((svg.match(/font-size="([^"]+)"/)||[])[1]);
 assert.ok(size>0);
 const natural=48*25.4/72;
 assert.ok(size<natural-0.01,'oversized headline text must scale down to the box');
 assert.match(svg,/>DANGER<\/text>/);
});

test('native paragraph auto-fit keeps an unbreakable word on one line',()=>{
 const api=preview(),el={type:'text',text:'ABCDEFGHIJKLMNOPQRSTUVWXYZ',font_family:'Arial',font_size_pt:12,x_mm:0,y_mm:0,text_wrap:true,text_auto_fit:true,text_box_width_mm:20,text_box_height_mm:8.9662,native_text_layout:{reference_point:'TopLeft',ascent_em:1854/2048,line_height_em:4.7498/(12*25.4/72)}};
 const svg=api.renderElement(el,96,{},{});assert.equal((svg.match(/<text /g)||[]).length,1);assert.match(svg,/>ABCDEFGHIJKLMNOPQRSTUVWXYZ<\/text>/);
});


test('wrapped text without an explicit font renders multiple lines and has a wrapped selection box',()=>{
 const api=preview(),el={type:'text',text:'alpha beta gamma delta',height_mm:4.5,width_mm:4.5,text_wrap:true,text_box_width_mm:12};
 const svg=api.renderElement(el,203,{},{}), box=api.computeBoxes({elements:[el]}, {})[0];
 assert.ok((svg.match(/<text /g)||[]).length>1,'wrapped text must render several lines');
 assert.equal(box.w,12); assert.ok(box.h>4);
});

test('wrapped text uses a Zebra field block while normal text remains a single field',()=>{
 const {renderLabelBody}=require('../lib/zpl');
 const text={type:'text',x_mm:1,y_mm:1,text:'alpha beta gamma delta',height_mm:3,width_mm:3,text_wrap:true,text_box_width_mm:12};
 const template={dpi:203,width_mm:100,height_mm:40,elements:[text]};
 assert.match(renderLabelBody(template,{}),/\^FB96,\d+,/);
 assert.doesNotMatch(renderLabelBody({...template,elements:[{...text,text_wrap:false}]},{}),/\^FB/);
});

test('wrapped text breaks between words before splitting a word',()=>{
 const api=preview(),el={type:'text',text:'one two three',height_mm:4.5,text_wrap:true,text_box_width_mm:11};
 const svg=api.renderElement(el,203,{},{});
 const lines=[...svg.matchAll(/<text\b[^>]*>(.*?)<\/text>/g)].map(m=>m[1]);
 assert.deepEqual(lines,['one','two','three']);
});
test('wrapped text draws the box shown in the tool preview',()=>{
 const api=preview(),svg=api.renderElement({type:'text',text:'Sample Text',font_family:'Arial',text_wrap:true,text_box_width_mm:36,text_box_border:true},203,{},{});
 assert.match(svg,/data-text-box="true"/);assert.match(svg,/Sample Text/);
});
test('transformed text places every character on the effect',()=>{
 const api=preview(),svg=api.renderElement({type:'text',text:'AaBbCc',font_family:'Arial',text_effect:'Arch up',text_box_width_mm:28,text_box_height_mm:14},203,{},{});
 assert.equal((svg.match(/<text /g)||[]).length,6);assert.match(svg,/rotate\(/);
});
test('circle text uses the same ellipse and letter size as the menu tile',()=>{
 const api=preview(),w=92,h=46,svg=api.renderElement({type:'text',text:'AaBbCc',font_family:'Times New Roman',text_effect:'Circle',text_box_width_mm:w,text_box_height_mm:h,text_box_border:true},203,{},{});
 const placed=[...svg.matchAll(/translate\(([-0-9.]+) ([-0-9.]+)\) rotate\(([-0-9.]+)\)/g)].map(m=>m.slice(1).map(Number));
 assert.equal(placed.length,6);
 placed.forEach((p,index)=>{const ang=-Math.PI/2+((index+.5)/6)*Math.PI*2;assert.ok(Math.abs(p[0]-(w/2+Math.cos(ang)*32))<0.02);assert.ok(Math.abs(p[1]-(h/2+Math.sin(ang)*15))<0.02);assert.ok(Math.abs(p[2]-(ang*180/Math.PI+90))<0.02);});
 assert.match(svg,/font-size="7"/);
});
test('html markup draws bold text inside the wrap box',()=>{
 const api=preview(),svg=api.renderElement({type:'text',text:'Sample <b>Text</b>',font_family:'Arial',text_markup:'html',text_wrap:true,text_box_width_mm:36,text_box_border:true},203,{},{});
 assert.match(svg,/font-weight="700"/);assert.match(svg,/>T<\/text>/);
});
test('the text box frame of a tool preset is a design aid and is not drawn in preview, export or print pages',()=>{
 const api=preview(),el={type:'text',text:'AaBbCc',font_family:'Times New Roman',text_effect:'Arch up',text_box_width_mm:28,text_box_height_mm:14,text_box_border:true,x_mm:2,y_mm:2};
 assert.match(api.renderElement(el,203,{},{}),/data-text-box="true"/,'the tool tile preview still shows the frame');
 for(const extras of [{paperPage:true,designSheet:true},{mode:'print',paperPage:true,designSheet:true}]){
  const page=api.renderPreviewSVG({width_mm:50,height_mm:30,dpi:203,elements:[el]},{},null,{},extras);
  assert.doesNotMatch(page,/data-text-box/,'the placed object has no light-green frame on the page');
  assert.equal((page.match(/<text /g)||[]).length,6,'the glyphs are still drawn');
 }
});
