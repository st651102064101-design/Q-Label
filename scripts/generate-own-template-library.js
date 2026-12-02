'use strict';
// Run: node scripts/generate-own-template-library.js
// Generates gui/own-template-library.js: five original Q LABEL templates. Written from public standards only
// (GS1 SSCC / GS1-128 syntax, EAN-13, Code 128, QR) and common label sizes. No third-party template was opened or copied.
const fs = require('node:fs');
const path = require('node:path');
const REPO = path.join(__dirname, '..');
const bwip = require(path.join(REPO, 'node_modules/bwip-js'));

const mod10 = digits => {let sum = 0;[...digits].reverse().forEach((d, i) => {sum += Number(d) * (i % 2 === 0 ? 3 : 1);});return (10 - (sum % 10)) % 10;};
const withCheck = body => body + mod10(body);

let counters;
const reset = () => {counters = {text: 0, barcode: 0, box: 0};};
const nameFor = kind => `${kind[0].toUpperCase()}${kind.slice(1)} ${++counters[kind]}`;
const text = (x, y, w, h, value, o = {}) => ({type: 'text', name: nameFor('text'), x_mm: x, y_mm: y, width_mm: w, height_mm: h, text: value, font_family: 'Arial', font_size_pt: o.pt ?? 9, bold: !!o.bold, text_align: o.align || 'left', text_wrap: o.wrap !== false, text_auto_fit: false, text_box_width_mm: w, text_box_height_mm: h});
const rule = (x, y, w, h) => ({type: 'box', name: nameFor('box'), x_mm: x, y_mm: y, width_mm: w, height_mm: h, thickness_mm: 0.35, fill_color: 'none', stroke_color: '#000000'});
const code = (bcid, x, y, w, h, value, o = {}) => ({type: 'image', name: nameFor('barcode'), x_mm: x, y_mm: y, width_mm: w, height_mm: h, text: value, barcode_spec: {bcid, text: value, show_text: o.showText !== false, draft_box: false}});

const templates = [];
const add = (id, name, description, industry, widthMm, heightMm, build) => {reset();templates.push({id: 'qlabel:' + id, name, description, industry, source: 'qlabel', width_in: +(widthMm / 25.4).toFixed(4), height_in: +(heightMm / 25.4).toFixed(4), width_mm: widthMm, height_mm: heightMm, sizes: `${(widthMm / 25.4).toFixed(2).replace(/\.?0+$/, '')}" x ${(heightMm / 25.4).toFixed(2).replace(/\.?0+$/, '')}"`, tags: 'GS1-128 SSCC', elements: build()});};

const sscc = '(00)' + withCheck('03123456789012345');
add('shipping-4x6', 'Shipping label 4 x 6', 'Carton shipping label with ship-to and ship-from blocks and a GS1-128 SSCC barcode', 'Logistics', 101.6, 152.4, () => [
  rule(3, 3, 95.6, 146.4),
  text(6, 5, 40, 4, 'FROM', {pt: 7, bold: true}), text(6, 9, 88, 14, 'Sender name\nStreet address\nCity, postal code', {pt: 9}),
  rule(3, 27, 95.6, 0.3),
  text(6, 30, 40, 4, 'SHIP TO', {pt: 8, bold: true}), text(6, 35, 88, 30, 'Recipient name\nStreet address\nCity, postal code\nCountry', {pt: 14, bold: true}),
  rule(3, 70, 95.6, 0.3),
  text(6, 73, 44, 4, 'ORDER', {pt: 7, bold: true}), text(6, 77, 44, 7, 'PO-000123', {pt: 14, bold: true}),
  text(52, 73, 44, 4, 'WEIGHT', {pt: 7, bold: true}), text(52, 77, 44, 7, '12.5 kg', {pt: 14, bold: true}),
  rule(3, 90, 95.6, 0.3),
  code('gs1-128', 10, 96, 82, 36, sscc)
]);
add('asset-tag-2x1', 'Asset tag 2 x 1', 'Equipment asset tag with owner, Code 128 asset number and a QR code', 'Industrial', 50.8, 25.4, () => [
  text(2, 1.5, 30, 4, 'PROPERTY OF', {pt: 6, bold: true}), text(2, 5, 30, 5, 'Your company', {pt: 10, bold: true}),
  code('code128', 2, 11, 30, 11, 'AST-000123'),
  code('qrcode', 35, 3, 14, 14, 'https://example.com/asset/AST-000123', {showText: false}),
  text(35, 18, 14, 4, 'Scan', {pt: 6, align: 'center'})
]);
add('shelf-3x2', 'Shelf price label 3 x 2', 'Retail shelf label with product name, price and an EAN-13 barcode', 'Retail', 76.2, 50.8, () => [
  rule(1.5, 1.5, 73.2, 47.8),
  text(4, 4, 68, 6, 'Product name', {pt: 12, bold: true}), text(4, 11, 68, 4, 'Short description, size or weight', {pt: 8}),
  text(4, 17, 40, 14, '$12.99', {pt: 32, bold: true}), text(46, 24, 26, 5, 'per unit', {pt: 8, align: 'right'}),
  code('ean13', 12, 32, 52, 14, withCheck('400638133393'))
]);
add('address-3x1', 'Address label 3 x 1', 'Compact address label with a return line', 'Office', 76.2, 25.4, () => [
  text(3, 1.5, 70, 3.5, 'Return: Your company, Street, City', {pt: 6}),
  rule(3, 5.5, 70.2, 0.25),
  text(3, 7, 70, 16, 'Recipient name\nStreet address\nCity, postal code', {pt: 11})
]);
add('product-2x2', 'Product label with QR 2 x 2', 'Product label with lot number, best-before date, QR code and a Code 128 lot barcode', 'Food', 50.8, 50.8, () => [
  text(3, 2.5, 44, 6, 'Product name', {pt: 11, bold: true}),
  text(3, 9.5, 26, 4, 'LOT', {pt: 6, bold: true}), text(3, 13, 26, 5, 'L2026-001', {pt: 10}),
  text(3, 19.5, 26, 4, 'BEST BEFORE', {pt: 6, bold: true}), text(3, 23, 26, 5, '2027-06-30', {pt: 10}),
  code('qrcode', 31, 9.5, 17, 17, 'https://example.com/p/L2026-001', {showText: false}),
  code('code128', 3, 32, 44, 14, 'L2026-001')
]);

