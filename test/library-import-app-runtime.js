'use strict';
const {app,ipcMain}=require('electron');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-library-app-'));app.setPath('appData',profile);
const source=path.join(__dirname,'fixtures/native-a4a/A4A Label.btw');
const documents=path.join(profile,'documents');
fs.mkdirSync(documents,{recursive:true});app.setPath('documents',documents);
require('electron').dialog.showSaveDialog=async(_window,options)=>{
  const name=path.basename((options||_window).defaultPath||'fixture.qlabel');
  return {canceled:false,filePath:path.join(documents,name)};
};

const dataDir=path.join(profile,'Bratender');fs.mkdirSync(dataDir,{recursive:true});fs.writeFileSync(path.join(dataDir,'settings.json'),JSON.stringify({autoSaveEnabled:false,gridShow:false,printer:'Fixture printer'}));
const legacy=require('../lib/btw-preview').restoreLegacyLibraryArtwork({name:'Legacy A4A',width_mm:76.2,height_mm:25.4,dpi:600,label_shape:'rounded',elements:[],bartender_library_template:{name:'A4A Label',path:source,source:'local'}});
assert.equal(legacy.elements[0].source_format,'btw-preview');
fs.writeFileSync(path.join(documents,'legacy-a4a.qlabel'),JSON.stringify(legacy));
const timeout=setTimeout(()=>{console.error('Library import application runtime timed out');app.exit(1);},60000);
app.on('browser-window-created',(_,win)=>{
 win.on('show',()=>win.hide());win.webContents.setBackgroundThrottling(false);
 win.webContents.on('console-message',(_e,level,message)=>{if(level>=2||message.startsWith('LIBRARY:'))console.log(message);});
 win.webContents.once('did-finish-load',async()=>{
  try{
   const result=await win.webContents.executeJavaScript(`(async()=>{
    while(appInitializing)await new Promise(r=>setTimeout(r,25));
    console.log('LIBRARY: initialized');
    hideProjectHome();const legacy=await window.zebra.loadTemplateRaw('legacy-a4a.qlabel');if(!legacy.elements?.length)throw Error('Legacy empty library project was not recovered');window.discardChangesBeforeClose();
    window.openTemplateBrowser=async()=>({item:{source:'qlabel',name:'Legacy artwork',width_in:3,height_in:1,elements:legacy.elements}});
    openNewLabelWizard();await new Promise(r=>setTimeout(r,50));document.getElementById('nwTemplateLibrary').click();
    for(let i=0;i<200&&!document.getElementById('nwLibraryDocument').textContent;i++)await new Promise(r=>setTimeout(r,20));
    if(!document.getElementById('nwLibraryDocument').textContent)throw Error(document.getElementById('nwError').textContent);
    console.log('LIBRARY: artwork selected');
    window.discardChangesBeforeClose();
    await document.querySelector('#newLabelWizard form').onsubmit({preventDefault(){}});
    console.log('LIBRARY: created '+JSON.stringify({width:editing.width_mm,height:editing.height_mm,orientation:editing.page}));
    if(!editing?.elements?.length)throw Error(document.getElementById('nwError').textContent||'Imported artwork missing');
    const decomposed=!!editing.bartender_library_template?.objects_decomposed;
    if(decomposed||editing.elements.length!==1||editing.elements[0].type!=='image')throw Error('Library artwork should remain one faithful image');
    if(Math.abs(editing.width_mm-76.2)>1e-6)throw Error('Full-width artwork clipped by margins');window.confirmAction=async()=>true;window.ObjectOverflowWarning={...window.ObjectOverflowWarning,confirmObjectsPastPaper:async()=>true};await saveEditor(false);if(!current?.file)throw Error('Fixture was not saved');const file=current.file,snapshot=JSON.stringify(editing.elements);await selectTemplate(file);openEditor(rawTemplate);
    console.log('LIBRARY: reopened');
    if(JSON.stringify(editing.elements)!==snapshot)throw Error('Reopening lost imported objects');
    await new Promise(r=>setTimeout(r,150));
    return{file,elements:editing.elements.length,decomposed,width:editing.width_mm,height:editing.height_mm,renderedPng:LabelPreview.rasterizeCanvas(editing,{},null,{}).toDataURL('image/png')};
   })()`);
   assert.equal(result.elements,1,JSON.stringify(result));assert.equal(result.decomposed,false);assert.ok(Math.abs(result.width-76.2)<1e-6);assert.ok(Math.abs(result.height-25.4)<1e-6);
   const saved=JSON.parse(fs.readFileSync(path.join(documents,result.file),'utf8'));assert.equal(saved.elements.length,1);
   const out=path.resolve(__dirname,'../test-results');fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'library-a4a-editor-artwork.png'),Buffer.from(result.renderedPng.split(',')[1],'base64'));delete result.renderedPng;
   clearTimeout(timeout);console.log(JSON.stringify({status:'PASS',...result,reopened:true,saved:true,legacyRecovered:true}));app.exit(0);
  }catch(e){clearTimeout(timeout);console.error(e.stack||e);app.exit(1);}
 });
});
require('../gui/main');
ipcMain.removeHandler('list-printers');ipcMain.handle('list-printers',()=>['Fixture printer']);
ipcMain.removeHandler('get-printer-resolution');ipcMain.handle('get-printer-resolution',()=>({dpi:600,source:'fixture'}));


