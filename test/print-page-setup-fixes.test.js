'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

// 1. ZPL must not reach a printer that does not understand it without the user's consent.
const label = { name: 'Zpl check', width_mm: 50, height_mm: 25, dpi: 203, elements: [{ type: 'text', x_mm: 2, y_mm: 2, height_mm: 3, text: 'A' }] };
function runtime(driver) {
  const sent = [];
  const queryPrinter = async command => {
    if (command.includes('DriverName')) { if (driver === null) throw Error('query failed'); return JSON.stringify({ driver }); }
    return JSON.stringify({ host: '192.0.2.20', port: 9100 });
  };
  const print = require('../gui/print-ipc')({ ipcMain: { handle() {} }, dialog: {}, settings: () => ({}), saveSettings: () => ({}), printerNames: async () => [], queryPrinter, sendNetwork: async () => sent.push(1) }).print;
  return { sent, run: confirmNonZpl => print({ template: label, connection: { type: 'printer', printer: 'Queue' } }, undefined, confirmNonZpl) };
}

test('Print ZPL to a non-Zebra driver asks first and sends nothing when declined', async () => {
  const r = runtime('HP Universal Printing PCL 6'), asked = [];
  const result = await r.run(async info => { asked.push(info); return false; });
  assert.equal(r.sent.length, 0);
  assert.equal(result.ok, false);
  assert.equal(result.canceled, true);
  assert.equal(result.reason, 'not-zpl');
  assert.match(result.error, /HP Universal Printing PCL 6/);
  assert.deepEqual(asked, [{ printer: 'Queue', driver: 'HP Universal Printing PCL 6' }]);
});

test('Print ZPL to a non-Zebra driver fails closed when there is no way to ask', async () => {
  const r = runtime('Microsoft Print To PDF');
  assert.equal((await r.run()).reason, 'not-zpl');
  assert.equal(r.sent.length, 0);
});

test('Print ZPL to a non-Zebra driver continues after the user confirms', async () => {
  const r = runtime('HP Universal Printing PCL 6');
  assert.equal((await r.run(async () => true)).ok, true);
  assert.equal(r.sent.length, 1);
});

test('Zebra, ZPL, generic text and unreadable drivers print without a question', async () => {
  for (const driver of ['ZDesigner ZT411-300dpi ZPL', 'Zebra ZT230', 'Acme ZPL Driver', 'Generic / Text Only', '', null]) {
    const r = runtime(driver);
    assert.equal((await r.run(async () => assert.fail('asked for ' + driver))).ok, true, String(driver));
    assert.equal(r.sent.length, 1, String(driver));
  }
});

test('the main process shows the in-app question and the Print dialog reports the cancellation', () => {
  assert.match(read('gui/main.js'), /requestRendererDialog\(sender,\{title:'Printer may not support ZPL'/);
  assert.match(read('gui/print-dialog.js'), /result\.reason==='not-zpl'\|\|result\.reason==='stopped'\?result\.error:'File save cancelled\.'/);
});

// 2. Page Setup: without a separate paper size the paper IS the label.
function pageSetup({ enabled = false, stock, paper = '60' } = {}) {
  const source = read('gui/renderer.js');
  const code = source.slice(source.indexOf('function formatPageGapInput('), source.indexOf('window.readPageSetup=readPageSetup;'));
  const inputs = {}, el = id => inputs[id] || (inputs[id] = { value: '0', checked: false, disabled: false, hidden: false });
  const editing = { width_mm: 76, height_mm: 125, dpi: 203, stock, page: { enabled, width_mm: 76, height_mm: 125, rows: 1, columns: 1, left_mm: 0, right_mm: 0, top_mm: 0, bottom_mm: 0, gap_x_mm: 0, gap_y_mm: 0 }, elements: [] };
  el('pageEnabled').checked = enabled; el('pageTemplateManual').checked = true; el('pageW').value = paper; el('pageH').value = '125'; el('pageRows').value = '1'; el('pageCols').value = '1'; el('edW').value = '76'; el('edH').value = '125';
  const context = { editing, el, settings: { unit: 'mm' }, window: { PrintGeometry: require('../gui/print-geometry') }, document: Object.assign(new EventTarget(), { getElementById: () => null, activeElement: null }), mmToUnit: v => String(Number(v)), unitToMm: v => Number(v), mmPerUnit: () => 1, setEditorStatus() {}, pageSetupFocusedFieldId: () => null,
    pageFields: { pageW: 'width_mm', pageH: 'height_mm', pageTop: 'top_mm', pageBottom: 'bottom_mm', pageLeft: 'left_mm', pageRight: 'right_mm', pageGapX: 'gap_x_mm', pageGapY: 'gap_y_mm' } };
  vm.createContext(context); vm.runInContext(code, context);
  return { context, editing, inputs };
}

test('editing Paper width without a separate paper size resizes the label and the Layout field', () => {
  const p = pageSetup();
  p.context.readPageSetup({ paperEdited: 'pageW' });
  assert.equal(p.editing.width_mm, 60);
  assert.equal(p.editing.height_mm, 125);
  assert.equal(Number(p.inputs.edW.value), 60);
});

test('other Page Setup reads, a separate paper size, a catalog stock and an empty value keep the label size', () => {
  const other = pageSetup(); other.context.readPageSetup(); assert.equal(other.editing.width_mm, 76);
  const stock = pageSetup({ stock: { paper_width_mm: 90, paper_height_mm: 125 } }); stock.context.readPageSetup({ paperEdited: 'pageW' }); assert.equal(stock.editing.width_mm, 76);
  const zero = pageSetup({ paper: '0' }); zero.context.readPageSetup({ paperEdited: 'pageW' }); assert.equal(zero.editing.width_mm, 76);
});

test('the Page tab input handler tells readPageSetup which paper field was edited', () => {
  assert.match(read('gui/renderer.js'), /readPageSetup\(\{paperEdited:id==='pageW'\|\|id==='pageH'\?id:null\}\)===false/);
});

// 3. Print dialog: an open menu must not move the button under the pointer before the click lands.
test('Print dialog closes its menus on click, not on pointerdown, and resets aria-expanded', () => {
  const line = read('gui/print-dialog.js').split('\n').find(text => /d\.addEventListener\('(pointerdown|click)',event=>\{if\(!event\.target\.closest\('\.pd-more'\)\)/.test(text));
  assert.ok(line, 'menu dismissal listener');
  const listeners = {}, attributes = {};
  const moreMenu = { hidden: false }, overflowMenu = { hidden: false };
  const button = name => ({ setAttribute: (key, value) => { attributes[name + ':' + key] = value; } });
  const d = { addEventListener: (type, fn) => { listeners[type] = fn; }, querySelector: selector => button(selector) };
  vm.runInNewContext(line, { d, moreMenu, overflowMenu });
  assert.equal(listeners.pointerdown, undefined);
  listeners.click({ target: { closest: () => null } });
  assert.equal(moreMenu.hidden, true);
  assert.equal(overflowMenu.hidden, true);
  assert.equal(attributes['#pdMore:aria-expanded'], 'false');
  assert.equal(attributes['#pdOverflow:aria-expanded'], 'false');
});
