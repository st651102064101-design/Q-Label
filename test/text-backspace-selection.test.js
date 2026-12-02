'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('Backspace on a selected text object removes one grapheme and keeps the remaining text',()=>{
 const source=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
 const start=source.indexOf("    if(!mod&&!e.altKey&&inEditor&&!textEntry&&editorSelection.size===1");
 const end=source.indexOf("    if (!mod && inEditor && !textEntry",start);assert.ok(start>=0&&end>start);
 for(const [value,expected] of [['Normal','Norma'],['ก้',''],['hello😀','hello']]){
  const input={value,setRangeText(replacement,a,b){this.value=this.value.slice(0,a)+replacement+this.value.slice(b);},dispatchEvent(){this.changed=true;}};
  let prevented=false;const context={mod:false,inEditor:true,textEntry:false,editorSelection:new Set([0]),editing:{elements:[{type:'text'}]},editorSel:0,e:{key:'Backspace',altKey:false,preventDefault(){prevented=true;}},focusTextProperty(){},document:{getElementById(){return input;}},Event:class{},Intl};
  vm.runInNewContext('(function(){'+source.slice(start,end)+'})()',context);
  assert.equal(input.value,expected);assert.equal(prevented,true);assert.equal(input.changed,true);
 }
});
