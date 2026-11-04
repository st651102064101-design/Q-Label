'use strict';

const { app, BrowserWindow, Menu, ipcMain, shell, dialog, clipboard, nativeImage, session } = require('electron');
const net = require('net');
const {
  APP_NAME,
  APP_ID,
  applicationUserModelId,
  applicationIconPath,
  desktopShortcutIconPath,
  isDocumentTypeIconPath,
  documentIconPath,
  applicationWindowTitle,
  installMainProcessBranding,
  registerWindowsFileAssociations,
  pinBrowserWindowTitle,
  isBrandedWindowTitle,
  isDocumentWindowTitle,
} = require('./app-branding');

installMainProcessBranding(app, { packaged: app.isPackaged, displayVersion: require('../package.json').displayVersion });

// Keep the legacy app data name so existing Bratender templates and settings
// remain available after the product rename.
app.setPath('userData', require('path').join(app.getPath('appData'), 'Bratender'));
const fs = require('fs');
const os = require('os');
const path = require('path');
require('./database-ipc').registerDatabaseIpc({ipcMain,dialog,ready:app.whenReady()});

const zlib = require('zlib');
const { displayVersion } = require('../package.json');
const displayVersionLabel=Number.isFinite(displayVersion)&&/^\d+(?:\.\d{1,2})?$/.test(String(displayVersion))?displayVersion.toFixed(3):String(displayVersion);
function currentDisplayVersion(){try{return String(JSON.parse(fs.readFileSync(path.join(__dirname,'..','package.json'),'utf8')).displayVersion||displayVersionLabel);}catch(_){return displayVersionLabel;}}
// A second window, or a cache folder another process still holds, makes
// Chromium fail with "Unable to move the cache" (0x5) and "Gpu Cache Creation failed".
app.commandLine.appendSwitch('disk-cache-dir', path.join(os.tmpdir(), 'bratender-disk-cache'));
app.commandLine.appendSwitch('disable-gpu-shader-disk-cache');
const { execFile } = require('child_process');
const {
  normalizeWindowsPrinterNames,
  buildBarTenderPrinterList,
  resolveWindowsPrinterQueueName,
} = require('../lib/windows-printers');
const QRCode = require('qrcode');
const bwipjs = require('bwip-js');
const { buildLabel, extractPlaceholders } = require('../lib/render');
const { normalizeTemplate, fitToPrinterPrintableArea, printerLabelTopDots } = require('./print-geometry');
const { sendNetwork, sendWindowsPrinterByName, sendUSBWindows, sendUSBUnix } = require('../lib/print');
const { isPrintShortcut } = require('../lib/print-shortcut');
const { isNewDocumentShortcut } = require('../lib/new-document-shortcut');
const { startServer } = require('../lib/server');
const labelDocument = require('../lib/label-document');
const {
  settingsPatchForWindow,
  shouldRestoreFullScreen,
  shouldRestoreMaximized,
  applyWindowStateToMergedSettings,
} = require('../lib/window-state');

let mainWindow = null;
const startupClock=performance.now();
const startupTimings={};
let pendingOpenLabelPath = extractLaunchLabelPath(process.argv);
let printServer = null; // istanza del print server HTTP (se attivo)
let hotReloadTimer = null;
let hotReloadWindow = null;
let hotReloadBusy = false;
let hotReloadPending = false;
const approvedCloseWindows=new WeakSet();

// Keep the editor window open while local UI files change. The main process
// remains alive; only the renderer is refreshed after a short save debounce.
function watchEditorFiles(win) {
  const guiDir=__dirname,appDir=path.dirname(guiDir),packageFile=path.join(appDir,'package.json');
  const refresh=()=>{
    hotReloadWindow=win;
    clearTimeout(hotReloadTimer);
    hotReloadTimer=setTimeout(async()=>{
      const target=hotReloadWindow;
      if(!target||target.isDestroyed())return;
      if(hotReloadBusy){hotReloadPending=true;return;}
      hotReloadPending=false;
      hotReloadBusy=true;
      try{
        const saved=await target.webContents.executeJavaScript('window.prepareHotReload ? window.prepareHotReload() : true');
        if(saved===false){hotReloadPending=true;return;}
        try{const next=JSON.parse(fs.readFileSync(packageFile,'utf8'));if(next.displayVersion){const label=Number.isFinite(next.displayVersion)&&/^\d+(?:\.\d{1,2})?$/.test(String(next.displayVersion))?next.displayVersion.toFixed(3):String(next.displayVersion);target.setTitle(applicationWindowTitle(label));}}catch(_){}
        target.webContents.reloadIgnoringCache();
      }catch(error){console.warn('Could not refresh the editor after a file change:',error.message);}
      finally{setTimeout(()=>{hotReloadBusy=false;if(hotReloadPending){hotReloadPending=false;refresh();}},1500);}
    },1000);
  };
  const watchers=[];
  try{watchers.push(fs.watch(guiDir,{recursive:true},(_event,name)=>{const file=String(name||'');if(/\.(?:js|html|css|json|svg|png)$/i.test(file)&&!/(?:^|[\\/])(node_modules|cache)(?:[\\/]|$)/i.test(file))refresh();}));}catch(error){console.warn('Editor file watching is unavailable:',error.message);}
  try{watchers.push(fs.watch(appDir,(_event,name)=>{if(String(name||'').toLowerCase()==='package.json')refresh();}));}catch(_){}
  win.once('closed',()=>{for(const watcher of watchers)watcher.close();if(hotReloadWindow===win){clearTimeout(hotReloadTimer);hotReloadTimer=null;hotReloadWindow=null;}});
}

// --- Cartelle template ---
// I template "di fabbrica" sono in bundle (sola lettura in app impacchettate),
// i template creati/modificati dall'utente vanno in una cartella scrivibile (userData).
function resolveBundledTemplatesDir() {
  const res = process.resourcesPath || '';
  const candidates = [
    path.join(__dirname, '..', 'templates'),
    path.join(res, 'templates'),
    path.join(res, 'app', 'templates'),
    path.join(res, 'app.asar', 'templates'),
  ];
  for (const c of candidates) {
    try { if (fs.existsSync(c)) return c; } catch (_) { /* asar */ }
  }
  return candidates[0];
}

const BUNDLED_TEMPLATES_DIR = resolveBundledTemplatesDir();
let USER_TEMPLATES_DIR = null; // impostata a app-ready
let SETTINGS_FILE = null;
let EDIT_HISTORY_DIR = null;

function ensureUserDirs() {
  USER_TEMPLATES_DIR = app.getPath('documents');
  SETTINGS_FILE = path.join(app.getPath('userData'), 'settings.json');
  EDIT_HISTORY_DIR = path.join(app.getPath('userData'), 'edit-history');
  try { const marker=path.join(app.getPath('userData'),'documents-migration.json');if(!fs.existsSync(marker)){const store=require('../lib/project-storage'),result=store.migrateLegacyProjects(path.join(app.getPath('userData'),'templates'),USER_TEMPLATES_DIR),settings=loadSettings();if(Array.isArray(settings.recentTemplateFiles))saveSettings({recentTemplateFiles:store.upgradeRecentProjects(settings.recentTemplateFiles,USER_TEMPLATES_DIR)});fs.writeFileSync(marker,JSON.stringify(result));if(result.conflicts.length)console.warn('Existing Documents projects retained; legacy copies remain in app data:',result.conflicts);} } catch (error) { console.error('Unable to migrate label projects:',error); }
  try { fs.mkdirSync(EDIT_HISTORY_DIR, { recursive: true }); } catch (_) {}
}

