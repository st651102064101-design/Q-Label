'use strict';
// One row and one column means the label is the whole sheet (paper minus page margins).
// These tests cover the pure geometry that the editor, Page Setup, Print Preview, PDF export and printing share.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const geometry = require('../gui/print-geometry');
const TemplateScaling = require('../gui/template-scaling');

const page = (extra = {}) => ({ enabled: true, manual_template: true, width_mm: 75, height_mm: 53, rows: 1, columns: 1, left_mm: 0, right_mm: 0, top_mm: 0, bottom_mm: 0, gap_x_mm: 0, gap_y_mm: 0, ...extra });
const legacy = (extra = {}) => ({
  name: 'legacy', width_mm: 33.3, height_mm: 22.7, dpi: 203, page: page(extra.page),
  elements: [
    { type: 'box', x_mm: 2, y_mm: 1, width_mm: 29, height_mm: 20, thickness_mm: 1 },
    { type: 'text', x_mm: 6, y_mm: 8, text: 'Fill', font_size_pt: 12, text_box_width_mm: 20, text_box_height_mm: 6, text_runs: [{ start: 0, end: 2, font_size_pt: 18 }] },
    { type: 'barcode128', x_mm: 3, y_mm: 10, width_mm: 20, bar_height_mm: 6, module_width: 2, text: '12345' },
  ],
  ...extra.root,
});

test('a single-cell page is one label that fills the paper inside its margins', () => {
  assert.deepEqual(geometry.sheetLabelSize({ page: page() }), { width_mm: 75, height_mm: 53 });
  const margined = geometry.sheetLabelSize({ page: page({ left_mm: 1.27, right_mm: 1.27, top_mm: 2, bottom_mm: 3 }) });
  assert.ok(Math.abs(margined.width_mm - 72.46) < 1e-9 && Math.abs(margined.height_mm - 48) < 1e-9);
  assert.deepEqual(geometry.sheetLabelSize({ page: page({ left_mm: 1, right_mm: 4 }) }), { width_mm: 70, height_mm: 53 }, 'asymmetric margins are subtracted separately');
});

test('there is no single sheet without a separate page or with more than one cell', () => {
  assert.equal(geometry.sheetLabelSize({ width_mm: 50, height_mm: 30 }), null, 'no page object');
  assert.equal(geometry.sheetLabelSize({ page: page({ enabled: false }) }), null, 'separate page switched off');
  assert.equal(geometry.sheetLabelSize({ page: page({ columns: 2 }) }), null, 'two columns split the paper');
  assert.equal(geometry.sheetLabelSize({ page: page({ rows: 3 }) }), null, 'three rows split the paper');
  assert.equal(geometry.sheetLabelSize({ page: page({ left_mm: 40, right_mm: 40 }) }), null, 'margins that leave no label');
  assert.equal(geometry.sheetLabelSize({ page: page({ width_mm: undefined }) }), null, 'unknown paper width');
});

test('a template left smaller than its sheet is fitted and the artwork keeps filling the label', () => {
  const source = legacy(), before = JSON.stringify(source);
  const fitted = geometry.fitTemplateToSheet(source);
  assert.equal(JSON.stringify(source), before, 'the source document is not modified');
  assert.equal(fitted.scaled, true);
  assert.deepEqual(fitted.from, { width_mm: 33.3, height_mm: 22.7 });
  assert.deepEqual(fitted.to, { width_mm: 75, height_mm: 53 });
  const out = fitted.template, sx = 75 / 33.3, sy = 53 / 22.7;
  assert.equal(out.width_mm, 75);
  assert.equal(out.height_mm, 53);
  const [box, text, bars] = out.elements;
  assert.ok(Math.abs(box.x_mm - 2 * sx) < 1e-9 && Math.abs(box.width_mm - 29 * sx) < 1e-9, 'box x and width follow the width ratio');
  assert.ok(Math.abs(box.y_mm - 1 * sy) < 1e-9 && Math.abs(box.height_mm - 20 * sy) < 1e-9, 'box y and height follow the height ratio');
  assert.ok(Math.abs(box.thickness_mm - 1 * sx) < 1e-9, 'line width scales with the label width');
  const uniform = Math.min(sx, sy);
  assert.ok(Math.abs(text.font_size_pt - 12 * uniform) < 1e-9, 'text keeps its proportions');
  assert.ok(Math.abs(text.text_runs[0].font_size_pt - 18 * uniform) < 1e-9, 'per-character sizes scale with the text');
  assert.ok(Math.abs(text.text_box_width_mm - 20 * uniform) < 1e-9, 'text box scales with the text');
  assert.ok(Math.abs(bars.x_mm - 3 * sx) < 1e-9 && bars.module_width > 2, 'barcode moves and widens with the label');
  assert.deepEqual(out.page, source.page, 'the page layout is not touched');
});

