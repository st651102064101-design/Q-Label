'use strict';
const {app}=require('electron'),fs=require('fs'),os=require('os'),path=require('path');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-phase2-'));
for(const name of ['documents','desktop','appData','userData','sessionData'])app.setPath(name,dir);
require('../gui/startup-association').startRegistration=()=>null;
setTimeout(()=>app.exit(2),90000).unref();
app.on('browser-window-created',(_,win)=>{win.setOpacity(0);win.show=()=>win.showInactive();win.webContents.setBackgroundThrottling(false);win.webContents.once('did-finish-load',async()=>{try{
const result=await win.webContents.executeJavaScript(`(async()=>{
while(appInitializing)await new Promise(r=>setTimeout(r,30));hideProjectHome();autoSaveEnabled=false;editorGrid.snap=false;const output=[];
for(const align of ['left','center','right','justify','distributed'])for(const shift of [false,true])for(const anchor of ['w','e']){
editing={name:'Fixture',width_mm:150,height_mm:100,dpi:203,margin_mm:{left:0,top:0},elements:[{type:'text',text:'ABC DEF',font_family:'Arial',font_size_pt:14,x_mm:30,y_mm:30,text_align:align,text_fixed_width:true,text_box_width_mm:30,text_box_height_mm:10,text_wrap:false}],values:{}};current=null;editorSel=0;editorSelection=new Set([0]);refreshEditorUI();drawEditorCanvas();
const handle=liveOverlay().querySelector('.handle-hit[data-anchor="'+anchor+'"]'),rect=handle.getBoundingClientRect(),x=rect.left+rect.width/2,y=rect.top+rect.height/2,delta=anchor==='w'?-35:35;
handle.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,buttons:1,clientX:x,clientY:y,shiftKey:shift}));window.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,button:0,buttons:1,clientX:x+delta,clientY:y,shiftKey:shift}));await new Promise(r=>setTimeout(r,80));window.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,button:0,clientX:x+delta,clientY:y,shiftKey:shift}));await new Promise(r=>setTimeout(r,80));
const element=editing.elements[0];output.push({align,shift,anchor,width:element.text_box_width_mm,scale:element.text_scale_x||1});
if(shift?element.text_scale_x<=1:element.text_box_width_mm<=30)throw Error('Resize failed '+JSON.stringify(output.at(-1)));
}
for(const anchor of ['nw','ne','sw','se']){
 editing={name:'QR',width_mm:150,height_mm:100,dpi:203,margin_mm:{left:0,top:0},elements:[{type:'qrcode',text:'BOX-001',width_mm:20,height_mm:20,x_mm:50,y_mm:40}],values:{}};current=null;editorSel=0;editorSelection=new Set([0]);refreshEditorUI();drawEditorCanvas();
 const handle=liveOverlay().querySelector('.handle-hit[data-anchor="'+anchor+'"]'),rect=handle.getBoundingClientRect(),x=rect.left+rect.width/2,y=rect.top+rect.height/2,dx=anchor.endsWith('w')?-30:30,dy=anchor.startsWith('n')?-30:30;
 handle.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,buttons:1,clientX:x,clientY:y}));window.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,buttons:1,clientX:x+dx,clientY:y+dy}));await new Promise(r=>setTimeout(r,80));window.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,button:0,clientX:x+dx,clientY:y+dy}));await new Promise(r=>setTimeout(r,80));
 const qr=editing.elements[0],box=LabelPreview.computeBoxes(editing,sampleData(editing))[0];output.push({type:'qrcode',anchor,width:box.w,height:box.h});if(!(box.w>20&&Math.abs(box.w-box.h)<.01))throw Error('QR resize '+JSON.stringify(output.at(-1)));
}return output})()`);console.log(JSON.stringify(result));app.exit(0);
}catch(e){console.error(e.stack);app.exit(1)}})});require('../gui/main');