function editHistoryPath(file) {
  const name=path.basename(String(file||''));
  if(!name||name==='.'||name==='..'||!/\.(json|qlabel)$/i.test(name))throw new Error('Invalid label history key.');
  return path.join(EDIT_HISTORY_DIR,name+'.gz');
}
function loadEditHistory(file) {
  try { const value=JSON.parse(zlib.gunzipSync(fs.readFileSync(editHistoryPath(file))).toString('utf8'));return {revisions:Array.isArray(value.revisions)?value.revisions.slice(-100):[],undoStack:Array.isArray(value.undoStack)?value.undoStack.slice(-50):[],redoStack:Array.isArray(value.redoStack)?value.redoStack.slice(-50):[]}; }
  catch (_) { return {revisions:[],undoStack:[],redoStack:[]}; }
}
function saveEditHistory(file,value) {
  const target=editHistoryPath(file),payload={revisions:Array.isArray(value?.revisions)?value.revisions.slice(-100):[],undoStack:Array.isArray(value?.undoStack)?value.undoStack.slice(-50):[],redoStack:Array.isArray(value?.redoStack)?value.redoStack.slice(-50):[]};
  fs.mkdirSync(EDIT_HISTORY_DIR,{recursive:true});const temporary=target+'.tmp';fs.writeFileSync(temporary,zlib.gzipSync(Buffer.from(JSON.stringify(payload)),{level:6}));fs.renameSync(temporary,target);return {ok:true};
}

// --- Impostazioni ---
function loadSettings() {
  try {
    return require('../lib/measured-media').correctSettings(JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')));
  } catch (_) {
    return {};
  }
}
function saveSettings(obj) {
  try {
    const current = loadSettings();
    const merged = require('../lib/measured-media').correctSettings(applyWindowStateToMergedSettings(current, Object.assign({}, current, obj)));
    // Preserve learned profiles when an older renderer saves other preferences.
    merged.printerProfiles={...current.printerProfiles,...obj.printerProfiles};
    for(const [key,profile] of Object.entries(current.printerProfiles||{})){
      if(Date.parse(profile.read_at)>Date.parse(merged.printerProfiles[key]?.read_at||0))merged.printerProfiles[key]=profile;
    }
    merged.printerMediaModes={...current.printerMediaModes,...obj.printerMediaModes};
    merged.printRegistrations={...current.printRegistrations};
    for(const [printer,profiles] of Object.entries(obj.printRegistrations||{})){
      merged.printRegistrations[printer]={...current.printRegistrations?.[printer],...profiles};
      for(const [signature,profile] of Object.entries(current.printRegistrations?.[printer]||{}))if(Date.parse(profile.created_at)>Date.parse(merged.printRegistrations[printer][signature]?.created_at||0))merged.printRegistrations[printer][signature]=profile;
    }
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(merged, null, 2), 'utf8');
    return merged;
  } catch (e) {
    return { error: e.message };
  }
}

// --- Template ---
function readTemplateFile(dir, file) {
  return JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
}

// Elenco unito: i file in USER_TEMPLATES_DIR hanno precedenza su quelli bundled con lo stesso nome.
function listTemplateFiles() {
  const map = new Map(); // file -> { dir, editable }
  const hiddenFactoryTemplates = new Set(loadSettings().hiddenFactoryTemplates || []);
  try {
    for (const f of fs.readdirSync(BUNDLED_TEMPLATES_DIR)) {
      if (f.endsWith('.json') && !hiddenFactoryTemplates.has(f)) map.set(f, { dir: BUNDLED_TEMPLATES_DIR, editable: false });
    }
  } catch (_) {}
  try {
    for (const f of fs.readdirSync(USER_TEMPLATES_DIR)) {
      if (/\.(json|qlabel)$/i.test(f) && !hiddenFactoryTemplates.has(f)) {try{const doc=readTemplateFile(USER_TEMPLATES_DIR,f);if(doc&&Array.isArray(doc.elements))map.set(f,{dir:USER_TEMPLATES_DIR,editable:true,doc});}catch(_){}}
    }
  } catch (_) {}
  return map;
}

function templateSummary(file, dir, editable, parsed) {
  const t = parsed || readTemplateFile(dir, file);
  const elements = (t.elements || []).map((el, i) => ({
    index: i,
    label: el.label || `${el.type}${el.text ? ' — ' + el.text : ''}`,
    type: el.type,
    enabledDefault: el.enabled !== false,
  }));
  const meta = t.field_meta || {};
  const fields = extractPlaceholders(t).map((name) => {
    const m = meta[name] || {};
    return { name, label: m.label || null, type: m.type || 'text', options: m.options || null };
  });
  return {
    file,
    path: path.join(dir, file),
    editable,
    name: t.name || file.replace(/\.(json|qlabel)$/i, ''),
    description: t.description || '',
    dpi: t.dpi || 203,
    width_mm: t.width_mm,
    height_mm: t.height_mm,
    tear_off: t.tear_off,
    unit: t.unit || 'mm',
    fields,
    elements,
  };
}

function templateProjectKey(item) {
  const file = item?.file || item?.path || '';
  return path.basename(String(file)).replace(/\.(json|qlabel)$/i, '').toLowerCase();
}

function listTemplates() {
  const out = [];
  for (const [file, info] of listTemplateFiles()) {
    try { out.push(templateSummary(file, info.dir, info.editable, info.doc)); } catch (_) {}
  }
  for(const missing of require('../lib/project-storage').missingRecentProjects(loadSettings().recentTemplateFiles,USER_TEMPLATES_DIR)){
    const key = templateProjectKey(missing);
    const index = out.findIndex(item => templateProjectKey(item) === key);
    if (index >= 0) {
      if (!out[index].missing) continue;
      out[index] = missing;
    } else out.push(missing);
  }
  out.sort((a, b) => a.name.localeCompare(b.name));
  return out;
}

function readTemplateFromAbsolutePath(absPath) {
  const resolved = path.resolve(String(absPath || '').trim());
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) throw new Error('Template not found: ' + resolved);
  if (!/\.(json|qlabel)$/i.test(resolved)) throw new Error('Unsupported project format.');
  const file = path.basename(resolved);
  const map = listTemplateFiles();
  const info = map.get(file);
  if (info && path.resolve(path.join(info.dir, file)) === resolved) return readTemplateFile(info.dir, file);
  return readTemplateFile(path.dirname(resolved), file);
}

function describeLabelDocumentPath(absPath) {
  const resolved = path.resolve(String(absPath || '').trim());
  const file = path.basename(resolved);
  const documentsRoot = path.resolve(USER_TEMPLATES_DIR);
  const editable = path.dirname(resolved).toLowerCase() === documentsRoot.toLowerCase();
  return { ...templateSummary(file, path.dirname(resolved), editable), path: resolved, file };
}

// Carica il JSON completo di un template (per l'editor).
function loadTemplateRaw(file) {
  const missing=require('../lib/project-storage').missingRecentProjects(loadSettings().recentTemplateFiles,USER_TEMPLATES_DIR).find(item=>item.file===file);
  if(missing)throw new Error('Template not found: '+missing.path);
  const map = listTemplateFiles();
  const info = map.get(file);
  if (!info) throw new Error('Template not found: ' + file);
  const template = require('../lib/btw-draft-library').applySavedDraftCover(restoreLegacyLibraryArtwork(readTemplateFile(info.dir, file)));
  template.language = 'zpl';
  return template;
}

async function loadTemplateFromAbsolutePath(absPath) {
  let template = require('../lib/btw-draft-library').applySavedDraftCover(restoreLegacyLibraryArtwork(readTemplateFromAbsolutePath(absPath)));
  template.language = 'zpl';
  const library = template.bartender_library_template;
  if (library?.btw_url && !library.artwork_imported && Array.isArray(template.elements) && !template.elements.length) {
    try {
      const prepared = await ensureLibraryBtwFile({ ...library, relative_path: library.path }, app.getPath('userData'));
      if (prepared.ok) template = restoreLegacyLibraryArtwork({ ...template, bartender_library_template: { ...library, path: prepared.path } });
    } catch (_) { /* keep opening possible when legacy source is unavailable */ }
  }
  return template;
}

