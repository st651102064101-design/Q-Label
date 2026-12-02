'use strict';
// Electron runtime: while editing multiline centred/right text, the textarea sits exactly over the drawn lines, also after typing.
const {app}=require('electron');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-multiline-editor-'));
const documents=path.join(profile,'Documents');fs.mkdirSync(documents);
app.setPath('appData',profile);app.setPath('documents',documents);
const templates=path.join(profile,'Bratender','templates');fs.mkdirSync(templates,{recursive:true});
const element=align=>({type:'text',text:'TEST\nZT411\nขนาด กว้าง 10cm, สูง 6.32 cm',text_align:align,font_family:'Arial',font_size_pt:16,x_mm:10,y_mm:10,width_mm:70,height_mm:20});
fs.writeFileSync(path.join(templates,'Multiline fixture.json'),JSON.stringify({name:'Multiline fixture',width_mm:100,height_mm:60,dpi:203,elements:[element('center')]}));
fs.writeFileSync(path.join(profile,'Bratender','settings.json'),JSON.stringify({autoSaveEnabled:false,lastTemplate:'Multiline fixture.json',printer:'Fixture printer'}));
const timer=setTimeout(()=>{console.error('Multiline editor runtime timed out');app.exit(1);},90000);
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
app.on('browser-window-created',(_,win)=>{
  win.on('show',()=>win.hide());
  win.webContents.setBackgroundThrottling(false);
  win.webContents.once('did-finish-load',async()=>{
    try{
      const run=code=>win.webContents.executeJavaScript(code);
      for(let i=0;i<200;i++){if(await run('!appInitializing'))break;await wait(50);}
      const results=[];
      for(const align of ['center','right','left']){
        await run(`(async()=>{document.getElementById('canvasTextEditor')?.blur();await new Promise(r=>setTimeout(r,100));hideProjectHome();const t=await window.zebra.loadTemplateRaw('Multiline fixture.json');t.elements[0].text_align='${align}';openEditor(t);editorSel=0;editorSelection=new Set([0]);drawEditorCanvas();focusTextProperty(0,false);})()`);
        await wait(400);
        const measure=()=>run(`(()=>{const input=document.getElementById('canvasTextEditor'),box=input.getBoundingClientRect(),lines=[...liveOverlay().querySelectorAll('[data-label-element="0"] text')].map(n=>n.getBoundingClientRect());return{input:{left:box.left,right:box.right},drawn:{left:Math.min(...lines.map(r=>r.left)),right:Math.max(...lines.map(r=>r.right))}};})()`);
        const check=(m,when)=>{
          const tolerance=6;
          if(align!=='right')assert.ok(Math.abs(m.input.left-m.drawn.left)<=tolerance,`${align} ${when}: left ${JSON.stringify(m)}`);
          if(align!=='left')assert.ok(Math.abs(m.input.right-m.drawn.right)<=tolerance,`${align} ${when}: right ${JSON.stringify(m)}`);
        };
        const opened=await measure();results.push({align,when:'open',...opened});check(opened,'on open');
        // A click on a drawn character must map to that character's offset in the whole text, on every line.
        const clicks=await run(`(()=>{const svg=liveOverlay(),text=editing.elements[0].text,out=[];for(const node of svg.querySelectorAll('[data-label-element="0"] text')){const n=node.getNumberOfChars();if(!n)continue;const e=node.getExtentOfChar(n-1),p=svg.createSVGPoint();p.x=e.x+e.width*.75;p.y=e.y+e.height/2;const s=p.matrixTransform(node.getScreenCTM());out.push({start:node.dataset.charStart??null,content:node.textContent,hit:textCharIndexAtPoint(svg,0,s.x,s.y)});}return{text,out};})()`);
        results.push({align,clicks});
        let from=0;
        for(const c of clicks.out){const at=clicks.text.indexOf(c.content,from);from=at+c.content.length;assert.equal(c.hit,at+c.content.length-1,align+': click maps to the clicked character '+JSON.stringify(clicks));}
        await run(`(()=>{const input=document.getElementById('canvasTextEditor');input.setSelectionRange(input.value.length,input.value.length);input.setRangeText('=',input.value.length,input.value.length,'end');input.dispatchEvent(new Event('input',{bubbles:true}));})()`);
        await wait(300);
        assert.ok(await run(`editing.elements[0].text.endsWith('cm=')`),align+': typed character stays at the end');
        // After typing, a click just past the last visible character of line 3 puts the caret at the very end.
        const caret=await run(`(()=>{const input=document.getElementById('canvasTextEditor'),r=input.getBoundingClientRect(),c=document.createElement('canvas').getContext('2d');c.font=input.style.fontWeight+' '+input.style.fontSize+' '+input.style.fontFamily;const lines=input.value.split('\\n'),w=c.measureText(lines[2]).width,spare=input.clientWidth-w,left=input.style.textAlign==='center'?spare/2:input.style.textAlign==='right'?spare:0,k=r.width/input.offsetWidth;return{end:canvasTextEditorCaretAtPoint(input,editing.elements[0],r.left+(left+w-.5)*k,r.top+r.height*5/6),first:canvasTextEditorCaretAtPoint(input,editing.elements[0],r.left+(left+.5)*k,r.top+r.height*5/6),length:input.value.length,lineStart:input.value.lastIndexOf('\\n')+1};})()`);
        assert.equal(caret.end,caret.length,align+': click at the end of line 3 '+JSON.stringify(caret));
        assert.equal(caret.first,caret.lineStart,align+': click at the start of line 3 '+JSON.stringify(caret));
        const typed=await measure();results.push({align,when:'typed',...typed});
        // The drawn lines are not redrawn per keystroke; the editor must keep the same anchor edge.
        if(align==='left')assert.ok(Math.abs(typed.input.left-opened.input.left)<=1,'left anchor kept');
        else if(align==='right')assert.ok(Math.abs(typed.input.right-opened.input.right)<=3,'right anchor kept '+JSON.stringify({opened,typed}));
        else assert.ok(Math.abs((typed.input.left+typed.input.right)-(opened.input.left+opened.input.right))<=4,'centre anchor kept '+JSON.stringify({opened,typed}));
      }
      console.log(JSON.stringify({passed:true,results}));
      clearTimeout(timer);app.exit(0);
    }catch(error){console.error(error.stack||error);clearTimeout(timer);app.exit(1);}
  });
});
require('../gui/main');
