'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {PRESET,validIp,checkValues}=require('../gui/zpl-wizard');
const {detectMedia}=require('../lib/printer-media-profile');
const {driverPrintOptions,printSvgPages}=require('../lib/driver-print');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');

test('ZPL preset is the ZT411 600 dpi 76 x 125 mm stock',()=>{
  assert.deepEqual({...PRESET},{dpi:600,width_mm:76,height_mm:125});
});
test('ZPL size boxes convert between mm, cm and inches',()=>{
  const {toUnit,toMm}=require('../gui/zpl-wizard');
  assert.equal(toUnit(75.99,'mm'),'75.99');
  assert.equal(toUnit(75.99,'cm'),'7.6','display rounds to two decimal places');
  assert.equal(toUnit(101.6,'in'),'4');
  assert.equal(toMm('7.599','cm'),75.99);
  assert.equal(toMm('4','in'),101.6);
  assert.ok(Number.isNaN(toMm('','cm')),'an empty box stays invalid');
});
test('after Calibrate the width is left empty and has to be measured',()=>{
  assert.match(checkValues({...PRESET,ip:'192.168.1.5',width_mm:NaN}).error,/label width/);
  assert.match(read('gui/zpl-wizard.js'),/if \(calibrate\) \{[^\n]*q\('Width'\)\.value = ''/);
});
test('ZPL units match System Settings and dpi is read only',()=>{
  const {UNITS,toUnit,toMm}=require('../gui/zpl-wizard');
  const system=[...read('gui/index.html').matchAll(/<option value="(\w+)" data-i18n="unit\.\w+">/g)].map(m=>m[1]);
  assert.deepEqual(Object.keys(UNITS),system);
  assert.equal(toUnit(25.4,'dots',600),'600');
  assert.equal(toMm('203','dots',203),25.4);
  assert.equal(toUnit(25.4,'mil'),'1000');
  assert.equal(toUnit(25.4,'pt'),'72');
  assert.match(read('gui/zpl-wizard.js'),/<input id="nwZplDpi" type="text" readonly/);
  assert.match(checkValues({...PRESET,ip:'192.168.1.5',dpi:''}).error,/Read the printer/);
});
test('width starts empty and the height starts in printer-measured mode',()=>{
  const source=read('gui/zpl-wizard.js');
  assert.match(source,/id="nwZplHeight" type="number"[^>]*readonly/);
  assert.match(source,/if \(!widthTyped\) clearSize\('Width'\);/);
  assert.doesNotMatch(source,/showSize\('Width', Number\(media\.width_mm\)\)/);
});
test('document size presets are physical dimensions independent of the display unit',()=>{
  const {LABEL_SIZES,toUnit,toMm}=require('../gui/zpl-wizard');
  assert.deepEqual(LABEL_SIZES,[[30,20],[40,30],[50,30]]);
  for(const [width,height] of LABEL_SIZES){
    assert.equal(toMm(toUnit(width,'cm'),'cm'),width);
    assert.equal(toMm(toUnit(height,'cm'),'cm'),height);
  }
});
test('ZPL values are validated before a document is created',()=>{
  assert.equal(validIp('192.168.1.5'),true);
  for(const bad of ['','192.168.1','192.168.1.999','printer'])assert.equal(validIp(bad),false);
  assert.equal(checkValues({...PRESET,ip:'192.168.1.5'}).ok,true);
  assert.equal(checkValues({...PRESET,ip:'192.168.1.5',width_mm:NaN}).incomplete,true,'an empty box is not an alarm');
  assert.equal(checkValues({...PRESET,ip:'192.168.1.5',width_mm:900}).incomplete,undefined,'a wrong value is');
  assert.equal(checkValues({...PRESET,ip:''}).ok,false);
  assert.equal(checkValues({ip:'192.168.1.5',dpi:0,width_mm:76,height_mm:125}).ok,false);
  assert.equal(checkValues({ip:'192.168.1.5',dpi:600,width_mm:0,height_mm:125}).ok,false);
  assert.equal(checkValues({ip:'192.168.1.5',dpi:600,width_mm:76,height_mm:'abc'}).ok,false);
  assert.equal(checkValues({...PRESET,ip:'192.168.1.5'}).gap_mm,0);
  assert.equal(checkValues({...PRESET,ip:'192.168.1.5',gap_mm:18}).gap_mm,18);
  assert.equal(checkValues({...PRESET,ip:'192.168.1.5',gap_mm:501}).ok,false);
});
test('printer addresses keep the newest IP first and include the printer name',()=>{
  const {rememberPrinter,knownPrinters}=require('../gui/zpl-wizard');
  assert.deepEqual(rememberPrinter([{ip:'192.168.254.254',name:'ZT410'}],'192.168.254.254'),[{ip:'192.168.254.254',name:'ZT410'}]);
  assert.equal(rememberPrinter([{ip:'192.168.254.254',name:'ZT410'}],'192.168.254.254','ZT410-300dpi')[0].name,'ZT410-300dpi');
  assert.deepEqual(rememberPrinter(['nope'],'192.168.1.999'),[]);
  assert.deepEqual(knownPrinters({ip:'192.168.254.254',printerName:'ZT410-300dpi',printerAddresses:['192.168.1.5'],printerProfiles:{a:{host:'10.0.0.8',model:'ZD420'}}}),[{ip:'192.168.254.254',name:'ZT410-300dpi'},{ip:'192.168.1.5',name:''},{ip:'10.0.0.8',name:'ZD420'}]);
  assert.match(read('gui/zpl-wizard.js'),/id="nwZplPick"/);
  assert.match(read('gui/zpl-wizard.js'),/printerDiscover/);
  assert.match(read('gui/zpl-wizard.js'),/Loading…/);
  assert.match(read('gui/new-label-wizard.js'),/id="nwEdgeTop"/);
  assert.match(read('gui/new-label-wizard.js'),/id="nwEdgeBottom"/);
  for(const text of ['Not connected','Connected to ','Recent IP','Printers on LAN','Enter IP Address…'])assert.ok(read('gui/zpl-wizard.js').includes(text),text);
  assert.match(read('gui/zpl-wizard.js'),/aria-label="Reconnect"/);
  assert.match(read('gui/new-label-wizard.js'),/printerAddresses/);
});
test('the wizard shows Calibrate and margin fields on the side-edges page',()=>{
  const source=read('gui/zpl-wizard.js');
  assert.match(source,/id="nwZplCalibrate"/);
  assert.doesNotMatch(source,/nwZplGapPreset/);
  assert.doesNotMatch(source,/#nwZplCalibrate\{display:none/);
  assert.match(source,/liner: sticker \+ side edges/);
  assert.match(source,/unusedVerticalMm/);
});
const printer=(values)=>async(_host,_port,command)=>{
  if(command==='~HI')return values.identity;
  if(command.includes('ezpl.print_width'))return values.width;
  if(command.includes('zpl.label_length'))return values.length;
  throw Error('unexpected command '+command);
};
test('printer detection converts dots with the true 600 dpi resolution',async()=>{
  const media=await detectMedia({host:'x',port:9100},printer({identity:'\x02ZT411-600dpi,V92.21.39Z,24,8176KB\x03',width:'1795',length:'2968'}));
  assert.deepEqual(media,{model:'ZT411-600dpi',dpi:600,width_dots:1795,length_dots:2968,width_mm:75.988,height_mm:125.645});
});
test('printer detection never asks the printer to feed or change settings',async()=>{
  const commands=[];
  await detectMedia({host:'x'},async(h,p,command)=>{commands.push(command);return command==='~HI'?'ZD,V1,8,1KB':'800';});
  assert.ok(commands.every(command=>command==='~HI'||command.startsWith('! U1 getvar')));
});
test('a network search lists only hosts that answer as Zebra printers',async()=>{
  const {subnetHosts,isZebraIdentity,isZebraSnmpText,isOfficePrinterSnmpText,classifyLanPrinter,snmpPacketText,discoverPrinters,discoverHost}=require('../lib/printer-media-profile');
  assert.deepEqual(subnetHosts('192.168.254.20','255.255.255.0').filter(ip=>ip.endsWith('.20')),[]);
  assert.equal(subnetHosts('192.168.254.20','255.255.255.0').length,253);
  assert.equal(subnetHosts('10.0.0.5','255.0.0.0').length,0);
  assert.equal(isZebraIdentity('\x02ZT410-300dpi,V84,8,1024KB\x03'),true);
  assert.equal(isZebraIdentity('HTTP/1.1 200 OK'),false);
  assert.equal(isZebraSnmpText('Zebra Technologies ZTC ZT410-300dpi'),true);
  assert.equal(isOfficePrinterSnmpText('HP ETHERNET MULTI-ENVIRONMENT, JETDIRECT'),true);
  assert.equal(classifyLanPrinter('HP LaserJet'),'other');
  assert.equal(classifyLanPrinter('Zebra ZTC ZT411-600dpi'),'zebra');
  const snmpZebra=snmpTlv(0x04,Buffer.from('Zebra ZTC ZT410-300dpi','utf8'));
  assert.equal(snmpPacketText(Buffer.concat([Buffer.from([0,0]),snmpZebra])),'Zebra ZTC ZT410-300dpi');
  const probes=[];
  const printers=await discoverPrinters(()=>({lan:[{address:'192.168.254.20',netmask:'255.255.255.0',family:'IPv4',internal:false}]}),{
    snmpGet:async ip=>ip.endsWith('.254')?Buffer.from('Zebra ZTC ZT410-300dpi','utf8'):ip.endsWith('.1')?Buffer.from('HP LaserJet','utf8'):null,
    tcpOpen:async()=>true,
    probe:async ip=>{probes.push(ip);return 'ZT410-300dpi,V84,8,1KB';},
    allowRawProbe:false
  });
  assert.deepEqual(printers,[{ip:'192.168.254.254',name:'ZT410-300dpi'}]);
  assert.deepEqual(probes,[],'office printers and unknown hosts must not get ~HI');
  const trusted=await discoverHost('192.168.254.55',{trustedIps:['192.168.254.55'],allowRawProbe:false,snmpGet:async()=>null,tcpOpen:async()=>true,probe:async()=>'ZT411-600dpi,V92,24,8176KB'});
  assert.deepEqual(trusted,{ip:'192.168.254.55',name:'ZT411-600dpi'});
});
function snmpTlv(tag,content){
 const encodeLength=length=>length<128?Buffer.from([length]):Buffer.from([0x80,1,length]);
 return Buffer.concat([Buffer.from([tag]),encodeLength(content.length),content]);
}
test('printer detection fails clearly on missing values',async()=>{
  await assert.rejects(detectMedia({host:'x'},printer({identity:'nonsense',width:'1',length:'1'})),/resolution/);
  await assert.rejects(detectMedia({host:'x'},printer({identity:'ZT,V1,24,1KB',width:undefined,length:'10'})),/media size/);
});
test('saving the width writes dots, reads them back, then saves the printer settings',async()=>{
  const {setPrintWidth}=require('../lib/printer-media-profile');
  const sent=[],send=async(h,p,buffer)=>sent.push(buffer.toString('ascii').trim());
  const identity='ZT411-600dpi,V92,24,8176KB';
  const saved=await setPrintWidth({host:'x',port:9100},100,send,printer({identity,width:'2362'}),async()=>{});
  assert.deepEqual(saved,{width_dots:2362,width_mm:99.99});
  assert.deepEqual(sent,['! U1 setvar "ezpl.print_width" "2362"','^XA^JUS^XZ']);
  sent.length=0;
  await assert.rejects(setPrintWidth({host:'x'},100,send,printer({identity,width:'1795'}),async()=>{}),/did not accept/);
  assert.equal(sent.includes('^XA^JUS^XZ'),false,'a refused width is not saved');
  sent.length=0;
  await assert.rejects(setPrintWidth({host:'x'},0,send,printer({identity}),async()=>{}),/width/);
  assert.equal(sent.length,0);
});
test('the width ruler spans the head in mm and restores the print width without saving',async()=>{
  const {widthRulerZpl,printWidthRuler}=require('../lib/printer-media-profile');
  const zpl=widthRulerZpl(600/25.4,1200);
  assert.match(zpl,/^\^XA\n\^PW2457\n/);assert.match(zpl,/\^FD0\^FS/);assert.match(zpl,/\^FD100\^FS/);assert.doesNotMatch(zpl,/\^JU/);
  const sent=[];
  await printWidthRuler({host:'x'},async(h,p,b)=>sent.push(b.toString('ascii')),printer({identity:'ZT411-600dpi,V92,24,8176KB',width:'1795',length:'1200'}),async()=>{});
  assert.equal(sent.length,2);assert.match(sent[1],/setvar "ezpl\.print_width" "1795"/);
});
test('driver printing uses the label size in microns without margins or scaling',()=>{
  const options=driverPrintOptions({deviceName:' Office Printer ',width_mm:76,height_mm:125});
  assert.equal(options.deviceName,'Office Printer');
  assert.deepEqual(options.pageSize,{width:76000,height:125000});
  assert.deepEqual(options.margins,{marginType:'none'});
  assert.equal(options.silent,true);assert.equal(options.scaleFactor,100);
  assert.throws(()=>driverPrintOptions({deviceName:'',width_mm:76,height_mm:125}),/Windows printer/);
  assert.throws(()=>driverPrintOptions({deviceName:'x',width_mm:0,height_mm:125}));
});
function fakeWindow(result,seen){
  return class{
    constructor(){this.destroyed=false;seen.window=this;this.webContents={print:(options,done)=>{seen.options=options;done(...result);}};}
    async loadFile(file){seen.html=fs.readFileSync(file,'utf8');seen.file=file;}
    isDestroyed(){return this.destroyed;}
    destroy(){this.destroyed=true;}
  };
}
const page='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 76 125"></svg>';
test('driver printing sends one page per label and cleans up',async()=>{
  const seen={};
  const result=await printSvgPages({BrowserWindow:fakeWindow([true],seen),tmpDir:os.tmpdir(),deviceName:'P',svgPages:[page,page],width_mm:76,height_mm:125});
  assert.equal(result.count,2);assert.equal((seen.html.match(/<section>/g)||[]).length,2);
  assert.equal(seen.window.destroyed,true);assert.equal(fs.existsSync(seen.file),false);
});
test('driver printing reports a rejected job',async()=>{
  const seen={};
  await assert.rejects(printSvgPages({BrowserWindow:fakeWindow([false,'canceled'],seen),tmpDir:os.tmpdir(),deviceName:'P',svgPages:[page],width_mm:76,height_mm:125}),/canceled/);
  assert.equal(seen.window.destroyed,true);
});
test('print dialog, preload and main process expose separate ZPL and driver paths',()=>{
  const dialog=read('gui/print-dialog.js'),preload=read('gui/preload.js');
  assert.match(dialog,/id="pdDriverPrint"/);assert.match(dialog,/Print ZPL \(LAN\)/);assert.match(dialog,/window\.zebra\.printDriver\(/);  assert.match(dialog,/promptDriverPrinter/);assert.match(dialog,/paDriverConfirm/);assert.match(dialog,/rememberedDriverPrinter/);assert.match(dialog,/driverPrinter/);
  assert.match(preload,/'print-driver'/);assert.match(preload,/'printer-detect'/);
  assert.match(read('gui/main.js'),/ipcMain\.handle\('print-driver'/);
  assert.match(read('gui/print-ipc.js'),/ipcMain\.handle\('printer-detect'/);
  assert.match(read('gui/document-launch-defer.js'),/'zpl-wizard\.js',\s*'new-label-wizard\.js'/);
});
test('a Windows printer does not leave the hidden ZPL width required, so Finish can submit the wizard',async()=>{
  const {JSDOM}=require('jsdom');
  const dom=new JSDOM('<!doctype html><html><head></head><body><select id="printerSelect"><option value="OneNote (Desktop)">OneNote (Desktop)</option></select><div id="previewFrame"></div></body></html>',{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost'}),w=dom.window;
  try{
    w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
    w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
    w.settings={};w.editing=null;w.current=null;w.rawTemplate=null;
    w.measureUnit=()=>'mm';w.mmPerUnit=(unit,dpi)=>({mm:1,cm:10,in:25.4,mil:0.0254,pt:25.4/72,dots:25.4/(dpi||203)})[unit]||1;w.setMeasurementUnit=()=>{};
    w.readEditorIntoDraft=()=>{};w.prepareEditorNavigation=async()=>true;w.rememberPrintPage=()=>{};w.blankTemplate=()=>({});w.openEditor=()=>{};w.updateConnSummary=()=>{};w.hideProjectHome=()=>{};
    w.el=id=>w.document.getElementById(id);
    w.eval(read('gui/stock-catalog.js'));w.QLabelStockCatalog={...w.QLabelStockCatalog};
    w.reloadTemplates=async()=>{};w.rememberRecentTemplate=()=>{};w.rememberProjectPrinter=async()=>{};w.openTemplateBrowser=async()=>({mode:'cancel',item:null});
    w.zebra={getPrinterResolution:async()=>({dpi:300}),listPrinters:async()=>['OneNote (Desktop)'],saveSettings:async value=>value,createTemplate:async template=>({ok:true,file:template.name+'.json',name:template.name})};
    for(const file of ['gui/windows-printer-list.js','gui/stock-catalog-ui.js','gui/new-label-stock-mode.js','gui/zpl-wizard.js','gui/new-label-wizard.js'])w.eval(read(file));
    w.openNewLabelWizard();await new Promise(resolve=>setImmediate(resolve));
    const width=w.document.getElementById('nwZplWidth'),form=w.document.querySelector('#newLabelWizard form');
    const pick=id=>{const radio=w.document.getElementById(id);radio.checked=true;radio.dispatchEvent(new w.Event('change',{bubbles:true}));};
    assert.ok(width&&form,'the ZPL panel is mounted in the wizard form');
    assert.equal(w.document.getElementById('nwMethodDriver').checked,true);
    assert.equal(width.required,false,'the hidden ZPL width is not required for a Windows printer');
    assert.equal(form.checkValidity(),true,'no hidden box blocks Finish');
    pick('nwMethodZpl');
    assert.equal(width.required,true,'ZPL over LAN needs the width');
    assert.equal(width.getAttribute('aria-required'),'true');
    pick('nwMethodDriver');
    assert.equal(width.required,false);
    assert.equal(form.checkValidity(),true);
  }finally{dom.window.close();}
});
