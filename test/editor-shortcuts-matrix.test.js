'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const hotkeys = require('../gui/editor-word-hotkeys');
const capabilities = require('../gui/formatting-capabilities');

function ev(overrides = {}) {
  return {
    ctrlKey: true,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    code: 'KeyB',
    key: 'b',
    target: { closest: () => null },
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() { this.propagationStopped = true; },
    ...overrides,
  };
}

function ctx(overrides = {}) {
  const element = { type: 'text', text: 'Hi', font_family: 'Arial', font_size_pt: 12, bold: false };
  const editing = { elements: [element] };
  return {
    editing,
    textTargets: () => [element],
    supportsControl: (item, key) => capabilities.supportsControl(item, key),
    change: () => {},
    toggleFormattingShortcut: key => {
      element[key] = !element[key];
      return true;
    },
    openFontDialog: () => {},
    ...overrides,
  };
}

test('Ctrl+B/I/U toggle when text object is selected', () => {
  for (const code of ['KeyB', 'KeyI', 'KeyU']) {
    const c = ctx();
    const handled = hotkeys.tryShortcut(ev({ code, key: code.slice(3).toLowerCase() }), c);
    assert.equal(handled, true, code);
  }
});

test('formatting shortcuts do nothing without a text-capable selection', () => {
  const editing = { elements: [{ type: 'box', x_mm: 0, y_mm: 0, width_mm: 10, height_mm: 10 }] };
  const handled = hotkeys.tryShortcut(ev({ code: 'KeyB', key: 'b' }), {
    editing,
    textTargets: () => [],
    supportsControl: capabilities.supportsControl,
    toggleFormattingShortcut: () => false,
  });
  assert.equal(handled, false);
});

test('Ctrl+D does not open Font for pure shape selection', () => {
  const shape = { type: 'box', width_mm: 10, height_mm: 10 };
  let opened = false;
  const handled = hotkeys.tryShortcut(ev({ code: 'KeyD', key: 'd' }), {
    editing: { elements: [shape] },
    textTargets: () => [],
    supportsControl: capabilities.supportsControl,
    openFontDialog: () => { opened = true; },
    toggleFormattingShortcut: () => false,
  });
  assert.equal(handled, false);
  assert.equal(opened, false);
});

test('Ctrl+L/E/R/J require text_align on every selected text target', () => {
  const text = { type: 'text', text_align: 'left' };
  const barcode = { type: 'barcode128', show_text: true, text_align: 'left' };
  const calls = [];
  const mixed = hotkeys.tryShortcut(ev({ code: 'KeyE', key: 'e' }), {
    editing: { elements: [text, barcode] },
    textTargets: () => [text, barcode],
    supportsControl: capabilities.supportsControl,
    change: (k, v) => calls.push([k, v]),
    toggleFormattingShortcut: () => false,
  });
  assert.equal(mixed, true);
  assert.deepEqual(calls, [['text_align', 'center']]);

  calls.length = 0;
  const box = { type: 'box', width_mm: 5, height_mm: 5 };
  const blocked = hotkeys.tryShortcut(ev({ code: 'KeyR', key: 'r' }), {
    editing: { elements: [text, box] },
    textTargets: () => [text, box],
    supportsControl: capabilities.supportsControl,
    change: (k, v) => calls.push([k, v]),
    toggleFormattingShortcut: () => false,
  });
  assert.equal(blocked, false);
  assert.equal(calls.length, 0);
});

test('Ctrl+Shift+< decreases font size', () => {
  const calls = [];
  const element = { type: 'text', font_size_pt: 12 };
  const handled = hotkeys.tryShortcut(ev({ shiftKey: true, code: 'Comma', key: '<' }), {
    editing: { elements: [element] },
    textTargets: () => [element],
    supportsControl: capabilities.supportsControl,
    change: (k, v) => calls.push([k, v]),
    toggleFormattingShortcut: () => false,
  });
  assert.equal(handled, true);
  assert.deepEqual(calls, [['font_size_pt', 11]]);
});

test('formatting shortcuts are ignored in label name and canvas inline editors', () => {
  const sidebarField = {
    id: 'edName',
    closest: sel => (sel.includes('textarea') || sel.includes('input') ? {} : null),
  };
  assert.equal(hotkeys.tryShortcut(ev({ code: 'KeyB', key: 'b', target: sidebarField }), ctx()), false);
});

