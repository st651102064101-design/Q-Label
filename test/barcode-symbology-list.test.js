'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const Z = require('@zxing/library'), { PNG } = require('pngjs');
const { catalog, encode } = require('../lib/barcode-catalog');
const { sampleTextForBcid, symbologyName, BARTENDER_SYMBOLOGIES } = require('../gui/object-properties-symbology.js');

test('symbology list is BarTender\'s own list: same names, same order, every entry has an encoder', () => {
  const ids = new Set(catalog.map(item => item.bcid));
  const names = BARTENDER_SYMBOLOGIES.map(([name]) => name);
  // Read from BarTender Designer's Symbology dropdown.
  const wanted = ['2D-Pharmacode', 'Anker Plessey', 'Australia Post 4-State Customer Code', 'Aztec Code', 'BC412', 'CEPNet', 'Channel Code', 'Circular Code 39', 'Circular Interleaved 2 of 5', 'Codabar (NW-7)', 'CODABLOCK F',
    'Code 11 (USD-8)', 'Code 16K', 'Code 32 (Italian Pharmacode)', 'Code 39 - Full ASCII', 'Code 39 - Regular', 'Code 49', 'Code 93', 'Code 93i', 'Code 128',
    'Datalogic 2 of 5 (China Post)', 'Data Matrix', 'Deutsche Post Identcode', 'Deutsche Post Leitcode', 'DotCode', 'EAN/JAN-8', 'EAN/JAN-13',
    'EAN/JAN/UPC 2-digit Supplemental', 'EAN/JAN/UPC 5-digit Supplemental', 'Grid Matrix', 'GS1 Composite', 'GS1 DataMatrix', 'GS1 QR Code', 'GS1-128', 'Han Xin Code',
    'Industrial 2 of 5', 'Interleaved 2 of 5', 'iQR Code', 'ITF-14', 'Japanese Post 4-State Customer Code', 'KIX 4-State Customer Code', 'Korea Post', 'Matrix 2 of 5', 'MaxiCode',
    'MicroPDF417', 'Micro QR Code', 'MSI Plessey', 'NEC 2 of 5', 'OPC (Optical Product Code, VCA)', 'PDF417', 'PHARMA-CODE - One-Track', 'PHARMA-CODE - Two-Track', 'PosiCode', 'PZN', 'QR Code',
    'rMQR Code', 'Royal Mail 4-State Customer Code', 'Singapore Post 4-State Postal Code', 'Standard 2 of 5 (IATA)', 'Telepen', 'UK Plessey', 'UPC-A', 'UPC-E',
    'USPS Intelligent Mail (4-State Customer Code)', 'USPS PLANET', 'USPS POSTNET (Zip, Zip+4, DPBC)'];
  let last = -1;
  for (const name of wanted) {
    const at = names.indexOf(name);
    assert.ok(at > last, name + ' is listed after the previous entry (index ' + at + ')');
    last = at;
  }
  assert.equal(new Set(names).size, names.length, 'no two entries share a name');
  for (const [name, bcid] of BARTENDER_SYMBOLOGIES) if (bcid) assert.ok(ids.has(bcid), name + ' maps to a known encoder (' + bcid + ')');
  assert.equal(BARTENDER_SYMBOLOGIES.length, 75, 'all 75 entries of BarTender\'s dropdown are listed');
  assert.equal(BARTENDER_SYMBOLOGIES.filter(([, bcid]) => !bcid).length, 15, 'entries Q LABEL cannot generate yet are shown disabled');
  assert.equal(symbologyName('pharmacode2'), 'PHARMA-CODE - Two-Track');
});

// Decode the encoder's own bitmap with an independent reader. Only symbologies ZXing can read are checked.
const READABLE = ['ean13', 'ean8', 'upca', 'code128', 'gs1-128', 'code39', 'code93', 'interleaved2of5', 'itf14', 'databaromni', 'pdf417', 'datamatrix', 'qrcode', 'azteccode', 'gs1datamatrix', 'gs1qrcode', 'hibccode128', 'hibcqrcode', 'sscc18', 'ean14'];
function decode(png) {
  const image = PNG.sync.read(png), pad = 40, width = image.width + pad * 2, height = image.height + pad * 2, lum = new Uint8ClampedArray(width * height).fill(255);
  for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) { const p = (y * image.width + x) * 4; lum[(y + pad) * width + x + pad] = Math.round(image.data[p] * .299 + image.data[p + 1] * .587 + image.data[p + 2] * .114); }
  const reader = new Z.MultiFormatReader();
  reader.setHints(new Map([[Z.DecodeHintType.TRY_HARDER, true]]));
  return reader.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.RGBLuminanceSource(lum, width, height)))).getText();
}
test('barcodes made with the sample data decode back to that data', async () => {
  const strip = text => String(text).replace(/[()\s]/g, '');
  for (const bcid of READABLE) {
    const text = sampleTextForBcid(bcid), result = await encode({ bcid, text, show_text: false, x_mm: 0.4, bar_height_mm: 12 });
    const got = decode(Buffer.from(result.src.split(',')[1], 'base64'));
    assert.ok(strip(got).includes(strip(text)) || strip(text).includes(strip(got)), `${bcid}: expected ${text}, decoded ${got}`);
  }
});
