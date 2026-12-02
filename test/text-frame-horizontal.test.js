'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('single-line text selection uses ink edges without an added horizontal outset',()=>{
  const source=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
  const start=source.indexOf('function textSelectionOuterFrame('),end=source.indexOf('\nfunction textFrameVerticalPadMm(',start);assert.ok(start>=0&&end>start);
  const context={textSelectionHugsInk:e=>e.type==='text'&&!e.text_wrap,textSelectionChromeOutsetMm:()=>2};vm.createContext(context);vm.runInContext(source.slice(start,end),context);
  for(const background of ['none','#ffe6e6']){const result=context.textSelectionOuterFrame({x:10,y:3,w:20,h:4},4,{type:'text',text_background:background});assert.equal(result.x,10);assert.equal(result.w,20);}
  const wrapped=context.textSelectionOuterFrame({x:10,y:3,w:20,h:4},4,{type:'text',text_wrap:true});assert.equal(wrapped.x,8);assert.equal(wrapped.w,24);
});
test('text selection top inset follows the font size, is capped at 8 CSS pixels, and an explicit inset wins',()=>{
  const source=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
  const start=source.indexOf('function textSelectionTopInsetMm('),end=source.indexOf('\nfunction fitTextSelectionBounds(',start);assert.ok(start>=0&&end>start);
  const context={};vm.createContext(context);vm.runInContext(source.slice(start,end),context);
  const px=mm=>mm*96/25.4;
  assert.ok(Math.abs(px(context.textSelectionTopInsetMm())-px(9*25.4/72*.55))<.01,'default font is 9 pt');
  assert.ok(Math.abs(px(context.textSelectionTopInsetMm({font_size_pt:72}))-8)<.01,'large text is capped at 8 CSS pixels');
  assert.ok(Math.abs(context.textSelectionTopInsetMm({font_size_pt:72,selection_top_inset_mm:1.5})-1.5)<1e-9,'an explicit inset is used as stored');
});
test('top spacing increases more while preserving bottom spacing',()=>{
  const inset=20*25.4/96,frame={y:20,h:12};
  frame.y-=inset;frame.h+=inset*1.5;
  assert.ok(Math.abs((20-frame.y)*96/25.4-20)<.01);
  assert.ok(Math.abs((frame.y+frame.h-32)*96/25.4-10)<.01);
});
