'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');

function harness(){
 const dom=new JSDOM('<!doctype html><body><button id="prior">Prior</button></body>',{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost'}),w=dom.window;
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
 const source=fs.readFileSync(require.resolve('../gui/renderer'),'utf8'),start=source.indexOf('window.confirmAction='),last=source.indexOf('\nwindow.alert=message=>',start),end=source.indexOf('\n',last+1);
 assert.ok(start>=0&&last>start&&end>last);w.eval(source.slice(start,end));w.document.getElementById('prior').focus();return {dom,w};
}

test('modern alerts show one OK button, retain line breaks and queue in order',async()=>{
 const {dom,w}=harness(),first=w.alertAction({title:'File not found',message:'File moved\nC:\\labels\\gone.json'}),second=w.alertAction({message:'Another notice'});
 await new Promise(resolve=>setImmediate(resolve));let dialog=w.document.querySelector('dialog');assert.equal(w.document.querySelectorAll('dialog').length,1);assert.equal(dialog.querySelector('h2').textContent,'File not found');assert.equal(dialog.querySelector('p').style.whiteSpace,'pre-line');assert.match(dialog.querySelector('p').textContent,/gone\.json/);assert.equal(dialog.querySelector('[data-cancel]').hidden,true);assert.equal(w.document.activeElement,dialog.querySelector('[data-confirm]'));
 dialog.querySelector('[data-confirm]').click();assert.equal(await first,true);await new Promise(resolve=>setImmediate(resolve));dialog=w.document.querySelector('dialog');assert.equal(dialog.querySelector('p').textContent,'Another notice');dialog.querySelector('[data-confirm]').click();assert.equal(await second,true);assert.equal(w.document.querySelector('dialog'),null);dom.window.close();
});

test('the second click of a double click does not answer the question that the first click opened',async()=>{
 const {dom,w}=harness();let answer='none';void w.confirmAction({title:'Delete?',confirmLabel:'Delete'}).then(value=>answer=value);
 const press=detail=>w.document.querySelector('[data-confirm]').dispatchEvent(new w.MouseEvent('click',{bubbles:true,detail})),later=()=>new Promise(resolve=>setImmediate(resolve));
 press(2);await later();assert.equal(answer,'none');assert.ok(w.document.querySelector('dialog'));press(1);await later();assert.equal(answer,true);dom.window.close();
});

test('fast clicks are not ignored for longer than the double click, and never on a notice',async()=>{
 const {dom,w}=harness(),answers=[],later=()=>new Promise(resolve=>setImmediate(resolve)),press=detail=>w.document.querySelector('[data-confirm]').dispatchEvent(new w.MouseEvent('click',{bubbles:true,detail}));let clock=5000;w.performance.now=()=>clock;
 void w.confirmAction({title:'Delete?',confirmLabel:'Delete'}).then(value=>answers.push(value));clock+=900;press(3);await later();assert.deepEqual(answers,[]);clock+=200;press(4);await later();assert.deepEqual(answers,[true],'somebody who keeps clicking gets an answer after one second');
 void w.alertAction({message:'First'}).then(()=>answers.push('first'));void w.alertAction({message:'Second'}).then(()=>answers.push('second'));await later();press(1);await later();press(2);await later();assert.deepEqual(answers,[true,'first','second'],'two notices can be closed with two fast clicks');dom.window.close();
});

test('modern confirmation returns false on cancel and true on confirmation',async()=>{
 const {dom,w}=harness();let answer=w.confirmAction({title:'Delete?',message:'Delete the selected item?',confirmLabel:'Delete'}),dialog=w.document.querySelector('dialog');assert.equal(dialog.querySelector('[data-cancel]').hidden,false);dialog.querySelector('[data-cancel]').click();assert.equal(await answer,false);assert.equal(w.document.activeElement.id,'prior');
 answer=w.confirmAction({title:'Delete?',confirmLabel:'Delete'});dialog=w.document.querySelector('dialog');dialog.querySelector('[data-confirm]').click();assert.equal(await answer,true);dom.window.close();
});

test('existing window.alert calls use the modern one-button dialog',async()=>{
 const {dom,w}=harness();w.alert('A warning');await new Promise(resolve=>setImmediate(resolve));const dialog=w.document.querySelector('.modern-confirm-dialog');assert.ok(dialog);assert.equal(dialog.querySelector('p').textContent,'A warning');assert.equal(dialog.querySelector('[data-cancel]').hidden,true);dialog.querySelector('[data-confirm]').click();dom.window.close();
});
