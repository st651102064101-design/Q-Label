'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
test('a deferred renderer update retries after unsaved work is saved',async()=>{
 const source=fs.readFileSync(require.resolve('../gui/main'),'utf8'),begin=source.indexOf('let hotReloadTimer'),end=source.indexOf('// --- Cartelle template ---');
 let timers=[],callback,dirty=true,reloads=0;const win={isDestroyed:()=>false,once(){},webContents:{executeJavaScript:async()=>!dirty,reloadIgnoringCache(){reloads++;}},setTitle(){}};
 const context={path,__dirname:'C:/app/gui',fs:{watch(_path,_options,cb){if(!callback)callback=typeof cb==='function'?cb:_options;return {close(){}};},readFileSync(){return '{}';}},setTimeout(fn){timers.push(fn);return timers.length;},clearTimeout(){},console,applicationWindowTitle:x=>x,WeakSet};
 vm.runInNewContext(source.slice(begin,end)+'\nwatchEditorFiles(win);',{...context,win});
 callback('change','preview.js');await timers.shift()();assert.equal(reloads,0,'unsaved work must defer reload');assert.ok(timers.length,'deferred update must be retried');dirty=false;await timers.shift()();while(timers.length&&!reloads)await timers.shift()();assert.equal(reloads,1,'saving permits the pending update to reload');
});

test('release build keeps renderer files editable outside asar',()=>{
 const config=JSON.parse(fs.readFileSync(require.resolve('../package.json'),'utf8')).build;assert.equal(config.asar,false);
});
