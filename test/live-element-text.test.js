'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const source=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
function slice(startMarker,endMarker){
 const start=source.indexOf(startMarker),end=source.indexOf(endMarker,start+startMarker.length);
 assert.ok(start>=0&&end>start,`${startMarker} is in renderer.js`);
 return source.slice(start,end);
}
function liveElementText(){
 const calls=[];
 const context=vm.createContext({editing:{id:'doc'},sampleData:template=>{calls.push(template);return {sampleFor:template.id};},window:{ObjectData:{resolve:(element,data)=>`${element.text}|${data.sampleFor||data.shared}`}}});
 vm.runInContext(slice('function liveElementText(','\nfunction barcodeModuleCount'),context);
 return {run:context.liveElementText,calls};
}

test('live element text resolves the document when it is given no data',()=>{
 const {run,calls}=liveElementText();
 assert.equal(run({text:'A'}),'A|doc');assert.equal(calls.length,1);
});
test('live element text uses the data it is given instead of resolving every source again',()=>{
 const {run,calls}=liveElementText();
 for(let i=0;i<50;i++)assert.equal(run({text:'A'},{shared:'one pass'}),'A|one pass');
 assert.equal(calls.length,0,'a redraw resolves the document once, not once per object');
});
test('the editor redraw hands its single resolution to every per-object text lookup',()=>{
 const draw=slice('function drawEditorCanvas() {','\nfunction liveElementText(');
 assert.doesNotMatch(draw,/liveElementText\(element\)/,'a redraw must not resolve the document again for each object');
 assert.match(draw,/liveElementText\(element,data\)/);
 assert.match(draw,/fitTextSelectionBounds\(box,element,placed,data\)/);
 const fit=slice('function fitTextSelectionBounds(','\nfunction ');
 assert.doesNotMatch(fit,/liveElementText\(element\)/,'selection fitting reuses the data of its caller');
 assert.match(fit,/liveElementText\(element,data\)/);
});
