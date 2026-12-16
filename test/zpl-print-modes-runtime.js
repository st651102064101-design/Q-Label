'use strict';
// Electron runtime check: new ZPL document from a (fake) network printer, then both print buttons.
// Usage: electron test/zpl-print-modes-runtime.js [screenshot-directory]
const {app,ipcMain}=require('electron');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net'),assert=require('node:assert/strict');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-zpl-modes-'));
app.setPath('appData',profile);
fs.mkdirSync(path.join(profile,'Bratender','templates'),{recursive:true});
fs.writeFileSync(path.join(profile,'Bratender','settings.json'),JSON.stringify({autoSaveEnabled:false,printer:'Fixture printer'}));
const shots=process.argv.slice(2).find(arg=>!arg.startsWith('-')&&!arg.endsWith('.js'));
const received=[],driverJobs=[];
const server=net.createServer(socket=>{
  socket.on('error',()=>{});
  socket.on('data',chunk=>{
    const text=chunk.toString('latin1');received.push(text);
    if(text.startsWith('~HI'))socket.write('\x02ZT411-600dpi,V92.21.39Z,24,8176KB\x03\r\n');
    else if(text.includes('getvar "ezpl.print_width"'))socket.write('"1795"');
    else if(text.includes('getvar "zpl.label_length_always"'))socket.write('"no"');
    else if(text.includes('getvar "ezpl.media_type"'))socket.write('"gap/notch"');
    else if(text.includes('getvar "zpl.label_length"'))socket.write('"2968"');
    else if(text.includes('getvar "allcv"')||text.startsWith('~HS'))socket.end('ok : 1\r\n');
  });
});
setTimeout(()=>{console.error('ZPL modes runtime timed out');app.exit(1);},90000);
app.on('browser-window-created',(_,win)=>{
  if(app.mainSeen)return;app.mainSeen=true;
  win.webContents.setBackgroundThrottling(false);win.on('show',()=>win.hide());
  win.webContents.on('console-message',(_event,level,message)=>{if(level>=3||message.startsWith('ZPL'))console.log(message);});
  const shot=async name=>{if(!shots)return;await new Promise(r=>setTimeout(r,500));let image;for(let n=0;n<3;n++){win.webContents.invalidate();image=await win.webContents.capturePage(undefined,{stayHidden:true});await new Promise(r=>setTimeout(r,200));}if(!image.isEmpty())fs.writeFileSync(path.join(shots,name+'.png'),image.toPNG());};
  win.webContents.once('did-finish-load',async()=>{
    let stage=0;const run=code=>(console.log('ZPL stage '+(++stage)),win.webContents.executeJavaScript(`(async()=>{
      const check=(ok,message)=>{if(!ok)throw Error(message);},id=x=>document.getElementById(x),wait=async(ok,message)=>{for(let n=0;n<300;n++){if(ok())return;await new Promise(r=>setTimeout(r,30));}throw Error('timeout: '+message);};
      ${code}
    })().catch(error=>({failure:String(error.stack||error)}))`).then(result=>{if(result?.failure)throw Error(result.failure);return result;}));
    try{
      await run(`await wait(()=>typeof appInitializing!=='undefined'&&!appInitializing&&window.openNewLabelWizard&&window.openPrintDialog,'initialization');
        const home=window.showProjectHome();document.querySelector('[data-close-discard]')?.click();await home;await window.openNewLabelWizard();
        id('nwNext').click();
        check(id('nwMethodDriver').checked,'driver is the default method');
        id('nwMethodZpl').click();
        check(!id('nwZplPanel').hidden&&id('nwPrinter').closest('.nw-printer-picker').hidden,'ZPL panel replaces the Windows list');
        check(id('nwZplWidth').value==='76'&&id('nwZplHeight').value==='125'&&id('nwZplDpi').value===''&&id('nwZplDpi').readOnly,'preset size, dpi only from the printer');
        check(id('nwNext').disabled||id('nwNext').getAttribute('aria-disabled')==='true','Next waits for a valid IP address');
        id('nwZplIp').value='127.0.0.1';id('nwZplIp').dispatchEvent(new Event('input',{bubbles:true}));id('nwZplIp').dispatchEvent(new Event('change',{bubbles:true}));
        await wait(()=>id('nwZplStatus').dataset.state==='ok','printer read '+id('nwZplStatus').textContent);
        check(id('nwZplWidth').value==='75.99'&&id('nwZplHeight').value==='125.65','printer values filled');`);
      await shot('wizard-zpl');
      // Finish straight from the printer page must still use the printer's page size.
      const direct=await run(`const dialog=id('newLabelWizard');console.log('ZPL direct start');const done=dialog.querySelector('form').onsubmit({preventDefault(){}});document.querySelector('[data-close-discard]')?.click();await done;console.log('ZPL direct done '+id('nwError').textContent);check(!dialog.open,'direct finish: '+id('nwError').textContent);const size={width:editing.width_mm,height:editing.height_mm,dpi:editing.dpi};const opening=window.openNewLabelWizard();await new Promise(r=>setTimeout(r,300));console.log('ZPL reopen '+!!document.querySelector('[data-close-discard]')+' '+dialog.open);document.querySelector('[data-close-discard]')?.click();await opening;console.log('ZPL reopened '+dialog.open);await wait(()=>dialog.open,'wizard reopen');id('nwNext').click();id('nwMethodZpl').click();await wait(()=>id('nwZplStatus').dataset.state==='ok','second read');return size;`);
      assert.deepEqual(direct,{width:75.99,height:125.65,dpi:600});
      const created=await run(`for(let n=0;n<14&&!id('nwFinishedPage').offsetParent;n++){check(!id('nwNext').disabled&&id('nwNext').getAttribute('aria-disabled')!=='true','Next disabled: '+id('nwError').textContent);id('nwNext').click();await new Promise(r=>setTimeout(r,60));}
        const dialog=id('newLabelWizard');const done=dialog.querySelector('form').onsubmit({preventDefault(){}});document.querySelector('[data-close-discard]')?.click();await done;
        check(!dialog.open,'wizard did not close: '+id('nwError').textContent);
        return {dpi:editing.dpi,width:editing.width_mm,height:editing.height_mm,page:editing.page,connection:getConnection()};`);
      console.log('ZPL document '+JSON.stringify(created));
      assert.equal(created.dpi,600);
      assert.ok(Math.abs(created.width-75.99)<.01&&Math.abs(created.height-125.65)<.01,'label size');
      assert.ok(Math.abs(created.page.width_mm-75.99)<.01&&Math.abs(created.page.height_mm-125.65)<.01,'page size');
      assert.deepEqual(created.connection,{type:'ip',ip:'127.0.0.1',port:9100});
      await run(`editing.elements.push({type:'text',label:'Text 1',text:'ZPL TEST',x_mm:5,y_mm:5,height_mm:5,width_mm:30});touchEditor();
        await window.openPrintDialog();
        await wait(()=>!id('pdPrint').disabled,'print ready');
        check(id('pdPrint').textContent==='Print ZPL (LAN)','ZPL button label '+id('pdPrint').textContent);
        check(id('pdDriverPrint').disabled,'driver button is off for the IP connection');`);
      await shot('print-zpl');
      received.length=0;
      await run(`id('pdPrint').click();await wait(()=>!id('printDialog').open,'ZPL print: '+id('pdMessage').textContent);`);
      await new Promise(r=>setTimeout(r,500));
      const zpl=received.join('');assert.match(zpl,/\^XA/);assert.match(zpl,/\^PW1795/,'ZPL width');
      await run(`await window.openPrintDialog();await wait(()=>[...id('pdPrinter').options].some(o=>o.value==='Fixture printer')&&!id('pdPrinter').disabled,'printer list');
        id('pdPrinter').value='Fixture printer';id('pdPrinter').dispatchEvent(new Event('change'));
        await wait(()=>!id('pdDriverPrint').disabled,'driver ready');
        check(id('pdPrint').textContent==='Print ZPL','ZPL button label for a Windows queue');`);
      await shot('print-driver');
      received.length=0;
      await run(`id('pdDriverPrint').click();await wait(()=>!id('printDialog').open,'driver print: '+id('pdMessage').textContent);`);
      assert.equal(driverJobs.length,1);
      assert.equal(driverJobs[0].deviceName,'Fixture printer');
      assert.equal(driverJobs[0].svgPages.length,1);
      assert.ok(Math.abs(driverJobs[0].width_mm-75.99)<.01&&Math.abs(driverJobs[0].height_mm-125.65)<.01,'driver page size');
      assert.ok(!received.join('').includes('^XA'),'driver printing must not send ZPL');
      console.log(JSON.stringify({passed:true}));app.exit(0);
    }catch(error){console.error(error);await shot('failure');app.exit(1);}
  });
});
server.listen(9100,'127.0.0.1',()=>{
  require('../gui/main');
  const stub=(channel,handler)=>{ipcMain.removeHandler(channel);ipcMain.handle(channel,handler);};
  stub('list-printers',()=>['Fixture printer']);
  stub('get-printer-resolution',()=>({dpi:203,source:'fixture'}));
  stub('print-printer-info',()=>({ok:true,status:'Normal',jobs:0,driver:'Fixture',port:'FIXTURE'}));
  stub('print-driver',(_event,job)=>{driverJobs.push(job);return {ok:true,count:job.svgPages.length};});
});
