'use strict';
const { app } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');

const root = process.env.QLABEL_TEST_APP || path.resolve(__dirname, '..');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'qlabel-symbol-audit-'));
const windowsFontFiles = {
  Wingdings:'wingding.ttf', 'Wingdings 2':'WINGDNG2.TTF', 'Wingdings 3':'WINGDNG3.TTF',
  Webdings:'webdings.ttf', Symbol:'symbol.ttf', Marlett:'marlett.ttf', 'MT Extra':'MTEXTRA.TTF',
  'Bookshelf Symbol 7':'BSSYM7.TTF', 'Segoe MDL2 Assets':'segmdl2.ttf', 'Segoe UI Symbol':'seguisym.ttf',
  'Segoe UI Emoji':'seguiemj.ttf', 'Segoe UI Historic':'seguihis.ttf', 'Arial Unicode MS (all characters)':'ARIALUNI.TTF',
  'Segoe Fluent Icons':'SegoeIcons.ttf', 'HoloLens MDL2 Assets':'holomdl2.ttf', 'Nirmala UI':'Nirmala.ttf',
  Bahnschrift:'bahnschrift.ttf', Gadugi:'gadugi.ttf', Ebrima:'ebrima.ttf', Sitka:'SitkaVF.ttf',
  'Leelawadee UI':'LeelawUI.ttf', 'Mongolian Baiti':'monbaiti.ttf', 'Javanese Text':'javatext.ttf',
  'Malgun Gothic':'malgun.ttf', 'Segoe UI Variable':'SegUIVar.ttf'
};
const referenceUrls = Object.fromEntries(Object.entries(windowsFontFiles).map(([name, file]) =>
  [name, pathToFileURL(path.join(process.env.WINDIR || 'C:/Windows', 'Fonts', file)).href]));
for (const key of ['appData', 'userData', 'sessionData', 'desktop', 'documents']) app.setPath(key, profile);
require(path.join(root, 'gui/startup-association')).startRegistration = () => null;

async function audit() {
  while (appInitializing) await new Promise(resolve => setTimeout(resolve, 40));
  hideProjectHome();
  openEditor(blankTemplate());
  const seed = document.createElement('canvas');
  seed.width = seed.height = 32;
  seed.getContext('2d').fillRect(4, 5, 18, 20);
  await zebra.saveSettings({customSymbols:[{id:'audit-custom', name:'Audit custom', src:seed.toDataURL()}]});
}

