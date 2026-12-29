'use strict';
const {app}=require('electron'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
app.setPath('appData',fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-layer-panel-')));
const timer=setTimeout(()=>app.exit(1),60000);
app.on('browser-window-created',(_,win)=>win.webContents.once('did-finish-load',async()=>{try{ win.webContents.on('console-message',(_e,level,message)=>{if(level>=3)console.error(message);});
 await win.webContents.executeJavaScript(`(async()=>{while(appInitializing)await new Promise(r=>setTimeout(r,30));hideProjectHome();autoSaveEnabled=false;editing={width_mm:60,height_mm:40,dpi:203,elements:[{type:'box',label:'Box 1',x_mm:3,y_mm:3,width_mm:10,height_mm:4}]};editorSel=0;editorSelection=new Set([0]);refreshEditorUI();LayerManager.show();})()`);
 await win.webContents.executeJavaScript(`(()=>{
   drawEditorCanvas();
   const frame=document.getElementById('previewFrame');
   const hit=frame.querySelector('.hit[data-hit="0"]');
   hit.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2,clientX:100,clientY:180}));
   const menu=document.querySelector('[aria-label="Object actions"]');
   const layer=[...menu.querySelectorAll('button')].find(button=>button.querySelector('.ocm-label')?.textContent==='Layer');
   if(menu.hidden||!layer)throw Error('Layer context action unavailable');
   layer.dispatchEvent(new PointerEvent('pointerenter'));
   const submenu=document.querySelector('.ql-layer-submenu');
   if(submenu.hidden)throw Error('Layer submenu did not open');
   [...submenu.querySelectorAll('button')].find(button=>button.textContent.includes('Show layers')).click();
   if(!menu.hidden||!submenu.hidden||menu.matches(':popover-open')||layer.getAttribute('aria-expanded')!=='false')throw Error('Layer menus remained open after Show layers');
   if(!document.querySelector('.ql-layer-panel').hidden)throw Error('Show layers did not toggle the open panel');
   LayerManager.show();
 })()`);
 const results=[];for(const [width,height]of [[1200,800],[900,650]]){win.setSize(width,height);await new Promise(r=>setTimeout(r,180));results.push(await win.webContents.executeJavaScript(`(()=>{const panel=document.querySelector('.ql-layer-panel'),box=panel.getBoundingClientRect(),pane=document.querySelector('.preview-pane').getBoundingClientRect(),zoom=document.getElementById('previewZoomControl').getBoundingClientRect();if(pane.right>box.left+1||zoom.right>box.left+1)throw Error('Layers covers workspace controls');if(box.bottom>innerHeight||box.top<document.querySelector('.edbar').getBoundingClientRect().bottom)throw Error('Layers outside viewport');const before=pane.width;panel.querySelector('header button').click();const closed=document.querySelector('.preview-pane').getBoundingClientRect().width;if(closed<=before)throw Error('Close did not restore workspace');LayerManager.show();return {panel:{x:box.x,width:box.width,bottom:box.bottom},previewWidth:before,closedWidth:closed,zoomRight:zoom.right};})()`));}
 assert.equal(results.length,2);console.log('PASS docked Layers '+JSON.stringify(results));clearTimeout(timer);app.exit(0);
 }catch(e){console.error(e.stack);clearTimeout(timer);app.exit(1);}}));require('../gui/main');
