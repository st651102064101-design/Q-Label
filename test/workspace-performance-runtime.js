'use strict';
// Synthetic projects only. Keep the real Documents, shell associations and printers untouched.
const { app, ipcMain, screen } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'qlabel-perf-'));
const docs = path.join(profile, 'Documents');
fs.mkdirSync(docs);
app.setPath('appData', profile);
app.setPath('documents', docs);
require('../gui/startup-association').startRegistration = () => null;
const image = {
  type: 'image', x_mm: 3, y_mm: 3, width_mm: 60, height_mm: 40,
  transparent_background: true, bitmap_width: 1600, bitmap_height: 1200,
  bitmap_hex: 'A55A'.repeat(120000)
};
for (let n = 0; n < 48; n++) {
  const label = { name: 'Sample ' + n, width_mm: 100, height_mm: 80, dpi: 203, elements: [image] };
  fs.writeFileSync(path.join(docs, n + '.qlabel'), JSON.stringify(label));
}

const timer = setTimeout(() => { console.error('Workspace benchmark timed out'); app.exit(1); }, 60000);
app.once('browser-window-created', (_, win) => {
  win.setOpacity(0);
  win.show = () => win.showInactive();
  win.webContents.setBackgroundThrottling(false); // exercise animation frames in the isolated hidden window
  const errors = [];
  win.webContents.on('console-message', (_event, level, message) => {
    if (level >= 3) { errors.push(message); console.error(message); }
  });
  win.webContents.once('did-finish-load', async () => {
    try {
      win.showInactive();
      const result = await win.webContents.executeJavaScript('(' + measure.toString() + ')()');
      result.frequency = screen.getDisplayMatching(win.getBounds()).displayFrequency;
      assert.equal(result.count, 48);
      assert.deepEqual(errors, []);
      console.log(JSON.stringify(result));
      if (process.env.QLABEL_PERF_OUTPUT) fs.writeFileSync(process.env.QLABEL_PERF_OUTPUT, JSON.stringify(result, null, 2));
      clearTimeout(timer);
      app.exit(0);
    } catch (error) { console.error(error.stack, errors); app.exit(1); }
  });
});
require('../gui/main');
for (const [channel, answer] of [['list-printers', []], ['get-installed-font-families', []], ['server-status', { running: false }]]) {
  ipcMain.removeHandler(channel);
  ipcMain.handle(channel, () => answer);
}

async function measure() {
  const yieldTask = () => new Promise(resolve => setTimeout(resolve, 10));
  while (appInitializing || !window.QLabelStartup.snapshot()['tools-ready']) {
    if (performance.now() > 12000) throw Error('Startup failed ' + JSON.stringify(window.QLabelStartup.snapshot()));
    await yieldTask();
  }
  const readyMs = window.QLabelStartup.snapshot()['tools-ready'];
  window.hideProjectHome();
  autoSaveEnabled = false;
  const list = await window.zebra.listTemplates();
  const count = list.filter(item => item.file.endsWith('.qlabel')).length;
  const series = async (iterations, run) => {
    const ms = [];
    for (let i = 0; i < iterations; i++) {
      await yieldTask();
      const start = performance.now();
      await run(i);
      ms.push(performance.now() - start);
    }
    ms.sort((a, b) => a - b);
    return { median: ms[Math.floor(ms.length / 2)], p95: ms[Math.floor(ms.length * .95)], max: ms.at(-1) };
  };
  const listMs = await series(7, () => window.zebra.listTemplates());
  let doc;
  const loadMs = await series(11, async i => {
    doc = await window.zebra.loadTemplateRaw(i + '.qlabel');
    if (doc.name !== 'Sample ' + i) throw Error('Wrong project loaded');
  });
  openEditor(doc);
  current = null;
  editorSelection = new Set([0]);
  editorSel = 0;
  renderEditorElements();
  const first = performance.now();
  drawEditorCanvas();
  const firstDrawMs = performance.now() - first;
  const redrawMs = await series(15, i => {
    editing.elements[0].x_mm = i + 3;
    drawEditorCanvas();
    const box = liveOverlay()._editorBoxes.find(item => item.index === 0);
    // The last pixel in 0x5A is clear.
    if (!box || Math.abs(box.x - (i + 3)) > .01 || Math.abs(box.w - 60 * 1599 / 1600) > .01) throw Error('Wrong ink bounds ' + JSON.stringify(box));
  });

  // A plain move should keep the decoded image, its clipping viewport and
  // hit targets synchronized. Replacing the bits must force a new render.
  const image=()=>liveOverlay().querySelector('[data-label-element="0"] image');
  const previous=image(),href=previous.getAttribute('href');
  editing.elements[0].y_mm=6;
  drawEditorCanvas();
  if (previous!==image())throw Error('Moving a photo rebuilt the image');
  if (+image().getAttribute('y')!==6 || +liveOverlay().querySelector('[data-hit="0"]').getAttribute('y')!==6)throw Error('Stale picture position');
  editing.elements[0].bitmap_hex='FF00'.repeat(120000);
  drawEditorCanvas();
  if (image().getAttribute('href')===href)throw Error('Stale picture after replacement');
  editing.elements[0].bitmap_hex='A55A'.repeat(120000);
  editing.elements[0].y_mm=3;
  drawEditorCanvas();
  renderEditorElements();
  const startX=editing.elements[0].x_mm;
  for(let i=0;i<12;i++)document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',shiftKey:true,bubbles:true,cancelable:true,repeat:i>0}));
  const movedX=editing.elements[0].x_mm;
  const immediate=liveOverlay();
  for(const [selector,pad] of [['[data-label-element="0"] image',0],['[data-hit="0"]',0],['.sel',.12]]){
    const node=immediate.querySelector(selector);
    if(!node||Math.abs(Number(node.getAttribute('x'))+pad-movedX)>.001)throw Error('Arrow move still waits for a frame: '+selector);
  }
  if(!(movedX>startX))throw Error('No keyboard movement');
  readEditorIntoDraft();
  if(Math.abs(editing.elements[0].x_mm-movedX)>.0001)throw Error('The open row reverted keyboard movement');
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Keyboard frame timed out')),4000);requestAnimationFrame(()=>{clearTimeout(timer);resolve();});});
  if(Math.abs(liveOverlay()._editorBoxes[0].x-movedX)>.01)throw Error('Stale canvas after held arrow');
  const undo = Array.from({length: 20}, (_, i) => ({ ...doc, elements: [{ ...doc.elements[0], x_mm: i }] }));
  const historyMs = await series(5, async () => {
    const payload = window.EditHistory.serializeHistoryPayload([], undo, []);
    const result = await window.zebra.saveEditHistory('fixture.qlabel', payload);
    if (!result.ok) throw Error(result.error);
  });
  const restored = window.EditHistory.restoreStacks(await window.zebra.loadEditHistory('fixture.qlabel'));
  const last = window.EditHistory.reviveUndoEntry(restored.undoStack.at(-1));
  if (last.elements[0].x_mm !== 19 || last.elements[0].bitmap_hex !== doc.elements[0].bitmap_hex) throw Error('History mismatch');
  return { readyMs, count, listMs, loadMs, firstDrawMs, redrawMs, historyMs };
}
