'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const requestRendererDialog=require('../gui/renderer-dialog-bridge');

test('main-process dialogs await the actual renderer confirmation',async()=>{
 let optionsSeen;const sender={isDestroyed:()=>false,executeJavaScript:source=>vm.runInNewContext(source,{window:{confirmAction:async options=>{optionsSeen=options;return true;}}})};
 assert.equal(await requestRendererDialog(sender,{title:'Table content does not fit',message:'Table: "A"',confirmLabel:'Continue',cancelLabel:'Abort print job'}),true);
 assert.equal(optionsSeen.message,'Table: "A"');assert.equal(optionsSeen.cancelLabel,'Abort print job');
 sender.executeJavaScript=async()=>false;assert.equal(await requestRendererDialog(sender,{title:'Confirm'}),false);
});

test('dialog bridge refuses confirmation if the requesting renderer is unavailable',async()=>{
 assert.equal(await requestRendererDialog(null,{title:'Confirm'}),false);
 assert.equal(await requestRendererDialog({isDestroyed:()=>true,executeJavaScript(){throw Error('must not run');}},{title:'Confirm'}),false);
 const previousWarn=console.warn;console.warn=()=>{};try{assert.equal(await requestRendererDialog({isDestroyed:()=>false,executeJavaScript:async()=>{throw Error('closed');}},{title:'Confirm'}),false);}finally{console.warn=previousWarn;}
});
