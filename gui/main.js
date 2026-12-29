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
require('./database-ipc').registerDatabaseIpc({ipcMain,dialog,ready:app.whenReady(),approvedFiles:require('../lib/database/approved-files').createApprovedFiles({file:path.join(app.getPath('userData'),'approved-files.json')})});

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
const { isPrintShortcut, isPrintPreviewShortcut } = require('../lib/print-shortcut');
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
let standbyWindow = null;
let standbySettingsSignature = null;
const startupClock=performance.now();
const startupTimings={};
let pendingOpenLabelPath = extractLaunchLabelPath(process.argv);
let printServer = null; // istanza del print server HTTP (se attivo)
const approvedCloseWindows=new WeakSet();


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
function historyPayload(value) {
  const tail = (list, limit) => Array.isArray(list) ? list.slice(-limit) : [];
  const payload = { revisions:tail(value?.revisions,100), undoStack:tail(value?.undoStack,50), redoStack:tail(value?.redoStack,50) };
  if (Array.isArray(value?.recordSetsV1)) payload.recordSetsV1=value.recordSetsV1;
  if (Array.isArray(value?.artworkV1)) payload.artworkV1 = value.artworkV1;
  return payload;
}
function loadEditHistory(file) {
  try { return historyPayload(JSON.parse(zlib.gunzipSync(fs.readFileSync(editHistoryPath(file))).toString('utf8'))); }
  catch (_) { return {revisions:[],undoStack:[],redoStack:[]}; }
}
function saveEditHistory(file,value) {
  const target=editHistoryPath(file),payload=historyPayload(value);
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
    // The standby window read the settings when it loaded; a changed preference (not a window position) reloads it.
    const signature = settingsSignatureForStandby(merged);
    if (standbySettingsSignature !== null && signature !== standbySettingsSignature) refreshStandbyWindow();
    return merged;
  } catch (e) {
    return { error: e.message };
  }
}

// --- Template ---
function readTemplateFile(dir, file) {
  const doc=JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
  return require('../lib/database/record-storage').unpackProject(doc);
}

// A thumbnail and an open each need just one document. Preserve exact filename
// matching (including case on Windows) and never parse the other projects.
function readNamedTemplate(file, settings = loadSettings()) {
  if (typeof file !== 'string' || !/\.(json|qlabel)$/i.test(file) ||
      path.basename(file) !== file || settings.hiddenFactoryTemplates?.includes(file)) return null;
  for (const dir of [USER_TEMPLATES_DIR, BUNDLED_TEMPLATES_DIR]) {
    const editable = dir === USER_TEMPLATES_DIR;
    if (!editable && !file.endsWith('.json')) continue;
    try {
      if (!fs.readdirSync(dir).includes(file)) continue;
      const doc = readTemplateFile(dir, file);
      if (!editable || Array.isArray(doc?.elements)) return { dir, editable, doc };
    } catch (_) { /* Invalid Documents files must not hide a built-in sample. */ }
  }
  return null;
}

