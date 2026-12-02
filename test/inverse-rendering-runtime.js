'use strict';
const {app}=require('electron'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
app.setPath('appData',fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-inverse-rendering-')));
const timeout=setTimeout(()=>{console.error('Inverse rendering runtime timed out');app.exit(1);},60000);
app.on('browser-window-created',(_event,win)=>{win.webContents.once('did-finish-load',async()=>{
  try{
    const run=code=>win.webContents.executeJavaScript(code),wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    for(let i=0;i<200&&await run('appInitializing');i++)await wait(50);
    await run(`window.prepareHotReload=()=>false;hideProjectHome();autoSaveEnabled=false;current=null;editing=SourceModel.migrate({name:'Inverse Thai',width_mm:90,height_mm:45,dpi:203,margin_mm:{left:0,top:0,right:0,bottom:0},elements:[{type:'inverse',x_mm:5,y_mm:8,width_mm:55,height_mm:22},{type:'text',text:'ฟฟฟฟฟฟไดฟได',x_mm:8,y_mm:9,font_family:'Arial',font_size_pt:28,text_box_width_mm:65}]});editorSel=1;editorSelection=new Set([1]);refreshEditorUI();drawEditorCanvas();`);
    win.show();await wait(200);
    const rendering=await run(`(()=>{const svg=liveOverlay(),normal=svg.querySelector('[data-label-element="1"]'),inverted=svg.querySelector('[data-inverse-element="1"]'),use=inverted?.querySelector('use');return{normal:normal?.id.replace(/^label-element-[a-z0-9]+-/,'label-element-'),use:use?.getAttribute('href')?.replace(/^#label-element-[a-z0-9]+-/,'#label-element-'),filter:use?.getAttribute('filter')?.replace(/inverse-filter-[a-z0-9]+-/,'inverse-filter-'),nestedText:inverted?.querySelectorAll('text').length}})()`);
    assert.deepEqual(rendering,{normal:'label-element-1',use:'#label-element-1',filter:'url(#inverse-filter-1)',nestedText:0},'inverse uses the same Thai text artwork rather than a second scaled text layout');
    await run(`armSidebarPlacement(document.body,{kind:'tool',value:'inverse'});`);
    const reverse=await run(`(()=>{const svg=liveOverlay(),toScreen=(x,y)=>{const p=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());return{x:Math.round(p.x),y:Math.round(p.y)}};return{start:toScreen(58,27),end:toScreen(14,12)}})()`);
    await run(`(()=>{const frame=document.getElementById('previewFrame'),fire=(target,type,point)=>target.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,button:0,buttons:type==='pointerup'?0:1,clientX:point.x,clientY:point.y}));fire(frame,'pointerdown',${JSON.stringify(reverse.start)});fire(window,'pointermove',${JSON.stringify(reverse.end)});fire(window,'pointerup',${JSON.stringify(reverse.end)});})()`);await wait(160);
    const placed=await run(`(()=>{const item=editing.elements.find((element,index)=>index>0&&element.type==='inverse');return{count:editing.elements.length,type:item?.type,w:item?.width_mm,h:item?.height_mm}})()`);
    assert.equal(placed.count,3);assert.equal(placed.type,'inverse');assert.ok(placed.w>40&&placed.h>14,'a lower-right to upper-left drag retains its requested size');
    console.log('PASS inverse rendering and reverse placement runtime '+JSON.stringify({rendering,placed}));clearTimeout(timeout);app.exit(0);
  }catch(error){console.error(error.stack);clearTimeout(timeout);app.exit(1);}
});});
require(path.join(process.env.QLABEL_TEST_APP_ROOT||path.join(__dirname,'..'),'gui/main'));
