'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const outDir = path.join(root, 'gui', 'assets', 'template-browser', 'item-icons');

function slug(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'item';
}

function wrap(body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 37 37" fill="none">${body}</svg>\n`;
}

function label(text, size = 9) {
  const t = String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return `<text x="18.5" y="22.5" text-anchor="middle" fill="#fff" font-family="Segoe UI,Arial,sans-serif" font-size="${size}" font-weight="600">${t}</text>`;
}

function bars1d(extra = '') {
  return `<g fill="#fff">${extra || '<rect x="7" y="10" width="2" height="17"/><rect x="11" y="10" width="1" height="17"/><rect x="14" y="10" width="3" height="17"/><rect x="19" y="10" width="1" height="17"/><rect x="22" y="10" width="2" height="17"/><rect x="26" y="10" width="1" height="17"/><rect x="29" y="10" width="1" height="17"/>'}</g>`;
}

function matrix() {
  return '<g fill="#fff"><rect x="8" y="8" width="21" height="21" rx="1"/><rect x="10" y="10" width="4" height="4"/><rect x="16" y="10" width="3" height="3"/><rect x="21" y="10" width="4" height="4"/><rect x="10" y="16" width="3" height="3"/><rect x="15" y="16" width="5" height="5"/><rect x="22" y="16" width="3" height="3"/><rect x="10" y="22" width="4" height="4"/><rect x="16" y="23" width="3" height="3"/><rect x="21" y="22" width="4" height="4"/></g>';
}

function qr() {
  return '<g fill="#fff"><rect x="8" y="8" width="8" height="8"/><rect x="21" y="8" width="8" height="8"/><rect x="8" y="21" width="8" height="8"/><rect x="20" y="20" width="3" height="3"/><rect x="25" y="22" width="4" height="4"/><rect x="19" y="26" width="2" height="2"/></g>';
}

