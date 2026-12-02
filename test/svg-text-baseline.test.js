'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

function baselineFunction(){
 const source=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
 const start=source.indexOf('function svgTextAlphabeticBaseline('),end=source.indexOf('\nlet textInkMeasureContext',start);
 assert.ok(start>=0&&end>start,'svgTextAlphabeticBaseline is in renderer.js');
 const context=vm.createContext({parseFloat});
 vm.runInContext(source.slice(start,end),context);
 return context.svgTextAlphabeticBaseline;
}
function fakeText({chars,x='5',y='2'}){
 const probe={removeAttribute(){},style:{visibility:'',setProperty(){}},getBBox:()=>({x:0,y:1,width:10,height:4}),remove(){}};
 return {
  getBBox:()=>({x:0,y:3,width:chars?10:0,height:chars?4:0}),
  cloneNode:()=>probe,
  parentNode:{append(){}},
  getNumberOfChars:()=>chars,
  getStartPositionOfChar(index){if(index>=chars)throw new Error(`The charnum provided (${index}) is greater than or equal to the maximum bound (${chars}).`);return {x:7,y:0};},
  getAttribute:name=>({x,y})[name]??null
 };
}

test('the baseline of text with glyphs starts at its first glyph',()=>{
 const baseline=baselineFunction()(fakeText({chars:4}));
 assert.equal(baseline.x,7);
 assert.ok(Number.isFinite(baseline.y));
});
test('an empty or collapsed text node does not stop text editing',()=>{
 const baseline=baselineFunction()(fakeText({chars:0}));
 assert.equal(baseline.x,5,'an empty text starts at its x position');
 assert.ok(Number.isFinite(baseline.y));
});
