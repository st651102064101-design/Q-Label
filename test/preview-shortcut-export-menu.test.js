'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

// File > Print Preview advertises Ctrl+R.
test('Ctrl+R (or Cmd+R) is the Print Preview shortcut, once per key press', () => {
  const { isPrintPreviewShortcut } = require('../lib/print-shortcut');
  const key = { type: 'keyDown', control: true, key: 'r', code: 'KeyR' };
  assert.equal(isPrintPreviewShortcut(key), true);
  assert.equal(isPrintPreviewShortcut({ ...key, control: false, meta: true }), true);
  assert.equal(isPrintPreviewShortcut({ ...key, key: 'พ' }), true, 'Thai keyboard layout');
  for (const other of [{ isAutoRepeat: true }, { type: 'keyUp' }, { control: false }, { shift: true }, { alt: true }, { key: 'p', code: 'KeyP' }]) {
    assert.equal(isPrintPreviewShortcut({ ...key, ...other }), false, JSON.stringify(other));
  }
});

test('the main process forwards Ctrl+R to the window and still blocks the page reload', () => {
  const main = read('gui/main.js');
  assert.match(main, /if \(isPrintPreviewShortcut\(input\)\) \{\s*event\.preventDefault\(\);\s*win\.webContents\.send\('shortcut-print-preview'\);/);
  assert.match(main, /String\(input\.key\)\.toLowerCase\(\) === 'f5'/);
  assert.match(read('gui/preload.js'), /onPrintPreviewShortcut:[\s\S]{0,200}ipcRenderer\.on\('shortcut-print-preview'/);
});

test('the shortcut opens Print Preview only for an open label with no print window showing', () => {
  const source = read('gui/renderer.js'), start = source.indexOf('window.zebra.onPrintPreviewShortcut?.(');
  assert.ok(start > 0, 'renderer handler');
  const code = source.slice(start, source.indexOf('\n  });', start) + 6);
  const run = ({ editing = {}, homeHidden = true, open = [] }) => {
    let handler, opened = 0;
    vm.runInNewContext(code, { editing, window: { zebra: { onPrintPreviewShortcut: fn => { handler = fn; } }, openPrintPreview: () => opened++ },
      document: { getElementById: id => id === 'projectHome' ? { hidden: homeHidden } : { open: open.includes(id) } } });
    handler();
    return opened;
  };
  assert.equal(run({}), 1);
  assert.equal(run({ editing: null }), 0);
  assert.equal(run({ homeHidden: false }), 0);
  assert.equal(run({ open: ['printDialog'] }), 0);
  assert.equal(run({ open: ['printPreviewDialog'] }), 0);
});

// File > Export: hovering opens the flyout, so a click must not close it again.
test('clicking Export keeps its flyout open', () => {
  const line = read('gui/ribbon.js').split('\n').find(text => text.includes('parent.onclick='));
  assert.ok(line);
  const parent = {}, group = { dataset: { open: 'false' } };
  vm.runInNewContext(line, { parent, group, setOpen: open => { group.dataset.open = String(open); } });
  for (const click of [1, 2, 3]) {
    parent.onclick({ stopPropagation() {} });
    assert.equal(group.dataset.open, 'true', 'click ' + click);
  }
});
