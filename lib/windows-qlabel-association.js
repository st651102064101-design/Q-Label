'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const brand = require('./application-brand');

const {
  APP_NAME,
  DOCUMENT_EXTENSION,
  DOCUMENT_PROG_ID,
  DOCUMENT_TYPE_LABEL,
  DOCUMENT_ICON_FILE,
  DOCUMENT_ICON_FALLBACKS,
  isBlockedAssociationExecutable,
} = brand;

const PROG_ID = DOCUMENT_PROG_ID;
const EXT = DOCUMENT_EXTENSION;
const CLIENT_NAME = APP_NAME;
const PROJECT_ICON_NAME = DOCUMENT_ICON_FILE;

function notifyShellAssociationChange() {
  if (process.platform !== 'win32') return;
  try {
    execFileSync(
      'powershell',
      [
        '-NoProfile',
        '-Command',
        'Add-Type -Namespace Win32 -Name ShellNotify -MemberDefinition \'[DllImport("shell32.dll")] public static extern void SHChangeNotify(int eventId,int flags,System.IntPtr item1,System.IntPtr item2);\' -PassThru | Out-Null; [Win32.ShellNotify]::SHChangeNotify(0x08000000, 0x0000, [IntPtr]::Zero, [IntPtr]::Zero)',
      ],
      { stdio: 'ignore' },
    );
  } catch (_) { /* best effort */ }
}

function isNodeRuntimeExecutable(exePath) {
  return isBlockedAssociationExecutable(exePath);
}

function packagedExecutableCandidates() {
  const candidates = [];
  if (process.resourcesPath) {
    candidates.push(path.join(process.resourcesPath, '..', 'Q Label.exe'));
  }
  candidates.push('D:\\Projects\\QLabel\\Q Label.exe');
  return candidates;
}

// An unpackaged run (npm start) is the bare Electron runtime: without the app folder it takes the document for its main script.
function openCommand(exe, appDir) {
  const quote = (value) => `"${String(value).replace(/"/g, '\\"')}"`;
  return `${quote(exe)} ${appDir ? `${quote(path.resolve(appDir))} ` : ''}"%1"`;
}

function resolveApplicationExecutablePath(options = {}) {
  const ordered = [];
  if (options.appPath) ordered.push(path.resolve(options.appPath));
  if (process.execPath) ordered.push(path.resolve(process.execPath));
  ordered.push(...packagedExecutableCandidates().map((entry) => path.resolve(entry)));
  for (const candidate of ordered) {
    if (!candidate || !fs.existsSync(candidate)) continue;
    if (isBlockedAssociationExecutable(candidate)) continue;
    return candidate;
  }
  return null;
}

