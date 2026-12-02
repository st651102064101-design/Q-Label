'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const bwip = require('bwip-js');
const catalog = require('../lib/barcode-catalog');

const sample = bcid => catalog.catalog.find(item => item.bcid === bcid).text;
const encode = (bcid, extra = {}) => catalog.encode({ bcid, text: sample(bcid), x_mm: 0.33, bar_height_mm: 10, show_text: false, ...extra });

test('matrix symbols stay square when an X dimension and a bar height are set', async () => {
  for (const bcid of ['qrcode', 'azteccode', 'hibcazteccode', 'datamatrix', 'hanxin', 'gs1qrcode', 'hibcqrcode']) {
    const result = await encode(bcid);
    assert.equal(result.bitmap_width, result.bitmap_height, `${bcid} bitmap is square`);
    assert.ok(Math.abs(result.physical_width_mm - result.physical_height_mm) < 1e-9, `${bcid} physical size is square`);
  }
});

test('the physical width of a 2D symbol is its module count times the X dimension', async () => {
  const modules = bwip.raw({ bcid: 'qrcode', text: sample('qrcode') })[0].pixx;
  const result = await encode('qrcode');
  assert.ok(Math.abs(result.physical_width_mm - modules * 0.33) < 1e-9);
});

test('no symbology is stretched: bitmap proportions follow the module grid', async () => {
  const bad = [];
  for (const item of catalog.catalog) {
    const options = { bcid: item.bcid, text: item.text };
    for (const token of String(item.opts || '').split(/\s+/).filter(Boolean)) { const [key, ...value] = token.split('='); if (!['includetext', 'guardwhitespace'].includes(key)) options[key] = value.length ? value.join('=') : true; }
    let raw; try { raw = bwip.raw(options); } catch { continue; }
    if (raw.length === 1 && raw[0].sbs) continue;
    const width = Math.max(...raw.map(part => Number(part.pixx) || 0)), heightRows = Math.max(...raw.map(part => Number(part.pixy) || 0));
    if (!width || !heightRows) continue;
    const result = await encode(item.bcid);
    const ratio = (result.bitmap_width / result.bitmap_height) / (width / heightRows);
    if (Math.abs(ratio - 1) > 0.15) bad.push(`${item.bcid} ${ratio.toFixed(2)}`);
  }
  assert.deepEqual(bad, []);
});

test('linear symbols still honour the requested bar height', async () => {
  const short = await encode('code128', { bar_height_mm: 5 }), tall = await encode('code128', { bar_height_mm: 15 });
  assert.ok(tall.physical_height_mm > short.physical_height_mm * 2);
});
