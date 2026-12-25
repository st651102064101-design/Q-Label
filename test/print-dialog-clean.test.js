'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const dialog = fs.readFileSync(path.join(__dirname, '../gui/print-dialog.js'), 'utf8');
const gap = fs.readFileSync(path.join(__dirname, '../gui/page-gap.js'), 'utf8');

test('the print dialog opens on the printer and the copies only; everything else is behind the More settings menu', () => {
  assert.ok(dialog.includes('mainView.append(printerFs.querySelector(\'label\'),ipRow,statusLine,warnLine,q(\'Copies\').closest(\'label\'),moreWrap)'), 'printer, status, warning, copies, menu');
  assert.match(dialog,/ipRow\.id='pdIpRow';ipRow\.hidden=true/,'the LAN IP row starts hidden');
  for (const label of ['Serialization and records', 'Options', 'Print offset', 'Printer details and media', 'Object print method', 'Performance', "Printer's cache"]) assert.ok(dialog.includes(label), label + ' is in the menu');
  assert.ok(dialog.includes("for(const id of ['Test','Pdf','Help'])"), 'Test Print, Save as PDF and Help are in the overflow menu');
  assert.ok(dialog.includes('#printDialog .pd-tabs{display:none!important}'), 'the tab strip is gone');
  assert.ok(dialog.includes('height:fit-content!important'), 'the dialog fits its content instead of stretching between top and bottom');
});

test('the long media warning is a short banner, not a paragraph in the middle of the dialog', () => {
  assert.ok(dialog.includes("match(/Warning: .*$/)"), 'only the warning sentence is shown');
  assert.ok(dialog.includes("link.textContent='Printer settings'"), 'with a link to the printer settings view');
});

test('print preview shows the whole paper: the gap around a die-cut sticker is dark grey and the picture is not clipped to the sticker', () => {
  assert.ok(dialog.includes("noLabelClip:!!(sheetMode&&showStockGuides)"), 'the picture of the printed page is not clipped');
  assert.ok(dialog.includes("template.stock?.type==='die-cut'?'#8b95a5':'white'"), 'gap colour only on die-cut stock and only on screen');
});

test('the editor draws the paper margin and the corners of a rounded sticker in the same dark gap grey', () => {
  assert.ok(gap.includes('data-paper-backing="true"') && gap.includes('fill="#8b95a5"/>'), 'paper backing');
  assert.ok(!gap.includes('fill="#e2e8f0"'), 'the old light backing is gone');
});
