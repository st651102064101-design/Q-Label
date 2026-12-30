'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');
const SvgSelect=require('../gui/svg-select');

test('badge icons are escaped, coloured SVG with a sample glyph',()=>{
  const svg=SvgSelect.badgeIcon('<&>','x');
  assert.match(svg,/^<svg class="svg-select-icon"/);
  assert.ok(!svg.includes('<&>'),'glyph is escaped');
  assert.match(svg,/fill="#[0-9a-f]{6}"/);
  assert.equal(SvgSelect.badgeIcon('A','Same'),SvgSelect.badgeIcon('A','Same'),'colour is stable per name');
});

test('every Unicode block in the Symbol dialog resolves to an icon with its own glyph',()=>{
  for(const name of ['TIS','Basic Latin','Greek and Coptic','Arrows','Mathematical Operators','Currency Symbols','Box Drawing','Variation Selectors']){
    assert.ok(SvgSelect.BLOCK_GLYPHS[name],name+' has a glyph');
    assert.match(SvgSelect.blockIcon(name),/<text[^>]*>/,name);
  }
  assert.match(SvgSelect.blockIcon('Unknown Block'),/>U</,'unknown blocks fall back to their initial');
});

// A list of labels in a dialog, as Page Setup > Templates shows it.
function labels(names,options={}){
  const w=new JSDOM('<dialog open><select id="s"></select></dialog>',{runScripts:'dangerously',pretendToBeVisual:true}).window,select=w.document.getElementById('s'),removed=[],bubbled=[];
  w.Element.prototype.scrollIntoView=()=>{};
  w.eval(fs.readFileSync(require.resolve('../gui/svg-select.js'),'utf8'));
  const fill=()=>select.replaceChildren(...names.map(name=>new w.Option(name,name+'.qlabel')));fill();
  const remove={blocked:value=>value===options.open?'This label is open':'',run:async value=>{removed.push(value);await options.before?.(w);if(options.refuse)return;names=names.filter(name=>name+'.qlabel'!==value);fill();}};
  const list=w.SvgSelect.enhance(select,{iconFor:options.icon||(()=>''),...(options.plain?{}:{remove})}),rows=()=>[...w.document.querySelectorAll('.svg-select-list [role=option]')];
  w.document.addEventListener('keydown',event=>bubbled.push(event.key));
  const press=(key,extra={})=>w.document.activeElement.dispatchEvent(new w.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...extra}));
  return {w,select,button:list.button,removed,bubbled,press,rows,focused:()=>w.document.activeElement.textContent.trim(),crosses:()=>[...w.document.querySelectorAll('.svg-select-list .svg-select-remove')],open:()=>list.button.click()};
}
const settle=()=>new Promise(resolve=>setTimeout(resolve,5));

test('a list without a remove action has plain rows only',()=>{
  const h=labels(['a','b'],{plain:true});h.open();
  assert.equal(h.rows().length,2);assert.equal(h.crosses().length,0);h.press('Delete');assert.deepEqual(h.removed,[]);
});

test('every row ends with a × that removes that label only and keeps the list open at the same place',async()=>{
  const h=labels(['one','two','three','four']);h.select.value='one.qlabel';h.open();
  let changes=0;h.select.addEventListener('change',()=>changes++);
  assert.equal(h.crosses().length,4);
  h.rows().forEach((row,i)=>{assert.equal(row.nextElementSibling,h.crosses()[i],'the × is the last thing in its row');assert.ok(!row.contains(h.crosses()[i]),'the × is not inside the button that opens the label');});
  assert.equal(h.crosses()[1].getAttribute('aria-label'),'Delete two');
  h.crosses()[1].click();await settle();
  assert.deepEqual(h.removed,['two.qlabel']);
  assert.deepEqual(h.rows().map(row=>row.textContent.trim()),['one','three','four'],'the list is open again without the label');
  assert.equal(h.focused(),'three','the next label is ready, so several can be deleted one after the other');
  assert.equal(changes,0,'deleting does not open another label');assert.equal(h.select.value,'one.qlabel');
  h.crosses()[2].click();await settle();assert.equal(h.focused(),'three','after the last row the row before it is ready');
});

test('a name with a space can be typed; a space alone still opens the row',()=>{
  const h=labels(['lab 00','lab 01','lab 07']);let changes=0;h.select.addEventListener('change',()=>changes++);h.open();
  for(const letter of 'lab 07')h.press(letter);
  assert.equal(h.focused(),'lab 07');assert.equal(changes,0);
  const space=()=>{const event=new h.w.KeyboardEvent('keydown',{key:' ',bubbles:true,cancelable:true});h.w.document.activeElement.dispatchEvent(event);return event.defaultPrevented;};
  assert.equal(space(),true,'a space inside a typed name does not press the row');
  h.button.click();h.open();assert.equal(space(),false,'a space alone presses the row as before');
});

