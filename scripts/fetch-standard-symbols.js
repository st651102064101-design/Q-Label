'use strict';
// Polite, resumable download of standard symbol SVGs (ISO 7000, IEC 60417, ISO 7010, GHS, ISO 15223-1) from Wikimedia Commons.
// Every file keeps its source page, author and license in manifest.json. Files whose license is not clearly open go to _review/
// and are never wired into the app until someone has checked them.
// Usage: node scripts/fetch-standard-symbols.js [--only=iso7000,iec60417,iso7010,ghs,iso15223]
const fs = require('node:fs'), path = require('node:path');

const OUT = path.join(__dirname, '..', 'gui', 'assets', 'standard-symbols');
const MANIFEST = path.join(OUT, 'manifest.json');
const API = 'https://commons.wikimedia.org/w/api.php';
const UA = 'QLabelSymbolFetch/1.0 (standard symbol import; polite single-threaded client)';
const SETS = {
  iso7000: { name: 'ISO 7000', roots: ['ISO 7000 symbols'], depth: 2 },
  iec60417: { name: 'IEC 60417', roots: ['IEC 60417 symbols'], depth: 2 },
  iso7010: { name: 'ISO 7010', roots: ['ISO 7010 safety signs by number', 'ISO 7010 safety signs'], depth: 2 },
  ghs: { name: 'GHS', roots: ['GHS pictograms (Vector drawings)', 'GHS pictograms'], depth: 1 },
  iso15223: { name: 'ISO 15223-1', roots: ['ISO 15223-1 symbols'], depth: 2 },
};
// License names that clearly allow redistribution. Anything else is quarantined for review.
const OPEN = /^(public domain|pd\b|pd-|cc0|cc[ -]by(?![- ]nc)(?![- ]nd)|cc[ -]by[- ]sa|attribution|no restrictions|copyrighted free use|gfdl|bsd|mit\b|apache)/i;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let lastCall = 0;

async function polite(url, expect = 'json') {
  for (let attempt = 0; attempt < 8; attempt++) {
    const wait = Math.max(0, lastCall + 1100 - Date.now());
    if (wait) await sleep(wait);
    lastCall = Date.now();
    const response = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Encoding': 'gzip' } });
    if (response.status === 429 || response.status >= 500) {
      const retry = Number(response.headers.get('retry-after')) || 10 * (attempt + 1);
      console.log(`  ${response.status}, waiting ${retry}s`);
      await sleep(retry * 1000);
      continue;
    }
    if (!response.ok) throw new Error(`${response.status} ${url}`);
    return expect === 'json' ? response.json() : response.text();
  }
  throw new Error('gave up: ' + url);
}
const api = params => polite(API + '?' + new URLSearchParams({ format: 'json', ...params }));

async function listFiles(root, depth, seen = new Set()) {
  if (seen.has(root)) return [];
  seen.add(root);
  const files = [], subs = [];
  let cont = {};
  for (;;) {
    const d = await api({ action: 'query', list: 'categorymembers', cmtitle: 'Category:' + root, cmtype: 'file|subcat', cmlimit: '500', ...cont });
    for (const m of d.query.categorymembers) (m.ns === 14 ? subs : files).push(m.title);
    if (!d.continue) break;
    cont = d.continue;
  }
  if (depth > 0) for (const sub of subs) files.push(...await listFiles(sub.replace(/^Category:/, ''), depth - 1, seen));
  return files;
}

const clean = value => String(value || '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const safeName = title => title.replace(/^File:/, '').replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, '_');

async function infoFor(titles) {
  const out = [];
  for (let i = 0; i < titles.length; i += 50) {
    const d = await api({ action: 'query', titles: titles.slice(i, i + 50).join('|'), prop: 'imageinfo', iiprop: 'url|mime|size|extmetadata' });
    for (const page of Object.values(d.query.pages || {})) {
      const info = page.imageinfo?.[0];
      if (!info) continue;
      const meta = info.extmetadata || {};
      out.push({
        title: page.title, url: info.url, mime: info.mime, bytes: info.size,
        license: clean(meta.LicenseShortName?.value), licenseUrl: clean(meta.LicenseUrl?.value),
        author: clean(meta.Artist?.value), credit: clean(meta.Credit?.value), page: 'https://commons.wikimedia.org/wiki/' + encodeURIComponent(page.title.replace(/ /g, '_')),
      });
    }
    console.log(`  metadata ${Math.min(i + 50, titles.length)}/${titles.length}`);
  }
  return out;
}

async function main() {
  const only = (process.argv.find(arg => arg.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
  fs.mkdirSync(OUT, { recursive: true });
  const manifest = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : { generated: null, files: {} };
  for (const [key, set] of Object.entries(SETS)) {
    if (only.length && !only.includes(key)) continue;
    console.log(`== ${set.name}`);
    let titles = [];
    for (const root of set.roots) { try { titles.push(...await listFiles(root, set.depth)); } catch (error) { console.log('  category skipped: ' + root + ' (' + error.message + ')'); } }
    titles = [...new Set(titles)].filter(title => /\.svg$/i.test(title));
    console.log(`  ${titles.length} svg files listed`);
    const todo = titles.filter(title => !manifest.files[title]);
    const infos = await infoFor(todo);
    let done = 0;
    for (const info of infos) {
      if (!/svg/i.test(info.mime)) continue;
      const open = OPEN.test(info.license);
      const folder = path.join(OUT, open ? key : path.join('_review', key));
      fs.mkdirSync(folder, { recursive: true });
      const file = path.join(folder, safeName(info.title));
      try {
        if (!fs.existsSync(file)) fs.writeFileSync(file, await polite(info.url, 'text'));
        manifest.files[info.title] = { set: set.name, file: path.relative(OUT, file).replace(/\\/g, '/'), open, ...info };
        done++;
      } catch (error) { console.log('  failed: ' + info.title + ' ' + error.message); }
      if (done % 25 === 0) { manifest.generated = new Date().toISOString(); fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 1)); console.log(`  downloaded ${done}/${infos.length}`); }
    }
    manifest.generated = new Date().toISOString();
    fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 1));
    console.log(`  ${set.name} done: ${done} downloaded`);
  }
  const all = Object.values(manifest.files), open = all.filter(file => file.open).length;
  console.log(`TOTAL ${all.length} files, ${open} open license, ${all.length - open} in _review`);
}
main().catch(error => { console.error(error); process.exit(1); });
