'use strict';
// Electron runtime check (run: `npx electron test/data-edit-click-existing-runtime.js`).
// Data Edit tool: a click on an existing text edits that text. It must never create a new text box on top of it, whether
// another editor is open, an empty placeholder is open, or the keyboard focus sits in the ribbon; and the window must stay responsive.
const { app } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');

app.setPath('appData', fs.mkdtempSync(path.join(os.tmpdir(), 'qlabel-data-edit-click-')));
const timer = setTimeout(() => { console.error('Data Edit click runtime timed out'); app.exit(1); }, 150000);
const errors = [];
app.on('web-contents-created', (_e, contents) => contents.on('console-message', (_event, level, message) => { if (level >= 3) errors.push(String(message).slice(0, 300)); }));

app.on('browser-window-created', (_e, win) => {
  win.webContents.setBackgroundThrottling(false);
  win.webContents.once('did-finish-load', async () => {
    try {
      win.setSize(1500, 950);
      const run = code => win.webContents.executeJavaScript(code);
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const click = async (x, y) => { win.webContents.sendInputEvent({ type: 'mouseMove', x, y }); await wait(120); win.webContents.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, x, y }); win.webContents.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, x, y }); await wait(600); };
      const key = async keyCode => { win.webContents.sendInputEvent({ type: 'keyDown', keyCode }); win.webContents.sendInputEvent({ type: 'keyUp', keyCode }); await wait(400); };
      const state = () => run(`(()=>{const ed=document.getElementById('canvasTextEditor');return {n:editing.elements.length,texts:editing.elements.map(e=>e.text),editor:!!ed,value:ed?ed.value:null,sel:ed?[ed.selectionStart,ed.selectionEnd]:null}})()`);
      const paperPoint = (x, y) => run(`(()=>{const p=new DOMPoint(${x},${y}).matrixTransform(liveOverlay().getScreenCTM());return {x:Math.round(p.x),y:Math.round(p.y)}})()`);
      const glyph = (index, which = 'first') => run(`(()=>{const nodes=[...liveOverlay().querySelectorAll('[data-label-element="${index}"] text')];const t=nodes[${which === 'last' ? 'nodes.length-1' : 0}];const r=t.getBoundingClientRect();return {x:Math.round((r.left+r.right)/2),y:Math.round((r.top+r.bottom)/2)}})()`);

      await run(`(async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms));while(appInitializing)await wait(30);hideProjectHome();autoSaveEnabled=false;
        openEditor({name:'de-click',width_mm:90,height_mm:60,dpi:203,margin_mm:{left:0,right:0,top:0,bottom:0},elements:[
          {type:'text',x_mm:4,y_mm:3,text:'alpha',font_family:'Arial',font_size_pt:24},
          {type:'text',x_mm:4,y_mm:16,text:'bravo',font_family:'Arial',font_size_pt:24},
          {type:'text',x_mm:50,y_mm:3,text:'one two three four five six',font_family:'Arial',font_size_pt:14,text_wrap:true,text_box_width_mm:22,text_box_height_mm:30}]},{markEncodedDirty:false});
        await wait(700);document.querySelector('.data-edit-tool-toggle').click();await wait(400);return true;})()`);

      // 1. open a text
      let g = await glyph(0); await click(g.x, g.y);
      let s = await state(); assert.equal(s.value, 'alpha', 'clicking a text opens it: ' + JSON.stringify(s)); assert.equal(s.n, 3);

      // 2. while it is open, a click on another text opens that one
      g = await glyph(1); await click(g.x, g.y);
      s = await state(); assert.equal(s.value, 'bravo', 'second click opens the other text: ' + JSON.stringify(s)); assert.equal(s.n, 3, 'no new text box');

      // 3. an empty placeholder editor on blank paper does not swallow a click on existing text
      const blank = await paperPoint(70, 52); await click(blank.x, blank.y);
      s = await state(); assert.equal(s.n, 4, 'blank paper starts a new text'); assert.equal(s.value, '');
      g = await glyph(0); await click(g.x, g.y);
      s = await state(); assert.equal(s.value, 'alpha', 'existing text opens although a placeholder was open: ' + JSON.stringify(s)); assert.equal(s.n, 3, 'the empty placeholder is removed');

      // 4. keyboard focus in the ribbon (font size field), then a click on a text
      await run(`(()=>{const f=document.querySelector('#ribbon-home input.format-size');if(f){f.focus();f.select();}return !!f})()`);
      g = await glyph(1); await click(g.x, g.y);
      s = await state(); assert.equal(s.value, 'bravo', 'click works while focus is in the ribbon: ' + JSON.stringify(s)); assert.equal(s.n, 3);
      const started = Date.now(); assert.equal(await run('1+1'), 2); assert.ok(Date.now() - started < 1500, 'the window stays responsive');

      // 5. a click inside the text being edited but below its one-line editor moves the caret, no new text
      g = await glyph(2); await click(g.x, g.y);
      s = await state(); assert.equal(s.value, 'one two three four five six');
      const last = await glyph(2, 'last'); await click(last.x, last.y);
      const after = await state(); assert.equal(after.n, 3, 'no new text over the wrapped text: ' + JSON.stringify(after)); assert.equal(after.value, 'one two three four five six');

      // 6. Escape leaves the editor; nothing was created or lost
      await key('Escape');
      s = await state(); assert.equal(s.editor, false); assert.deepEqual(s.texts, ['alpha', 'bravo', 'one two three four five six']);

      // 7. The reported regression: after returning to Select, enabling Data Edit again must create a focused caret on paper.
      await run(`document.querySelector('.canvas-select-tool-toggle').click();document.querySelector('.data-edit-tool-toggle').click();`);
      await wait(180);
      const secondRoundPaper = await paperPoint(70, 50); await click(secondRoundPaper.x, secondRoundPaper.y);
      s = await state(); assert.equal(s.editor, true, 'Data Edit creates the second-round caret after Select: ' + JSON.stringify(s));
      assert.equal(s.value, '');
      await win.webContents.insertText('second round'); await wait(100);
      s = await state(); assert.equal(s.value, 'second round', 'the second-round caret accepts typing');
      await run(`document.querySelector('.canvas-select-tool-toggle').click();`); await wait(180);
      s = await state(); assert.equal(s.editor, false, 'Select closes the inline editor after committing');
      assert.equal(s.texts.at(-1), 'second round', 'Select retains the typed Data Edit text');

      // 8. Editing an existing selected text arms Data Edit asynchronously. One Escape must close
      // both the editor and Data Edit even though the editor began before Data Edit was active.
      await run(`focusTextProperty(0, true);`); await wait(180);
      s = await state(); assert.equal(s.editor, true, 'existing text opens an editor');
      assert.equal(await run('window.DataEditTool.isActive()'), true, 'existing text enters Data Edit');
      await key('Escape');
      s = await state(); assert.equal(s.editor, false, 'one Escape closes the existing-text editor');
      assert.equal(await run('window.DataEditTool.isActive()'), false, 'one Escape also returns to Select');
      assert.deepEqual(errors, [], 'no console errors: ' + errors.join(' | '));
      console.log('Data Edit click runtime: PASS');
      clearTimeout(timer); app.exit(0);
    } catch (error) {
      console.error(error.stack || error); clearTimeout(timer); app.exit(1);
    }
  });
});
require('../gui/main');
