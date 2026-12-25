'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../gui/ribbon'),'utf8');
test('turning on ruler numbers while rulers are hidden shows both rulers and numbers',()=>{
 const start=source.indexOf("  const numbersToggle=button(g,'Rulers without numbers'");
 const end=source.indexOf("\n  numbersToggle.classList.add",start);assert.ok(start>=0&&end>start);
 let rulers=false,numbers=true,handler;
 const ctx={g:{},button(_g,_label,click){handler=click;return{};},window:{RulerVisibility:{isRulerVisible:()=>rulers,applyRulerVisibility:value=>{rulers=value;}},RulerCoordinates:{applyRulerCoordinates:value=>{numbers=value;},toggleRulerCoordinates:()=>{numbers=!numbers;}}}};
 vm.runInNewContext(source.slice(start,end),ctx);handler();assert.equal(rulers,true);assert.equal(numbers,true,'the advertised action must display pointer numbers');
 handler();assert.equal(numbers,false,'a second click hides numbers without hiding rulers');assert.equal(rulers,true);
 rulers=false;handler();assert.equal(rulers,true);assert.equal(numbers,true,'both were previously hidden');
});
for(const [name,startMarker,endMarker] of [
 ['rulers','  const syncRuler=','\n  document.addEventListener(\'ruler-visibility-changed\''],
 ['grid','  const syncGrid=','\n  document.getElementById(\'chkGrid\').addEventListener']
])test(name+' toggle accessible label matches its current action',()=>{
 const start=source.indexOf(startMarker),end=source.indexOf(endMarker,start);assert.ok(start>=0&&end>start);
 const node={title:'',attrs:{'aria-label':'Show '+name},setAttribute(key,value){this.attrs[key]=value;},querySelector(){return{textContent:''};},classList:{toggle(){}}};
 const context=name==='rulers'?{rulerToggle:node,window:{RulerVisibility:{isRulerVisible:()=>true}}}:{gridToggle:node,document:{getElementById:()=>({checked:true})}};
 vm.runInNewContext(source.slice(start,end)+';'+(name==='rulers'?'syncRuler()':'syncGrid()'),context);
 assert.equal(node.attrs['aria-label'],node.title,'assistive technology should receive the same action as the visible control');
});
