'use strict';
// Page Setup in the real window, with real files, mouse clicks and keys: the × that deletes a saved label, and the gap that can be typed
// at once after the number of rows or columns was changed.
// Run: NODE_OPTIONS=--require=./test/helpers/isolated-electron.cjs electron test/page-setup-quick-actions-runtime.js
const {app}=require('electron'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
app.setPath('appData',fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-quick-')));
const timer=setTimeout(()=>{console.error('Page Setup quick actions timed out');app.exit(1);},80000);
const failures=[],check=(name,actual,expected)=>{try{if(expected instanceof RegExp)assert.match(String(actual),expected);else assert.deepEqual(actual,expected);}catch(error){failures.push(name+'\n    '+error.message.split('\n').slice(0,14).join('\n    '));}};
let started=false;
app.on('browser-window-created',(_event,win)=>{win.webContents.setBackgroundThrottling(false);win.webContents.on('did-finish-load',async()=>{try{
  const run=code=>win.webContents.executeJavaScript(code).catch(()=>{throw Error('The page could not run: '+code.slice(0,200));}),pause=ms=>new Promise(done=>setTimeout(done,ms));
  if(started||!await run("typeof appInitializing!=='undefined'"))return;started=true;
  win.setSize(1280,800);
  const until=async(code,ms=4000)=>{for(const end=Date.now()+ms;Date.now()<end;){if(await run(code))return true;await pause(20);}return false;};
  // A real mouse click on what is seen at that place, and real keys.
  const click=async code=>{const at=await run(`(()=>{let node=null;try{node=${code};}catch{}if(!node)return null;const r=node.getBoundingClientRect(),x=Math.round(r.left+r.width/2),y=Math.round(r.top+r.height/2);return r.width&&node.contains(document.elementFromPoint(x,y))?{x,y}:null;})()`);if(!at)return false;for(const type of ['mouseMove','mouseDown','mouseUp'])win.webContents.sendInputEvent({type,...at,...(type==='mouseMove'?{}:{button:'left',clickCount:1})});await pause(40);return true;};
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

  if(failures.length)throw Error(failures.length+' checks failed:\n  '+failures.join('\n  '));
  console.log('Page Setup quick actions runtime passed');clearTimeout(timer);app.exit(0);
}catch(error){console.error(error.stack||error);if(failures.length)console.error('Before that:\n  '+failures.join('\n  '));clearTimeout(timer);app.exit(1);}});});
require('../gui/main');
