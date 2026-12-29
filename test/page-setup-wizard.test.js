'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { JSDOM } = require('jsdom');

function harness() {
  const dom = new JSDOM('<button id="setupWizard" disabled aria-describedby="x">Wizard</button><div class="row"><input id="pageW"></div>', { runScripts: 'outside-only' });
  const w = dom.window;
  dom.window.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  dom.window.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
  for (const file of ['stock-catalog', 'stock-apply']) w.eval(fs.readFileSync(path.join(__dirname, '../gui', file + '.js'), 'utf8'));
  w.eval(`
    var editing = { width_mm: 100, height_mm: 50, dpi: 203, page: { enabled: false }, stock: {} };
    var log = [];
    function measureUnit(){return 'mm';} function measureDpi(){return 203;}
    function mmToUnit(v){return Number(v);} function unitToMm(v){return Number(v);} function unitSuffix(){return 'mm';}
    function readEditorIntoDraft(){log.push('read');} function pushSnapshot(){log.push('snapshot');}
    function refreshEditorUI(){log.push('refreshUI');} function touchEditor(){log.push('touch');}
    function refreshPageSetup(){log.push('refreshSetup');}
  `);
  const source=fs.readFileSync(path.join(__dirname, '../gui/renderer.js'),'utf8');
  w.el=id=>w.document.getElementById(id);
  w.eval(source.slice(source.indexOf('function applyPageLayoutAction('),source.indexOf('function readPageFieldMm('))+
    source.slice(source.indexOf('function pageLayoutProblem('),source.indexOf('function rejectLayoutEdit(')));
  w.eval(fs.readFileSync(path.join(__dirname, '../gui/page-setup-wizard.js'), 'utf8'));
  return w;
}

test('Wizard button is enabled and opens the Page Setup Wizard', () => {
  const w = harness(), button = w.document.getElementById('setupWizard');
  assert.equal(button.disabled, false);
  assert.equal(button.hasAttribute('aria-describedby'), false);
  button.click();
  assert.equal(w.document.getElementById('pageSetupWizard').hasAttribute('open'), true);
  assert.ok(w.document.getElementById('pswStock').options.length > 0, 'predefined stocks are listed');
});

test('Finish with a predefined stock applies its size, rows, columns and name to the document', () => {
  const w = harness();
  w.document.getElementById('setupWizard').click();
  w.document.querySelector('[name=pswMode][value=predefined]').click();
  const list = w.document.getElementById('pswStock');
  list.selectedIndex = 1;
  const stock = w.QLabelStockCatalog.getStock(w.document.getElementById('pswCategory').value, list.value);
  w.document.getElementById('pswFinish').click();
  const doc = w.eval('editing');
  assert.equal(doc.width_mm, stock.width_mm);
  assert.equal(doc.height_mm, stock.height_mm);
  assert.equal(doc.page.rows, stock.rows);
  assert.equal(doc.page.columns, stock.columns);
  assert.equal(doc.stock.name, stock.name);
  assert.equal(w.document.getElementById('pageSetupWizard').hasAttribute('open'), false);
  const log = w.eval('log');
  assert.ok(log.indexOf('snapshot') >= 0 && log.indexOf('refreshSetup') > log.indexOf('snapshot'), 'undo snapshot first, then Page Setup refresh');
});

test('Custom settings go through Items per Page and Dimensions and set the page grid', () => {
  const w = harness(), d = w.document, $ = id => d.getElementById(id);
  d.getElementById('setupWizard').click();
  d.querySelector('[name=pswMode][value=custom]').checked = true;
  d.querySelector('[name=pswMode][value=custom]').dispatchEvent(new w.Event('change'));
  $('pswNext').click();
  assert.equal($('pswTitle').textContent, 'Items per Page');
  $('pswCols').value = 2; $('pswRows').value = 3; $('pswNext').click();
  assert.equal($('pswTitle').textContent, 'Dimensions');
  $('pswWidth').value = 40; $('pswHeight').value = 30; $('pswLeft').value = 5; $('pswTop').value = 4; $('pswGapX').value = 2; $('pswGapY').value = 1;
  $('pswNext').click();
  assert.equal($('pswTitle').textContent, 'Finished');
  $('pswFinish').click();
  const doc = w.eval('editing');
  assert.equal(doc.width_mm, 40); assert.equal(doc.height_mm, 30);
  assert.equal(doc.page.columns, 2); assert.equal(doc.page.rows, 3);
  assert.equal(doc.page.width_mm, 40 * 2 + 5 * 2 + 2);
  assert.equal(doc.page.height_mm, 30 * 3 + 4 * 2 + 2);
  assert.equal(doc.page.enabled, true);
  assert.equal(doc.stock.name, 'Custom');
});