async function verifySymbols(referenceUrls, mode) {
  await TisSymbolMenu.openPicker();
  const select = document.querySelector('.tis-category-select');
  const pause = () => new Promise(resolve => setTimeout(resolve, 25));
  for (let i = 0; i < 400 && select.options.length < 41; i++) await pause();
  if (select.options.length !== 41) throw new Error('Incomplete picker catalog');
  const alreadyTested = new Set(['Segoe MDL2 Assets','Segoe UI Emoji','Bahnschrift','Sitka','Mongolian Baiti','Segoe UI Variable']);
  const arial = 'Arial Unicode MS (all characters)';
  const categories = [...select.options].map(o => o.value).filter(name =>
    !alreadyTested.has(name) && (mode === 'arial' ? name === arial : name !== arial));
  // Keep the real picker and insert event handlers. Avoid writing or redrawing
  // thousands of temporary objects. Each inserted bitmap is still verified.
  for (const name of ['pushSnapshot','renderEditorElements','updateEditorPreview','touchEditor','persistEditor','noteRecentObjectUsage']) {
    if (typeof window[name] === 'function') window[name] = () => {};
  }

  // Recent history is verified separately. Avoid rebuilding its thumbnails
  // on every click while still invoking the picker and its actual Insert handler.
  document.querySelector('.tis-recent-list').remove();

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', {willReadFrequently:true});
  const reference = document.createElement('canvas');
  reference.width = reference.height = 160;
  const ref = reference.getContext('2d', {willReadFrequently:true});
  const families = new Map([...window.StandardSymbols, ...window.WordSymbols].map(font => [font.name, font.font]));
  const sourceFamilies = new Map();
  for (const name of families.keys()) {
    const bundled = /^Label symbols \((s_[a-z]+)\)$/.exec(name);
    const url = bundled ? 'assets/Seagull/' + bundled[1] + '.ttf' : referenceUrls[name];
    if (!url) throw new Error('No original font file mapped for ' + name);
    const family = 'AuditSource' + sourceFamilies.size;
    const face = new FontFace(family, 'url(' + JSON.stringify(url) + ')');
    await face.load();
    document.fonts.add(face);
    sourceFamilies.set(name, family);
  }
  const originalCanvas = document.createElement('canvas');
  originalCanvas.width = originalCanvas.height = 100;
  const originalContext = originalCanvas.getContext('2d', {willReadFrequently:true});
  const result = {};
  const issues = [];
  const sourceDiffs = {};
  let oldBoundsOverflow = 0;
  const original = editing.elements.length;
  const threshold = [0.299, 0.587, 0.114];
  function checkPixels(data, width, height) {
    const stride = Math.ceil(width / 8);
    const bytes = new Uint8Array(stride * height);
    let ink = 0;
    for (let y = 0, p = 0; y < height; y++) {
      for (let x = 0; x < width; x++, p += 4) {
        if (data[p]*threshold[0] + data[p+1]*threshold[1] + data[p+2]*threshold[2] < 200) {
          bytes[y*stride + (x >> 3)] |= 128 >> (x & 7);
          ink++;
        }
      }
    }
    return {bytes, ink};
  }
  const mask = (image, width, height) => {
    canvas.width = width;
    canvas.height = height;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    return checkPixels(context.getImageData(0, 0, width, height).data, width, height);
  };
  const bin = b => Array.from(b, value => value.toString(16).padStart(2, '0')).join('');
  function originalMask(entry) {
    const text = String.fromCodePoint(entry.codepoint);
    const ctx = originalContext;
    const family = sourceFamilies.get(entry.category);
    const cloud = entry.category === 'Segoe UI Emoji' && entry.codepoint === 0x2601;
    ctx.clearRect(0, 0, 100, 100);
    if (!cloud) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, 100, 100);
    }
    ctx.textAlign = 'center';
    ctx.font = '72px ' + family;
    let m = ctx.measureText(text);
    const scale = Math.min(1, 88 / Math.max(1, m.actualBoundingBoxLeft + m.actualBoundingBoxRight,
      m.actualBoundingBoxAscent + m.actualBoundingBoxDescent));
    ctx.font = (72 * scale) + 'px ' + family;
    m = ctx.measureText(text);
    const left = (100 - m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2;
    const top = (100 - m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    ctx.fillStyle = '#000';
    ctx.fillText(text, left + m.actualBoundingBoxLeft, top + m.actualBoundingBoxAscent);
    const pixels = ctx.getImageData(0, 0, 100, 100).data;
    if (cloud) for (let p = 0; p < pixels.length; p += 4) {
      pixels[p] = pixels[p + 1] = pixels[p + 2] = 255 - pixels[p + 3];
    }
    return checkPixels(pixels, 100, 100);
  }
  const blankSignature = new Map();
  function signature(family, code) {
    ref.clearRect(0, 0, 160, 160);
    ref.font = '72px ' + JSON.stringify(family);
    ref.fillText(String.fromCodePoint(code), 40, 100);
    const data = ref.getImageData(0, 0, 160, 160).data;
    let hash = 2166136261;
    for (let p = 3; p < data.length; p += 4) hash = Math.imul(hash ^ data[p], 16777619);
    return hash;
  }

  let total = 0;
  const visited = new Set();
  for (const category of categories) {
    select.value = category;
    select.dispatchEvent(new Event('change', {bubbles:true}));
    const grid = document.querySelector('.tis-symbol-grid');
    for (let i = 0; i < 400 && !grid.querySelector('.tis-symbol-card'); i++) await pause();
    if (!grid.querySelector('.tis-symbol-card')) throw new Error('No symbols in ' + category);
    const tally = result[category] = {tested:0, passed:0};
    grid.parentElement.onscroll = null;
    let pendingCards = [...grid.querySelectorAll('.tis-symbol-card')].reverse();
    grid.replaceChildren();
    while (true) {
      if (!pendingCards.length) {
        grid._appendSymbols?.();
        pendingCards = [...grid.querySelectorAll('.tis-symbol-card')].reverse();
        grid.replaceChildren();
        if (!pendingCards.length) break;
      }
      const card = pendingCards.pop();
      grid.append(card);
      const name = card.getAttribute('aria-label');
      if (visited.has(category + ':' + name)) throw new Error('Repeated symbol ' + name);
      visited.add(category + ':' + name);
      const code = / U\+([0-9A-F]+)$/i.exec(name);
      const entry = {category, name, codepoint:code && parseInt(code[1],16), drawGlyph:!!code && families.has(category)};
      tally.tested++;
      const artwork = card.querySelector('img');
      if (!artwork.complete || !artwork.naturalWidth) await artwork.decode();
      const sourceWidth = artwork.naturalWidth || artwork.width;
      const sourceHeight = artwork.naturalHeight || artwork.height;
      const ratio = Math.min(1, 1024 / Math.max(sourceWidth, sourceHeight));
      const width = Math.max(1, Math.round(sourceWidth * ratio));
      const height = Math.max(1, Math.round(sourceHeight * ratio));
      const expected = mask(artwork, width, height);
      let clipped = false;
      if (entry.drawGlyph) {
        const stride = Math.ceil(width / 8);
        clipped = expected.bytes.subarray(0, stride).some(Boolean) ||
          expected.bytes.subarray((height - 1) * stride).some(Boolean);
        for (let row = 0; row < height && !clipped; row++) {
          const first = expected.bytes[row * stride];
          const last = expected.bytes[(row + 1) * stride - 1];
          clipped = Boolean((first & 128) || (last & (128 >> ((width - 1) & 7))));
        }
      }
      let fallback = false;
      if (entry.drawGlyph) {
        const family = families.get(entry.category);
        if (!blankSignature.has(family)) blankSignature.set(family, signature(family, 0x10FFFF));
        fallback = signature(family, entry.codepoint) === blankSignature.get(family);
        ref.textAlign = 'center';
        const bounds = ref.measureText(String.fromCodePoint(entry.codepoint));
        if (bounds.actualBoundingBoxLeft > 50 || bounds.actualBoundingBoxRight > 50 ||
            bounds.actualBoundingBoxAscent > 78 || bounds.actualBoundingBoxDescent > 22) oldBoundsOverflow++;
        ref.textAlign = 'start';
      }
      card.click();
      document.querySelector('.tis-insert').click();
      for (let microtask = 0; microtask < 8; microtask++) await Promise.resolve();
      for (let i = 0; i < 200 && editing.elements.length === original; i++) await pause();
      const element = editing.elements.at(-1);
      const inserted = editing.elements.length === original + 1 && element?.type === 'image'
        && element.bitmap_width === width && element.bitmap_height === height;
      const matches = inserted && element.bitmap_hex === bin(expected.bytes);
      if (entry.drawGlyph) {
        const source = originalMask(entry);
        if (!source.ink || source.bytes.some((byte, offset) => byte !== expected.bytes[offset])) {
          const difference = sourceDiffs[entry.category] ??= {count:0, samples:[]};
          difference.count++;
          if (difference.samples.length < 8) difference.samples.push(entry.name);
        }
      }
      if (expected.ink && !fallback && !clipped && matches) tally.passed++;
      else issues.push({name:entry.name, ink:expected.ink, fallback, clipped, inserted, matches});
      editing.elements.length = original;
      card.remove();
      total++;
      if (total % 1000 === 0) console.log('AUDIT ' + mode + ' ' + total + ' issues=' + issues.length);
    }
  }
  return {result, issues, sourceDiffs, oldBoundsOverflow, total};
}

