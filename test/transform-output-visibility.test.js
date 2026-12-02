const {test}=require('node:test');const assert=require('node:assert/strict');const {JSDOM}=require('jsdom');const Session=require('../gui/source-session'),UI=require('../gui/object-data-sources-ui');
test('transform result is hidden until a test returns a nonempty result',async()=>{
 const dom=new JSDOM('<div id="editor"></div>',{url:'http://localhost'}),w=dom.window;w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
 const session=Session.createSession({elements:[{type:'text',text:'123'}]});let result='';const root=w.document.querySelector('#editor');const editor=UI.mount(root,{session,objectId:session.draft.elements[0].id,testTransform:async()=>result});
 [...root.querySelectorAll('[role="tab"]')].find(b=>b.textContent.includes('Transforms')).click();root.querySelector('[data-transform-kind] button[aria-label^="Configure "]').click();
 const dialog=w.document.querySelector('.source-transform-dialog'),output=dialog.querySelector('output'),button=[...dialog.querySelectorAll('button')].find(b=>b.textContent==='Test Transform');assert.equal(output.hidden,true);
 button.click();await new Promise(r=>setTimeout(r,0));assert.equal(output.hidden,true);
 result='123';button.click();await new Promise(r=>setTimeout(r,0));assert.equal(output.hidden,false);assert.equal(output.textContent,'123');editor.dispose();dom.window.close();
});
