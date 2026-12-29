'use strict';
const {app,BrowserWindow}=require('electron');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
app.setPath('appData',fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-printer-picker-')));
app.disableHardwareAcceleration();
const timer=setTimeout(()=>{console.error('FAIL printer selection runtime timed out');app.exit(1);},60000);
const pause=()=>new Promise(resolve=>setTimeout(resolve,50));
app.whenReady().then(async()=>{
 const win=new BrowserWindow({width:850,height:850,show:false,webPreferences:{contextIsolation:true,sandbox:false,backgroundThrottling:false}});
 win.webContents.on('render-process-gone',(_event,details)=>console.error('Renderer process:',JSON.stringify(details)));
 const run=code=>win.webContents.executeJavaScript(code,true);
 const click=async id=>{const p=await run(`(()=>{const n=document.getElementById(${JSON.stringify(id)});n.scrollIntoView({block:'center'});const r=n.getBoundingClientRect();return{x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()`);win.webContents.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,...p});win.webContents.sendInputEvent({type:'mouseUp',button:'left',clickCount:1,...p});await pause();};
 try{
  await win.loadURL('data:text/html,<html><body><input id="copies" value="1"><select id="printerSelect"><option>First Zebra</option><option>Second Zebra</option></select></body></html>');
  await run(`Object.assign(window,{
   editing:{name:'Printer selection fixture',width_mm:60,height_mm:40,dpi:203,elements:[]},settings:{printer:'First Zebra'},printDarkness:'',printSpeed:'',current:null,importedRows:null,qrCache:{},
   el:id=>document.getElementById(id),readEditorIntoDraft(){},measureUnit:()=> 'mm',unitSuffix:x=>x,mmToUnit:x=>x,unitToMm:Number,placeholderNames:()=>[],getConnection:()=>({type:'printer',printer:document.getElementById('printerSelect').value}),
   DataSourceEngine:{hasSerialization:()=>false,usesDatabaseRecords:()=>false},DatabaseImport:{connections:{printFields:()=>({})}},updateConnSummary(){},touchEditor(){},renderEditorValues(){},persistEditor:async()=>{},
   pickerReads:[],pickerSaves:[],
   zebra:{listPrinters:async()=>['First Zebra','Second Zebra'],printerInfo:async name=>({ok:true,status:'Normal',jobs:0,driver:'Driver '+name,port:'Port '+name}),saveSettings:()=>new Promise(resolve=>window.pickerSaves.push(resolve)),printerMediaProfile:request=>new Promise(resolve=>window.pickerReads.push({request,resolve}))}
  });void 0;`);
  await run(fs.readFileSync(path.join(__dirname,'../gui/print-dialog.js'),'utf8'));
  await run('window.prefetchPrintPrinterInfo().then(()=>window.openPrintDialog())');
  await click('pdMore');
  await run("[...document.querySelectorAll('#pdMoreMenu button')].find(b=>b.textContent==='Printer details and media').click()");
  await click('pdReadMedia');
  assert.equal(await run('document.getElementById("pdPrinter").disabled'),false);
  await click('pdBack');win.webContents.focus();
  await run('document.getElementById("pdPrinter").focus()');
  win.webContents.sendInputEvent({type:'keyDown',keyCode:'Down'});win.webContents.sendInputEvent({type:'keyUp',keyCode:'Down'});await pause();
  assert.equal(await run('document.getElementById("pdPrinter").value'),'Second Zebra','keyboard selection changes the printer');
  assert.equal(await run('document.getElementById("pdDriver").textContent'),'Driver Second Zebra','driver updates before the pending settings save');
  await click('pdMore');
  await run("[...document.querySelectorAll('#pdMoreMenu button')].find(b=>b.textContent==='Printer details and media').click()");
  await click('pdReadMedia');
  assert.equal(await run('window.pickerReads.length'),2);
  await run('window.pickerReads[0].resolve({ok:true,profile:{length_dots:100,dots_per_mm:8,read_at:new Date().toISOString()}})');await pause();
  assert.equal(await run('document.getElementById("pdPrint").disabled'),true,'old reply cannot unlock the new query');
  assert.doesNotMatch(await run('document.getElementById("pdMediaInfo").textContent'),/100 dots/);
  await run('window.pickerReads[1].resolve({ok:true,profile:{length_dots:200,dots_per_mm:8,read_at:new Date().toISOString()}});window.pickerSaves.forEach(resolve=>resolve({}));');await pause();
  assert.equal(await run('document.getElementById("pdPrint").disabled'),false);
  assert.match(await run('document.getElementById("pdMediaInfo").textContent'),/200 dots/);
  fs.writeFileSync(path.join(__dirname,'../test-results/printer-selection-runtime.png'),(await win.webContents.capturePage()).toPNG());
  await click('pdCancel');await run('window.openPrintDialog()');
  assert.equal(await run('document.getElementById("pdPrinter").value'),'Second Zebra','selection survives reopening');
  console.log('PASS actual Chromium keyboard printer selection, driver update, delayed media isolation and reopen; controlled backend, no hardware printing');
  clearTimeout(timer);app.exit(0);
 }catch(error){console.error('FAIL '+error.stack);clearTimeout(timer);app.exit(1);}
});
