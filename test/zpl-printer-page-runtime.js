'use strict';
const { app, BrowserWindow } = require('electron');
const path = require('node:path');
const assert = require('node:assert/strict');

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false });
  try {
    await win.loadURL('about:blank');
    await win.webContents.executeJavaScript(`
      document.body.innerHTML = '<div id="newLabelWizard"><section><label for="nwPrinter">Printer</label><div class="nw-printer-picker"><select id="nwPrinter"></select></div></section></div>';
      window.writes = 0;
      window.zebra = {
        printerDetect: async () => ({ok:true,media:{dpi:300,height_mm:74.85,model:'ZT410'}}),
        printerSetWidth: async () => { window.writes++; },
        printerDiscover: () => { window.discoverCount = (window.discoverCount || 0) + 1; return window.discoverCount === 1 ? new Promise(resolve => { window.finishSearch = resolve; }) : Promise.resolve({ok:true,printers:[{name:'ZT410',ip:'192.168.254.254'},{name:'ZM400',ip:'192.168.9.9'}]}); }
      };
      void 0;
    `);
    const source = require('node:fs').readFileSync(path.join(__dirname, '../gui/zpl-wizard.js'), 'utf8');
    await win.webContents.executeJavaScript(source);
    const result = await win.webContents.executeJavaScript(`(async () => {
      const get = id => document.getElementById(id);
      const host = document.createElement('div');
      host.id = 'nwZplLabelSize';
      document.body.append(host);
      const wizard = window.ZplWizard.mount(document.querySelector('section'), {
        onChange() {}, savedIp: () => '192.168.254.254', savedZpl: () => true, savedUnit: () => 'cm',
        knownPrinters: () => [{ip:'192.168.1.100',name:'ZT410-old'},{ip:'192.168.254.254',name:'ZT410'}],
        wizardStep: () => 4, labelSizeOnSideEdges: true,
        unusedVerticalMm: () => ({ top: 1, bottom: 1 })
      });
      wizard.placeLabelSize(host);
      wizard.reset();
      await new Promise(resolve => setTimeout(resolve, 0));
      const measured = get('nwZplHeight').value;
      get('nwZplRefresh').click();
      await new Promise(resolve => setTimeout(resolve, 0));
      const waitingForWidth = get('nwZplReady').hidden;
      get('nwZplWidth').value = '3';
      get('nwZplWidth').dispatchEvent(new Event('input'));
      get('nwZplHeight').value = '2';
      get('nwZplHeight').dispatchEvent(new Event('input'));
      const preset = wizard.values();
      const dismissedOnInput = get('nwZplReady').hidden;
      const display = [get('nwZplWidth').value, get('nwZplHeight').value];
      get('nwZplHeight').value = '2.5';
      get('nwZplHeight').dispatchEvent(new Event('input'));
      const custom = wizard.values().height_mm;
      await wizard.commitWidth();
      get('nwZplPick').click();
      const loadingBeforeSearch = get('nwZplPrinterList').querySelector('.nw-zpl-loading')?.textContent;
      const menu = get('nwZplPrinterList');
      const recentsOnly = [...menu.querySelectorAll('.nw-zpl-menu-item')].map(item => item.dataset.ip);
      menu.querySelector('.nw-zpl-menu-search').click();
      const loading = get('nwZplPrinterList').querySelector('.nw-zpl-loading')?.textContent;
      window.finishSearch({ok:true,printers:[{name:'ZT410',ip:'192.168.254.254'},{name:'ZM400',ip:'192.168.9.9'}]});
      await new Promise(resolve => setTimeout(resolve, 0));
      const items = [...menu.querySelectorAll('.nw-zpl-menu-item')].map(item => item.dataset.ip);
      const current = [...menu.querySelectorAll('.nw-zpl-menu-item.is-current')].map(item => item.dataset.ip);
      const header = menu.querySelector('.nw-zpl-menu-status').textContent;
      const footer = menu.querySelector('.nw-zpl-menu-footer:not(.nw-zpl-menu-search)').textContent;
      const menuShown = !menu.hidden;
      get('nwZplPick').click();
      await new Promise(resolve => setTimeout(resolve, 0));
      const closedAfterToggle = menu.hidden;
      get('nwZplPick').click();
      await new Promise(resolve => setTimeout(resolve, 0));
      menu.querySelector('.nw-zpl-menu-item[data-ip="192.168.9.9"]').click();
      await new Promise(resolve => setTimeout(resolve, 50));
      const chosen = {ip:get('nwZplIp').value,menuHidden:menu.hidden};
      get('nwZplWidth').value = '';
      get('nwZplWidth').dispatchEvent(new Event('input'));
      const quiet = get('nwZplStatus').dataset.state === 'warn' && /label width/.test(get('nwZplStatus').textContent);
      wizard.reportProblem();
      const problem = {
        text: /label width/.test(get('nwZplStatus').textContent),
        inPrinterCard: !!get('nwZplStatus').closest('.nw-zpl-connection'),
        focus: document.activeElement.id,
        invalid: get('nwZplWidth').getAttribute('aria-invalid')
      };
      const layout = {hints: document.querySelectorAll('.nw-size-field small').length, diagram: !!document.querySelector('.nw-size-diagram svg')};
      return {measured,waitingForWidth,dismissedOnInput,preset,display,custom,writes,loadingBeforeSearch,recentsOnly,loading,items,current,header,footer,menuShown,closedAfterToggle,chosen,quiet,problem,layout};
    })()`);
    assert.deepEqual(result, {
      measured: '7.48', waitingForWidth:true, dismissedOnInput:true,
      preset: {ok:true,ip:'192.168.254.254',dpi:300,width_mm:30,height_mm:18,gap_mm:2},
      display: ['3','2'], custom: 23, writes: 0, loadingBeforeSearch: undefined, loading: 'Loading\u2026',
      recentsOnly: ['192.168.1.100','192.168.254.254'],
      items: ['192.168.1.100','192.168.254.254','192.168.9.9'],
      current: ['192.168.254.254'],
      header: 'Connected to 192.168.254.254',
      footer: 'Enter IP Address\u2026',
      menuShown: true, closedAfterToggle: true,
      chosen: {ip:'192.168.9.9',menuHidden:true},
      quiet: false,
      problem: {text:true,inPrinterCard:true,focus:'nwZplWidth',invalid:'true'},
      layout: {hints:2,diagram:false}
    });
    console.log('Printer page runtime passed');
    app.exit(0);
  } catch (error) {
    console.error(error);
    app.exit(1);
  }
});
