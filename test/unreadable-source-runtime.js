'use strict';
// A data source whose value cannot be read: Properties says why, asks before it closes, and keeps the data source and every other change.
// Run: NODE_OPTIONS=--require=./test/helpers/isolated-electron.cjs electron test/unreadable-source-runtime.js
const {app,ipcMain}=require('electron'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
app.setPath('appData',fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-unreadable-')));
const folder=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-unreadable-files-')).replace(/\\/g,'/'),good=folder+'/good.txt',missing=folder+'/missing.txt';fs.writeFileSync(good,'FROM-FILE');
// The answer can be held back like that of a slow network drive. An export writes nothing and opens no file dialog.
let written='',refusal='';const held={ms:0},saved=[],handle=ipcMain.handle.bind(ipcMain),own={
  'choose-image-export':async()=>({token:'test'}),
  'save-png':async(_event,file)=>{saved.push('png '+file.defaultName);return {ok:true,path:'test.png'};},
  'save-file':async(_event,file)=>{saved.push('file '+file.defaultName);written=file.content;return refusal?{canceled:true,error:refusal}:{canceled:false,path:'test.svg'};},
};
ipcMain.handle=(channel,listener)=>handle(channel,own[channel]||(channel==='prepare-source-inputs'?async(...args)=>{const answer=await listener(...args);if(held.ms)await new Promise(done=>setTimeout(done,held.ms));return answer;}:listener));
const timer=setTimeout(()=>{console.error('Unreadable source runtime timed out');app.exit(1);},170000);
const failures=[],check=(name,actual,expected)=>{try{if(expected instanceof RegExp)assert.match(String(actual),expected);else assert.deepEqual(actual,expected);}catch(error){failures.push(name+'\n    '+error.message.split('\n').slice(0,14).join('\n    '));}};
let started=false;
app.on('browser-window-created',(_event,win)=>{win.webContents.setBackgroundThrottling(false);win.webContents.on('did-finish-load',async()=>{try{
  const run=code=>win.webContents.executeJavaScript(code),pause=ms=>new Promise(done=>setTimeout(done,ms));
  if(started||!await run("typeof appInitializing!=='undefined'"))return;started=true;
  win.setSize(1280,800);
  const until=async(code,ms=4000)=>{for(const end=Date.now()+ms;Date.now()<end;){if(await run(code))return true;await pause(20);}return false;};
  // A real mouse click on what is seen at that place, and real keys.
  const click=async code=>{const at=await run(`(()=>{const node=${code};if(!node)return null;const r=node.getBoundingClientRect(),x=Math.round(r.left+r.width/2),y=Math.round(r.top+r.height/2);return r.width&&node.contains(document.elementFromPoint(x,y))?{x,y}:null;})()`);if(!at)return false;for(const type of ['mouseMove','mouseDown','mouseUp'])win.webContents.sendInputEvent({type,...at,...(type==='mouseMove'?{}:{button:'left',clickCount:1})});await pause(30);return true;};
  const key=async(keyCode,modifiers=[])=>{win.webContents.sendInputEvent({type:'keyDown',keyCode,modifiers});if(keyCode==='Enter')win.webContents.sendInputEvent({type:'char',keyCode:'\r',modifiers});win.webContents.sendInputEvent({type:'keyUp',keyCode,modifiers});await pause(30);};
  const type=async text=>{for(const letter of text){win.webContents.sendInputEvent({type:'char',keyCode:letter});await pause(45);}};
  await run(`(async()=>{while(appInitializing)await new Promise(done=>setTimeout(done,30));hideProjectHome();autoSaveEnabled=false;
    const p=document.getElementById('objectProperties');
    window.T={p,
      text:(n,more={})=>({type:'text',label:'Text '+n,text:'OLD'+n,x_mm:3,y_mm:3+9*(n-1),font:'0',height_mm:4.5,width_mm:4.5,...more}),
      label(elements,edit,extra={}){for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();current={file:'unreadable.json',editable:true};rawTemplate=null;undoStack=[];redoStack=[];editHistoryFile=null;editorSel=null;editorSelection.clear();
        editing=SourceModel.migrate({name:'Unreadable',width_mm:80,height_mm:40,dpi:203,elements,...extra});edit?.(editing,i=>editing.sourceDefinitions[editing.elements[i].dataSourceRefs[0]]);refreshEditorUI();drawEditorCanvas();},
      page(name,i=0){[...p.querySelectorAll('nav button')].find(b=>b.dataset.propertyPage===name&&b.dataset.objectIndex===String(i)).click();},
      set(name,value){const input=p.querySelector('[name="'+name+'"]');if(!input)throw Error('No field '+name);input.value=value;input.dispatchEvent(new Event(input.tagName==='SELECT'?'change':'input',{bubbles:true}));},
      bind(path,i=0){if(!p.open)openObjectProperties(i);T.page('Data Sources',i);p.querySelector('.ose-list button').click();if(p.querySelector('[name="source.kind"]').value!=='file')T.set('source.kind','file');T.set('source.path',path);},
      source(i=0){const source=editing.sourceDefinitions[editing.elements[i].dataSourceRefs[0]];return source.kind+' '+String(source.config.path??source.config.value??'').replace(${JSON.stringify(folder+'/')},'');},
      // What the window says under its pages, when the user can see it.
      said(){const strip=p.querySelector('.op-source-problem');if(!strip?.textContent)return '';const r=strip.getBoundingClientRect(),b=p.getBoundingClientRect();return r.height>0&&r.bottom<=b.bottom+1&&strip.contains(document.elementFromPoint(r.left+20,r.top+r.height/2))?strip.textContent:'(not visible) '+strip.textContent;},
      asked:()=>document.querySelector('dialog.source-problem-dialog[open]'),
      answer:text=>[...(T.asked()?.querySelectorAll('button')||[])].find(b=>b.textContent.includes(text)),
      close:()=>[...p.querySelectorAll('header button')].find(b=>b.getAttribute('aria-label')==='Close window'),
      // The marks of the design view: object and reason.
      marks:()=>[...document.querySelectorAll('#previewFrame .source-problem-badge')].map(badge=>{const group=badge.closest('[data-editor-overlay]');return group.dataset.editorOverlay+' '+group.querySelector('.hit > title')?.textContent;}),
      drawn:i=>document.querySelector('#previewFrame [data-label-element="'+i+'"]')?.textContent??'',
    };})()`);
  const FILE=JSON.stringify(missing),GOOD=JSON.stringify(good),notFound=/^File not found: .*missing\.txt/;
  const closed=()=>until('!T.p.open'),asked=()=>until('!!T.asked()',3000);

  // 1. A file that is not there.
  await run(`T.label([T.text(1),T.text(2)]);T.bind(${FILE})`);
  check('the window says why the value cannot be read',await until('!!T.said()')&&await run('T.said()'),notFound);await pause(500);
  check('and it stays there',await run('[T.said().replace(/missing\\.txt[^]*/,"missing.txt"),T.p.querySelector(".op-error").textContent]'),['File not found: '+missing.replace(/\//g,'\\'),'']);
  check('a click on the visible close button',await click('T.close()'),true);
  check('asks first',[await asked(),await run('T.p.open')],[true,true]);
  check('with the object and the reason',await run('T.asked()?.textContent'),/The value of "Text 1" cannot be used.*File not found: .*missing\.txt.*The data source is kept/s);
  await key('Enter');await pause(150);
  check('Enter goes back to the data source',await run('[!!T.asked(),T.p.open,T.p.querySelector(\'[name="source.path"]\')?.value,document.activeElement?.name]'),[false,true,missing,'source.path']);
  await run(`T.bind(${GOOD})`);check('the message goes away with the problem',await until('!T.said()'),true);
  await click('T.close()');check('a value that can be read closes without a question',[await closed(),await run('[!!T.asked(),T.source(),editing.elements[0].text]')],[true,[false,'file good.txt','FROM-FILE']]);
  await run('undo()');check('one Undo brings the first value back',await run('[T.source(),editing.elements[0].text,undoStack.length]'),['embedded OLD1','OLD1',0]);

  // 2. Close anyway: the data source stays, the design view shows it, printing refuses.
  await run(`T.label([T.text(1),T.text(2)]);T.bind(${FILE})`);await until('!!T.said()');await click('T.close()');await asked();
  check('Close anyway',[await click('T.answer("Close anyway")'),await closed(),await run('T.source()')],[true,true,'file missing.txt']);
  check('the object is marked with the reason, the other is not',await until('T.marks().length>0')&&await run('T.marks()'),/^0 File not found: .*missing\.txt/);
  check('marks',await run('T.marks().length'),1);
  check('printing refuses',await run(`window.zebra.preparePrintJob({template:editing,rows:[{}],copies:1,connection:{type:'printer',printer:'Microsoft Print to PDF'}}).then(result=>[result.ok,result.error])`),/^false,.*missing\.txt/s);
  await run('openObjectProperties(0,"Position")');check('the reason is there on every page',await until('!!T.said()')&&await run('T.said()'),notFound);
  await run('T.set("position.x","20")');await pause(200);await click('T.close()');
  check('other changes are kept and nothing is asked again',[await closed(),await run('[!!T.asked(),editing.elements[0].x_mm,T.source()]')],[true,[false,20,'file missing.txt']]);
  // An export would write the old text as if it were the value.
  await run('void exportTemplateSVG()');check('SVG export asks',[await asked(),await run('T.asked()?.textContent')].join(' '),/^true .*"Text 1".*Export anyway/s);
  await key('Escape');await pause(150);check('and writes nothing when the user goes back',saved,[]);
  await run('void exportTemplateSVG()');await asked();await click('T.answer("Export anyway")');await until('/exported/i.test(document.getElementById("editorStatus").textContent)');
  check('or the label without the mark of the design view',[saved.join(),/OLD1/.test(written),/source-problem|File not found/.test(written)],['file Unreadable.svg',true,false]);saved.length=0;
  await run('window.openImageExport();document.querySelector("#imageExportDialog form").requestSubmit()');check('image export asks',await asked(),true);
  await click('T.answer("Export anyway")');await until('!document.getElementById("imageExportDialog").open');check('and writes when the user wants it',saved,['png Unreadable.png']);saved.length=0;
  // The file comes back while the user is in another program.
  fs.writeFileSync(missing,'BACK-AGAIN');await run('window.dispatchEvent(new Event("focus"))');
  check('a repaired file is read again',[await until('T.marks().length===0'),await run('T.drawn(0)')],[true,'BACK-AGAIN']);fs.rmSync(missing);

  // 3. A slow file and impatient users.
  held.ms=700;
  for(const [name,end] of [['a click',()=>click('T.close()')],['Escape',()=>key('Escape')],['Escape twice',async()=>{await key('Escape');await key('Escape');}],['a click and Escape',async()=>{await click('T.close()');await key('Escape');}]]){
    await run(`T.label([T.text(1),T.text(2)]);T.bind(${GOOD})`);await end();
    check('closing at once with '+name+' keeps the new source',[await closed(),await run('[T.source(),undoStack.length]')],[true,['file good.txt',1]]);
  }
  held.ms=0;

  // 4. The tree of the window leads to another object: the question still names the right one.
  await run(`T.label([T.text(1),T.text(2)]);T.p.open||openObjectProperties(0);T.p.querySelector('[data-tree-view=all]').click();T.bind(${FILE})`);await until('!!T.said()');
  await run('T.page("Position",1)');await until('!T.said()');check('nothing is said about the healthy object',await run('T.said()'),'');
  await run('T.set("position.x","25")');await click('T.close()');await asked();check('the question names the first object',await run('T.asked()?.textContent'),/"Text 1"/);
  await click('T.answer("Go back and fix")');await pause(150);
  check('and leads to it',await run('[T.p.open,T.p.querySelector(\'[name="source.path"]\')?.value,editing.elements[1].x_mm]'),[true,missing,25]);
  await run('T.p.querySelector("[data-tree-view=single]").click()');

  // 5. One broken value does not take the changes of the other objects with it.
  const serial={kind:'serialization',method:'auto',step:1,digits:0,scope:'copy',interval:1,trackInterval:true,enabled:true};
  for(const [name,label] of [
    ['a missing file with a serial number',`T.label([T.text(1),T.text(2)],(doc,source)=>Object.assign(source(0),{kind:'file',config:{path:${FILE}},transforms:[${JSON.stringify(serial)}]}))`],
    ['a field of a deleted database',`T.label([T.text(1,{text:'{{Part}}'}),T.text(2)],null,{data_sources:{Part:{category:'Database Fields',type:'database-missing',column:'Part',missingReason:'The database connection was deleted.'}}})`],
  ]){
    await run(label);check(name+': only that object is marked',await until('T.marks().length>0')&&await run('T.marks().map(mark=>mark[0]).join()'),'0');
    await run('openObjectProperties(1,"Position")');await pause(150);await run('T.set("position.x","30")');await pause(200);check(name+': nothing is said about the healthy object',await run('T.said()'),'');
    await click('T.close()');check(name+': the change of the healthy object is kept',[await closed(),await run('[!!T.asked(),editing.elements[1].x_mm]')],[true,[false,30]]);
  }

  // 6. A barcode: the place stays empty instead of old bars, and its other changes are kept.
  await run(`(async()=>{const spec={bcid:'code128',text:'OLD-CODE',x_mm:.25,height_mm:10,show_text:true},bars=await window.zebra.barcodeEncode(spec);T.label([{type:'image',label:'Barcode 1',x_mm:5,y_mm:5,width_mm:bars.physical_width_mm||40,height_mm:bars.physical_height_mm||12,bitmap_width:bars.bitmap_width,bitmap_height:bars.bitmap_height,bitmap_hex:bars.bitmap_hex,barcode_spec:spec},T.text(2)]);T.bind(${FILE});})()`);
  check('a barcode says it too',await until('!!T.said()')&&await run('T.said()'),notFound);
  await run('T.page("Position")');await run('T.set("position.x","12")');await pause(200);await click('T.close()');await asked();await click('T.answer("Close anyway")');
  check('a barcode keeps both changes',[await closed(),await run('[T.source(),editing.elements[0].x_mm]')],[true,['file missing.txt',12]]);

  // 7. A change that cannot be saved is not thrown away in silence.
  await run('T.label([T.text(1),T.text(2)]);openObjectProperties(1);T.set("label","Text 1")');await pause(100);await click('T.close()');
  check('a name that is taken',[await asked(),await run('T.asked()?.textContent')].join(' '),/^true The last changes cannot be saved.*Text 1.*already in use/s);
  await click('T.answer("Go back and fix")');await pause(100);check('the window stays open',await run('T.p.open'),true);
  await click('T.close()');await asked();await click('T.answer("Close without saving")');check('or closes without the change',[await closed(),await run('editing.elements[1].label')],[true,'Text 2']);

  // 8. What is typed letter by letter is one step for Undo, back to the last value that could be used.
  await run('T.label([T.text(1),T.text(2)]);T.bind('+GOOD+')');await until('editing.elements[0].text==="FROM-FILE"');
  await run('(()=>{const input=T.p.querySelector(\'[name="source.path"]\');input.focus();input.select();})()');await type(missing.slice(-20));await pause(400);
  check('every letter is saved at once, as one step',await run('[T.source(),undoStack.length,getCloseState().dirty]'),['file '+missing.slice(-20),2,true]);
  await click('T.close()');await asked();await click('T.answer("Close anyway")');await closed();await run('undo()');
  check('Undo brings the file back that could be read',await run('[T.source(),undoStack.length]'),['file good.txt',1]);await run('undo()');check('and then the first value',await run('[T.source(),undoStack.length]'),['embedded OLD1',0]);
  await run('redo();redo()');check('Redo goes the same way',await run('T.source()'),'file '+missing.slice(-20));

  // 9. A value that comes late gets into the label without a second step for Undo.
  held.ms=700;await run('T.label([T.text(1),T.text(2)]);T.bind('+GOOD+')');
  check('the source is saved before its value is there',[await until('T.source()==="file good.txt"',650),await run('editing.elements[0].text')],[true,'OLD1']);
  check('and the value follows',[await until('editing.elements[0].text==="FROM-FILE"'),await run('undoStack.length')],[true,1]);held.ms=0;
  await click('T.close()');await closed();

  // 10. Changes of the label from outside do not take the source away.
  await run('T.label([T.text(1),T.text(2)]);T.bind('+FILE+')');await until('!!T.said()');
  await run('pushSnapshot();editing.elements.push({id:"new",type:"box",label:"Box 1",x_mm:50,y_mm:5,width_mm:10,height_mm:10,thickness_mm:.5});refreshEditorUI();touchEditor();drawEditorCanvas()');await pause(300);
  check('an object that is added',await run('[T.p.open,T.source(),editing.elements.length]'),[true,'file missing.txt',3]);
  check('the reason is still there',await until('!!T.said()')&&await run('T.said()'),notFound);await run('T.p.close()');

  // 11. The mark of the design view.
  await run('T.label([T.text(1),T.text(2)],(doc,source)=>Object.assign(source(0),{kind:"file",config:{path:'+FILE+'}}))');await until('T.marks().length>0');
  const frame='(()=>{const a=document.querySelector("#previewFrame .source-problem-badge rect").getBoundingClientRect(),b=document.querySelector("#previewFrame .hit[data-hit=\\"0\\"]").getBoundingClientRect();return Math.max(Math.abs(a.left-b.left),Math.abs(a.top-b.top),Math.abs(a.right-b.right),Math.abs(a.bottom-b.bottom))<3;})()';
  check('it is on the object',await run(frame),true);
  held.ms=300;await run('editing.elements[1].text="Another";editing.elements[1].sourceTextSnapshot=undefined;touchEditor();drawEditorCanvas()');const seen=[];for(let i=0;i<10;i++){seen.push(await run('T.marks().length'));await pause(40);}held.ms=0;
  check('it does not flicker while values are read again',seen.every(count=>count===1),true);
  await click('document.querySelector("#previewFrame .source-problem-badge circle").closest("g[data-editor-overlay]").querySelector(".hit")');
  check('a click on it goes to the text below, and it is out of the way while the user types',[await until('!!document.getElementById("canvasTextEditor")'),await run('getComputedStyle(document.querySelector("#previewFrame .source-problem-badge")).display')],[true,'none']);
  await key('Escape');await until('!document.getElementById("canvasTextEditor")');check('leaving the text without typing keeps the source',await run('T.source()'),'file missing.txt');
  await run('drawEditorCanvas();selectElement(0)');await pause(150);
  check('it stays under the handles of the selected object',await run('[editorSel,T.marks().length,(()=>{const group=document.querySelector("[data-editor-overlay=\\"0\\"]"),nodes=[...group.children];return nodes.findIndex(n=>n.matches(".source-problem-badge"))<nodes.findIndex(n=>n.matches(".sel"));})()]'),[0,1,true]);
  await run('editing.elements[0].x_mm=20;touchEditor();drawEditorCanvas()');check('it moves with the object',[await run(frame),await run('T.marks().length')],[true,1]);
  fs.writeFileSync(missing,'REPAIRED');await run('openObjectProperties(0,"Position")');check('opening Properties reads the file again',[await until('T.marks().length===0&&!T.said()'),await run('T.drawn(0)')],[true,'REPAIRED']);fs.rmSync(missing);await run('T.p.close()');

  // 12. Other values that cannot be used: they are kept and asked about in the same way.
  await run('T.label([T.text(1,{text:"ABC"}),T.text(2)]);openObjectProperties(0,"Data Sources");T.p.querySelector(".ose-list button").click();[...T.p.querySelectorAll(".ose-tabs button")].find(b=>b.textContent==="Data Type").click()');
  await run('(()=>{const kind=T.p.querySelector(".ose-fields select");kind.value="number";kind.dispatchEvent(new Event("change",{bubbles:true}));})()');
  check('a data type that does not fit says it',await until('!!T.said()')&&await run('T.said()'),/^The value is not a number/);
  await click('T.close()');await asked();await click('T.answer("Close anyway")');check('and is kept',[await closed(),await run('editing.sourceDefinitions[editing.elements[0].dataSourceRefs[0]].dataType.kind')],[true,'number']);
  await run('(async()=>{const spec={bcid:"ean13",text:"5901234123457",x_mm:.33,height_mm:15,show_text:true},bars=await window.zebra.barcodeEncode(spec);T.label([{type:"image",label:"Barcode 1",x_mm:5,y_mm:5,width_mm:40,height_mm:20,bitmap_width:bars.bitmap_width,bitmap_height:bars.bitmap_height,bitmap_hex:bars.bitmap_hex,barcode_spec:spec},T.text(2)]);openObjectProperties(0,"Data Sources");T.p.querySelector(".ose-list button").click();T.set("source.value","ABC");})()');
  check('a barcode that cannot hold the value says it',await until('!!T.said()')&&await run('T.said()'),/EAN-13/);
  await click('T.close()');await asked();await click('T.answer("Close anyway")');check('and keeps it',[await closed(),await run('T.source()'),await run('T.marks().length')],[true,'embedded ABC',1]);
  await run('T.label([T.text(1),T.text(2)],(doc,source)=>{Object.assign(source(1),{kind:"global",name:"Where",config:{key:"NoSuchField"}});doc.elements[0].print_when={mode:"source",sourceId:doc.elements[1].dataSourceRefs[0],operator:"not-empty"};})');
  check('Print when with a source that cannot be read',await until('T.marks().length===2')&&await run('T.marks().join(" / ")'),/^0 Print when: This PC has no global field "NoSuchField".* \/ 1 This PC has no global field/);
  await run('openObjectProperties(0,"Position")');check('is said in Properties',await until('!!T.said()')&&await run('T.said()'),/^Print when: This PC has no global field/);await click('T.close()');check('and not asked about when it was so before',[await closed(),await run('!!T.asked()')],[true,false]);

  // 13. Two objects that had the same name before do not stop a change.
  await run('T.label([T.text(1,{label:"Price"}),T.text(2,{label:"Price"})]);openObjectProperties(0,"Position");T.set("position.x","33")');await pause(150);await click('T.close()');
  check('a double name that was there before',[await closed(),await run('[!!T.asked(),editing.elements[0].x_mm]')],[true,[false,33]]);

  // 14. The print window says it in the same words.
  await run('T.label([T.text(1),T.text(2)],(doc,source)=>Object.assign(source(0),{kind:"file",config:{path:'+FILE+'}}));void openPrintDialog()');await until('document.getElementById("pdPreview")?.closest("dialog").open');
  await run('document.getElementById("pdPreview").onclick()');check('the print window',await until('/File not found/.test(document.getElementById("pdMessage").textContent)')&&await run('document.getElementById("pdMessage").textContent'),notFound);

  // 15. The print window that is opened over Properties has the source that was chosen a moment ago.
  await run('document.getElementById("pdPreview").closest("dialog").close();T.label([T.text(1),T.text(2)]);T.bind('+GOOD+');void openPrintDialog()');await until('document.getElementById("pdPreview").closest("dialog").open');
  check('printing over Properties',await until('printPreviewSource().sourceDefinitions[printPreviewSource().elements[0].dataSourceRefs[0]].kind==="file"',1500),true);
  await run('document.getElementById("pdPreview").closest("dialog").close()');await click('T.close()');await closed();

  // 16. A slow value of another object: the window waits for it only when a value was changed, takes no more letters then, and the next object keeps its window.
  const slow='T.label([T.text(1),T.text(2),T.text(3)],(doc,source)=>Object.assign(source(0),{kind:"file",config:{path:'+GOOD+'}}));openObjectProperties(1);T.page("Data Sources",1);T.p.querySelector(".ose-list button").click();';held.ms=2500;
  const quick=async end=>{const at=Date.now();await click('T.close()');return [await closed(),Date.now()-at<1500];};
  await run(slow);check('nothing was changed',await quick(),[true,true]);
  await run(slow+'T.page("Position",1);T.set("position.x","21")');check('no value was changed',[...await quick(),await run('editing.elements[1].x_mm')],[true,true,21]);
  await run(slow+'T.set("source.value","NEW")');await key('Escape');check('it says why it waits',await until('/^Reading the data source/.test(T.said())'),true);
  for(const letter of 'abc')win.webContents.sendInputEvent({type:'char',keyCode:letter});await run('void openObjectProperties(2)');
  check('what is typed while it waits goes nowhere',await run('T.p.querySelector("[name=source\\\\.value]")?.value'),'NEW');
  check('the next object opens after it',[await until('T.p.open&&T.p.querySelector("nav button[aria-selected=true]")?.dataset.objectRoot==="2"',6000),await run('editing.elements[1].text')],[true,'NEW']);
  await pause(400);check('and stays open',await run('T.p.open'),true);held.ms=0;await click('T.close()');await closed();

  // 17. The title follows the object, and the question goes when its label is replaced.
  await run('T.label([T.text(1),{type:"box",label:"Frame",x_mm:40,y_mm:3,width_mm:10,height_mm:8,thickness_mm:.3}]);openObjectProperties(0);openObjectProperties(1)');
  check('the title follows the object',await run('T.p.querySelector("header strong").textContent'),'Shape Properties');await click('T.close()');await closed();
  await run('T.label([T.text(1),T.text(2)]);T.bind('+FILE+')');await click('T.close()');check('the question is open',await asked(),true);
  await run('editing=SourceModel.migrate({name:"Other",width_mm:80,height_mm:40,dpi:203,elements:[T.text(5)]});refreshEditorUI();document.dispatchEvent(new Event("editor-selection-changed"))');
  check('and closes with its label',[await until('!T.asked()'),await run('editing.elements[0].text')],[true,'OLD5']);await run('T.p.close()');

  // 18. A label of the old format that lost the connection of one field: only that object has no value, and an export asks.
  await run('T.label([T.text(1)]);editing={name:"Old",width_mm:80,height_mm:40,dpi:203,elements:[T.text(1,{text:"{{Part}}"}),T.text(2,{text:"{{Price}}"})],data_sources:{Part:{type:"database-missing",missingReason:"The database connection was deleted."},Price:{type:"table",connectionId:"c2",row:"auto",column:"Price",rows:[{Price:"12.50"}]}}};touchEditor();refreshEditorUI();drawEditorCanvas()');
  check('an old label marks the lost field only',[await until('T.marks().length===1'),await run('T.marks()'),await run('T.drawn(1)')],[true,['0 Data source Part: The database connection was deleted.'],'12.50']);
  await run('void exportTemplateSVG()');check('and its export asks',await asked(),true);await click('T.answer("Go back")');

  // 19. A barcode of the Insert menu says it too, with the cross that it always had.
  await run('T.label([{type:"ean13",label:"EAN 1",text:"5901234123457",x_mm:5,y_mm:5,bar_height_mm:10,module_width_mm:.33}]);openObjectProperties(0);T.page("Data Sources");T.p.querySelector(".ose-list button").click();T.set("source.value","ABCD")');
  check('an EAN-13 of the Insert menu',await until('!!T.said()')&&await run('T.said()'),/^EAN-13 takes digits only/);await click('T.close()');check('asks',await asked(),true);await click('T.answer("Close anyway")');await closed();
  check('has one cross',await run('[document.querySelectorAll("#previewFrame [data-barcode-error]").length>0,T.marks().length]'),[true,0]);
  await run('T.label([{type:"rfid",label:"RFID 1",text:"AB",x_mm:5,y_mm:5,width_mm:10,height_mm:10,rfid:{action:"write",scheme:"Hexadecimal",location:"user",start_block:0}}]);openObjectProperties(0);T.page("RFID");const place=[...T.p.querySelectorAll("main select")].find(list=>[...list.options].some(option=>option.value==="epc"));place.value="epc";place.dispatchEvent(new Event("change",{bubbles:true}))');
  await click('T.close()');check('a setting that takes the value away is asked about as well',await asked()&&await run('T.asked().textContent'),/RFID 1.*16-bit blocks/s);await click('T.answer("Close anyway")');await closed();

  // 20. An export that Windows refuses says so, and a list that nobody filled in has its first choice, as in the design view.
  const status='document.getElementById("editorStatus").textContent';refusal="EPERM: operation not permitted, open 'C:\\label.svg'";await run('T.label([T.text(1)])');
  for(const name of ['exportTemplateSVG','exportTemplate']){await run('setEditorStatus("ok","");void '+name+'()');check(name+' says why it failed',await until('/Windows does not allow Q-Label to use this file: C:.label\\.svg/.test('+status+')'),true);}refusal='';
  await run('T.label([T.text(1),T.text(2,{text:"{{size}}"})],null,{field_meta:{size:{options:["Small","Large"]}}});window.pictured=null;window.kept=LabelPreview.rasterizeDesignSheetCanvas;LabelPreview.rasterizeDesignSheetCanvas=(template,data,...rest)=>{pictured=ObjectData.resolve(template.elements[1],data);return kept(template,data,...rest);};true');
  written='';await run('exportTemplateSVG()');check('the list in the design view and in the SVG',[await run('T.drawn(1)'),/Small/.test(written)],['Small',true]);
  await run('openImageExport();document.querySelector("#imageExportDialog form").requestSubmit()');check('and in the picture',[await until('pictured!==null'),await run('pictured')],[true,'Small']);await until('!document.getElementById("imageExportDialog").open');

  // 21. The question of the program comes over Properties while it waits for a value: both stay, and the program can be closed after it.
  held.ms=1500;await run('T.label([T.text(1),T.text(2)]);T.bind('+GOOD+')');await click('T.close()');await pause(100);win.close();
  const question='document.querySelector("[data-close-save]")';check('the question of the program',await until('!!'+question),true);await until('T.source()==="file good.txt"&&editing.elements[0].text==="FROM-FILE"');await pause(500);
  check('stays open over Properties',await run('[T.p.open,!!'+question+',closePromptOpen]'),[true,true,true]);held.ms=0;
  await click('document.querySelector("[data-close-cancel]")');await run('window.choice="";void showUnsavedClosePrompt({closeWindow:false}).then(choice=>{window.choice=choice;});T.p.close()');
  check('and it does not stay open for ever when something else closes it',[await until('window.choice==="cancel"',1000),await run('closePromptOpen')],[true,false]);await run('closePromptOpen=false;document.querySelectorAll("dialog[open]").forEach(dialog=>dialog.close())');

  // 22. A server that does not answer: ten seconds in all, not again for the label as it was before. The clock of the page runs five times faster here.
  held.ms=40000;await run('window.clock=Date.now;(()=>{const start=clock();Date.now=()=>start+(clock()-start)*5;})();T.label([T.text(1),T.text(2)],(doc,source)=>Object.assign(source(0),{kind:"file",config:{path:'+GOOD+'}}));openObjectProperties(0);T.page("Data Sources");T.p.querySelector(".ose-list button").click();T.set("source.path",'+FILE+')');
  const from=Date.now();await click('T.close()');check('a new source that gives no answer is asked about',await until('!!T.asked()',6000)&&await run('T.asked().textContent'),/"Text 1".*Q-Label is still reading this value/s);
  check('after ten seconds',(Date.now()-from)<3200,true);held.ms=0;await run('Date.now=clock;true');await click('T.answer("Close anyway")');await closed();

  // 23. An old label whose objects have no ids yet: what it had before is not asked about.
  await run('T.label([T.text(1)]);editing={name:"Old",width_mm:80,height_mm:40,dpi:203,elements:[T.text(1,{text:"{{Part}}"}),T.text(2)],data_sources:{Part:{type:"database-missing",missingReason:"The database connection was deleted."}}};touchEditor();refreshEditorUI();drawEditorCanvas();openObjectProperties(1);T.page("Data Sources",1);T.p.querySelector(".ose-list button").click();T.set("source.value","NEW")');
  await click('T.close()');check('an old problem of another object',[await closed(),await run('[!!T.asked(),editing.elements[1].text]')],[true,[false,'NEW']]);await run('T.answer("Close anyway")?.click()');

  // 24. A value that is late or missing leaves the last one on the label, not the text from the time before.
  const last=async(name,text)=>{
    await until(text+'==="FROM-FILE"');held.ms=900;await run('T.set("source.path",'+FILE+')');check(name+': while it is late',[await until('T.source()==="file missing.txt"'),await run(text)],[true,'FROM-FILE']);
    held.ms=0;await until('!!T.said()');check(name+': and when it is missing',await run(text),'FROM-FILE');await run('T.p.close()');
  };
  await run('T.label([T.text(1),T.text(2)]);T.bind('+GOOD+')');await last('a text','editing.elements[0].text');
  await run('(async()=>{const spec={bcid:"code128",text:"OLD-CODE",x_mm:.25,height_mm:10,show_text:true},bars=await window.zebra.barcodeEncode(spec);T.label([{type:"image",label:"Barcode 1",x_mm:5,y_mm:5,width_mm:40,height_mm:12,bitmap_width:bars.bitmap_width,bitmap_height:bars.bitmap_height,bitmap_hex:bars.bitmap_hex,barcode_spec:spec},T.text(2)]);window.oldBars=bars.bitmap_hex;T.bind('+GOOD+');})()');
  await last('a barcode','editing.elements[0].barcode_spec.text');
  await run('T.label([T.text(1),T.text(2)]);T.bind('+GOOD+')');await until('editing.elements[0].text==="FROM-FILE"');await run('T.set("source.path",'+FILE+')');await until('!!T.said()');check('the design view shows it with the mark',[await until('T.marks().length===1'),await run('T.drawn(0)')],[true,'FROM-FILE']);await run('T.p.close()');

  // 25. The question leads to the data source that cannot be read. A condition has its own button.
  await run('T.label([T.text(1),T.text(2)],(doc,source)=>{source(1).name="Where";doc.elements[0].print_when={mode:"source",sourceId:doc.elements[1].dataSourceRefs[0],operator:"not-empty"};});T.bind('+FILE+',1)');await until('!!T.said()');
  await click('T.close()');check('a condition that uses the source',await asked()&&await run('T.asked().textContent'),/2 values cannot be used.*Text 1: Print when: .*Text 2: File not found/s);await click('T.answer("Go back and fix")');await pause(150);
  check('leads to the source',[await until('/^File not found/.test(T.said())'),await run('document.activeElement?.name')],[true,'source.path']);await run('T.p.close()');
  await run('T.label([T.text(1),T.text(2,{text:"7"})],(doc,source)=>{source(1).name="Qty";doc.elements[0].print_when={mode:"source",sourceId:doc.elements[1].dataSourceRefs[0],operator:"greater",value:"5"};});openObjectProperties(1);T.page("Data Sources",1);T.p.querySelector(".ose-list button").click();T.set("source.value","many")');
  await click('T.close()');check('a condition that cannot be compared',await asked()&&await run('T.asked().textContent'),/"Text 1".*Print when: The condition compares numbers/s);await click('T.answer("Go back and fix")');await pause(150);
  check('leads to its button',[await until('/^Print when: /.test(T.said())'),await run('document.activeElement?.getAttribute("aria-label")')],[true,'Change Print When…']);await run('T.p.close()');

  // 26. What a field does not accept is a change that cannot be saved. One message at a time, and a name that Auto Save gives the label does not answer the question.
  await run('T.label([T.text(1),T.text(2)]);openObjectProperties(0,"Position");T.set("position.y","20");T.set("position.x","")');await click('T.close()');
  check('an empty field',await asked()&&await run('T.asked().textContent'),/^The last changes cannot be saved ?X \(mm\): ./);await click('T.answer("Go back and fix")');await pause(150);check('goes back to it',await run('[T.p.open,document.activeElement?.name,document.activeElement?.value]'),[true,'position.x','']);
  await run('T.set("position.x","9")');await click('T.close()');check('and a corrected field is saved',[await closed(),await run('[!!T.asked(),editing.elements[0].x_mm,editing.elements[0].y_mm]')],[true,[false,9,20]]);
  await run('T.label([T.text(1),T.text(2)]);openObjectProperties(1);(()=>{const input=T.p.querySelector("[name=label]");input.focus();input.select();})()');await type('Text 1');await key('Escape');await asked();await pause(200);
  check('one message for a name that is taken',await run('document.querySelectorAll("dialog[open]").length'),2);await click('T.answer("Close without saving")');await closed();await run('document.querySelectorAll("dialog[open]").forEach(dialog=>dialog.close())');
  await run('T.label([T.text(1),T.text(2)]);T.bind('+FILE+')');await until('!!T.said()');await click('T.close()');await asked();await run('editing.name="Saved under a name"');await pause(300);
  check('the question stays when Auto Save names the label',await run('!!T.asked()'),true);await click('T.answer("Close anyway")');await closed();await run('T.p.close()');

  // 27. The test of a transform is about its own object.
  await run('T.label([T.text(1),T.text(2)],(doc,source)=>Object.assign(source(1),{kind:"file",config:{path:'+FILE+'}}));openObjectProperties(0);T.page("Data Sources");T.p.querySelector(".ose-list button").click();[...T.p.querySelectorAll(".ose-tabs button")].find(b=>b.textContent==="Transforms").click()');
  const press=text=>run('[...ModalWindowStack.top().querySelectorAll("button")].find(b=>b.textContent==='+JSON.stringify(text)+').click()'),tested='ModalWindowStack.top().querySelector(".ose-transform-output")?.textContent';
  await run('(()=>{const row=T.p.querySelector(\'form [data-transform-kind="truncation"]\');([...row.querySelectorAll("button")].at(-1)||row).click();})()');await press('Test Transform');check('Test Transform',[await until(tested+'==="OLD1"'),await run(tested)],[true,'OLD1']);await press('Cancel');await run('T.p.close()');

  // 28. What no object shows is said in the status line, because printing refuses it.
  const said='document.getElementById("editorStatus").textContent';
  await run('setEditorStatus("ok","");T.label([T.text(1),T.text(2)],null,{data_sources:{Part:{type:"database-missing",category:"Database Fields",missingReason:"The database connection was deleted."},E:{type:"expression",value:"x{{Part}}"}}})');
  check('a field that no object uses',[await until('/Data source Part: The database connection was deleted/.test('+said+')'),await run('T.marks().length')],[true,0]);

  // 29. An export: a barcode that is not in the file does not stop it, and the window can be closed while a value is read.
  await run('(async()=>{const spec={bcid:"code128",text:"OLD-CODE",x_mm:.25,height_mm:10,show_text:true},bars=await window.zebra.barcodeEncode(spec);T.label([{type:"image",label:"Barcode 1",x_mm:5,y_mm:20,width_mm:40,height_mm:12,bitmap_width:bars.bitmap_width,bitmap_height:bars.bitmap_height,bitmap_hex:bars.bitmap_hex,barcode_spec:spec,print_when:{mode:"never"}},T.text(2)],(doc,source)=>Object.assign(source(0),{kind:"file",config:{path:'+FILE+'}}));})()');
  saved.length=0;await run('exportTemplateSVG()');check('a barcode that is never printed',[saved.join(),await run('!!T.asked()')],['file Unreadable.svg',false]);
  const exporting='document.getElementById("imageExportDialog")';
  for(const [name,end] of [['Cancel',()=>click(exporting+'.querySelector("[data-cancel]")')],['Escape',()=>key('Escape')]]){
    await run('T.label([T.text(1),T.text(2)],(doc,source)=>Object.assign(source(0),{kind:"file",config:{path:'+GOOD+'}}))');await until('T.drawn(0)==="FROM-FILE"');held.ms=1000;saved.length=0;
    await run('openImageExport()');await click(exporting+'.querySelector("[type=submit]")');check(name+': the export says why it waits',await until('/^Reading the data source/.test('+exporting+'.querySelector(".export-error").textContent)',900),true);
    await end();check(name+' closes it',await until('!'+exporting+'.open',500),true);await pause(1000);check(name+': nothing is written',saved,[]);held.ms=0;
    await run('openImageExport()');await click(exporting+'.querySelector("[type=submit]")');await until('!'+exporting+'.open');check(name+': the next export works',saved,['png Unreadable.png']);
  }

  // 30. A person types a letter now and then. That is one step for Undo too, with a quick drive and with a slow one, and what else changes in between is a step of its own.
  const bars='(async()=>{const spec={bcid:"code128",text:"OLD-CODE",x_mm:.25,height_mm:10,show_text:true},bars=await window.zebra.barcodeEncode(spec);T.label([{type:"image",label:"Barcode 1",x_mm:5,y_mm:5,width_mm:bars.physical_width_mm||40,height_mm:bars.physical_height_mm||12,bitmap_width:bars.bitmap_width,bitmap_height:bars.bitmap_height,bitmap_hex:bars.bitmap_hex,barcode_spec:spec},T.text(2)]);T.bind('+GOOD+')})()',shows='(editing.elements[0].barcode_spec?.text??editing.elements[0].text)';
  for(const [name,label] of [['text','T.label([T.text(1),T.text(2)]);T.bind('+GOOD+')'],['barcode',bars]])for(const [drive,ms,wait] of [['quick',0,300],['slow',350,700]]){
    const letters=async text=>{await run('(()=>{const input=T.p.querySelector(\'[name="source.path"]\');input.focus();input.setSelectionRange(input.value.length,input.value.length);})()');for(const letter of text){await type(letter);await pause(wait);}await pause(ms);};
    held.ms=ms;await run(label);await until(shows+'==="FROM-FILE"');await pause(300);const steps=await run('undoStack.length');await letters('xyz');
    check(name+' with a '+drive+' drive: three letters are one step',await run('[T.source(),undoStack.length-'+steps+','+shows+']'),['file good.txtxyz',1,'FROM-FILE']);
    if(ms){
      fs.copyFileSync(good,good+'xyz1');await letters('1');await until('!T.said()&&!SourceProblems.find(editing,sampleData(editing)).length');await pause(300);await letters('2');fs.rmSync(good+'xyz1');
      check(name+': a file that can be read ends the step',await run('[T.source(),undoStack.length-'+steps+']'),['file good.txtxyz12',2]);continue;
    }
    await run('T.page("Position");T.set("position.x","21")');await pause(300);await run('T.page("Data Sources");T.p.querySelector(".ose-list button").click()');await letters('ab');
    check(name+': another place is a step of its own',await run('[T.source(),undoStack.length-'+steps+']'),['file good.txtxyzab',3]);
    await run('T.p.close();undo()');check(name+': Undo takes the last letters away',await run('[T.source(),editing.elements[0].x_mm]'),['file good.txtxyz',21]);
    await run('undo();undo()');check(name+': and leads back to the file',await run('[T.source(),editing.elements[0].x_mm!==21,undoStack.length-'+steps+']'),['file good.txt',true,0]);
  }held.ms=0;await run('T.p.close()');

  if(failures.length)throw Error(failures.length+' checks failed:\n  '+failures.join('\n  '));
  console.log('Unreadable data source runtime passed');clearTimeout(timer);app.exit(0);
}catch(error){console.error(error.stack||error);clearTimeout(timer);app.exit(1);}});});
require('../gui/main');
