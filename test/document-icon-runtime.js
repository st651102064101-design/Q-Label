'use strict';
// The SVG source of the .qlabel file icon draws the same picture as the icon file. Run: electron test/document-icon-runtime.js
const {app,BrowserWindow}=require('electron'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-icon-')));
const build=name=>path.join(__dirname,'../build',name),timer=setTimeout(()=>{console.error('Document icon runtime timed out');app.exit(1);},30000);
app.whenReady().then(async()=>{try{
  const win=new BrowserWindow({show:false});await win.loadURL('about:blank');
  const result=await win.webContents.executeJavaScript(`(async()=>{
    const pixels=async src=>{const image=new Image();image.src=src;await image.decode();const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const context=canvas.getContext('2d');context.drawImage(image,0,0,256,256);return context.getImageData(0,0,256,256).data;};
    const saved=await pixels(${JSON.stringify('data:image/png;base64,'+fs.readFileSync(build('qlabel-project-256.png')).toString('base64'))}),drawn=await pixels(${JSON.stringify('data:image/svg+xml;base64,'+fs.readFileSync(build('qlabel-project.svg')).toString('base64'))});
    let different=0,largest=0;
    for(let i=0;i<saved.length;i+=4){let d=Math.abs(saved[i+3]-drawn[i+3]);for(let c=0;c<3;c++)d=Math.max(d,Math.abs(saved[i+c]*saved[i+3]-drawn[i+c]*drawn[i+3])/255);if(d>2)different++;largest=Math.max(largest,d);}
    return {different,percent:different/655.36,largest:Math.round(largest)};})()`);
  // Only the soft edge pixels of the round shapes may differ a little: another program drew the saved picture.
  assert.ok(result.percent<1&&result.largest<70,'the SVG source is not the picture of the icon: '+JSON.stringify(result));
  console.log('PASS '+JSON.stringify(result));clearTimeout(timer);app.exit(0);
}catch(error){console.error(error.stack||error);clearTimeout(timer);app.exit(1);}});