// Sticker size rulers: measuring tools rather than label designs. They print at actual size (no fit to the
// measured sticker, no stored print calibration) and the New Label wizard rebuilds the scales for the size chosen there.
const StickerRuler = require(path.join(REPO, 'gui/sticker-ruler.js'));
const addRuler = (unit, widthMm, heightMm, sizes, name) => templates.push({
  id: 'qlabel:sticker-ruler-' + unit, name, industry: 'Setup', source: 'qlabel',
  description: `Prints a width scale along the top and a height scale down the left in ${StickerRuler.UNITS[unit].name}, to read the size of the loaded sticker`,
  width_in: +(widthMm / 25.4).toFixed(4), height_in: +(heightMm / 25.4).toFixed(4), width_mm: widthMm, height_mm: heightMm,
  sizes, tags: 'ruler measure sticker size', print_actual_size: true, ruler_unit: unit,
  elements: StickerRuler.build(widthMm, heightMm, unit)
});
addRuler('mm', 100, 100, '100 x 100 mm', 'Sticker size ruler (mm)');
addRuler('in', 101.6, 101.6, '4" x 4"', 'Sticker size ruler (inch)');

async function main() {
// validate: every barcode must encode, every geometry must fit the label
for (const t of templates) {
  for (const e of t.elements) {
    if (!(e.x_mm >= 0 && e.y_mm >= 0 && e.x_mm + e.width_mm <= t.width_mm + 0.01 && e.y_mm + e.height_mm <= t.height_mm + 0.01)) throw Error(`${t.id} ${e.name} is outside the label`);
    if (e.barcode_spec) bwip.raw({bcid: e.barcode_spec.bcid, text: e.barcode_spec.text});
  }
}
const names = new Set();
for (const t of templates) for (const e of t.elements) {if (names.has(t.id + e.name)) throw Error('duplicate name ' + e.name);names.add(t.id + e.name);}

const catalog = require(path.join(REPO, 'lib/barcode-catalog'));
for (const t of templates) for (const e of t.elements) if (e.barcode_spec) {
  const bitmap = await catalog.encode({bcid: e.barcode_spec.bcid, text: e.barcode_spec.text, show_text: e.barcode_spec.show_text !== false});
  Object.assign(e, {bitmap_width: bitmap.bitmap_width, bitmap_height: bitmap.bitmap_height, bitmap_hex: bitmap.bitmap_hex});
}
const out = `'use strict';
// Q LABEL's own label templates. Original designs written from public standards (GS1 SSCC and GS1-128 syntax, EAN-13,
// Code 128, QR) and common label sizes. No third-party template, catalog or artwork was copied. See docs/own-template-library.md.
// Generated by scripts/generate-own-template-library.js, edit that script and regenerate.
(function (root) {
  const templates = ${JSON.stringify(templates, null, 2)};
  const library = Object.freeze({count: templates.length, page_size: 50, templates: templates.map(item => Object.freeze(item))});
  root.QLabelOwnTemplateLibrary = library;
  if (typeof module === 'object' && module.exports) module.exports = library;
})(typeof window !== 'undefined' ? window : globalThis);
`;
const target = process.argv[2] || path.join(REPO, 'gui', 'own-template-library.js');
fs.writeFileSync(target, out);
console.log('written', target, templates.length, 'templates', templates.map(t => t.elements.length).join('+'), 'elements');
}
main().catch(error => {console.error(error);process.exit(1);});
