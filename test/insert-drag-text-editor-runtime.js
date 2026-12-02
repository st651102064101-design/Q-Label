'use strict';
// Electron runtime check (npx electron test/insert-drag-text-editor-runtime.js): a tool dragged from the Insert tab onto the label is
// dropped even while the on-canvas text editor is open. The editor box sits over the label outside its frame and used to take the drop.
const {app}=require('electron'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
app.setPath('appData',fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-insert-drag-')));
const timer=setTimeout(()=>{console.error('timeout');app.exit(1);},120000);
app.on('browser-window-created',(_e,win)=>{
  win.webContents.once('did-finish-load',async()=>{
    try{
      win.setSize(1500,900);win.show();win.focus();
      const wc=win.webContents,run=code=>wc.executeJavaScript(code),wait=ms=>new Promise(r=>setTimeout(r,ms));
      for(let i=0;i<200&&await run('appInitializing');i++)await wait(50);
      const drag=async(tool,openEditor)=>{
        await run("for(const n of document.querySelectorAll('#canvasTextEditor,#canvasTextSelection,#canvasTextCaret'))n.remove();");await wait(600);
        await run(`window.prepareHotReload=()=>false;hideProjectHome();autoSaveEnabled=false;editing={name:'u',width_mm:100,height_mm:60,dpi:203,elements:[{type:'text',label:'T',x_mm:5,y_mm:5,width_mm:30,height_mm:6,text:'Hello',font_family:'Arial',font_size_pt:12}],values:{}};editorSel=null;editorSelection=new Set();refreshEditorUI();drawEditorCanvas();
          [...document.querySelectorAll('.ribbon-tab,[role=tab]')].find(t=>t.textContent.trim()==='Insert')?.click();${openEditor?'editorSel=0;editorSelection=new Set([0]);refreshEditorUI();drawEditorCanvas();focusTextProperty(0,true,null,null);':''}`);
        await wait(900);
        const open=await run("!!document.getElementById('canvasTextEditor')?.isConnected");assert.equal(open,openEditor,'editor state '+tool+' wanted '+openEditor);
        const pts=await run(`(()=>{const b=[...document.querySelectorAll('[data-insert-tool="${tool}"]')].find(x=>x.getClientRects().length),br=b.getBoundingClientRect(),r=document.querySelector('.canvaswrap > svg').getBoundingClientRect();return {from:{x:Math.round(br.x+br.width/2),y:Math.round(br.y+br.height/2)},to:{x:Math.round(r.x+r.width*.6),y:Math.round(r.y+r.height*.6)}}})()`);
        if(!wc.debugger.isAttached())wc.debugger.attach('1.3');
        let data=null;const onMessage=(_ev,method,params)=>{if(method==='Input.dragIntercepted')data=params.data;};wc.debugger.on('message',onMessage);
        await wc.debugger.sendCommand('Input.setInterceptDrags',{enabled:true});
        const mouse=(type,p,extra={})=>wc.debugger.sendCommand('Input.dispatchMouseEvent',{type,x:p.x,y:p.y,button:'left',clickCount:1,...extra});
        await mouse('mouseMoved',pts.from);await mouse('mousePressed',pts.from,{buttons:1});
        for(let i=1;i<=10;i++){await mouse('mouseMoved',{x:Math.round(pts.from.x+(pts.to.x-pts.from.x)*i/10),y:Math.round(pts.from.y+(pts.to.y-pts.from.y)*i/10)},{buttons:1});await wait(40);}
        await wait(300);assert.ok(data,'the drag starts');
        for(const type of ['dragEnter','dragOver'])await wc.debugger.sendCommand('Input.dispatchDragEvent',{type,x:pts.to.x,y:pts.to.y,data});
        await wc.debugger.sendCommand('Input.dispatchDragEvent',{type:'drop',x:pts.to.x,y:pts.to.y,data});
        await mouse('mouseReleased',pts.to,{buttons:0});await wait(700);
        wc.debugger.removeListener('message',onMessage);await wc.debugger.sendCommand('Input.setInterceptDrags',{enabled:false});
        return run('editing.elements.map(e=>e.type)');
      };
      for(const tool of ['box','text','line']){
        assert.deepEqual(await drag(tool,false),['text',tool],tool+' dropped without the editor');
        assert.deepEqual(await drag(tool,true),['text',tool],tool+' dropped while the text editor is open');
      }
      console.log('PASS');clearTimeout(timer);app.exit(0);
    }catch(e){console.error(e.stack);clearTimeout(timer);app.exit(1);}
  });
});
require(path.join(__dirname,'..','gui/main'));