// Cache only metadata, never the images, rows or mutable document used by the editor.
const projectSummaries = new Map();
function projectStamp(stat) {
  return [stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join(':');
}
async function readProjectSummary(dir, file) {
  const full = path.join(dir, file);
  const stamp = projectStamp(await fs.promises.stat(full, { bigint: true }));
  const cached = projectSummaries.get(full);
  if (cached?.stamp === stamp) return cached.summary;
  const source = await fs.promises.readFile(full, 'utf8');
  const editable = dir === USER_TEMPLATES_DIR;
  let summary = null, name;
  try {
    const doc = JSON.parse(source);
    name = doc?.name;
    if (!editable || Array.isArray(doc?.elements)) {
      summary = templateSummary(file, dir, editable, doc);
      summary.previewRevision = stamp;
    }
  } catch (_) { /* Ignore unrelated JSON and incomplete files until they change. */ }
  if (projectSummaries.size >= 512) projectSummaries.delete(projectSummaries.keys().next().value);
  projectSummaries.set(full, { stamp, summary, name });
  return summary;
}

async function directorySummaries(dir, hidden) {
  const names = await fs.promises.readdir(dir).catch(() => []);
  const files = names.filter(file => !hidden.has(file) && (dir === USER_TEMPLATES_DIR
    ? /\.(json|qlabel)$/i.test(file) : file.endsWith('.json')));
  // Limit concurrent buffers and yield to Electron between reads.
  const result = [];
  let index = 0;
  async function readNext() {
    while (index < files.length) {
      const slot = index++, file = files[slot];
      try {
        const summary = await readProjectSummary(dir, file);
        if (summary) result[slot] = summary;
      } catch (_) { /* Inaccessible or removed during enumeration. */ }
    }
  }
  await Promise.all(Array.from({ length: Math.min(files.length, 4) }, readNext));
  return result.filter(Boolean);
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

async function listTemplates() {
  const settings = loadSettings(), hidden = new Set(settings.hiddenFactoryTemplates || []);
  const [samples, projects] = await Promise.all([
    directorySummaries(BUNDLED_TEMPLATES_DIR, hidden), directorySummaries(USER_TEMPLATES_DIR, hidden)
  ]);
  const byFile = new Map();
  for (const summary of [...samples, ...projects]) byFile.set(summary.file, summary);
  const out = [...byFile.values()];
  for(const missing of require('../lib/project-storage').missingRecentProjects(settings.recentTemplateFiles,USER_TEMPLATES_DIR)){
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
  const settings = loadSettings();
  const recent = Array.isArray(settings.recentTemplateFiles) ? settings.recentTemplateFiles : [];
  const missing=require('../lib/project-storage').missingRecentProjects(
    recent.filter(item => item?.path && path.basename(item.path) === file), USER_TEMPLATES_DIR)[0];
  if(missing)throw new Error('Template not found: '+missing.path);
  const info = readNamedTemplate(file, settings);
  if (!info) throw new Error('Template not found: ' + file);
  const template = info.doc;
  template.language = 'zpl';
  return template;
}

async function loadTemplateFromAbsolutePath(absPath) {
  const template = readTemplateFromAbsolutePath(absPath);
  template.language = 'zpl';
  return template;
}

// Carica per la stampa (qualunque sia la cartella).
function loadTemplateForPrint(file) {
  return loadTemplateRaw(file);
}

// Salva/crea un template nella cartella utente (scrivibile).
function saveTemplate(file, json) {
  const requested = path.basename(file);
  const extension = /\.(json|qlabel)$/i.exec(requested)?.[0] || '.json';
  const identity = /\.(json|qlabel)$/i.test(requested) ? requested : requested + extension;
  const name = fs.existsSync(path.join(USER_TEMPLATES_DIR,identity))
    ? identity : cleanTemplateName(requested) + extension;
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
      try {
        const full = path.join(dir, file), cached = projectSummaries.get(full);
        const valid = cached && cached.stamp === projectStamp(fs.statSync(full, {bigint:true}));
        const name = valid ? cached.name : readTemplateFile(dir, file).name;
        if (name) reserved.add(String(name).trim().toLowerCase());
      } catch (_) {}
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
  const info = readNamedTemplate(path.basename(String(file || '')));
  if (!info) throw new Error('Template not found.');
  return { info, full: path.join(info.dir, path.basename(file)) };
}

function cleanTemplateName(value) {
  const name = String(value || '').trim().replace(/\.(json|qlabel)$/i, '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/g, '');
  if (!name || name === '.' || name === '..') throw new Error('Enter a valid project name.');
  return name.slice(0, 100);
}

function duplicateTemplate(file, requestedName) {
  const { info } = resolveTemplatePath(file);
  const base = cleanTemplateName(requestedName);
  const store = require('../lib/project-storage');
  const name = store.nextAvailableTemplateName(base, { reserved: store.collectReservedTemplateNames(USER_TEMPLATES_DIR, BUNDLED_TEMPLATES_DIR) });
  const targetName = `${name}.json`, target = path.join(USER_TEMPLATES_DIR, targetName);
  const template = info.doc;
  template.name = name;
  fs.writeFileSync(target, JSON.stringify(require('../lib/database/record-storage').packProject(template), null, 2), 'utf8');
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
  const template = info.doc;
  template.name = name;
  fs.writeFileSync(target, JSON.stringify(require('../lib/database/record-storage').packProject(template), null, 2), 'utf8');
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

const requestRendererDialog=require('./renderer-dialog-bridge');
async function doPrint(payload, sender) {
  return printRuntime.print({ ...payload, template: payload.template || loadTemplateForPrint(payload.file) },label=>requestRendererDialog(sender,{title:'Table content does not fit',message:`Table content does not fit: ${label}`,confirmLabel:'Continue',cancelLabel:'Abort print job'}),({printer,driver})=>requestRendererDialog(sender,{title:'Printer may not support ZPL',message:`"${printer}" uses the driver "${driver}", which does not look like a Zebra or ZPL printer. Sending ZPL to it can print pages of unreadable text. Use Print via Driver for this printer, or continue only if it supports ZPL.`,confirmLabel:'Send ZPL anyway',cancelLabel:'Cancel'}),part=>require('./print-part-bridge').request(sender,part));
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
  // While the startup splash is up the window is still loading its first screen: it is shown by revealMainWindow, which closes the splash.
  if(!mainWindow.isVisible()&&splashWindow&&!splashWindow.isDestroyed())return;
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

// --- Startup splash ---
// The main window stays hidden until the first document paints, which takes seconds on a cold start. A small splash window opens
// the moment Electron is ready so something is on screen at once. It is used on a real launch (shortcut, Q-Label.exe, npm start),
// from an installed build or with QLABEL_SPLASH=1; never while a test script requires main.js.
let splashWindow = null;
function showStartupSplash() {
  // A test or probe script runs as `electron some-script.js` and requires this file; a real launch (shortcut, Q-Label.exe, npm start)
  // passes the app folder or main.js instead. Test scripts must not get an extra first window.
  const entry = process.argv[1] || '';
  const runningOtherScript = /\.(c|m)?js$/i.test(entry) && path.resolve(entry) !== path.resolve(__filename);
  const launchedForReal = app.isPackaged || process.env.QLABEL_SPLASH === '1' || !runningOtherScript;
  if (!launchedForReal || process.env.QLABEL_NO_SPLASH === '1') return;
  try {
    splashWindow = new BrowserWindow({
      width: 420, height: 270, frame: false, transparent: true, resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
      show: true, center: true, skipTaskbar: true, alwaysOnTop: true, focusable: false, backgroundColor: '#00000000', thickFrame: false, hasShadow: false,
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    splashWindow.setMenuBarVisibility(false);
    // Keep the splash above other apps while Q-Label starts; it closes once the main window is shown.
    splashWindow.setAlwaysOnTop(true, 'floating');
    // A transparent window holds a rounded white card; the margin around it is the room for the card's soft shadow.
    const html = '<!doctype html><meta charset="utf-8"><title>Q-Label</title><style>html,body{margin:0;height:100%;background:transparent;overflow:hidden;font-family:"Segoe UI",system-ui,sans-serif;color:#1f2937}body{display:grid;place-items:center}.card{box-sizing:border-box;width:380px;height:230px;border-radius:28px;background:#fff;box-shadow:0 12px 36px rgba(15,23,42,.22),0 2px 8px rgba(15,23,42,.12);display:grid;place-items:center;text-align:center}.logo{width:64px;height:64px;border-radius:18px;background:linear-gradient(135deg,#15803d,#4ade80);display:grid;place-items:center;color:#fff;font-size:34px;font-weight:700;margin:0 auto 14px}h1{font-size:20px;margin:0 0 4px}p{margin:0;color:#6b7280;font-size:13px}.bar{margin:18px auto 0;width:140px;height:4px;border-radius:2px;background:#e5e7eb;overflow:hidden}.bar i{display:block;width:40%;height:100%;border-radius:2px;background:#16a34a;animation:slide 1.1s ease-in-out infinite}@keyframes slide{0%{margin-left:-40%}100%{margin-left:100%}}</style><div class="card"><div><div class="logo">Q</div><h1>Q-Label</h1><p>Starting...</p><div class="bar"><i></i></div></div></div>';
    splashWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    splashWindow.on('closed', () => { splashWindow = null; });
    // Never leave the splash up if the main window fails to appear.
    setTimeout(closeStartupSplash, 30000).unref?.();
  } catch (_) { splashWindow = null; }
}
function closeStartupSplash() {
  if (splashWindow && !splashWindow.isDestroyed()) { try { splashWindow.close(); } catch (_) { /* already closed */ } }
  splashWindow = null;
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
    closeStartupSplash();
    return;
  }
  applyState();
}

// --- Finestra ---
function createWindow(options = {}) {
  // A standby window is loaded hidden in advance so Ctrl+N can show it at once; it does not become the main window.
  const standby = !!options.standby;
  const s = loadSettings();
  const b = s.windowBounds || {};
  // A window that will be maximized is created at the work area size: maximizing it after the page has painted at the saved
  // (smaller) size showed a black strip on the right until the first resize frame, on the first launch.
  let initial = { width: b.width || 1200, height: b.height || 820, x: b.x, y: b.y };
  let createdAtWorkArea = false;
  if (shouldRestoreMaximized(s) && !shouldRestoreFullScreen(s)) {
    try {
      const { screen } = require('electron');
      const area = screen.getDisplayMatching({ x: b.x ?? 0, y: b.y ?? 0, width: initial.width, height: initial.height }).workArea;
      initial = { x: area.x, y: area.y, width: area.width, height: area.height };
      createdAtWorkArea = true;
    } catch (_) { /* keep the saved bounds */ }
  }
  const win = new BrowserWindow({
    show: false,
    backgroundColor: '#eef1f5',
    width: initial.width,
    height: initial.height,
    x: initial.x,
    y: initial.y,
    minWidth: 900,
    minHeight: 600,
    title: applicationWindowTitle(displayVersionLabel),
    ...(process.platform === 'win32' ? {
      titleBarStyle: 'hidden',
      titleBarOverlay: { color: s.theme==='dark'?'#1e293b':'#ffffff', symbolColor: s.theme==='dark'?'#e2e8f0':'#334155', height: 38 },
    } : {}),
    icon: applicationIconPath({ packaged: app.isPackaged, resourcesPath: process.resourcesPath, sourceRoot: path.join(__dirname, '..') }),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      additionalArguments: options.newDocument ? ['--qlabel-new-document'] : [],
    },
  });
  Menu.setApplicationMenu(null);
  win.setMenuBarVisibility(false);
  // Leaving the maximized state for the first time goes back to the bounds saved earlier, not to the work area size used at creation.
  if (createdAtWorkArea && b.width && b.height) {
    win.once('unmaximize', () => { if (!win.isDestroyed()) win.setBounds({ x: b.x, y: b.y, width: b.width, height: b.height }); });
  }
  pinBrowserWindowTitle(win, () => applicationWindowTitle(currentDisplayVersion()));
  applyApplicationIcon(win);
  win.webContents.on('before-input-event', (event, input) => {
    if (isNewDocumentShortcut(input)) {
      // Consume the native event so the renderer fallback cannot open twice.
      event.preventDefault();
      // Ctrl+N opens another window with a new label; the window it was pressed in keeps its open document and edits.
      // The window keeps its open document; the renderer shows the new-label wizard there, and only Finish opens a new window.
      if (!input.isAutoRepeat) win.webContents.send('shortcut-new');
      return;
    }
    if (isPrintShortcut(input)) {
      event.preventDefault();
      win.webContents.send('shortcut-print');
      return;
    }
    if (isPrintPreviewShortcut(input)) {
      event.preventDefault();
      win.webContents.send('shortcut-print-preview');
      return;
    }
    if (input.type === 'keyDown' && (
      String(input.key).toLowerCase() === 'f5' ||
      ((input.control || input.meta) && String(input.key).toLowerCase() === 'r')
    )) {
      event.preventDefault();
    }
  });
  win.__awaitingDocument=!standby&&!!pendingOpenLabelPath;
  win.__standby=standby;
  // Dropping a file on the window or following a link must never replace the app page (that looked like the app
  // jumping back to the start). Reloads do not raise this event, so hot reload and the app's own pages are unaffected.
  win.webContents.on('will-navigate', (event, url) => { if (url !== win.webContents.getURL()) event.preventDefault(); });
  win.loadFile(path.join(__dirname, 'index.html'));
  if (!standby) mainWindow = win;
  if (!standby) startupTimings.windowCreated=performance.now()-startupClock;
  const revealFallback=standby?null:setTimeout(()=>{if(!win.isDestroyed()&&!win.isVisible()){win.__awaitingDocument=false;revealMainWindow();}},8000);
  win.once('closed',()=>clearTimeout(revealFallback));
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = BrowserWindow.getAllWindows().find((other) => other !== win && !other.isDestroyed() && !other.__standby) || null;
    // Once no real window is left, the hidden standby window must not keep the app alive.
    if (!BrowserWindow.getAllWindows().some((other) => !other.isDestroyed() && !other.__standby)) discardStandbyWindow();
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
  return win;
}

// --- Standby window for Ctrl+N ---
// A new window takes seconds to load the whole app. One hidden window is loaded in advance; Ctrl+N shows it and starts the new-label
// wizard. It is replaced after use, and again whenever the saved settings change, so the wizard never shows stale values.
const STANDBY_DELAY_MS = process.env.QLABEL_STANDBY === '1' ? 0 : 4000;
// Tests that require this file are not real launches; only a real launch (or QLABEL_STANDBY=1) keeps a standby window.
function standbyEnabled() {
  if (process.env.QLABEL_STANDBY === '1') return true;
  const entry = process.argv[1] || '';
  const runningOtherScript = /\.(c|m)?js$/i.test(entry) && path.resolve(entry) !== path.resolve(__filename);
  return app.isPackaged || !runningOtherScript;
}
function settingsSignatureForStandby(settings) {
  const clean = {};
  for (const [key, value] of Object.entries(settings || {})) if (!/^(window|maxim|fullscreen|bounds|__windowState)/i.test(key)) clean[key] = value;
  return JSON.stringify(clean);
}
// standbyPending is the replacement still loading; the ready standbyWindow keeps serving Finish until the replacement is ready.
let standbyPending = null;
let standbyRefreshTimer = null;
function discardStandbyWindow() {
  const old = standbyWindow, waiting = standbyPending;
  standbyWindow = null;
  standbyPending = null;
  if (old && !old.isDestroyed() && old.__standby) old.destroy();
  if (waiting && !waiting.isDestroyed() && waiting.__standby) waiting.destroy();
}
function createStandbyWindow(replace = false) {
  if (!app.isReady() || standbyPending) return;
  if (!replace && standbyWindow && !standbyWindow.isDestroyed()) return;
  standbySettingsSignature = settingsSignatureForStandby(loadSettings());
  const win = createWindow({ standby: true });
  win.__standbyReady = false;
  standbyPending = win;
  const poll = async (tries) => {
    if (win.isDestroyed() || !win.__standby) return;
    if (standbyPending !== win) { win.destroy(); return; }
    const settled = await win.webContents.executeJavaScript('!!window.__QLABEL_STARTUP_SETTLED__').catch(() => false);
    if (settled) {
      if (standbyPending !== win) { win.destroy(); return; }
      const old = standbyWindow;
      win.__standbyReady = true;
      standbyWindow = win;
      standbyPending = null;
      if (old && old !== win && !old.isDestroyed() && old.__standby) old.destroy();
      return;
    }
    if (tries > 0) setTimeout(() => poll(tries - 1), 100);
  };
  win.webContents.once('did-finish-load', () => poll(300));
}
// Settings change while the standby exists: rebuild it once the changes settle (the wizard saves several values in a row).
function refreshStandbyWindow() {
  clearTimeout(standbyRefreshTimer);
  standbyRefreshTimer = setTimeout(() => {
    if (standbyPending) { const waiting = standbyPending; standbyPending = null; if (!waiting.isDestroyed()) waiting.destroy(); }
    createStandbyWindow(true);
  }, 2500);
}
// Opens a finished label in a new window: the standby window when it is ready, otherwise a fresh window once it has started.
function openTemplateInNewWindow(template) {
  const ready = standbyWindow && !standbyWindow.isDestroyed() && standbyWindow.__standby && standbyWindow.__standbyReady;
  if (!ready) {
    const win = createWindow();
    whenWindowSettled(win, () => win.webContents.send('open-template-in-window', template));
    return win;
  }
  const win = standbyWindow;
  standbyWindow = null;
  win.__standby = false;
  mainWindow = win;
  restoreMainWindowState(win);
  win.show();
  win.focus();
  win.webContents.send('open-template-in-window', template);
  setTimeout(() => createStandbyWindow(false), 300);
  return win;
}
function whenWindowSettled(win, callback) {
  const poll = async (tries) => {
    if (win.isDestroyed()) return;
    const settled = await win.webContents.executeJavaScript('!!window.__QLABEL_STARTUP_SETTLED__').catch(() => false);
    if (settled) { callback(); return; }
    if (tries > 0) setTimeout(() => poll(tries - 1), 100);
  };
  win.webContents.once('did-finish-load', () => poll(300));
}
ipcMain.handle('open-template-in-new-window', (_event, template) => {
  try {
    openTemplateInNewWindow(template);
    return { ok: true };
  } catch (error) {
    console.error('Could not open the finished label in a new window:', error);
    return { ok: false, error: error.message };
  }
});

const sourceSerialStore = require('../lib/source-serialization').createStore(path.join(app.getPath('userData'),'source-serialization.json'));
const printRuntime = require('./print-ipc')({ ipcMain, dialog, serialStore:sourceSerialStore, settings: loadSettings, saveSettings, printerNames: listWindowsPrinters, sendWindowsPrinterByName, sendNetwork, sendUSBWindows, sendUSBUnix, recordJob:job=>{const dir=path.join(app.getPath('userData'),'print-diagnostics');fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'last-print.zpl'),job.zpl);fs.writeFileSync(path.join(dir,'last-wire.zpl'),job.wire);const storage=require('../lib/database/record-storage'),recordSetsV1=[];
  const templates=job.templates.map(t=>storage.packProject(t,recordSetsV1));
  fs.writeFileSync(path.join(dir,'last-print.json'),JSON.stringify({time:new Date().toISOString(),connection:job.connection,count:job.count,labels:job.labels,templates,...(recordSetsV1.length?{recordSetsV1}:{})},null,2));} });

// --- IPC ---
ipcMain.on('titlebar-theme',(event,theme)=>{
  if(!mainWindow||mainWindow.isDestroyed()||event.sender!==mainWindow.webContents||process.platform!=='win32')return;
  try{mainWindow.setTitleBarOverlay({color:theme==='dark'?'#1e293b':'#ffffff',symbolColor:theme==='dark'?'#e2e8f0':'#334155',height:38});}catch(error){console.warn('Could not update title bar theme:',error.message);}
});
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
ipcMain.handle('load-template-raw', async (_e, file) => loadTemplateRaw(file));
ipcMain.handle('load-template-from-path', async (_e, absPath) => loadTemplateFromAbsolutePath(absPath));
ipcMain.handle('describe-label-document-path', (_e, absPath) => {
  try { return { ok: true, ...describeLabelDocumentPath(absPath) }; }
  catch (error) { return { ok: false, error: error.message }; }
});
ipcMain.handle('load-edit-history', (_e,file) => loadEditHistory(file));
ipcMain.handle('save-edit-history', (_e,{file,history}) => { try{return saveEditHistory(file,history);}catch(error){return {ok:false,error:error.message};} });
ipcMain.on('save-edit-history-sync', (event,{file,history}) => { try{event.returnValue=saveEditHistory(file,history);}catch(error){event.returnValue={ok:false,error:error.message};} });
ipcMain.handle('save-template', (_e, { file, json }) => {
  try { return saveTemplate(file, json); }
  catch (e) { return { ok: false, error: e.message }; }
});
ipcMain.handle('create-template', (_e,json) => {
  try{return createTemplate(json);}catch(error){return {ok:false,error:error.message};}
});
ipcMain.on('save-template-sync', (event, { file, json, createCopy }) => {
  try { event.returnValue = createCopy ? createTemplate(json) : saveTemplate(file, json); }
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
ipcMain.handle('list-printers', () => listWindowsPrinters());
ipcMain.handle('printer-paper-sources', (_event,printerName) => require('../lib/printer-paper-sources').readPaperSources(printerName));
ipcMain.handle('get-printer-resolution', (_e, name) => readWindowsPrinterResolution(name));
let installedFontFamiliesPromise=null;
ipcMain.handle('get-windows-font-directory', () => process.platform === 'win32'
  ? require('node:url').pathToFileURL(path.join(process.env.WINDIR || 'C:\\Windows', 'Fonts') + path.sep).href
  : null);
ipcMain.handle('get-installed-font-families',()=>{
  installedFontFamiliesPromise ||= require('../lib/font-families').getInstalledFontFamilies();
  return installedFontFamiliesPromise;
});

// Apri un file (CSV o JSON) e restituisci nome + contenuto testuale.
ipcMain.handle('pick-file', async (_e, kind) => {
  const symbolImport=kind==='symbol';
  const wizardImage=kind==='wizard-image';
  const labelOpen = kind === 'label';
  const imageMime=ext=>{
    if(ext==='.svg')return 'image/svg+xml';
    if(ext==='.png')return 'image/png';
    if(ext==='.webp')return 'image/webp';
    if(ext==='.gif')return 'image/gif';
    if(ext==='.bmp')return 'image/bmp';
    return 'image/jpeg';
  };
  const readImageFile=(file,{maxBytes,label})=>{
    const allowed=new Set(['.svg','.png','.jpg','.jpeg','.webp','.bmp','.gif']);
    const ext=path.extname(file).toLowerCase();
    if(!allowed.has(ext))throw new Error(label||'Choose an image file.');
    const data=fs.readFileSync(file);
    if(data.length>maxBytes)throw new Error(`${path.basename(file)} is larger than ${Math.round(maxBytes/(1024*1024))} MB.`);
    return {name:path.basename(file),mime:imageMime(ext),base64:data.toString('base64')};
  };
  const filters = symbolImport ? [{name:'Symbol artwork',extensions:['svg','png','jpg','jpeg','webp']}] : wizardImage ? [{name:'Images',extensions:['svg','png','jpg','jpeg','webp','bmp','gif']}] : kind === 'xml' ? [{name:'XML',extensions:['xml']}] : kind === 'csv'
    ? [{ name: 'CSV', extensions: ['csv', 'txt'] }]
    : labelOpen
    ? labelDocument.labelDocumentOpenDialogOptions({ defaultPath: USER_TEMPLATES_DIR }).filters
    : [{ name: 'Template JSON', extensions: ['json'] }];
  const dialogOptions = labelOpen
    ? labelDocument.labelDocumentOpenDialogOptions({ defaultPath: USER_TEMPLATES_DIR })
    : { properties: symbolImport?['openFile','multiSelections']:['openFile'], filters };
  if(labelOpen)dialogOptions.filters.push({name:'BarTender documents',extensions:['btw']});
  const r = await dialog.showOpenDialog(dialogOptions);
  if (r.canceled || !r.filePaths[0]) return { canceled: true };
  try {
    if(wizardImage){
      return {canceled:false,files:[readImageFile(r.filePaths[0],{maxBytes:15*1024*1024,label:'Choose PNG, JPG, SVG, WebP, BMP, or GIF.'})]};
    }
    if(symbolImport){
      if(r.filePaths.length>50)return {canceled:true,error:'Import up to 50 symbols at a time.'};
      const files=r.filePaths.map(file=>readImageFile(file,{maxBytes:5*1024*1024,label:'Choose SVG, PNG, JPG, or WebP symbol files.'}));
      return {canceled:false,files};
    }
    const pickedPath = r.filePaths[0];
    if (labelOpen) {
      const resolved = path.resolve(pickedPath);
      if (/\.btw$/i.test(resolved)) {
        if ((await fs.promises.stat(resolved)).size>64*1024*1024) throw Error('This BarTender document has no verified Q-Label import.');
        const template = await require('../lib/btw-native-package').importNativeDocument(resolved);
        return {canceled:false,nativeImport:true,content:JSON.stringify(template)};
      }
      const documentsRoot = path.resolve(USER_TEMPLATES_DIR);
      if (path.dirname(resolved).toLowerCase() !== documentsRoot.toLowerCase()) {
        return { canceled: true, error: 'Open Q-Label documents from your Documents folder.' };
      }
      if (!/\.(qlabel|json)$/i.test(resolved)) {
        return { canceled: true, error: 'Choose a Q-Label document (.qlabel).' };
      }
    }
    const content = fs.readFileSync(pickedPath, 'utf8');
    const name = path.basename(pickedPath);
    return { canceled: false, name, file: name, path: pickedPath, content };
  } catch (e) { return { canceled: true, error: e.message }; }
});

// Salva contenuto testuale scegliendo dove (Salva con nome).
ipcMain.handle('save-file', async (event, payload = {}) => {
  const { defaultName, content } = payload;
  const isLabel=labelDocument.isLabelDocumentSave(payload);
  const dialogOptions = isLabel
    ? labelDocument.labelDocumentSaveDialogOptions({ defaultName: labelDocument.uniqueLabelDocumentDefaultPath(path.join(USER_TEMPLATES_DIR,path.basename(defaultName || 'label.qlabel')), p => fs.existsSync(p)) })
    : { defaultPath: defaultName || 'export.json' };
  const r = await showExportSaveDialog(event,dialogOptions);
  if (r.canceled || !r.filePath) return { canceled: true };
  const filePath = labelDocument.isLabelDocumentSave(payload)
    ? labelDocument.normalizeSavedLabelDocumentPath(r.filePath)
    : r.filePath;
  try { const file=isLabel?require('../lib/project-storage').projectFilename(filePath,USER_TEMPLATES_DIR):undefined;const value=isLabel?JSON.stringify({...JSON.parse(content),name:labelDocument.basenameWithoutLabelExtension(file)},null,2):content;fs.writeFileSync(filePath, value, 'utf8'); return { canceled: false, path: filePath, ...(file?{file}: {}) }; }
  catch (e) { return { canceled: true, error: e.message }; }
});

function showExportSaveDialog(event,options){
  const owner=BrowserWindow.fromWebContents(event.sender);
  return owner?dialog.showSaveDialog(owner,options):dialog.showSaveDialog(options);
}
const pendingImageExports=new WeakMap();
ipcMain.handle('choose-image-export',async(event,{defaultName,format}={})=>{
  if(!['png','pdf'].includes(format))return {canceled:true,error:'Unsupported export format.'};
  pendingImageExports.delete(event.sender);
  const result=await showExportSaveDialog(event,{defaultPath:defaultName,filters:[{name:format.toUpperCase(),extensions:[format]}]});
  if(result.canceled||!result.filePath)return {canceled:true};
  const token=require('node:crypto').randomUUID();
  pendingImageExports.set(event.sender,{path:result.filePath,format,token});
  return {token};
});
function takeImageExport(event,format,token){
  const item=pendingImageExports.get(event.sender);
  if(item?.format!==format||item.token!==token)throw Error('Choose an export location again.');
  pendingImageExports.delete(event.sender);
  return {filePath:item.path,canceled:false};
}

ipcMain.handle('save-png', async (event, { defaultName, dataUrl, dpi=203, exportToken }) => {
  const r = exportToken?takeImageExport(event,'png',exportToken):await showExportSaveDialog(event,{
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

ipcMain.handle('print-pages',async(event,{job,deviceName,driver=false})=>{
  try{
    let file;
    if(!driver){
      const r=await dialog.showSaveDialog({defaultPath:(job.template?.name||'label')+'.pdf',filters:[{name:'PDF',extensions:['pdf']}]});
      if(r.canceled||!r.filePath)return {canceled:true};
      file=r.filePath;
    }
    const bridge=require('./print-part-bridge');
    const pages=await bridge.vectors(job,driver,part=>bridge.request(event.sender,part),loadSettings(),sourceSerialStore);
    if(driver){
      const printer=require('../lib/windows-printers').resolveWindowsPrinterQueueName(deviceName);
      const result=await require('../lib/driver-print').printSvgPages({BrowserWindow,tmpDir:app.getPath('temp'),deviceName:printer,...pages});
      return {ok:true,...result};
    }
    await fs.promises.writeFile(file,await renderLabelPdf(pages));
    return {ok:true,count:pages.expectedPages,path:file};
  }catch(error){return {ok:false,error:error.message};}
});

ipcMain.handle('save-pdf', async (event, { defaultName, dataUrl, svgPages, width_mm, height_mm, copies = 1, exportToken }) => {
  try {
    const r = exportToken?takeImageExport(event,'pdf',exportToken):await showExportSaveDialog(event,{ defaultPath: defaultName || 'label.pdf', filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (r.canceled || !r.filePath) return { canceled: true };
    const pdf = await renderLabelPdf({ dataUrl, svgPages, width_mm, height_mm, copies });
    await fs.promises.writeFile(r.filePath, pdf);
    return { canceled: false, path: r.filePath };
  } catch (e) { return { canceled: true, error: e.message }; }
});

ipcMain.handle('print-driver', async (_e, { deviceName, svgPages, width_mm, height_mm }) => {
  try {
    const result = await require('../lib/driver-print').printSvgPages({ BrowserWindow, tmpDir: app.getPath('temp'), deviceName: require('../lib/windows-printers').resolveWindowsPrinterQueueName(deviceName), svgPages, width_mm, height_mm });
    return { ok: true, ...result };
  } catch (e) { return { ok: false, error: e.message }; }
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
      listTemplateNames: async () => (await listTemplates()).map((t) => t.file.replace(/\.json$/, '')),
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
// Objects copied on the canvas go to the system clipboard in a private format, so Ctrl+V works in another project or window.
const COPIED_OBJECTS_FORMAT = 'application/x-qlabel-objects';
ipcMain.on('copied-objects-write', (event, json) => {
  try { if (typeof json === 'string' && json.length < 20000000) clipboard.writeBuffer(COPIED_OBJECTS_FORMAT, Buffer.from(json, 'utf8')); event.returnValue = true; }
  catch (_) { event.returnValue = false; }
});
ipcMain.on('copied-objects-read', (event) => {
  try { const buffer = clipboard.readBuffer(COPIED_OBJECTS_FORMAT); event.returnValue = buffer && buffer.length ? buffer.toString('utf8') : null; }
  catch (_) { event.returnValue = null; }
});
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
ipcMain.on('modal-window-active',(event,active)=>{const win=BrowserWindow.fromWebContents(event.sender);if(!win||win.isDestroyed())return;win.setMinimizable(true);});
ipcMain.handle('open-templates-folder', async () => {
  try { await shell.openPath(USER_TEMPLATES_DIR); return { ok: true }; }
  catch (e) { return { ok: false, error: e.message }; }
});
ipcMain.handle('print', async (_e, payload) => {
  try { return await doPrint(payload,_e.sender); }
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
  return { lnk: path.join(app.getPath('desktop'), 'Q-Label.lnk'), appIcon, target: process.execPath };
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
    description: 'Q-Label — Zebra label designer and printer',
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
    showStartupSplash();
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
    createWindow();
    if (standbyEnabled()) setTimeout(createStandbyWindow, STANDBY_DELAY_MS).unref?.();
    require('./startup-association').startRegistration({
      appPath: app.isPackaged ? process.execPath : path.join(process.resourcesPath, '..', 'Q-Label.exe'),
      // The branded dev runtime (Q-Label.exe copy of electron) reports isPackaged=true; process.defaultApp tells a run with an app folder.
      appDir: process.defaultApp || !app.isPackaged ? path.join(__dirname, '..') : '',
      iconPath: documentIconPath(brandingRoots),
      appIconPath: applicationIconPath(brandingRoots),
    });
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
