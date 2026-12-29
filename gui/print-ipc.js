'use strict';
const { execFile } = require('child_process');
const fs = require('fs');
const {preparePrintJobAsync,cachePrintJob}=require('../lib/print-job');
const { resolveWindowsPrinterQueueName } = require('../lib/windows-printers');
module.exports=function createPrintRuntime({ipcMain,dialog,settings,saveSettings,printerNames,sendWindowsPrinterByName,sendNetwork,sendUSBWindows,sendUSBUnix,queryPrinter,recordJob,serialStore}){
  const caches=new Map();let sending=false;
  const key=c=>JSON.stringify([c.type,c.printer||c.ip||c.usb||'',c.port||9100]);
  const runPS=command=>new Promise((resolve,reject)=>execFile('powershell.exe',['-NoProfile','-NonInteractive','-Command',command],{windowsHide:true,timeout:12000},(err,out,stderr)=>err?reject(new Error(stderr?.trim()||err.message)):resolve(out.trim())));
  const escaped=value=>String(value||'').replace(/'/g,"''");
  const mediaProfiles=require('../lib/printer-media-profile');
  async function networkPrinterTarget(name){
    const queue=resolveWindowsPrinterQueueName(name);
    const raw=await(queryPrinter||runPS)(`$p=Get-Printer -Name '${escaped(queue)}' -ErrorAction Stop; $port=Get-PrinterPort -Name $p.PortName -ErrorAction Stop; $hostValue=$port.PrinterHostAddress; $portValue=$port.PortNumber; if (-not $hostValue -and $port.PortMonitor -eq 'ZDesigner Port Monitor') { $registryPath=Join-Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Print\\Monitors\\ZDesigner Port Monitor\\Ports' $p.PortName; $monitor=Get-ItemProperty -LiteralPath $registryPath -ErrorAction Stop; $hostValue=$monitor.IPAddress; $portValue=$monitor.PortNumber }; [pscustomobject]@{host=$hostValue;port=$portValue}|ConvertTo-Json -Compress`);
    const info=JSON.parse(raw),host=String(info.host||'').trim(),port=Number(info.port)||9100;
    if(!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)||host.split('.').some(part=>Number(part)>255)||!Number.isInteger(port)||port<1||port>65535)return null;
    return{host,port};
  }
  // The driver of a Windows queue when it does not look able to read ZPL, otherwise null. A driver that cannot be
  // read stays null so that printing keeps working when Windows does not answer.
  async function nonZplDriver(name){
    try{
      const queue=resolveWindowsPrinterQueueName(name);
      const raw=await(queryPrinter||runPS)(`$p=Get-Printer -Name '${escaped(queue)}' -ErrorAction Stop; [pscustomobject]@{driver=$p.DriverName}|ConvertTo-Json -Compress`);
      const driver=String(JSON.parse(raw).driver||'').trim();
      return driver&&!/zebra|zdesigner|zpl|generic.*text/i.test(driver)?driver:null;
    }catch(_){return null;}
  }
  async function mediaTarget(c){
    if(c.type==='ip'&&c.ip)return{host:c.ip,port:Number(c.port)||9100};
    if(c.type==='printer'){
      const target=await networkPrinterTarget(c.printer);if(target)return target;
    }
    throw Error('Reading media requires a bidirectional network printer connection.');
  }
  ipcMain.handle('printer-media-profile',async(_e,{connection,calibrate=false,template={}})=>{
    if(sending)return{ok:false,error:'Wait for the current printer operation to finish.'};
    sending=true;
    const profileKey=mediaProfiles.connectionKey(connection);
    try{
      const target=await mediaTarget(connection),saved=settings();
      if(calibrate){
        await sendNetwork(target.host,target.port,Buffer.from('! U1 setvar "zpl.label_length_always" "no"\r\n~JC\r\n','ascii'));
        await new Promise(resolve=>setTimeout(resolve,12000));
      }
      const base=saved.printerMedia?.[profileKey]||template.print_media||{width_mm:template.width_mm,gap_y_mm:template.stock?.gap_mm||0};
      const profile=await mediaProfiles.readProfile(target,base);
      const media=mediaProfiles.profileMedia(profile,base);
      const result=saveSettings({printerProfiles:{...saved.printerProfiles,[profileKey]:profile}});
      if(result.error)throw Error(result.error);
      return{ok:true,profile,media};
    }catch(error){return{ok:false,error:error.message,profile:settings().printerProfiles?.[profileKey]};}
    finally{sending=false;}
  });
  // New ZPL document: read resolution and media size from the printer at an IP address. Calibration (feeds labels) only on request.
  const trustedZplIps=saved=>{
    const valid=ip=>/^\d{1,3}(?:\.\d{1,3}){3}$/.test(String(ip||'').trim())&&String(ip).trim().split('.').every(part=>Number(part)<=255);
    const ips=[];
    if(valid(saved.ip))ips.push(String(saved.ip).trim());
    for(const entry of saved.printerAddresses||[]){
      const ip=entry&&typeof entry==='object'?entry.ip:entry;
      if(valid(ip))ips.push(String(ip).trim());
    }
    for(const profile of Object.values(saved.printerProfiles||{}))if(profile?.host&&valid(profile.host))ips.push(String(profile.host).trim());
    return [...new Set(ips)];
  };
  ipcMain.handle('printer-discover',async()=>{
    try{
      const saved=settings();
      return{ok:true,printers:await mediaProfiles.discoverPrinters(undefined,{trustedIps:trustedZplIps(saved),allowRawProbe:false})};
    }
    catch(error){return{ok:false,error:error.message,printers:[]};}
  });
  ipcMain.handle('printer-detect',async(_e,{ip,port,calibrate=false,mediaType='gap'}={})=>{
    // A new document may follow another read of the same printer: wait for it briefly instead of failing.
    for(let n=0;sending&&n<150;n++)await new Promise(resolve=>setTimeout(resolve,100));
    if(sending)return{ok:false,error:'Wait for the current printer operation to finish.'};
    const target={host:String(ip||'').trim(),port:Number(port)||9100};
    if(!target.host)return{ok:false,error:'Enter a printer IP address.'};
    sending=true;
    try{
      if(calibrate)await mediaProfiles.calibratePrinter(target,mediaType,sendNetwork);
      const media=await mediaProfiles.detectMedia(target);
      if(!calibrate)return{ok:true,media};
      // New stock: print the width ruler right away. A failed ruler keeps the values already read.
      let ruler;
      try{ruler={ok:true,...await mediaProfiles.printWidthRuler(target,sendNetwork)};}catch(error){ruler={ok:false,error:error.message};}
      return{ok:true,media,ruler};
    }catch(error){return{ok:false,error:error.message};}
    finally{sending=false;}
  });
  ipcMain.handle('printer-set-width',async(_e,{ip,port,width_mm}={})=>{
    for(let n=0;sending&&n<150;n++)await new Promise(resolve=>setTimeout(resolve,100));
    if(sending)return{ok:false,error:'Wait for the current printer operation to finish.'};
    const target={host:String(ip||'').trim(),port:Number(port)||9100};
    if(!target.host)return{ok:false,error:'Enter a printer IP address.'};
    sending=true;
    try{return{ok:true,saved:await mediaProfiles.setPrintWidth(target,width_mm,sendNetwork)};}
    catch(error){return{ok:false,error:error.message};}
    finally{sending=false;}
  });
  async function send(connection,buffer){
    if(connection.type==='printer'){
      if(!connection.printer)throw Error('Select a printer.');
      connection={...connection,printer:resolveWindowsPrinterQueueName(connection.printer)};
      let rawTarget;
      // Prefer RAW TCP for an IP printer. This bypasses a Windows queue that
      // may be in Error with stale jobs while the Zebra itself is reachable.
      try {
        rawTarget=await networkPrinterTarget(connection.printer);
      } catch (_) { /* Port discovery failed; use the Windows RAW queue. */ }
      if(rawTarget){await sendNetwork(rawTarget.host,rawTarget.port,buffer,8000);return;}
      // A RAW submission can reach the printer before Windows reports a
      // spooler/cleanup error. Retrying an ambiguous result may print the same
      // job twice, so require an explicit user retry instead.
      try { await sendWindowsPrinterByName(connection.printer,buffer); }
      catch (error) { throw new Error(`Unable to send data to the printer: ${error.message}`); }
    }
    else if(connection.type==='ip'){if(!connection.ip)throw Error('Enter a printer IP address.');await sendNetwork(connection.ip,Number(connection.port)||9100,buffer);}
    else if(connection.type==='usb'){if(!connection.usb)throw Error('Enter a USB port.');await (process.platform==='win32'?sendUSBWindows:sendUSBUnix)(connection.usb,buffer);}
    else throw Error('Select a valid printer connection.');
  }
  async function clearCache(connection){await send(connection,Buffer.from('^XA^IDR:ZB*.GRF^FS^IDR:ZB*.ZPL^FS^XZ','ascii'));caches.delete(key(connection));return{ok:true};}
  ipcMain.handle('print-registration-test',async(_e,{connection,template})=>{
    if(sending)return{ok:false,error:'Wait for the current printer operation to finish.'};sending=true;
    try{const saved=settings(),profileKey=mediaProfiles.connectionKey(connection),profile=saved.printerProfiles?.[profileKey];
      if(!profile||saved.printerMediaModes?.[profileKey]==='manual')throw Error('Read the printer in Automatic size mode before printing an edge test.');
      const base=template?.print_media||saved.printerMedia?.[profileKey]||{width_mm:template?.width_mm,gap_y_mm:template?.stock?.gap_mm},media=mediaProfiles.profileMedia(profile,base);
      if(profile.tracking!=='gap/notch')throw Error('The photo edge test currently supports gap/notch stock.');
      const zpl=require('../lib/print-calibration').edgeReferenceZpl(media,profile.dots_per_mm);
      await send(connection,zpl);const signature=require('./photo-registration').mediaSignature(media,profile),reference={...media,dots_per_mm:profile.dots_per_mm,inset_mm:3,created_at:new Date().toISOString()};
      const result=saveSettings({printRegistrationReferences:{...saved.printRegistrationReferences,[profileKey]:{...saved.printRegistrationReferences?.[profileKey],[signature]:reference}}});if(result.error)throw Error(result.error);
      return{ok:true,count:1,reference};
    }catch(error){return{ok:false,error:error.message};}finally{sending=false;}
  });
  // Automatic size mode reads the label length remembered for the selected
  // printer. A measurement taken under another printer name (or before the
  // stock was re-calibrated) leaves the job at the document height, so labels
  // longer than the sticker lose their bottom edge. Ask the printer for its
  // current length (read only, nothing feeds) and remember it under this
  // printer before the job is built. Keep what is saved if the printer cannot
  // be queried.
  const mediaTargets=new Map();
  async function refreshLiveProfile(payload){
    const c=payload?.connection||{};
    // A preview only draws the sheet from what is already known: it must not wait for the printer (network queries took seconds).
    if(payload?.previewOnly===true||payload?.toFile||!(c.type==='printer'||c.type==='ip'))return null;
    const saved=settings(),profileKey=mediaProfiles.connectionKey(c),profile=saved.printerProfiles?.[profileKey];
    if(saved.printerMediaModes?.[profileKey]==='manual')return null;
    // A printer that was never read keeps today's behaviour (document size);
    // only refresh once some measurement exists for this installation.
    if(!profile&&!Object.keys(saved.printerProfiles||{}).length)return null;
    try{
      if(!mediaTargets.has(profileKey))mediaTargets.set(profileKey,await mediaTarget(c).catch(()=>null));
      const target=mediaTargets.get(profileKey);if(!target)return null;
      const live=Number(await mediaProfiles.query(target.host,target.port,'! U1 getvar "zpl.label_length"'));
      if(!Number.isInteger(live)||live<1||live===profile?.length_dots)return null;
      const template=payload.template||{};
      const base=saved.printerMedia?.[profileKey]||template.print_media||{width_mm:template.width_mm,gap_y_mm:template.stock?.gap_mm||0};
      const fresh=await mediaProfiles.readProfile(target,{...profile,...base});
      const result=saveSettings({printerProfiles:{...saved.printerProfiles,[profileKey]:fresh}});
      if(result&&result.error)return null;
      return fresh;
    }catch(_){return null;}
  }
  function expired(cache,policy){if(!cache)return false;const intervals={daily:86400000,weekly:604800000,monthly:2592000000};return intervals[policy]&&Date.now()-cache.created>=intervals[policy];}
  async function print(payload,confirmTableOverflow=async()=>false,confirmNonZpl=async()=>false,render){
    if(sending)throw Error('A print job is already being sent.');sending=true;
    let serialReservation=null,bytesSent=false;
    try{
      if(!payload.toFile)require('../lib/source-host-job').validateConnection(payload.connection,true);
      if(!payload.toFile&&payload.connection?.type==='printer'){
        const printer=payload.connection.printer,driver=await nonZplDriver(printer);
        if(driver&&!await confirmNonZpl({printer,driver}))return{ok:false,canceled:true,reason:'not-zpl',error:`Print cancelled. "${printer}" (driver: ${driver}) may not support ZPL.`};
      }
      const active=payload.enabledIndices?new Set(payload.enabledIndices):null;
      const tables=(payload.template?.elements||[]).map((e,i)=>({e,i})).filter(({e,i})=>e.table_model?.overflow&&(!active||active.has(i)));
      for(const {e} of tables){const error=e.table_model.errors;if(error.log)console.warn('Table Content Does Not Fit:',e.label);if(error.abort||error.invalidate)throw Error('Table content does not fit: '+e.label);if(error.ask&&!await confirmTableOverflow(e.label))throw Error('Print job aborted.');}
      if(tables.some(({e})=>e.table_model.errors.skip)){const skip=new Set(tables.filter(({e})=>e.table_model.errors.skip).map(({i})=>i));payload={...payload,enabledIndices:(payload.enabledIndices||payload.template.elements.map((_,i)=>i)).filter(i=>!skip.has(i))};}
      await refreshLiveProfile(payload);
      if(payload.graphicMethods||require('../lib/print-job').printPlan(payload).total>256){
        const c=payload.connection||{};
        return await require('../lib/print-spool').spool(payload,{settings:settings(),serialStore,send,render,dialog,beginSend:async()=>{
          if(payload.cancelJobs){
            if(c.type==='printer')await runPS(`$ErrorActionPreference='Stop'; Get-PrintJob -PrinterName '${escaped(c.printer)}' | Remove-PrintJob`);
            await send(c,Buffer.from('~JA','ascii'));
          }
          caches.delete(key(c));
        }});
      }
      const job=await preparePrintJobAsync(payload,settings(),{serialStore,reserve:true});serialReservation=job.serialReservation;const c=payload.connection||{};
      if(job.registration&&!Array.isArray(payload.recordTemplates)&&!(job.template.elements.length===1&&job.template.elements[0].type==='image'&&job.template.elements[0].bitmap_hex))throw Error('Photo alignment requires Graphic Output. Prepare this label in the Print dialog before printing.');
      if(payload.toFile){const result=await dialog.showSaveDialog({defaultPath:(job.template.name||'label')+'.zpl',filters:[{name:'Zebra printer commands',extensions:['zpl']}]});if(result.canceled){if(serialReservation)await serialStore.markFailed(serialReservation.jobId,{definitelyNotSent:true});serialReservation=null;return{ok:false,canceled:true};}fs.writeFileSync(result.filePath,job.zpl);if(serialReservation)await serialStore.markAccepted(serialReservation.jobId);serialReservation=null;return{ok:true,count:job.count,labels:job.labels,path:result.filePath,toFile:true};}
      if(payload.cancelJobs){if(c.type==='printer')await runPS(`$ErrorActionPreference='Stop'; Get-PrintJob -PrinterName '${escaped(c.printer)}' | Remove-PrintJob`);await send(c,Buffer.from('~JA','ascii'));}
      const cacheKey=key(c),perf=payload.performance||{};let cache=caches.get(cacheKey);
      if(expired(cache,perf.flushPolicy)){await clearCache(c);cache=null;}
      if((perf.graphicCache||perf.templateCache)&&perf.flushPolicy==='session'&&!cache?.flushed){await clearCache(c);cache={created:Date.now(),entries:new Map(),flushed:true};}
      if(!cache)cache={created:Date.now(),entries:new Map()};caches.set(cacheKey,cache);
      const encoded=cachePrintJob(job.zpl,cache.entries,{graphics:!!perf.graphicCache,templates:!!perf.templateCache,staticGraphics:!!perf.staticGraphics,staticObjects:!!perf.staticObjects});
      if(recordJob)await recordJob({zpl:job.zpl,wire:encoded.zpl,connection:c,templates:job.previewTemplates,count:job.count,labels:job.labels});
      bytesSent=true;try{await send(c,encoded.zpl);}catch(error){caches.delete(cacheKey);throw error;}
      for(const entry of encoded.entries)cache.entries.set(entry.name,{name:entry.name,type:entry.type,bytes:entry.bytes});
      if(serialReservation)await serialStore.markAccepted(serialReservation.jobId);serialReservation=null;
      return{ok:true,count:job.count,labels:job.labels,bytes:encoded.zpl.length};
    }catch(error){if(serialReservation){if(bytesSent){await serialStore.markUnknown(serialReservation.jobId);throw Error('Print outcome is unknown for serialized job '+serialReservation.jobId+'. Reserved values will not be reused. '+error.message);}await serialStore.markFailed(serialReservation.jobId,{definitelyNotSent:true});}throw error;}finally{sending=false;}
  }
  ipcMain.handle('prepare-print-job',async(_e,payload)=>{
    try{
      const printerProfile=await refreshLiveProfile(payload);
      const range=payload.pageRange;
      if(range&&range.length>500)throw Error('Preview requests must use windows of up to 500 pages.');
      const j=await preparePrintJobAsync(payload,settings(),{serialStore,previewOnly:payload.previewOnly===true,range});
      const {artwork}=require('../lib/database/record-storage');
      return {ok:true,printerProfile,preflight:j.preflight,calibration:j.calibration,registration:j.registration,registrationKey:j.registrationKey,
        template:range?artwork(j.template):j.template,dataList:j.dataList,
        previewTemplates:range?j.previewTemplates.map(artwork):j.previewTemplates,previewIndexes:j.previewIndexes,
        count:j.count,totalPages:j.totalPages,pageStart:j.pageStart,labels:j.labels,bytes:j.zpl?.length??0,
        zpl:j.zpl?.toString('ascii')??null,offsetX:j.offsetX,offsetY:j.offsetY};
    }catch(e){return {ok:false,error:e.message};}
  });
  ipcMain.handle('print-host-status',async(_event,connection)=>{
    const unavailable={state:'unsupported',message:'Choose a Zebra network printer for live status.'};
    if(sending)return {state:'busy',message:'Printer operation in progress'};
    try{
      if(connection?.type==='printer'){
        const info=await(queryPrinter||runPS)(`$p=Get-Printer -Name '${escaped(resolveWindowsPrinterQueueName(connection.printer))}' -ErrorAction Stop; $p.DriverName`);
        if(!/zebra|zdesigner|zpl/i.test(info))return unavailable;
      }else if(connection?.type!=='ip')return unavailable;
      const target=await mediaTarget(connection);
      if(!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(target.host)||target.host.split('.').some(n=>+n>255)||target.port!==9100)return unavailable;
      return mediaProfiles.readHostStatus(target,mediaProfiles.query);
    }catch{
      return unavailable;
    }
  });
  ipcMain.handle('print-printer-info',async(_e,name)=>{try{const queue=resolveWindowsPrinterQueueName(name);const out=await(queryPrinter||runPS)(`$ErrorActionPreference='Stop'; $taskPrinter=Get-Printer -Name '${escaped(queue)}'; $taskJobs=@(Get-PrintJob -PrinterName '${escaped(queue)}'); [pscustomobject]@{status=$taskPrinter.PrinterStatus.ToString();driver=$taskPrinter.DriverName;port=$taskPrinter.PortName;location=$taskPrinter.Location;comment=$taskPrinter.Comment;jobs=$taskJobs.Count}|ConvertTo-Json -Compress`);return{ok:true,...JSON.parse(out)};}catch(e){return{ok:false,error:e.message};}});
  ipcMain.handle('print-printer-properties',async(_e,{name,preferences})=>{const queue=resolveWindowsPrinterQueueName(name);const installed=await printerNames();if(!installed.includes(name)&&!installed.includes(queue))return{ok:false,error:'Printer not installed.'};return new Promise(resolve=>{const child=execFile('rundll32.exe',['printui.dll,PrintUIEntry',preferences?'/e':'/p','/n',queue],{windowsHide:false});child.once('spawn',()=>resolve({ok:true}));child.once('error',e=>resolve({ok:false,error:e.message}));});});
  ipcMain.handle('print-cache',async(_e,{connection,action,names})=>{try{
    if(action==='flush')return await clearCache(connection);
    const cache=caches.get(key(connection));
    if(action==='delete'){
      const selected=(names||[]).filter(name=>/^R:ZB[0-9A-F]{6}\.(GRF|ZPL)$/.test(name)&&cache?.entries.has(name));
      // Re-upload dependent formats after deleting graphics.
      if(selected.some(name=>name.endsWith('.GRF')))for(const e of cache.entries.values())if(e.type==='Format'&&!selected.includes(e.name))selected.push(e.name);
      if(selected.length){await send(connection,Buffer.from('^XA'+selected.map(name=>`^ID${name}^FS`).join('')+'^XZ','ascii'));for(const name of selected)cache.entries.delete(name);}
    }
    return{ok:true,entries:[...(cache?.entries.values()||[])]};
  }catch(e){return{ok:false,error:e.message};}});
  return{print};
};