app.once('browser-window-created', (_, win) => {
  win.setOpacity(0);
  win.show = () => win.showInactive();
  win.webContents.setBackgroundThrottling(false);
  win.webContents.on('console-message', (_, __, message) => {
    if (message.startsWith('AUDIT ')) console.log(message);
  });
  win.webContents.once('did-finish-load', async () => {
    try {
      const run = code => win.webContents.executeJavaScript(code);
      await run('(' + audit + ')()');
      const mode = process.env.QLABEL_SYMBOL_BATCH;
      if (!['arial','other'].includes(mode)) throw new Error('Set QLABEL_SYMBOL_BATCH to arial or other');
      const output = await run('(' + verifySymbols + ')(' + JSON.stringify(referenceUrls) + ',' + JSON.stringify(mode) + ')');
      console.log(JSON.stringify(output));
      if (output.total !== (mode === 'arial' ? 38892 : 8237) || Object.keys(output.result).length !== (mode === 'arial' ? 1 : 34) || output.issues.length || Object.keys(output.sourceDiffs).length) {
        throw new Error('Unexpected catalog coverage or symbol failures');
      }
      app.exit(0);
    } catch (error) {
      console.error(error?.stack || error);
      app.exit(1);
    }
  });
});
require(path.join(root, 'gui/main'));

