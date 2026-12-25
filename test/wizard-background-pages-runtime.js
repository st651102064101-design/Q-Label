'use strict';
// Template Background step was removed; Template Size goes straight to Finished.
const { app, BrowserWindow } = require('electron'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'qlabel-wizard-bg-'));
app.setPath('userData', profile); app.disableHardwareAcceleration();
const timer = setTimeout(() => app.exit(1), 90000);
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 900, height: 780, show: false, webPreferences: { contextIsolation: true, backgroundThrottling: false, offscreen: true } });
  try {
    const gui = path.resolve(__dirname, '../gui'), fixture = path.join(profile, 'fixture.html');
    fs.writeFileSync(fixture, `<!doctype html><html><head><base href="${pathToFileURL(gui + path.sep).href}"></head><body><select id="printerSelect"><option>Zebra ZT411 (600 dpi)</option></select></body></html>`);
    await win.loadFile(fixture);
    const run = code => win.webContents.executeJavaScript(code).catch(error => {
      console.error('Wizard fixture failed while executing',code.slice(0,100));
      throw error;
    });
    await run("window.settings={};window.measureUnit=()=>window.settings.unit||'in';window.setMeasurementUnit=u=>{window.settings.unit=u;};window.el=id=>document.getElementById(id);window.mmPerUnit=u=>({mm:1,cm:10,in:25.4})[u]||1;window.mmToUnit=(v,u)=>v/window.mmPerUnit(u);window.zebra={getPrinterResolution:async()=>({dpi:600}),listPrinters:async()=>['Zebra ZT411 (600 dpi)'],saveSettings:async value=>value};void 0;");
    for (const name of ['color-picker', 'stock-catalog', 'stock-apply', 'stock-preview', 'new-label-stock-mode', 'zpl-wizard', 'new-label-wizard', 'modal-preview', 'modal-windows']) await run(fs.readFileSync(path.join(gui, name + '.js'), 'utf8') + ';void 0;');
    const error=await run("(async()=>{try{await openNewLabelWizard();return null;}catch(e){return e.stack;}})()");
    assert.equal(error,null);
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const heading = () => run("document.querySelector('.nw-heading strong').textContent");
    const next = async () => { await run('nwNext.click()'); await wait(30); };
    for (let i = 0; i < 14 && await heading() !== 'Template Size'; i++) {
      if (await heading() === 'Stock Selection') await run('nwStockCustom.click()');
      await run("(async()=>{for(let k=0;k<100&&nwNext.disabled;k++)await new Promise(r=>setTimeout(r,10));nwNext.click();})()"); await wait(40);
    }
    assert.equal(await heading(), 'Template Size');
    await next();
    assert.equal(await heading(), 'Finished!');
    assert.equal(await run("!!document.getElementById('nwTemplateBackground')"), false, 'background section removed from wizard DOM');
    console.log('PASS wizard skips background to finished');
    clearTimeout(timer); app.exit(0);
  } catch (error) { console.error(error); clearTimeout(timer); app.exit(1); }
});