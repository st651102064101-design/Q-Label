'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','gui','formatting-toolbar.js'),'utf8');
test('B/I/U/S/W ribbon buttons apply to a selected text object without Data Edit',()=>{
  const body=source.match(/function requiresTextFormatting\(c,e\)\{([\s\S]*?)\n  \}/)[1];
  assert.match(body,/\['bold','italic','underline','strike','text_inverse'\]\.includes\(c\.key\)\)return false/);
});
test('hover/focus reset rules do not override the active (pressed) style',()=>{
  const rules=source.split('\n').filter(l=>l.includes('.text-format-row button:not(.format-font-trigger)')&&l.includes('background:transparent!important'));
  assert.ok(rules.length>=2);
  for(const line of rules)for(const part of line.split('{')[0].split(','))assert.match(part,/:not\(\.is-active\):not\(\[aria-pressed="true"\]\)/);
});
test('home ribbon panel and first format line never create a vertical scrollbar',()=>{
  assert.match(source,/#ribbon-home\.ribbon-panel\{overflow-y:hidden!important/);
  assert.match(source,/\.text-format-line:first-child\{box-sizing:border-box;min-height:36px;height:36px/);
});
test('W button keeps the same size whether pressed or not',()=>{
  assert.match(source,/button\[aria-label="White text on black"\]\{[^}]*width:30px!important/);
});
test('font menu renders its first batch immediately and the rest in later frames',()=>{
  const picker=fs.readFileSync(path.join(__dirname,'..','gui','font-family-picker.js'),'utf8');
  assert.match(picker,/FIRST_BATCH/);
  assert.match(picker,/requestAnimationFrame\(appendMore\)/);
  assert.doesNotMatch(picker,/for \(const family of filtered\) \{/);
});
test('White text on black disables the text color and background tools it overrides',()=>{
  assert.match(source,/function controlAppliesTo\(c,e\)\{\s*if\(e\?\.text_inverse&&usesTextColors\(e\)&&\(c\.key==='stroke_color'\|\|c\.key==='fill_color'\)\)return false;/);
});
test('color tools are removed from the ribbon, object properties and table design (Zebra is black/white only)',()=>{
  assert.match(source,/label:has\(input\[type=color\]\)[^']*\.format-no-fill/);
  const props=fs.readFileSync(path.join(__dirname,'..','gui','object-properties.js'),'utf8');
  assert.doesNotMatch(props,/,'color'\)/);
  const table=fs.readFileSync(path.join(__dirname,'..','gui','table-design.js'),'utf8');
  assert.match(table,/display:none">Shading/);
});
test('alignment, width and vertical alignment stay on the second ribbon row so both rows are balanced',()=>{
  assert.doesNotMatch(source,/topRowTailLabel/);
});
test('selection-bound ribbon commands and Paste are disabled when they cannot act',()=>{
  const ribbon=fs.readFileSync(path.join(__dirname,'..','gui','ribbon.js'),'utf8');
  assert.match(ribbon,/button\[data-requires-selection\]/);
  assert.match(ribbon,/pasteButton\.disabled=off/);
  assert.match(ribbon,/editor-selection-changed','editor-clipboard-change'/);
});
test('Data Edit click-to-type passes the insertion undo depth so Ctrl+Z removes the new empty text',()=>{
  const tool=fs.readFileSync(path.join(__dirname,'..','gui','data-edit-tool.js'),'utf8');
  assert.match(tool,/focusTextProperty\?\.\(index, false, '', 0, event\?\.clientX, event\?\.clientY, root\.getUndoDepth\?\.\(\) \?\? null\)/);
  const renderer=fs.readFileSync(path.join(__dirname,'..','gui','renderer.js'),'utf8');
  assert.match(renderer,/window\.getUndoDepth=\(\)=>undoStack\.length/);
  assert.match(renderer,/!\(initialInsertionHistoryDepth!==null&&undoStack\.length===initialInsertionHistoryDepth\)\)pushSnapshot\(\)/);
});
test('rendering and the Data Edit draft reduce every stored colour to black or white',()=>{
  const preview=fs.readFileSync(path.join(__dirname,'..','gui','preview.js'),'utf8');
  const dom=new (require('jsdom').JSDOM)('',{runScripts:'outside-only'}),w=dom.window;
  try{
    w.ObjectData=require('../gui/object-data');w.LabelBitmap=require('../gui/bitmap');w.eval(preview);
    const label={width_mm:20,height_mm:10,dpi:300,elements:[{type:'box',x_mm:1,y_mm:1,width_mm:8,height_mm:6,fill_color:'#ff0000',stroke_color:'#00ff00'}]};
    for(const mode of ['design','print']){
      const svg=w.LabelPreview.renderPreviewSVG(label,{},[0],{},{designSheet:true,mode});
      const box=new w.DOMParser().parseFromString(svg,'image/svg+xml').querySelector('[data-label-element="0"] rect');
      assert.deepEqual([box.getAttribute('fill'),box.getAttribute('stroke')],['#000000','#ffffff']);
    }
  }finally{w.close();}
  assert.match(source,/text_color:'#000000',text_background:'none'/);
  assert.match(source,/\.\.\.parsed,text_align:'left',text_color:'#000000',text_background:'none',text_outline_color:'#000000'/);
  const SourceModel=require('../gui/source-model');
  assert.equal(SourceModel.toMono('#ff0000'),'#000000');
  assert.equal(SourceModel.toMono('#ffd8a8'),'#ffffff');
  assert.equal(SourceModel.toMono('none'),'none');
});
test('inline canvas editor shows italic and underline while typing',()=>{
  const renderer=fs.readFileSync(path.join(__dirname,'..','gui','renderer.js'),'utf8');
  assert.match(renderer,/input\.style\.fontStyle='normal';applyItalicSkew\(\);/);
  assert.match(renderer,/liveElement=editing\?\.elements\?\.\[index\]\|\|element,decorated=!!\(liveElement\.underline\|\|liveElement\.strike\)/);
  assert.match(renderer,/clipBottom=decorated\?0:/);
});
test('page filmstrip is pushed right of a widened sidebar and re-laid out when the sidebar resizes',()=>{
  const pages=fs.readFileSync(path.join(__dirname,'..','gui','template-pages.js'),'utf8');
  assert.match(pages,/center=Math\.max\(center,previewLaneBounds\(frame\)\.left\+\(filmstripShell\.offsetWidth\|\|0\)\/2\)/);
  assert.match(pages,/getElementById\('insertSidebar'\)[\s\S]{0,120}new ResizeObserver/);
});
test('italic is one 14 degree skew on the upright face in the preview, the inline editor and the printed raster',()=>{
  const preview=fs.readFileSync(path.join(__dirname,'..','gui','preview.js'),'utf8');
  assert.match(preview,/return 'normal'; \/\/ slant comes from skewX/);
  assert.match(preview,/TEXT_SLANT_SKEW_DEG = -14/);
  const renderer=fs.readFileSync(path.join(__dirname,'..','gui','renderer.js'),'utf8');
  assert.match(renderer,/input\.style\.fontStyle='normal';applyItalicSkew\(\);/);
  assert.match(renderer,/\(italic\?' skewX\(-14deg\)':''\)/);
});
test('font size step buttons are plain commands and never show an active state',()=>{
  assert.match(source,/classList\?\.contains\('format-font-size-step'\)\)\{c\.field\.removeAttribute\('aria-pressed'\);c\.field\.classList\.remove\('is-active'\);continue;\}/);
});
