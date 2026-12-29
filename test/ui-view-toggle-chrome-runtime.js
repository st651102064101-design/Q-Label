'use strict';
const assert=require('node:assert/strict'),{launch}=require('./helpers/chrome-runtime');
(async()=>{const b=await launch();try{
 await b.loadQLabel();
 await b.evaluate(`(()=>{hideProjectHome();autoSaveEnabled=false;current=null;editing={name:'Audit',width_mm:70,height_mm:50,dpi:203,elements:[],data_sources:{},values:{},page:{enabled:true,width_mm:70,height_mm:50,rows:1,columns:1,left_mm:1,right_mm:1,top_mm:1,bottom_mm:1}};editorSel=-1;editorSelection=new Set();refreshEditorUI();drawEditorCanvas();document.querySelector('[data-ribbon-tab="View"]').click()})()`);await b.wait(120);
 const results=await b.evaluate(`(()=>{const p=document.getElementById('ribbon-view');const btns=[...p.querySelectorAll('button')];const targets=[btns.find(x=>x.classList.contains('ruler-toggle')),btns.find(x=>x.classList.contains('ruler-numbers-toggle')),btns.find(x=>x.getAttribute('aria-label')==='Show grid'),btns.find(x=>x.getAttribute('aria-label')==='Show gap'),btns.find(x=>x.classList.contains('snap-grid-toggle'))];return targets.map((btn,index)=>{if(!btn)return{missing:true};if(index===1)window.RulerVisibility.applyRulerVisibility(true,{persist:false});const read=()=>({pressed:btn.getAttribute('aria-pressed'),active:btn.classList.contains('is-active'),disabled:btn.disabled,title:btn.title,label:btn.getAttribute('aria-label'),caption:btn.querySelector('.ribbon-caption')?.textContent});const before=read();btn.click();const after=read();btn.click();return{before,after,restored:read()};});})()`);
 console.log(JSON.stringify(results));
 for(const [index,item] of results.entries()){assert.ok(!item.missing,`toggle ${index} is missing`);if(index===4){
   // Snap advertises the next action instead of using a pressed state.
   assert.equal(item.before.disabled,false);
   const action={'Free move':'Snap to grid','Snap to grid':'Free move'};
   assert.ok(action[item.before.caption]);assert.equal(item.after.caption,action[item.before.caption]);
   assert.deepEqual(item.restored,item.before);
   for(const button of [item.before,item.after]){
     assert.equal(button.label,button.caption);assert.equal(button.pressed,null);assert.equal(button.active,false);
     assert.equal(button.title,button.caption==='Free move'?'Snap to grid is on. Click for free move.':'Snap to grid is off. Click to snap objects to the grid.');
   }
   continue;
  }
  if(!item.before.disabled){assert.notEqual(item.before.pressed,item.after.pressed,`toggle ${index} must update pressed state: ${JSON.stringify(item)}`);assert.equal(item.before.pressed,item.restored.pressed,`toggle ${index} should restore its state`);assert.equal(item.after.active,item.after.pressed==='true',`toggle ${index} visual state and pressed state differ: ${JSON.stringify(item)}`);}}
 const hiddenRuler=await b.evaluate(`(()=>{window.RulerVisibility.applyRulerVisibility(true,{persist:false});if(!window.RulerCoordinates.isRulerCoordinatesVisible())window.RulerCoordinates.toggleRulerCoordinates();window.RulerVisibility.applyRulerVisibility(false,{persist:false});const button=document.querySelector('.ruler-numbers-toggle');const title=button.title;button.click();return{title,rulers:window.RulerVisibility.isRulerVisible(),numbers:window.RulerCoordinates.isRulerCoordinatesVisible()};})()`);assert.equal(hiddenRuler.rulers,true);assert.equal(hiddenRuler.numbers,true,'a control labelled "Show rulers and pointer numbers" must actually show the pointer numbers: '+JSON.stringify(hiddenRuler));console.log('PASS five View toggles respond and restore their states');
}finally{await b.close();}})().catch(e=>{console.error(e.stack);process.exitCode=1;});
