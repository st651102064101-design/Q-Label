const {app}=require('electron');
const fs=require('fs'),os=require('os'),path=require('path');
const root=path.resolve(__dirname,'..');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-scan-'));
for(const name of ['appData','userData','sessionData','documents','desktop'])app.setPath(name,profile);
require(root+'/gui/startup-association').startRegistration=()=>null;
let started=false;
app.on('browser-window-created',(_,win)=>{
 win.setOpacity(0);win.show=()=>win.showInactive();win.webContents.setBackgroundThrottling(false);
 win.webContents.once('did-finish-load',async()=>{
  if(started||!win.webContents.getURL().includes('/gui/index.html'))return;started=true;
  try{
   const qrMatrices=Object.fromEntries(['BOX-001','BOX-002'].map(text=>{const m=require('qrcode').create(text,{errorCorrectionLevel:'M'}).modules;return [text,{size:m.size,data:Array.from(m.data)}]}));
   const images=await win.webContents.executeJavaScript(`(async()=>{
    const matrices=${JSON.stringify(qrMatrices)};
    while(typeof appInitializing==='undefined'||appInitializing)await new Promise(r=>setTimeout(r,30));
    const output=[];
    for(const type of ['barcode128','ean13','qrcode'])for(const text of type==='ean13'?['4006381333931','5901234123457']:['BOX-001','BOX-002']){
     const barcode={type,x_mm:10,y_mm:12,text,module_width:3,bar_height_mm:18,show_text:false,width_mm:25};
     const label={name:'Scan simulation',width_mm:80,height_mm:50,dpi:203,elements:[{type:'text',x_mm:5,y_mm:3,text:'Warehouse'},barcode,{type:'box',x_mm:3,y_mm:3,width_mm:74,height_mm:44,thickness_mm:.2}],margin_mm:{left:0,top:0}};
     const qr=type==='qrcode'?{[text]:matrices[text]}:{};
     const svg=window.LabelPreview.renderPreviewSVG(label,{},undefined,qr,{mode:'print'});
     const img=new Image();img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);await img.decode();
     const canvas=document.createElement('canvas');canvas.width=960;canvas.height=600;const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,960,600);ctx.drawImage(img,0,0,960,600);
     output.push({type,text,png:canvas.toDataURL('image/png')});
    }return output;
   })()`);
   const {PNG}=require(root+'/node_modules/pngjs'),Z=require(root+'/node_modules/@zxing/library');const results=[];
   for(const item of images){try{const png=PNG.sync.read(Buffer.from(item.png.split(',')[1],'base64')),pixels=new Uint8ClampedArray(png.width*png.height);for(let i=0;i<pixels.length;i++)pixels[i]=png.data[i*4];const reader=new Z.MultiFormatReader();reader.setHints(new Map([[Z.DecodeHintType.TRY_HARDER,true]]));const out=reader.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.RGBLuminanceSource(pixels,png.width,png.height)))).getText();results.push({type:item.type,expected:item.text,actual:out,ok:out===item.text});}catch(e){results.push({type:item.type,expected:item.text,error:String(e),ok:false})}}
   fs.mkdirSync(path.join(root,'test-results'),{recursive:true});
   fs.writeFileSync(root+'/test-results/phase3-label-scan.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));app.exit(results.every(r=>r.ok)?0:1);
  }catch(e){console.error(e.stack);app.exit(1)}
 });
});
setTimeout(()=>app.exit(2),90000).unref();
require(root+'/gui/main');
