'use strict';

// Dev runs (`npm start`) use node_modules/electron/dist/electron.exe, so Task Manager and the
// taskbar show "Electron" and its icon. Stamp that exe with the Q Label name and icon once
// (never fails the start: a locked exe or missing rcedit only prints a note).
const fs = require('fs');
const path = require('path');
const { patchWindowsExecutableBranding } = require('../lib/windows-exe-branding');
const { APP_NAME } = require('../lib/application-brand');

async function main() {
  if (process.platform !== 'win32') return;
  const root = path.resolve(__dirname, '..');
  const exe = path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe');
  if (!fs.existsSync(exe)) return;
  const icon = path.join(root, 'build', 'icon.ico');
  const stamp = path.join(root, 'node_modules', 'electron', 'dist', '.qlabel-brand');
  const key = `${APP_NAME}|${fs.statSync(icon).mtimeMs}|${fs.statSync(exe).size}`;
  try { if (fs.readFileSync(stamp, 'utf8') === key) return; } catch (_) {}
  const result = await patchWindowsExecutableBranding(exe, { sourceRoot: root, iconPath: icon });
  if (!result.ok) {
    const locked = /Unable to commit changes/i.test(String(result.error));
    console.warn(locked
      ? '[brand-dev-electron] electron.exe is in use. Close every running Q Label/Electron window, then run npm start again to apply the Q Label name in Task Manager.'
      : `[brand-dev-electron] skipped: ${result.error || result.reason}`);
    return;
  }
  try { fs.writeFileSync(stamp, `${APP_NAME}|${fs.statSync(icon).mtimeMs}|${fs.statSync(exe).size}`); } catch (_) {}
  console.log(`[brand-dev-electron] electron.exe now shows "${APP_NAME}" with the Q Label icon`);
}

main().catch((error) => console.warn(`[brand-dev-electron] ${error.message || error}`));
