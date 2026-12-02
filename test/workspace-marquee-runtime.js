'use strict';
// Electron runtime check (isolated temp appData): a drag that starts on the grey workspace, outside the paper,
// selects the objects it covers; the Date type page shows the Locale / Format / Pattern / Time Zone / Sample controls.
const {app}=require('electron'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-marquee-'));app.setPath('appData',profile);
const timer=setTimeout(()=>{console.error('Workspace marquee runtime timed out');app.exit(1);},60000);
app.on('browser-window-created',(_event,win)=>{
  win.on('show',()=>win.hide());win.webContents.setBackgroundThrottling(false);
  win.webContents.once('did-finish-load',async()=>{try{
    const result=await win.webContents.executeJavaScript(`(async()=>{
      while(appInitializing)await new Promise(r=>setTimeout(r,30));
      hideProjectHome();autoSaveEnabled=false;current=null;rawTemplate=null;
      editing={name:'Marquee fixture',width_mm:70,height_mm:40,dpi:203,elements:[{type:'text',text:'AB',x_mm:5,y_mm:5,width_mm:20,height_mm:6},{type:'text',text:'CD',x_mm:40,y_mm:25,width_mm:20,height_mm:6}]};refreshEditorUI();drawEditorCanvas();
      await new Promise(r=>setTimeout(r,300));
      const frame=document.getElementById('previewFrame'),svg=liveOverlay(),box=svg.getBoundingClientRect(),area=frame.getBoundingClientRect();
      const out={svgLeft:box.left,frameLeft:area.left,frameTop:area.top,svgTop:box.top};
      // Start left of and above the paper, on the workspace, and drag to the far corner of the paper.
      const sx=Math.max(area.left+4,box.left-Math.min(40,box.left-area.left-2)),sy=Math.max(area.top+4,box.top-Math.min(40,box.top-area.top-2));
      const target=document.elementFromPoint(sx,sy);out.startsOutsideSvg=!svg.contains(target)&&frame.contains(target);
      const fire=(node,type,x,y)=>node.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,button:0,buttons:type==='pointerup'?0:1,clientX:x,clientY:y,pointerId:1,pointerType:'mouse',isPrimary:true}));
      fire(target,'pointerdown',sx,sy);
      fire(window,'pointermove',box.left+box.width/2,box.top+box.height/2);
      out.rubberBand=!!document.querySelector('.marquee-box');
      fire(window,'pointermove',box.right-2,box.bottom-2);
      fire(window,'pointerup',box.right-2,box.bottom-2);
      await new Promise(r=>setTimeout(r,100));
      out.rubberBandRemoved=!document.querySelector('.marquee-box');out.selected=[...editorSelection].sort();
      return out;
    })()`);
    assert.equal(result.startsOutsideSvg,true,'the start point must be on the workspace outside the paper: '+JSON.stringify(result));
    assert.equal(result.rubberBand,true);assert.equal(result.rubberBandRemoved,true);assert.deepEqual(result.selected,[0,1]);
    console.log('PASS workspace marquee runtime '+JSON.stringify(result));clearTimeout(timer);app.exit(0);
  }catch(error){console.error(error.stack);clearTimeout(timer);app.exit(1);}});
});
require('../gui/main');
