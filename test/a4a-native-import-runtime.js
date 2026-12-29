'use strict';
const {app,ipcMain}=require('electron');
app.disableHardwareAcceleration();
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-a4a-native-import-'));
app.setPath('appData',profile);
const dataDir=path.join(profile,'Bratender');fs.mkdirSync(dataDir,{recursive:true});
fs.writeFileSync(path.join(dataDir,'settings.json'),JSON.stringify({autoSaveEnabled:false,gridShow:false,printer:'A4A Runtime Printer'}));
const source=path.join(__dirname,'fixtures/native-a4a/A4A Label.btw');

const documents=path.join(profile,'documents');
fs.mkdirSync(documents,{recursive:true});app.setPath('documents',documents);
require('electron').dialog.showSaveDialog=async(_window,options)=>{
  const name=path.basename((options||_window).defaultPath||'fixture.qlabel');
  return {canceled:false,filePath:path.join(documents,name)};
};
const pkg=require('../lib/btw-native-package').loadVerifiedNativePackage(fs.readFileSync(source));
assert.equal(pkg.elements[2].barcode_spec.bcid,'datamatrix');
assert.equal(pkg.native_forms.enabled,false);
assert.equal(pkg.native_forms.excluded,true);
const legacy={...pkg,name:'Legacy contract',dpi:600,bartender_library_template:{objects_decomposed:true,data_entry_form:false,native_source_sha256:pkg.source.sha256}};
fs.writeFileSync(path.join(documents,'legacy.qlabel'),JSON.stringify(legacy));

