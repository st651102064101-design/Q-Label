'use strict';
// Page Setup in the real window, with real files, mouse clicks and keys: the × that deletes a saved label, and the gap that can be typed
// at once after the number of rows or columns was changed.
// Run: NODE_OPTIONS=--require=./test/helpers/isolated-electron.cjs electron test/page-setup-quick-actions-runtime.js
const {app}=require('electron'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
app.setPath('appData',fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-quick-')));
const timer=setTimeout(()=>{console.error('Page Setup quick actions timed out');app.exit(1);},95000);
const failures=[],check=(name,actual,expected)=>{try{if(expected instanceof RegExp)assert.match(String(actual),expected);else assert.deepEqual(actual,expected);}catch(error){failures.push(name+'\n    '+error.message.split('\n').slice(0,14).join('\n    '));}};
let started=false;
app.on('browser-window-created',(_event,win)=>{win.webContents.setBackgroundThrottling(false);win.webContents.on('did-finish-load',async()=>{try{
  const run=code=>win.webContents.executeJavaScript(code).catch(()=>{throw Error('The page could not run: '+code.slice(0,200));}),pause=ms=>new Promise(done=>setTimeout(done,ms));
  if(started||!await run("typeof appInitializing!=='undefined'"))return;started=true;
  win.setSize(1280,800);
  const until=async(code,ms=4000)=>{for(const end=Date.now()+ms;Date.now()<end;){if(await run(code))return true;await pause(20);}return false;};
  // A real mouse click on what is seen at that place, and real keys.
  const click=async code=>{const at=await run(`(()=>{let node=null;try{node=${code};}catch{}if(!node)return null;const r=node.getBoundingClientRect(),x=Math.round(r.left+r.width/2),y=Math.round(r.top+r.height/2);return r.width&&node.contains(document.elementFromPoint(x,y))?{x,y}:null;})()`);if(!at)return false;for(const type of ['mouseMove','mouseDown','mouseUp'])win.webContents.sendInputEvent({type,...at,...(type==='mouseMove'?{}:{button:'left',clickCount:1})});await pause(40);return true;};
  const doubleClick=async at=>{win.webContents.sendInputEvent({type:'mouseMove',...at});for(const clickCount of [1,2]){for(const type of ['mouseDown','mouseUp'])win.webContents.sendInputEvent({type,...at,button:'left',clickCount});await pause(90);}await pause(150);};
  const key=async keyCode=>{win.webContents.sendInputEvent({type:'keyDown',keyCode});if(keyCode==='Enter')win.webContents.sendInputEvent({type:'char',keyCode:'\r'});win.webContents.sendInputEvent({type:'keyUp',keyCode});await pause(40);};
  const type=async text=>{for(const letter of text){win.webContents.sendInputEvent({type:'char',keyCode:letter});await pause(40);}};
  const picture=async name=>{if(process.env.QLABEL_PICTURES)fs.writeFileSync(path.join(process.env.QLABEL_PICTURES,name+'.png'),(await win.webContents.capturePage()).toPNG());};
  const documents=app.getPath('documents'),there=file=>fs.existsSync(path.join(documents,file));
  const files=await run(`(async()=>{while(appInitializing)await new Promise(done=>setTimeout(done,30));hideProjectHome();await window.setAutoSaveEnabled(true);const files=[];
    for(let i=0;i<14;i++)files.push((await window.zebra.createTemplate({name:'my-label '+String(i).padStart(2,'0'),width_mm:60,height_mm:40,dpi:203,page:{enabled:true,width_mm:120,height_mm:80,rows:1,columns:1,top_mm:0,bottom_mm:0,left_mm:0,right_mm:0,gap_x_mm:0,gap_y_mm:0,manual_template:false,manual_gap:false},elements:[{type:'text',label:'Text 1',text:'KEEP '+i,x_mm:3,y_mm:3,font:'0',height_mm:4.5,width_mm:4.5}],values:{}})).file);
    window.L={rows:()=>[...document.querySelectorAll('.svg-select-list [role=option]')],names:()=>L.rows().map(row=>row.textContent.trim()).filter(name=>name.startsWith('my-label')),
      row:name=>L.rows().find(row=>row.textContent.trim()===name),cross:name=>L.row(name)?.parentElement.querySelector('.svg-select-remove'),asked:()=>document.querySelector('.modern-confirm-dialog[open]'),focused:()=>document.activeElement?.textContent.trim()};
    await reloadTemplates();await selectTemplate(files[1]);return files;})()`);
  check('the test labels are files in the test folder',files.every(there),true);
  await run(`editorSel=0;editorSelection.clear();editorSelection.add(0);drawEditorCanvas();document.getElementById('pageSetupOpen').click()`);await until("document.getElementById('pageSetupDialog').open");
  await run("document.getElementById('tabTemplates').click()");

  // 1. The list and its ×.
  check('the open label is shown in the closed list',[await run("document.getElementById('setupTemplateButton')?.textContent.replace('▾','').trim()"),await run("getComputedStyle(document.getElementById('setupTemplateSelect')).display")],['my-label 01','none']);
  check('a click on the visible list opens it',[await click("document.getElementById('setupTemplateButton')"),await until("L.rows().length>13")],[true,true]);
  check('every row ends with its ×, inside the list and the window',await run(`(()=>{const list=document.querySelector('.svg-select-list').getBoundingClientRect(),bad=[];if(list.left<0||list.top<0||list.right>innerWidth||list.bottom>innerHeight)bad.push('list outside the window');
    for(const row of L.rows()){const a=row.getBoundingClientRect(),x=row.parentElement.querySelector('.svg-select-remove')?.getBoundingClientRect();if(!x||x.left<a.right-1||Math.abs(x.top-a.top)>1||x.width<24||x.height<24||x.right>list.right+1)bad.push(row.textContent);}return bad;})()`),[]);
  check('the label names are not cut off',await run("L.rows().filter(row=>{const text=row.querySelector('.svg-select-text');return text.scrollWidth>text.clientWidth;}).length"),0);
  check('the rows have no borders of their own and the × is large',await run("(()=>{const row=getComputedStyle(L.row('my-label 05')),cross=getComputedStyle(L.cross('my-label 05'));return [row.borderTopWidth,cross.borderTopWidth,parseFloat(cross.fontSize)>=17];})()"),['0px','0px',true]);
  const bar=await run("(()=>{const box=document.querySelector('.svg-select-list').getBoundingClientRect();return {x:Math.round(box.right-6),from:Math.round(box.top+40),to:Math.round(box.top+140)};})()");
  for(const [type,y] of [['mouseMove',bar.from],['mouseDown',bar.from],['mouseMove',bar.to],['mouseUp',bar.to]]){win.webContents.sendInputEvent({type,x:bar.x,y,...(type==='mouseMove'?{modifiers:['leftButtonDown']}:{button:'left',clickCount:1})});await pause(40);}
  check('the scroll bar moves the list and the keys stay in the list',await run("[document.querySelector('.svg-select-list').scrollTop>0,!!document.activeElement.closest('.svg-select-list')]"),[true,true]);await run("document.querySelector('.svg-select-list').scrollTop=0");
  check('the open label has no active ×',await run("[L.cross('my-label 01').disabled,L.cross('my-label 01').title]"),[true,'This label is open. Open another label before you delete this one.']);
  await picture('label-list');

  // 2. Cancel deletes nothing; a second click and Delete deletes that file only, and the list stays open for the next one.
  check('× can be clicked',await click("L.cross('my-label 03')"),true);
  check('and asks first',[await until('!!L.asked()'),await run("L.asked()?.querySelector('p').textContent")],[true,'Delete “my-label 03” permanently?']);await picture('delete-question');
  await key('Escape');check('Escape deletes nothing and shows the list again',[await until("!L.asked()&&L.rows().length>13"),there(files[3]),await run('L.focused()'),await run("document.getElementById('pageSetupDialog').open")],[true,true,'my-label 03',true]);
  await click("L.cross('my-label 03')");await until('!!L.asked()');check('Delete can be clicked',await click("L.asked().querySelector('[data-confirm]')"),true);
  check('the label is gone from the list',await until("L.names().length===13&&!L.row('my-label 03')"),true);
  check('and from the disk, and only that one',files.map(there),files.map((_file,i)=>i!==3));check('the next label is ready',await run('L.focused()'),'my-label 04');

  // A double click answers nothing: its second click falls on the Delete button of the question, or on the list that opens again.
  const middle=node=>`(()=>{const r=(${node}).getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};})()`;
  await click("L.cross('my-label 05')");await until('!!L.asked()');const answer=await run(middle("L.asked().querySelector('[data-confirm]')"));await key('Escape');await until("L.rows().length>11");
  const under=await run(`(()=>{const list=document.querySelector('.svg-select-list'),a=${JSON.stringify(answer)};for(let i=0;i<40;i++){for(const row of L.rows()){const x=row.parentElement.querySelector('.svg-select-remove'),r=x.getBoundingClientRect(),y=r.top+r.height/2;if(!x.disabled&&row.textContent.trim().startsWith('my-label')&&y>a.top+3&&y<a.bottom-3)return {name:row.textContent.trim(),x:Math.round(r.left+r.width/2),y:Math.round(y)};}list.scrollTop+=7;}return null;})()`);
  check('one × lies under the Delete button of the question',[!!under,under&&under.x>answer.left&&under.x<answer.right],[true,true]);
  if(under){const place={x:under.x,y:under.y},number=Number(under.name.slice(-2));await doubleClick(place);check('a double click on × only asks',[await run("!!L.asked()"),there(files[number])],[true,true]);
    const cancel=await run(middle("L.asked()?.querySelector('[data-cancel]')||document.body"));await doubleClick({x:cancel.x,y:cancel.y});check('a double click on Cancel opens no other label',[await run('[editing.name,!!L.asked()]'),there(files[number])],[['my-label 01',false],true]);}
  if(!await run("!!document.querySelector('.svg-select-list')"))await click("document.getElementById('setupTemplateButton')");await until("L.rows().length>11");
  // The inactive × and the keys: the focus stays in the list, so Escape closes the list and not Page Setup.
  await run("L.row('my-label 01').scrollIntoView({block:'nearest'})");await run("(()=>{const r=L.cross('my-label 01').getBoundingClientRect();return window.G={x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};})()");const grey=await run('G');for(const type of ['mouseDown','mouseUp'])win.webContents.sendInputEvent({type,...grey,button:'left',clickCount:1});await pause(80);
  await key('Escape');check('Escape after a click on the inactive × closes the list only',await run("[!!document.querySelector('.svg-select-list'),document.getElementById('pageSetupDialog').open]"),[false,true]);
  await click("document.getElementById('setupTemplateButton')");await until("L.rows().length>11");for(const letter of 'my-label 09')await key(letter===' '?'Space':letter);
  check('a name with a space can be typed',[await run('L.focused()'),await run('editing.name')],['my-label 09','my-label 01']);await run("L.row('my-label 04').focus()");

  // 3. The Delete key deletes the focused label, never the object that is selected on the label behind the window.
  await key('Delete');check('the Delete key asks too',await until('!!L.asked()'),true);await click("L.asked().querySelector('[data-confirm]')");await until("L.names().length===12");
  check('the label file is deleted, the object on the open label stays',[there(files[4]),await run('[editing.name,editing.elements.length,editing.elements[0].text]')],[false,['my-label 01',1,'KEEP 1']]);
  await key('Down');await key('Delete');await until('!!L.asked()');await key('Escape');await until("L.rows().length>11");check('the arrow keys go to the next label',await run('L.focused()'),'my-label 06');

  // 4. Choosing a label still opens it; the label that was open before can then be deleted.
  check('a click on a name opens that label',[await click("L.row('my-label 07')"),await until("editing?.name==='my-label 07'&&document.getElementById('pageSetupDialog').open"),await run("document.getElementById('tabTemplates').getAttribute('aria-selected')")],[true,true,'true']);
  await pause(150);await click("document.getElementById('setupTemplateButton')");await until("L.rows().length>11");check('the × moved to the label that was open before',await run("[L.cross('my-label 01').disabled,L.cross('my-label 07').disabled]"),[false,true]);
  await click("L.cross('my-label 01')");await until('!!L.asked()');await click("L.asked().querySelector('[data-confirm]')");await until("L.names().length===11");
  check('it is deleted and stays deleted',[there(files[1]),await run("[editing.name,current.file===settings.lastTemplate||settings.lastTemplate!=="+JSON.stringify(files[1])+"]")],[false,['my-label 07',true]]);
  await key('Escape');check('Escape closes the list, not Page Setup',await run("[!!document.querySelector('.svg-select-list'),document.getElementById('pageSetupDialog').open]"),[false,true]);

  // 5. Rows and columns: the tick comes by itself and the gap can be typed at once.
  await run("document.getElementById('tabLayout').click()");const field=id=>`document.getElementById('${id}')`,state=()=>run("[pageGapManual.checked,pageGapManual.disabled,pageGapX.disabled,pageGapY.disabled]");
  check('one label has no gap to type',await state(),[false,true,true,true]);
  check('the number of columns can be typed',await click(field('pageCols')),true);await run(field('pageCols')+'.select()');await type('2');await pause(120);
  check('Set Manually is ticked and the horizontal gap is open',await state(),[true,false,false,true]);await picture('gap-ticked');
  check('the gap can be clicked and typed',await click(field('pageGapX')),true);await run(field('pageGapX')+'.select()');await type('3');await pause(150);
  check('and is used: the two labels share the rest of the paper',await run('[editing.page.columns,editing.page.manual_gap,editing.page.gap_x_mm,Math.round(editing.width_mm*100)/100]'),[2,true,3,58.5]);
  await click(field('pageRows'));await run(field('pageRows')+'.select()');await type('2');await pause(120);check('another row opens the vertical gap',await state(),[true,false,false,false]);
  await click(field('pageGapManual'));await pause(80);check('the tick can be taken away again',(await state())[0],false);
  await click(field('pageRows'));await key('Up');await pause(120);check('and comes back with the next change, also with the arrow keys',[(await state())[0],await run('editing.page.rows')],[true,3]);

  // 6. Labels of a fixed size: a gap that was ticked by itself and not typed still follows the margins, the label size and the paper; a typed gap stays.
  await run(`document.activeElement.blur();Object.assign(editing.page,{width_mm:120,height_mm:80,rows:1,columns:2,left_mm:0,right_mm:0,top_mm:0,bottom_mm:0,gap_x_mm:60,gap_y_mm:0,manual_template:true,manual_gap:false});editing.width_mm=30;editing.height_mm=80;document.getElementById('edW').value='30.00';document.getElementById('edH').value='80.00';refreshPageSetup()`);
  const write=async(id,text)=>{const clicked=await click(field(id));await run(field(id)+'.select()');await type(text);await pause(300);return clicked;},fixed=()=>run("[pageGapManual.checked,editing.page.columns,Math.round(editing.page.gap_x_mm*100)/100,editing.page.left_mm,Math.round(editing.width_mm*100)/100,[...document.querySelectorAll('dialog[open]')].length>1]");
  await write('pageCols','3');check('three labels share the paper',await fixed(),[true,3,15,0,30,false]);
  await write('pageLeft','6');check('a margin takes its space from the gap',await fixed(),[true,3,12,6,30,false]);
  await write('edW','32');check('and so does a wider label',await fixed(),[true,3,9,6,32,false]);
  await write('pageGapX','9');await write('pageLeft','5');check('a typed gap is never changed, also when it is the calculated number',await fixed(),[true,3,9,5,32,false]);

  // 7. A number is one edit: the 1 of 150 or 10 is only its beginning, a refused number changes nothing, and Escape drops the number that still has the cursor.
  const sheet=(label,page)=>run(`document.activeElement.blur();Object.assign(editing.page,{rows:1,columns:1,left_mm:0,right_mm:0,top_mm:0,bottom_mm:0,gap_x_mm:0,gap_y_mm:0,manual_template:true,manual_gap:true},${JSON.stringify(page)});Object.assign(editing,${JSON.stringify(label)});calculatedGapKey=null;refreshEditorUI();`);
  const layout=()=>run("[editing.page.rows,editing.page.columns,editing.page.gap_x_mm,editing.page.gap_y_mm,editing.width_mm,editing.height_mm].map(value=>Math.round(value*100)/100)"),onDisk=()=>{const label=JSON.parse(fs.readFileSync(path.join(documents,files[7]),'utf8'));return [label.page.columns,label.page.left_mm,label.page.gap_x_mm,label.width_mm];};
  await sheet({width_mm:30,height_mm:80},{width_mm:120,height_mm:80,columns:2,left_mm:6,right_mm:6,gap_x_mm:48,manual_gap:false});await write('pageCols','3');await run("document.getElementById('tabPage').click()");await write('pageW','150');
  check('a wider paper gives its space to the gap',await layout(),[1,3,24,24,30,80]);await run("document.getElementById('tabLayout').click()");
  await sheet({width_mm:100,height_mm:20},{width_mm:110,height_mm:290,rows:2,left_mm:5,right_mm:5,top_mm:5,bottom_mm:5,gap_x_mm:5,gap_y_mm:5});await write('pageRows','10');check('ten rows of the same label with the typed gap',await layout(),[10,1,5,5,100,20]);
  await sheet({width_mm:30,height_mm:80},{width_mm:120,height_mm:80,columns:3,left_mm:20,gap_x_mm:5,gap_y_mm:5});await write('pageLeft','100');
  check('a margin that does not fit is refused',await run("document.querySelector('.modern-confirm-dialog[open] h2,.modern-confirm-dialog[open] h3,.modern-confirm-dialog[open] strong')?.textContent"),/Does not fit the paper/);await click("document.querySelector('.modern-confirm-dialog[open] [data-confirm]')");await pause(150);
  check('and the margin before it is back',await run('[editing.page.left_mm,pageLeft.value]'),[20,'20.00']);
  await sheet({width_mm:50,height_mm:80},{width_mm:120,height_mm:80,columns:2});await click(field('setupDone'));await until("document.getElementById('scaleConfirmDialog')?.open");await click(field('scaleConfirmNo'));check('OK closes Page Setup',await until("!document.querySelector('dialog[open]')&&!editorDirty"),true);await pause(300);const open=async()=>{await run("document.getElementById('pageSetupOpen').click();document.getElementById('tabLayout').click()");await until("document.getElementById('pageSetupDialog').open");await pause(120);};
  check('a label with a typed gap of 0 is saved',onDisk(),[2,0,0,50]);
  await open();await write('pageCols','10');check('ten columns are on the label',await run('editing.page.columns'),10);await click(field('setupCancel'));await until("!document.getElementById('pageSetupDialog').open");await pause(400);check('Cancel brings it back, in the window and in the file',[await layout(),onDisk()],[[1,2,0,0,50,80],[2,0,0,50]]);
  await open();await write('pageLeft','3');check('the number is used while it is typed',await run('editing.page.left_mm'),3);await key('Escape');await until("!document.getElementById('pageSetupDialog').open");await pause(400);check('Escape does the same as Cancel for the field that has the cursor',[await run('editing.page.left_mm'),onDisk()],[0,[2,0,0,50]]);
  await run("pushSnapshot();editing.elements[0].x_mm=9;touchEditor();refreshEditorUI()");await open();await click(field('pageGapManual'));await write('pageCols','3');await click(field('setupDone'));await until("!document.querySelector('dialog[open]')");await pause(300);check('three columns are on the label',await run('editing.page.columns'),3);await run('undo()');await pause(700);
  check('Undo brings back the typed gap of 0',[await layout(),onDisk()],[[1,2,0,0,50,80],[2,0,0,50]]);

  // 8. Auto Save off and a changed label: the second click of a double click on another label does not answer "Save your changes?" with Don't Save.
  await run("(async()=>{await window.setAutoSaveEnabled(false);editing.elements[0].text='CHANGED';touchEditor();document.getElementById('pageSetupOpen').click();document.getElementById('tabTemplates').click();})()");await pause(200);
  const save="document.getElementById('unsavedCloseTitle')?.closest('dialog')",discard=save+"?.querySelector('[data-close-discard]')";await click("document.getElementById('setupTemplateButton')");await until("L.rows().length>10");await click("L.row('my-label 08')");
  check('another label asks to save this one',await until('!!('+save+')'),true);const no=await run(middle(discard+'||document.body'));await key('Escape');await until('!('+save+')');await pause(150);
  if(!await run("!!document.querySelector('.svg-select-list')"))await click("document.getElementById('setupTemplateButton')");await until("L.rows().length>10");
  const row=await run(`(()=>{const list=document.querySelector('.svg-select-list'),a=${JSON.stringify(no)};for(let i=0;i<60;i++){for(const row of L.rows()){const r=row.getBoundingClientRect(),y=r.top+r.height/2,x=Math.min(r.right,a.right)-12;if(row.textContent.trim().startsWith('my-label')&&row.textContent.trim()!==editing.name&&y>a.top+3&&y<a.bottom-3&&x>Math.max(r.left,a.left)+6)return {x:Math.round(x),y:Math.round(y)};}list.scrollTop+=6;}return null;})()`);
  check('one row lies under Don’t Save',!!row,true);if(row){await doubleClick(row);check('a double click only asks; the label and its change stay',await run('[!!('+save+'),editing.name,editing.elements[0].text]'),[true,'my-label 07','CHANGED']);await key('Escape');}

  if(failures.length)throw Error(failures.length+' checks failed:\n  '+failures.join('\n  '));
  console.log('Page Setup quick actions runtime passed');clearTimeout(timer);app.exit(0);
}catch(error){console.error(error.stack||error);if(failures.length)console.error('Before that:\n  '+failures.join('\n  '));clearTimeout(timer);app.exit(1);}});});
require('../gui/main');
