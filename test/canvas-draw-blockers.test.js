'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = file => fs.readFileSync(path.join(__dirname, '../gui', file), 'utf8');

test('opening a document releases everything that pauses canvas drawing', () => {
  const source = read('renderer.js');
  const release = source.slice(source.indexOf('function releaseCanvasDrawBlockers()'), source.indexOf('function openEditor('));
  for (const reset of ['window.pageSetupCanvasSnapshot=null', 'activeObjectGesture=false', 'deferredGestureDraw=false', 'deferredDataEditCanvasDraw=false', "'canvasTextEditor'", 'setup.close()']) assert.ok(release.includes(reset), reset);
  const open = source.slice(source.indexOf('function openEditor('));
  const call = open.indexOf('releaseCanvasDrawBlockers();');
  const assignment=open.search(/\bediting\s*=(?!=)/);
  assert.ok(call > 0 && call < assignment, 'released before the document is replaced');
  // Exercise the initialization up to the first UI work, including the
  // database-aware clone. Both kinds of document must be detached.
  const vm=require('node:vm'),storage=require('../lib/database/record-storage');
  const copy=source.slice(source.indexOf('function copyLabelState('),source.indexOf('function labelForSave('));
  const start=open.slice(0,open.indexOf('// Multi-page documents'));
  for(const raw of [{elements:[]},{elements:[],database_connection:{rows:[{code:'001'}]}}]){
    const events=[];
    const h={raw,dismissNewLabelWizard(){},releaseCanvasDrawBlockers(){events.push('release');},
      autoSavePolicy:{cancel(){}},window:{DatabaseImport:{connections:{storage}}}};
    Object.defineProperty(h,'editing',{set(doc){events.push('replace');h.doc=doc;}});
    vm.runInNewContext(copy+start+'}\nopenEditor(raw)',h);
    assert.deepEqual(events,['release','replace']);
    assert.deepEqual(JSON.parse(JSON.stringify(h.doc)),raw);
    assert.notEqual(h.doc.elements,raw.elements);
    if(raw.database_connection)assert.notEqual(h.doc.database_connection.rows[0],raw.database_connection.rows[0]);
  }
});

test('Page Setup releases the canvas however its dialog is closed', () => {
  assert.match(read('page-setup.js'), /setupDialog\.addEventListener\('close',[^\n]*window\.pageSetupCanvasSnapshot=null/);
});
