'use strict';
// Browser-backed DOM/layout exercise with the application's actual renderer.
const assert=require('node:assert/strict'),{launch}=require('./helpers/chrome-runtime');
(async()=>{
 const browser=await launch();
 try{
  await browser.loadQLabel();
  await browser.evaluate(`(()=>{hideProjectHome();autoSaveEnabled=false;current=null;editing={name:'History fixture',width_mm:60,height_mm:40,dpi:203,elements:[],data_sources:{}};editorSel=-1;editorSelection=new Set();refreshEditorUI();drawEditorCanvas();window.PrintHistory.set([
   {ts:1,templateName:'Shipping',count:2,preview:'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==',payload:{template:{width_mm:60,height_mm:40,elements:[{type:'text',text:'Blue widget'}]}}},
   {ts:2,templateName:'Inventory',count:1,preview:'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==',payload:{template:{width_mm:60,height_mm:40,elements:[{type:'text',text:'Red carton'}]}}}
  ]);document.querySelector('button[aria-label="Print History"]').click();})()`);
  const query=()=>browser.evaluate(`(()=>{const list=document.getElementById('historyList'),items=[...list.querySelectorAll(list.dataset.view==='list'?'.hist-row':'.hist-item')];return{view:list.dataset.view,display:getComputedStyle(list).display,count:items.length,names:items.map(x=>x.textContent),rects:items.map(x=>{const r=x.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height}}),modal:!!list.closest('dialog')?.open}})()`);
  const click=async selector=>{const p=await browser.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);await browser.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...p});await browser.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...p});};
  let state=await query();assert.equal(state.modal,true);assert.equal(state.view,'list');assert.equal(state.count,2);assert.ok(state.rects[1].y>=state.rects[0].y+state.rects[0].h,'default entries are separate rows');
  await click('[data-history-view="grid"]');state=await query();assert.equal(state.view,'grid');assert.equal(state.display,'grid');assert.ok(Math.abs(state.rects[0].y-state.rects[1].y)<2,'grid places entries side by side');
  await click('#historySearch');await browser.send('Input.insertText',{text:'Red carton'});await browser.wait(250);state=await query();assert.equal(state.count,1);assert.match(state.names[0],/Inventory/);
  assert.deepEqual(browser.exceptions,[],'the browser reported no unhandled exceptions');
  console.log('PASS real Chromium: Print History default rows, grid switch and keyboard search; IPC is an in-memory fixture');
 }finally{await browser.close();}
})().catch(error=>{console.error(error.stack);process.exitCode=1;});