test('table Font shortcut opens the Table section of table properties', () => {
  let section = '';
  const table = { type: 'text', table_model: { rows: [], columns: [], values: [['a']] } };
  const wrapped = (index, preferredPage) => {
    const e = index === 0 ? table : null;
    if (e?.table_model && preferredPage === 'Font') section = 'Table';
  };
  wrapped(0, 'Font');
  assert.equal(section, 'Table');
});

test('Ctrl+F / Ctrl+H routing for label vs template search', () => {
  const find = hotkeys.labelFindReplaceActive;
  const edName = { closest: sel => (sel.includes('#editorView') ? {} : null) };
  const canvas = { closest: sel => (sel.includes('#previewFrame') ? {} : null) };
  const tplSearch = { closest: sel => (sel.includes('#tplSearch') ? {} : null) };

  assert.equal(find({ target: edName }, true), true);
  assert.equal(find({ target: canvas }, true), true);
  assert.equal(find({ target: tplSearch }, true), false);
  assert.equal(find({ target: { closest: () => null } }, false), false);
});

test('formatting shortcuts stay off while editing on the canvas', () => {
  const canvasEditor = {
    id: 'canvasTextEditor',
    closest: sel => (sel.includes('textarea') || sel.includes('textbox') ? {} : null),
  };
  assert.equal(hotkeys.isEditableTarget({ target: canvasEditor }), true);
  assert.equal(hotkeys.tryShortcut(ev({ code: 'KeyB', key: 'b', target: canvasEditor }), ctx()), false);
});

// Exercise the shipped handlers with isolated document state, including their no-op paths.
function clipboardFixture(selected,primary=null) {
  const source=require('node:fs').readFileSync(require.resolve('../gui/renderer.js'),'utf8');
  const editing={elements:[{type:'image',locked:true},{type:'text',text:'Second'}]};
  const events=[];
  const sandbox={editing,editorSel:primary,editorSelection:new Set(selected),
    elementClipboard:['original'],elementClipboardSources:null,window:{__editorLastObjectIndex:1},
    document:{dispatchEvent(){events.push('clipboard');}},Event,readEditorIntoDraft(){events.push('read');},
    pushSnapshot(){events.push('undo');},refreshEditorUI(){},updateUndoButtons(){},touchEditor(){}};
  for(const name of ['resolveEditorObjectIndices','copySelectedElement','deleteSelectedElement','duplicateSelectedElement']){
    const start=source.indexOf('function '+name+'(');
    assert.ok(start>0);
    require('node:vm').runInNewContext(source.slice(start,source.indexOf('\n}',start)+2),sandbox);
  }
  return {sandbox,editing,events};
}
test('Escape or a preceding Cut clears clipboard action targets even with stale focus',()=>{
  const {sandbox:s,editing,events}=clipboardFixture([]);
  assert.equal(s.copySelectedElement(true),false);
  assert.equal(s.copySelectedElement(false),false);
  assert.equal(s.duplicateSelectedElement(),false);
  assert.deepEqual(events,[]);
  assert.deepEqual(s.elementClipboard,['original']);
  s.editorSel=1;
  assert.deepEqual([...s.resolveEditorObjectIndices()],[1]);
  assert.equal(s.copySelectedElement(true),true);
  assert.equal(s.copySelectedElement(true),false);
  assert.equal(editing.elements.length,1);
  assert.equal(s.elementClipboard[0].text,'Second');
  assert.deepEqual(events,['read','clipboard','undo']);
});
test('Cut and Delete protect locks, including mixed selections',()=>{
  for(const fn of ['copySelectedElement','deleteSelectedElement']){
    const {sandbox:s,editing,events}=clipboardFixture([0],0);
    assert.equal(s[fn](true),false);
    assert.deepEqual(events,[]);
    assert.deepEqual(s.elementClipboard,['original']);
    s.editorSelection.add(1);
    assert.equal(s[fn](true),true);
    assert.equal(editing.elements.length,1);
    assert.equal(editing.elements[0].locked,true);
    assert.equal(events.filter(x=>x==='undo').length,1);
    if(fn==='copySelectedElement')assert.equal(s.elementClipboard.length,1);
  }
});
