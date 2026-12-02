'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const LineDash=require('../gui/line-dash'),Layout=require('../gui/object-layout'),LineMenus=require('../gui/line-menus'),ToolMenus=require('../gui/tool-menus');

test('dash presets match the Border dash table and scale with line width',()=>{
  assert.deepEqual(LineDash.DASHES,Layout.dashes);
  assert.deepEqual(LineDash.dashArray({line_style:'dash',dash_pattern:3,thickness_mm:.5}),[1.5,.5]);
  assert.deepEqual(LineDash.dashArray({line_style:'dash'}),[2,1]);
  assert.deepEqual(LineDash.dashArray({line_style:'dot'}),[.4,.8]);
  assert.deepEqual(LineDash.dashArray({line_style:'solid',dash_pattern:3}),[]);
  assert.match(LineDash.svgAttr({line_style:'dash',dash_pattern:2,thickness_mm:1}),/stroke-dasharray="2 1"/);
});

test('dash menu selection maps to stored fields and back',()=>{
  assert.deepEqual(LineDash.fieldsFor(0),{line_style:'solid',dash_pattern:0});
  assert.deepEqual(LineDash.fieldsFor(5),{line_style:'dash',dash_pattern:5});
  assert.deepEqual(LineDash.fieldsFor(-1),{line_style:'erase',dash_pattern:0});
  assert.deepEqual(LineDash.fieldsFor(999),{line_style:'solid',dash_pattern:0});
  assert.equal(LineDash.selectedIndex({line_style:'erase'}),-1);
  assert.equal(LineDash.selectedIndex({line_style:'dash',dash_pattern:5}),5);
  assert.equal(LineDash.selectedIndex({line_style:'dash'}),2);
  assert.equal(LineDash.selectedIndex({}),0);
});

test('line width presets convert between pt and mm',()=>{
  assert.equal(LineMenus.PT_PRESETS[0],.5);assert.ok(LineMenus.PT_PRESETS.includes(11));
  assert.equal(LineMenus.ptLabel(1),'1.0 pt');
  assert.ok(Math.abs(LineMenus.ptToMm(72)-25.4)<1e-9);
  assert.ok(Math.abs(LineMenus.mmToPt(LineMenus.ptToMm(3))-3)<1e-9);
});

test('Text menu tools are usable and each one describes itself on hover',()=>{
  const text=ToolMenus.textSections(),picture=ToolMenus.pictureSections();
  const enabled=sections=>sections.filter(i=>!i.heading&&!i.disabled).map(i=>i.text);
  assert.deepEqual(enabled(text),['Normal','Normal Wrapped','Word Processor','Symbol Font Character',...Array(16).fill('AaBbCc')]);
  assert.ok(text.filter(i=>!i.heading).every(i=>i.detail&&i.sample));
  assert.equal(text.filter(i=>i.grid&&i.disabled).length,0);
  const tiles=text.filter(i=>i.grid);
  assert.equal(new Set(tiles.map(i=>i.html)).size,16);
  assert.match(tiles[0].html,/class="transform-tile"/);
  assert.match(text.find(i=>i.value==='transform:Arch up').html,/rotate\(31\.0/);
  assert.match(text.find(i=>i.value==='transform:Fade right').html,/font-size="16\.2/);
  assert.equal((text.find(i=>i.value==='transform:Circle').html.match(/<text /g)||[]).length,6);
  assert.deepEqual(enabled(picture),['Insert from File…','Insert from Scanner or Camera…']);
  for(const key of ['normal','wrapped','symbol','file','scanner'])assert.equal(typeof ToolMenus.actions[key],'function');
});
