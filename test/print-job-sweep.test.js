'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { preparePrintJob } = require('../lib/print-job');

const template = () => ({ name: 't', width_mm: 80, height_mm: 40, dpi: 203, elements: [{ id: 't1', type: 'text', x_mm: 5, y_mm: 5, width_mm: 40, height_mm: 6, text: '{{sn}}', font_family: 'Arial', font_size_pt: 12 }] });
const connection = { type: 'network', host: '127.0.0.1', port: 9100 };
const texts = job => [...job.zpl.toString().matchAll(/\^FD([^\^]*)\^FS/g)].map(match => match[1]);

test('an empty record list prints no label instead of a blank one', () => {
  assert.throws(() => preparePrintJob({ template: template(), connection, copies: 1, rows: [] }), /no selected records/);
  assert.deepEqual(texts(preparePrintJob({ template: template(), connection, copies: 1, rows: [{ sn: 'A' }, { sn: '' }] })), ['A', ''], 'a blank value still prints its record');
});

test('a serial start with leading zeros keeps its width', () => {
  const run = extra => texts(preparePrintJob({ template: template(), connection, copies: 1, data: { sn: 'x' }, serialization: { enabled: true, field: 'sn', start: '0099', step: '2', count: 3, ...extra } }));
  assert.deepEqual(run({}), ['0099', '0101', '0103']);
  assert.deepEqual(run({ start: '5', step: '2' }), ['5', '7', '9'], 'no padding without leading zeros');
  assert.deepEqual(run({ start: '0005', step: '-3' }), ['0005', '0002', '-1'], 'a negative number is not padded');
  assert.throws(() => run({ count: 0 }), /Serialized labels/); assert.throws(() => run({ start: 'abc' }), /serial field/);
});

test('page preview rotation parses the viewBox with a whitespace split, and a label size entry cannot become zero or not a number', () => {
  const preview = fs.readFileSync(path.join(__dirname, '../gui/modal-preview.js'), 'utf8');
  assert.ok(preview.includes(String.fromCharCode(92) + 's+/).map(Number)') && !preview.includes('.split(/s+/)'), 'viewBox split');
  const renderer = fs.readFileSync(path.join(__dirname, '../gui/renderer.js'), 'utf8');
  assert.match(renderer, /Number\.isFinite\(mm\) && mm > 0\) editing\.width_mm = mm/);
  assert.match(renderer, /Number\.isFinite\(mm\) && mm > 0\) editing\.height_mm = mm/);
});

test('the printer-resolution drawing of a barcode keeps the editor size, and is used only when it does', async () => {
  const { encode } = require('../lib/barcode-catalog');
  const spec = { bcid: 'code128', text: 'QL-0001', x_mm: 0.3, bar_height_mm: 12, show_text: true, sym: {}, hri: { gap_mm: 0.762 } };
  const editor = await encode(spec), printer = await encode({ ...spec, raster_scale: 8 });
  assert.ok(printer.bitmap_width > editor.bitmap_width * 2.4, 'about 8 pixels per point instead of 3');
  assert.ok(Math.abs(printer.physical_width_mm / editor.physical_width_mm - 1) < 0.025 && Math.abs(printer.physical_height_mm / editor.physical_height_mm - 1) < 0.025, 'same size in millimetres');
  assert.equal((await encode({ ...spec, raster_scale: 99 })).bitmap_width > 0, true, 'the scale is limited, not rejected');
  // data source barcodes get the printer drawing only for the printer (mode print), and fall back when the size would differ
  const { collectInputs } = require('../lib/source-adapters');
  const doc = { name: 't', dpi: 600, width_mm: 73.9, height_mm: 53.1, sourceDefinitions: { a: { id: 'a', name: 'A', kind: 'embedded', config: { value: 'QL-0001' }, dataType: { kind: 'text' }, transforms: [] } },
    elements: [{ id: 'e1', type: 'image', x_mm: 4, y_mm: 4, width_mm: editor.physical_width_mm, height_mm: editor.physical_height_mm, dataSourceRefs: ['a'], barcode_spec: spec }] };
  const forPrint = (await collectInputs(doc, { index: 0, data: {}, mode: 'print' }, {})).sourceBitmaps.e1, forScreen = (await collectInputs(doc, { index: 0, data: {}, mode: 'preview' }, {})).sourceBitmaps.e1;
  assert.ok(forPrint.bitmap_width > forScreen.bitmap_width * 2.4); assert.equal(forScreen.bitmap_width, editor.bitmap_width);
  const maxi = { ...doc, elements: [{ ...doc.elements[0], width_mm: 33, height_mm: 34.8, barcode_spec: { bcid: 'maxicode', text: 'Hello', show_text: true, x_mm: 0.3, sym: {}, hri: { gap_mm: 0.762 } } }] };
  const kept = (await collectInputs(maxi, { index: 0, data: {}, mode: 'print' }, {})).sourceBitmaps.e1;
  assert.ok(kept.bitmap_width < 400, 'MaxiCode would change size at the higher resolution, so it keeps the editor drawing');
});

