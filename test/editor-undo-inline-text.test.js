'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('first text edit keeps the insertion undo point but snapshots existing or independently changed objects', () => {
  const source=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
  const start=source.indexOf("input.addEventListener('input',()=>{",source.indexOf('function focusTextProperty('));
  const end=source.indexOf('\n  const refreshCanvasTextLayoutFromElement=',start);
  assert.ok(start>=0&&end>start);
  const callback=source.slice(start,end).replace("input.addEventListener('input',",'').replace(/\);\s*$/,'');
  const run=(depth,undoLength)=>{let snapshots=0;const context={editing:{elements:[{type:'text',text:'Text',font_family:'Arial'}]},index:0,textSnapshotTaken:false,initialInsertionHistoryDepth:depth,undoStack:Array(undoLength),pushSnapshot(){snapshots++;},input:{value:'Hello'},syncLiveTextWidth(){},clickToType:false,dataEditPaperTyping:false,touchEditor(){}};vm.createContext(context);vm.runInContext('('+callback+')()',context);return {snapshots,text:context.editing.elements[0].text};};
  assert.deepEqual(run(2,2),{snapshots:0,text:'Hello'});
  assert.deepEqual(run(null,2),{snapshots:1,text:'Hello'});
  assert.deepEqual(run(2,3),{snapshots:1,text:'Hello'});
});

test('undo/redo abandons inline canvas text editor without recommitting typed ink', () => {
  const source = fs.readFileSync(require.resolve('../gui/renderer.js'), 'utf8');
  assert.match(source, /function abandonInlineCanvasEditors\(\)/);
  assert.match(source, /function undo\(\) \{[\s\S]*?abandonInlineCanvasEditors\(\)/);
  assert.match(source, /function redo\(\) \{[\s\S]*?abandonInlineCanvasEditors\(\)/);
  const focus = source.slice(source.indexOf('function focusTextProperty('), source.indexOf('\nfunction createInsertElementDraft(', source.indexOf('function focusTextProperty(')));
  assert.match(focus, /dismissCanvasTextEditor\(\{abandon:true\}\)/);
  assert.match(focus, /abandon:\(\)=>/);
  assert.match(focus, /if\(abandon\)\{[\s\S]*?delete window\.CanvasTextEditor/);
  const dismissStart = focus.indexOf('function dismissCanvasTextEditor');
  const dismissEnd = focus.indexOf('function shouldKeepCanvasTextEditorForFocus', dismissStart);
  const dismiss = focus.slice(dismissStart, dismissEnd);
  assert.ok(dismiss.indexOf('if(abandon){') < dismiss.indexOf('const commitValue'));
  assert.match(dismiss, /if\(abandon\)\{[\s\S]*?return;\s*\}\s*const commitValue/);
});
