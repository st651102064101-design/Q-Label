'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');

const modalCases=[
  ['Page Setup','pageSetupDialog'],['History Preview','historyPreviewDialog'],['Project Workspace','workspaceProject'],['Data Workspace','workspaceData'],
  ['Advanced Barcode Picker','advancedBarcodePicker'],['Data Source Editor','dataSourceDialog'],['Barcode Picker','barcodePicker'],['New Label Wizard','newLabelWizard'],
  ['Object Properties','objectProperties'],['Database Setup','databaseSetupDialog'],['Print','printDialog'],['Print Auxiliary','printAux'],
  ['Print Preview','printPreviewDialog'],['Print Calibration','printCalibrationDialog'],['Shape Picker','shapePicker'],['Table Properties','tableDialog'],
  ['Table Size','tableSize'],['Open Label Library','fileLibrary'],['Role Dialog','genericRoleDialog'],
];

test('Settings keeps its title controls outside the scrolling settings content',()=>{
  const dom=new JSDOM(fs.readFileSync(require.resolve('../gui/index.html'),'utf8'));
  const w=dom.window,panel=w.document.querySelector('#settingsModal > div'),header=panel.firstElementChild,body=panel.querySelector('.settings-scroll-body');
  assert.ok(body,'Settings has a separate content scroll area');
  assert.equal(w.getComputedStyle(panel).display,'flex');
  assert.equal(w.getComputedStyle(panel).flexDirection,'column');
  assert.equal(w.getComputedStyle(panel).overflow,'hidden');
  assert.equal(w.getComputedStyle(header).flexShrink,'0');
  assert.equal(w.getComputedStyle(body).overflow,'auto');
  assert.ok(body.contains(w.document.getElementById('connType')));
  assert.equal(body.contains(w.document.getElementById('settingsClose')),false);
  assert.ok(w.document.getElementById('settingsNav'),'Settings has category navigation');
  assert.equal(w.document.querySelectorAll('.settings-panel[data-settings-panel]').length,5);
  assert.equal(body.contains(w.document.getElementById('appVersion')),false,'version lives in the shell footer');
  dom.window.close();
});

