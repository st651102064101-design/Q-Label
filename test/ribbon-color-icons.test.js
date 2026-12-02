'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {LABEL_ICONS,RIBBON_TAB_INNER,PALETTE,ribbonTabSvg,ribbonTabName}=require('../gui/ribbon-color-icons');

test('every ribbon icon is a self-contained colour SVG using the shared palette',()=>{
  const allowed=new Set(Object.values(PALETTE).map(c=>c.toLowerCase()));
  for(const [label,svg] of Object.entries(LABEL_ICONS)){
    // Most icons use the 24 x 24 box. Settings, Data Edit and Select are drawn on a padded visible-overflow canvas
    // (identified by data-icon-rev) so their outlines are not clipped.
    const padded=/^<svg viewBox="-[\d.]+ -[\d.]+ [\d.]+ [\d.]+"[^>]*overflow="visible"[^>]*data-icon-rev="[^"]+"[^>]*aria-hidden="true"/;
    const viewBox=label==='Settings'?/^<svg viewBox="-2\.5 -2\.5 29 29"[^>]*overflow="visible"[^>]*data-icon-rev="1710"[^>]*aria-hidden="true"/:['Data Edit','Select (mouse)','Select'].includes(label)?padded:/^<svg viewBox="0 0 24 24"[^>]*aria-hidden="true"/;
    assert.match(svg,viewBox,label);
    assert.ok(!/currentColor/.test(svg),label+' must not depend on text colour');
    assert.ok(!/<script|onload|href=/i.test(svg),label+' has no active content');
    const colours=new Set((svg.match(/#[0-9a-fA-F]{6}/g)||[]).map(c=>c.toLowerCase()));
    // Undo and Redo are drawn in one colour (the arrow and its line match); the other icons keep their two-tone palette.
    const singleColour=['Undo','Redo'].includes(label);
    assert.ok(singleColour?colours.size===1:colours.size>=2,label+(singleColour?' uses one colour':' uses at least two colours'));
    for(const c of colours)assert.ok(allowed.has(c),label+' uses off-palette colour '+c);
  }
});

test('icons exist for every command on Home, Insert, Layout, Picture, Data, View and Tools',()=>{
  const required=['Print','Cut','Copy','Paste','Duplicate','Delete object','Undo','Redo','SVG','Text','Rectangle','Ellipse','Line','Inverse','Picture','Insert Barcode','Insert Symbols','Insert Table','Insert Shapes','Page Setup','Label Properties','Align left','Align horizontal center','Align right','Align top','Align vertical center','Align bottom','Distribute horizontally','Distribute vertically','Bring to front','Send to back','Delete picture','Lock picture','Replace picture','Remove background','Transparent background','Rotate left','Rotate right','Flip horizontal','Flip vertical','Align center','Align middle','Connect database','Values to Print','Zoom in','Zoom out','Fit page','Preview Settings','Show grid','Show gap','Snap to grid','Print calibration','Settings','Printer connection','Clear All Formatting'];
  assert.deepEqual(required.filter(label=>!LABEL_ICONS[label]),[]);
});

test('ribbon tab names resolve from data-ribbon-tab without tab-bar SVG chrome',()=>{
  const {JSDOM}=require('jsdom');
  const dom=new JSDOM('<button class="ribbon-tab" data-ribbon-tab="Insert">Insert</button>');
  const tab=dom.window.document.querySelector('.ribbon-tab');
  assert.equal(ribbonTabName(tab),'Insert');
  assert.equal(tab.querySelector('svg'),null,'ribbon tabs stay text-only in the navbar');
  assert.ok(RIBBON_TAB_INNER.Insert&&ribbonTabSvg('Insert'),'tab SVG assets remain available for other surfaces');
});

test('Settings uses a new slider icon with padded viewBox (not the legacy gear)',()=>{
  const svg=LABEL_ICONS.Settings;
  assert.doesNotMatch(svg,/scale\(/,'Settings must not be scaled outside the viewBox');
  assert.doesNotMatch(svg,/M10\.2 3h3\.6/,'Settings must not reuse the old gear path');
  assert.doesNotMatch(svg,/translate\(/,'Settings geometry stays centered without nudge transforms');
  assert.match(svg,/viewBox="-2\.5 -2\.5 29 29"/,'Settings leaves room for stroke on every side');
  assert.match(svg,/data-icon-rev="1710"/);
  assert.match(svg,/M7 8\.5h10M7 12h10M7 15\.5h10/,'Settings shows three adjustment sliders');
  assert.equal((svg.match(/<circle /g)||[]).length,3);
});

test('align and distribute icons use red guides, contrasting shapes, and spacing cues',()=>{
  for(const label of ['Align left','Align right','Distribute horizontally']){
    const svg=LABEL_ICONS[label];
    assert.match(svg,new RegExp(PALETTE.red.replace('#','\\#')),'red guide on '+label);
    assert.match(svg,new RegExp(PALETTE.sky.replace('#','\\#')),'sky shape on '+label);
    assert.match(svg,new RegExp(PALETTE.amber.replace('#','\\#')),'amber shape on '+label);
  }
  assert.match(LABEL_ICONS['Align horizontal center'],new RegExp(PALETTE.orange.replace('#','\\#')),'horizontal center uses dashed orange guide');
  assert.match(LABEL_ICONS['Align vertical center'],new RegExp(PALETTE.orange.replace('#','\\#')),'vertical center uses dashed orange guide');
  assert.match(LABEL_ICONS['Distribute horizontally'],new RegExp(PALETTE.purple.replace('#','\\#')),'horizontal distribute shows spacing arrows');
});

test('object tool bar receives the same colorful align icons',()=>{
  const {JSDOM}=require('jsdom'),{apply}=require('../gui/ribbon-color-icons');
  const dom=new JSDOM(`<div id="objectTools"><button type="button" data-object-action="alignLeft" title="Align left" aria-label="Align left"></button><button type="button" data-object-action="distributeHorizontal" title="Distribute horizontally" aria-label="Distribute horizontally"></button></div>`,{pretendToBeVisual:true});
  apply(dom.window.document);
  const left=dom.window.document.querySelector('[data-object-action="alignLeft"] svg');
  assert.ok(left?.classList.contains('ribbon-color-icon'));
  assert.ok(left?.outerHTML.includes(PALETTE.red));
  dom.window.close();
});

test('gap icon shows vertically stacked paper labels and marks their intervening gap',()=>{
 const {JSDOM}=require('jsdom'),doc=new JSDOM(LABEL_ICONS['Show gap'],{contentType:'image/svg+xml'}).window.document;
 const labels=[...doc.querySelectorAll('[data-gap-label]')];assert.equal(labels.length,2);
 assert.equal(labels[0].getAttribute('x'),labels[1].getAttribute('x'));
 const bottom=Number(labels[0].getAttribute('y'))+Number(labels[0].getAttribute('height')),top=Number(labels[1].getAttribute('y'));assert.ok(top>bottom);
 const arrow=doc.querySelector('[data-gap-marker]');assert.ok(arrow,'gap has a visible measurement marker');assert.ok(Number(arrow.getAttribute('data-y'))>bottom&&Number(arrow.getAttribute('data-y'))<top);
});
