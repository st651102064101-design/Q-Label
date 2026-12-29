'use strict';
// Binds every kind of data source through the real Type wizard and compares the drawing with the simulated print job.
// Run: electron -r ./test/helpers/isolated-electron.cjs test/data-source-kinds-runtime.js
const {app}=require('electron'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
app.setPath('appData',fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-source-kinds-')));
const folder=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-source-files-')),file=path.join(folder,'value.txt');fs.writeFileSync(file,'FILE-VALUE-ไทย-77');
const thai=path.join(folder,'thai.txt');fs.writeFileSync(thai,Buffer.from([0x4c,0x4f,0x54,0x2d,0xe4,0xb7,0xc2]));
const library=path.join(__dirname,'fixtures','native-phrase-library.btdb');
const timer=setTimeout(()=>{console.error('Data source kinds runtime timed out');app.exit(1);},60000);
app.on('browser-window-created',(_event,win)=>{
  win.on('show',()=>win.hide());win.webContents.setBackgroundThrottling(false);
  win.webContents.on('did-finish-load',async()=>{try{
    if(!await win.webContents.executeJavaScript("typeof appInitializing!=='undefined'"))return;
    const seen=await win.webContents.executeJavaScript(`(async()=>{
      const pause=ms=>new Promise(r=>setTimeout(r,ms)),file=${JSON.stringify(file)},thai=${JSON.stringify(thai)},library=${JSON.stringify(library)};
      while(appInitializing)await pause(30);
      hideProjectHome();autoSaveEnabled=false;current={file:'kinds.json',editable:true};rawTemplate=null;undoStack=[];redoStack=[];editHistoryFile=null;
      settings.dataSourceGlobals={...(settings.dataSourceGlobals||{}),Plant:'BKK-1'};await window.zebra.saveSettings?.(settings);
      const kinds=[['embedded',{value:'Sample Text'}],['clock',{}],['database',{field:'sku'}],['table',{column:'name'}],['global',{key:'Plant'}],['object',{objectId:'@first'}],['job',{key:'computerName'}],['job',{key:'printerDriver'}],['job',{key:'totalRecords'}],['file',{path:file}],['file',{path:thai,encoding:'windows-874'}],['vbscript',{code:'Value = "Sample Text"'}],['pct',{field:'PCTFIELD',sampleData:'PCT-SAMPLE'}],['named',{definitionId:'@shared'}]];
      const connection={id:'db1',type:'csv',fileName:'data.csv',fields:{sku:'sku',name:'name'},columns:['sku','name'],rows:[{sku:'A-001',name:'กล่อง'},{sku:'A-002',name:'Tape'}]};
      editing={name:'Kinds',width_mm:100,height_mm:120,dpi:203,database_connection:connection,database_connections:[connection],elements:kinds.map(([kind],i)=>({type:'text',label:kind+' '+i,text:'x'+i,x_mm:2,y_mm:2+i*7,width_mm:80,height_mm:6,font_size:8}))};
      refreshEditorUI();drawEditorCanvas();
      const properties=document.getElementById('objectProperties'),set=(root,name,value)=>{const input=root.querySelector('[name="'+name+'"]');if(!input)throw Error('No field '+name);input.value=value;if(input.value!==value)throw Error(name+' does not offer '+value);input.dispatchEvent(new Event(input.tagName==='SELECT'?'change':'input',{bubbles:true}));};
      const failures={};
      for(let i=0;i<kinds.length;i++){const [kind,config]=kinds[i];await pause(400);try{ // the drawing of the object before is ready
        openObjectProperties(i);[...properties.querySelectorAll('nav button')].find(b=>b.textContent==='Data Sources').click();properties.querySelector('.ose-list button').click();
        if(kind!=='embedded'){
          properties.querySelector('[aria-label="Change Data Source Type…"]').click();const wizard=document.querySelector('.source-type-wizard'),press=text=>[...wizard.querySelectorAll('button')].find(b=>b.textContent===text).click();
          set(wizard,'new.kind',kind);press('Next');
          for(const [key,value] of Object.entries(config))set(wizard,'new.'+key,value==='@first'?editing.elements[0].id:value==='@shared'?Object.values(editing.sourceDefinitions).find(s=>s.name==='Shared').id:value);
          if(kind!=='named')set(wizard,'new.name',i===1?'Shared':'');press('Finish');
          if(wizard.open)throw Error('Wizard: '+wizard.querySelector('.ose-error').textContent);
        }else set(properties,'source.value',config.value);
        properties.querySelector('header button[aria-label="Close"]').click();for(let t=0;t<400&&properties.open&&!document.querySelector('.source-problem-dialog[open]');t++)await pause(50);if(properties.open)throw Error(document.querySelector('.source-problem-dialog[open]')?.textContent || properties.querySelector('.op-error').textContent || 'Object Properties stayed open');
      }catch(error){failures[i+' '+kind]=error.message;if(properties.open)properties.close();document.querySelector('.source-problem-dialog[open]')?.close();document.querySelector('.source-type-wizard')?.remove();}}
      let data=sampleData(editing);for(let t=0;t<100&&data['$qlabel.previewPending'];t++){await pause(50);data=sampleData(editing);}
      const text=(values,e)=>values['$qlabel.sources'].objects[e.id]?.text,why=values=>values['$qlabel.sources'].diagnostics.map(d=>d.message);
      const printed=await window.zebra.preparePrintJob({template:editing,rows:connection.rows,copies:1,connection:{type:'printer',printer:'Microsoft Print to PDF'},pctFields:{PCTFIELD:'PCT-SAMPLE'}});
      return {failures,design:editing.elements.map(e=>[e.label,text(data,e)]),why:why(data),print:printed.ok?printed.dataList.map(values=>editing.elements.map(e=>text(values,e))):printed.error};
    })()`);
    console.log(JSON.stringify(seen,null,1));
    assert.deepEqual(seen.failures,{});assert.deepEqual(seen.why,[]);assert.ok(Array.isArray(seen.print),seen.print);
    const design=seen.design.map(row=>row[1]),[first,second]=seen.print,driver=first[7];
    const expected=['Sample Text',null,'A-001','กล่อง','BKK-1','Sample Text',os.hostname(),driver,'2','FILE-VALUE-ไทย-77','LOT-ไทย','Sample Text','PCT-SAMPLE',null];
    for(const i of expected.keys())if(expected[i]!==null)assert.equal(first[i],expected[i],seen.design[i][0]);
    for(const i of [0,2,3,4,5,6,8,9,10,11,12])assert.equal(design[i],first[i],'design '+seen.design[i][0]);
    assert.equal(first[1],first[13]);assert.equal(second[2],'A-002');assert.equal(second[3],'Tape');
    console.log('PASS data source kinds runtime');clearTimeout(timer);app.exit(0);
  }catch(error){console.error(error.stack);clearTimeout(timer);app.exit(1);}});
});
require('../gui/main');