const GLYPHS = {
  aiag: label('AIAG', 8),
  'b-3-aiag': label('B-3', 9),
  clei: label('CLEI', 8),
  'code-128': bars1d(),
  'code-39': bars1d('<rect x="8" y="11" width="1.5" height="15"/><rect x="11" y="11" width="2.5" height="15"/><rect x="15" y="11" width="1" height="15"/><rect x="18" y="11" width="3" height="15"/><rect x="23" y="11" width="1.5" height="15"/><rect x="26" y="11" width="2" height="15"/>'),
  'data-matrix': matrix(),
  dloc: label('LOC', 8),
  dod: label('DoD', 9),
  duns: label('DUNS', 7),
  epc: label('EPC', 9),
  gdti: label('GDTI', 8),
  gm: label('GM', 10),
  gs1: label('GS1', 9),
  'gs1-128': `${bars1d()}${label('GS1', 6)}`,
  gsrn: label('GSRN', 7),
  gtin: label('GTIN', 8),
  gtl: label('GTL', 9),
  hibc: label('HIBC', 8),
  'i-trace': label('I∙Tr', 8),
  'interleaved-2-of-5': bars1d('<rect x="7" y="10" width="2" height="17"/><rect x="10" y="10" width="2" height="17"/><rect x="14" y="10" width="2" height="17"/><rect x="18" y="10" width="2" height="17"/><rect x="22" y="10" width="2" height="17"/><rect x="26" y="10" width="2" height="17"/>'),
  iso: label('ISO', 10),
  'magnetic-stripe': '<rect x="7" y="14" width="23" height="9" rx="1.5" fill="#fff"/><path d="M9 18.5h19" stroke="#64748b" stroke-width="1.2"/>',
  micropdf417: '<g fill="#fff"><rect x="8" y="10" width="2" height="17"/><rect x="12" y="10" width="1" height="17"/><rect x="15" y="12" width="14" height="3"/><rect x="15" y="17" width="10" height="2"/><rect x="15" y="21" width="12" height="2"/></g>',
  'mil-std': label('MIL', 9),
  pdf417: '<g fill="#fff"><rect x="8" y="11" width="21" height="2"/><rect x="8" y="15" width="21" height="2"/><rect x="8" y="19" width="21" height="2"/><rect x="8" y="23" width="21" height="2"/></g>',
  postnet: label('ZIP', 9),
  ppe: '<path d="M18.5 8l8 5v12h-16V13l8-5z" stroke="#fff" stroke-width="1.6" fill="none"/><path d="M14 18h9" stroke="#fff" stroke-width="1.4"/>',
  'qr-code': qr(),
  rain: label('RAIN', 8),
  rfid: '<circle cx="18.5" cy="18.5" r="7" stroke="#fff" stroke-width="1.6"/><path d="M18.5 11.5a7 7 0 0 1 0 14M18.5 14a4.5 4.5 0 0 1 0 9" stroke="#fff" stroke-width="1.4"/>',
  sp20: label('SP20', 8),
  sscc: label('SSCC', 7),
  transparency: label('AZ', 10),
  'upc-a': bars1d('<rect x="6" y="10" width="1" height="17"/><rect x="8" y="10" width="2" height="17"/><rect x="11" y="10" width="1" height="17"/><rect x="13" y="10" width="3" height="17"/><rect x="17" y="10" width="1" height="17"/><rect x="19" y="10" width="2" height="17"/><rect x="22" y="10" width="1" height="17"/><rect x="24" y="10" width="3" height="17"/><rect x="28" y="10" width="1" height="17"/><rect x="30" y="10" width="1" height="17"/>'),
  usps: label('USPS', 8),
  walmart: label('WMT', 9),
  automotive: '<path d="M8 22h21l-2-6h-17l-2 6z" stroke="#fff" stroke-width="1.5" fill="none"/><circle cx="12" cy="23" r="2" fill="#fff"/><circle cx="25" cy="23" r="2" fill="#fff"/>',
  cannabis: '<path d="M18.5 8c-4 6-6 10-6 14a6 6 0 0 0 12 0c0-4-2-8-6-14z" stroke="#fff" stroke-width="1.5" fill="none"/><path d="M18.5 12v10" stroke="#fff" stroke-width="1.2"/>',
  defense: '<path d="M18.5 9l9 4v6c0 5-9 9-9 9s-9-4-9-9v-6l9-4z" stroke="#fff" stroke-width="1.5" fill="none"/>',
  education: '<path d="M6 14l12-5 12 5-12 5-12-5z" stroke="#fff" stroke-width="1.5" fill="none"/><path d="M10 16v6c0 2 8 4 8.5 4 .5 0 8.5-2 8.5-4v-6" stroke="#fff" stroke-width="1.3"/>',
  'food-production': '<path d="M18.5 26V14M18.5 14c-3-2-7-1-7 3 0 3 3 5 7 5s7-2 7-5c0-4-4-5-7-3z" stroke="#fff" stroke-width="1.5" fill="none"/>',
  'heavy-equipment': '<rect x="9" y="14" width="12" height="8" stroke="#fff" stroke-width="1.5" fill="none"/><path d="M11 22h14M8 24h19" stroke="#fff" stroke-width="1.5"/><circle cx="13" cy="24" r="2" fill="#fff"/><circle cx="24" cy="24" r="2" fill="#fff"/>',
  'life-sciences': '<path d="M18.5 10v17M11 14h15" stroke="#fff" stroke-width="1.8"/><circle cx="18.5" cy="18.5" r="8" stroke="#fff" stroke-width="1.4" fill="none"/>',
  manufacturing: '<circle cx="18.5" cy="18.5" r="3" fill="#fff"/><path d="M18.5 8v4M18.5 25v4M8 18.5h4M25 18.5h4M11 11l3 3M24 24l3 3M24 11l-3 3M11 24l3-3" stroke="#fff" stroke-width="1.4"/>',
  miscellaneous: label('MISC', 8),
  retail: '<path d="M10 12h17l-2 14H12L10 12z" stroke="#fff" stroke-width="1.5" fill="none"/><path d="M14 12V10a4.5 4.5 0 0 1 9 0v2" stroke="#fff" stroke-width="1.4"/>',
  signage: '<rect x="9" y="11" width="19" height="12" rx="1" stroke="#fff" stroke-width="1.5" fill="none"/><path d="M12 16h13M12 19h8" stroke="#fff" stroke-width="1.3"/>',
  'supply-chain': '<rect x="8" y="13" width="10" height="8" stroke="#fff" stroke-width="1.4" fill="none"/><path d="M18 17h11M24 17v6M15 21h13" stroke="#fff" stroke-width="1.4"/>',
  'product-identification': '<rect x="10" y="10" width="17" height="17" rx="2" stroke="#fff" stroke-width="1.5" fill="none"/><path d="M14 18h9M14 22h6" stroke="#fff" stroke-width="1.3"/>',
  telecoms: '<path d="M12 24c0-4 3-7 6.5-7s6.5 3 6.5 7" stroke="#fff" stroke-width="1.5" fill="none"/><rect x="15" y="9" width="7" height="11" rx="3.5" stroke="#fff" stroke-width="1.5" fill="none"/>',
  horizontal: '<rect x="7" y="14" width="23" height="9" rx="1" stroke="#fff" stroke-width="1.8" fill="none"/>',
  vertical: '<rect x="14" y="7" width="9" height="23" rx="1" stroke="#fff" stroke-width="1.8" fill="none"/>',
  square: '<rect x="9" y="9" width="19" height="19" rx="1" stroke="#fff" stroke-width="1.8" fill="none"/>',
  ellipse: '<ellipse cx="18.5" cy="18.5" rx="11" ry="8" stroke="#fff" stroke-width="1.8" fill="none"/>',
};

function glyphFor(slugKey, name) {
  if (GLYPHS[slugKey]) return GLYPHS[slugKey];
  const words = String(name).split(/\s+/).filter(Boolean);
  const abbr = words.length > 1 ? words.map((w) => w[0]).join('').slice(0, 3).toUpperCase() : String(name).slice(0, 4).toUpperCase();
  return label(abbr, abbr.length > 3 ? 7 : 9);
}

function collectItems() {
  const files = ['standards.json', 'industries.json', 'shapes.json'];
  const items = [];
  for (const file of files) {
    const json = JSON.parse(fs.readFileSync(path.join(root, 'gui', 'assets', 'template-browser', 'filters', file), 'utf8'));
    for (const item of json.FilterItems || []) items.push({ name: item.Name, slug: slug(item.Name) });
  }
  return items;
}

fs.mkdirSync(outDir, { recursive: true });
const items = collectItems();
const seen = new Set();
for (const item of items) {
  if (seen.has(item.slug)) throw new Error(`Duplicate filter icon slug: ${item.slug}`);
  seen.add(item.slug);
  const body = glyphFor(item.slug, item.name);
  fs.writeFileSync(path.join(outDir, `${item.slug}.svg`), wrap(body), 'utf8');
}
console.log(`Wrote ${items.length} filter item icons to ${outDir}`);
