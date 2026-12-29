'use strict';
const {app,BrowserWindow}=require('electron'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-template-browser-'));app.setPath('userData',profile);app.disableHardwareAcceleration();
app.whenReady().then(async()=>{
 const win=new BrowserWindow({width:1560,height:960,show:false,webPreferences:{contextIsolation:true,backgroundThrottling:false}});
 try{
  const gui=path.resolve(__dirname,'../gui'),fixture=path.join(profile,'fixture.html');
  const globalStyles=[...fs.readFileSync(path.join(gui,'index.html'),'utf8').matchAll(/<style\b[^>]*>[\s\S]*?<\/style>/gi)].map(m=>m[0]).join('');
  fs.writeFileSync(fixture,`<!doctype html><html><head><base href="${pathToFileURL(gui+'/').href}">${globalStyles}</head><body><script src="modal-windows.js"></script><script src="own-template-library.js"></script><script src="template-browser.js"></script></body></html>`);
  await win.loadFile(fixture);await win.webContents.executeJavaScript('void openTemplateBrowser()');
  await win.webContents.executeJavaScript(`Promise.all([...document.querySelectorAll('link[rel=stylesheet]')].map(l=>l.sheet?Promise.resolve():new Promise(r=>{l.onload=r;l.onerror=r})))`);
  const library=require('../gui/own-template-library');
  const images=await win.webContents.executeJavaScript(`Promise.all(QLabelOwnTemplateLibrary.templates.map(async item=>{
    const image=new Image();image.src=QLabelTemplateThumbnail.dataUrl(item);await image.decode();
    return image.naturalWidth>0&&image.naturalHeight>0;
  }))`);
  assert.ok(images.length>0&&images.every(Boolean),'every bundled SVG thumbnail decodes locally');
  const status=await win.webContents.executeJavaScript("document.querySelector('#tbStatus').textContent");
  assert.equal(status,'1 - '+library.templates.length+', of '+library.templates.length+' templates found');
  const measurements=[];
  for(const width of [1560,1000,600]){
   win.setSize(width,960);await win.webContents.executeJavaScript('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
   const actual=await win.webContents.executeJavaScript(`(()=>{const d=document.querySelector('dialog'),g=d.querySelector('#tbGrid'),c=g.querySelector('.tb-card'),t=c.querySelector('.tb-thumb'),s=d.querySelector('.tb-search');return {card:c.getBoundingClientRect().height,thumb:t.getBoundingClientRect().height,grid:g.clientHeight,scroll:g.scrollHeight,overflow:g.scrollWidth>g.clientWidth,header:d.querySelector('.tb-header').getBoundingClientRect().height,searchRight:s.getBoundingClientRect().right,gridRight:g.getBoundingClientRect().right,rows:[...g.children].slice(0,5).map(x=>x.getBoundingClientRect().top)}})()`);
   assert.ok(actual.card>actual.thumb&&actual.thumb>100,JSON.stringify(actual));if(width===600)assert.ok(actual.scroll>actual.grid,JSON.stringify(actual));assert.equal(actual.overflow,false);assert.ok(actual.header>=55);measurements.push({width,...actual});
   const out=path.resolve(__dirname,'../test-results');fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,`template-manager-${width}.png`),(await win.webContents.capturePage()).toPNG());
  }
  const filter=await win.webContents.executeJavaScript(`(()=>{
    const s=document.querySelector('#tbSearch');s.value=' Retail ';s.dispatchEvent(new Event('input',{bubbles:true}));
    return {ids:[...document.querySelectorAll('.tb-card')].map(c=>c.dataset.id),legacyFilter:!!document.getElementById('tbAddFilter')};
  })()`);
  assert.deepEqual(filter,{ids:['qlabel:shelf-3x2'],legacyFilter:false});
  const out=path.resolve(__dirname,'../test-results');fs.writeFileSync(path.join(out,'template-manager-local-search.png'),(await win.webContents.capturePage()).toPNG());
  console.log(JSON.stringify({status:'PASS',measurements,filter}));win.destroy();app.exit(0);
 }catch(e){console.error(e);win.destroy();app.exit(1);}
});
