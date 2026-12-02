'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function load() {
  const context = { window: {} };
  vm.runInContext(fs.readFileSync(require.resolve('../gui/stock-catalog-ui.js'), 'utf8'), vm.createContext(context));
  vm.runInContext(fs.readFileSync(require.resolve('../gui/stock-catalog.js'), 'utf8'), vm.createContext(context));
  return context.window;
}

test('label printers start on the inch roll group', () => {
  const w = load();
  const cat = w.QLabelStockCatalog;
  for (const printer of ['ZDesigner ZT411-600dpi ZPL', 'Zebra ZD421 (203 dpi)', 'ZT610']) {
    assert.equal(w.StockCatalogUi.defaultStockCategoryForPrinter(printer, cat), 'Roll labels (inch)', printer);
  }
  assert.ok(cat.getStocks('Roll labels (inch)').some((stock) => stock.name === '4 x 6 in'));
});

test('generic and page printers start on the A4 sheet group', () => {
  const w = load();
  const cat = w.QLabelStockCatalog;
  for (const printer of ['AnyDesk Printer', 'OneNote (Desktop)', 'Microsoft Print to PDF', '']) {
    assert.equal(w.StockCatalogUi.defaultStockCategoryForPrinter(printer, cat), 'Sheet labels (A4)', printer || '(no printer)');
  }
  const stock = cat.getStock('Sheet labels (A4)', '2 x 7 (99.1 x 38.1 mm)');
  assert.ok(stock);
  assert.equal(stock.columns, 2);
  assert.equal(stock.rows, 7);
});

test('the default falls back to the first group when the preferred groups are missing, and to nothing without a catalog', () => {
  const w = load();
  assert.equal(w.StockCatalogUi.defaultStockCategoryForPrinter('Zebra ZT411', { getManufacturers: () => ['Other group'] }), 'Other group');
  assert.equal(w.StockCatalogUi.defaultStockCategoryForPrinter('Microsoft Print to PDF', { getManufacturers: () => ['Other group'] }), 'Other group');
  assert.equal(w.StockCatalogUi.defaultStockCategoryForPrinter('Zebra ZT411', undefined), '');
  assert.equal(w.StockCatalogUi.defaultStockCategoryForPrinter('Zebra ZT411', { getManufacturers: () => [] }), '');
});

test('group list is not filtered by printer name', () => {
  const w = load();
  const all = w.QLabelStockCatalog.getManufacturers();
  assert.deepEqual(w.StockCatalogUi.sortManufacturersForPrinter(all, 'AnyDesk Printer'), all);
  assert.deepEqual(w.StockCatalogUi.sortManufacturersForPrinter(all, 'ZDesigner ZT411-600dpi ZPL'), all);
});

test('roll sizes get a rounded preview radius and round sizes become ellipses', () => {
  const w = load();
  vm.runInContext(fs.readFileSync(require.resolve('../gui/stock-apply.js'), 'utf8'), vm.createContext({ window: w }));
  const roll = w.QLabelStockCatalog.getStock('Roll labels (inch)', '4 x 6 in');
  assert.ok(roll);
  assert.equal(w.StockApply.resolveLabelShapeFromStock(roll).label_shape, 'rounded');
  assert.equal(w.StockApply.resolveLabelShapeFromStock(w.QLabelStockCatalog.getStock('Roll labels (mm)', 'Round 50 mm')).label_shape, 'ellipse');
});

test('stock names are shown as they are: the display-name formatter of the old catalog is gone', () => {
  const w = load();
  assert.equal(w.StockCatalogUi.formatStockDisplayName, undefined);
  const source = ['new-label-wizard.js', 'workspace-modals.js'].map((file) => fs.readFileSync(require.resolve('../gui/' + file), 'utf8')).join('\n');
  assert.doesNotMatch(source, /formatStockDisplayName/);
});
