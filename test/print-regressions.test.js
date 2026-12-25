'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const {preparePrintJob}=require('../lib/print-job');
const {mmToDots,renderLabelBody}=require('../lib/zpl');
const geometry=require('../gui/print-geometry');
const engine=require('../gui/data-source-engine');
const database=require('../lib/database-import');
const {isPrintShortcut}=require('../lib/print-shortcut');
const base=()=>({name:'Edge label',width_mm:74.93,height_mm:53.34,dpi:600,margin_mm:{left:0,right:0,top:0,bottom:0},elements:[{type:'text',x_mm:30,y_mm:26,height_mm:3,text:'faff'}],data_sources:{Text1:{type:'table',row:'auto',column:'1',rows:[{'1':'2',a:'b'},{'1':'3',a:'c'}]}},database_connection:{rows:[{'1':'2',a:'b'},{'1':'3',a:'c'}],fields:{Text1:'1'}}});
test('overflowing CE and TIS logos are included before bitmap clipping',()=>{
 const t=base();t.elements=[{type:'image'},{type:'image'}];
 const bounds=geometry.printContentBounds(t,[{index:0,x:0,y:45.7,w:10.668,h:7.6784},{index:1,x:57.2,y:33.1,w:17.6962,h:22.4536}],[0,1]);
 assert.ok(Math.abs(bounds.x)<1e-9);assert.equal(bounds.w,74.93);assert.ok(bounds.h>=55.5536-1e-9);
});
test('transparent padding beyond paper does not shrink artwork or add a bottom margin',()=>{
 const t={width_mm:10,height_mm:10,elements:[{type:'image',bitmap_width:8,bitmap_height:10,bitmap_hex:'ffffffffffff00000000'}]};
 const bounds=geometry.printContentBounds(t,[{index:0,x:7,y:7,w:3,h:5}],[0]);
 assert.equal(bounds.w,10);assert.equal(bounds.h,10);
 t.elements[0].bitmap_hex='ffffffffffff00000080';
 assert.equal(geometry.printContentBounds(t,[{index:0,x:7,y:7,w:3,h:5}],[0]).h,12);
});
test('calibrated label height is used without subtracting gap twice',()=>{
 const media=require('../lib/printer-media-profile').profileMedia({pitch_height_mm:1180/24,length_dots:1180,dots_per_mm:24},{width_mm:72,gap_y_mm:1.5});
 assert.equal(media.calibrated_label_dots,1180);assert.equal(media.height_mm,1180/(600/25.4));
 const graphic=geometry.fitSheetToMeasuredMedia({...base(),print_media:media},{width_mm:74.93,height_mm:53.34});
 assert.ok(graphic.elements[0].y_mm+graphic.elements[0].height_mm<=media.pitch_height_mm-media.gap_y_mm);
});
test('measured media fits each label without discarding a two-column paper layout',()=>{
 const t={...base(),width_mm:34.54,height_mm:49.53,page:{enabled:true,width_mm:74.42,height_mm:53.09,rows:1,columns:2,left_mm:1.78,right_mm:1.78,top_mm:1.78,bottom_mm:1.78,gap_x_mm:1.78,gap_y_mm:0},print_media:{width_mm:34.54,height_mm:49.46,inset_left_mm:0,inset_right_mm:0}};
 const image={type:'image',x_mm:0,y_mm:0,width_mm:t.width_mm,height_mm:t.height_mm,bitmap_width:8,bitmap_height:1,bitmap_hex:'ff'};
 const fitted=geometry.fitSheetToMeasuredMedia(t,image);
 assert.equal(fitted.page.enabled,true);assert.equal(fitted.page.rows,1);assert.equal(fitted.page.columns,2);
 assert.equal(fitted.page.width_mm,t.page.width_mm);assert.equal(fitted.width_mm,t.width_mm);assert.equal(fitted.height_mm,t.height_mm);
 assert.ok(fitted.elements[0].x_mm>=0&&fitted.elements[0].x_mm+fitted.elements[0].width_mm<=t.width_mm+1e-9);
 assert.ok(fitted.elements[0].y_mm>=0&&fitted.elements[0].y_mm+fitted.elements[0].height_mm<=t.height_mm+1e-9);
 assert.equal((renderLabelBody(fitted,{}).match(/\^GFA,/g)||[]).length,2,'print output repeats the fitted artwork in both page columns');
});
function harness(template=base()){
  const dom=new JSDOM('<input id="copies" value="1"><select id="printerSelect"><option value="Zebra ZT411 (600 dpi)">Zebra</option></select>',{runScripts:'outside-only',url:'http://localhost'}),w=dom.window;
  w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
  const sent=[],rasterized=[];
  Object.assign(w,{editing:template,settings:{},printDarkness:'',printSpeed:'',current:null,importedRows:null,qrCache:{},el:id=>w.document.getElementById(id),readEditorIntoDraft(){},measureUnit:()=> 'mm',unitSuffix:x=>x,mmToUnit:x=>x,unitToMm:Number,placeholderNames:t=>[...new Set((t.elements||[]).flatMap(e=>[...String(e.text||'').matchAll(/\{\{([\w.\-]+)\}\}/g)].map(m=>m[1])))],getConnection:()=>({type:'printer',printer:'Zebra ZT411 (600 dpi)'}),ensureQR:async()=>{},qrValuesOf:()=>[],dmValuesOf:()=>[],DataSourceEngine:engine,DatabaseImport:database,PrintGeometry:geometry,PageDesignOptions:require('../gui/page-design-options'),ObjectData:require('../gui/object-data'),touchEditor(){},renderEditorValues(){},persistEditor:async()=>{},recordHistory:async()=>{},updateConnSummary(){}});
  w.LabelPreview={rasterizeDesignSheetCanvas:async(t,data,indices,cache,extras)=>{rasterized.push({t,data,extras});return{width:mmToDots(geometry.paperLayout(t).paperW,t.dpi),height:mmToDots(geometry.paperLayout(t).paperH,t.dpi)};},canvasToGraphicBytes:canvas=>{
    const stride=Math.ceil(canvas.width/8),bytes=Buffer.alloc(stride*canvas.height);
    for(const y of [0,canvas.height-1])for(const x of [0,canvas.width-1])bytes[y*stride+(x>>3)]|=128>>(x&7);
    return{width:canvas.width,height:canvas.height,hex:bytes.toString('hex')};
  }};
  w.zebra={preparePrintJob:async p=>{try{return{ok:true,...preparePrintJob(p)}}catch(e){return{ok:false,error:e.message}}},print:async p=>{sent.push(p);const j=preparePrintJob(p);return{ok:true,count:j.count,labels:j.labels};},saveSettings:async()=>{}};
  w.eval(fs.readFileSync(require.resolve('../gui/print-dialog'),'utf8'));
  return{w,sent,rasterized,close:()=>w.close()};
}
test('Print dialog restores a persisted printer when the renderer selection is empty',async()=>{
 const h=harness();try{
  h.w.el('printerSelect').replaceChildren();h.w.getConnection=()=>({type:'printer',printer:''});h.w.zebra.getSettings=async()=>({printer:'Saved Zebra'});
  await h.w.openPrintDialog();assert.equal(h.w.el('pdPrinter').value,'Saved Zebra');assert.equal(h.w.el('pdPrint').disabled,false);
 }finally{h.close();}
});
test('Print dialog loads printers on first open when no list or remembered selection exists',async()=>{
 const h=harness();try{
  h.w.el('printerSelect').replaceChildren();h.w.getConnection=()=>({type:'printer',printer:''});h.w.zebra.listPrinters=async()=>['Available Zebra'];
  await h.w.openPrintDialog();assert.equal(h.w.el('pdPrinter').value,'Available Zebra');
 }finally{h.close();}
});
test('printer refresh retains the remembered printer even when discovery omits it',async()=>{
 const h=harness();try{
  h.w.settings.printer='Remembered Zebra';h.w.getConnection=()=>({type:'printer',printer:''});h.w.zebra.listPrinters=async()=>['Other Zebra'];h.w.zebra.printerInfo=async()=>({ok:true});
  await h.w.openPrintDialog();await h.w.el('pdRefresh').onclick();assert.equal(h.w.el('pdPrinter').value,'Remembered Zebra');
 }finally{h.close();}
});
test('choosing a discovered printer updates the main connection and restores it on reopen',async()=>{
 const h=harness();try{
  const saved=[];h.w.getConnection=()=>({type:'printer',printer:h.w.el('printerSelect').value});h.w.zebra.listPrinters=async()=>['New Zebra'];h.w.zebra.printerInfo=async()=>({ok:true});h.w.zebra.saveSettings=async value=>{saved.push(value);};
  await h.w.openPrintDialog();await h.w.el('pdRefresh').onclick();h.w.el('pdPrinter').value='New Zebra';await h.w.el('pdPrinter').onchange();
  assert.equal(h.w.el('printerSelect').value,'New Zebra');assert.equal(saved.at(-1).printer,'New Zebra');h.w.el('pdCancel').click();await h.w.openPrintDialog();assert.equal(h.w.el('pdPrinter').value,'New Zebra');
 }finally{h.close();}
});
test('Print dialog is visually hidden at startup and after Cancel or titlebar Close',async()=>{
  const h=harness();try{
    const dialog=h.w.el('printDialog'),display=()=>h.w.getComputedStyle(dialog).display;
    assert.equal(dialog.open,false);
    assert.equal(display(),'none','a closed dialog must not remain painted at startup');
    await h.w.openPrintDialog();
    assert.equal(display(),'flex');
    h.w.el('pdCancel').click();
    assert.equal(dialog.open,false);
    assert.equal(display(),'none','Cancel must remove the dialog from layout');
    await h.w.openPrintDialog();
    assert.equal(display(),'flex');
    await h.w.el('pdX').onclick();
    assert.equal(display(),'none','titlebar Close must remove the dialog from layout');
  }finally{h.close();}
});

