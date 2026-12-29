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
  await Promise.all(['standard-symbols.js', 'word-symbols.js'].map(file => QLabelStartup.loadScript(file)));
}

async function verifySymbols(referenceUrls) {
  // Preserve the application's insertion and object creation. Bypass repeated
  // editor painting, disk writes and recent-history updates in the batch.
  for (const name of ['pushSnapshot','renderEditorElements','updateEditorPreview','touchEditor','persistEditor','noteRecentObjectUsage','readEditorIntoDraft']) {
    if (typeof window[name] === 'function') window[name] = () => {};
  }
  const entries = await window.auditSymbolEntries();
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
  const images = await Promise.all(entries.filter(entry => !entry.drawGlyph).map(async entry => {
    const image = new Image();
    image.src = entry.src;
    await image.decode();
    return [entry, image];
  }));
  const fixedImages = new Map(images);
  const fontPreviews = new Map();

  for (let index = 0; index < entries.length; index++) {
    if (index % 48 === 0) {
      for (const bitmap of fontPreviews.values()) bitmap.close();
      fontPreviews.clear();
      const batch = entries.slice(index, index + 48).filter(entry => entry.drawGlyph);
      await Promise.all(batch.map(async entry => {
        try {
          const png = Uint8Array.from(atob(entry.src.split(',')[1]), character => character.charCodeAt(0));
          fontPreviews.set(entry, await createImageBitmap(new Blob([png], {type:'image/png'})));
        }
        catch (error) { throw new Error(`Cannot decode ${entry.name}: ${error.message}`); }
      }));
    }
    const entry = entries[index];
    const tally = result[entry.category] ??= {tested:0, passed:0};
    tally.tested++;
    const artwork = fontPreviews.get(entry) || fixedImages.get(entry);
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
    await window.insertTisSymbolAt(index, null);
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
    if ((index + 1) % 2000 === 0) {
      console.log('AUDIT ' + (index + 1) + '/' + entries.length + ' issues=' + issues.length);
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }
  return {result, issues, sourceDiffs, oldBoundsOverflow, total:entries.length};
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
      // Expose catalog entries only in the isolated test renderer.
      const source = fs.readFileSync(path.join(root, 'gui/tis-symbols.js'), 'utf8');
      const instrumented = source.replace(/\}\)\(\);\s*$/, `
        window.auditSymbolEntries = async () => {
          await loadCustomSymbols();
          for (const category of categories) await ensureSymbolFont(category)?.promise;
          rememberSymbol = () => {};
          return symbols;
        };
      })();`);
      if (source === instrumented) throw new Error('Symbol module could not be instrumented');
      await run(instrumented);
      const output = await run('(' + verifySymbols + ')(' + JSON.stringify(referenceUrls) + ')');
      console.log(JSON.stringify(output));
      if (output.total !== 49611 || Object.keys(output.result).length !== 41 || output.issues.length || Object.keys(output.sourceDiffs).length) {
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
