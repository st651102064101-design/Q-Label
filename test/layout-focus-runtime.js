'use strict';
const {app}=require('electron'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
app.setPath('appData',fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-layout-focus-')));
const output=path.join(__dirname,'../test-results/layout-focus');fs.mkdirSync(output,{recursive:true});
const timer=setTimeout(()=>{console.error('Layout focus runtime timed out');app.exit(1);},60000);
// Automatic layout derives the label size and pairs opposite margins. Manual layout unlocks all eight fields.
const modes=[
  {manual:false,open:['pageTop','pageLeft','pageGapX','pageGapY'],locked:['edW','edH','pageBottom','pageRight']},
  {manual:true,open:['pageTop','pageLeft','pageBottom','pageRight','edW','edH','pageGapX','pageGapY'],locked:[]}
];
app.on('browser-window-created',(_event,win)=>{const hide=()=>win.hide();win.on('show',hide);win.webContents.setBackgroundThrottling(false);win.webContents.on('console-message',(_event,level,message)=>{if(level>=3)console.error(message);});win.webContents.once('did-finish-load',async()=>{try{
  const run=code=>win.webContents.executeJavaScript(code),wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  // The page acts as in the focused window without taking the keyboard, so every focus event below is a real one.
  const cdp=win.webContents.debugger;if(!cdp.isAttached()){cdp.attach('1.3');await cdp.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});}
  const until=async(read,ready,what)=>{let state;for(let i=0;i<60;i++){state=await read();if(ready(state))return state;await wait(50);}assert.fail(what+': '+JSON.stringify(state));};
  const distance={pageTop:'editing.page.top_mm',pageLeft:'editing.page.left_mm',pageBottom:'editing.page.bottom_mm',pageRight:'editing.page.right_mm',edW:'editing.width_mm',edH:'editing.height_mm',pageGapX:'editing.page.gap_x_mm',pageGapY:'editing.page.gap_y_mm'},fields=Object.keys(distance);
  const guide=(index=0)=>run(`(()=>{
    const p=document.querySelector('#pageSetupDialog .modal-paper-preview'),all=p.querySelectorAll('[data-layout-dimension]'),g=all[${index}],focus=document.activeElement.id,n=(node,name)=>Number(node.getAttribute(name));if(!g)return {count:0,focus};
    const span=g.querySelector('[data-measure-span]'),scale=n(p.querySelector('svg > rect:nth-of-type(2)'),'width')/editing.page.width_mm;
    return {count:all.length,focus,field:g.dataset.layoutDimension,extensions:g.querySelectorAll('[data-dimension-extension][stroke-dasharray="2 2"]').length,external:g.querySelectorAll('[data-external-arrow][marker-end]').length,inside:span.hasAttribute('marker-start')&&span.hasAttribute('marker-end'),
      drawnHeads:[...g.querySelectorAll('[marker-start],[marker-end]')].every(line=>['marker-start','marker-end'].every(name=>!line.hasAttribute(name)||p.querySelector(line.getAttribute(name).slice(4,-1)))),mm:Math.hypot(n(span,'x2')-n(span,'x1'),n(span,'y2')-n(span,'y1'))/scale};
  })()`);
  const checkGuide=async(state,field,focus,count)=>{
    const mm=await run(distance[field]);
    assert.equal(state.count,count);assert.equal(state.field,field);assert.equal(state.focus,focus);assert.equal(state.extensions,2);
    assert.ok(Math.abs(state.mm-mm)<.01,field+' shows its own distance of '+mm+' mm, not '+state.mm);
    assert.ok(state.external===2||state.inside,field+' has two arrows');assert.ok(state.drawnHeads,field+' arrow heads are drawn');
  };
  const measures=async(field,why)=>{
    const state=await until(guide,s=>s.field===field,field+' '+why);
    const paired=await run('editing.page.manual_template')?null:({pageTop:'pageBottom',pageLeft:'pageRight'})[field];
    await checkGuide(state,field,field,paired?2:1);
    if(paired)await checkGuide(await guide(1),paired,field,2);
    return state;
  };
  const focus=field=>run(`document.getElementById(${JSON.stringify(field)}).focus();0`);
  const click=async field=>{
    const at=await run(`(()=>{const n=document.getElementById(${JSON.stringify(field)});n.scrollIntoView({block:'center'});const r=n.getBoundingClientRect(),x=Math.round(r.x+r.width/4),y=Math.round(r.y+r.height/2);return {x,y,hit:document.elementFromPoint(x,y)===n};})()`);
    assert.ok(at.hit,field+' is visible for the mouse');for(const type of ['mouseMove','mouseDown','mouseUp'])win.webContents.sendInputEvent({type,x:at.x,y:at.y,button:'left',clickCount:1});
  };
  for(let i=0;i<100;i++){if(await run('!appInitializing'))break;await wait(100);}
  const captured=new Set();
  for(const {manual,open,locked} of modes){
  assert.deepEqual([...open,...locked].sort(),[...fields].sort(),'the fixture covers all eight fields');
  await run(`(async()=>{window.prepareHotReload=()=>false;hideProjectHome();autoSaveEnabled=false;settings.unit='in';if(document.getElementById('pageSetupDialog').open)await document.getElementById('setupCancel').onclick();editing={name:'Layout focus fixture',width_mm:49.53,height_mm:50.8,dpi:203,elements:[],label_shape:'rounded',corner_radius_mm:3.175,stock:{printer_type:'Roll',type:'die-cut'},page:{enabled:true,width_mm:101.6,height_mm:101.6,rows:2,columns:2,left_mm:1.27,right_mm:1.27,top_mm:0,bottom_mm:0,gap_x_mm:0,gap_y_mm:0,manual_template:${manual},manual_gap:true}};refreshEditorUI();updateMeasureLabels();drawEditorCanvas();document.getElementById('pageSetupOpen').click();document.getElementById('tabLayout').click();return 0;})()`);await wait(150);
  await run("document.activeElement?.blur();0");await wait(100);
  await until(guide,s=>s.count===0||s.focus===s.field,'initial measurement tracks the focused field');
  const before=await run('JSON.stringify(editing)');
  for(const field of open){
    await focus(field);const state=await measures(field,'shows its measurement');
    if(['pageTop','pageBottom','pageGapX','pageGapY'].includes(field)){assert.ok(state.mm<.01);assert.equal(state.external,2,'zero distances stay visible');}
    if(captured.has(field))continue;captured.add(field);
    const bounds=await run(`(()=>{const r=document.getElementById('pageSetupDialog').getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),width:Math.round(r.width),height:Math.round(r.height)};})()`);
    win.removeListener('show',hide);win.showInactive();await run('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');await wait(150);fs.writeFileSync(path.join(output,field+'.png'),(await win.webContents.capturePage(bounds)).toPNG());win.hide();win.on('show',hide);
  }
  for(const field of locked){
    // The measurement of the field before must not stay behind when the user clicks a field that takes no focus.
    await focus('pageLeft');await measures('pageLeft','is measured before the click on '+field);await click(field);
    const state=await until(guide,s=>s.count===0,'a click on the locked '+field+' clears the measurement');
    assert.notEqual(state.focus,field);assert.equal(await run(`document.getElementById(${JSON.stringify(field)}).disabled`),true,field+' is locked');
  }
  assert.equal(await run('JSON.stringify(editing)'),before,'focus does not mutate document');
  if(manual)continue;
  // The label size is derived in this mode, so the labels make room for a wider gap.
  await run(`(()=>{const n=document.getElementById('pageGapX');n.focus();n.value='0.2';n.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await until(()=>run(`editing.page.gap_x_mm`),mm=>mm===5.08,'live gap edit in inches');await until(guide,s=>s.field==='pageGapX'&&Math.abs(s.mm-5.08)<.01,'the measurement follows the edited gap');await measures('pageGapX','keeps its measurement during the edit');
  }
  assert.deepEqual([...captured].sort(),[...fields].sort(),'every field was measured and captured');
  await focus('pageGapX');await measures('pageGapX','is measured before the blur');
  await run(`document.activeElement.blur();0`);await until(guide,s=>s.count===0,'blur clears measurement');
  await focus('pageGapX');await measures('pageGapX','is measured before the tab change');
  await run(`document.getElementById('tabPage').click();0`);await until(guide,s=>s.count===0,'a tab change clears measurement');
  console.log('PASS all eight focus guides, dashed references, zero arrows, locked fields without focus or guide, live inch gap edit, focus immutability, blur and tab cleanup; captures '+output);clearTimeout(timer);app.exit(0);
}catch(error){console.error(error.stack);clearTimeout(timer);app.exit(1);}});});
require('../gui/main');
