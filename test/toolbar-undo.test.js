'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const renderer = fs.readFileSync(path.join(__dirname, '../gui/renderer.js'), 'utf8');
const toolbar = fs.readFileSync(path.join(__dirname, '../gui/formatting-toolbar.js'), 'utf8');

test('Ctrl+Z and Ctrl+Y inside a formatting toolbar field undo the object, not the typed text', () => {
  assert.ok(toolbar.includes("if(type==='number'||values)field.dataset.appUndo='true';"), 'toolbar number and list fields are marked');
  const rule = renderer.indexOf("closest?.('[data-app-undo=\"true\"]')");
  assert.ok(rule > 0, 'the key handler knows the marked fields');
  const handler = renderer.slice(rule - 160, rule + 330);
  assert.ok(/key==='z'\|\|key==='y'/.test(handler) && handler.includes('undo()') && handler.includes('redo()'), 'routes to the editor undo/redo');
  assert.ok(rule < renderer.indexOf("if(!mod||!inEditor||editable&&!canvasEditorActive)return;"), 'runs before the editable-field early return');
});

test('an emptied Line thickness field is ignored instead of becoming the minimum thickness', () => {
  assert.ok(toolbar.includes("if(String(value).trim()==='')return null;value=Number(value);"));
  assert.ok(toolbar.includes("if(value===null){if(type==='number'&&!field.value.trim())sync();return;}"), 'the field shows the applied value again');
});
