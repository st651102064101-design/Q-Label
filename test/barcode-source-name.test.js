const {test}=require('node:test');
const assert=require('node:assert/strict');
const M=require('../gui/source-model');
let count=0;const id=()=>String(++count);
test('new barcode source names start blank and object names remain separate',()=>{
 const d=M.migrate({elements:[1,2,3].map(n=>({type:'barcode128',label:'Barcode '+n,text:'12345678',pendingSourceName:'Barcode '+n}))},{newId:id});
 assert.deepEqual(d.elements.map(e=>d.sourceDefinitions[e.dataSourceRefs[0]].name),['','','']);
 assert.deepEqual(d.elements.map(e=>e.label),['Barcode 1','Barcode 2','Barcode 3']);
});
test('existing saved names and manual names stay fixed when data changes',()=>{
 let d=M.migrate({elements:[{type:'barcode128',text:'12345678',pendingSourceName:'Barcode 1'}]},{newId:id});
 let src=d.sourceDefinitions[d.elements[0].dataSourceRefs[0]];src.name='Barcode 1';
 M.reconcileInPlace(d,{newId:id});assert.equal(src.name,'Barcode 1');
 d.elements[0].text='87654321';M.reconcileInPlace(d,{newId:id});assert.equal(src.name,'Barcode 1');
 d=M.renameSource(d,src.id,'My barcode');d.elements[0].text='555';M.reconcileInPlace(d,{newId:id});assert.equal(d.sourceDefinitions[src.id].name,'My barcode');
});

test('barcode properties leaves Name blank until user enters it',()=>{
 const {JSDOM}=require('jsdom'),Session=require('../gui/source-session'),UI=require('../gui/object-data-sources-ui');
 const dom=new JSDOM('<div id="editor"></div>',{url:'http://localhost'}),root=dom.window.document.querySelector('#editor');
 const session=Session.createSession({elements:[{type:'barcode128',text:'12345678',pendingSourceName:'Barcode 1'}]});
 const editor=UI.mount(root,{session,objectId:session.draft.elements[0].id});
 assert.equal(root.querySelector('[name="source.name"]').value,'');
 const value=root.querySelector('[name="source.value"]');value.value='87654321';value.dispatchEvent(new dom.window.Event('input'));
 assert.equal(root.querySelector('[name="source.name"]').value,'');assert.equal(root.querySelector('[role="option"]').textContent,'87654321');const name=root.querySelector('[name="source.name"]');name.value='My label';name.dispatchEvent(new dom.window.Event('input'));value.value='555';value.dispatchEvent(new dom.window.Event('input'));assert.equal(root.querySelector('[name="source.name"]').value,'My label');editor.dispose();dom.window.close();
});

test('opening saved barcode preserves its existing name',()=>{let d=M.migrate({elements:[{type:'barcode128',text:'12345678',pendingSourceName:'Barcode 1'}]},{newId:id});d.sourceDefinitions[d.elements[0].dataSourceRefs[0]].name='Barcode 1';let reopened=M.migrate(d,{newId:id});assert.equal(reopened.sourceDefinitions[reopened.elements[0].dataSourceRefs[0]].name,'Barcode 1');});
