'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const Ruler = require('../gui/sticker-ruler');
const library = require('../gui/own-template-library');

const ticks = (elements, axis) => elements.filter(e => e.type === 'box' && (axis === 'x' ? e.y_mm === 0 : e.x_mm === 0 && e.height_mm < e.width_mm));

test('millimetre ruler puts a mark centred on every millimetre of both edges', () => {
  const elements = Ruler.build(70, 49.6, 'mm');
  const top = ticks(elements, 'x'), left = ticks(elements, 'y');
  assert.equal(top.length, 71, '0..70 mm across the width');
  for (const [i, mark] of top.entries()) {
    const centre = i === 0 ? Ruler.TICK_MM / 2 : i === 70 ? 70 - Ruler.TICK_MM / 2 : i;
    assert.ok(Math.abs(mark.x_mm + mark.width_mm / 2 - centre) < 1e-9, `mark ${i}`);
  }
  assert.equal(top[10].height_mm, 5, 'every 10 mm is the long mark');
  assert.equal(top[5].height_mm, 3.4);
  assert.equal(top[1].height_mm, 1.8);
  assert.deepEqual(left.map(mark => Math.round(mark.y_mm + mark.width_mm * 0 + Ruler.TICK_MM / 2)), Array.from({ length: 43 }, (_, i) => i + 7), 'height marks 7..49 mm (corner belongs to the top scale)');
  const labels = elements.filter(e => e.type === 'text').map(e => e.text);
  for (const value of ['10', '20', '30', '40', '50', '60']) assert.ok(labels.includes(value), `label ${value}`);
  assert.ok(labels.includes('STICKER RULER (mm)'));
});

test('inch ruler marks every sixteenth and labels whole and half inches', () => {
  const elements = Ruler.build(101.6, 76.2, 'in');
  const top = ticks(elements, 'x');
  assert.equal(top.length, 65, '0..4 in in sixteenths');
  assert.ok(Math.abs(top[16].x_mm + Ruler.TICK_MM / 2 - 25.4) < 1e-9, '1 in mark at 25.4 mm');
  assert.equal(top[16].height_mm, 5);
  assert.equal(top[8].height_mm, 3.6);
  const labels = elements.filter(e => e.type === 'text').map(e => e.text);
  for (const value of ['0.5', '1', '1.5', '2', '3']) assert.ok(labels.includes(value), `label ${value}`);
  assert.ok(labels.includes('STICKER RULER (in)'));
});

test('every ruler object stays on the label, is black only and has a unique typed name', () => {
  for (const [w, h, unit] of [[100, 100, 'mm'], [101.6, 101.6, 'in'], [70, 49.6, 'mm'], [25.4, 12.7, 'in'], [10, 10, 'mm']]) {
    const elements = Ruler.build(w, h, unit), names = new Set();
    for (const e of elements) {
      assert.ok(e.x_mm >= 0 && e.y_mm >= 0 && e.x_mm + e.width_mm <= w + 1e-9 && e.y_mm + e.height_mm <= h + 1e-9, `${w}x${h} ${unit} ${e.name}`);
      assert.match(e.name, /^(Box|Text) \d+$/);
      assert.ok(!names.has(e.name));names.add(e.name);
      for (const key of ['fill_color', 'stroke_color']) if (e[key] !== undefined) assert.equal(e[key], '#000000');
    }
  }
  assert.throws(() => Ruler.build(5, 50, 'mm'), /at least 10/);
  assert.throws(() => Ruler.build(50, 50, 'cm'), /mm or in/);
});

test('library offers a millimetre and an inch ruler that print at actual size', () => {
  const mm = library.templates.find(item => item.id === 'qlabel:sticker-ruler-mm'), inch = library.templates.find(item => item.id === 'qlabel:sticker-ruler-in');
  assert.ok(mm && inch);
  assert.deepEqual([mm.ruler_unit, mm.print_actual_size, mm.sizes], ['mm', true, '100 x 100 mm']);
  assert.deepEqual([inch.ruler_unit, inch.print_actual_size, inch.sizes], ['in', true, '4" x 4"']);
  assert.deepEqual(mm.elements, Ruler.build(100, 100, 'mm'), 'library card is the builder output');
});

test('New Label wizard rebuilds a ruler for the chosen size and keeps actual-size printing', () => {
  const source = fs.readFileSync(path.join(__dirname, '../gui/new-label-wizard.js'), 'utf8');
  assert.match(source, /selectedLibraryTemplate\?\.ruler_unit\)\{if\(window\.StickerRuler\)tpl\.elements=window\.StickerRuler\.build\(g\.width,g\.height,selectedLibraryTemplate\.ruler_unit\);tpl\.print_actual_size=true;/);
  const loader = fs.readFileSync(path.join(__dirname, '../gui/document-launch-defer.js'), 'utf8');
  assert.ok(loader.indexOf("'sticker-ruler.js'") >= 0 && loader.indexOf("'sticker-ruler.js'") < loader.indexOf("'own-template-library.js'"), 'builder loads before the library');
  assert.match(loader, /loadScript\('sticker-ruler\.js'\);await window\.QLabelStartup\.loadScript\('own-template-library\.js'\)/);
});