test('print action footer is anchored to the bottom of a flex dialog while content scrolls',()=>{
  const h=harness();try{
    const style=h.w.getComputedStyle.bind(h.w),dialog=h.w.el('printDialog'),form=h.w.el('pdForm'),body=dialog.querySelector('.pd-body'),footer=dialog.querySelector('footer');dialog.showModal();
    assert.equal(style(dialog).display,'flex');
    assert.equal(style(dialog).flexDirection,'column');
    assert.equal(style(form).display,'flex');
    assert.equal(style(form).flexDirection,'column');
    assert.equal(style(body).flex,'0 1 auto'); // the clean layout sizes the dialog to its content; the body still shrinks and scrolls
    assert.equal(style(body).overflowY,'auto');
    assert.equal(style(body).overflowX,'hidden');
    assert.equal(style(body).scrollbarGutter,'auto');
    assert.equal(style(footer).flexShrink,'0');
  }finally{h.close();}
});
test('Print dialog keeps header flush by not reserving a dialog-level scrollbar gutter',()=>{
  const h=harness();try{
    h.w.eval(fs.readFileSync(require.resolve('../gui/action-button-ui'),'utf8'));
    const style=h.w.getComputedStyle.bind(h.w),dialog=h.w.el('printDialog');dialog.showModal();
    assert.notEqual(style(dialog).overflowY,'auto','dialog-level scroll must not reserve a right gutter beside the header');
    assert.equal(style(dialog).scrollbarGutter,'auto','no stable gutter inset beside the titlebar close control');
  }finally{h.close();}
});
test('Print dialog has one Cancel action and semantic SVGs for print controls',()=>{
 const h=harness();try{
  h.w.eval(fs.readFileSync(require.resolve('../gui/action-button-ui'),'utf8'));
  assert.equal(h.w.el('pdClose'),null,'the duplicate icon-only close button is removed from the footer');
  // The clean layout has no decorative icons on its buttons; the secondary actions sit in the overflow menu.
  for(const id of ['pdTest','pdPrint','pdPreview','pdCancel','pdPdf','pdHelp'])assert.equal(h.w.el(id).querySelector('svg'),null,id+' has no icon');
  assert.ok(h.w.el('pdOverflowMenu').contains(h.w.el('pdTest'))&&h.w.el('pdOverflowMenu').contains(h.w.el('pdPdf')),'Test Print and Save as PDF are in the overflow menu');
  assert.equal(h.w.el('pdCancel').textContent.trim(),'Cancel');
 }finally{h.close();}
});
test('Print dialog close button closes even when saving preferences fails',async()=>{
 const h=harness();try{
  h.w.zebra.saveSettings=async()=>{throw new Error('settings storage unavailable');};
  h.w.console.warn=()=>{};
  await h.w.openPrintDialog();
  assert.equal(h.w.el('printDialog').open,true);
  await assert.doesNotReject(h.w.el('pdX').onclick());
  assert.equal(h.w.el('printDialog').open,false,'the close action must finish even when preference persistence rejects');
 }finally{h.close();}
});
test('Print dialog Cancel closes without saving preferences',async()=>{
 const h=harness();try{
  let saves=0;h.w.zebra.saveSettings=async()=>{saves++;return{};};
  await h.w.openPrintDialog();
  h.w.el('pdCancel').click();
  assert.equal(h.w.el('printDialog').open,false);
  assert.equal(saves,0,'Cancel should not persist preferences');
 }finally{h.close();}
});
test('Print shortcut opens once, ignores an already open dialog, and the renderer keydown never opens Print itself',()=>{
 const h=harness();try{
  h.w.editing=base();h.w.editorSelection=new Set();h.w.editorSel=-1;
  const dialog=h.w.document.createElement('dialog');dialog.id='printDialog';h.w.document.body.append(dialog);
  let openings=0;h.w.openPrintDialog=()=>{if(dialog.open)return;openings++;dialog.setAttribute('open','');};
  // Ctrl+P arrives from the native menu accelerator (main process rejects auto-repeat, see the test below).
  let shortcut=null;h.w.zebra.onPrintShortcut=callback=>{shortcut=callback;};
  const renderer=fs.readFileSync(require.resolve('../gui/renderer'),'utf8'),start=renderer.indexOf('  window.zebra.onPrintShortcut'),end=renderer.indexOf("  el('addFieldMetaBtn')",start);
  assert.ok(start>=0&&end>start);h.w.eval(renderer.slice(start,end));
  assert.equal(typeof shortcut,'function','renderer registers the native print shortcut');
  shortcut();assert.equal(openings,1);assert.equal(dialog.open,true);
  shortcut();assert.equal(openings,1,'a second shortcut while Print is open must not reopen it');
  dialog.removeAttribute('open');
  shortcut();assert.equal(openings,2,'after Cancel a fresh shortcut opens Print again');
  h.w.editing=null;dialog.removeAttribute('open');shortcut();assert.equal(openings,2,'no open document means no Print');
  // A plain keydown reaching the page (without the native accelerator) must not open Print.
  h.w.editing=base();dialog.removeAttribute('open');
  const keyStart=renderer.indexOf("  document.addEventListener('keydown', async (e) => {"),keyEnd=renderer.indexOf('  window.zebra.onNewShortcut',keyStart);
  assert.ok(keyStart>=0&&keyEnd>keyStart);
  const keyLine=renderer.indexOf('  const shortcutKey=event=>');assert.ok(keyLine>=0&&keyLine<keyStart);
  h.w.eval(renderer.slice(keyLine,renderer.indexOf(String.fromCharCode(10),keyLine)));
  h.w.eval(renderer.slice(keyStart,keyEnd));
  h.w.document.dispatchEvent(new h.w.KeyboardEvent('keydown',{key:'p',code:'KeyP',ctrlKey:true,bubbles:true,cancelable:true}));
  assert.equal(openings,2);
 }finally{h.close();}
});
test('Electron print shortcut accepts a fresh Ctrl+P keydown and rejects repeats',()=>{
 const fresh={type:'keyDown',key:'p',code:'KeyP',control:true,isAutoRepeat:false};
 assert.equal(isPrintShortcut(fresh),true);
 assert.equal(isPrintShortcut({...fresh,isAutoRepeat:true}),false);
 assert.equal(isPrintShortcut({...fresh,type:'keyUp'}),false);
 assert.equal(isPrintShortcut({...fresh,control:false}),false);
 assert.equal(isPrintShortcut({...fresh,key:'o',code:'KeyO'}),false);
});
test('connected but unbound CSV does not silently multiply a one-copy print',async()=>{
  const h=harness();try{await h.w.openPrintDialog();assert.equal(h.w.el('pdUseRecords').checked,false);assert.match(h.w.el('pdRecordInfo').textContent,/No database fields are bound/);await h.w.el('pdTest').onclick();assert.equal(h.sent.length,1);assert.equal(preparePrintJob(h.sent[0]).count,1);h.w.el('pdForm').dispatchEvent(new h.w.Event('submit',{cancelable:true}));await new Promise(r=>setTimeout(r,30));assert.equal(h.sent.length,2);assert.equal(preparePrintJob(h.sent[1]).count,1);assert.equal(h.sent[1].rows,null);}finally{h.close();}
});
test('bound CSV prints the selected different records, including copies and reordered ranges',async()=>{
  const t=base();t.elements[0].text='{{Text1}}';const h=harness(t);try{await h.w.openPrintDialog();assert.equal(h.w.el('pdUseRecords').checked,false);h.w.el('pdUseRecords').checked=true;h.w.el('pdRange').value='2,1';h.w.el('pdCopies').value='2';h.w.el('pdSave').checked=false;await h.w.el('pdTest').onclick();assert.equal(preparePrintJob(h.sent[0]).count,1);h.w.el('pdForm').dispatchEvent(new h.w.Event('submit',{cancelable:true}));await new Promise(r=>setTimeout(r,30));const job=preparePrintJob(h.sent[1]);assert.equal(job.count,4);assert.deepEqual(job.dataList.map(r=>r.Text1),['3','3','2','2']);}finally{h.close();}
});
for(const dpi of [203,300,600])for(const withPage of [false,true])test(`full paper bitmap preserves all four edge pixels at ${dpi} dpi, page ${withPage}`,async()=>{
  const t=base();t.dpi=dpi;if(withPage){t.width_mm=70.93;t.height_mm=49.34;t.page={enabled:true,width_mm:74.93,height_mm:53.34,rows:1,columns:1,left_mm:2,right_mm:2,top_mm:2,bottom_mm:2};}
  const h=harness(t);try{
    const graphic=await h.w.rasterizePrintGraphic(t,{}, {text:'graphic'},[0]),image=graphic.elements[0],layout=geometry.paperLayout(t);
    assert.equal(image.width_mm,layout.paperW);assert.equal(image.height_mm,layout.paperH);assert.equal(image.x_mm+layout.originX,0);assert.equal(image.y_mm+layout.originY,0);
    const job=preparePrintJob({template:graphic,copies:1,performance:{variableData:false},connection:{type:'ip',ip:'127.0.0.1'}}),zpl=job.zpl.toString(),width=mmToDots(layout.paperW,dpi),height=mmToDots(layout.paperH,dpi);
    assert.equal(job.count,1);assert.match(zpl,/\^FO0,0\^GFA,/);assert.match(zpl,new RegExp('\\^PW'+width+'\\b'));assert.ok(!zpl.includes('^LL'));assert.match(zpl,/\^LH0,0/);assert.match(zpl,/\^LS0/);assert.match(zpl,/\^LT0/);assert.match(zpl,/\^PQ1/);
    const match=zpl.match(/\^GFA,(\d+),(\d+),(\d+),([0-9A-F]+)/),stride=Number(match[3]),bits=Buffer.from(match[4],'hex');assert.equal(Number(match[1])/stride,height);assert.equal(stride,Math.ceil(width/8));
    for(const y of [0,height-1])for(const x of [0,width-1])assert.ok(bits[y*stride+(x>>3)]&(128>>(x&7)),`paper corner ${x},${y} survives`);
    assert.equal(h.rasterized[0].extras.paperPage,true);
  }finally{h.close();}
});
test('record detection follows named source dependencies and ignores disabled or fixed-record objects',()=>{
  const t=base();assert.equal(engine.usesDatabaseRecords(t),false);t.elements[0].text='{{Text1}}';assert.equal(engine.usesDatabaseRecords(t),true);t.elements[0].enabled=false;assert.equal(engine.usesDatabaseRecords(t),false);delete t.elements[0].enabled;t.data_sources.Text1.row='0';assert.equal(engine.usesDatabaseRecords(t),false);t.data_sources.Text1.row='auto';t.data_sources.alias={type:'expression',value:'{{Text1}}'};t.elements[0].text='{{alias}}';assert.equal(engine.usesDatabaseRecords(t),true);
});
test('bound two-row CSV defaults to one page; empty range means record 1 and All explicitly prints both',async()=>{
  for(const mode of ['default','empty','all']){
    const t=base();t.elements[0].text='{{Text1}}';const h=harness(t);
    try{await h.w.openPrintDialog();assert.equal(h.w.el('pdUseRecords').checked,false);assert.equal(h.w.el('pdRange').value,'1');
      if(mode!=='default'){h.w.el('pdUseRecords').checked=true;h.w.el('pdRange').value=mode==='all'?'All':'';}
      h.w.el('pdSave').checked=false;h.w.el('pdForm').dispatchEvent(new h.w.Event('submit',{cancelable:true}));await new Promise(r=>setTimeout(r,30));assert.equal(h.sent.length,1);assert.equal(preparePrintJob(h.sent[0]).count,mode==='all'?2:1);
    }finally{h.close();}
  }
});
test('print data entry shows values resolved from the first connected CSV record',async()=>{
 const t=base();t.elements=[{type:'text',text:'{{field_}}'},{type:'text',text:'{{a}}'}];t.values={field_:'',a:''};
 t.data_sources={field_:{type:'table',rows:[{'1':'2',a:'b'},{'1':'3',a:'c'}],column:'1',row:'auto'},a:{type:'table',rows:[{'1':'2',a:'b'},{'1':'3',a:'c'}],column:'a',row:'auto'}};
 const h=harness(t);try{await h.w.openPrintDialog();const values=[...h.w.el('pdData').querySelectorAll('[data-print-field]')];assert.deepEqual(values.map(i=>i.value),['2','b']);assert.deepEqual([...h.w.el('pdData').querySelectorAll('label')].map(l=>l.firstChild.textContent),['Field','A']);}finally{h.close();}
});
test('every non-optimized format explicitly resets quantity to one after an earlier multi-copy job',()=>{
  const t=base();assert.match(preparePrintJob({template:t,copies:2}).zpl.toString(),/\^PQ2/);
  const j=preparePrintJob({template:t,copies:1,performance:{variableData:false}});assert.equal((j.zpl.toString().match(/\^XA/g)||[]).length,1);assert.match(j.zpl.toString(),/\^PQ1\s*\^XZ/);
});
function runtime(overrides){return require('../gui/print-ipc')({ipcMain:{handle(){}},dialog:{},settings:()=>({}),printerNames:async()=>[],...overrides});}
test('overflow confirmation stops or continues the print according to the answer',async()=>{
 const t=base();t.elements[0].label='Overflow table';t.elements[0].table_model={overflow:true,errors:{ask:true}};let sent=0,saveCalls=0,asked=[];
 const r=runtime({sendNetwork:async()=>sent++,dialog:{showSaveDialog:async()=>{saveCalls++;return {canceled:true};}}});
 await assert.rejects(r.print({template:t,toFile:true},async label=>{asked.push(label);return false;}),/Print job aborted/);assert.deepEqual(asked,['Overflow table']);assert.equal(sent,0);
 await assert.rejects(r.print({template:t,toFile:true}),/Print job aborted/);assert.equal(sent,0);
 assert.equal(saveCalls,0);const continued=await r.print({template:t,toFile:true},async()=>true);assert.equal(continued.canceled,true);assert.equal(saveCalls,1);assert.equal(sent,0);
});
test('ZDesigner network monitor resolves its registry IP before sending and avoids spooler',async()=>{
 let command='',sent=[],spool=0;
 const r=runtime({queryPrinter:async cmd=>{command=cmd;return JSON.stringify({host:'192.168.1.5',port:9100})},sendNetwork:async(...args)=>sent.push(args),sendWindowsPrinterByName:async()=>spool++});
 await r.print({template:base(),copies:1,connection:{type:'printer',printer:'ZDesigner ZT411-600dpi ZPL'}});
 assert.match(command,/ZDesigner Port Monitor/);assert.match(command,/IPAddress/);
 assert.equal(sent.length,1);assert.equal(sent[0][0],'192.168.1.5');assert.equal(sent[0][1],9100);assert.equal(spool,0);
});
test('printer details are prefetched before opening and immediately displayed on selection',async()=>{
 const h=harness();try{
  const calls=[];h.w.zebra.listPrinters=async()=>['First','Second'];h.w.zebra.printerInfo=async name=>{calls.push(name);return{ok:true,status:'Normal',jobs:0,driver:'Driver '+name,port:'Port '+name}};
  assert.equal(typeof h.w.prefetchPrintPrinterInfo,'function');
  await h.w.prefetchPrintPrinterInfo();assert.deepEqual(calls.sort(),['First','Second']);
  await h.w.openPrintDialog();h.w.el('pdPrinter').value='Second';await h.w.el('pdPrinter').onchange();
  assert.equal(h.w.el('pdDriver').textContent,'Driver Second');assert.equal(h.w.el('pdPort').textContent,'Port Second');
 }finally{h.close();}
});