test('fitting is idempotent and leaves a consistent template alone', () => {
  const fitted = geometry.fitTemplateToSheet(legacy());
  assert.equal(geometry.fitTemplateToSheet(fitted.template), null, 'a second pass changes nothing');
  assert.equal(geometry.fitTemplateToSheet({ ...legacy(), width_mm: 75, height_mm: 53 }), null, 'already the paper size');
  assert.equal(geometry.fitTemplateToSheet({ ...legacy(), width_mm: 75.004, height_mm: 52.996 }), null, 'a rounding difference is not a mismatch');
  assert.equal(geometry.fitTemplateToSheet(legacy({ page: { columns: 2 } })), null, 'multi-cell sheets keep their cell size');
  assert.equal(geometry.fitTemplateToSheet(legacy({ page: { enabled: false } })), null, 'no separate page, nothing to fit');
});

test('page margins shrink the fitted label and the offset stays with the page', () => {
  const fitted = geometry.fitTemplateToSheet(legacy({ page: { left_mm: 1.27, right_mm: 1.27, top_mm: 2, bottom_mm: 2 } }));
  assert.ok(Math.abs(fitted.template.width_mm - (75 - 2.54)) < 1e-9);
  assert.ok(Math.abs(fitted.template.height_mm - 49) < 1e-9);
  const layout = geometry.paperLayout(fitted.template);
  assert.deepEqual([layout.originX, layout.originY, layout.paperW, layout.paperH, layout.cells], [1.27, 2, 75, 53, 1]);
});

test('artwork can be left unscaled and a template without a size only gets the sheet size', () => {
  const kept = geometry.fitTemplateToSheet(legacy(), { scaleArtwork: false });
  assert.equal(kept.scaled, false);
  assert.deepEqual([kept.template.width_mm, kept.template.height_mm], [75, 53]);
  assert.deepEqual(kept.template.elements, legacy().elements);
  const unknown = geometry.fitTemplateToSheet({ ...legacy(), width_mm: undefined, height_mm: 0 });
  assert.equal(unknown.scaled, false, 'a zero or missing old size cannot be scaled from');
  assert.deepEqual([unknown.template.width_mm, unknown.template.height_mm], [75, 53]);
});

test('every page and design of a multi-page document is fitted with the label', () => {
  const source = legacy();
  source.template_pages = [{ design: { elements: [{ type: 'box', x_mm: 4, y_mm: 2, width_mm: 10, height_mm: 8, thickness_mm: 0.5 }] } }];
  source.designs = { back: { elements: [{ type: 'box', x_mm: 1, y_mm: 1, width_mm: 5, height_mm: 5, thickness_mm: 0.5 }] } };
  const out = geometry.fitTemplateToSheet(source).template, sx = 75 / 33.3;
  assert.ok(Math.abs(out.template_pages[0].design.elements[0].x_mm - 4 * sx) < 1e-9);
  assert.ok(Math.abs(out.designs.back.elements[0].width_mm - 5 * sx) < 1e-9);
});

test('per-character text sizes are part of template scaling', () => {
  const result = TemplateScaling.scaleDocument({ width_mm: 10, height_mm: 10, elements: [{ type: 'text', x_mm: 0, y_mm: 0, font_size_pt: 10, text_runs: [{ start: 0, end: 1, font_size_pt: 20, bold: true }] }] }, { width_mm: 10, height_mm: 10 }, { width_mm: 20, height_mm: 20 });
  assert.equal(result.ok, true);
  assert.equal(result.document.elements[0].font_size_pt, 20);
  assert.deepEqual(result.document.elements[0].text_runs, [{ start: 0, end: 1, font_size_pt: 40, bold: true }]);
});

