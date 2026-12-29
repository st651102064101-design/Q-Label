'use strict';
const assert=require('node:assert/strict'),{launch}=require('./helpers/chrome-runtime');
(async()=>{const b=await launch();try{
 await b.loadQLabel();await b.evaluate(`(()=>{hideProjectHome();autoSaveEnabled=false;settings.unit='mm';settings.printer='Fixture Zebra';window.zebra.getPrinterResolution=async()=>({dpi:203});window.zebra.listPrinters=async()=>[{name:'Fixture Zebra'}];const p=document.getElementById('printerSelect');p.innerHTML='<option value="Fixture Zebra">Fixture Zebra</option>';p.value='Fixture Zebra';editing={name:'Old project',width_mm:70,height_mm:50,dpi:203,elements:[{type:'text',text:'OLD ARTWORK',x_mm:3,y_mm:3,font_size_pt:12}],data_sources:{},values:{}};current={name:'Old project',file:'old.qlabel',editable:true};editorDirty=false;editorSel=-1;editorSelection=new Set();refreshEditorUI();drawEditorCanvas();openNewLabelWizard();})()`);await b.wait(600);
 for(let i=0;i<15;i++){const s=await b.evaluate(`(()=>({heading:document.querySelector('.nw-heading strong')?.textContent,next:document.getElementById('nwNext').disabled,printer:document.getElementById('nwPrinter').value,error:document.getElementById('nwError').textContent,finish:!document.getElementById('nwFinish').disabled}))()`);if(s.finish)break;if(s.heading==='Stock Selection')await b.evaluate(`document.getElementById('nwStockCustom').click()`);if(s.next)throw Error('wizard cannot advance '+JSON.stringify(s));await b.evaluate(`document.getElementById('nwNext').click()`);await b.wait(120);}
 // An existing project now stays open. Deliver the actual IPC payload to
 // another browser fixture using the application's receiving callback.
 await b.evaluate(`(()=>{
   window.sentProjects=[];
   window.zebra.openTemplateInNewWindow=async tpl=>{sentProjects.push(structuredClone(tpl));return {ok:true}};
   const d=document.getElementById('newLabelWizard');
   if(!d.open||document.getElementById('nwFinish').disabled)throw Error('wizard finish unavailable');
   d.querySelector('form').requestSubmit();
 })()`);
 for(let i=0;i<100&&!await b.evaluate('sentProjects.length');i++)await b.wait(50);
 const prior=await b.evaluate(`({open:document.getElementById('newLabelWizard').open,file:current?.file,text:editing.elements[0]?.text,sent:sentProjects})`);
 assert.equal(prior.open,false);assert.equal(prior.file,'old.qlabel');assert.equal(prior.text,'OLD ARTWORK');assert.equal(prior.sent.length,1);
 const second=await launch();
 try{
   await second.loadQLabel();
   await second.evaluate('window.receiveTemplate('+JSON.stringify(prior.sent[0])+')');
   const state=await second.evaluate(`({file:current?.file,elements:editing?.elements?.map(x=>x.text),dirty:window.getCloseState().dirty})`);
   assert.equal(state.file,null);assert.ok(!state.elements.includes('OLD ARTWORK'),JSON.stringify(state));assert.equal(state.dirty,true);
   assert.deepEqual(second.exceptions,[]);console.log('PASS real Chromium: wizard creates a fresh project after an older project');
 }finally{await second.close();}
}finally{await b.close();}})().catch(e=>{console.error(e.stack);process.exitCode=1;});