function rulerJob(extra = {}) {
  const { preparePrintJob } = require('../lib/print-job');
  const PG = require('../gui/print-geometry');
  const connection = { type: 'printer', printer: 'Ruler Test Printer' };
  const settings = { printCalibration: { offsetX: 0, offsetY: 0, scaleX: 101.5, scaleY: 100 }, printerProfiles: { [connection.printer]: { length_dots: 1191, dots_per_mm: 24, label_height_mm: 1191 / 24, tracking: 'gap/notch', width_mm: 74, gap_y_mm: 0 } }, ...extra };
  const doc = { name: 'ruler', dpi: 609.6, width_mm: 74, height_mm: 60, margin_mm: { top: 0, bottom: 0, left: 0, right: 0 }, media_tracking: 'Y', print_actual_size: true, ruler_unit: 'mm', elements: Ruler.build(74, 60, 'mm') };
  const prepared = preparePrintJob({ template: doc, connection, data: {}, copies: 1 }, settings);
  // A page bitmap with one ink column at 70 mm (1680 dots) stands in for the rasterized ruler.
  const w = 74 * 24, h = 60 * 24, stride = Math.ceil(w / 8), bytes = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) bytes[y * stride + (1680 >> 3)] |= 128 >> (1680 & 7);
  const image = PG.sheetImageElement({ cells: 1, originX: 0, originY: 0, paperW: 74, paperH: 60 }, { width: w, height: h, hex: bytes.toString('hex') });
  const sheet = PG.fitSheetToMeasuredMedia(JSON.parse(JSON.stringify(prepared.template)), image);
  const job = preparePrintJob({ template: doc, connection, data: {}, copies: 1, recordTemplates: [{ data: {}, template: sheet }] }, settings);
  return { prepared, sheet, zpl: job.zpl.toString('latin1'), job };
}

test('a ruler prints 1:1: no fit to the measured sticker and no stored calibration scale', () => {
  const { prepared, sheet, zpl, job } = rulerJob();
  assert.equal(prepared.template.print_media.fit, 'none');
  assert.equal(sheet.elements[0].width_mm, 74, 'bitmap keeps its own width');
  assert.equal(sheet.elements[0].height_mm, 60, 'bitmap is not squeezed into the 49.6 mm label');
  assert.ok(Math.abs(sheet.height_mm - 1191 / (600 / 25.4)) < 1e-9, 'page stops at the measured label length (a 600 dpi head is 23.622 dots per mm)');
  assert.deepEqual(job.calibration, { offsetX: 0, offsetY: 0, scaleX: 100, scaleY: 100 }, 'stored 101.5% scale is not applied');
  const g = zpl.match(/\^FO(\d+),(\d+)\^GFA,\d+,\d+,(\d+),([0-9A-F]+)/);
  assert.deepEqual([g[1], g[2]], ['0', '0']);
  const stride = Number(g[3]), row = Buffer.from(g[4].slice(0, stride * 2), 'hex');
  let ink = -1;for (let x = 0; x < stride * 8; x++) if (row[x >> 3] & (128 >> (x & 7))) ink = x;
  assert.equal(ink, 1654, 'the 70 mm mark lands at dot 1654 (23.622 dots per mm)');
});

test('a ruler ignores a saved photo alignment and its size-change guard', () => {
  const registrations = { 'Ruler Test Printer': { other: { enabled: true, offsetX: 1, offsetY: 1, scaleX: 99, scaleY: 99 } } };
  const { job } = rulerJob({ printRegistrations: registrations });
  assert.equal(job.registration, null);
});

test('ordinary labels still use the stored calibration and the measured fit', () => {
  const { preparePrintJob } = require('../lib/print-job');
  const connection = { type: 'printer', printer: 'Ruler Test Printer' };
  const settings = { printCalibration: { offsetX: 0, offsetY: 0, scaleX: 101.5, scaleY: 100 }, printerProfiles: { [connection.printer]: { length_dots: 1191, dots_per_mm: 24, label_height_mm: 1191 / 24, tracking: 'gap/notch', width_mm: 74, gap_y_mm: 0 } } };
  const doc = { name: 'label', dpi: 609.6, width_mm: 70, height_mm: 50, margin_mm: { top: 0, bottom: 0, left: 0, right: 0 }, media_tracking: 'Y', elements: [{ type: 'box', x_mm: 1, y_mm: 1, width_mm: 60, height_mm: 40, thickness_mm: 1 }] };
  const job = preparePrintJob({ template: doc, connection, data: {}, copies: 1 }, settings);
  assert.equal(job.calibration.scaleX, 101.5);
  assert.equal(job.template.print_media.fit, 'fill');
});
