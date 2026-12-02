'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function load() {
  const context = { window: {} };
  vm.runInContext(fs.readFileSync(require.resolve('../gui/stock-apply.js'), 'utf8'), vm.createContext(context));
  vm.runInContext(fs.readFileSync(require.resolve('../gui/stock-catalog.js'), 'utf8'), vm.createContext(context));
  return context.window;
}

test('applyCatalogStockToTemplate sets page size and roll metadata from the catalog record', () => {
  const w = load();
  const stock = w.QLabelStockCatalog.getStock('Roll labels (mm)', '100 x 150 mm');
  const template = { width_mm: 10, height_mm: 10, page: { enabled: true, width_mm: 10, height_mm: 10, rows: 1, columns: 1 } };
  w.StockApply.applyCatalogStockToTemplate(template, stock);
  assert.equal(template.page.width_mm, stock.paper_width_mm);
  assert.equal(template.page.height_mm, stock.paper_height_mm);
  assert.equal(template.width_mm, stock.width_mm);
  assert.equal(template.stock.name, '100 x 150 mm');
  assert.equal(template.stock.manufacturer, 'Roll labels (mm)');
  assert.equal(template.stock.printer_type, 'Roll');
  assert.equal(template.stock.paper_width_mm, stock.paper_width_mm);
  const roundTrip = w.StockApply.catalogStockFromTemplate(template);
  assert.equal(roundTrip.printer_type, 'Roll');
  assert.equal(roundTrip.paper_width_mm, stock.paper_width_mm);
});

test('an inch roll keeps its page size and gets the rounded roll preview shape', () => {
  const w = load();
  const stock = w.QLabelStockCatalog.getStock('Roll labels (inch)', '4 x 6 in');
  assert.ok(stock, 'the catalog contains the 4 x 6 inch roll');
  const template = { width_mm: 1, height_mm: 1, page: { enabled: true, width_mm: 1, height_mm: 1, rows: 1, columns: 1 } };
  w.StockApply.applyCatalogStockToTemplate(template, stock);
  assert.equal(template.width_mm, stock.width_mm);
  assert.equal(template.height_mm, stock.height_mm);
  assert.equal(template.page.width_mm, stock.paper_width_mm);
  assert.equal(template.page.height_mm, stock.paper_height_mm);
  assert.equal(template.page.left_mm, stock.margin_left_mm);
  assert.equal(template.label_shape, 'rounded');
  assert.ok(Math.abs(template.corner_radius_mm - 3.175) < 0.001, 'corners are 8% of the short side, at most 1/8 inch');
});

test('resolveLabelShapeFromStock rounds roll rectangles and keeps round labels as ellipses', () => {
  const w = load();
  const shape = w.StockApply.resolveLabelShapeFromStock(w.QLabelStockCatalog.getStock('Roll labels (mm)', '40 x 30 mm'));
  assert.equal(shape.label_shape, 'rounded');
  assert.ok(shape.corner_radius_mm > 0);
  assert.ok(Math.abs(shape.corner_radius_mm - 2.4) < 1e-9, 'a 30 mm short side gives 8%');
  assert.equal(w.StockApply.resolveLabelShapeFromStock(w.QLabelStockCatalog.getStock('Roll labels (inch)', 'Round 2 in')).label_shape, 'ellipse');
});

test('a sheet size applies its page, margins, gaps and counts and survives the round trip', () => {
  const w = load();
  const stock = w.QLabelStockCatalog.getStock('Sheet labels (A4)', '2 x 7 (99.1 x 38.1 mm)');
  const template = { width_mm: 1, height_mm: 1 };
  w.StockApply.applyCatalogStockToTemplate(template, stock);
  assert.deepEqual(
    [template.page.width_mm, template.page.height_mm, template.page.columns, template.page.rows, template.page.left_mm, template.page.top_mm, template.page.gap_x_mm, template.page.gap_y_mm],
    [210, 297, 2, 7, 4.65, 15.15, 2.5, 0],
  );
  assert.equal(template.stock.printer_type, 'Page');
  const roundTrip = w.StockApply.catalogStockFromTemplate(template);
  assert.equal(roundTrip.printer_type, 'Page');
  assert.equal(roundTrip.columns, 2);
  assert.equal(roundTrip.rows, 7);
  assert.equal(roundTrip.margin_left_mm, 4.65);
});
