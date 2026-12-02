'use strict';
// Rename an object from its canvas name label: pen on hover, caret at the end on click, check mark to save.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const Editor = require('../gui/object-name-editor');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('a new name is trimmed and accepted', () => {
  const a = { label: 'Text 1' }, b = { label: 'Other' };
  assert.deepEqual(Editor.validateName([a, b], a, '  Price   tag '), { ok: true, name: 'Price tag' });
  assert.deepEqual(Editor.validateName([a, b], a, 'text 1'), { ok: true, name: 'text 1' }, 'its own name is not a duplicate');
});

test('an empty name or a name used by another object is refused with a reason', () => {
  const a = { label: 'Text 1' }, b = { label: 'Other' };
  assert.equal(Editor.validateName([a, b], a, '   ').ok, false);
  const taken = Editor.validateName([a, b], a, 'other');
  assert.equal(taken.ok, false);
  assert.match(taken.reason, /already used/);
});

test('the pen and check icons, the caret at the end and Enter/Esc are wired up and the script is loaded', () => {
  const src = read('gui/object-name-editor.js');
  assert.match(src, /data-name-pen/);
  assert.match(src, /Save name/);
  assert.match(src, /setSelectionRange\(end,end\)/);
  assert.match(src, /event\.key==='Enter'/);
  assert.match(src, /event\.key==='Escape'/);
  assert.doesNotMatch(src, /[—–]/);
  assert.match(read('gui/document-launch-defer.js'), /'object-name-editor\.js'/);
});

// Behaviour of the pen (part of the name label), the check mark and the rename, in a DOM shaped like the canvas name label.
const { JSDOM } = require('jsdom');
const Render = require('../gui/editor-selection-render');
function harness(label = 'Text 1') {
  const markup = Render.renderObjectName({ type: 'text', label }, { x: 0, y: 0, w: 10, h: 5 }, 1, 'Text');
  const dom = new JSDOM('<body><div class="canvaswrap"><svg>' + markup + '</svg></div></body>', { pretendToBeVisual: true });
  const { document } = dom.window, text = document.querySelector('.selection-object-name-content text');
  text.getBoundingClientRect = () => ({ left: 100, right: 160, top: 50, bottom: 62, width: 60, height: 12 });
  text.getBBox = () => ({ x: 4, y: -14, width: 60, height: 12 });
  const element = { type: 'text', label }, other = { type: 'text', label: 'Other' }, template = { elements: [element, other] };
  const calls = [];
  Object.assign(globalThis, { getEditorSel: () => 0, getEditingTemplate: () => template, pushSnapshot: () => calls.push('snapshot'), touchEditor: () => calls.push('touch'), renderEditorElements: () => calls.push('render'), drawEditorCanvas: () => calls.push('draw') });
  const instance = Editor.install(document);
  const pen = () => document.querySelector('[data-name-pen]');
  return { dom, document, text, element, other, calls, instance, pen, button: instance.button, input: () => document.querySelector('input[aria-label="Object name"]'), close() { instance.dispose(); dom.window.close(); } };
}
// One press on the pen is enough: editing starts on pointerdown, so a canvas redraw before the click cannot swallow it.
const clickPen = h => h.pen().dispatchEvent(new h.dom.window.MouseEvent('pointerdown', { bubbles: true, cancelable: true }));

test('the name label carries a pen that is part of the SVG, placed right after the drawn name', () => {
  const h = harness();
  try {
    assert.ok(h.pen(), 'the pen is drawn inside the name label');
    assert.ok(h.pen().closest('.selection-object-name-content'), 'so it moves with the name when the canvas scrolls');
    assert.equal(h.pen().getAttribute('transform'), 'translate(76 -7)', 'text end (4 + 60) plus 12');
    assert.equal(h.document.querySelector('.selection-name-hover').getAttribute('width'), '88');
    assert.equal(h.button.hidden, true, 'the check mark is hidden until editing starts');
    assert.equal(h.button.style.display, 'none', 'an inline display value must not override hidden');
  } finally { h.close(); }
});

test('group names have no rename pen', () => {
  assert.doesNotMatch(Render.renderGroupSelectionName({ x: 0, y: 0, w: 10, h: 5 }, 'Group', 1), /data-name-pen/);
});

test('clicking the pen starts editing with the caret at the end and shows the check mark', () => {
  const h = harness('Text 1');
  try {
    clickPen(h);
    const input = h.input();
    assert.ok(input, 'an input appears');
    assert.equal(input.value, 'Text 1');
    assert.equal(input.selectionStart, 6);
    assert.equal(input.selectionEnd, 6);
    assert.equal(h.button.style.display, 'grid');
    assert.equal(h.button.title, 'Save name');
    assert.match(h.button.innerHTML, /circle/);
    assert.equal(h.text.style.visibility, 'hidden', 'the drawn name is hidden while typing');
  } finally { h.close(); }
});

test('deleting characters then the check mark saves the new name and hides the check mark', () => {
  const h = harness('Text 1');
  try {
    clickPen(h);
    const input = h.input();
    input.value = input.value.slice(0, -2) + 'AB';
    h.button.click();
    assert.equal(h.element.label, 'TextAB');
    assert.deepEqual(h.calls, ['snapshot', 'touch', 'render', 'draw']);
    assert.equal(h.input(), null);
    assert.equal(h.button.style.display, 'none');
    assert.equal(h.text.style.visibility, '');
  } finally { h.close(); }
});

test('Escape cancels, an empty or duplicate name is refused and keeps the field open', () => {
  const h = harness('Text 1');
  try {
    clickPen(h);
    let input = h.input();
    input.value = 'Changed';
    input.dispatchEvent(new h.dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    assert.equal(h.element.label, 'Text 1');
    assert.equal(h.input(), null);
    assert.equal(h.button.style.display, 'none');
    clickPen(h);
    input = h.input();
    input.value = 'other';
    h.button.click();
    assert.ok(h.input(), 'a duplicate keeps the field open');
    assert.match(h.input().title, /already used/);
    assert.equal(h.element.label, 'Text 1');
    h.input().value = '   ';
    h.button.click();
    assert.ok(h.input(), 'an empty name keeps the field open');
    assert.equal(h.calls.length, 0, 'nothing was saved');
  } finally { h.close(); }
});