// Carica per la stampa (qualunque sia la cartella).
function loadTemplateForPrint(file) {
  return loadTemplateRaw(file);
}

// Salva/crea un template nella cartella utente (scrivibile).
function saveTemplate(file, json) {
  const safe = path.basename(file).replace(/[^\w.\-]/g, '_');
  const requested=path.basename(file),existing=/\.(json|qlabel)$/i.test(requested)?requested:requested+'.json';
  // Existing project identities may contain spaces, Unicode and numbered suffixes.
  const name = fs.existsSync(path.join(USER_TEMPLATES_DIR,existing))?existing:(safe.endsWith('.json') ? safe : safe + '.json');
  const full = path.join(USER_TEMPLATES_DIR, name);
  fs.writeFileSync(full, JSON.stringify(json, null, 2), 'utf8');
  return { ok: true, file: name };
}

function createTemplate(json) {
  const base=cleanTemplateName(json?.name||'new-label'),reserved=new Set();
  for(const dir of [BUNDLED_TEMPLATES_DIR,USER_TEMPLATES_DIR]){
    if(!fs.existsSync(dir))continue;
    for(const file of fs.readdirSync(dir)){
      if(!/\.(json|qlabel)$/i.test(file))continue;
      reserved.add(file.replace(/\.(json|qlabel)$/i,'').toLowerCase());
      try{const template=readTemplateFile(dir,file);if(template.name)reserved.add(String(template.name).trim().toLowerCase());}catch(_){}
    }
  }
  for(let suffix=0;;suffix++){
    const name=suffix?`${base} (${suffix})`:base;
    if(reserved.has(name.toLowerCase()))continue;
    const file=name+'.json';
    try{
      fs.writeFileSync(path.join(USER_TEMPLATES_DIR,file),JSON.stringify({...json,name},null,2),{encoding:'utf8',flag:'wx'});
      return {ok:true,file,name};
    }catch(error){if(error.code!=='EEXIST')throw error;}
  }
}

function deleteTemplate(file) {
  const name = path.basename(file);
  if (!/\.(json|qlabel)$/i.test(name)) return { ok: false, error: 'Invalid template.' };
  const full = path.join(USER_TEMPLATES_DIR, name);
  const wasCustom = fs.existsSync(full);
  if (wasCustom) { fs.unlinkSync(full); }
  const existsInBundle = (() => { try { return fs.existsSync(path.join(BUNDLED_TEMPLATES_DIR, name)); } catch (_) { return false; } })();
  if (existsInBundle) {
    const hidden = new Set(loadSettings().hiddenFactoryTemplates || []);
    hidden.add(name);
    saveSettings({ hiddenFactoryTemplates: [...hidden] });
  } else if (!wasCustom) return { ok: false, error: 'Template not found.' };
  return { ok: true };
}

function resolveTemplatePath(file) {
  const info = listTemplateFiles().get(path.basename(String(file || '')));
  if (!info) throw new Error('Template not found.');
  return { info, full: path.join(info.dir, path.basename(file)) };
}

function cleanTemplateName(value) {
  const name = String(value || '').trim().replace(/\.(json|qlabel)$/i, '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/g, '');
  if (!name || name === '.' || name === '..') throw new Error('Enter a valid project name.');
  return name.slice(0, 100);
}

function duplicateTemplate(file, requestedName) {
  const { full: source } = resolveTemplatePath(file);
  const base = cleanTemplateName(requestedName);
  const store = require('../lib/project-storage');
  const name = store.nextAvailableTemplateName(base, { reserved: store.collectReservedTemplateNames(USER_TEMPLATES_DIR, BUNDLED_TEMPLATES_DIR) });
  const targetName = `${name}.json`, target = path.join(USER_TEMPLATES_DIR, targetName);
  const template = JSON.parse(fs.readFileSync(source, 'utf8'));
  template.name = name;
  fs.writeFileSync(target, JSON.stringify(template, null, 2), 'utf8');
  return { ok: true, file: targetName, name };
}

function renameTemplate(file, requestedName) {
  const { info, full: source } = resolveTemplatePath(file);
  if (!info.editable) throw new Error('Built-in sample projects cannot be renamed.');
  const sourceBasename = path.basename(source);
  const ext = path.extname(source);
  const base = cleanTemplateName(requestedName);
  const store = require('../lib/project-storage');
  const name = store.nextAvailableTemplateName(base, { reserved: store.collectReservedTemplateNames(USER_TEMPLATES_DIR, BUNDLED_TEMPLATES_DIR, { excludeBasename: sourceBasename }) });
  const targetName = `${name}${ext}`, target = path.join(USER_TEMPLATES_DIR, targetName);
  const template = JSON.parse(fs.readFileSync(source, 'utf8'));
  template.name = name;
  fs.writeFileSync(target, JSON.stringify(template, null, 2), 'utf8');
  if (target !== source) fs.unlinkSync(source);
  return { ok: true, oldFile: sourceBasename, file: targetName, name, path: target };
}

function listWindowsPrinters() {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve([]);
    const script =
      "$default=(Get-CimInstance Win32_Printer -Filter \"Default=$true\" | Select-Object -First 1 -ExpandProperty Name); " +
      '$names=@(Get-Printer | Select-Object -ExpandProperty Name); ' +
      '@{ default=$default; names=$names } | ConvertTo-Json -Compress';
    execFile('powershell.exe', ['-NoProfile', '-Command', script], { timeout: 8000, windowsHide: true }, (err, stdout) => {
      if (err) return resolve([]);
      try {
        const payload = JSON.parse(String(stdout || '').trim() || '{}');
        const installed = normalizeWindowsPrinterNames((payload.names || []).join('\n'));
        resolve(buildBarTenderPrinterList(installed, payload.default));
      } catch {
        resolve([]);
      }
    });
  });
}

function readWindowsPrinterResolution(name) {
  if(process.platform!=='win32')return Promise.resolve({error:'Windows printer driver resolution is unavailable on this platform.'});
  const printerName=resolveWindowsPrinterQueueName(String(name||'').trim());
  if(!printerName)return Promise.resolve({error:'Select a printer to read its driver resolution.'});
  const encodedName=Buffer.from(printerName,'utf8').toString('base64');
  const script=`$name=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${encodedName}')); $configuration=Get-CimInstance -ClassName Win32_PrinterConfiguration | Where-Object { $_.Name -eq $name } | Select-Object -First 1; if($null -eq $configuration){exit 2}; $configuration | Select-Object HorizontalResolution,VerticalResolution | ConvertTo-Json -Compress`;
  return new Promise(resolve=>execFile('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{timeout:8000,windowsHide:true},(error,stdout)=>{
    if(error||!stdout?.trim())return resolve({error:'Could not read the selected printer driver resolution.'});
    try{return resolve(require('../lib/printer-resolution').readDriverResolution(JSON.parse(stdout.trim())));}
    catch{return resolve({error:'Could not read the selected printer driver resolution.'});}
  }));
}

async function doPrint(payload) {
  return printRuntime.print({ ...payload, template: payload.template || loadTemplateForPrint(payload.file) });
}

function extractLaunchLabelPath(argv) {
  for (const arg of argv || []) {
    const text = String(arg || '').trim().replace(/^"|"$/g, '');
    if (!/\.qlabel$/i.test(text)) continue;
    if (/electron(?:\.exe)?$/i.test(text)) continue;
    try {
      const resolved = path.resolve(text);
      if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) return resolved;
    } catch (_) { /* ignore bad paths from shell */ }
  }
  return null;
}

function focusMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if(mainWindow.__awaitingDocument)return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function queueOpenLabelPath(labelPath) {
  if (!labelPath) return;
  try {
    pendingOpenLabelPath = path.resolve(String(labelPath));
  } catch (_) {
    pendingOpenLabelPath = String(labelPath);
  }
  deliverPendingOpenLabel();
}

function deliverPendingOpenLabel() {
  if (!pendingOpenLabelPath || !mainWindow || mainWindow.isDestroyed()) return;
  const contents = mainWindow.webContents;
  if (contents.isDestroyed() || contents.isLoadingMainFrame()) return;
  contents.send('open-label-document', { path: pendingOpenLabelPath });
  pendingOpenLabelPath = null;
}

function applyApplicationIcon(win) {
  if (!win || win.isDestroyed()) return;
  const iconPath = applicationIconPath({
    packaged: app.isPackaged,
    resourcesPath: process.resourcesPath,
    sourceRoot: path.join(__dirname, '..'),
  });
  if (!iconPath) return;
  const image = nativeImage.createFromPath(iconPath);
  if (!image.isEmpty()) win.setIcon(image);
}

// --- Finestra ---
function restoreMainWindowState(win, settings = loadSettings()) {
  if (!win || win.isDestroyed()) return;
  if (shouldRestoreFullScreen(settings)) {
    win.setFullScreen(true);
    return;
  }
  if (shouldRestoreMaximized(settings)) win.maximize();
}

function persistMainWindowState(win) {
  if (!win || win.isDestroyed()) return;
  saveSettings({ ...settingsPatchForWindow(win), __windowStateFromMain: true });
}

function attachMainWindowStatePersistence(win) {
  let persistTimer = null;
  const schedulePersist = () => {
    clearTimeout(persistTimer);
    persistTimer = setTimeout(() => {
      persistTimer = null;
      persistMainWindowState(win);
    }, 200);
  };
  for (const event of ['resize', 'move', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen']) {
    win.on(event, schedulePersist);
  }
  win.once('closed', () => clearTimeout(persistTimer));
}

function revealMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const applyState = () => restoreMainWindowState(mainWindow);
  if (!mainWindow.isVisible()) {
    mainWindow.once('show', applyState);
    applyState();
    mainWindow.show();
    return;
  }
  applyState();
}

// --- Finestra ---
function createWindow() {
  const s = loadSettings();
  const b = s.windowBounds || {};
  const win = new BrowserWindow({
    show: false,
    backgroundColor: '#eef1f5',
    width: b.width || 1200,
    height: b.height || 820,
    x: b.x,
    y: b.y,
    minWidth: 900,
    minHeight: 600,
    title: applicationWindowTitle(displayVersionLabel),
    ...(process.platform === 'win32' ? {
      titleBarStyle: 'hidden',
      titleBarOverlay: { color: '#ffffff', symbolColor: '#334155', height: 38 },
    } : {}),
    icon: applicationIconPath({ packaged: app.isPackaged, resourcesPath: process.resourcesPath, sourceRoot: path.join(__dirname, '..') }),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  Menu.setApplicationMenu(null);
  win.setMenuBarVisibility(false);
  pinBrowserWindowTitle(win, () => applicationWindowTitle(currentDisplayVersion()));
  applyApplicationIcon(win);
  win.webContents.on('before-input-event', (event, input) => {
    if (isNewDocumentShortcut(input)) {
      // Consume the native event so the renderer fallback cannot open twice.
      event.preventDefault();
      if (!input.isAutoRepeat) win.webContents.send('shortcut-new');
      return;
    }
    if (isPrintShortcut(input)) {
      event.preventDefault();
      win.webContents.send('shortcut-print');
      return;
    }
    if (input.type === 'keyDown' && (
      String(input.key).toLowerCase() === 'f5' ||
      ((input.control || input.meta) && String(input.key).toLowerCase() === 'r')
    )) {
      event.preventDefault();
    }
  });
  win.__awaitingDocument=!!pendingOpenLabelPath;
  win.loadFile(path.join(__dirname, 'index.html'));
  watchEditorFiles(win);
  mainWindow = win;
  startupTimings.windowCreated=performance.now()-startupClock;
  const revealFallback=setTimeout(()=>{if(!win.isDestroyed()&&!win.isVisible()){win.__awaitingDocument=false;revealMainWindow();}},8000);
  win.once('closed',()=>clearTimeout(revealFallback));
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });

  let closeRequestPending=false;
  const notifyCloseRequest=()=>{if(win.isDestroyed()||win.webContents.isCrashed())return;closeRequestPending=false;win.webContents.send('window-close-requested');};
  win.on('close',event=>{
    if(approvedCloseWindows.has(win)){
      approvedCloseWindows.delete(win);
      persistMainWindowState(win);
      return;
    }
    event.preventDefault();
    closeRequestPending=true;
    if(!win.webContents.isLoadingMainFrame())notifyCloseRequest();
  });
  win.webContents.on('did-finish-load',()=>{if(closeRequestPending)notifyCloseRequest();deliverPendingOpenLabel();});

  attachMainWindowStatePersistence(win);
}

const sourceSerialStore = require('../lib/source-serialization').createStore(path.join(app.getPath('userData'),'source-serialization.json'));
const printRuntime = require('./print-ipc')({ ipcMain, dialog, serialStore:sourceSerialStore, settings: loadSettings, saveSettings, printerNames: listWindowsPrinters, sendWindowsPrinterByName, sendNetwork, sendUSBWindows, sendUSBUnix, recordJob:job=>{const dir=path.join(app.getPath('userData'),'print-diagnostics');fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'last-print.zpl'),job.zpl);fs.writeFileSync(path.join(dir,'last-wire.zpl'),job.wire);fs.writeFileSync(path.join(dir,'last-print.json'),JSON.stringify({time:new Date().toISOString(),connection:job.connection,count:job.count,labels:job.labels,templates:job.templates},null,2));} });

// --- IPC ---
ipcMain.on('startup-home-paint',event=>{
  if(!mainWindow||mainWindow.isDestroyed()||event.sender!==mainWindow.webContents||mainWindow.__startupHomeShown)return;
  mainWindow.__startupHomeShown=true;
  revealMainWindow();
});
ipcMain.on('document-first-paint',(event,details)=>{
  if(!mainWindow||mainWindow.isDestroyed()||event.sender!==mainWindow.webContents)return;
  if(!startupTimings.documentPainted)startupTimings.documentPainted=performance.now()-startupClock;
  mainWindow.__awaitingDocument=false;
  revealMainWindow();
  try{fs.writeFileSync(path.join(app.getPath('userData'),'startup-diagnostics.json'),JSON.stringify({time:new Date().toISOString(),main:startupTimings,renderer:details?.timings||{},error:details?.error||null},null,2));}catch(_){}
});
ipcMain.on('peek-launch-label-path', (event) => {
  event.returnValue = !!pendingOpenLabelPath;
});

ipcMain.handle('get-launch-label-path', () => {
  const launchPath = pendingOpenLabelPath;
  pendingOpenLabelPath = null;
  return launchPath;
});

ipcMain.on('sync-window-title', (event, pageTitle) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || win.isDestroyed()) return;
  const normalized = String(pageTitle || '').trim();
  if (isDocumentWindowTitle(normalized) || isBrandedWindowTitle(normalized)) win.setTitle(normalized);
});

