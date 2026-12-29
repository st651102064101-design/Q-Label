'use strict';
// Print and Save warn (in English) when an object runs past the label edge.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const Warning = require('../gui/object-overflow-warning');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

function fakeScope(elements, boxes) {
  return {
    editing: { elements }, designPaperBounds: () => ({ x: 0, y: 0, width: 60, height: 30 }),
    sampleData: () => ({}), LabelPreview: { computeBoxes: () => boxes },
    objectOverflowsPaperShape: (b, p) => b.left < p.x || b.top < p.y || b.right > p.x + p.width || b.bottom > p.y + p.height,
  };
}

test('only enabled objects that cross the label edge are listed, with their names', () => {
  const scope = fakeScope(
    [{ type: 'text', label: 'Text 1' }, { type: 'box', label: 'Inside' }, { type: 'box', label: 'Hidden', enabled: false }, { type: 'box' }],
    [{ index: 0, x: 50, y: 5, w: 20, h: 8 }, { index: 1, x: 5, y: 5, w: 20, h: 8 }, { index: 2, x: 90, y: 5, w: 20, h: 8 }, { index: 3, x: -3, y: 5, w: 10, h: 8 }]);
  assert.deepEqual(Warning.findObjectsPastPaper(scope), ['Text 1', 'Object 4']);
});

test('nothing is reported (and no dialog is built) when every object is inside', async () => {
  const scope = fakeScope([{ type: 'box', label: 'A' }], [{ index: 0, x: 1, y: 1, w: 5, h: 5 }]);
  assert.equal(await Warning.confirmObjectsPastPaper('Print', scope), true);
});

test('when suppressed for today the overflow warning is skipped', async () => {
  const scope = fakeScope(
    [{ type: 'text', label: 'Text 1' }],
    [{ index: 0, x: 50, y: 5, w: 20, h: 8 }],
  );
  scope.settings = { [Warning.SUPPRESS_SETTING_KEY]: Warning.localDateKey() };
  let dialogShown = false;
  scope.document = {
    body: { appendChild() { dialogShown = true; } },
    createElement: () => ({}),
  };
  assert.equal(await Warning.confirmObjectsPastPaper('Save', scope), true);
  assert.equal(dialogShown, false);
  assert.equal(Warning.SUPPRESS_CHECKBOX_LABEL, 'Do not display this warning again for the remainder of today.');
});

test('the wording is plain English for one or many objects and for print or save', () => {
  const one = Warning.describe(['Text 1'], 'Print');
  assert.equal(one.title, 'An object runs past the label edge');
  assert.equal(one.confirmLabel, 'Print anyway');
  assert.equal(one.cancelLabel, 'Go back and fix');
  const many = Warning.describe(Array.from({ length: 11 }, (_, i) => 'Object ' + (i + 1)), 'Save');
  assert.equal(many.title, '11 objects run past the label edge');
  assert.equal(many.names.length, 8);
  assert.equal(many.more, 'and 3 more');
  assert.equal(many.confirmLabel, 'Save anyway');
  assert.doesNotMatch(JSON.stringify([one, many]), /[—–]/);
});

test('Print, Save and Save As ask first, and the script is loaded with the app', () => {
  assert.match(read('gui/print-dialog.js'), /async function print\(test=false\)\{if\(busy\)return;if\(!test&&window\.ObjectOverflowWarning&&!\(await window\.ObjectOverflowWarning\.confirmObjectsPastPaper\('Print'\)\)\)return;/);
  assert.match(read('gui/renderer.js'), /confirmObjectsPastPaper\('Save'\)\)\)return;\s*autoSavePolicy\.cancel\(\);/);
  assert.match(read('gui/ribbon.js'), /async function saveAs\(\)\{if\(window\.ObjectOverflowWarning&&!\(await window\.ObjectOverflowWarning\.confirmObjectsPastPaper\('Save'\)\)\)return;/);
  assert.match(read('gui/document-launch-defer.js'), /'object-overflow-warning\.js'/);
  assert.match(read('gui/object-overflow-warning.js'), /objectOverflowWarningMutedDate/);
  assert.match(read('gui/object-overflow-warning.js'), /Do not display this warning again for the remainder of today/);
  assert.match(read('gui/renderer.js'), /window\.getEditingTemplate=\(\)=>editing/);
});

test('overflow warning displays shortcuts and routes them through the same buttons',async()=>{
  const {JSDOM}=require('jsdom');
  for(const [action,ctrlKey,expected] of [['Save',false,false],['Save',true,true],['Print',true,true]]){
    const dom=new JSDOM('',{url:'https://example.test'});
    const scope={...fakeScope([{type:'text',label:'A'}],[{index:0,x:55,y:0,w:10,h:4}]),document:dom.window.document};
    const answer=Warning.confirmObjectsPastPaper(action,scope);
    const dialog=scope.document.querySelector('dialog'),[go,back]=dialog.querySelectorAll('button');
    assert.equal(go.getAttribute('aria-keyshortcuts'),'Control+Enter');
    assert.equal(go.querySelector('kbd').textContent,'Ctrl+Enter');
    assert.equal(back.querySelector('kbd').textContent,'Enter');
    const key=(options)=>back.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true,...options}));
    key({ctrlKey:true,repeat:true});key({ctrlKey:true,isComposing:true});
    assert.equal(dialog.isConnected,true,'IME and keyboard repeat cannot confirm');
    assert.equal(key({ctrlKey}),false,'keyboard default action is consumed in the modal');
    assert.equal(await answer,expected);
    assert.equal(dialog.isConnected,false);
    dom.window.close();
  }
});