test('printer selection stays usable while a media read is pending',async()=>{
 const h=harness();let finish;
 try{
  h.w.zebra.printerMediaProfile=()=>new Promise(resolve=>finish=resolve);
  await h.w.openPrintDialog();
  const read=h.w.el('pdReadMedia').onclick();
  assert.equal(h.w.el('pdPrinter').disabled,false,'a slow media query must not prevent choosing another printer');
  assert.equal(h.w.el('pdPrint').disabled,true,'printing still waits for the active media read');
  assert.equal(h.w.el('pdCancel').disabled,false);
  finish({ok:false,error:'Offline'});await read;
 }finally{finish?.({ok:false,error:'Closed'});h.close();}
});

test('background discovery adds selectable printers before slow printer details finish',async()=>{
 const h=harness(),finishInfo=[];let finishList;
 try{
  h.w.zebra.listPrinters=()=>new Promise(resolve=>finishList=resolve);
  h.w.zebra.printerInfo=()=>new Promise(resolve=>finishInfo.push(resolve));
  const prefetch=h.w.prefetchPrintPrinterInfo();
  const open=h.w.openPrintDialog();
  await new Promise(resolve=>setTimeout(resolve,0));
  finishList(['Zebra ZT411 (600 dpi)','Other Zebra']);
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.ok([...h.w.el('pdPrinter').options].some(option=>option.value==='Other Zebra'),'discovered printer is selectable without waiting for driver details');
  assert.equal(h.w.el('pdPrinter').disabled,false);
  finishInfo.forEach(resolve=>resolve({ok:true,status:'Normal',jobs:0}));
  await prefetch;await open;h.w.el('pdCancel').click();
 }finally{finishList?.([]);finishInfo.forEach(resolve=>resolve({ok:false}));h.close();}
});

