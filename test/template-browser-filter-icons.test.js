'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const filtersDir = path.join(__dirname, '..', 'gui', 'assets', 'template-browser', 'filters');
const iconsDir = path.join(__dirname, '..', 'gui', 'assets', 'template-browser', 'item-icons');

function loadFilterApi() {
  const dom = new JSDOM('<!doctype html><body></body>', { runScripts: 'dangerously' });
  dom.window.eval(fs.readFileSync(require.resolve('../gui/template-browser-filter-catalog'), 'utf8'));
  return { api: dom.window.QLabelTemplateBrowserFilters, close: () => dom.window.close() };
}

test('every filter catalog item has a packaged Q LABEL item icon SVG', () => {
  const { api, close } = loadFilterApi();
  const files = ['standards.json', 'industries.json', 'shapes.json'];
  const slugs = new Set();
  for (const file of files) {
    const json = JSON.parse(fs.readFileSync(path.join(filtersDir, file), 'utf8'));
    for (const item of json.FilterItems || []) {
      const slug = api.filterItemSlug(item.Name);
      assert.ok(slug, `slug for ${item.Name}`);
      assert.equal(slugs.has(slug), false, `duplicate slug ${slug}`);
      slugs.add(slug);
      const iconPath = path.join(iconsDir, `${slug}.svg`);
      assert.ok(fs.existsSync(iconPath), `missing icon ${iconPath}`);
      const svg = fs.readFileSync(iconPath, 'utf8');
      assert.match(svg, /^<svg[\s\S]*<\/svg>\s*$/);
      assert.doesNotMatch(svg, /bartender/i);
      const url = api.filterItemIconUrl(item.Icon, item.Name);
      assert.match(url, /item-icons\/[^/]+\.svg$/);
      assert.doesNotMatch(url, /filter-tile-neutral|bartender-images-cdn/i);
    }
  }
  assert.equal(slugs.size, fs.readdirSync(iconsDir).filter((name) => name.endsWith('.svg')).length);
  close();
});

test('shape filter icons stay visible on white filter tiles', () => {
  const shapes = JSON.parse(fs.readFileSync(path.join(filtersDir, 'shapes.json'), 'utf8'));
  const { api, close } = loadFilterApi();
  for (const item of shapes.FilterItems || []) {
    if (String(item.Background || '').toUpperCase() !== '#FFFFFF') continue;
    const svg = fs.readFileSync(path.join(iconsDir, `${api.filterItemSlug(item.Name)}.svg`), 'utf8');
    assert.doesNotMatch(svg, /stroke="#fff"/i, `${item.Name} must not use white ink on a white tile`);
  }
  close();
});