const timeout=setTimeout(()=>{console.error('A4A native import runtime timed out');app.exit(1);},90000);
app.on('browser-window-created',(_,win)=>{
 win.webContents.setBackgroundThrottling(false);
 win.webContents.on('console-message',(_event,level,message)=>{if(level>=2||String(message).startsWith('A4A-PHASE:'))console.error('A4A RENDERER:',message);});
 win.webContents.on('did-fail-load',(_event,code,message)=>console.error('A4A LOAD:',code,message));
 win.webContents.once('did-finish-load',async()=>{try{
  win.showInactive();
  const result=await win.webContents.executeJavaScript(`(async()=>{
   while(appInitializing)await new Promise(resolve=>setTimeout(resolve,25));

   hideProjectHome();
   const legacy=await window.zebra.loadTemplateRaw('legacy.qlabel');
   if(legacy.elements.length!==4)throw Error('Invalid local contract package');
   const item={source:'qlabel',name:legacy.name,width_in:legacy.width_mm/25.4,height_in:legacy.height_mm/25.4,elements:legacy.elements};
   window.openTemplateBrowser=async()=>({item});
   await openNewLabelWizard();nwTemplateLibrary.click();
   for(let i=0;i<100&&!nwLibraryDocument.textContent;i++)await new Promise(r=>setTimeout(r,20));
   if(!nwLibraryDocument.textContent.includes('every object is editable'))throw Error('Wizard did not accept editable Q-Label template');
   await document.querySelector('#newLabelWizard form').onsubmit({preventDefault(){}});
   if(editing?.elements.length!==4||current.file!==null||!getCloseState().dirty)throw Error('Finish must create a new unsaved draft with four objects: '+nwError.textContent);
   // The current library imports Q-Label objects, not the removed BTW bridge.
   // Load the legacy project separately to verify the complete binding metadata.
   openEditor(legacy);current={name:legacy.name,file:null,editable:true};window.markNewLabelDraft();
   const text=editing.elements[0],barcode=editing.elements[2],cageId=text.dataSourceRefs[1];
   editing.sourceDefinitions[cageId].config.value='EDITED-CAGE';touchEditor();
   const prepared=await window.zebra.prepareSourceInputs({template:editing,context:{mode:'preview'}});
   if(!prepared.ok)throw Error(prepared.error);
   const data=window.DataSourceEngine.resolve(editing,prepared.inputs,{mode:'preview'}),evaluated=data['$qlabel.sources'];
   if(evaluated.objects[text.id].text!=='MFR EDITED-CAGE'||!evaluated.objects[barcode.id].text.includes('MFREDITED-CAGE'))throw Error('Editing the original shared source must update its text and barcode objects');
   await saveEditor(false);
   if(!current.file||editorDirty)throw Error('Explicit Save did not persist the imported document');
   const file=current.file,saved=await window.zebra.loadTemplateRaw(file);
   if(!saved?.elements||saved.elements.length!==4||saved.sourceDefinitions[cageId].config.value!=='EDITED-CAGE')throw Error('Saved A4A package did not retain its independent objects and edit');
   if(saved.native_forms?.enabled!==false||saved.native_forms?.original_enabled!==true||saved.native_forms?.excluded!==true||saved.native_forms?.controls?.length!==2||saved.native_forms.controls[0].value!=='1U2R7'||saved.native_forms.controls[1].value!=='MH80312'||saved.native_document?.formatProperties?.Forms?.['@Enabled']!=='true'||saved.bartender_library_template.data_entry_form!==false)throw Error('Original native form status and PromptValues did not survive save');
   await selectTemplate(file);openEditor(rawTemplate);
   const reopened=await window.zebra.prepareSourceInputs({template:editing,context:{mode:'preview'}});
   if(!reopened.ok)throw Error(reopened.error);
   const reopenedData=window.DataSourceEngine.resolve(editing,reopened.inputs,{mode:'preview'})['$qlabel.sources'];
   if(editing.elements.length!==4||editing.elements[2].barcode_spec.bcid!=='datamatrix'||!reopenedData.objects[barcode.id].text.includes('MFREDITED-CAGE'))throw Error('Reopen lost editable text/barcode objects or source edit');
   if(editing.native_forms?.original_enabled!==true||editing.native_forms?.controls?.[0]?.value!=='1U2R7'||editing.native_forms?.controls?.[1]?.value!=='MH80312'||editing.native_document?.formatProperties?.Forms?.['@Enabled']!=='true')throw Error('Reopen lost the original enabled-form inventory');
   return {file,names:editing.elements.map(element=>element.native_object.name),types:editing.elements.map(element=>element.type),formExcluded:editing.native_forms.excluded,originalFormEnabled:editing.native_forms.original_enabled,formValues:editing.native_forms.controls.map(control=>control.value),editedText:reopenedData.objects[text.id].text,editedBarcode:reopenedData.objects[barcode.id].text};
  })()`);
  const saved=JSON.parse(fs.readFileSync(path.join(documents,result.file),'utf8'));
  assert.deepEqual(result.names,['Text 1','Text 2','Barcode 1','Text 3']);
  assert.deepEqual(result.types,['text','text','image','text']);
  assert.equal(result.formExcluded,true);assert.equal(result.originalFormEnabled,true);assert.deepEqual(result.formValues,['1U2R7','MH80312']);assert.equal(result.editedText,'MFR EDITED-CAGE');assert.match(result.editedBarcode,/MFREDITED-CAGE/);
  assert.equal(saved.elements.length,4);assert.equal(saved.bartender_library_template.native_source_sha256,'4c4afa8060191968c5d34f06865a029c4f53c25164e14b094e368040be18b783');
  assert.equal(saved.sourceDefinitions['{5DC90542-4AEC-4E52-B24A-7F3A812F573D}'].config.value,'EDITED-CAGE');
  clearTimeout(timeout);console.log(JSON.stringify({status:'PASS',productionMain:true,qlabelLibrarySelection:true,legacyProject:true,finish:true,objects:4,editedText:true,editedBarcode:true,saved:true,reopened:true,dataEntryFormExcluded:true}));app.exit(0);
 }catch(error){clearTimeout(timeout);console.error(error.stack||error);app.exit(1);}});
});
require('../gui/main');
ipcMain.removeHandler('list-printers');ipcMain.handle('list-printers',()=>['A4A Runtime Printer']);
ipcMain.removeHandler('get-printer-resolution');ipcMain.handle('get-printer-resolution',()=>({dpi:600,source:'isolated-runtime-fixture'}));
