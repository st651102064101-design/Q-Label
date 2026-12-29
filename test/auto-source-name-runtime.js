'use strict';
const {app}=require('electron'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-auto-source-name-'));fs.mkdirSync(path.join(profile,'Documents'),{recursive:true});app.setPath('appData',profile);app.setPath('documents',path.join(profile,'Documents'));
setTimeout(()=>{console.error('Auto source name runtime timed out');app.exit(1);},60000).unref();
app.on('browser-window-created',(_event,win)=>{win.on('show',()=>win.hide());win.webContents.setBackgroundThrottling(false);win.webContents.once('did-finish-load',async()=>{try{
 const result=await win.webContents.executeJavaScript(`(async()=>{
  while(appInitializing)await new Promise(r=>setTimeout(r,30));hideProjectHome();autoSaveEnabled=false;current=null;rawTemplate=null;undoStack=[];redoStack=[];
  editing={name:'Name fixture',width_mm:70,height_mm:40,dpi:203,margin_mm:{left:0,top:0},elements:[],values:{}};
  const item=window.insertEditorElement('text',{x:10,y:10},'HELLO',{skipTextFocus:true,skipHistory:true});if(!item?.label||item.pendingSourceName!==item.label)throw Error('New object did not get a pending data source name');
  editing=window.SourceModel.migrate(editing);const second=window.insertEditorElement('text',{x:20,y:20},'SECOND',{skipTextFocus:true,skipHistory:true});
  const source=editing.sourceDefinitions[second.dataSourceRefs?.[0]];if(!source||source.name!==''||!second.label||second.label===item.label)throw Error('New objects need distinct labels and initially unnamed sources');
  const values=sampleData(editing);if(window.ObjectData.resolve(editing.elements[0],values)!=='HELLO'||window.ObjectData.resolve(editing.elements[1],values)!=='SECOND')throw Error('Named source changed an object value');
  editing=window.SourceModel.renameSource(editing,second.dataSourceRefs[0],'User label');const restored=window.SourceModel.migrate(JSON.parse(JSON.stringify(editing)));if(restored.sourceDefinitions[restored.elements[1].dataSourceRefs[0]].name!=='User label')throw Error('Source name did not survive reopening');
  window.openObjectProperties(1);const properties=document.getElementById('objectProperties');if(!properties?.open)throw Error('Properties did not open');
  const data=[...properties.querySelectorAll('nav button')].find(button=>button.textContent==='Data Sources');if(!data)throw Error('Data Sources page missing');data.click();await new Promise(r=>setTimeout(r,150));properties.querySelector('.ose-list button')?.click();await new Promise(r=>setTimeout(r,120));
  const input=properties.querySelector('[name="source.name"]');if(!input||input.value!=='User label')throw Error('Data Source Name was not populated: '+input?.value);
  const change=properties.querySelector('[aria-label="Change Data Source Name…"]');change.click();const wizard=document.querySelector('.source-name-wizard');if(wizard?.querySelector('[name="rename.name"]')?.value!=='User label')throw Error('Name wizard did not show the current name');
  return {object:item.label,source:input.value,secondSource:source.name,wizard:!!wizard?.open};
 })()`);console.log('Auto source name runtime PASS '+JSON.stringify(result));win.destroy();app.exit(0);
 }catch(error){console.error(error.stack||error);win.destroy();app.exit(1);}});});
require('../gui/main');
