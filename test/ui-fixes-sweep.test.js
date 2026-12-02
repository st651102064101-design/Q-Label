'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('the Print Preview does not wait for the printer', () => {
  const dialog = read('gui/print-dialog.js'), ipc = read('gui/print-ipc.js');
  assert.match(dialog, /q\('Preview'\)\.disabled=busy;/, 'the Preview button is not disabled while the printer loads');
  assert.match(dialog, /!forPdf&&!forPreview&&\(printerLoading/, 'preparing a preview does not require a ready printer');
  assert.match(ipc, /payload\?\.previewOnly===true\|\|payload\?\.toFile/, 'a preview job does not query the printer (the network query took seconds)');
});

test('the Print Preview toolbar uses words, hides paging for one page and shows the zoom', () => {
  const dialog = read('gui/print-dialog.js');
  for (const text of ['◀ Previous', 'Next ▶', 'Fit to window', 'id="ppZoom"', 'id="ppPages"']) assert.ok(dialog.includes(text), text);
  assert.match(dialog, /p\('Pages'\)\.hidden=previewJob\.count<2/); assert.match(dialog, /p\('Zoom'\)\.textContent=Math\.round\(zoom\*100\)\+'%'/);
  assert.match(dialog, /button\.dataset\.qActionStyled='true'/, 'no stray + icon on the preview buttons');
});

test('the line width control shows its unit and has no preset arrow', () => {
  const toolbar = read('gui/formatting-toolbar.js');
  assert.match(toolbar, /suffix\.className='format-unit-suffix';suffix\.textContent=thicknessUnit/);
  assert.ok(!/if\(widthArrow\)thicknessField\.closest\('label'\)\.append\(widthArrow\)/.test(toolbar), 'the arrow is not added');
});

test('an object dragged from Insert is not taken by the text editor box that sits over the label', () => {
  const renderer = read('gui/renderer.js');
  assert.match(renderer, /body\.is-insert-dragging #canvasTextEditor[^']*pointer-events:none/);
  assert.match(renderer, /document\.body\.classList\.add\('is-insert-dragging'\)/); assert.match(renderer, /classList\.remove\('is-insert-dragging'\)/);
});
