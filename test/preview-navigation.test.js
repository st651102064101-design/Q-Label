'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');

function loadNavigation(){
  const dom=new JSDOM('',{runScripts:'outside-only'});
  dom.window.eval(require('node:fs').readFileSync(require.resolve('../gui/preview-navigation'),'utf8'));
  return {dom,api:dom.window.PreviewNavigation};
}

test('preview middle-pan state blocks wheel zoom and pan until its pointer ends',()=>{
  const {dom,api}=loadNavigation(),state=api.createMiddlePanState();
  assert.equal(state.active(),false);
  assert.equal(state.begin({button:0,pointerId:4}),false);
  assert.equal(api.wheelAction({ctrlKey:true},state.active()),'zoom');
  assert.equal(state.begin({button:1,pointerId:7}),true);
  assert.equal(state.active(),true);
  assert.equal(api.wheelAction({ctrlKey:true,deltaY:-120},state.active()),'ignore');
  assert.equal(api.wheelAction({ctrlKey:false,deltaY:120},state.active()),'ignore');
  assert.equal(state.end({pointerId:8}),false);
  assert.equal(state.active(),true);
  assert.equal(state.end({pointerId:7}),true);
  assert.equal(state.active(),false);
  assert.equal(api.wheelAction({ctrlKey:false},state.active()),'pan');
  dom.window.close();
});

test('preview navigation module is available in the browser renderer',()=>{
  const {dom,api}=loadNavigation();
  assert.equal(typeof api.createMiddlePanState,'function');
  assert.equal(typeof api.wheelAction,'function');
  dom.window.close();
});

test('zoom anchor mapping is computed from the starting geometry without per-frame layout reads',()=>{
  const {dom,api}=loadNavigation();
  const start=api.captureZoomAnchor({left:120,top:80,width:600,height:400},{left:0,top:0,width:900,height:700},{x:390,y:260});
  assert.deepEqual({...start},{ratioX:.45,ratioY:.45,pointX:390,pointY:260});
  const next=api.mapZoomAnchor(start,{width:900,height:600},{marginLeft:0,marginTop:50},{x:0,y:0});
  assert.deepEqual({...next},{x:-15,y:-60});
  const visual=api.visualZoomFrame({zoom:1,width:200,height:100,marginLeft:10,marginTop:20},2,{ratioX:.25,ratioY:.5,pointX:80,pointY:90});
  assert.equal(visual.scale,2);
  assert.equal(visual.x,80-10-.25*200*2);
  assert.equal(visual.y,90-20-.5*100*2);
  const layout={zoom:1,width:200,height:100,marginLeft:10,marginTop:20};
  const moved=api.retargetZoom(layout,{x:visual.x,y:visual.y},2,{x:80,y:90});
  assert.ok(Math.abs(moved.ratioX-.25)<1e-9);
  assert.ok(Math.abs(moved.ratioY-.5)<1e-9);
  const again=api.visualZoomFrame(layout,4,moved);
  assert.ok(Math.abs(layout.marginLeft+again.x+moved.ratioX*layout.width*again.scale-80)<1e-9);
  assert.ok(Math.abs(layout.marginTop+again.y+moved.ratioY*layout.height*again.scale-90)<1e-9);
  dom.window.close();
});
test('zoom and pan frames do not rebuild the label or the ruler',()=>{
  const source=require('node:fs').readFileSync(require.resolve('../gui/renderer'),'utf8');
  const zoom=source.slice(source.indexOf('function setPreviewZoom'),source.indexOf('function stopPreviewZoom'));
  const animate=zoom.slice(zoom.indexOf('const animate=time=>{'),zoom.indexOf('previewZoomAnimation=requestAnimationFrame(animate);'));
  assert.equal(animate.includes('drawEditorCanvas'),false);
  assert.equal(animate.includes('updatePreviewRuler'),false);
  assert.ok(animate.includes('schedulePreviewNavigationCommit'));
  const commit=source.slice(source.indexOf('function schedulePreviewNavigationCommit'),source.indexOf('function setPreviewZoom'));
  assert.match(commit,/if\(bakingZoom\)applyPreviewZoom/);
  assert.match(commit,/previewZoomMapping=null/);
  assert.ok(zoom.indexOf('previewZoomAnimation!==null&&previewZoomLayout')<zoom.indexOf('getBoundingClientRect'));
  const stop=source.slice(source.indexOf('function stopPreviewZoom'),source.indexOf('function previewFitZoom'));
  assert.equal(stop.includes('drawEditorCanvas'),false);
});
