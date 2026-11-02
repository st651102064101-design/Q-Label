'use strict';
const {app}=require('electron'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const cp=require('node:child_process'),exec=cp.execFileSync;cp.execFileSync=function(file,args,opts){if(file==='reg')return Buffer.alloc(0);return exec.apply(this,arguments);};
app.setPath('appData',fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-print-footer-')));
const timer=setTimeout(()=>app.exit(1),60000);
app.on('browser-window-created',(_e,win)=>{win.on('show',()=>win.hide());win.webContents.setBackgroundThrottling(false);win.webContents.once('did-finish-load',async()=>{try{
const result=await win.webContents.executeJavaScript(`(async()=>{const d=document.getElementById('printDialog');d.showModal();let out=[];for(const width of [460,360,300]){d.style.width=width+'px';await new Promise(r=>setTimeout(r,50));const f=d.querySelector('footer'),fr=f.getBoundingClientRect(),dr=d.getBoundingClientRect();out.push({width,buttons:[...f.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect();return {id:b.id,left:r.left-fr.left,right:fr.right-r.right,bottom:fr.bottom-r.bottom,visible:r.width>0&&r.height>0,clipped:b.scrollWidth>b.clientWidth+1};}),bottom:Math.abs(dr.bottom-fr.bottom),overflow:getComputedStyle(d.querySelector('.pd-body')).overflowY});}d.close();return out;})()`);
for(const item of result){assert.equal(item.buttons.length,6);assert.ok(item.buttons.every(b=>b.left>=-1&&b.right>=-1&&b.bottom>=-1&&b.visible&&!b.clipped),JSON.stringify(item));assert.ok(item.bottom<=1);assert.equal(item.overflow,'auto');}console.log('PASS print footer responsive layouts',JSON.stringify(result));clearTimeout(timer);app.exit(0);
}catch(e){console.error(e);clearTimeout(timer);app.exit(1);}});});
require('../gui/main.js');