ipcMain.handle('list-templates', () => listTemplates());
ipcMain.handle('load-template-raw', async (_e, file) => {
  let template=loadTemplateRaw(file);
  const library=template.bartender_library_template;
  if(library?.btw_url&&!library.artwork_imported&&Array.isArray(template.elements)&&!template.elements.length){
    try{
      const prepared=await ensureLibraryBtwFile({...library,relative_path:library.path},app.getPath('userData'));
      if(prepared.ok)template=restoreLegacyLibraryArtwork({...template,bartender_library_template:{...library,path:prepared.path}});
    }catch{/* Opening an existing project remains possible when its old source is unavailable. */}
  }
  return template;
});
ipcMain.handle('load-template-from-path', async (_e, absPath) => loadTemplateFromAbsolutePath(absPath));
ipcMain.handle('describe-label-document-path', (_e, absPath) => {
  try { return { ok: true, ...describeLabelDocumentPath(absPath) }; }
  catch (error) { return { ok: false, error: error.message }; }
});
ipcMain.handle('load-edit-history', (_e,file) => loadEditHistory(file));
ipcMain.handle('save-edit-history', (_e,{file,history}) => { try{return saveEditHistory(file,history);}catch(error){return {ok:false,error:error.message};} });
ipcMain.on('save-edit-history-sync', (event,{file,history}) => { try{event.returnValue=saveEditHistory(file,history);}catch(error){event.returnValue={ok:false,error:error.message};} });
function prepareNativeLibraryDocument(json){
  if(json?.bartender_library_template?.native_source_sha256){
    const model=require('./source-model');
    model.validate(json);model.syncCaches(json);
  }
  return json;
}
ipcMain.handle('save-template', (_e, { file, json }) => {
  try { return saveTemplate(file, prepareNativeLibraryDocument(json)); }
  catch (e) { return { ok: false, error: e.message }; }
});
ipcMain.handle('create-template', (_e,json) => {
  try{return createTemplate(prepareNativeLibraryDocument(json));}catch(error){return {ok:false,error:error.message};}
});
ipcMain.on('save-template-sync', (event, { file, json }) => {
  try { event.returnValue = saveTemplate(file, prepareNativeLibraryDocument(json)); }
  catch (e) { event.returnValue = { ok: false, error: e.message }; }
});
ipcMain.handle('delete-template', (_e, file) => {
  try { return deleteTemplate(file); }
  catch (e) { return { ok: false, error: e.message }; }
});
ipcMain.handle('rename-template', (_e, { file, name }) => {
  try { return renameTemplate(file, name); }
  catch (e) { return { ok: false, error: e.message }; }
});
ipcMain.handle('duplicate-template', (_e, { file, name }) => {
  try { return duplicateTemplate(file, name); }
  catch (e) { return { ok: false, error: e.message }; }
});
ipcMain.handle('reveal-template', async (_e, file) => {
  try { const { full } = resolveTemplatePath(file); shell.showItemInFolder(full); return { ok: true, path: full }; }
  catch (e) { return { ok: false, error: e.message }; }
});
ipcMain.handle('copy-template-path', (_e, file) => {
  try { const { full } = resolveTemplatePath(file); clipboard.writeText(full); return { ok: true, path: full }; }
  catch (e) { return { ok: false, error: e.message }; }
});
const { TEMPLATE_LIBRARY } = require('../lib/qlabel-brand-ui');
ipcMain.handle('open-bartender-template-cloud', async () => {
  const parent = BrowserWindow.getFocusedWindow();
  await dialog.showMessageBox(parent ?? undefined, {
    type: 'info',
    title: TEMPLATE_LIBRARY.dialogTitle,
    message: 'Use Label templates in Q LABEL',
    detail:
      'The built-in Label templates dialog lists designs for this application. Q LABEL does not embed the third-party web catalog.',
  });
  return { ok: false, mode: 'in-app-library' };
});
const { ensureLibraryBtwFile } = require('../lib/bartender-library-files');
const { readBtwMetadata } = require('../lib/btw-metadata');
const { extractBtwPreview, restoreLegacyLibraryArtwork } = require('../lib/btw-preview');
const { loadVerifiedNativePackage } = require('../lib/btw-native-package');
ipcMain.handle('ensure-bartender-library-btw', async (_event, item) => {
  try {
    const file = await ensureLibraryBtwFile(item, app.getPath('userData'));
    if (!file.ok) return file;
    const bytes=fs.readFileSync(file.path),nativePackage=loadVerifiedNativePackage(bytes);
    const metadata = readBtwMetadata(file.path);
    const artwork = extractBtwPreview(bytes, metadata);
    if(nativePackage)return {...file,metadata:{...metadata,width_mm:nativePackage.width_mm,height_mm:nativePackage.height_mm,width_in:nativePackage.width_mm/25.4,height_in:nativePackage.height_mm/25.4,page_width_in:nativePackage.page.width_mm/25.4,page_height_in:nativePackage.page.height_mm/25.4},artwork,native_package:nativePackage,import_mode:'verified-native-objects',elements:nativePackage.elements,objects_decomposed:true};
    let draftPackage=null;
    try{draftPackage=require('../lib/btw-draft-library').loadDraftLibraryPackage(bytes,{labelWidthMm:Number(metadata?.width_in)>0?metadata.width_in*25.4:null,labelHeightMm:Number(metadata?.height_in)>0?metadata.height_in*25.4:null});}catch{draftPackage=null;}
    if(draftPackage)return {...file,metadata,artwork,draft_package:draftPackage,import_mode:'draft-native-objects',elements:draftPackage.elements,objects_decomposed:true};
    if (!artwork) return { ok:false, error:'This BTW template has no supported artwork preview. It cannot be opened as an empty label.' };
    // The embedded preview is a raster. Guessing editable text/barcode regions
    // from it changes the label artwork, so retain the complete image.
    return { ...file, metadata, artwork, elements: null, objects_decomposed: false,import_mode:'preview-only',conversion_error:'Editable native conversion is not verified for this template. Preview only; Finish cannot create an editable document.' };
  } catch (error) {
    return { ok: false, error: error.message };
  }
});
ipcMain.handle('list-printers', () => listWindowsPrinters());
ipcMain.handle('printer-paper-sources', (_event,printerName) => require('../lib/printer-paper-sources').readPaperSources(printerName));
ipcMain.handle('get-printer-resolution', (_e, name) => readWindowsPrinterResolution(name));
let installedFontFamiliesPromise=null;
ipcMain.handle('get-installed-font-families',()=>{
  installedFontFamiliesPromise ||= require('../lib/font-families').getInstalledFontFamilies();
  return installedFontFamiliesPromise;
});

