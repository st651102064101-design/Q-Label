'use strict';

const { contextBridge, ipcRenderer } = require('electron');
const supportsWindowClosePrompt=ipcRenderer.sendSync('window-close-handler-status')===true;
const openingDocumentFromFile = ipcRenderer.sendSync('peek-launch-label-path') === true;
const qlabelLaunch = {
  openingDocument: openingDocumentFromFile,
  suppressNewLabelWizard: openingDocumentFromFile,
  newDocument: typeof process !== 'undefined' && Array.isArray(process.argv) && process.argv.includes('--qlabel-new-document'),
};

contextBridge.exposeInMainWorld('__QLABEL_OPENING_DOCUMENT__', openingDocumentFromFile);
contextBridge.exposeInMainWorld('__QLABEL_LAUNCH__', qlabelLaunch);
contextBridge.exposeInMainWorld('zebra', {
  documentReady: details => ipcRenderer.send('document-first-paint',details),
  startupHomeReady: () => ipcRenderer.send('startup-home-paint'),
  listTemplates: () => ipcRenderer.invoke('list-templates'),
  loadTemplateRaw: (file) => ipcRenderer.invoke('load-template-raw', file),
  loadTemplateFromPath: (absPath) => ipcRenderer.invoke('load-template-from-path', absPath),
  describeLabelDocumentPath: (absPath) => ipcRenderer.invoke('describe-label-document-path', absPath),
  loadEditHistory: (file) => ipcRenderer.invoke('load-edit-history', file),
  saveEditHistory: (file, history) => ipcRenderer.invoke('save-edit-history', { file, history }),
  saveEditHistorySync: (file, history) => ipcRenderer.sendSync('save-edit-history-sync', { file, history }),
  saveTemplate: (file, json) => ipcRenderer.invoke('save-template', { file, json }),
  createTemplate: async json => {
    try{return await ipcRenderer.invoke('create-template',json);}
    catch(error){
      if(String(error?.message||error).includes("No handler registered for 'create-template'"))return {ok:false,error:'Save your work and restart Q-Label once to enable safe creation of new projects.'};
      throw error;
    }
  },
  saveTemplateSync: (file, json, options) => ipcRenderer.sendSync('save-template-sync', { file, json, createCopy:options?.createCopy }),
  deleteTemplate: (file) => ipcRenderer.invoke('delete-template', file),
  renameTemplate: (file, name) => ipcRenderer.invoke('rename-template', { file, name }),
  duplicateTemplate: (file, name) => ipcRenderer.invoke('duplicate-template', { file, name }),
  revealTemplate: (file) => ipcRenderer.invoke('reveal-template', file),
  copyTemplatePath: (file) => ipcRenderer.invoke('copy-template-path', file),
  listPrinters: () => ipcRenderer.invoke('list-printers'),
  printerPaperSources: name => ipcRenderer.invoke('printer-paper-sources',name),
  getInstalledFontFamilies: () => ipcRenderer.invoke('get-installed-font-families'),
  getWindowsFontDirectory: () => ipcRenderer.invoke('get-windows-font-directory'),
  getPrinterResolution: async name => {
    try{return await ipcRenderer.invoke('get-printer-resolution',name);}
    catch(error){
      // Renderer hot reload cannot install handlers in an already-running main process.
      if(String(error?.message||error).includes("No handler registered for 'get-printer-resolution'")){
        const match=String(name||'').match(/\b(\d{2,4})\s*dpi\b/i),dpi=match?Number(match[1]):null;
        return{code:'APP_RESTART_REQUIRED',...(Number.isInteger(dpi)&&dpi>=72&&dpi<=2400?{dpi,source:'printer-name-fallback'}:{}),notice:dpi?`Using the selected printer queue's nominal resolution (${dpi} dpi). Save your label and restart Q-Label to read its exact driver resolution.`:'Save your label and restart Q-Label once to load printer driver support.'};
      }
      throw error;
    }
  },
  pickFile: (kind) => ipcRenderer.invoke('pick-file', kind),
  saveFile: (payload) => ipcRenderer.invoke('save-file', payload),
  chooseImageExport: payload => ipcRenderer.invoke('choose-image-export', payload),
  savePng: (payload) => ipcRenderer.invoke('save-png', payload),
  savePdf: (payload) => ipcRenderer.invoke('save-pdf', payload),
  copyImage: (payload) => ipcRenderer.invoke('copy-image', payload),
  importAccess: () => ipcRenderer.invoke('import-access'),
  reloadAccess: (file) => ipcRenderer.invoke('reload-access', file),
  database: {
    prerequisites: options => ipcRenderer.invoke('database-prerequisites', options),
    discoverServers: () => ipcRenderer.invoke('database-discover-servers'),
    detect: typeId => ipcRenderer.invoke('database-detect', typeId),
    listDatabases: request => ipcRenderer.invoke('database-list-databases', request),
    cancelLookup: request => ipcRenderer.invoke('database-cancel-lookup', request),
    selectFile: request => ipcRenderer.invoke('database-select-file', request),
    pick: request => ipcRenderer.invoke('database-pick', request),
    pickConnectionFile: typeId => ipcRenderer.invoke('database-pick-connection-file', typeId),
    open: request => ipcRenderer.invoke('database-open', request),
    inspect: request => ipcRenderer.invoke('database-inspect', request),
    preview: request => ipcRenderer.invoke('database-preview', request),
    materialize: request => ipcRenderer.invoke('database-materialize', request),
    schema: request => ipcRenderer.invoke('database-schema', request),
    read: request => ipcRenderer.invoke('database-read', request),
    refresh: request => ipcRenderer.invoke('database-refresh', request),
    dispose: request => ipcRenderer.invoke('database-dispose', request)
  },
  renderLabelPng: (payload) => ipcRenderer.invoke('render-label-png', payload),
  testConnection: (connection) => ipcRenderer.invoke('test-connection', connection),
  diagnose: (connection) => ipcRenderer.invoke('diagnose', connection),
  qrMatrix: (text) => ipcRenderer.invoke('qr-matrix', text),
  dmImage: (text) => ipcRenderer.invoke('dm-image', text),
  getSettings: () => ipcRenderer.invoke('get-settings'),
  saveSettings: (obj) => ipcRenderer.invoke('save-settings', obj),
  rememberPrintRegistration: (payload) => ipcRenderer.invoke('remember-print-registration', payload),
  printRegistrationTest: (payload) => ipcRenderer.invoke('print-registration-test', payload),
  saveSettingsSync: (obj) => ipcRenderer.sendSync('save-settings-sync', obj),
  resetSettings: () => ipcRenderer.invoke('reset-settings'),
  barcodeCatalog:()=>ipcRenderer.invoke('barcode-catalog'),
  barcodeEncode:spec=>ipcRenderer.invoke('barcode-encode',spec),
  appVersion: () => ipcRenderer.invoke('app-version'),
  supportsWindowClosePrompt,
  approveWindowClose: () => ipcRenderer.send('approve-window-close'),
  revealWindowForClosePrompt: () => ipcRenderer.send('reveal-window-for-close-prompt'),
  setModalWindowActive: active => ipcRenderer.send('modal-window-active', active === true),
  onWindowCloseRequested: (callback) => {
    const listener=()=>callback();
    ipcRenderer.on('window-close-requested',listener);
    return ()=>ipcRenderer.removeListener('window-close-requested',listener);
  },
  setWindowTitle: (title) => ipcRenderer.send('sync-window-title', title),
  setTitleBarTheme: theme => ipcRenderer.send('titlebar-theme', theme === 'dark' ? 'dark' : 'light'),
  getLaunchLabelPath: () => ipcRenderer.invoke('get-launch-label-path'),
  onOpenLabelDocument: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('open-label-document', listener);
    return () => ipcRenderer.removeListener('open-label-document', listener);
  },
  openTemplatesFolder: () => ipcRenderer.invoke('open-templates-folder'),
  serverStart: () => ipcRenderer.invoke('server-start'),
  serverStop: () => ipcRenderer.invoke('server-stop'),
  serverStatus: () => ipcRenderer.invoke('server-status'),
  print: (payload) => ipcRenderer.invoke('print', payload),
  printPages: (payload) => ipcRenderer.invoke('print-pages',payload),
  onPrintPart: callback => {
    ipcRenderer.on('print-part',async(_event,{id,part})=>{
      try{ipcRenderer.send('print-part-result',id,await callback(part));}
      catch(error){ipcRenderer.send('print-part-result',id,{ok:false,error:error.message});}
    });
  },
  preparePrintJob: (payload) => ipcRenderer.invoke('prepare-print-job', payload),
  resetSourceSerialization: payload => ipcRenderer.invoke('reset-source-serialization', payload),
  prepareSourceInputs: async payload => {try{return await ipcRenderer.invoke('prepare-source-inputs',payload);}catch(error){return {ok:false,error:String(error.message).includes('No handler registered')?'Save your work and restart Q-Label to enable external data sources.':error.message};}},
  chooseSourceFile: () => ipcRenderer.invoke('choose-source-file'),
  chooseSourceDirectory: () => ipcRenderer.invoke('choose-source-directory'),
  inspectSourceLibrary: path => ipcRenderer.invoke('inspect-source-library',{path}),
  compileSourceGs1: payload => ipcRenderer.invoke('compile-source-gs1',payload),
  printerMediaProfile: (payload) => ipcRenderer.invoke('printer-media-profile', payload),
  printerDetect: (payload) => ipcRenderer.invoke('printer-detect', payload),
  printerDiscover: () => ipcRenderer.invoke('printer-discover'),
  printerSetWidth: (payload) => ipcRenderer.invoke('printer-set-width', payload),
  printDriver: (payload) => ipcRenderer.invoke('print-driver', payload),
  writeCopiedObjects: (json) => ipcRenderer.sendSync('copied-objects-write', json) === true,
  readCopiedObjects: () => ipcRenderer.sendSync('copied-objects-read'),
  printerHostStatus: connection => ipcRenderer.invoke('print-host-status', connection),
  printerInfo: (name) => ipcRenderer.invoke('print-printer-info', name),
  printerProperties: (payload) => ipcRenderer.invoke('print-printer-properties', payload),
  printerCache: (payload) => ipcRenderer.invoke('print-cache', payload),
  onNewShortcut: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('shortcut-new', listener);
    return () => ipcRenderer.removeListener('shortcut-new', listener);
  },
  // A label finished in the wizard while another document is open opens in its own window.
  openTemplateInNewWindow: (template) => ipcRenderer.invoke('open-template-in-new-window', template),
  onOpenTemplateInWindow: (callback) => {
    const listener = (_event, template) => callback(template);
    ipcRenderer.on('open-template-in-window', listener);
    return () => ipcRenderer.removeListener('open-template-in-window', listener);
  },
  onPrintShortcut: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('shortcut-print', listener);
    return () => ipcRenderer.removeListener('shortcut-print', listener);
  },
  onPrintPreviewShortcut: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('shortcut-print-preview', listener);
    return () => ipcRenderer.removeListener('shortcut-print-preview', listener);
  },
});
