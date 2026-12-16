'use strict';
// Walks every Next/Back page of the New Document Wizard in ZPL mode and checks the finished document.
// Runs in a bare BrowserWindow (no app single-instance lock): electron test/zpl-wizard-flow-runtime.js
const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { pathToFileURL } = require('node:url');

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'qlabel-zpl-flow-'));
app.setPath('userData', profile);
app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 900, height: 780, show: false, webPreferences: { contextIsolation: true, backgroundThrottling: false, offscreen: true } });
  const run = code => win.webContents.executeJavaScript(code);
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const step = () => run(`Number(document.querySelector('.nw-body').dataset.step)`);
  const click = id => run(`document.getElementById('${id}').click();new Promise(r=>setTimeout(r,30))`);
  const typeInto = (id, value) => run(`(()=>{const f=document.getElementById('${id}');f.value='${value}';f.dispatchEvent(new Event('input',{bubbles:true}));return new Promise(r=>setTimeout(r,20))})()`);
  try {
    const gui = path.resolve(__dirname, '..', 'gui'), fixture = path.join(profile, 'fixture.html');
    fs.writeFileSync(fixture, `<!doctype html><html><head><base href="${pathToFileURL(gui + path.sep).href}"></head><body><select id="printerSelect"><option>Zebra ZT411 (600 dpi)</option></select><div id="previewFrame"></div></body></html>`);
    await win.loadFile(fixture);
    await run(`window.settings={unit:'cm',ip:'192.168.254.254',connType:'printer',printerAddresses:[]};window.editing={dpi:300};window.current={file:'old.json'};window.rawTemplate={name:'Old'};
      window.measureUnit=()=>window.settings.unit||'in';
      window.mmPerUnit=(unit,dpi)=>({mm:1,cm:10,in:25.4,mil:0.0254,pt:25.4/72,dots:25.4/(dpi||203)})[unit]||1;
      window.setMeasurementUnit=unit=>{window.settings.unit=unit;document.dispatchEvent(new CustomEvent('measurement-unit-changed',{detail:{unit}}));};
      window.readEditorIntoDraft=()=>{};window.prepareEditorNavigation=async()=>true;window.rememberPrintPage=()=>{};window.blankTemplate=()=>({});window.openEditor=template=>{window.createdTemplate=template;};window.updateConnSummary=()=>{};window.hideProjectHome=()=>{};
      window.el=id=>document.getElementById(id);window.mmToUnit=(v,u)=>u==='in'?v/25.4:(u==='cm'?v/10:v);
      window.reloadTemplates=async()=>{};window.rememberRecentTemplate=()=>{};window.rememberProjectPrinter=async()=>{};window.openTemplateBrowser=async()=>({mode:'cancel',item:null});
      window.zebra={listPrinters:async()=>['Zebra ZT411 (600 dpi)'],getPrinterResolution:async()=>({dpi:600}),saveSettings:async v=>v,createTemplate:async t=>({ok:true,file:'new.json',name:t.name}),
        printerDetect:async()=>({ok:true,media:{model:'ZT410-300dpi',dpi:300,width_dots:2400,length_dots:1498,width_mm:203.2,height_mm:126.83}}),
        printerSetWidth:async()=>({ok:true}),printerDiscover:async()=>({ok:true,printers:[]}),printerMediaProfile:async()=>({}),openTemplateInNewWindow:async()=>({})};
      document.body.insertAdjacentHTML('beforeend','<select id="connType"><option value="ip">ip</option><option value="printer">printer</option></select><input id="ipInput">');window.onConnTypeChange=()=>{};
      HTMLDialogElement.prototype.showModal=function(){this.open=true;};HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new Event('close'));};void 0;`);
    for (const name of ['stock-catalog', 'windows-printer-list', 'stock-catalog-ui', 'stock-apply', 'stock-preview', 'new-label-stock-mode', 'zpl-wizard', 'new-label-wizard', 'modal-preview'])
      await run(fs.readFileSync(path.join(gui, name + '.js'), 'utf8') + ';void 0;');
    await run('openNewLabelWizard();new Promise(r=>setTimeout(r,50))');

    assert.equal(await step(), 0, 'wizard opens on the Starting Point page');
    await click('nwNext');
    assert.equal(await step(), 1, 'Next from Starting Point shows the printer page');

    // A Windows driver printer still gets Stock Selection (only ZPL skips it).
    await wait(300);
    await click('nwNext');
    assert.equal(await step(), 2, 'driver printers keep the Stock Selection page: ' + await run(`document.getElementById('nwError').textContent+' | printer='+document.getElementById('nwPrinter').value+' | opts='+document.getElementById('nwPrinter').options.length+' | aria='+nwNext.getAttribute('aria-disabled')`));
    assert.deepEqual(await run(`({yes:nwSideEdgesYes.checked,left:nwEdgeLeft.value})`), { yes: true, left: '0.127' }, 'driver printers keep the usual default side edges');
    await click('nwBack');
    assert.equal(await step(), 1);

    // Not ready: Next explains what is missing and stays on the page.
    await click('nwMethodZpl');
    await wait(800);
    await click('nwNext');
    const blocked = await run(`({step:Number(document.querySelector('.nw-body').dataset.step),error:document.getElementById('nwError').textContent})`);
    assert.equal(blocked.step, 1, 'Next without a sticker width stays on the printer page');
    assert.match(blocked.error, /width/i, `blocked Next says what is missing: ${blocked.error}`);

    await typeInto('nwZplWidth', '7.6');
    await click('nwNext');
    assert.equal(await step(), 3, 'ZPL skips Stock Selection: printer page goes straight to Items Per Page');
    await click('nwBack');
    assert.equal(await step(), 1, 'Back from Items Per Page skips Stock Selection too');
    await click('nwNext');
    assert.equal(await step(), 3);
    await click('nwNext');
    assert.equal(await step(), 4, 'Side Edges page');

    const edgesDefault = await run(`({yes:nwSideEdgesYes.checked,left:nwEdgeLeft.value,right:nwEdgeRight.value,width:nwWidth.value})`);
    assert.deepEqual(edgesDefault, { yes: false, left: '0', right: '0', width: '7.6' }, 'ZPL starts with no side edges and the typed sticker width');

    await click('nwSideEdgesYes');
    await typeInto('nwEdgeLeft', '0.2');
    await typeInto('nwEdgeRight', '0.2');
    const edged = await run(`({width:nwWidth.value,left:nwEdgeLeft.value,right:nwEdgeRight.value,size:nwSize.textContent})`);
    assert.equal(edged.width, '7.6', `side edges must not shrink the sticker width: ${JSON.stringify(edged)}`);
    assert.match(edged.size, /^Template Size: 7\.6 x 12\.683 cm$/, 'preview still reports the sticker size');

    // Going back to the printer page and forward again keeps the edges.
    await click('nwBack'); await click('nwBack');
    assert.equal(await step(), 1);
    await click('nwNext'); await click('nwNext');
    assert.equal(await step(), 4);
    assert.deepEqual(await run(`({yes:nwSideEdgesYes.checked,left:nwEdgeLeft.value,right:nwEdgeRight.value,width:nwWidth.value})`), { yes: true, left: '0.2', right: '0.2', width: '7.6' }, 'edges survive Back/Next through the printer page');

    const seen = [4];
    for (const expected of [5, 6, 7, 8]) { await click('nwNext'); seen.push(await step()); assert.equal(seen.at(-1), expected, `Next walks to step ${expected}`); }
    await click('nwBack'); await click('nwBack'); await click('nwBack'); await click('nwBack');
    assert.equal(await step(), 4, 'Back walks the same pages in reverse');
    for (let i = 0; i < 4; i++) await click('nwNext');
    assert.equal(await step(), 8);

    // Template Size page must not ask for the size again.
    await click('nwBack'); await click('nwBack');
    assert.equal(await step(), 6);
    const sizePage = await run(`(()=>{const hidden=sel=>getComputedStyle(document.querySelector(sel)).display==='none';return {preset:hidden('.nw-template-preset'),dims:hidden('.nw-template-dims'),note:hidden('.nw-template-note')}})()`);
    assert.deepEqual(sizePage, { preset: true, dims: true, note: true }, 'ZPL Template Size page hides the duplicate size inputs');
    await click('nwNext'); await click('nwNext');

    const created = JSON.parse(await run(`(async()=>{await document.querySelector('#newLabelWizard form').onsubmit({preventDefault(){}});const t=window.createdTemplate||{};return JSON.stringify({width_mm:t.width_mm,height_mm:t.height_mm,page:t.page,stock:t.stock,error:document.getElementById('nwError').textContent})})()`));
    assert.equal(created.error, '', `finish succeeds: ${created.error}`);
    assert.equal(created.width_mm, 76, 'template is the 7.6 cm sticker');
    assert.equal(created.page.width_mm, 80, 'paper is the whole 8.0 cm roll');
    assert.equal(created.page.left_mm, 2); assert.equal(created.page.right_mm, 2);
    assert.equal(created.page.gap_y_mm, 2, 'vertical gap 0.2 cm');
    assert.equal(created.stock.liner_left_mm + created.stock.liner_right_mm, 0, 'edges are page margins, not counted again as liner');

    console.log('PASS zpl wizard flow');
    app.exit(0);
  } catch (error) {
    console.log('FAIL zpl wizard flow: ' + (error.stack || error));
    app.exit(1);
  }
});
