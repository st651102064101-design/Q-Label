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
  assert.match(source,/closeSymbolsMenu\(\);void openPicker\(index\)/,'choosing a dropdown tile opens the Symbol modal');
  assert.doesNotMatch(source,/filter:grayscale\(1\)/,'symbol previews show full colour in the ribbon dropdown');
  assert.match(source,/svg:not\(\.ribbon-color-icon\)/,'ribbon Symbols keeps the shared multi-colour icon');
});
test('loading the font catalog preserves a selected custom symbol identity',async()=>{
 const {JSDOM}=require('jsdom'),dom=new JSDOM('<div id="ribbon-insert"></div>',{runScripts:'outside-only',url:'http://localhost'}),w=dom.window;let resolve;
 w.zebra={getSettings:async()=>({customSymbols:[{id:'custom-one',name:'My custom symbol',src:'data:image/png;base64,AA=='}]})};w.QLabelStartup={loadScript:()=>new Promise(r=>resolve=r)};
 w.eval(fs.readFileSync(path.join(__dirname,'../gui/tis-symbols.js'),'utf8'));await w.TisSymbolMenu.openPicker(5);
 w.WordSymbols=[{name:'Font',symbols:[{name:'Font glyph',src:'data:image/png;base64,AQ=='}]}];resolve();await new Promise(r=>setImmediate(r));
 const card=w.document.querySelector('.tis-symbol-grid .tis-symbol-card.selected');assert.equal(card?.getAttribute('aria-label'),'My custom symbol');assert.equal(card.dataset.tisSymbolIndex,'6');assert.equal(w.document.querySelector('.tis-picker footer>span').textContent,'My custom symbol');dom.window.close();
});
