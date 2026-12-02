'use strict';
// A small splash window opens as soon as Electron is ready and closes when the main window is shown.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const main = fs.readFileSync(path.join(__dirname, '../gui/main.js'), 'utf8'), launcher = fs.readFileSync(path.join(__dirname, '../scripts/launch-qlabel.js'), 'utf8');

test('the splash is created first thing when the app is ready, only for the launcher or an installed build', () => {
  assert.match(main, /app\.whenReady\(\)\.then\(\(\) => \{\r?\n\s*showStartupSplash\(\);/);
  // A real launch passes the app folder (or no script) as argv[1]; a test script runs as `electron some-script.js`.
  assert.match(main, /const runningOtherScript = \/\\.\(c\|m\)\?js\$\/i\.test\(entry\) && path\.resolve\(entry\) !== path\.resolve\(__filename\);/);
  assert.match(main, /const launchedForReal = app\.isPackaged \|\| process\.env\.QLABEL_SPLASH === '1' \|\| !runningOtherScript;/);
  assert.match(main, /process\.env\.QLABEL_NO_SPLASH === '1'/);
  assert.match(launcher, /QLABEL_SPLASH:'1'/);
});

test('the splash closes when the main window is shown and never stays more than 30 seconds', () => {
  assert.match(main, /mainWindow\.show\(\);\r?\n\s*closeStartupSplash\(\);/);
  assert.match(main, /setTimeout\(closeStartupSplash, 30000\)/);
});

test('the splash is a plain static page that does not load any app code', () => {
  const html = main.match(/const html = '(<!doctype html>[^']*)'/)?.[1] || '';
  assert.ok(html.length > 100);
  assert.doesNotMatch(html, /<script/i);
  assert.match(main, /nodeIntegration: false, sandbox: true/);
});
