'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const {watchEditorFiles} = require('../tools/preview-editor');

test('a deferred renderer update retries after unsaved work is saved', async () => {
  const timers = [];
  let changed, closed, dirty = true, reloads = 0, watches = 0;
  const win = {
    isDestroyed: () => false,
    once(name, handler) { assert.equal(name, 'closed'); closed = handler; },
    webContents: {
      async executeJavaScript(code) {
        return vm.runInNewContext(code, {
          editorDirty: dirty, document: {querySelector: () => null},
          window: {prepareHotReload: () => true}
        });
      },
      reloadIgnoringCache() { reloads++; }
    }
  };
  watchEditorFiles(win, {
    watch(_dir, _opts, handler) { changed=handler; watches++; return {close() { watches--; }}; },
    schedule(fn) { timers.push(fn); return fn; },
    cancel(fn) { const i=timers.indexOf(fn); if (i>=0) timers.splice(i,1); }
  });
  changed('change','preview.js');
  await timers.shift()();
  assert.equal(reloads, 0, 'unsaved work must defer reload');
  assert.equal(timers.length, 1, 'deferred update must be retried');
  dirty=false;
  await timers.shift()();
  assert.equal(reloads, 1, 'saving permits the pending update to reload');
  changed('change','index.html');
  closed();
  assert.equal(watches,0);
  assert.equal(timers.length,0);
});

test('release build keeps renderer files editable outside asar',()=>{
 const config=JSON.parse(fs.readFileSync(require.resolve('../package.json'),'utf8')).build;assert.equal(config.asar,false);
});
