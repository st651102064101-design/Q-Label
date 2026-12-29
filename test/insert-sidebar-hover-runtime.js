'use strict';
const {app}=require('electron'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
app.setPath('appData',fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-sidebar-hover-')));
const timer=setTimeout(()=>{console.error('Sidebar hover runtime timeout');app.exit(1);},60000);
app.on('browser-window-created',(_event,win)=>{
  win.webContents.once('did-finish-load',async()=>{
    try{
      const run=code=>win.webContents.executeJavaScript(code),wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
      for(let i=0;i<200&&await run('appInitializing');i++)await wait(50);
      await run(`window.prepareHotReload=()=>false;hideProjectHome();autoSaveEnabled=false;current=null;editing=SourceModel.migrate({name:'Sidebar hover fixture',width_mm:100,height_mm:70,dpi:203,elements:[]});refreshEditorUI();drawEditorCanvas();`);
      win.show();win.focus();await wait(250);
      const geometry=()=>run(`(()=>{const s=document.getElementById('insertSidebar').getBoundingClientRect(),m=document.querySelector('.main').getBoundingClientRect();return{left:s.left,right:s.right,top:s.top,bottom:s.bottom,centerY:(s.top+s.bottom)/2,mainLeft:m.left};})()`);
      const state=()=>run(`(()=>{const h=document.getElementById('insertSidebarHide'),r=document.getElementById('insertSidebarShow'),s=document.getElementById('insertSidebar'),c=getComputedStyle(h),b=h.getBoundingClientRect();return{collapsed:s.dataset.collapsed,hideHidden:h.hidden,revealHidden:r.hidden,opacity:c.opacity,pointerEvents:c.pointerEvents,hideX:b.x+b.width/2,hideY:b.y+b.height/2,hover:h.dataset.hoverVisible,active:document.activeElement?.id,focusVisible:h.matches(':focus-visible')};})()`);
      const move=async(x,y)=>{win.webContents.sendInputEvent({type:'mouseMove',x:Math.round(x),y:Math.round(y)});await wait(180);};
      const click=async id=>{const p=await run(`(()=>{const r=document.getElementById(${JSON.stringify(id)}).getBoundingClientRect();return{x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)};})()`);await move(p.x,p.y);win.webContents.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,...p});win.webContents.sendInputEvent({type:'mouseUp',button:'left',clickCount:1,...p});await wait(300);};
      for(const size of [[1200,800],[900,650]]){
        win.setSize(...size);await wait(250);
        const g=await geometry();
        await move(g.right+100,g.centerY);assert.equal((await state()).opacity,'0','away from sidebar hides arrow');
        const hideCenterOffset=await run('window.RulerVisibility.edgeClearance()')+14;
        await move(g.left+35,g.centerY);let s=await state();assert.equal(s.opacity,'1','sidebar hover shows arrow '+JSON.stringify({size,g,s}));assert.ok(Math.abs(s.hideX-(g.right+hideCenterOffset))<3);assert.ok(Math.abs(s.hideY-g.centerY)<2);
        await move(g.right+hideCenterOffset,g.centerY-80);assert.equal((await state()).opacity,'1','control hover shows arrow');
        await move(g.right+hideCenterOffset+40,g.centerY-80);assert.equal((await state()).opacity,'0','outside strip hides arrow');
        await move(g.right+hideCenterOffset,g.centerY-80);assert.equal(await run(`document.elementFromPoint(${Math.round(g.right+hideCenterOffset)},${Math.round(g.centerY-80)}).id==='insertSidebarHide'`),false,'hover detection adds no blocking overlay');
        await click('insertSidebarHide');s=await state();assert.equal(s.collapsed,'true');assert.equal(s.revealHidden,false);
        await move(g.right+100,g.centerY);assert.equal((await state()).revealHidden,false,'reveal remains available away from edge');
        await click('insertSidebarShow');s=await state();assert.equal(s.collapsed,'false');assert.equal(s.revealHidden,true);assert.ok(Math.abs(s.hideX-(g.right+20))<2,'restored chevron stays at expanded edge');
        await move(g.right+100,g.centerY);win.webContents.sendInputEvent({type:'keyDown',keyCode:'Tab'});win.webContents.sendInputEvent({type:'keyUp',keyCode:'Tab'});await wait(100);await run(`document.getElementById('insertSidebarHide').focus()`);await wait(100);s=await state();assert.equal(s.opacity,'1','keyboard focus reveals control '+JSON.stringify(s));await run(`document.activeElement.blur()`);
      }
      const g=await geometry();await move(g.left+35,g.centerY);
      if(process.env.QLABEL_SIDEBAR_SCREENSHOT)fs.writeFileSync(process.env.QLABEL_SIDEBAR_SCREENSHOT,(await win.webContents.capturePage()).toPNG());
      console.log('PASS real sidebar/edge hover, leave, SVG position, collapse/reveal, keyboard access and resize at 1200x800 + 900x650',JSON.stringify({version:await run('zebra.appVersion()'),state:await state()}));clearTimeout(timer);app.exit(0);
    }catch(error){console.error(error.stack);clearTimeout(timer);app.exit(1);}
  });
});
require(path.join(process.env.QLABEL_TEST_APP_ROOT||path.join(__dirname,'..'),'gui/main'));
