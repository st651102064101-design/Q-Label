'use strict';

const path = require('path');
const { patchWindowsExecutableBranding } = require('../lib/windows-exe-branding');

const root = path.resolve(__dirname, '..');
const exe = process.argv[2] || path.join(root, '..', 'Q Label.exe');

patchWindowsExecutableBranding(exe, { sourceRoot: root }).then((result) => {
  if (!result.ok) {
    console.error(result.skipped ? result.reason : result.error);
    process.exitCode = result.skipped ? 0 : 1;
    return;
  }
  console.log(`Patched executable branding: ${result.exe}`);
  console.log(`Icon: ${result.icon}`);
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
