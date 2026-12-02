const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const {JSDOM}=require('jsdom');const UI=require('../gui/object-data-sources-ui');const Session=require('../gui/source-session');
test('the data source icon stays the same before and after selecting it',()=>{
 const dom=new JSDOM('<nav></nav><div id="editor"></div>',{runScripts:'outside-only',url:'http://localhost'}),w=dom.window;
 const session=Session.createSession({elements:[{type:'barcode128',text:'12345678',pendingSourceName:'Barcode 1'}]});const doc=session.draft;
 w.doc=doc;w.ObjectDataSourcesUI=UI;w.eval('function sourceCandidate(){return window.doc} function switchObject(){}');
 const code=fs.readFileSync(require.resolve('../gui/object-properties'),'utf8');w.eval(code.slice(code.indexOf('  function sourceCaption('),code.indexOf('  function render(){',code.indexOf('  function sourceCaption('))));
 const before=w.sourceSummary(0,doc.elements[0]).querySelector('svg path').getAttribute('d');
 const editor=UI.mount(w.document.querySelector('#editor'),{session,objectId:doc.elements[0].id,treeHost:w.document.querySelector('nav')});
 const after=w.document.querySelector('nav [role="option"] svg path').getAttribute('d');assert.equal(before,after);editor.dispose();dom.window.close();
});
