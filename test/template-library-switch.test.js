'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
test('the shipped configuration lists the Q LABEL library as on and names no third-party switch',()=>{
 const dom=new JSDOM('<!doctype html><body></body>',{runScripts:'dangerously'});
 dom.window.eval(fs.readFileSync(require.resolve('../gui/qlabel-brand-ui'),'utf8'));
 assert.equal(dom.window.QLabelBrandUi.templateLibraryEnabled,true,'the library of Q LABEL own templates is on');
 assert.deepEqual(Object.keys(dom.window.QLabelBrandUi).filter(key=>/bartender|btw/i.test(key)),[]);
 dom.window.close();
});

function browser(t,enabled){
 const dom=new JSDOM('<!doctype html><body></body>',{runScripts:'dangerously',pretendToBeVisual:true});t.after(()=>dom.window.close());
 const w=dom.window;w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
 w.eval(fs.readFileSync(require.resolve('../gui/own-template-library'),'utf8'));
 w.fetch=async()=>({ok:false,status:404,json:async()=>({})});
 for(const file of ['library-editability','qlabel-brand-ui'])w.eval(fs.readFileSync(require.resolve('../gui/'+file),'utf8'));
 if(enabled!==undefined)w.QLabelBrandUi.templateLibraryEnabled=enabled;
 w.eval(fs.readFileSync(require.resolve('../gui/template-browser'),'utf8'));
 return w;
}
test('with the whole library off the browser never opens and offers no template',async t=>{
 const w=browser(t,false);
 let picked=0;const result=await w.openTemplateBrowser(()=>picked++);
 assert.deepEqual({mode:result.mode,item:result.item},{mode:'cancel',item:null});
 assert.equal(w.document.querySelector('dialog'),null,'no dialog was built, so no preview image is requested');
 assert.equal(picked,0);
});
test('with the library switched on the browser opens as before',t=>{
 const w=browser(t,true);void w.openTemplateBrowser();
 assert.equal(w.document.querySelector('dialog').open,true);
 assert.equal(w.document.querySelectorAll('.tb-card').length,require('../gui/own-template-library').templates.length,'every own template, including the two rulers, gets a card');
});