test('Custom settings reject a zero item size and leave the document unchanged', () => {
  const w = harness(), d = w.document, $ = id => d.getElementById(id);
  d.getElementById('setupWizard').click();
  d.querySelector('[name=pswMode][value=custom]').checked = true;
  d.querySelector('[name=pswMode][value=custom]').dispatchEvent(new w.Event('change'));
  $('pswNext').click(); $('pswNext').click();
  $('pswWidth').value = 0; $('pswFinish').click();
  assert.match($('pswError').textContent, /greater than zero/);
  assert.equal(w.eval('editing.width_mm'), 100);
  assert.equal(d.getElementById('pageSetupWizard').hasAttribute('open'), true);
});

test('Wizard shows two decimals while keeping untouched physical dimensions', () => {
  const w=harness();w.eval(`measureUnit=()=> 'in'; mmToUnit=v=>Number((v/25.4).toFixed(4)); unitToMm=v=>Number(v)*25.4; editing.width_mm=105.6;editing.height_mm=103.6;`);
  const d=w.document;d.getElementById('setupWizard').click();d.querySelector('[name=pswMode][value=custom]').checked=true;
  assert.equal(d.getElementById('pswWidth').value,'4.16');assert.equal(d.getElementById('pswHeight').value,'4.08');
  d.getElementById('pswFinish').click();assert.equal(w.eval('editing.width_mm'),105.6);assert.equal(w.eval('editing.height_mm'),103.6);
});

test('Cancel closes the wizard without touching the document', () => {
  const w = harness();
  w.document.getElementById('setupWizard').click();
  w.document.getElementById('pswCancel').click();
  assert.equal(w.document.getElementById('pageSetupWizard').hasAttribute('open'), false);
  assert.equal(w.eval('log.length'), 0);
});

test('Page Setup loads the wizard script and no longer says it is unavailable', () => {
  const setup = fs.readFileSync(path.join(__dirname, '../gui/page-setup.js'), 'utf8');
  const defer = fs.readFileSync(path.join(__dirname, '../gui/document-launch-defer.js'), 'utf8');
  assert.doesNotMatch(setup, /setup wizard is not available/i);
  assert.match(setup, /<button id="setupWizard" type="button" title="Open the Page Setup Wizard">/);
  assert.ok(defer.includes("'page-setup.js','page-setup-wizard.js'"), 'wizard script loads right after Page Setup');
});

test('Fit paper to layout sizes the paper to hold every row, column, margin and gap', () => {
  const w = harness();
  w.eval('editing.width_mm = 40; editing.height_mm = 30; editing.page = { enabled: true, rows: 2, columns: 3, left_mm: 5, right_mm: 5, top_mm: 4, bottom_mm: 4, gap_x_mm: 2, gap_y_mm: 1, manual_template: true, width_mm: 70, height_mm: 50 };');
  assert.equal(w.PageSetupWizard.fitPaperToLayout(), true);
  const page = w.eval('editing.page');
  assert.equal(page.width_mm, 5 + 5 + 3 * 40 + 2 * 2);
  assert.equal(page.height_mm, 4 + 4 + 2 * 30 + 1);
  assert.equal(page.rows, 2);
  assert.equal(page.columns, 3);
  assert.ok(w.eval('log').includes('snapshot'), 'one undo step is recorded');
  const status = w.document.getElementById('pageFitPaperStatus');
  assert.equal(status.getAttribute('role'), 'status');
  assert.equal(status.textContent, 'Paper size: 70 × 50 mm → 134 × 69 mm.');
  w.document.getElementById('pageFitPaper').click();
  assert.equal(status.textContent, 'Paper already fits: 134 × 69 mm.');
});
