'use strict';
// Electron runtime: multiline text with per-character formatting stays inside the selection frame, narrower or wider than its box.
const {app}=require('electron');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-run-frame-'));
const documents=path.join(profile,'Documents');fs.mkdirSync(documents);
app.setPath('appData',profile);app.setPath('documents',documents);
const text='TEST\nZT411\nขนาด กว้าง 10cm, สูง 6.32 cm';
const fixture={name:'Runs fixture',width_mm:100,height_mm:60,dpi:600,elements:[{type:'text',text,text_align:'center',text_wrap:false,font_family:'Arial',font_size_pt:11.5,x_mm:20,y_mm:10,text_box_width_mm:30,text_runs:[{start:0,end:text.length,font_size_pt:16.5}]}]};
fs.writeFileSync(path.join(documents,'Runs fixture.json'),JSON.stringify(fixture));
fs.mkdirSync(path.join(profile,'Bratender'),{recursive:true});
fs.writeFileSync(path.join(profile,'Bratender','settings.json'),JSON.stringify({autoSaveEnabled:false,printer:'Fixture printer'}));
const timer=setTimeout(()=>{console.error('Run frame runtime timed out');app.exit(1);},90000);
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
app.on('browser-window-created',(_,win)=>{
  win.on('show',()=>win.hide());
  win.webContents.setBackgroundThrottling(false);
  win.webContents.once('did-finish-load',async()=>{
    try{
      win.webContents.on('console-message',(_,level,message)=>{if(level>=2)console.error('renderer: '+message);});
      const run=code=>win.webContents.executeJavaScript(code);
      for(let i=0;i<200;i++){if(await run('!appInitializing'))break;await wait(50);}
      const results=[],failures=[];
      for(const align of ['center','right','left'])for(const box of [30,90]){
        await run(`(async()=>{document.getElementById('canvasTextEditor')?.blur();await new Promise(r=>setTimeout(r,150));hideProjectHome();const t=await window.zebra.loadTemplateRaw('Runs fixture.json');t.elements[0].text_align='${align}';t.elements[0].text_box_width_mm=${box};openEditor(t);editorSel=0;editorSelection=new Set([0]);drawEditorCanvas();})()`);
        await wait(300);
        const measure=()=>run(`(()=>{const svg=liveOverlay(),sel=svg.querySelector('[data-editor-overlay="0"] .sel')||svg.querySelector('[data-editor-overlay="0"] [data-hit="0"]'),f=sel?sel.getBoundingClientRect():{left:NaN,right:NaN,html:svg.querySelector('[data-editor-overlay="0"]')?.innerHTML.slice(0,300)},r=[...svg.querySelectorAll('[data-label-element="0"] text')].filter(n=>n.textContent.trim()).map(n=>n.getBoundingClientRect()),i=document.getElementById('canvasTextEditor')?.getBoundingClientRect();return{html:f.html,frame:[f.left,f.right],drawn:[Math.min(...r.map(a=>a.left)),Math.max(...r.map(a=>a.right))],input:i?[i.left,i.right]:null};})()`);
        const selected=await measure();
        await run('focusTextProperty(0,false)');await wait(400);
        const editingState=await measure();
        results.push({align,box,selected,editing:editingState});
        if(selected.drawn[0]<selected.frame[0]-4||selected.drawn[1]>selected.frame[1]+4)failures.push(`${align}/${box}: text outside frame`);
        const widest=align==='right'?1:0;
        if(Math.abs(editingState.input[widest]-editingState.drawn[widest])>6)failures.push(`${align}/${box}: editor not over text`);
      }
      console.log(JSON.stringify(results));
      assert.deepEqual(failures,[]);
      console.log('passed');clearTimeout(timer);app.exit(0);
    }catch(error){console.error(error.message||error);clearTimeout(timer);app.exit(1);}
  });
});
require('../gui/main');
