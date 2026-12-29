'use strict';
// Compare the green frame with actual rendered pixels, rather than the
// estimated ink bounds used to construct that frame.
const {app}=require('electron'),assert=require('node:assert/strict'),path=require('node:path');
app.once('browser-window-created',(_,win)=>win.webContents.once('did-finish-load',async()=>{
  try{
    const run=code=>win.webContents.executeJavaScript(code),wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    await run(`(async()=>{while(appInitializing)await new Promise(r=>setTimeout(r,40));hideProjectHome();settings.unit='mm';autoSaveEnabled=false;editing=SourceModel.migrate({name:'Frame test',width_mm:100,height_mm:80,dpi:203,elements:[]});refreshEditorUI();})()`);
    const results=[];
    for(const text of ['A001','Kriangkrai','Agj']){
      await run(`editing.elements=[{type:'text',text:${JSON.stringify(text)},font_family:'Arial',font_size_pt:60,x_mm:20,y_mm:20}];editorSel=0;editorSelection=new Set([0]);renderEditorElements();drawEditorCanvas();`);
      await wait(100);
      const rect=await run(`(()=>{const r=liveOverlay().querySelector('[data-editor-overlay="0"] .sel').getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}})()`);
      await run(`liveOverlay().querySelector('[data-editor-overlay="0"]').style.visibility='hidden'`);await wait(80);
      const image=await win.webContents.capturePage(),size=image.getSize(),pixels=image.toBitmap(),scale=size.width/await run('innerWidth');
      let top=Infinity,bottom=-Infinity;
      for(let y=Math.max(0,Math.floor(rect.y*scale)-10);y<Math.min(size.height,Math.ceil((rect.y+rect.height)*scale)+10);y++)for(let x=Math.max(0,Math.floor(rect.x*scale));x<Math.min(size.width,Math.ceil((rect.x+rect.width)*scale));x++){
        const i=(y*size.width+x)*4;if(pixels[i]<90&&pixels[i+1]<90&&pixels[i+2]<90){top=Math.min(top,y);bottom=Math.max(bottom,y+1);}
      }
      assert.ok(Number.isFinite(top),text+' rendered pixels exist');
      const above=top/scale-rect.y,below=rect.y+rect.height-bottom/scale;
      assert.ok(Math.abs(above-below)<3,`${text}: top ${above}, bottom ${below}`);results.push({text,above,below});
    }
    console.log(JSON.stringify(results));app.exit(0);
  }catch(error){console.error(error.stack||error);app.exit(1);}
}));
const root=process.env.QLABEL_TEST_APP_ROOT||path.resolve(__dirname,'..');
require(path.join(root,'gui/startup-association')).startRegistration=()=>null;
require(path.join(root,'gui/main'));
