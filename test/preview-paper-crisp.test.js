'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');

test('preview pane avoids ruler backdrop blur and gives the paper a crisp edge',()=>{
  const html=fs.readFileSync(require.resolve('../gui/index.html'),'utf8');
  assert.doesNotMatch(html,/#previewRuler[^}]*backdrop-filter/);
  assert.match(html,/\.preview-pane \.canvaswrap>svg\{[^}]*box-shadow:none/);
  assert.doesNotMatch(fs.readFileSync(require.resolve('../gui/preview.js'),'utf8'),/template-boundary/);
});

test('on a scaled screen the ruler range starts and ends at the rounded edges of the paper',()=>{
  const source=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8').replace(/\r\n/g,'\n'),take=name=>{const start=source.indexOf('function '+name+'(');assert.ok(start>=0,name);return source.slice(start,source.indexOf('\n}',start)+2)+'\n';};
  const paper={left:100.4/1.5,top:358.4/1.5,width:647.4/1.5,height:647.4/1.5},frame={clientLeft:0,clientTop:0,getBoundingClientRect:()=>({left:0,top:0})};
  const rect=new Function('window','previewPaperScreenRect',take('snapPreviewCssPx')+take('previewPaperFrameRect')+'return previewPaperFrameRect;')({devicePixelRatio:1.5},()=>paper)(frame,{}),device=value=>Math.round(value*150)/100;
  assert.deepEqual([rect.left,rect.left+rect.width,rect.top,rect.top+rect.height].map(device),[100,748,358,1006],'100.4 to 747.8 and 358.4 to 1005.8 device pixels');
});

test('renderer shares snapped paper geometry between rulers and pointer readouts',()=>{
  const source=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
  assert.match(source,/function snapPreviewCssPx/);
  assert.match(source,/function previewPaperFrameRect/);
  assert.match(source,/const paper=previewPaperFrameRect\(frame,svg\)/);
  assert.match(source,/previewPaperScreenRect\(frame,svg\)/);
  assert.match(source,/previewLabelFaceUserRect\(svg\)/);
});
