'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../gui/editor-word-hotkeys');

function event(overrides = {}) {
  return {
    ctrlKey: true,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    code: 'KeyL',
    key: 'l',
    target: { closest: () => null },
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() { this.propagationStopped = true; },
    ...overrides,
  };
}

test('Ctrl+B formats the selected canvas text while other text fields keep native shortcuts',()=>{
  const calls=[],ctx={editing:{elements:[{type:'text'}]},toggleFormattingShortcut:key=>{calls.push(key);return true;}};
  const canvas=event({code:'KeyB',key:'b',target:{closest:selector=>selector==='#canvasTextEditor'?{}:selector.includes('textarea')?{}:null}});
  assert.equal(api.tryShortcut(canvas,ctx),true);assert.deepEqual(calls,['bold']);assert.equal(canvas.defaultPrevented,true);
  const other=event({code:'KeyB',key:'b',target:{closest:selector=>selector==='#canvasTextEditor'?null:selector.includes('textarea')?{}:null}});
  assert.equal(api.tryShortcut(other,ctx),false);
});

test('Ctrl+L applies left text alignment', () => {
  const calls = [];
  const editing = { elements: [{ type: 'text', text_align: 'center' }] };
  const handled = api.tryShortcut(event({ code: 'KeyL', key: 'l' }), {
    editing,
    textTargets: () => editing.elements,
    supportsControl: () => true,
    change: (key, value) => calls.push([key, value]),
    toggleFormattingShortcut: () => false,
  });
  assert.equal(handled, true);
  assert.deepEqual(calls, [['text_align', 'left']]);
});

test('Ctrl+D opens Font when text supports font family', () => {
  let opened;
  const editing = { elements: [{ type: 'text', font_family: 'Arial' }] };
  const handled = api.tryShortcut(event({ code: 'KeyD', key: 'd' }), {
    editing,
    textTargets: () => editing.elements,
    supportsControl: (_item, key) => key === 'font_family',
    openFontDialog: index => { opened = index; },
    toggleFormattingShortcut: () => false,
  });
  assert.equal(handled, true);
  assert.equal(opened, 0);
});

test('Ctrl+Shift+> increases font size', () => {
  const calls = [];
  const element = { type: 'text', font_size_pt: 12 };
  const editing = { elements: [element] };
  const handled = api.tryShortcut(event({ shiftKey: true, code: 'Period', key: '>' }), {
    editing,
    textTargets: () => editing.elements,
    supportsControl: (_item, key) => key === 'font_size_pt',
    change: (key, value) => calls.push([key, value]),
    toggleFormattingShortcut: () => false,
  });
  assert.equal(handled, true);
  assert.deepEqual(calls, [['font_size_pt', 13]]);
});
