'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

test('Symbols ribbon exposes a dropdown menu API separate from the modal picker',()=>{
  const source=fs.readFileSync(path.join(__dirname,'../gui/tis-symbols.js'),'utf8');
  assert.match(source,/className='symbols-menu'/,'Symbols uses a fixed ribbon dropdown panel');
  assert.match(source,/window\.TisSymbolMenu=\{isOpen:/,'ribbon hover can open and close the dropdown without the modal');
  assert.match(source,/More Symbols…/,'dropdown offers a More Symbols entry before the full picker');
  assert.match(source,/function activateSymbolFromMenu/,'dropdown tiles insert without opening the Symbol modal');
  assert.match(source,/closeSymbolsMenu\(\);void openPicker\(\)/,'More Symbols opens the full picker');
  assert.doesNotMatch(source,/onClick:\(\)=>\{closeSymbolsMenu\(\);void openPicker\(index\)/,'dropdown tile click must not open the Symbol modal');
  assert.match(source,/filter:grayscale\(1\)/,'symbol previews stay black and white in menus');
  assert.match(source,/picture_ink_preview:true/,'inserted symbols render as monochrome ink on the canvas');
  assert.doesNotMatch(source,/color_image_data:bitmap\.color_image_data/,'symbol insert does not embed color PNG data');
  assert.match(source,/svg:not\(\.ribbon-color-icon\)/,'ribbon Symbols keeps the shared multi-colour icon');
  assert.match(source,/function attachSymbolCard/,'symbol tiles wire HTML5 drag onto the label');
  assert.match(source,/window\.armInsertDrag/,'symbol drag arms the shared insert payload');
  assert.match(source,/if\(point\)closePicker\(\)/,'dropping a symbol closes the Symbol dialog');
  assert.match(source,/window\.dispatchLabelInsertDrop/,'symbol pointer drag can drop onto the label while the dialog stays open');
  assert.match(source,/function createSymbolCard/,'symbol tiles are draggable divs instead of buttons');
  const renderer=fs.readFileSync(path.join(__dirname,'../gui/renderer.js'),'utf8');
  assert.doesNotMatch(renderer,/insertSidebar[^)]*\.tis-symbol-card/,'symbol cards are not hijacked by sidebar click placement');
});
test('loading the font catalog preserves a selected custom symbol identity',async()=>{
 const {JSDOM}=require('jsdom'),dom=new JSDOM('<div id="ribbon-insert"></div>',{runScripts:'outside-only',url:'http://localhost'}),w=dom.window;let resolve;
 w.zebra={getSettings:async()=>({customSymbols:[{id:'custom-one',name:'My custom symbol',src:'data:image/png;base64,AA=='}]})};const loaded=new Promise(r=>resolve=r),requested=[];w.QLabelStartup={loadScript:src=>{requested.push(src);return loaded;}};
 w.eval(fs.readFileSync(path.join(__dirname,'../gui/tis-symbols.js'),'utf8'));await w.TisSymbolMenu.openPicker(5);
 assert.deepEqual(requested,['word-symbols.js','standard-symbols.js']);w.StandardSymbols=[];w.WordSymbols=[{name:'Font',symbols:[{name:'Font glyph',src:'data:image/png;base64,AQ=='}]}];resolve();await new Promise(r=>setImmediate(r));
 const card=w.document.querySelector('.tis-symbol-grid .tis-symbol-card.selected');assert.equal(card?.getAttribute('aria-label'),'My custom symbol');assert.equal(card.dataset.tisSymbolIndex,'6');assert.equal(w.document.querySelector('.tis-picker footer>span').textContent,'My custom symbol');dom.window.close();
});