test('changing printer clears old media and updates driver before settings save completes',async()=>{
 const h=harness();let finishSave;
 try{
  h.w.zebra.listPrinters=async()=>['Zebra ZT411 (600 dpi)','Other Zebra'];
  h.w.zebra.printerInfo=async name=>({ok:true,status:'Normal',jobs:0,driver:'Driver '+name,port:'Port '+name});
  await h.w.prefetchPrintPrinterInfo();await h.w.openPrintDialog();
  h.w.el('pdMediaInfo').textContent='Old printer measurement';
  h.w.zebra.saveSettings=()=>new Promise(resolve=>finishSave=resolve);
  h.w.el('pdPrinter').value='Other Zebra';const change=h.w.el('pdPrinter').onchange();
  assert.equal(h.w.el('pdDriver').textContent,'Driver Other Zebra');
  assert.doesNotMatch(h.w.el('pdMediaInfo').textContent,/Old printer measurement/);
  finishSave({});await change;
 }finally{finishSave?.({});h.close();}
});

test('old media replies cannot overwrite or unlock the new printer media read',async()=>{
 const h=harness(),pending=[];
 const profile=n=>({length_dots:n,dots_per_mm:8,label_height_mm:n/8,read_at:new Date().toISOString()});
 try{
  h.w.zebra.listPrinters=async()=>['Zebra ZT411 (600 dpi)','Other Zebra'];
  h.w.zebra.printerMediaProfile=()=>new Promise(resolve=>pending.push(resolve));
  await h.w.openPrintDialog();await h.w.el('pdRefresh').onclick();
  const old=h.w.el('pdReadMedia').onclick();h.w.el('pdPrinter').value='Other Zebra';await h.w.el('pdPrinter').onchange();
  assert.equal(h.w.el('pdReadMedia').disabled,false,'new printer can query its own media');
  const current=h.w.el('pdReadMedia').onclick();assert.equal(pending.length,2);
  pending[0]({ok:true,profile:profile(100)});await old;
  assert.equal(h.w.el('pdPrint').disabled,true,'old completion must not unlock the current query');
  assert.doesNotMatch(h.w.el('pdMediaInfo').textContent,/100 dots/);
  pending[1]({ok:true,profile:profile(200)});await current;
  assert.equal(h.w.el('pdPrint').disabled,false);assert.match(h.w.el('pdMediaInfo').textContent,/200 dots/);
  assert.equal(h.w.settings.printerProfiles['Other Zebra'].length_dots,200);
 }finally{pending.forEach(resolve=>resolve({ok:false,error:'Closed'}));h.close();}
});

