'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const flow = require('../gui/save-as-flow.js');

test('Save As clears unsaved state before selecting the saved copy', async () => {
  const stages = [];
  const draft = { name: 'Original', elements: [] };
  await flow.saveAs({
    getEditing: () => draft,
    readEditorIntoDraft: () => stages.push('read'),
    saveFile: async () => ({ canceled: false, path: 'C:\\\\out\\\\My Copy.qlabel', file: 'My Copy.qlabel' }),
    saveTemplate: async () => ({ ok: true, file: 'My_Copy.json' }),
    reloadTemplates: async () => stages.push('reload'),
    clearUnsavedBeforeSelect: () => stages.push('clear-unsaved'),
    selectTemplate: async file => { stages.push(`select:${file}`); },
    finalizeSavedCopy: saved => stages.push(`finalize:${saved.file}`),
    setEditorStatus: () => {},
    alert: () => {},
  });
  assert.deepEqual(stages, ['read', 'reload', 'clear-unsaved', 'select:My Copy.qlabel', 'finalize:My Copy.qlabel']);
});

test('First Save remembers the selected printer on the actual saved file before reopening', async () => {
  let printer='Zebra fixture';
  const events=[];
  const options={
    getEditing:()=>({name:'Untitled',elements:[]}),
    isFirstSave:()=>true, readEditorIntoDraft(){}, getPrinter:()=>printer,
    rememberPrinter:async (name,file)=>events.push([name,file]),
    saveFile:async ()=>{printer='Changed';return {path:'Q:/new-label (2).qlabel',file:'new-label (2).qlabel'}},
    reloadTemplates:async()=>{},selectTemplate:async file=>events.push(['opened',file]),
    setEditorStatus(){}
  };
  await flow.saveAs(options);
  assert.deepEqual(events,[['Zebra fixture','new-label (2).qlabel'],['opened','new-label (2).qlabel']]);
  events.length=0;
  await flow.saveAs({...options,saveFile:async()=>({canceled:true})});
  assert.deepEqual(events,[]);
  await flow.saveAs({...options,isFirstSave:()=>false});
  assert.deepEqual(events,[['opened','new-label (2).qlabel']]);
});