// Apri un file (CSV o JSON) e restituisci nome + contenuto testuale.
ipcMain.handle('pick-file', async (_e, kind) => {
  const symbolImport=kind==='symbol';
  const labelOpen = kind === 'label';
  const filters = symbolImport ? [{name:'Symbol artwork',extensions:['svg','png','jpg','jpeg','webp']}] : kind === 'xml' ? [{name:'XML',extensions:['xml']}] : kind === 'csv'
    ? [{ name: 'CSV', extensions: ['csv', 'txt'] }]
    : labelOpen
    ? labelDocument.labelDocumentOpenDialogOptions({ defaultPath: USER_TEMPLATES_DIR }).filters
    : [{ name: 'Template JSON', extensions: ['json'] }];
  const dialogOptions = labelOpen
    ? labelDocument.labelDocumentOpenDialogOptions({ defaultPath: USER_TEMPLATES_DIR })
    : { properties: symbolImport?['openFile','multiSelections']:['openFile'], filters };
  const r = await dialog.showOpenDialog(dialogOptions);
  if (r.canceled || !r.filePaths[0]) return { canceled: true };
  try {
    if(symbolImport){
      if(r.filePaths.length>50)return {canceled:true,error:'Import up to 50 symbols at a time.'};
      const allowed=new Set(['.svg','.png','.jpg','.jpeg','.webp']);
      const files=r.filePaths.map(file=>{
        if(!allowed.has(path.extname(file).toLowerCase()))throw new Error('Choose SVG, PNG, JPG, or WebP symbol files.');
        const data=fs.readFileSync(file);if(data.length>5*1024*1024)throw new Error(`${path.basename(file)} is larger than 5 MB.`);
        const ext=path.extname(file).toLowerCase(),mime=ext==='.svg'?'image/svg+xml':ext==='.png'?'image/png':ext==='.webp'?'image/webp':'image/jpeg';
        return {name:path.basename(file),mime,base64:data.toString('base64')};
      });
      return {canceled:false,files};
    }
    const pickedPath = r.filePaths[0];
    if (labelOpen) {
      const resolved = path.resolve(pickedPath);
      const documentsRoot = path.resolve(USER_TEMPLATES_DIR);
      if (path.dirname(resolved).toLowerCase() !== documentsRoot.toLowerCase()) {
        return { canceled: true, error: 'Open Q LABEL documents from your Documents folder.' };
      }
      if (!/\.(qlabel|json)$/i.test(resolved)) {
        return { canceled: true, error: 'Choose a Q LABEL document (.qlabel).' };
      }
    }
    const content = fs.readFileSync(pickedPath, 'utf8');
    const name = path.basename(pickedPath);
    return { canceled: false, name, file: name, path: pickedPath, content };
  } catch (e) { return { canceled: true, error: e.message }; }
});

// Salva contenuto testuale scegliendo dove (Salva con nome).
ipcMain.handle('save-file', async (_e, payload = {}) => {
  const { defaultName, content } = payload;
  const isLabel=labelDocument.isLabelDocumentSave(payload);
  const dialogOptions = isLabel
    ? labelDocument.labelDocumentSaveDialogOptions({ defaultName: path.join(USER_TEMPLATES_DIR,path.basename(defaultName || 'label.qlabel')) })
    : { defaultPath: defaultName || 'export.json' };
  const r = await dialog.showSaveDialog(dialogOptions);
  if (r.canceled || !r.filePath) return { canceled: true };
  const filePath = labelDocument.isLabelDocumentSave(payload)
    ? labelDocument.normalizeSavedLabelDocumentPath(r.filePath)
    : r.filePath;
  try { const file=isLabel?require('../lib/project-storage').projectFilename(filePath,USER_TEMPLATES_DIR):undefined;const value=isLabel?JSON.stringify({...JSON.parse(content),name:labelDocument.basenameWithoutLabelExtension(file)},null,2):content;fs.writeFileSync(filePath, value, 'utf8'); return { canceled: false, path: filePath, ...(file?{file}: {}) }; }
  catch (e) { return { canceled: true, error: e.message }; }
});

ipcMain.handle('save-png', async (_e, { defaultName, dataUrl, dpi=203 }) => {
  const r = await dialog.showSaveDialog({
    defaultPath: defaultName || 'label.png',
    filters: [{ name: 'PNG', extensions: ['png'] }],
  });
  if (r.canceled || !r.filePath) return { canceled: true };
  try {
    fs.writeFileSync(r.filePath, require('../lib/export-png').encodeExportPng(dataUrl,dpi));
    return { canceled: false, path: r.filePath };
  } catch (e) { return { canceled: true, error: e.message }; }
});

// Render the label image onto exact-size pages and save it as a PDF (hidden, sandboxed window).
function renderLabelPdf(options) {
  return require('../lib/export-pdf').renderPdf({ BrowserWindow, tmpDir: app.getPath('temp'), ...options });
}

ipcMain.handle('save-pdf', async (_e, { defaultName, dataUrl, svgPages, width_mm, height_mm, copies = 1 }) => {
  try {
    const r = await dialog.showSaveDialog({ defaultPath: defaultName || 'label.pdf', filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (r.canceled || !r.filePath) return { canceled: true };
    const pdf = await renderLabelPdf({ dataUrl, svgPages, width_mm, height_mm, copies });
    fs.writeFileSync(r.filePath, pdf);
    return { canceled: false, path: r.filePath };
  } catch (e) { return { canceled: true, error: e.message }; }
});

ipcMain.handle('copy-image', async (_e, {dataUrl}) => {
  try {
    const image=require('electron').nativeImage.createFromDataURL(dataUrl);
    if(image.isEmpty())throw Error('Could not decode exported image.');
    clipboard.writeImage(image);
    return {ok:true};
  } catch(error){return {error:error.message};}
});

ipcMain.handle('import-access',async()=>{const selected=await dialog.showOpenDialog({properties:['openFile'],filters:[{name:'Microsoft Access',extensions:['mdb','accdb']}]});if(selected.canceled||!selected.filePaths[0])return {canceled:true};try{return {ok:true,fileName:path.basename(selected.filePaths[0]),filePath:selected.filePaths[0],tables:await require('../lib/access-database').readAccess(selected.filePaths[0])};}catch(error){return {error:error.message};}});
ipcMain.handle('reload-access',async(_event,file)=>{try{return {ok:true,tables:await require('../lib/access-database').readAccess(file)};}catch(error){return {error:error.message};}});


// Rasterizza lo ZPL reale (stesso payload inviato alla stampante) in PNG via Labelary.
ipcMain.handle('render-label-png', async (_e, payload) => {
  try {
    const printSettings=loadSettings();
    const job = await require('../lib/print-job').preparePrintJobAsync(payload, printSettings);
    const template = job.template, dpi = Number(template.dpi) || 203;
    const zpl = job.zpl.toString('ascii');
    const dpmm = dpi >= 600 ? 24 : dpi >= 300 ? 12 : 8;
    const wIn = (Number(template.page?.enabled ? template.page.width_mm : template.width_mm) / 25.4).toFixed(3);
    const hIn = (Number(template.page?.enabled ? template.page.height_mm : template.height_mm) / 25.4).toFixed(3);
    const url = `http://api.labelary.com/v1/printers/${dpmm}dpmm/labels/${wIn}x${hIn}/0/`;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { Accept: 'image/png', 'Content-Type': 'application/x-www-form-urlencoded' },
        body: zpl,
        signal: ctrl.signal,
      });
    } finally { clearTimeout(t); }
    if (!res.ok) throw new Error('Labelary HTTP ' + res.status);
    const buf = Buffer.from(await res.arrayBuffer());
    return { ok: true, source: 'zpl', dataUrl: 'data:image/png;base64,' + buf.toString('base64') };
  } catch (e) {
    return { ok: false, error: e.message || String(e) };
  }
});

// Test rapido di raggiungibilità della stampante.
ipcMain.handle('test-connection', async (_e, connection) => {
  try {
    if (connection.type === 'ip') {
      await new Promise((resolve, reject) => {
        const sock = new net.Socket();
        sock.setTimeout(4000);
        sock.once('connect', () => { sock.destroy(); resolve(); });
        sock.once('timeout', () => { sock.destroy(); reject(new Error('timeout')); });
        sock.once('error', (err) => reject(err));
        sock.connect(Number(connection.port) || 9100, connection.ip);
      });
      return { ok: true, message: `Printer reachable at ${connection.ip}:${connection.port || 9100}.` };
    }
    if (connection.type === 'printer') {
      const printers = await listWindowsPrinters();
      const found = printers.includes(connection.printer);
      return found
        ? { ok: true, message: `Printer "${connection.printer}" found in Windows.` }
        : { ok: false, error: `Printer "${connection.printer}" not found among installed printers.` };
    }
    return { ok: true, message: 'Manual check for the USB port.' };
  } catch (e) {
    return { ok: false, error: 'Not reachable: ' + e.message };
  }
});