test('floating window controls expose only a top-right close button',async()=>{
  const dom=new JSDOM('<!doctype html><body><dialog id="fixture"><header><strong>Fixture</strong><button aria-label="Close">×</button></header><main></main></dialog></body>',{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost'}),w=dom.window;
  w.eval(fs.readFileSync(require.resolve('../gui/modal-windows'),'utf8'));
  await new Promise(resolve=>setTimeout(resolve,0));
  const controls=w.document.querySelector('#fixture .modal-window-controls'),header=w.document.querySelector('#fixture header');
  assert.ok(controls,'floating window has close controls');
  assert.equal(controls.children.length,1);
  assert.equal(controls.querySelector('button')?.getAttribute('aria-label'),'Close window');
  assert.equal(w.getComputedStyle(controls).top,'0px','close strip sits on the modal top edge');
  assert.equal(w.getComputedStyle(controls).right,'0px','close strip sits on the modal right edge');
  assert.equal(w.getComputedStyle(controls.querySelector('button')).height,'32px');
  assert.equal(w.getComputedStyle(header).paddingRight,'40px','header content clears the close strip');
  dom.window.close();
});

test('fixed-size wizard omits minimize/maximize and ignores edge resize gestures',async()=>{
  const dom=new JSDOM('<!doctype html><body><dialog id="newLabelWizard" data-fixed-size="true" data-hide-minimize="true"><header><strong>New Document Wizard</strong><button aria-label="Close">×</button></header><main></main></dialog></body>',{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost'}),w=dom.window,panel=w.document.getElementById('newLabelWizard');
  w.eval(fs.readFileSync(require.resolve('../gui/modal-windows'),'utf8'));
  await new Promise(resolve=>setTimeout(resolve,0));
  const controls=panel.querySelector('.modal-window-controls');
  assert.ok(controls,'wizard keeps minimize and close controls');
  assert.deepEqual([...controls.querySelectorAll('button')].map(button=>button.getAttribute('aria-label')),['Close window'],'fixed wizard keeps only its close control');
  panel.getBoundingClientRect=()=>({left:20,top:20,right:624,bottom:486,width:604,height:466});
  panel.dispatchEvent(new w.MouseEvent('pointermove',{clientX:622,clientY:250,bubbles:true}));
  panel.dispatchEvent(new w.MouseEvent('pointerdown',{button:0,clientX:622,clientY:250,bubbles:true,cancelable:true}));
  assert.equal(panel.style.width,'','fixed wizard does not receive edge resize styles');
  assert.equal(panel.classList.contains('modal-window-resized'),false);
  assert.equal(panel.style.cursor,'','fixed wizard has no resize cursor');
  dom.window.close();
});

test('new label wizard header drag pins position above the centered layout rule',async()=>{
  const dom=new JSDOM('<!doctype html><body><dialog id="newLabelWizard" class="workspace-floating-window" open><header><span>Wizard</span><button aria-label="Close">×</button></header><form><div class="nw-heading"><strong>Step</strong></div></form></dialog></body>',{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost'}),w=dom.window,panel=w.document.getElementById('newLabelWizard'),header=panel.querySelector('header');
  w.innerWidth=1200; w.innerHeight=800;
  w.eval(fs.readFileSync(require.resolve('../gui/modal-windows'),'utf8'));
  await new Promise(resolve=>setTimeout(resolve,0));
  panel.getBoundingClientRect=()=>({left:100,top:80,right:704,bottom:546,width:604,height:466});
  if(!header.setPointerCapture)header.setPointerCapture=()=>{};
  header.dispatchEvent(new w.PointerEvent('pointerdown',{pointerId:1,bubbles:true,cancelable:true,button:0,buttons:1,clientX:120,clientY:90}));
  w.document.dispatchEvent(new w.PointerEvent('pointermove',{pointerId:1,bubbles:true,buttons:1,clientX:180,clientY:120}));
  assert.equal(panel.classList.contains('modal-window-positioned'),true);
  assert.equal(panel.style.getPropertyValue('left'),'160px');
  assert.equal(panel.style.getPropertyValue('top'),'110px');
  assert.equal(panel.style.getPropertyValue('transform'),'none');
  dom.window.close();
});

test('floating dialog excludes the native window drag region',async()=>{
  const dom=new JSDOM('<!doctype html><body><dialog class="workspace-floating-window" open><header>Page Setup</header></dialog></body>',{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost'}),w=dom.window;
  w.eval(fs.readFileSync(require.resolve('../gui/modal-windows'),'utf8'));
  const styles=[...w.document.querySelectorAll('style')].map(node=>node.textContent).join('\n');
  assert.match(styles,/dialog\.workspace-floating-window,dialog\.workspace-floating-window \*\{-webkit-app-region:no-drag\}/);
  dom.window.close();
});

test('every resizable modal pins its footer below a flexible scrolling content area',async()=>{
  const dom=new JSDOM('<!doctype html><body><dialog id="direct" open><header>Direct</header><main></main><footer><button>OK</button></footer></dialog><dialog id="nested" open><form><header>Nested</header><div class="modal-content"><section></section><footer><button>OK</button></footer></div></form></dialog><section id="role" role="dialog"><header>Custom</header><main></main><footer><button>OK</button></footer></section><dialog id="withoutFooter"><header>Tool</header><main></main></dialog></body>',{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost'}),w=dom.window;
  w.eval(fs.readFileSync(require.resolve('../gui/modal-windows'),'utf8'));
  await new Promise(resolve=>setTimeout(resolve,0));
  for(const id of ['direct','nested','role'])assert.ok(w.document.getElementById(id).classList.contains('modal-footer-pinned'),`${id} gets the pinned-footer layout`);
  assert.equal(w.document.getElementById('withoutFooter').classList.contains('modal-footer-pinned'),false,'dialogs without action footers keep their layout');
  const direct=w.document.getElementById('direct'),nested=w.document.getElementById('nested'),form=nested.querySelector('form'),content=form.querySelector('.modal-content');
  assert.equal(w.getComputedStyle(direct).display,'flex');assert.equal(w.getComputedStyle(direct).flexDirection,'column');
  assert.equal(w.getComputedStyle(direct.querySelector('main')).overflow,'auto');assert.equal(w.getComputedStyle(direct.querySelector('footer')).position,'sticky');
  assert.equal(w.getComputedStyle(form).display,'flex');assert.equal(w.getComputedStyle(content).display,'flex');assert.equal(w.getComputedStyle(form.querySelector('section')).overflow,'auto');assert.equal(w.getComputedStyle(form.querySelector('footer')).position,'sticky');
  dom.window.close();
});

test('every app modal resizes freely while retaining usable minimum dimensions',async()=>{
  const fixtures=modalCases.map(([name,id])=>{if(id==='printAux')return `<dialog id="${id}"><main>${name}</main></dialog>`;const classes={'workspaceProject':'workspace-dialog','workspaceData':'workspace-dialog','tableDialog':'table-dialog','tableSize':'table-dialog table-size','shapePicker':'shape-picker','barcodePicker':'barcode-picker','historyPreviewDialog':'hist-preview-dialog'};return `<dialog id="${id}"${classes[id]?` class="${classes[id]}"`:''}><header><strong>${name}</strong><button aria-label="Close">×</button></header><main></main></dialog>`;}).join('');
  const tis='<div class="tis-picker-backdrop"><section class="tis-picker" role="dialog"><header><h2>TIS Symbols</h2><button class="tis-close" aria-label="Close">×</button></header><main></main></section></div>';
  const settings='<div id="settingsModal"><div><header class="modal-header"><strong>Settings</strong><button aria-label="Close">×</button></header><main></main></div></div>';
  const help='<div id="helpModal"><div><header class="modal-header"><strong>Help</strong><button aria-label="Close">×</button></header><main></main></div></div>';
  const dom=new JSDOM(`<!doctype html><html><head></head><body>${fixtures}${tis}${settings}${help}</body></html>`,{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost'}),w=dom.window;
  w.eval(fs.readFileSync(require.resolve('../gui/modal-windows'),'utf8'));
  await new Promise(resolve=>setTimeout(resolve,0));
  const panels=[...w.document.querySelectorAll('dialog,[role="dialog"]')];assert.ok(panels.length>=modalCases.length+3);
  for(const [index,panel]of panels.entries()){
    const width=760+(index%3)*80,height=580+(index%2)*45,left=20,top=20,rect={left,top,right:left+width,bottom:top+height,width,height};
    panel.getBoundingClientRect=()=>rect;panel.setPointerCapture=()=>{};panel.hasPointerCapture=()=>false;panel.releasePointerCapture=()=>{};
    const x=rect.right-2,y=rect.bottom-2;panel.dispatchEvent(new w.MouseEvent('pointerdown',{button:0,clientX:x,clientY:y,bubbles:true,cancelable:true}));
    panel.dispatchEvent(new w.MouseEvent('pointermove',{button:0,buttons:1,clientX:x-10000,clientY:y-10000,bubbles:true}));panel.dispatchEvent(new w.MouseEvent('pointerup',{button:0,clientX:x-10000,clientY:y-10000,bubbles:true}));
    const actualWidth=Number.parseFloat(panel.style.width),actualHeight=Number.parseFloat(panel.style.height);
    assert.ok(panel.classList.contains('modal-window-resized'),`${panel.id||panel.className} gets the app resizer`);
    assert.ok(actualWidth>=499&&actualHeight>=379,`${panel.id||panel.className} cannot collapse below the minimum: ${actualWidth}x${actualHeight}`);
    assert.equal(actualWidth,Number.parseFloat(panel.style.minWidth),'corner drag reaches the independent width minimum');assert.equal(actualHeight,Number.parseFloat(panel.style.minHeight),'corner drag reaches the independent height minimum');if(panel.id==='objectProperties')assert.ok(actualWidth>=700&&actualHeight>=560,'Properties retains usable navigation and content');
    assert.ok(Number.parseFloat(panel.style.minWidth)>0&&Number.parseFloat(panel.style.minHeight)>0,`${panel.id||panel.className} has real CSS minimum dimensions`);
  }
  dom.window.close();
});

test('resizing each edge changes only its own axes and stays inside the viewport',()=>{
  const dom=new JSDOM('<!doctype html><body></body>',{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost'}),w=dom.window;w.eval(fs.readFileSync(require.resolve('../gui/modal-windows'),'utf8'));
  const rect={left:100,top:80,right:900,bottom:680,width:800,height:600};
  for(const edge of ['n','s','e','w','ne','nw','se','sw']){const next=w.ModalWindowSizing.resizeRect(rect,edge,-10000,10000,1024,768);if(edge==='e'||edge==='w')assert.equal(next.height,600,'horizontal edge preserves height');if(edge==='n'||edge==='s')assert.equal(next.width,800,'vertical edge preserves width');assert.ok(next.left>=0&&next.top>=0&&next.left+next.width<=1024.001&&next.top+next.height<=768.001,`${edge} stays visible`);assert.ok(next.width>=499&&next.height>=379,`${edge} keeps minimum dimensions`);}
  dom.window.close();
});
test('minimum resize bounds adapt to a viewport smaller than the content minimum',()=>{
  const dom=new JSDOM('<body></body>',{runScripts:'dangerously'}),w=dom.window;w.eval(fs.readFileSync(require.resolve('../gui/modal-windows'),'utf8'));const rect={left:100,top:80,right:920,bottom:800,width:820,height:720};const result=w.ModalWindowSizing.resizeRect(rect,'se',-5000,-5000,640,450,700,560);assert.equal(result.width,640);assert.equal(result.height,450);assert.equal(result.left,0);assert.equal(result.top,0);dom.window.close();
});
test('resize continues when the pointer leaves the panel and stops on document pointerup',()=>{
  const dom=new JSDOM('<dialog id="objectProperties"><header>Properties</header></dialog>',{runScripts:'dangerously',pretendToBeVisual:true}),w=dom.window,panel=w.document.querySelector('dialog');w.eval(fs.readFileSync(require.resolve('../gui/modal-windows'),'utf8'));panel.getBoundingClientRect=()=>({left:20,top:20,right:840,bottom:740,width:820,height:720});panel.setPointerCapture=()=>{};panel.hasPointerCapture=()=>false;
  panel.dispatchEvent(new w.MouseEvent('pointerdown',{button:0,clientX:838,clientY:300,bubbles:true,cancelable:true}));w.document.dispatchEvent(new w.MouseEvent('pointermove',{buttons:1,clientX:938,clientY:300,bubbles:true}));w.document.dispatchEvent(new w.MouseEvent('pointerup',{button:0,clientX:938,clientY:300,bubbles:true}));assert.equal(Number.parseFloat(panel.style.width),920);assert.equal(Number.parseFloat(panel.style.height),720);assert.equal(panel.style.willChange,'');dom.window.close();
});
test('expanding a small dialog does not raise its minimum on the next resize',()=>{
  const dom=new JSDOM('<dialog><header>Small tool</header></dialog>',{runScripts:'dangerously',pretendToBeVisual:true}),w=dom.window,panel=w.document.querySelector('dialog');w.eval(fs.readFileSync(require.resolve('../gui/modal-windows'),'utf8'));let width=300;panel.getBoundingClientRect=()=>({left:20,top:20,right:20+width,bottom:240,width,height:220});panel.setPointerCapture=()=>{};panel.hasPointerCapture=()=>false;const drag=dx=>{const x=20+width-2;panel.dispatchEvent(new w.MouseEvent('pointerdown',{button:0,clientX:x,clientY:100,bubbles:true,cancelable:true}));w.document.dispatchEvent(new w.MouseEvent('pointermove',{buttons:1,clientX:x+dx,clientY:100,bubbles:true}));w.document.dispatchEvent(new w.MouseEvent('pointerup',{button:0,bubbles:true}));width=Number.parseFloat(panel.style.width);};drag(100);assert.equal(width,400);drag(-200);assert.equal(width,300);assert.equal(Number.parseFloat(panel.style.minWidth),300);dom.window.close();
});

test('reopening a visible ancestor leaves its child active',()=>{
 const dom=new JSDOM('<dialog id="first"></dialog><dialog id="second"></dialog>',{runScripts:'dangerously',pretendToBeVisual:true}),w=dom.window;
 w.HTMLDialogElement.prototype.show=function(){this.open=true;};
 w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
 w.eval(fs.readFileSync(require.resolve('../gui/modal-windows'),'utf8'));
 const first=w.document.getElementById('first'),second=w.document.getElementById('second');
 first.showModal();second.showModal();first.showModal();
 assert.equal(w.ModalWindowStack.top(),second);
 assert.equal(first.inert,true);assert.notEqual(w.getComputedStyle(first).display,'none');
 first.close();assert.equal(second.open,false);assert.equal(w.ModalWindowStack.top(),null);
 dom.window.close();
});

test('closed dialogs with pinned footers stay hidden through open and close',async()=>{
  const dom=new JSDOM('<!doctype html><body><dialog id="fixture"><header>Fixture</header><main>Content</main><footer><button>OK</button></footer></dialog></body>',{runScripts:'dangerously',pretendToBeVisual:true}),w=dom.window;
  w.eval(fs.readFileSync(require.resolve('../gui/modal-windows'),'utf8'));
  const dialog=w.document.getElementById('fixture');
  assert.equal(w.getComputedStyle(dialog).display,'none','closed dialog must not expose its footer or contents');
  dialog.setAttribute('open','');
  assert.equal(w.getComputedStyle(dialog).display,'flex');
  dialog.removeAttribute('open');
  assert.equal(w.getComputedStyle(dialog).display,'none','closing restores hidden layout');
  dom.window.close();
});

test('nested transform dialog escapes blocked ancestor and restores parent on close',()=>{const dom=new JSDOM('<dialog id="parent"><main><dialog id="child"><h3>Prefix and Suffix</h3><textarea></textarea><button>OK</button></dialog></main></dialog>',{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost'}),w=dom.window;w.HTMLDialogElement.prototype.show=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};w.eval(fs.readFileSync(require.resolve('../gui/modal-windows'),'utf8'));const parent=w.document.getElementById('parent'),child=w.document.getElementById('child');parent.showModal();child.showModal();assert.equal(parent.inert,true);assert.equal(child.parentElement,w.document.body);assert.ok(!child.parentElement.closest('[inert]'));child.querySelector('textarea').focus();assert.equal(w.document.activeElement,child.querySelector('textarea'));child.close();assert.equal(parent.inert,false);dom.window.close();});
test('Escape closes an open drop-down list first and its window only after that',()=>{
 const dom=new JSDOM('<dialog><select><option>One</option><option>Two</option></select></dialog>',{runScripts:'dangerously',pretendToBeVisual:true}),w=dom.window;
 w.Element.prototype.scrollIntoView=()=>{};w.HTMLDialogElement.prototype.show=w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
 w.eval(fs.readFileSync(require.resolve('../gui/modal-windows'),'utf8'));w.eval(fs.readFileSync(require.resolve('../gui/svg-select'),'utf8'));
 const dialog=w.document.querySelector('dialog'),{button}=w.SvgSelect.enhance(w.document.querySelector('select')),list=()=>w.document.querySelector('.svg-select-list'),escape=()=>w.document.activeElement.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
 dialog.showModal();button.click();assert.ok(list(),'the list is open');
 escape();assert.deepEqual([!!list(),dialog.open,w.document.activeElement===button],[false,true,true]);
 escape();assert.equal(dialog.open,false);dom.window.close();
});
test('Escape goes to the source menu before closing its floating dialog',()=>{
 const dom=new JSDOM('<dialog><div role="menu" class="ose-context-menu"><button>Paste</button></div></dialog>',{runScripts:'dangerously',pretendToBeVisual:true}),w=dom.window;
 w.HTMLDialogElement.prototype.show=function(){this.open=true;};
 w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
 w.eval(fs.readFileSync(require.resolve('../gui/modal-windows'),'utf8'));
 const dialog=w.document.querySelector('dialog'),menu=dialog.querySelector('[role=menu]');
 dialog.showModal();
 const escape=el=>el.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
 menu.addEventListener('keydown',event=>{event.preventDefault();event.stopPropagation();menu.remove();});
 escape(menu.firstChild);
 assert.equal(dialog.open,true);
 assert.equal(menu.isConnected,false);
 escape(dialog);
 assert.equal(dialog.open,false);
 w.close();
});
