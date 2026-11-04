'use strict';

const fs = require('fs');
const path = require('path');
const { APP_NAME } = require('./application-brand');

function defaultIconPath(sourceRoot) {
  const root = sourceRoot || path.resolve(__dirname, '..');
  const candidates = [
    path.join(root, 'build', 'icon.ico'),
    path.join(root, '..', 'resources', 'qlabel-app.ico'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

async function patchWindowsExecutableBranding(exePath, options = {}) {
  if (process.platform !== 'win32') return { ok: true, skipped: true, reason: 'not-windows' };
  const resolvedExe = path.resolve(exePath || '');
  if (!resolvedExe || !fs.existsSync(resolvedExe)) {
    return { ok: false, error: `Executable not found: ${exePath}` };
  }
  const iconPath = path.resolve(options.iconPath || defaultIconPath(options.sourceRoot));
  if (!iconPath || !fs.existsSync(iconPath)) {
    return { ok: false, error: 'Application icon (.ico) not found for executable branding.' };
  }
  const productName = options.productName || APP_NAME;
  let rcedit;
  try {
    rcedit = require('rcedit');
  } catch (_) {
    return { ok: false, error: 'rcedit is not installed (devDependency). Run npm install in source.' };
  }
  try {
    await rcedit(resolvedExe, {
      icon: iconPath,
      'version-string': {
        ProductName: productName,
        FileDescription: productName,
        OriginalFilename: path.basename(resolvedExe),
        InternalName: productName.replace(/\s+/g, ''),
        CompanyName: productName,
      },
    });
    return { ok: true, exe: resolvedExe, icon: iconPath, productName };
  } catch (error) {
    return { ok: false, error: error.message || String(error) };
  }
}

module.exports = {
  defaultIconPath,
  patchWindowsExecutableBranding,
};
