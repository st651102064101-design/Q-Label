'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { applyTextParagraphAlign, innerLabelWidthMm, topLeftFromElement, elementFromTopLeft } = require('../gui/text-paragraph-layout.js');

function preview() {
  const measure = { measureText: (t) => ({ width: String(t).length * 8, actualBoundingBoxLeft: 0, actualBoundingBoxRight: String(t).length * 8 }) };
  const window = { TextMeasure: { context: () => measure, width: (_f, t) => String(t).length * 8, graphemes: (t) => Array.from(t) }, ObjectData: { resolve: (e) => e.text } };
  const context = { window, ObjectData: window.ObjectData, document: { createElement: () => ({ getContext: () => measure }) }, Intl };
  vm.runInNewContext(fs.readFileSync(require.resolve('../gui/preview.js'), 'utf8'), context);
  return window.LabelPreview;
}

test('paragraph align left snaps the text box to the label left edge', () => {
  const label = { width_mm: 100, margin_mm: { left: 0, right: 0 } };
  const out = applyTextParagraphAlign({ type: 'text', x_mm: 40, text_box_width_mm: 60, text_align: 'left' }, label, 'left');
  assert.ok(Math.abs(out.x_mm) < 1e-9);
  assert.equal(out.text_box_width_mm, 60);
});

test('paragraph align right keeps the box inside the label', () => {
  const label = { width_mm: 100, margin_mm: { left: 0, right: 0 } };
  const out = applyTextParagraphAlign({ type: 'text', x_mm: 30, text_box_width_mm: 88.9, text_align: 'right' }, label, 'right');
  assert.ok(Math.abs(out.x_mm - (100 - 88.9)) < 1e-6);
  assert.equal(out.text_box_width_mm, 88.9);
  assert.ok(out.x_mm + out.text_box_width_mm <= 100 + 1e-6);
});

test('paragraph align center centers the text box on the label', () => {
  const label = { width_mm: 100, margin_mm: { left: 0, right: 0 } };
  const out = applyTextParagraphAlign({ type: 'text', x_mm: 0, text_box_width_mm: 40, text_align: 'center' }, label, 'center');
  assert.equal(out.x_mm, 30);
});

test('formatted text selection keeps layout box width instead of ink-only bounds', () => {
  const source = fs.readFileSync(require.resolve('../gui/renderer.js'), 'utf8');
  assert.match(source, /function textUsesFormattedBox/);
  assert.match(source, /function textSelectionHugsInk\(element\)/);
  assert.match(source, /center','middle','right','end','justify'\]\.includes\(align\)\)return false/);
  assert.match(source, /function textSelectionFrameVerticalMm\(fontSizeMm,contentY,contentH,symmetricPadMm\)/);
  assert.match(source, /TEXT_FRAME_MIN_HEIGHT_EM=1\.28/);
  assert.match(source, /const frame=textSelectionFrameVerticalMm\(fontMm,ink\.contentY\?\?ink\.y,ink\.contentH\?\?ink\.h,symPad\)/);
  assert.match(source, /if\(textSelectionHugsInk\(element\)\)inner=\{\.\.\.inner,x:ink\.x,w:Math\.max\(\.1,ink\.w\)/);
  assert.match(source, /return \{\.\.\.box,w:box\.w\+overflowRight,h:Math\.max\(box\.h,ink\.h\)/);
});

test('formatting toolbar applies paragraph layout when text_align changes', () => {
  const source = fs.readFileSync(require.resolve('../gui/formatting-toolbar.js'), 'utf8');
  assert.match(source, /TextParagraphLayout\.applyTextParagraphAlign/);
});

test('right-aligned formatted text anchors to the text box width', () => {
  const api = preview();
  const el = {
    type: 'text',
    text: 'abc',
    font_family: 'Arial',
    font_size_pt: 12,
    text_wrap: false,
    text_align: 'right',
    text_box_width_mm: 30,
    x_mm: 0,
    y_mm: 0,
  };
  const box = api.computeBoxes({ elements: [el] }, {})[0];
  assert.ok(Math.abs(box.w - 30) < 1e-6, 'layout width follows text_box_width_mm');
  const svg = api.renderElement(el, 203, {}, {});
  const tx = Number((svg.match(/<text[^>]*x="([^"]+)"/) || [])[1]);
  assert.ok(Math.abs(tx - 30) < 0.05, `text x=${tx} should anchor at box width 30`);
  assert.match(svg, /text-anchor="end"/);
});

test('inner label width respects horizontal margins', () => {
  assert.equal(innerLabelWidthMm({ width_mm: 100, margin_mm: { left: 5, right: 3 } }), 92);
});
