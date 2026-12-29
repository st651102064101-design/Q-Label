'use strict';
// Writes gui/standard-symbols.js: the character codes of the standard Windows symbol fonts (Wingdings, Webdings, Symbol ...).
// Only the list of codes is written. No font outlines are copied, so the app draws each symbol with the font installed on the computer.
const fs = require('node:fs'), path = require('node:path');
// 'symbol' fonts: every code point they map. 'unicode' fonts: only the symbol blocks, so letters and CJK text are left out.
const SYMBOL_BLOCKS = [[0x2100, 0x214F], [0x2190, 0x2BFF], [0x2E00, 0x2E7F], [0x3200, 0x33FF], [0xE000, 0xF8FF], [0x1D000, 0x1D24F], [0x1F000, 0x1FAFF]];
const FONTS = [
  ['Wingdings', 'wingding_0.ttf', 'symbol'],
  ['Wingdings 2', 'WINGDNG2.TTF', 'symbol'],
  ['Wingdings 3', 'WINGDNG3.TTF', 'symbol'],
  ['Webdings', 'webdings_0.ttf', 'symbol'],
  ['Symbol', 'symbol_0.ttf', 'symbol'],
  ['Marlett', 'marlett_0.ttf', 'symbol'],
  ['MT Extra', 'MTEXTRA.TTF', 'symbol'],
  ['Bookshelf Symbol 7', 'BSSYM7.TTF', 'symbol'],
  ['Segoe MDL2 Assets', 'segmdl2_0.ttf', 'symbol'],
  ['Segoe UI Symbol', 'seguisym_0.ttf', 'unicode'],
  ['Segoe UI Emoji', 'seguiemj_0.ttf', 'unicode'],
  ['Segoe UI Historic', 'seguihis_0.ttf', 'unicode'],
  ['Arial Unicode MS (all characters)', 'ARIALUNI.TTF', 'all'],
  ['Segoe Fluent Icons', 'SegoeIcons.ttf', 'symbol'],
  ['HoloLens MDL2 Assets', 'holomdl2.ttf', 'symbol'],
  ['Nirmala UI', 'Nirmala.ttf', 'unicode'],
  ['Bahnschrift', 'bahnschrift.ttf', 'unicode'],
  ['Gadugi', 'gadugi.ttf', 'unicode'],
  ['Ebrima', 'ebrima.ttf', 'unicode'],
  ['Sitka', 'SitkaVF.ttf', 'unicode'],
  ['Leelawadee UI', 'LeelawUI.ttf', 'unicode'],
  ['Mongolian Baiti', 'monbaiti.ttf', 'unicode'],
  ['Javanese Text', 'javatext.ttf', 'unicode'],
  ['Malgun Gothic', 'malgun.ttf', 'unicode'],
  ['Segoe UI Variable', 'SegUIVar.ttf', 'unicode'],
  ['Label symbols (s_adr)', 's_adr.ttf', 'symbol'],
  ['Label symbols (s_ele)', 's_ele.ttf', 'symbol'],
  ['Label symbols (s_emr)', 's_emr.ttf', 'symbol'],
  ['Label symbols (s_ghs)', 's_ghs.ttf', 'symbol'],
  ['Label symbols (s_haz)', 's_haz.ttf', 'symbol'],
  ['Label symbols (s_ivd)', 's_ivd.ttf', 'symbol'],
  ['Label symbols (s_lgo)', 's_lgo.ttf', 'symbol'],
  ['Label symbols (s_pkg)', 's_pkg.ttf', 'symbol'],
  ['Label symbols (s_pnt)', 's_pnt.ttf', 'symbol'],
  ['Label symbols (s_rcy)', 's_rcy.ttf', 'symbol'],
  ['Label symbols (s_rph)', 's_rph.ttf', 'symbol'],
  ['Label symbols (s_txc)', 's_txc.ttf', 'symbol'],
  ['Label symbols (s_wrn)', 's_wrn.ttf', 'symbol'],
];
// Groups consecutive code points into [start, end] ranges so the file stays small.
function toRanges(codes) {
  const ranges = [];
  for (const code of codes) {
    const last = ranges[ranges.length - 1];
    if (last && code === last[1] + 1) last[1] = code; else ranges.push([code, code]);
  }
  return ranges;
}
const FONT_DIR = process.env.WINDIR ? path.join(process.env.WINDIR, 'Fonts') : 'C:\\Windows\\Fonts';
const OUT = path.join(__dirname, '..', 'gui', 'standard-symbols.js');