test('a text object that reaches the printer-font path keeps its box and sizes the characters from the font size', () => {
  const run = el => preparePrintJob({ template: { name: 't', width_mm: 73.9, height_mm: 53.1, dpi: 600, elements: [el] }, connection: { type: 'network', host: '127.0.0.1', port: 9100, resolution_dpi: 600 }, copies: 1, data: {} }).zpl.toString();
  const styled = run({ id: 't', type: 'text', x_mm: 4, y_mm: 30, width_mm: 60, height_mm: 6, text: 'Hello', font_family: 'Arial', font_size_pt: 12 });
  assert.match(styled, /\^A0N,100,100\^FB1417,1,0,L,0\^FDHello\^FS/, '12 pt at 600 dpi is 100 dots, not 1417');
  assert.match(run({ id: 't', type: 'text', x_mm: 4, y_mm: 30, width_mm: 60, height_mm: 6, text: 'Hi', font_size_pt: 10, text_align: 'center' }), /\^A0N,83,83\^FB1417,1,0,C,0/);
  assert.match(run({ id: 't', type: 'text', x_mm: 4, y_mm: 30, height_mm: 4, text: 'Hello' }), /\^FT\d+,\d+\^A0N,94,71\^FDHello/, 'a legacy text keeps its character width');
});

test('darkness and speed are checked before they become ~SD and ^PR commands', () => {
  const run = extra => preparePrintJob({ template: template(), connection, copies: 1, data: { sn: 'x' }, ...extra }).zpl.toString();
  assert.match(run({ darkness: 8, speed: 2 }), /~SD8[\s\S]*\^PR2/); assert.match(run({ darkness: '10.5', speed: '3' }), /~SD10\.5/);
  assert.ok(!/~SD|\^PR/.test(run({ darkness: '', speed: null })), 'unset values are left to the printer');
  for (const [darkness, speed] of [[99, 2], [-1, 2], ['abc', 2]]) assert.throws(() => run({ darkness, speed }), /Darkness must be a number from 0 to 30/);
  for (const speed of [0, 99, 2.5]) assert.throws(() => run({ darkness: 10, speed }), /Speed must be a whole number from 1 to 14/);
});

test('a printer calibrated on other stock does not squeeze the label: the measured paper is kept and its length is sent to the printer', () => {
  const doc = { name: 't', width_mm: 73.914, height_mm: 53.086, dpi: 609.6, page: { enabled: true, width_mm: 73.914, height_mm: 53.086, rows: 1, columns: 1, left_mm: 0, right_mm: 0, top_mm: 0, bottom_mm: 0, gap_x_mm: 0, gap_y_mm: 0, manual_template: false },
    elements: [{ id: 'b', type: 'box', x_mm: 2, y_mm: 2, width_mm: 69.9, height_mm: 49.1, thickness_mm: 0.3 }] };
  const connection = { type: 'printer', printer: 'Zebra ZT411 (600 dpi)' };
  const profile = (label_height_mm, length_dots) => ({ printerProfiles: { 'Zebra ZT411 (600 dpi)': { source: 'printer', host: '192.168.1.5', port: 9100, tracking: 'gap/notch', length_dots, dots_per_mm: 24, label_height_mm, width_mm: 190.5, gap_y_mm: 0 } } });
  const stale = preparePrintJob({ template: doc, connection, copies: 1, data: {} }, profile(49.04, 1177));
  assert.match(stale.zpl.toString(), /\^LL1254\b/, 'the measured 53.086 mm is stated to the printer');
  assert.equal(Math.round(stale.template.print_media.height_mm * 100) / 100, 53.09, 'the fit uses the measured length, not 49.04 mm');
  const right = preparePrintJob({ template: doc, connection, copies: 1, data: {} }, profile(53.1, 1254));
  assert.ok(!/\^LL/.test(right.zpl.toString()), 'a printer that already agrees is left alone');
});

