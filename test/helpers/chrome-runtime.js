'use strict';
// Isolated real Chromium renderer for environments where Electron GPU children cannot start.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),{pathToFileURL}=require('node:url');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function launch(){
 const binary='C:/Program Files/Google/Chrome/Application/chrome.exe';
 if(!fs.existsSync(binary))throw Error('Chrome is unavailable');
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-chrome-'));
 const child=cp.spawn(binary,['--headless=new','--disable-gpu','--no-sandbox','--disable-background-networking','--no-first-run','--no-default-browser-check','--window-size=1280,900','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
 let exited=false;child.once('exit',()=>{exited=true;});
 let port;
 for(let i=0;i<120&&!exited;i++){try{port=Number(fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]);if(port)break;}catch{}await wait(100);}
 if(!port){child.kill();throw Error('Chrome DevTools did not start');}
 const base='http://127.0.0.1:'+port;
 const target=await (await fetch(base+'/json/new?about:blank',{method:'PUT'})).json();
 const socket=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
 let id=0;const pending=new Map(),exceptions=[],consoleErrors=[];
 socket.addEventListener('message',event=>{const msg=JSON.parse(event.data);if(msg.method==='Runtime.exceptionThrown')exceptions.push(msg.params.exceptionDetails);if(msg.method==='Runtime.consoleAPICalled'&&msg.params.type==='error')consoleErrors.push(msg.params.args.map(x=>x.value||x.description).join(' '));if(!msg.id)return;const p=pending.get(msg.id);if(!p)return;pending.delete(msg.id);if(msg.error)p.reject(Error(msg.error.message));else p.resolve(msg.result);});
 function send(method,params={}){return new Promise((resolve,reject)=>{const next=++id;pending.set(next,{resolve,reject});socket.send(JSON.stringify({id:next,method,params}));});}
 async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;}
 await send('Runtime.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
 async function loadQLabel(){
  // The app is loaded from the real working tree. IPC/file/printer operations
  // are replaced by an in-memory bridge so the user's data cannot be modified.
  const source=`(()=>{const saved={unit:'mm',autoSaveEnabled:false};const targets={getSettings:async()=>({...saved}),saveSettings:async p=>{Object.assign(saved,p);return {ok:true}},listTemplates:async()=>[],listPrinters:async()=>[],getInstalledFontFamilies:async()=>['Arial','Consolas'],appVersion:async()=>({version:'browser-fixture',displayVersion:'fixture'}),getLaunchLabelPath:async()=>null,onOpenTemplateInWindow:fn=>{window.receiveTemplate=fn;return ()=>{delete window.receiveTemplate}},loadEditHistory:async()=>[],saveTemplate:async()=>({ok:true}),createTemplate:async()=>({ok:true,file:'fixture.qlabel'}),prepareSourceInputs:async()=>({ok:true}),documentReady:()=>{},startupHomeReady:()=>{},setWindowTitle:()=>{},setModalWindowActive:()=>{},saveSettingsSync:()=>{},supportsWindowClosePrompt:false,database:new Proxy({},{get:()=>async()=>({ok:false})})};window.zebra=new Proxy(targets,{get:(t,k)=>k in t?t[k]:/^on[A-Z]/.test(String(k))?()=>()=>{}:async()=>({ok:true})});})();`;
  await send('Page.addScriptToEvaluateOnNewDocument',{source});
  await send('Page.navigate',{url:pathToFileURL(path.join(__dirname,'../../gui/index.html')).href});
  for(let i=0;i<300;i++){await wait(50);try{if(await evaluate("typeof appInitializing!=='undefined'&&!appInitializing&&typeof window.openPrintDialog==='function'"))return;}catch{}}
  throw Error('Q-Label browser fixture did not finish startup: '+JSON.stringify({exceptions:exceptions.slice(-3),consoleErrors:consoleErrors.slice(-3)}));
 }
 // Leave the disposable profile in the OS temp directory: this sandbox denies
 // realpath on its parent, so we cannot safely verify a recursive deletion.
 async function close(){try{await send('Browser.close');}catch{}socket.close();for(let i=0;i<30&&!exited;i++)await wait(100);if(!exited)child.kill();}
 return {send,evaluate,exceptions,consoleErrors,loadQLabel,close,wait};
}
module.exports={launch};