// Reads the cmap table and returns the list of code points that map to a real glyph.
function codePoints(buffer) {
  const u16 = o => buffer.readUInt16BE(o), u32 = o => buffer.readUInt32BE(o);
  const tables = u16(4);
  let cmapOffset = -1;
  for (let i = 0; i < tables; i++) { const r = 12 + i * 16; if (buffer.toString('latin1', r, r + 4) === 'cmap') cmapOffset = u32(r + 8); }
  if (cmapOffset < 0) throw new Error('no cmap table');
  const count = u16(cmapOffset + 2);
  let best = -1, bestScore = -1;
  for (let i = 0; i < count; i++) {
    const rec = cmapOffset + 4 + i * 8, platform = u16(rec), encoding = u16(rec + 2), offset = cmapOffset + u32(rec + 4);
    const format = u16(offset);
    const score = (format === 4 || format === 12 ? 10 : 0) + (platform === 3 && encoding === 0 ? 5 : 0) + (platform === 3 && encoding === 1 ? 3 : 0);
    if (score > bestScore) { bestScore = score; best = offset; }
  }
  const format = u16(best), codes = new Set();
  if (format === 4) {
    const segX2 = u16(best + 6), ends = best + 14, starts = ends + segX2 + 2, deltas = starts + segX2, rangeOffsets = deltas + segX2;
    for (let s = 0; s < segX2 / 2; s++) {
      const end = u16(ends + s * 2), start = u16(starts + s * 2), delta = u16(deltas + s * 2), ro = u16(rangeOffsets + s * 2);
      for (let c = start; c <= end && c !== 0xFFFF; c++) {
        let glyph;
        if (ro === 0) glyph = (c + delta) & 0xFFFF;
        else glyph = u16(rangeOffsets + s * 2 + ro + (c - start) * 2);
        if (glyph !== 0 && glyph !== undefined) codes.add(c);
      }
    }
  } else if (format === 12) {
    const groups = u32(best + 12);
    for (let g = 0; g < groups; g++) { const r = best + 16 + g * 12; for (let c = u32(r); c <= u32(r + 4); c++) codes.add(c); }
  } else throw new Error('unsupported cmap format ' + format);
  return [...codes].sort((a, b) => a - b);
}

const catalog = [];
for (const [name, file, mode] of FONTS) {
  const full = path.join(FONT_DIR, file);
  if (!fs.existsSync(full)) { console.warn('skipped (not installed): ' + name); continue; }
  let codes = codePoints(fs.readFileSync(full)).filter(code => code > 0x20 && (code < 0x7F || code > 0x9F));
  if (mode === 'unicode') codes = codes.filter(code => SYMBOL_BLOCKS.some(([a, b]) => code >= a && code <= b));
  const ranges = toRanges(codes);
  catalog.push({ name, font: name === 'Arial Unicode MS (all characters)' ? 'Arial Unicode MS' : name, count: codes.length, ranges });
  console.log(name + ': ' + codes.length + ' symbols in ' + ranges.length + ' ranges');
}
fs.writeFileSync(OUT, '// Generated by scripts/generate-standard-symbols.js. Lists character code ranges only; the glyphs come from the installed fonts.\n' +
  'window.StandardSymbols = ' + JSON.stringify(catalog) + ';\n');
console.log('wrote ' + OUT);