function resolveDocumentIconPath(options = {}) {
  if (options.iconPath && fs.existsSync(options.iconPath)) return path.resolve(options.iconPath);
  const candidates = [
    path.join(process.resourcesPath || '', PROJECT_ICON_NAME),
    ...DOCUMENT_ICON_FALLBACKS.map((name) => path.join(process.resourcesPath || '', name)),
    path.resolve(__dirname, '../build', PROJECT_ICON_NAME),
    ...DOCUMENT_ICON_FALLBACKS.map((name) => path.resolve(__dirname, '../build', name)),
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function purgeStaleOpenWithEntries(exeBaseName) {
  const listKey = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\FileExts\\.qlabel\\OpenWithList';
  try {
    execFileSync('reg', ['add', listKey, '/v', 'a', '/d', exeBaseName, '/f'], { stdio: 'ignore' });
    execFileSync('reg', ['add', listKey, '/v', 'MRUList', '/d', 'a', '/f'], { stdio: 'ignore' });
  } catch (_) { /* best effort */ }
  for (const slot of ['b', 'c', 'd', 'e', 'f', 'g', 'h']) {
    try {
      execFileSync('reg', ['delete', listKey, '/v', slot, '/f'], { stdio: 'ignore' });
    } catch (_) { /* slot may not exist */ }
  }
}

function registerWindowsQlabelDocumentType(options = {}) {
  if (process.platform !== 'win32') return { ok: true, skipped: true, reason: 'not-windows' };
  const exe = resolveApplicationExecutablePath(options);
  if (!exe) {
    return { ok: false, error: 'Q LABEL executable not found for .qlabel file association.' };
  }
  const icon = resolveDocumentIconPath(options);
  if (!icon) return { ok: false, error: 'Q LABEL document icon (.ico) not found.' };
  const appIcon = options.appIconPath && fs.existsSync(options.appIconPath)
    ? path.resolve(options.appIconPath)
    : icon;
  const appName = options.appName || APP_NAME;
  const typeLabel = DOCUMENT_TYPE_LABEL;
  const iconRef = `${icon.replace(/\//g, '\\')},0`;
  const appIconRef = `${appIcon.replace(/\//g, '\\')},0`;
  const command = openCommand(exe, options.appDir);
  const exeBaseName = path.basename(exe);
  const add = (key, value) => {
    execFileSync('reg', ['add', key, '/ve', '/d', value, '/f'], { stdio: 'ignore' });
  };
  const addValue = (key, name, value) => {
    execFileSync('reg', ['add', key, '/v', name, '/d', value, '/f'], { stdio: 'ignore' });
  };
  try {
    add(`HKCU\\Software\\Classes\\${EXT}`, PROG_ID);
    add(`HKCU\\Software\\Classes\\${EXT}\\DefaultIcon`, iconRef);
    add(`HKCU\\Software\\Classes\\${PROG_ID}`, typeLabel);
    addValue(`HKCU\\Software\\Classes\\${PROG_ID}`, 'FriendlyTypeName', typeLabel);
    add(`HKCU\\Software\\Classes\\${PROG_ID}\\DefaultIcon`, iconRef);
    add(`HKCU\\Software\\Classes\\${PROG_ID}\\shell\\open\\command`, command);
    add(`HKCU\\Software\\Classes\\${PROG_ID}\\shell\\open`, appName);

    const appCatalog = `HKCU\\Software\\Classes\\Applications\\${exeBaseName}`;
    add(appCatalog, appName);
    add(`${appCatalog}\\DefaultIcon`, appIconRef);
    addValue(appCatalog, 'FriendlyAppName', appName);
    addValue(appCatalog, 'ApplicationDescription', `${appName} label design documents`);
    add(`${appCatalog}\\SupportedTypes\\.qlabel`, '');
    add(`${appCatalog}\\shell\\open\\command`, command);
    add(`${appCatalog}\\shell\\open`, appName);

    const clientRoot = `HKCU\\Software\\Clients\\${CLIENT_NAME}`;
    add(clientRoot, appName);
    add(`${clientRoot}\\DefaultIcon`, appIconRef);
    add(`${clientRoot}\\Capabilities\\ApplicationName`, appName);
    add(`${clientRoot}\\Capabilities\\ApplicationDescription`, `${appName} label design documents`);
    add(`${clientRoot}\\Capabilities\\FileAssociations\\.qlabel`, PROG_ID);
    addValue('HKCU\\Software\\RegisteredApplications', `Software\\Clients\\${CLIENT_NAME}\\Capabilities`, appName);

    purgeStaleOpenWithEntries(exeBaseName);
    notifyShellAssociationChange();
    return { ok: true, progId: PROG_ID, icon: iconRef, command, exe, appName: typeLabel };
  } catch (error) {
    return { ok: false, error: error.message || String(error) };
  }
}

module.exports = {
  PROG_ID,
  EXT,
  CLIENT_NAME,
  isNodeRuntimeExecutable,
  openCommand,
  resolveApplicationExecutablePath,
  resolveDocumentIconPath,
  registerWindowsQlabelDocumentType,
};