test('a page with margins is not moved on the sticker: no ^LS or ^LT shift is sent for margins', () => {
  const settings = { printerProfiles: { P: { source: 'printer', tracking: 'gap/notch', length_dots: 1177, dots_per_mm: 24, label_height_mm: 49.04, width_mm: 69.85, gap_y_mm: 0 } } };
  const label = { name: 'm', dpi: 609.6, width_mm: 70, height_mm: 49, margin_mm: { top: 0, bottom: 0, left: 0, right: 0 }, media_tracking: 'Y',
    page: { enabled: true, width_mm: 74, height_mm: 53, rows: 1, columns: 1, left_mm: 2, right_mm: 2, top_mm: 2, bottom_mm: 2, gap_x_mm: 0, gap_y_mm: 0 },
    elements: [{ type: 'box', x_mm: 0, y_mm: 0, width_mm: 70, height_mm: 49, thickness_mm: 0.3 }] };
  const zpl = preparePrintJob({ template: label, connection: { type: 'printer', printer: 'P' }, copies: 1, data: {} }, settings).zpl.toString();
  assert.match(zpl, /\^LS0/); assert.match(zpl, /\^LT0/); assert.match(zpl, /\^FO47,47/, 'the box keeps its place 2 mm inside the page');
});

test('a full-page picture is moved by the page margins by cutting its first rows and columns, not with ^LT/^LS', () => {
  const { cropGraphicOrigin } = require('../lib/print-calibration');
  const stride = 3, rows = 4, bytes = Buffer.alloc(stride * rows); bytes[1 * stride + 0] = 0b00010000; // one dot at x=3, y=1
  const zpl = Buffer.from(`^XA^FO0,0^GFA,${bytes.length},${bytes.length},${stride},${bytes.toString('hex').toUpperCase()}^FS^XZ`);
  const cropped = cropGraphicOrigin(zpl, 3, 1).toString();
  const match = cropped.match(/\^GFA,(\d+),(\d+),(\d+),([0-9A-F]+)\^FS/);
  assert.equal(Number(match[3]), Math.ceil((stride * 8 - 3) / 8), 'row width shrinks by the cut columns');
  assert.equal(Number(match[1]) / Number(match[3]), rows - 1, 'rows shrink by the cut rows');
  assert.equal(Buffer.from(match[4], 'hex')[0], 0b10000000, 'the dot now sits at the origin');
  assert.equal(cropGraphicOrigin(zpl, 0, 0), zpl, 'no margin, no change');
});

test('a full-page picture is never squeezed into the width or length a printer reports: the stated paper is sent 1:1', () => {
  // A printer calibrated on other stock reports a shorter label (1177 dots) and the stored width (69.85 mm) is not a printer measurement.
  const settings = { printerProfiles: { P: { source: 'printer', tracking: 'gap/notch', length_dots: 1177, dots_per_mm: 24, label_height_mm: 49.04, width_mm: 69.85, gap_y_mm: 0 } } };
  const page = { enabled: true, width_mm: 74, height_mm: 53, rows: 1, columns: 1, left_mm: 2, right_mm: 2, top_mm: 2, bottom_mm: 2, gap_x_mm: 0, gap_y_mm: 0 };
  const dots = 1748, rows = 1252, bytesPerRow = Math.ceil(dots / 8), bytes = Buffer.alloc(bytesPerRow * rows);
  const sheet = { name: 's', dpi: 600, width_mm: 74, height_mm: 53, margin_mm: { top: 0, bottom: 0, left: 0, right: 0 }, elements: [{ type: 'image', x_mm: 0, y_mm: 0, width_mm: 74, height_mm: 53, bitmap_width: dots, bitmap_height: rows, bitmap_hex: bytes.toString('hex') }] };
  const label = { name: 'm', dpi: 609.6, width_mm: 70, height_mm: 49, media_tracking: 'Y', page, elements: [] };
  const picture = profile => {
    const zpl = preparePrintJob({ template: label, connection: { type: 'printer', printer: 'P' }, copies: 1, data: {}, recordTemplates: [{ data: {}, template: sheet }] }, profile).zpl.toString();
    const match = zpl.match(/\^FO(\d+),(\d+)\^GFA,(\d+),(\d+),(\d+),/);
    assert.ok(match, 'a picture');
    assert.match(zpl, /\^LS0/); assert.match(zpl, /\^LT0/);
    return { x: Number(match[1]), y: Number(match[2]), stride: Number(match[5]), rows: Number(match[3]) / Number(match[5]) };
  };
  const reported = picture(settings), free = picture({ printerProfiles: { P: { ...settings.printerProfiles.P, width_mm: 0, length_dots: 0 } } });
  assert.deepEqual(reported, free, 'the picture is the same size and place whatever the printer reports: ' + JSON.stringify([reported, free]));
  assert.equal(reported.rows, rows, 'every row of the page is sent');
  assert.equal(reported.stride, bytesPerRow, 'every column of the page is sent');
});
