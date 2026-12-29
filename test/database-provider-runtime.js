'use strict';
const {app,dialog}=require('electron'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-db-provider-runtime-'));app.setPath('appData',dir);
const profile=path.join(dir,'Bratender');fs.mkdirSync(path.join(profile,'templates'),{recursive:true});
fs.writeFileSync(path.join(profile,'templates','fixture.json'),JSON.stringify({name:'Provider fixture',width_mm:50,height_mm:30,dpi:203,elements:[]}));
fs.writeFileSync(path.join(profile,'settings.json'),JSON.stringify({lastTemplate:'fixture.json',autoSaveEnabled:false}));
const type=process.argv.includes('--import')?'import':process.argv.includes('--builder')?'builder':process.argv.includes('--xml')?'xml':process.argv.includes('--json')?'json':'text',builder=type==='builder',scalar=type==='xml'&&process.argv.includes('--scalar'),column=scalar?'#text':builder?'Field1':'id';
const nativeFixture=builder?fs.readFileSync(path.join(__dirname,'fixtures/databuilder/native-text.btdb'),'utf8'):null;
function fixtureContent(id,name){
 if(type==='import')return JSON.stringify({format:'ZebraBarConnection',version:1,connection:{tables:[{name:'Products',columns:['id','name'],rows:[{id,name}]}]}});
 if(builder)return nativeFixture.replace('<Field1>001 Tea</Field1>',`<Field1>${id} ${name}</Field1>`);
 if(scalar)return `<records><record>${id} ${name}</record><record/><record>999 Reference</record></records>`;
 if(type==='xml'&&process.argv.includes('--nested'))return `<records><group><item><id>${id}</id><name>${name}</name></item><item><id>999</id><name>Reference</name></item></group><group><item><id>888</id><name>Last</name></item></group></records>`;
 if(type==='xml')return `<records><record><id>${id}</id><name>${name}</name></record>${process.argv.includes('--empty')?'<record/>':''}<record><id>999</id>${process.argv.includes('--optional')?'':'<name>Reference</name>'}</record></records>`;
 if(type==='json')return JSON.stringify([{id,name}]);
 return `id,name\n${id},${name}`;
}
function writeFixture(file,id,name,be=false){const content=fixtureContent(id,name);if(type!=='xml'||!process.argv.includes('--utf16'))return fs.writeFileSync(file,content);const payload=Buffer.from(content,'utf16le');if(be)payload.swap16();fs.writeFileSync(file,Buffer.concat([Buffer.from(be?[254,255]:[255,254]),payload]));}
const file=path.join(dir,'records.'+({import:'json',builder:'btdb',xml:'xml',json:'json',text:'csv'}[type]));writeFixture(file,'001','Tea');
dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]});
const timer=setTimeout(()=>{console.error('Database provider runtime timed out');app.exit(1);},60000);
app.on('browser-window-created',(_event,win)=>{win.on('show',()=>win.hide());win.webContents.setBackgroundThrottling(false);win.webContents.once('did-finish-load',async()=>{try{
 // Import and Data Builder are legacy formats without a tile in Connect label data.
 // Run the actual reader, document commit and save/reopen for these old files.
 const legacy=builder||type==='import';
 const readLegacy=async()=>{
   const picked=await dialog.showOpenDialog({properties:['openFile']});
   assert.equal(picked.canceled,false);
   const selected=picked.filePaths[0];
   const tables=await require('../lib/database-import').importFile(type,fs.readFileSync(selected));
   const source={tables,file:selected,name:path.basename(selected),type};
   return win.webContents.executeJavaScript(`(async()=>{
    while(appInitializing)await new Promise(r=>setTimeout(r,25));hideProjectHome();autoSaveEnabled=false;
    const {tables,file,name,type}=${JSON.stringify(source)};
    if(document.querySelector('#databaseSetupDialog [data-type="'+type+'"]'))throw Error('Unexpected legacy tile');
    if(!editing?.database_connection){
     editing={name:'Provider fixture',width_mm:50,height_mm:30,dpi:203,elements:[],data_sources:{}};
     current={file:'fixture.json',editable:true};
    }
    const table=tables[0],columns=table.columns,rows=table.rows;
    const fields=Object.fromEntries(columns.map(column=>[column,column]));
    const draft={id:editing.database_connection?.id,type,name,fileName:name,sourcePath:file,tables,tableIndex:0,rawRows:rows,rows,fields};
    editing=DatabaseImport.connections.commit(editing,draft,{columns,rows});
    refreshEditorUI();DatabaseSetupUI.open();
    const dialog=document.getElementById('databaseManagerDialog');
    for(let i=0;i<500&&dialog.querySelector('[data-ok]').disabled;i++)await new Promise(r=>setTimeout(r,20));
    if(dialog.querySelector('[data-ok]').disabled)throw Error('Legacy manager busy');
    const error=dialog.querySelector('[role=alert]').textContent;if(error)throw Error(error);
    dialog.close();
    return {loaded:JSON.stringify(rows),closed:!dialog.open,rows:editing.database_connection.rows,sourcePath:editing.database_connection.sourcePath,error};
   })()`);
 };
 const initial=legacy?await readLegacy():await win.webContents.executeJavaScript(`(async()=>{while(appInitializing)await new Promise(r=>setTimeout(r,25));hideProjectHome();autoSaveEnabled=false;editing={name:'Provider fixture',width_mm:50,height_mm:30,dpi:203,elements:[],data_sources:{}};current={file:'fixture.json'};refreshEditorUI();DatabaseSetupUI.open();const d=document.getElementById('databaseSetupDialog');for(const selector of ['[data-type=${type}]','.db-next','.db-native-browse']){const button=d.querySelector(selector);if(!button)throw Error('Missing '+selector+'; open='+d.open+'; editor='+!!editing+'; title='+d.querySelector('main').textContent);button.click();}${(process.argv.includes('--empty')||process.argv.includes('--nested')||scalar)?"for(let i=0;i<200&&!d.querySelector('.db-table-choices input');i++)await new Promise(r=>setTimeout(r,20));const choice=d.querySelectorAll('.db-table-choices input')["+(process.argv.includes('--nested')||scalar?1:0)+"]; if(!choice)throw Error('Missing XML table choices');if(!choice.checked)choice.click();":''}for(let i=0;i<200&&(!d.querySelector('.db-source-results table')||d.querySelector('.db-next').disabled);i++)await new Promise(r=>setTimeout(r,20));const loaded=d.querySelector('.db-source-results').textContent;d.querySelector('.db-next').click();d.querySelector('.db-finish').click();for(let i=0;i<200&&d.open;i++)await new Promise(r=>setTimeout(r,20));return {loaded,closed:!d.open,rows:editing.database_connection?.rows,sourcePath:editing.database_connection?.sourcePath};})()`);
 if(scalar){assert.equal(initial.rows.length,3);assert.equal(initial.rows[1]['#text'],'');assert.equal(initial.rows[2]['#text'],'999 Reference');}
 if(type==='xml'&&process.argv.includes('--nested')){assert.equal(initial.rows.length,3);assert.equal(initial.rows[1].id,'999');assert.equal(initial.rows[2].id,'888');}
 if(type==='xml'&&process.argv.includes('--empty')){assert.equal(initial.rows.length,3);assert.equal(initial.rows[1].id,'');assert.equal(initial.rows[2].id,'999');}
 assert.match(initial.loaded,/001/);assert.equal(initial.closed,true);assert.equal(initial.sourcePath,file);assert.equal(initial.rows[0][column],builder||scalar?'001 Tea':'001');if(!builder&&!scalar)assert.equal(initial.rows[0].name,'Tea');
 if(type==='xml'&&process.argv.includes('--optional'))assert.equal(initial.rows[1].name,'');
 writeFixture(file,'002','Coffee',true);
 const refreshed=legacy?await readLegacy():await win.webContents.executeJavaScript(`(async()=>{DatabaseSetupUI.open();const d=document.getElementById('databaseManagerDialog');for(let i=0;i<300&&d.querySelector('[data-ok]').disabled;i++)await new Promise(r=>setTimeout(r,20));if(d.querySelector('[data-ok]').disabled)throw Error('Manager busy: '+d.querySelector('[role=alert]').textContent);d.querySelector('[aria-label="Refresh"]').click();while(d.querySelector('[data-ok]').disabled)await new Promise(r=>setTimeout(r,20));return {rows:editing.database_connection.rows,error:d.querySelector('[role=alert]').textContent};})()`);
 if(scalar){assert.equal(refreshed.rows.length,3);assert.equal(refreshed.rows[1]['#text'],'');assert.equal(refreshed.rows[2]['#text'],'999 Reference');}
 if(type==='xml'&&process.argv.includes('--nested')){assert.equal(refreshed.rows.length,3);assert.equal(refreshed.rows[1].id,'999');assert.equal(refreshed.rows[2].id,'888');}
 if(type==='xml'&&process.argv.includes('--empty')){assert.equal(refreshed.rows.length,3);assert.equal(refreshed.rows[1].id,'');assert.equal(refreshed.rows[2].id,'999');}
 assert.equal(refreshed.error,'');assert.equal(refreshed.rows[0][column],builder||scalar?'002 Coffee':'002');if(!builder&&!scalar)assert.equal(refreshed.rows[0].name,'Coffee');
 if(type==='xml'&&process.argv.includes('--optional'))assert.equal(refreshed.rows[1].name,'');
 const reopened=await win.webContents.executeJavaScript(`(async()=>{document.getElementById('databaseManagerDialog').close();current.editable=true;el('edName').value='Provider fixture';editorDirty=true;if(!await persistEditor(true))throw Error('Explicit label save failed');const savedFile=current.file;editing=null;const loaded=await window.zebra.loadTemplateRaw(savedFile);if(!loaded)throw Error('Saved label missing');openEditor(loaded);return {file:savedFile,rows:editing.database_connection?.rows,sourcePath:editing.database_connection?.sourcePath,fields:editing.database_connection?.fields,sources:editing.data_sources};})()`);
 assert.equal(reopened.sourcePath,file);assert.equal(reopened.rows[0][column],builder||scalar?'002 Coffee':'002');if(!builder&&!scalar)assert.equal(reopened.rows[0].name,'Coffee');assert.ok(Object.keys(reopened.fields).length>0);for(const key of Object.keys(reopened.fields))assert.ok(reopened.sources[key]);
 if(scalar&&process.argv.includes('--shrink')){
  fs.writeFileSync(file,'<records><record>003 Single</record></records>');
  const single=await win.webContents.executeJavaScript(`(async()=>{DatabaseSetupUI.open();const d=document.getElementById('databaseManagerDialog');for(let i=0;i<300&&d.querySelector('[data-ok]').disabled;i++)await new Promise(r=>setTimeout(r,20));d.querySelector('[aria-label="Refresh"]').click();while(d.querySelector('[data-ok]').disabled)await new Promise(r=>setTimeout(r,20));return {rows:editing.database_connection.rows,error:d.querySelector('[role=alert]').textContent};})()`);
  assert.equal(single.error,'');assert.equal(single.rows.length,1);assert.equal(single.rows[0]['#text'],'003 Single');
 }
 console.log('PASS '+type+(legacy?' legacy picker and reader':' native picker')+' → committed document connection → real file refresh → disk save/reopen');clearTimeout(timer);app.exit(0);
}catch(error){console.error(error.stack);clearTimeout(timer);app.exit(1);}});});
require('../gui/main');