// Matrice QR reale per l'anteprima (0/1 per modulo).
ipcMain.handle('qr-matrix', (_e, text) => {
  try {
    const qr = QRCode.create(String(text || ' '), { errorCorrectionLevel: 'M' });
    return { size: qr.modules.size, data: Array.from(qr.modules.data) };
  } catch (e) {
    return { size: 0, data: [] };
  }
});

// Immagine DataMatrix (PNG dataURL) per l'anteprima.
ipcMain.handle('dm-image', async (_e, text) => {
  try {
    const png = await bwipjs.toBuffer({ bcid: 'datamatrix', text: String(text || ' '), scale: 4, includetext: false });
    return 'data:image/png;base64,' + png.toString('base64');
  } catch (e) { return ''; }
});

ipcMain.handle('barcode-catalog',()=>require('../lib/barcode-catalog').catalog);
ipcMain.handle('barcode-encode',async(_event,spec)=>{try{return {ok:true,...await require('../lib/barcode-catalog').encode(spec)};}catch(error){return {ok:false,error:error.message};}});
require('../lib/source-ipc')({ipcMain,dialog,settings:loadSettings,serialStore:sourceSerialStore});

// --- Diagnostica ---
function tcpConnect(host, port, timeoutMs) {
  return new Promise((resolve, reject) => {
    const s = new net.Socket(); let done = false;
    const fin = (e) => { if (done) return; done = true; s.destroy(); e ? reject(e) : resolve(); };
    s.setTimeout(timeoutMs);
    s.once('timeout', () => fin(new Error('timeout')));
    s.once('error', fin);
    s.connect(port, host, () => fin());
  });
}
function tcpQuery(host, port, payload, timeoutMs) {
  return new Promise((resolve) => {
    const s = new net.Socket(); let buf = ''; let done = false;
    const fin = () => { if (done) return; done = true; s.destroy(); resolve(buf); };
    s.setTimeout(timeoutMs);
    s.once('timeout', fin);
    s.once('error', fin);
    s.once('end', fin);
    s.connect(port, host, () => s.write(payload));
    s.on('data', (d) => { buf += d.toString('latin1'); if (buf.length > 4096) fin(); });
  });
}
function nonZeroHex(line) { return (line.match(/[0-9a-fA-F]{8}/g) || []).some((t) => /[1-9a-fA-F]/.test(t)); }
function parseHQES(resp) {
  if (!resp || !/ERROR|WARNING|PRINTER STATUS/i.test(resp)) return { ok: true, message: 'Connected. Firmware does not report status (normal on some models).' };
  const lines = resp.split(/\r?\n/);
  const err = lines.find((l) => /ERROR/i.test(l)) || '';
  const warn = lines.find((l) => /WARNING/i.test(l)) || '';
  if (nonZeroHex(err)) return { ok: false, message: 'The printer reports an ERROR (out of media, head open, or paused). Check the printer.' };
  if (nonZeroHex(warn)) return { ok: true, message: 'Connected, with an active warning (e.g. media low or head warm).' };
  return { ok: true, message: 'Connected, no errors reported.' };
}
function getPrinterInfo(name) {
  return new Promise((resolve) => {
    const esc = name.replace(/'/g, "''");
    execFile('powershell.exe', ['-NoProfile', '-Command',
      `$ErrorActionPreference='SilentlyContinue'; $p=Get-Printer -Name '${esc}'; $j=(Get-PrintJob -PrinterName '${esc}' | Measure-Object).Count; Write-Output ($p.PrinterStatus.ToString()+'|'+$p.PortName+'|'+$j)`],
      (err, stdout) => {
        if (err || !stdout) return resolve({});
        const [status, port, jobs] = stdout.trim().split('|');
        resolve({ status, port, jobCount: Number(jobs) || 0 });
      });
  });
}

ipcMain.handle('diagnose', async (_e, connection) => {
  const results = [];
  const add = (ok, label, detail) => results.push({ ok, label, detail });
  try {
    if (connection.type === 'ip') {
      const host = connection.ip; const port = Number(connection.port) || 9100;
      if (!host) { add(false, 'IP address', 'No IP set.'); return { results }; }
      try { await tcpConnect(host, port, 4000); add(true, 'Network reachability', `${host}:${port} reachable.`); }
      catch (e) { add(false, 'Network reachability', `Cannot connect to ${host}:${port}. Make sure the printer is on and the IP is correct (it may have changed).`); return { results }; }
      const resp = await tcpQuery(host, port, '~HQES\r\n', 3000);
      const st = parseHQES(resp);
      add(st.ok, 'Printer status', st.message);
    } else if (connection.type === 'printer') {
      if (process.platform !== 'win32') { add(true, 'Printer', 'Diagnostics by name available only on Windows.'); return { results }; }
      const printers = await listWindowsPrinters();
      const found = printers.includes(connection.printer);
      add(found, 'Printer installed', found ? `"${connection.printer}" present in Windows.` : `"${connection.printer}" not found among installed printers.`);
      if (!found) return { results };
      const info = await getPrinterInfo(connection.printer);
      const statusOk = !info.status || /normal|idle/i.test(info.status);
      add(statusOk, 'Windows status', `Status: ${info.status || '?'} · port: ${info.port || '?'}`);
      add(info.jobCount === 0, 'Print queue', info.jobCount > 0 ? `${info.jobCount} jobs queued: possible block. Clear the queue or restart the spooler.` : 'Queue empty.');
      if (/^lan_|_ip_|tcp|zdesigner/i.test(info.port || '')) {
        add(true, 'Tip', 'Network/virtual port: if jobs stay queued without printing, the printer IP may have changed. Try the "Network (IP)" method with the current address, or set a static IP.');
      }
    } else {
      add(true, 'USB', 'Make sure the printer is on and connected; on Windows that the USB port is the right one.');
    }
  } catch (e) {
    add(false, 'Diagnostics error', e.message);
  }
  return { results };
});

// --- Print server HTTP (avviabile dalla GUI) ---
function connectionFromSettings(s) {
  const type = s.connType || 'printer';
  if (type === 'printer') return { type: 'printer', printer: s.printer };
  if (type === 'ip') return { type: 'ip', ip: s.ip, port: 9100 };
  if (type === 'usb') return { type: 'usb', usb: s.usb };
  return null;
}
function startPrintServer() {
  const s = loadSettings();
  const port = Number(s.serverPort) || 9110;
  const token = s.serverToken || '';
  try {
    printServer = startServer({
      port, host: '127.0.0.1', token: token || undefined,
      serialStore: sourceSerialStore, settings: loadSettings,
      resolveTemplate: (file) => loadTemplateRaw(file),
      listTemplateNames: () => listTemplates().map((t) => t.file.replace(/\.json$/, '')),
      defaults: { connection: connectionFromSettings(s) },
    });
    printServer.on('error', () => {}); // es. porta occupata
    return { ok: true, running: true, port, url: `http://127.0.0.1:${port}` };
  } catch (e) {
    printServer = null;
    return { ok: false, error: e.message };
  }
}
function stopPrintServer() {
  if (printServer) { try { printServer.close(); } catch (_) {} printServer = null; }
  return { ok: true, running: false };
}
ipcMain.handle('server-start', () => startPrintServer());
ipcMain.handle('server-stop', () => stopPrintServer());
ipcMain.handle('server-status', () => {
  const s = loadSettings();
  return { running: !!printServer, port: Number(s.serverPort) || 9110, url: `http://127.0.0.1:${Number(s.serverPort) || 9110}` };
});

ipcMain.handle('get-settings', () => loadSettings());
ipcMain.handle('save-settings', (_e, obj) => saveSettings(obj));
ipcMain.handle('remember-print-registration', (_e, {connection,template,dataUrl}) => {
  try {
    if(typeof dataUrl!=='string'||dataUrl.length>16000000||!dataUrl.startsWith('data:image/png;base64,'))throw Error('Choose a PNG registration photo smaller than 10 MB.');
    const bytes=Buffer.from(dataUrl.slice('data:image/png;base64,'.length),'base64');
    if(bytes.length<24||bytes.readUInt32BE(16)*bytes.readUInt32BE(20)>5000000)throw Error('The registration image is too large.');
    const saved=loadSettings(),profiles=require('../lib/printer-media-profile'),key=profiles.connectionKey(connection),profile=saved.printerProfiles?.[key];
    if(!profile||saved.printerMediaModes?.[key]==='manual')throw Error('Read this printer in Automatic size mode before remembering photo alignment.');
    const base=template?.print_media||saved.printerMedia?.[key]||{width_mm:template?.width_mm,gap_y_mm:template?.stock?.gap_mm};
    const media=profiles.profileMedia(profile,base),photo=require('pngjs').PNG.sync.read(bytes),registration=require('./photo-registration').analyze(photo,media);
    if(registration.offsetX<0||registration.scaleY>100.1)throw Error('The detected sticker extends outside the calibrated print area. Reposition or recalibrate the media before saving.');
    const signature=require('./photo-registration').mediaSignature(media,profile),dir=path.join(app.getPath('userData'),'print-registration');fs.mkdirSync(dir,{recursive:true});
    const hash=require('crypto').createHash('sha256').update(bytes).digest('hex').slice(0,20),photoPath=path.join(dir,hash+'.png');fs.writeFileSync(photoPath,bytes);
    Object.assign(registration,{enabled:true,printer_key:key,media_signature:signature,photo_path:photoPath,dots_per_mm:profile.dots_per_mm,length_dots:profile.length_dots,tracking:profile.tracking});
    const reportPath=path.join(dir,hash+'.json');fs.writeFileSync(reportPath,JSON.stringify(registration,null,2));
    const printRegistrations={...saved.printRegistrations,[key]:{...saved.printRegistrations?.[key],[signature]:registration}},result=saveSettings({printRegistrations});
    if(result.error)throw Error(result.error);return {ok:true,registration,printRegistrations};
  } catch(error) {return {ok:false,error:error.message};}
});
ipcMain.on('save-settings-sync', (event, obj) => { event.returnValue = saveSettings(obj); });
ipcMain.handle('reset-settings', () => {
  try { fs.writeFileSync(SETTINGS_FILE, '{}', 'utf8'); return { ok: true }; }
  catch (e) { return { ok: false, error: e.message }; }
});
ipcMain.handle('app-version', () => currentDisplayVersion());
ipcMain.on('window-close-handler-status',event=>{event.returnValue=true;});
ipcMain.on('approve-window-close',event=>{const win=BrowserWindow.fromWebContents(event.sender);if(!win||win.isDestroyed())return;approvedCloseWindows.add(win);win.close();});
function revealApplicationWindowForClosePrompt(win){
  if(!win||win.isDestroyed())return;
  if(win.isMinimized()){win.flashFrame(true);win.restore();}
  if(!win.isVisible())win.show();
  win.show();
  if(typeof win.moveTop==='function')win.moveTop();
  win.focus();
  try{app.focus({steal:true});}catch(_){}
  if(process.platform==='win32'||process.platform==='linux'){
    win.setAlwaysOnTop(true,'pop-up-menu');
    setImmediate(()=>{if(!win.isDestroyed())win.setAlwaysOnTop(false);});
  }
}
ipcMain.on('reveal-window-for-close-prompt',event=>{revealApplicationWindowForClosePrompt(BrowserWindow.fromWebContents(event.sender));});
ipcMain.on('modal-window-active',(event,active)=>{const win=BrowserWindow.fromWebContents(event.sender);if(!win||win.isDestroyed())return;win.setMinimizable(active!==true);});
ipcMain.handle('open-templates-folder', async () => {
  try { await shell.openPath(USER_TEMPLATES_DIR); return { ok: true }; }
  catch (e) { return { ok: false, error: e.message }; }
});
ipcMain.handle('print', async (_e, payload) => {
  try { return await doPrint(payload); }
  catch (err) { return { ok: false, error: err.message }; }
});

function desktopShortcutPaths() {
  const branding = {
    packaged: app.isPackaged,
    resourcesPath: process.resourcesPath,
    sourceRoot: path.join(__dirname, '..'),
    execPath: process.execPath,
  };
  const appIcon = desktopShortcutIconPath(branding) || process.execPath;
  return { lnk: path.join(app.getPath('desktop'), 'Q LABEL.lnk'), appIcon, target: process.execPath };
}

function desktopShortcutNeedsRepair(shortcut) {
  if (!shortcut) return true;
  if (isDocumentTypeIconPath(shortcut.icon)) return true;
  const expectedId = applicationUserModelId({ packaged: app.isPackaged });
  if (String(shortcut.appUserModelId || '') !== expectedId) return true;
  const expected = desktopShortcutPaths().appIcon;
  const current = String(shortcut.icon || '').split(',')[0].trim().toLowerCase();
  const desired = String(expected || '').split(',')[0].trim().toLowerCase();
  return Boolean(desired && current !== desired);
}

function writeDesktopShortcut(operation) {
  const { lnk, appIcon, target } = desktopShortcutPaths();
  const options = {
    target,
    description: 'Q LABEL — Zebra label designer and printer',
    icon: appIcon,
    iconIndex: 0,
    appUserModelId: applicationUserModelId({ packaged: app.isPackaged }),
  };
  shell.writeShortcutLink(lnk, operation, options);
  return lnk;
}

// Create or repair the desktop shortcut so it always uses the app logo, not the .qlabel document icon.
function ensureDesktopShortcut() {
  if (process.platform !== 'win32' || !app.isPackaged) return;
  try {
    const { lnk } = desktopShortcutPaths();
    if (!fs.existsSync(lnk)) {
      writeDesktopShortcut('create');
      return;
    }
    const existing = shell.readShortcutLink(lnk);
    if (desktopShortcutNeedsRepair(existing)) writeDesktopShortcut('update');
  } catch (_) { /* ignora se non riesce */ }
}

ipcMain.handle('create-desktop-shortcut', () => {
  if (process.platform !== 'win32') return { ok: false, error: 'Windows only.' };
  try {
    const { lnk } = desktopShortcutPaths();
    const operation = fs.existsSync(lnk) ? 'update' : 'create';
    writeDesktopShortcut(operation);
    saveSettings({ shortcutCreated: true });
    return { ok: true };
  } catch (e) { return { ok: false, error: e.message }; }
});

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    queueOpenLabelPath(extractLaunchLabelPath(argv));
    focusMainWindow();
  });
  app.on('open-file', (event, filePath) => {
    event.preventDefault();
    queueOpenLabelPath(filePath);
    focusMainWindow();
  });
  app.whenReady().then(() => {
    installMainProcessBranding(app, { packaged: app.isPackaged, displayVersion: currentDisplayVersion() });
    session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
      callback(permission === 'media');
    });
    ensureUserDirs();
    const brandingRoots = {
      packaged: app.isPackaged,
      resourcesPath: process.resourcesPath,
      sourceRoot: path.join(__dirname, '..'),
    };
    const registration = registerWindowsFileAssociations({
      appPath: app.isPackaged ? process.execPath : path.join(process.resourcesPath, '..', 'Q Label.exe'),
      iconPath: documentIconPath(brandingRoots),
      appIconPath: applicationIconPath(brandingRoots),
    });
    if (!registration.ok && !registration.skipped) console.warn('Could not register .qlabel file type:', registration.error);
    createWindow();
    ensureDesktopShortcut();
    if (loadSettings().serverEnabled) startPrintServer();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on('will-quit', () => {
  persistMainWindowState(mainWindow);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
