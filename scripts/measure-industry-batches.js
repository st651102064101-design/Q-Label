'use strict';
const fs = require('node:fs');
const path = require('node:path');
const inventoryPath = 'D:/QLabelNativeLibraryAudit-20261023/verified-export/inventory.json';
const admitted = new Set(fs.readdirSync(path.join(__dirname, '../lib/assets/btw-native-packages')).filter(name => name.endsWith('.json')).map(name => name.slice(0, -5)));
const inventory = JSON.parse(fs.readFileSync(inventoryPath, 'utf8').replace(/^\uFEFF/, ''));
const measured = {};
const duplicates = [];
for (const record of inventory.records) {
  const file = path.basename(record.source);
  const objectsPath = path.join(record.directory, 'objects.xml');
  if (!fs.existsSync(objectsPath)) continue;
  const xml = fs.readFileSync(objectsPath, 'utf8');
  const blockers = [];
  if (/<BarCode-/.test(xml)) blockers.push('barcode');
  if (/<(?:Text|RichText)[\s>]/.test(xml)) blockers.push('text');
  if (/<(?:Line|GridLayout|Table)[\s>]/.test(xml)) blockers.push('multi-column');
  if (!admitted.has(record.sha256) && !blockers.length) blockers.push('other');
  const row = { sha256: record.sha256, admitted: admitted.has(record.sha256), blockers: admitted.has(record.sha256) ? [] : blockers };
  if (measured[file]) duplicates.push(file);
  measured[file] = row;
}
const slim = {};
for (const [file, row] of Object.entries(measured)) {
  if (row.admitted) slim[file] = { admitted: row.sha256 };
  else slim[file] = row.blockers;
}
const out = path.join(__dirname, '../gui/library-industry-batches-data.js');
fs.writeFileSync(out, `'use strict';\n(function (root) {\n  const measured = ${JSON.stringify(slim)};\n  const api = { measured };\n  root.QLabelIndustryBatchData = api;\n  if (typeof module === 'object' && module.exports) module.exports = api;\n})(typeof window !== 'undefined' ? window : globalThis);\n`);
const totals = { files: Object.keys(measured).length, admitted: 0, barcode: 0, text: 0, multiColumn: 0, none: 0 };
for (const row of Object.values(measured)) {
  if (row.admitted) totals.admitted++;
  else if (!row.blockers.length) totals.none++;
  if (row.blockers.includes('barcode')) totals.barcode++;
  if (row.blockers.includes('text')) totals.text++;
  if (row.blockers.includes('multi-column')) totals.multiColumn++;
}
console.log(JSON.stringify({ totals, duplicates }, null, 2));
