'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom'),api=require('../gui/barcode-hri-resize');
test('live barcode painting uses current model and replaces stale transform before release',()=>{
 const dom=new JSDOM('<svg xmlns="http://www.w3.org/2000/svg"><g id="host" transform="scale(2)"><text>old</text></g></svg>'),host=dom.window.document.getElementById('host');let rendered;
 const preview={renderPreviewSVG(template){rendered=template;return '<svg><g data-label-element="0"><g transform="rotate(30)"><rect width="42" height="18"/><text>1234</text></g></g></svg>';},computeBoxes(template){return [{x:2,y:3,w:template.elements[0].width_mm,h:18}];}};
 const box=api.renderLive(host,{type:'barcode128',width_mm:42},{dpi:203,elements:[{width_mm:1}]},{},{},preview);
 assert.equal(rendered.elements[0].width_mm,42);assert.equal(host.hasAttribute('transform'),false);assert.equal(host.querySelector('rect').getAttribute('width'),'42');assert.equal(host.querySelector('text').textContent,'1234');assert.equal(box.w,42);assert.ok(host.querySelector('[transform="rotate(30)"]'));dom.window.close();
});
// Runs the real drag code of the editor on a barcode of 12 mm bars, 6.6 mm text and 100 modules (25 mm wide at 2 dots).
function dragBarcode(type,moves){
 const fs=require('node:fs'),vm=require('node:vm'),dom=new JSDOM('<div id="previewFrame"><svg xmlns="http://www.w3.org/2000/svg"><g data-label-element="0"></g><g data-editor-overlay="0"></g></svg></div>'),w=dom.window,svg=w.document.querySelector('svg');
 const element={type,text:'12345678',x_mm:10,y_mm:10,bar_height_mm:12,module_width:2,show_text:true},textMm=6.6,mm=25.4/203;
 const boxes=t=>t.elements.map((e,index)=>({index,type:e.type,x:e.x_mm,y:e.y_mm,w:100*e.module_width*mm,h:e.bar_height_mm+textMm}));
 svg._editorBoxes=boxes({elements:[element]});svg.getScreenCTM=()=>null;
 w.EditHistory=require('../gui/edit-history');w.GestureGeometry=require('../gui/gesture-geometry');w.TransformHistory=require('../gui/transform-history').create();
 w.SvgSelectionHandles={counterScaleResizeControls(){},preserveResizeStrokes(){},restoreResizeControlTransforms(){},restoreResizeStrokes(){}};
 w.FrameInput={create:apply=>({push:apply,flush:event=>{if(event)apply(event);}})};
 w.ObjectDistanceGuides={bounds:b=>({left:b.x,top:b.y,right:b.x+b.w,bottom:b.y+b.h}),nearest:()=>null,draw(){}};
 w.LabelPreview={computeBoxes:boxes,renderElement:()=>''};
 const none=()=>{},context={window:w,document:w.document,el:id=>w.document.getElementById(id),structuredClone,performance,setTimeout,clearTimeout,editing:{dpi:203,width_mm:200,height_mm:200,elements:[element]},editorGrid:{snap:false},editorSelection:new Set([0]),editorSel:0,undoStack:[],redoStack:[],previewPan:{x:0,y:0},liveOverlay:()=>svg,clientToMm:e=>({x:e.clientX,y:e.clientY}),selectionVisualBounds:b=>b,designPaperBounds:()=>({x:0,y:0,width:200,height:200,minX:0,minY:0}),sampleData:()=>({}),renderEditorElements:none,drawEditorCanvas:none,touchEditor:none,updateUndoButtons:none,flushPendingGestureRevision:none,elementHandlesSVG:()=>'',objectOverflowsPaperShape:()=>false,pendingCanvasResizeCaret:null,activeObjectGesture:false,deferredGestureDraw:false,pendingGestureRevision:null,qrCache:{},snapEditorValue:v=>v,barcodeModuleCount:()=>100};
 const source=fs.readFileSync(require.resolve('../gui/renderer'),'utf8'),run=(from,to)=>{const start=source.indexOf(from),end=source.indexOf(to,start);assert.ok(start>=0&&end>start,from);vm.runInContext(source.slice(start,end),context);};
 vm.createContext(context);run('function boxFromAnchor(','// Restituisce');run('function startDrag(','let statusBadgeTimer;');
 const box=svg._editorBoxes[0],corner=([dw,dh])=>[box.x+box.w+dw,box.y+box.h+dh],pointer=(name,at)=>{const [clientX,clientY]=corner(at);return new w.MouseEvent(name,{clientX,clientY,button:0,buttons:1});};
 context.startDrag(pointer('pointerdown',[0,0]),0,'resize','se');
 const sizes=moves.map(at=>{w.dispatchEvent(pointer('pointermove',at));return [element.bar_height_mm,element.module_width];});
 w.dispatchEvent(pointer('pointerup',moves.at(-1)));dom.window.close();return {sizes,released:[element.bar_height_mm,element.module_width]};
}
test('every mouse move of a corner drag starts from the size at pointerdown, so the barcode keeps the size the user draws',()=>{
 for(const type of ['barcode128','code39','code93','ean13']){
  const shrink=dragBarcode(type,[[-1.01,-1.05],[-2.51,-2.05],[-5.01,-4.05],[-5.01,-4.05]]);
  assert.deepEqual(shrink.sizes,[[11,2],[10,1.8],[8,1.6],[8,1.6]],type+' follows the pointer while it shrinks');
  assert.deepEqual(shrink.released,[8,1.6],type+' keeps that size on release');
  const grow=dragBarcode(type,[[2.49,3.95],[9.99,9.95],[9.99,9.95]]);
  assert.deepEqual(grow.sizes,[[16,2.2],[22,2.8],[22,2.8]],type+' follows the pointer while it grows');
  assert.deepEqual(grow.released,[22,2.8],type+' keeps that size on release');
  assert.deepEqual(dragBarcode(type,[[9.99,9.95],[0,0]]).released,[12,2],type+' is as before when the pointer returns to where it started');
 }
});
