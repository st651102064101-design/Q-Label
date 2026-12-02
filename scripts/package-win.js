'use strict';

const path = require('path');
const packager = require('@electron/packager');
const root = path.resolve(__dirname, '..');
const { version, displayVersion, build = {} } = require('../package.json');
const productName = build.productName || 'Q LABEL';
const outputName = process.env.BRATENDER_OUTPUT || `dist-${productName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-v${String(displayVersion || version).replace(/\./g, '')}`;

// Ignore generated output folders only at the app root. Package-internal
// folders named "dist" (for example bwip-js/dist) are required at runtime.
function ignore(file) {
  const rel = String(file).replace(/\\/g, '/');
  return /\/gui\/assets\/rfid\/[^/]+\.png$/i.test(rel)
    || /\/gui\/assets\/WordSymbols(?:\/|$)/i.test(rel)
    || /^\/dist(?:-[^/]+)?(?:\/|$)/i.test(rel)
    || /^\/node_modules\/\.pnpm(?:\/|$)/i.test(rel)
    || /\/package-lock\.json$/i.test(rel)
    || /\/yarn\.lock$/i.test(rel)
    || /\/pnpm-lock\.yaml$/i.test(rel)
    || /\/\.git(?:\/|$)/i.test(rel)
    || /\/node_modules\/\.bin(?:\/|$)/i.test(rel)
    || /\.o(?:bj)?$/i.test(rel)
    || /\/node_gyp_bins(?:\/|$)/i.test(rel);
}

packager({
  dir: root,
  name: productName,
  platform: 'win32',
  arch: 'x64',
  icon: path.join(root, 'build', 'icon.ico'),
  out: path.join(root, outputName),
  overwrite: true,
  appVersion: version,
  ignore,
}).then(async (paths) => {
  const { patchWindowsExecutableBranding } = require('../lib/windows-exe-branding');
  for (const packagedPath of paths) {
    console.log(`Packaged app: ${packagedPath}`);
    const exe = path.join(packagedPath, `${productName}.exe`);
    const patched = await patchWindowsExecutableBranding(exe, { sourceRoot: root, productName });
    if (!patched.ok && !patched.skipped) console.warn('Could not patch executable icon/metadata:', patched.error);
    else if (patched.ok) console.log(`Executable branding: ${patched.icon}`);
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