test('the focus never leaves an open list of labels',()=>{
  const h=labels(['one','two']);h.open();const list=()=>h.w.document.querySelector('.svg-select-list');
  assert.equal(list().tabIndex,-1,'a click on an inactive × gives the focus to the list, not to the window behind it');
  list().focus();h.press('ArrowDown');assert.equal(h.focused(),'one');
  h.press('Tab');assert.equal(list(),null,'Tab leaves the list and closes it');assert.equal(h.w.document.activeElement,h.button);
  const plain=labels(['one','two'],{plain:true});plain.open();plain.press('Tab');assert.ok(plain.w.document.querySelector('.svg-select-list'),'a list without × keeps the Tab key as it was');
});

test('a long name does not push the × out of the window',()=>{
  const h=labels(['one','two']);h.button.getBoundingClientRect=()=>({left:700,right:900,top:10,bottom:40,width:200,height:30});h.w.innerWidth=1000;h.open();
  assert.equal(h.w.document.querySelector('.svg-select-list').style.maxWidth,'292px');
});

test('the second click of a double click does not open the label that came under the pointer',()=>{
  const h=labels(['one','two']);h.select.value='one.qlabel';h.open();const click=detail=>h.rows()[1].dispatchEvent(new h.w.MouseEvent('click',{bubbles:true,detail}));
  click(2);assert.equal(h.select.value,'one.qlabel');assert.equal(h.rows().length,2,'the list stays open');click(1);assert.equal(h.select.value,'two.qlabel');
});

test('the second click of a double click on Delete does not ask about the next label',async()=>{
  const h=labels(['one','two','three']);h.open();const click=detail=>h.crosses()[1].dispatchEvent(new h.w.MouseEvent('click',{bubbles:true,detail}));
  click(2);await settle();assert.deepEqual(h.removed,[]);click(1);await settle();assert.deepEqual(h.removed,['two.qlabel']);
});

test('a refused deletion leaves the list as it was',async()=>{
  const h=labels(['one','two','three'],{refuse:true});h.open();h.crosses()[1].click();await settle();
  assert.deepEqual(h.rows().map(row=>row.textContent.trim()),['one','two','three']);assert.equal(h.focused(),'two');
});

test('the list stays closed when its window was closed during the question',async()=>{
  const h=labels(['one','two'],{before:w=>w.document.querySelector('dialog').removeAttribute('open')});h.open();h.crosses()[1].click();await settle();
  assert.equal(h.w.document.querySelector('.svg-select-list'),null);
});

test('a row that may not be removed shows why and ignores × and the Delete key',async()=>{
  const h=labels(['one','two'],{open:'one.qlabel'});h.select.value='one.qlabel';h.open();
  assert.equal(h.crosses()[0].disabled,true);assert.equal(h.crosses()[0].title,'This label is open');assert.equal(h.crosses()[1].disabled,false);
  h.crosses()[0].click();assert.equal(h.focused(),'one');h.press('Delete');await settle();assert.deepEqual(h.removed,[]);
});

test('the Delete key removes the focused row and never reaches the label editor behind the window',async()=>{
  const h=labels(['one','two','three']);h.open();h.press('ArrowDown');assert.equal(h.focused(),'two','the arrow keys go from label to label, not to the ×');
  h.press('Delete');await settle();assert.deepEqual(h.removed,['two.qlabel']);assert.equal(h.bubbled.includes('Delete'),false);
});

test('typing letters goes to the label with that name, as in a normal drop-down list',()=>{
  const h=labels(['box','new-label','new-label (1)','qr'],{plain:true});h.open();
  h.press('n');assert.equal(h.focused(),'new-label');h.press('q');assert.equal(h.focused(),'new-label','"nq" is no label');
  h.w.Date.now=()=>1e15;h.press('n');assert.equal(h.focused(),'new-label (1)','the same letter again goes to the next one');
  h.w.Date.now=()=>2e15;h.press('n');assert.equal(h.focused(),'new-label');h.press('b',{ctrlKey:true});assert.equal(h.focused(),'new-label');
  assert.deepEqual(h.bubbled,['b'],'shortcuts with Ctrl are left alone');
});

test('Enter presses the row or the closed list; the window around it does not take the key as its own OK',()=>{
  const h=labels(['one','two'],{plain:true});h.button.focus();
  const enter=()=>{const event=new h.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true});h.w.document.activeElement.dispatchEvent(event);return event.defaultPrevented;};
  assert.equal(enter(),false,'the browser presses the closed list');h.open();h.press('ArrowDown');assert.equal(enter(),false,'the browser presses the row');assert.deepEqual(h.bubbled,[]);
});

test('typing finds a row by its name, not by the letter in its icon',()=>{
  const h=labels(['Symbol','Wingdings','Webdings','TIS'],{plain:true,icon:value=>SvgSelect.badgeIcon(value[0],value)});h.open();
  for(const letter of 'web')h.press(letter);assert.equal(h.w.document.activeElement.querySelector('.svg-select-text').textContent,'Webdings');
});

test('the arrow keys open the closed list',()=>{
  const h=labels(['one','two'],{plain:true});h.button.focus();h.press('ArrowDown');assert.equal(h.rows().length,2);
});
