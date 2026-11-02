'use strict';
// Isolated real Electron benchmark. Never writes user documents or shell associations.
const {app,ipcMain}=require('electron'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const started=performance.now(),profile=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-open-perf-')),docs=path.join(profile,'Documents');fs.mkdirSync(docs);
app.setPath('appData',profile);app.setPath('documents',docs);app.commandLine.appendSwitch('disable-gpu');
fs.mkdirSync(path.join(profile,'Bratender'));
fs.writeFileSync(path.join(profile,'Bratender','settings.json'),JSON.stringify({windowMaximized:true}));
const lock=app.requestSingleInstanceLock.bind(app);app.requestSingleInstanceLock=(...args)=>{const result=lock(...args);console.log('single-instance-lock',result,app.getPath('userData'));return result;};
require('../lib/windows-qlabel-association').registerWindowsQlabelDocumentType=()=>({ok:true,skipped:true});
const heavy=process.argv.includes('--heavy'),baseline=process.argv.includes('--baseline'),events=[],errors=[];
const label={name:heavy?'Heavy fixture':'Small fixture',width_mm:101.6,height_mm:101.6,dpi:203,elements:Array.from({length:heavy?150:1},(_,i)=>({type:'ellipse',label:'Ellipse '+(i+1),x_mm:2+i%10*8,y_mm:2+Math.floor(i/10)*5,width_mm:5,height_mm:4,stroke_mm:.2})),fields:[],values:{}};
if(heavy)label.elements=label.elements.map((element,i)=>({...element,...[
 {type:'text',text:'Label '+i,font:'Arial',height_mm:2},
 {type:'barcode128',text:'123456',height_mm:4,module_mm:.15},
 {type:'qrcode',text:'https://example.test/fixture',size_mm:4},
 {type:'image',bitmap_width:8,bitmap_height:1,bitmap_hex:'FF'},
 {type:'image',shape_preset:'star5'},
][i%5]}));
const file=path.join(docs,'fixture.qlabel');fs.writeFileSync(file,JSON.stringify(label));const hash=()=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),before=hash();process.argv.push(file);
const timer=setTimeout(()=>{console.error(JSON.stringify({timeout:true,events,errors}));app.exit(1);},60000);
app.on('browser-window-created',(_,win)=>{
 events.push({name:'window-created',ms:performance.now()-started});win.webContents.setBackgroundThrottling(false);win.on('show',()=>events.push({name:'window-shown',contentReady,ms:performance.now()-started}));
 win.webContents.on('console-message',(_e,level,message,line,source)=>{if(level>=2)errors.push(`${message} (${source}:${line})`);});
 win.webContents.on('render-process-gone',(_e,details)=>errors.push(JSON.stringify(details)));
 win.webContents.on('dom-ready',()=>events.push({name:'dom-ready',ms:performance.now()-started}));
 win.webContents.once('did-finish-load',async()=>{events.push({name:'did-finish-load',ms:performance.now()-started});try{
 const result=await win.webContents.executeJavaScript(`(async()=>{const start=performance.now();while(typeof editing==='undefined'||!editing||!document.querySelector('#previewFrame .canvaswrap>svg')){if(performance.now()-start>45000)throw Error('Document never painted: '+document.querySelector('.workspace-startup-error-detail')?.textContent);await new Promise(r=>setTimeout(r,20));}await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return {name:editing.name,count:editing.elements.length,zoom:previewZoom,homeVisible:!!document.querySelector('#projectHome:not([hidden])'),skeleton:!!document.querySelector('#startupHomeSkeleton'),timings:window.QLabelStartup?.snapshot?.()||null};})()`);
 events.push({name:'document-painted',ms:performance.now()-started});assert.equal(result.name,label.name);assert.equal(result.count,label.elements.length);assert.equal(result.zoom,.77);assert.equal(result.homeVisible,false);assert.equal(result.skeleton,false);assert.equal(hash(),before);
 await win.webContents.executeJavaScript(`(async()=>{while(!window.QLabelStartup?.snapshot()['tools-ready'])await new Promise(r=>setTimeout(r,20));await window.initializeQlabelApplication();})()`);
 events.push({name:'tools-ready',ms:performance.now()-started});
 const other=path.join(docs,'second.qlabel');fs.writeFileSync(other,JSON.stringify({...label,name:'Second fixture'}));
 const warmStart=performance.now();win.webContents.send('open-label-document',{path:other});const warm=await win.webContents.executeJavaScript(`(async()=>{const start=performance.now();while(editing.name!=='Second fixture'){if(performance.now()-start>5000)throw Error('Warm opening blocked: '+JSON.stringify({dirty:editorDirty,current:current?.file,dialogs:[...document.querySelectorAll('dialog[open]')].map(d=>d.textContent)}));await new Promise(r=>setTimeout(r,10));}await window.QLabelStartup.afterPaint();return {name:editing.name,count:editing.elements.length,zoom:previewZoom};})()`);const warmMs=performance.now()-warmStart;assert.equal(warm.count,label.elements.length);assert.equal(warm.zoom,.77);
 await win.webContents.executeJavaScript('window.__openErrors=[];window.alert=message=>window.__openErrors.push(message);void 0;');
 for(const invalid of [path.join(docs,'missing.qlabel'),path.join(docs,'broken.qlabel')]){if(invalid.endsWith('broken.qlabel'))fs.writeFileSync(invalid,'not JSON');win.webContents.send('open-label-document',{path:invalid});}
 const errorState=await win.webContents.executeJavaScript(`(async()=>{for(let i=0;i<300&&window.__openErrors.length<2;i++)await new Promise(r=>setTimeout(r,10));return {errors:window.__openErrors.length,name:editing.name};})()`);assert.equal(errorState.errors,2);assert.equal(errorState.name,'Second fixture');assert.equal(hash(),before);
 assert.deepEqual(errors.filter(error=>!error.includes('Electron Security Warning')&&!error.includes('ResizeObserver loop')),[]);
 assert.ok(events.filter(event=>event.name==='window-shown').every(event=>event.contentReady),'a saved maximized window must stay hidden until document content is ready');
 const report={baseline,heavy,events,result,warmMs,errorState,errors};const output=process.env.QLABEL_PERF_OUTPUT||path.join(profile,'result.json');fs.writeFileSync(output,JSON.stringify(report,null,2));console.log(JSON.stringify(report));clearTimeout(timer);app.exit(0);
 }catch(error){console.error(error.stack,JSON.stringify({events,errors}));clearTimeout(timer);app.exit(1);}});
});
require('../gui/main');
let contentReady=false;ipcMain.prependListener('document-first-paint',()=>{contentReady=true;});
for(const [channel,value] of [['list-printers',[]],['get-installed-font-families',[]],['server-status',{running:false}]]){ipcMain.removeHandler(channel);ipcMain.handle(channel,()=>value);}