test('opening a document and editing the page both keep the single-sheet rule', () => {
  const renderer = fs.readFileSync(path.join(__dirname, '../gui/renderer.js'), 'utf8');
  const open = renderer.slice(renderer.indexOf('function openEditor('), renderer.indexOf('function openEditor(') + 6000);
  assert.match(open, /PrintGeometry\.fitTemplateToSheet\(editing\)/, 'openEditor repairs an old, smaller template');
  const read = renderer.slice(renderer.indexOf('function readPageSetup('), renderer.indexOf('window.readPageSetup=readPageSetup'));
  assert.match(read, /applySingleSheetTemplate\(p,/, 'Page Setup edits move the label with the paper');
  const dialog = fs.readFileSync(path.join(__dirname, '../gui/page-setup.js'), 'utf8');
  assert.doesNotMatch(dialog, /__templateSizeTouched/, 'no hidden flag decides whether the label follows the paper');
});

test('a catalog stock keeps its own label size, even when the roll is wider than one label', () => {
  const vm = require('node:vm');
  const sandbox = { window: {}, globalThis: {} };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../gui/stock-catalog.js'), 'utf8'), sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../gui/stock-apply.js'), 'utf8'), sandbox);
  const catalog = sandbox.window.QLabelStockCatalog, apply = sandbox.StockApply || sandbox.window.StockApply || sandbox.globalThis.StockApply;
  assert.ok(catalog && apply, 'catalog and stock apply helpers load');
  let single = 0, wider = 0;
  for (const maker of catalog.getManufacturers()) {
    for (const stock of catalog.getStocks(maker)) {
      if ((Number(stock.rows) || 1) * (Number(stock.columns) || 1) !== 1) continue;
      const template = apply.applyCatalogStockToTemplate({ name: 't', width_mm: 50, height_mm: 30, dpi: 203, elements: [{ type: 'box', x_mm: 1, y_mm: 1, width_mm: 10, height_mm: 5 }] }, stock);
      single++;
      if (Number(stock.paper_width_mm) - (Number(stock.margin_left_mm) || 0) - (Number(stock.margin_right_mm) || 0) - Number(stock.width_mm) > 2) wider++;
      assert.equal(geometry.sheetLabelSize(template), null, `${maker} ${stock.name} keeps the catalog label size`);
      assert.equal(geometry.fitTemplateToSheet(template), null, `${maker} ${stock.name} is not rescaled`);
    }
  }
  assert.ok(single > 0, `checked ${single} single-label stocks (${wider} on a roll wider than the label) from the current catalog`);
  // Stocks shaped like real catalog rows: a three-across roll recorded as one column, and a 4 x 6 roll with liner margins.
  const rolls = [
    { manufacturer: 'Fixture', name: 'wide roll', width_mm: 29.9974, height_mm: 29.9974, paper_width_mm: 100.9904, paper_height_mm: 29.9974, columns: 1, rows: 1, margin_left_mm: 2.4892, margin_right_mm: 2.4892, margin_top_mm: 0, margin_bottom_mm: 0, gap_x_mm: 0, gap_y_mm: 3.175, printer_type: 'Roll', shape: 0 },
    { manufacturer: 'Fixture', name: '4x6 roll', width_mm: 101.6, height_mm: 152.4, paper_width_mm: 104.775, paper_height_mm: 152.4, columns: 1, rows: 1, margin_left_mm: 1.5748, margin_right_mm: 1.5748, margin_top_mm: 0, margin_bottom_mm: 0, gap_x_mm: 0, gap_y_mm: 3.175, printer_type: 'Roll', shape: 0 },
  ];
  for (const stock of rolls) {
    const template = apply.applyCatalogStockToTemplate({ name: 't', width_mm: 50, height_mm: 30, dpi: 203, elements: [] }, stock);
    assert.equal(template.width_mm, stock.width_mm, stock.name + ' keeps the stock label width');
    assert.equal(geometry.sheetLabelSize(template), null, stock.name + ' is not forced to the paper size');
    assert.equal(geometry.fitTemplateToSheet(template), null, stock.name + ' is not rescaled');
  }
  // The same sheet without a catalog stock is a user-defined label: it fills the paper.
  const userDefined = { width_mm: 30, height_mm: 30, stock: { name: 'USER', type: 'die-cut' }, page: page({ width_mm: 100.99, height_mm: 30 }) };
  assert.deepEqual(geometry.sheetLabelSize(userDefined), { width_mm: 100.99, height_mm: 30 });
});
