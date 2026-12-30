'use strict';
// Windows display scale 150 %: the light part of both rulers starts and ends at the painted paper, in screen pixels read from the picture.
// Run: NODE_OPTIONS=--require=./test/helpers/isolated-electron.cjs electron test/ruler-screen-scale-runtime.js
const {app}=require('electron'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
app.commandLine.appendSwitch('force-device-scale-factor','1.5');app.setPath('appData',fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-ruler-screen-')));
const timer=setTimeout(()=>{console.error('Ruler screen scale timed out');app.exit(1);},50000);let started=false;
app.on('browser-window-created',(_event,win)=>{win.webContents.setBackgroundThrottling(false);win.webContents.on('did-finish-load',async()=>{try{
  const run=code=>win.webContents.executeJavaScript(code),pause=ms=>new Promise(done=>setTimeout(done,ms));
  if(started||!await run("typeof appInitializing!=='undefined'"))return;started=true;win.setSize(1280,800);
  await win.webContents.insertCSS('.edbar{box-shadow:none!important}.template-filmstrip-shell,#previewZoomControl,#rulerPointerMarkers{opacity:0!important}');
  await run(`(async()=>{while(appInitializing)await new Promise(done=>setTimeout(done,30));hideProjectHome();autoSaveEnabled=false;editorGrid.show=false;RulerVisibility.applyRulerVisibility(true);settings.unit='mm';
    editing={name:'Screen scale',width_mm:73.3,height_mm:31.7,dpi:203,unit:'mm',margin_mm:{left:0,top:0},elements:[],values:{}};drawEditorCanvas();fitPreviewPage();window.FIT={zoom:previewZoom,x:previewPan.x,y:previewPan.y};})()`);
  const edges=[];let box=null;
  for(const [zoom,dx,dy] of [[.9,0,0],[.83,7,5],[.71,-11,3],[.64,13,-6],[.77,4,9],[.58,-5,-9],[.86,9,2],[.69,2,7]]){
    const g=await run(`(async()=>{const frame=el('previewFrame'),wrap=frame.querySelector('.canvaswrap'),svg=wrap.querySelector('svg');previewZoom=previewZoomTarget=FIT.zoom*${zoom};previewPan.x=FIT.x+${dx};previewPan.y=FIT.y+${dy};sizePreviewCanvas(frame,wrap,svg);drawPreviewRuler();await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(done,60))));
      const r=frame.getBoundingClientRect(),paper=previewPaperScreenRect(frame,svg),ruler=el('previewRuler'),left=document.getElementById('previewLeftRuler'),b=left.getBoundingClientRect();return {dpr:devicePixelRatio,top:r.top+Number(ruler.dataset.pointerTop),left:b.left,paper,rows:left.height,height:b.height};})()`);
    box=[g.rows,g.height*g.dpr];const image=await win.webContents.capturePage(),bits=image.toBitmap(),size=image.getSize(),width=Math.round(Math.sqrt(bits.length/4*size.width/size.height)),px=(x,y)=>bits[(y*width+x)*4+2],d=g.dpr;
    const middleX=Math.round((g.paper.left+g.paper.width*.45)*d),middleY=Math.round((g.paper.top+g.paper.height*.45)*d),row=Math.round(g.top*d)+1,column=Math.round(g.left*d)+1;
    // From the middle of the paper outwards: the last pixel that is more than half white, and the last pixel of the light range of the ruler (243; 209 outside).
    const last=(value,limit)=>{let k=0;while(k<2000&&value(k+1)>limit)k++;return k;},ground=px(Math.round((g.paper.left-6)*d),middleY),half=(255+ground)/2;
    for(const [name,paperAt,rulerAt] of [['left',k=>px(middleX-k,middleY),k=>px(middleX-k,row)],['right',k=>px(middleX+k,middleY),k=>px(middleX+k,row)],['top',k=>px(middleX,middleY-k),k=>px(column,middleY-k)],['bottom',k=>px(middleX,middleY+k),k=>px(column,middleY+k)]])edges.push([name,zoom,last(paperAt,half),last(rulerAt,226),[1,2].map(k=>rulerAt(last(rulerAt,226)+k))]);
  }
  const off=edges.filter(([,,paper,ruler])=>paper!==ruler),blurred=edges.filter(edge=>edge[4][0]!==209);console.log(JSON.stringify({edges:edges.length,off,blurred,box}));
  assert.ok(edges.every(edge=>edge[2]>40),'the paper is visible');assert.deepEqual([off,blurred],[[],[]],'the light part of the ruler does not end at the paper');
  assert.ok(Math.abs(box[0]-box[1])<.01,'the left ruler is drawn pixel by pixel: '+box);console.log('PASS rulers at 150 %');clearTimeout(timer);app.exit(0);
}catch(error){console.error(error.stack||error);clearTimeout(timer);app.exit(1);}});});
require('../gui/main');