test('old media errors cannot replace the newly selected printer information',async()=>{
 const h=harness();let fail;
 try{
  h.w.zebra.listPrinters=async()=>['Zebra ZT411 (600 dpi)','Other Zebra'];
  h.w.zebra.printerMediaProfile=()=>new Promise((_resolve,reject)=>fail=reject);
  await h.w.openPrintDialog();await h.w.el('pdRefresh').onclick();
  const old=h.w.el('pdReadMedia').onclick();h.w.el('pdPrinter').value='Other Zebra';await h.w.el('pdPrinter').onchange();
  fail(Error('Old printer timed out'));await old;
  assert.doesNotMatch(h.w.el('pdMediaInfo').textContent,/Old printer timed out/);
 }finally{fail?.(Error('Closed'));h.close();}
});
test('late printer info never replaces the newly selected printer',async()=>{
 const h=harness();try{
  let resolveFirst;const first=new Promise(resolve=>resolveFirst=resolve);h.w.zebra.printerInfo=name=>name==='First'?first:Promise.resolve({ok:true,status:'Normal',jobs:0,driver:'Second driver',port:'Second port'});
  h.w.zebra.listPrinters=async()=>['First','Second'];
  h.w.getConnection=()=>({type:'printer',printer:'First'});
  const open=h.w.openPrintDialog();await new Promise(r=>setTimeout(r,0));const opt=h.w.document.createElement('option');opt.value='Second';h.w.el('pdPrinter').append(opt);
  h.w.el('pdPrinter').value='Second';await h.w.el('pdPrinter').onchange();
  resolveFirst({ok:true,status:'Normal',jobs:0,driver:'First driver',port:'First port'});await open;
  assert.equal(h.w.el('pdDriver').textContent,'Second driver');
 }finally{h.close();}
});
test('invalid network address falls back to Windows RAW queue without TCP send',async()=>{
 let tcp=0,spool=0;const r=runtime({queryPrinter:async()=>JSON.stringify({host:'999.1.1.1',port:9100}),sendNetwork:async()=>tcp++,sendWindowsPrinterByName:async()=>spool++});
 await r.print({template:base(),copies:1,connection:{type:'printer',printer:'Zebra'}});assert.equal(tcp,0);assert.equal(spool,1);
});
test('default printer display alias queries the real queue for details',async()=>{
 const handlers={},commands=[];
 require('../gui/print-ipc')({ipcMain:{handle:(name,fn)=>handlers[name]=fn},dialog:{},settings:()=>({}),printerNames:async()=>[],queryPrinter:async cmd=>{commands.push(cmd);return JSON.stringify({status:'Normal',driver:'Zebra',port:'ZT411',jobs:0})}});
 const info=await handlers['print-printer-info'](null,'Default (currently Zebra ZT411)');
 assert.equal(info.ok,true);assert.match(commands[0],/Get-Printer -Name 'Zebra ZT411'/);assert.doesNotMatch(commands[0],/Default \(currently/);
});
test('network send failure never resubmits the same possibly received job via Windows spooler',async()=>{
  let tcp=0,spool=0;const r=runtime({queryPrinter:async()=>JSON.stringify({host:'192.0.2.1',port:9100}),sendNetwork:async()=>{tcp++;throw Error('timeout after submission');},sendWindowsPrinterByName:async()=>{spool++;}});
  await assert.rejects(r.print({template:base(),copies:1,connection:{type:'printer',printer:'Zebra'}}),/timeout after submission/);assert.equal(tcp,1);assert.equal(spool,0);
});
test('USB printer discovery selects exactly one Windows RAW submission',async()=>{
  let tcp=0,spool=0;const r=runtime({queryPrinter:async()=>JSON.stringify({host:null}),sendNetwork:async()=>{tcp++;},sendWindowsPrinterByName:async()=>{spool++;}});const result=await r.print({template:base(),copies:1,connection:{type:'printer',printer:'Zebra'}});assert.equal(result.count,1);assert.equal(tcp,0);assert.equal(spool,1);
});
test('disabled stale page gaps and margins do not offset the single-label image',async()=>{
  const t=base();t.page={enabled:false,width_mm:74.93,height_mm:53.34,rows:1,columns:1,top_mm:1.778,bottom_mm:17.78,left_mm:17.78,right_mm:17.78,gap_x_mm:76.2};const h=harness(t);
  try{const graphic=await h.w.rasterizePrintGraphic(t,{}, {text:'graphic'},[0]);const job=preparePrintJob({template:graphic,copies:1});assert.equal(job.labels,1);assert.equal(graphic.elements[0].width_mm,74.93);assert.equal(graphic.elements[0].height_mm,53.34);assert.match(job.zpl.toString(),/\^FO0,0\^GFA,/);}finally{h.close();}
});
test('database fields referenced through an expression preserve the selected record order',async()=>{
  const t=base();t.elements[0].text='{{alias}}';t.data_sources.alias={type:'expression',value:'value: {{Text1}}'};const h=harness(t);
  try{await h.w.openPrintDialog();assert.equal(h.w.el('pdUseRecords').checked,false);h.w.el('pdUseRecords').checked=true;h.w.el('pdRange').value='2,1';h.w.el('pdSave').checked=false;h.w.el('pdForm').dispatchEvent(new h.w.Event('submit',{cancelable:true}));await new Promise(r=>setTimeout(r,30));assert.deepEqual(preparePrintJob(h.sent[0]).dataList.map(r=>r.alias),['value: 3','value: 2']);}finally{h.close();}
});
test('a second print request while sending cannot submit a duplicate job',async()=>{
  let submits=0,release;const sending=new Promise(r=>release=r);const r=runtime({sendNetwork:async()=>{submits++;await sending;}}),p={template:base(),copies:1,connection:{type:'ip',ip:'127.0.0.1'}};
  const first=r.print(p);await assert.rejects(r.print(p),/already being sent/);assert.equal(submits,1);release();assert.equal((await first).count,1);
});
test('graphic record previews stay matched when generated and printed in separate steps with date/time fields',()=>{
  const t=base();t.elements[0].text='{{clock}}';t.data_sources.clock={type:'time',format:'HH:mm:ss'};const payload={template:t,copies:1,connection:{type:'ip',ip:'127.0.0.1'},now:Date.UTC(2026,9,9,8,10,11)};
  const preview=preparePrintJob(payload),recordTemplates=preview.dataList.map(data=>({data,template:{...t,elements:[{...t.elements[0],text:data.clock}]}}));
  const print=preparePrintJob({...payload,recordTemplates});assert.deepEqual(print.dataList.map(row=>row.clock),preview.dataList.map(row=>row.clock));assert.ok(print.zpl.toString().includes('^FD'+preview.dataList[0].clock+'^FS'));
  assert.throws(()=>preparePrintJob({...payload,now:'invalid'}),/valid timestamp/);
});
test('measured 27.5 x 53 mm pitch excludes gaps and fits all artwork inside 25 x 51.5 mm',async()=>{
  const t=base();t.print_media={width_mm:25,height_mm:51.5,gap_x_mm:2.5,gap_y_mm:1.5};const h=harness(t);
  try{const graphic=await h.w.rasterizePrintGraphic(t,{}, {text:'graphic'},[0]);const image=graphic.elements[0];assert.equal(graphic.width_mm,25);assert.equal(graphic.height_mm,51.5);assert.ok(image.x_mm>=0&&image.y_mm>=0);assert.ok(image.x_mm+image.width_mm<=25.00001);assert.ok(image.y_mm+image.height_mm<=51.50001);assert.ok(Math.abs(image.width_mm/image.height_mm-t.width_mm/t.height_mm)<1e-8);
    const job=preparePrintJob({template:graphic,copies:1});assert.equal(job.count,1);assert.match(job.zpl.toString(),new RegExp('\\^PW'+mmToDots(25,600)+'\\b'));assert.ok(!job.zpl.toString().includes('^LL'));
    const prepared=preparePrintJob({template:base(),connection:{type:'printer',printer:'Zebra ZT411 (600 dpi)'}},{printerMedia:{'Zebra ZT411 (600 dpi)':t.print_media}});assert.equal(prepared.template.print_media.width_mm,25);
  }finally{h.close();}
});

test('corrected measured stock fills 72 x 51.5 mm without duplicate labels or blank borders',async()=>{
 const t=base();t.stock={liner_left_mm:1.27,liner_right_mm:1.27};t.print_media={width_mm:72,height_mm:51.5,gap_x_mm:2.5,gap_y_mm:1.5,pitch_width_mm:74.5,pitch_height_mm:53,fit:'fill'};const h=harness(t);
 try{const graphic=await h.w.rasterizePrintGraphic(t,{}, {text:'graphic'},[0]);const image=graphic.elements[0];assert.equal(image.x_mm,0);assert.equal(image.y_mm,0);assert.ok(Math.abs(image.width_mm-72)<1e-8);assert.equal(image.height_mm,51.5);assert.equal(graphic.width_mm,72);assert.equal(graphic.height_mm,51.5);const job=preparePrintJob({template:graphic,copies:1});assert.equal(job.count,1);assert.equal(job.labels,1);assert.match(job.zpl.toString(),new RegExp('\\^PW'+mmToDots(72,600)+'\\b'));assert.ok(!job.zpl.toString().includes('^LL'));assert.equal((job.zpl.toString().match(/\^XA/g)||[]).length,1);
 }finally{h.close();}
});

test('withdrawn measurement cannot return through stale settings or document print media',()=>{const {correctSettings}=require('../lib/measured-media');const printer='Zebra ZT411 (600 dpi)',old={width_mm:25,height_mm:51.5,pitch_width_mm:27.5,pitch_height_mm:53,fit:'contain'};const s=correctSettings({printerMedia:{[printer]:old}});assert.equal(s.printerMedia[printer].width_mm,72);assert.equal(s.printerMedia[printer].fit,'fill');assert.equal(correctSettings({...s,printerMedia:{[printer]:old}}).printerMedia[printer].width_mm,72);const t=base();t.print_media=old;assert.equal(preparePrintJob({template:t,connection:{type:'printer',printer}},s).template.print_media.width_mm,72);assert.equal(correctSettings({printerMedia:{Other:old}}).printerMedia.Other.width_mm,25);});

test('gap and mark media retain sensor length; continuous media defines format height',()=>{for(const media_tracking of ['Y','M','N']){const t=base();t.height_mm=51.5;t.media_tracking=media_tracking;const zpl=preparePrintJob({template:t,copies:1}).zpl.toString();const length='^LL'+mmToDots(51.5,600)+',N';assert.equal(zpl.includes(length),media_tracking==='N');assert.ok(zpl.includes('^MN'+media_tracking));if(media_tracking==='N')assert.ok(zpl.indexOf(length)<zpl.indexOf('^FS'));assert.ok(!/\^LL\d+,Y/.test(zpl));assert.equal((zpl.match(/\^XA/g)||[]).length,1);}});

test('ZT411 24 dots per millimeter fills the measured dimensions exactly',()=>{const t=base();t.width_mm=72;t.height_mm=51.5;const job=preparePrintJob({template:t,copies:1,connection:{type:'printer',printer:'Zebra ZT411 (600 dpi)'}});assert.equal(job.template.dpi,609.6);assert.match(job.zpl.toString(),/\^PW1728\b/);assert.ok(!job.zpl.toString().includes('^LL'));assert.equal(job.count,1);assert.equal(geometry.printerDpi('Other 600 dpi'),600);});

test('tear-off returns media before printing without adding a label format',()=>{const t=base();const z=preparePrintJob({template:t,copies:1}).zpl.toString();assert.ok(z.includes('~JSB'));assert.ok(z.indexOf('~JSB')<z.search(/\^(?:FO|FT)/));assert.equal((z.match(/\^XA/g)||[]).length,1);assert.equal((z.match(/\^PQ1\b/g)||[]).length,1);t.print_mode='P';const unsupported=preparePrintJob({template:t,copies:1}).zpl.toString();assert.ok(unsupported.includes('^MMT'),'unconfirmed Peel-off falls back to Tear-off');assert.ok(unsupported.includes('~JSB'));});
test('print output falls back to Tear-off for an unconfirmed legacy mode and keeps confirmed media modes',()=>{
  const template=base();template.print_mode='C';const connection={type:'ip',ip:'192.0.2.10',port:9100};
  const unsupported=preparePrintJob({template,copies:1,connection},{});
  assert.equal(template.print_mode,'C','the saved document value is not rewritten');
  assert.equal(unsupported.template.print_mode,'T');
  assert.match(unsupported.zpl.toString(),/\^MMT/);
  assert.doesNotMatch(unsupported.zpl.toString(),/\^MMC/);
  const profileKey='ip:192.0.2.10:9100',settings={printerProfiles:{[profileKey]:{source:'printer',dots_per_mm:8,length_dots:400,label_height_mm:50,tracking:'gap/notch',capabilities:{mediaModes:['T','C']}}}};
  const confirmed=preparePrintJob({template,copies:1,connection},settings);
  assert.equal(confirmed.template.print_mode,'C');
  assert.match(confirmed.zpl.toString(),/\^MMC/);
});

test('print footer can wrap action buttons without clipping labels',()=>{
 const h=harness();try{const footer=h.w.el('printDialog').querySelector('footer');assert.equal(h.w.getComputedStyle(footer).flexWrap,'wrap');for(const button of footer.querySelectorAll('button'))assert.equal(h.w.getComputedStyle(button).flexShrink,'0');}finally{h.close();}
});

test('printed border sits inside the label edge so top, left and bottom are not clipped',()=>{
 const t={name:'Border',width_mm:75,height_mm:53,dpi:203,margin_mm:{left:0,right:0,top:0,bottom:0},print_border:true,border_width_mm:.3,elements:[]};
 const inset=mmToDots(geometry.printBorderInsetMm(t),203);
 assert.ok(inset>0,'default inset is applied');
 const zpl=renderLabelBody(t,{},{});
 const m=zpl.match(/\^FO(\d+),(\d+)\^GB(\d+),(\d+),/);
 assert.ok(m,'border box emitted');
 assert.equal(Number(m[1]),inset);assert.equal(Number(m[2]),inset);
 assert.equal(Number(m[3]),mmToDots(75,203)-2*inset);assert.equal(Number(m[4]),mmToDots(53,203)-2*inset);
 const edge=renderLabelBody({...t,print_border_inset_mm:0},{},{});
 assert.match(edge,/\^FO0,0\^GB/,'inset 0 keeps the old edge-to-edge border');
 assert.equal(geometry.printBorderInsetMm({width_mm:4,height_mm:4,print_border_inset_mm:5}),1,'inset is limited to a quarter of the label');
});

test('print preview and PDF show the designed sheet and do not apply printer offsets or calibration scale',()=>{
 const source=fs.readFileSync(require.resolve('../gui/print-dialog'),'utf8');
 assert.match(source,/async function buildPreviewPage\(job,index,sizeFor,showStockGuides=false,applyPrinterAdjustments=false\)/);
 assert.match(source,/translate\(\$\{applyPrinterAdjustments\?job\.offsetX\|\|0:0\} \$\{applyPrinterAdjustments\?job\.offsetY\|\|0:0\}\) scale\(\$\{applyPrinterAdjustments\?/);
 assert.doesNotMatch(source,/translate\(\$\{job\.offsetX\|\|0\} \$\{job\.offsetY\|\|0\}\)/,'offsets must not be applied unconditionally');
 assert.match(source,/job=previewJob,index=pageIndex;[^\n]+buildPreviewPage\(job,index,[^\n]+\},true,!!job\.registration\)/,'only an active photo alignment is drawn in the on-screen preview');
 const pdf=source.slice(source.indexOf("q('Pdf').onclick"));
 assert.match(pdf,/buildPreviewPage\(full,index,\(w,h\)=>\(\{width:w\+'mm',height:h\+'mm'\}\)\)/,'PDF pages are built without printer adjustments');
 // The job still reports the offsets the printer will use (1.17 mm for a saved 1.2 mm vertical offset), so the shift is real but not drawn.
 const job=preparePrintJob({template:{...base(),elements:[{type:'text',x_mm:5,y_mm:5,height_mm:4,text:'A'}]},connection:{type:'printer',printer:'Zebra ZT411 (600 dpi)'},copies:1,data:{}},{printerVerticalOffsets:{'Zebra ZT411 (600 dpi)':1.2}});
 assert.ok(job.offsetY>1&&job.offsetY<1.3);
});

test('System Settings show and save a zero vertical offset when none is stored, so saving settings never shifts printing down 1.2 mm',()=>{
 const source=fs.readFileSync(require.resolve('../gui/renderer'),'utf8');
 assert.match(source,/settings\.printerVerticalOffsets\?\.\[key\] \?\? 0, settings\.unit/);
 assert.match(source,/settings\?\.printerVerticalOffsets\?\.\[key\]\?\?0,/);
 assert.doesNotMatch(source,/printerVerticalOffsets\?\.\[key\] ?\?\? ?1\.2/);
 assert.equal(geometry.printerLabelTopMm({type:'printer',printer:'P'},{}),0);
});

test('a layout taller than the paper explains which side is short, in the user unit, and does not mention a missing button',()=>{
  const {renderLabelBody}=require('../lib/zpl');
  const template=unit=>({name:'t',unit,dpi:609.6,width_mm:65.94,height_mm:49.6,margin_mm:{top:0,bottom:0,left:0,right:0},elements:[],page:{enabled:true,manual_template:true,rows:2,columns:1,width_mm:70,height_mm:49.6,left_mm:2.032,right_mm:2.032,top_mm:0,bottom_mm:0,gap_x_mm:0,gap_y_mm:2.032}});
  assert.throws(()=>renderLabelBody(template('in'),[{}]),/height: 2 row\(s\)/);
  assert.throws(()=>renderLabelBody(template('in'),[{}]),/need 3\.986 in but the paper is 1\.953 in/);
  assert.throws(()=>renderLabelBody(template('mm'),[{}]),/need 101\.23 mm but the paper is 49\.6 mm/);
  assert.throws(()=>renderLabelBody(template('in'),[{}]),error=>!/Fit template size/.test(error.message)&&!/width:/.test(error.message),'only the side that is too small is named');
});
