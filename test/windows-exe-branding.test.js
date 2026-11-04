'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { defaultIconPath, patchWindowsExecutableBranding } = require('../lib/windows-exe-branding');

test('defaultIconPath finds build icon in source tree', () => {
  const icon = defaultIconPath(path.join(__dirname, '..'));
  assert.ok(icon);
  assert.match(icon.replace(/\\/g, '/'), /icon\.ico$/);
});

test('patchWindowsExecutableBranding skips non-Windows', async () => {
  if (process.platform === 'win32') return;
  const result = await patchWindowsExecutableBranding('C:\\fake\\Q Label.exe');
  assert.deepEqual(result, { ok: true, skipped: true, reason: 'not-windows' });
});
