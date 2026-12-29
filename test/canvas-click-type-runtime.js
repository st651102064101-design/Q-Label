'use strict';
const {app}=require('electron'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
app.setPath('appData',fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-click-type-')));
const timeout=setTimeout(()=>{console.error('Click-to-type runtime timed out');app.exit(1);},60000);
app.on('browser-window-created',(_event,win)=>{win.webContents.on('console-message',(_e,level,message)=>{if(level>=2)console.error('Renderer:',message);});win.webContents.once('did-finish-load',async()=>{
  try{
    const run=code=>win.webContents.executeJavaScript(code),wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    for(let i=0;i<200&&await run('appInitializing');i++)await wait(50);
    await run(`window.prepareHotReload=()=>false;hideProjectHome();autoSaveEnabled=false;current=null;editing=SourceModel.migrate({name:'Click typing',width_mm:100,height_mm:100,dpi:203,margin_mm:{left:0,top:0},elements:[]});editorSel=null;editorSelection=new Set();refreshEditorUI();drawEditorCanvas();document.querySelector('.data-edit-tool-toggle').click();`);
    win.show();win.focus();await wait(200);
    const click=async(x,y)=>{
      const p=await run(`(()=>{const svg=liveOverlay(),p=new DOMPoint(${x},${y}).matrixTransform(svg.getScreenCTM());return{x:Math.round(p.x),y:Math.round(p.y)};})()`);
      win.webContents.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,...p});win.webContents.sendInputEvent({type:'mouseUp',button:'left',clickCount:1,...p});await wait(150);
    };
    await click(20,25);
    assert.equal(await run('document.activeElement.id'),'canvasTextEditor','paper click keeps the typing caret focused');
    assert.equal(await run(`(()=>{const node=document.createElementNS('http://www.w3.org/2000/svg','g');node.dataset.overflowHighlight='0';liveOverlay().append(node);const visible=getComputedStyle(node).display!=='none';node.remove();return visible;})()`),false,'overflow warning is hidden while typing');
    assert.equal(await run(`(()=>{const e=new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true,cancelable:true});document.activeElement.dispatchEvent(e);return e.defaultPrevented;})()`),false,'IME confirmation is not intercepted');
    await win.webContents.insertText('สวัสดี');
    win.webContents.sendInputEvent({type:'keyDown',keyCode:'Enter'});win.webContents.sendInputEvent({type:'char',keyCode:'\r'});win.webContents.sendInputEvent({type:'keyUp',keyCode:'Enter'});
    await win.webContents.insertText('บรรทัดสอง');await wait(80);
    const first=await run(`(()=>{const e=document.getElementById('canvasTextEditor');return{value:e?.value,active:document.activeElement.id,height:e?.clientHeight,scrollHeight:e?.scrollHeight};})()`);
    assert.equal(first.value,'สวัสดี\nบรรทัดสอง');assert.equal(first.active,'canvasTextEditor');assert.ok(first.height>=first.scrollHeight-1,'both text lines fit visibly');
    await click(65,65);
    assert.equal(await run('document.activeElement.id'),'canvasTextEditor','a second paper click opens the next typing point');
    await win.webContents.insertText('Second position');
    win.webContents.sendInputEvent({type:'keyDown',keyCode:'Enter',modifiers:['control']});win.webContents.sendInputEvent({type:'keyUp',keyCode:'Enter',modifiers:['control']});await wait(100);
    assert.equal(await run(`!!document.getElementById('canvasTextEditor')`),false,'Ctrl+Enter commits the text');
    const result=await run(`editing.elements.map(e=>({text:e.text,resolved:ObjectData.resolve(e,sampleData(editing)),x:e.x_mm,y:e.y_mm}))`);
    assert.equal(result.length,2);assert.equal(result[0].text,'สวัสดี\nบรรทัดสอง');assert.equal(result[1].text,'Second position');
    assert.equal(result[0].resolved,result[0].text);assert.equal(result[1].resolved,result[1].text);
    const lines=await run(`[...liveOverlay().querySelectorAll('[data-label-element="0"] text')].map(n=>({text:n.textContent,y:Number(n.getAttribute('y'))}))`);
    assert.equal(lines.length,2,'committed multiline text renders as two paper lines');assert.ok(lines[1].y>lines[0].y);
    // The stored y includes the font's baseline offset. Measure the actual
    // rendered text origin against the clicked paper position instead.
    const origins=await run(`[0,1].map(i=>{
      const svg=liveOverlay(),r=svg.querySelector('[data-label-element="'+i+'"] text').getBoundingClientRect();
      const p=new DOMPoint(r.left,r.top).matrixTransform(svg.getScreenCTM().inverse());
      return {x:p.x,y:p.y};
    })`);
    for(const [i,x,y] of [[0,20,25],[1,65,65]]){
      assert.ok(Math.abs(origins[i].x-x)<1&&Math.abs(origins[i].y-y)<1,JSON.stringify(origins));
      assert.ok(Math.abs(result[i].x-x)<1);
    }
    await run(`(async()=>{focusTextProperty(0,false);const input=document.getElementById('canvasTextEditor');input.value='cancelled';input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));await new Promise(r=>setTimeout(r,100));})()`);
    assert.equal(await run('editing.elements[0].text'),'cancelled','Escape commits typed text in Data Edit mode');
    const escapeCommit=await run(`(()=>{focusTextProperty(1,false);const i=document.getElementById('canvasTextEditor');i.value=['one','สอง'].join(String.fromCharCode(10));i.dispatchEvent(new Event('input',{bubbles:true}));const promoted=!!editing.elements[1].font_family;i.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));return{promoted,text:editing.elements[1].text,family:editing.elements[1].font_family};})()`);
    await wait(100);
    assert.equal(await run('editing.elements[1].text'),'one\nสอง','Escape commits multiline edits in Data Edit mode');
    assert.equal(escapeCommit.promoted,true);
    if(process.env.QLABEL_CLICK_TYPE_SCREENSHOT){await wait(150);const rect=await run(`(()=>{const r=document.getElementById('previewFrame').getBoundingClientRect();return{x:Math.ceil(r.x),y:Math.ceil(r.y),width:Math.floor(r.width),height:Math.floor(r.height)};})()`);fs.writeFileSync(process.env.QLABEL_CLICK_TYPE_SCREENSHOT,(await win.webContents.capturePage(rect)).toPNG());}
    const version=await run('zebra.appVersion()');if(process.env.QLABEL_TEST_VERSION)assert.equal(version,process.env.QLABEL_TEST_VERSION);
    console.log('PASS real-pointer click-to-type, Thai, Enter, visible multiline, second position and Escape',JSON.stringify({version,elements:result}));clearTimeout(timeout);app.exit(0);
  }catch(error){console.error(error.stack);clearTimeout(timeout);app.exit(1);}
});});
require(path.join(process.env.QLABEL_TEST_APP_ROOT||path.join(__dirname,'..'),'gui/main'));
