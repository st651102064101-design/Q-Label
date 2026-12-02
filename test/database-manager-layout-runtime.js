// Electron layout probe (not a unit test): opens the Database Setup manager and reports the box sizes
// that decide whether its panes are clipped. Run: ./node_modules/.bin/electron test/database-manager-layout-runtime.js
const {app}=require('electron');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');

app.setPath('appData',fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-dbm-layout-')));
const timeout=setTimeout(()=>{console.error('Database manager layout probe timed out');app.exit(1);},60000);
app.on('browser-window-created',(_,win)=>win.webContents.once('did-finish-load',async()=>{
  try{
    const result=await win.webContents.executeJavaScript(`(async()=>{
      const began=performance.now();while(appInitializing){if(performance.now()-began>45000)throw Error('startup timed out');await new Promise(r=>setTimeout(r,50));}
      hideProjectHome();
      editing={name:'Book1',width_mm:50,height_mm:30,dpi:203,elements:[],database_connection:{name:'Book1',type:'excel',file:'Book1.xlsx'}};
      DatabaseSetupUI.open();
      await new Promise(r=>setTimeout(r,400));
      const d=[...document.querySelectorAll('dialog')].find(x=>x.open)||document.getElementById('databaseManagerDialog');
      if(!d)throw Error('no dialog open');
      const box=sel=>{const n=d.querySelector(sel);if(!n)return null;const r=n.getBoundingClientRect();return {top:Math.round(r.top),bottom:Math.round(r.bottom),height:Math.round(r.height),scrollH:n.scrollHeight,clientH:n.clientHeight,overflow:getComputedStyle(n).overflowY,display:getComputedStyle(n).display};};
      return {children:[...d.children].map(c=>[c.tagName,c.className,Math.round(c.getBoundingClientRect().height),getComputedStyle(c).flex,getComputedStyle(c).display,getComputedStyle(c).position]),id:d.id,open:d.open,dialog:{top:Math.round(d.getBoundingClientRect().top),bottom:Math.round(d.getBoundingClientRect().bottom),height:Math.round(d.getBoundingClientRect().height)},header:box('header'),layout:box('.dbm-layout'),aside:box(".dbm-layout aside"),tools:(()=>{const t=d.querySelector(".dbm-tools"),a=d.querySelector(".dbm-layout aside");return {toolsRight:Math.round(t.getBoundingClientRect().right),asideRight:Math.round(a.getBoundingClientRect().right),rows:Math.round(t.getBoundingClientRect().height)};})(),nav:box('.dbm-layout nav'),main:box('.dbm-layout main'),footer:box('footer'),dialogDisplay:getComputedStyle(d).display,dialogFlexDir:getComputedStyle(d).flexDirection};
    })()`);
    fs.mkdirSync(path.join(__dirname,'..','test-results'),{recursive:true});
    fs.writeFileSync(path.join(__dirname,'..','test-results','database-manager-layout.json'),JSON.stringify(result,null,2));
    console.log(JSON.stringify(result,null,2));clearTimeout(timeout);app.exit(0);
  }catch(error){console.error(error.stack||error);clearTimeout(timeout);app.exit(1);}
}));
require('../gui/main');
