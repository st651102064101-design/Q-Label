'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

test('preview SVG clips label artwork to rounded label bounds', () => {
  const w = new JSDOM('', { runScripts: 'outside-only' }).window;
  w.eval(fs.readFileSync(path.join(__dirname, '../gui/object-data.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(__dirname, '../gui/preview.js'), 'utf8'));
  const template = {
    width_mm: 50,
    height_mm: 25,
    label_shape: 'rounded',
    corner_radius_mm: 2,
    elements: [{ type: 'box', x_mm: -3, y_mm: -2, width_mm: 56, height_mm: 8, fill_color: '#c00' }],
  };
  const svg = w.LabelPreview.renderPreviewSVG(template, {}, [0], {}, { designSheet: true });
  assert.match(svg, /id="label-content-clip"/);
  assert.match(svg, /clip-path="url\(#label-content-clip\)"/);
  const doc = new w.DOMParser().parseFromString(svg, 'image/svg+xml');
  assert.ok(doc.querySelector('#label-content-clip rect[rx]'));
  assert.ok(doc.querySelector('[data-label-element="0"]')?.closest('g[clip-path]'));
});

test('picture artwork is clipped to the object frame when rotated', () => {
  const w = new JSDOM('', { runScripts: 'outside-only' }).window;
  w.eval(fs.readFileSync(path.join(__dirname, '../gui/object-data.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(__dirname, '../gui/picture-color.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(__dirname, '../gui/preview.js'), 'utf8'));
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const template = {
    width_mm: 40,
    height_mm: 60,
    elements: [{
      type: 'image',
      x_mm: 5,
      y_mm: 5,
      width_mm: 20,
      height_mm: 30,
      rotation_deg: 15,
      color_image_data: png,
      bitmap_width: 1,
      bitmap_height: 1,
      bitmap_hex: '00',
    }],
  };
  const svg = w.LabelPreview.renderPreviewSVG(template, {}, [0], {}, { designSheet: true, editorPlaceholders: true });
  assert.match(svg, /overflow="hidden"/);
  assert.match(svg, /data-color-picture="true"/);
});

test('editor design view shows artwork that overflows the label, print view stays clipped', () => {
  const w = new JSDOM('', { runScripts: 'outside-only' }).window;
  w.eval(fs.readFileSync(path.join(__dirname, '../gui/object-data.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(__dirname, '../gui/preview.js'), 'utf8'));
  const template = {
    width_mm: 50,
    height_mm: 25,
    elements: [{ type: 'box', x_mm: 40, y_mm: 5, width_mm: 30, height_mm: 8 }],
  };
  const editor = w.LabelPreview.renderPreviewSVG(template, {}, [0], {}, { designSheet: true, editorPlaceholders: true });
  assert.doesNotMatch(editor, /clip-path="url\(#label-content-clip\)"/);
  const design = w.LabelPreview.renderPreviewSVG(template, {}, [0], {}, { designSheet: true });
  assert.match(design, /clip-path="url\(#label-content-clip\)"/);
});
