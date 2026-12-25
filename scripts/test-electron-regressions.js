'use strict';

// Run each scenario in its own Electron process and keep all six results on failure.
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const electron = require('electron');
const root = path.join(__dirname, '..');
const results = path.join(root, 'test-results');
fs.mkdirSync(results, {recursive:true});
const dir = fs.mkdtempSync(path.join(results, 'electron-six-'));
const preload = path.join(root, 'test', 'helpers', 'isolated-electron.cjs').replaceAll('\\','/');
const env = {...process.env, NODE_OPTIONS:'--require="' + preload + '"'};
delete env.ELECTRON_RUN_AS_NODE;
const cases = [
  'startup-bitmap-runtime.js',
  'template-navbar-size-runtime.js',
  'ruler-appearance-runtime.js',
  'runtime-ui.js',
  'svg-selection-bounds-runtime.js',
  'image-export-runtime.js',
];
const summary = {version:require('../package.json').displayVersion,started:new Date(),cases:[]};
console.log(dir);
for (const file of cases) {
  const log = path.join(dir,file+'.log');
  const fd = fs.openSync(log,'wx');
  const started = Date.now();
  try {
    const run = spawnSync(electron,[path.join(root,'test',file)],{
      cwd:root, env, windowsHide:true, timeout:130000, stdio:['ignore',fd,fd]
    });
    const ok = !run.error && run.status === 0;
    summary.cases.push({file,ok,exitCode:run.status,durationMs:Date.now()-started,error:run.error?.message});
    console.log(ok ? 'PASS' : 'FAIL', file);
    if (!ok) process.exitCode=1;
  } finally {
    fs.closeSync(fd);
  }
}
summary.finished=new Date();
summary.passed=summary.cases.filter(test=>test.ok).length;
fs.writeFileSync(path.join(dir,'result.json'),JSON.stringify(summary,null,2)+'\n');
console.log(summary.passed+'/'+cases.length);

