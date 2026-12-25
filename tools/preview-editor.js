'use strict';

// Explicit development entry point, outside the release file list.
const fs = require('node:fs');
const path = require('node:path');

function watchEditorFiles(win, {watch = fs.watch, schedule = setTimeout, cancel = clearTimeout} = {}) {
  let timer, closed = false;
  function refresh(delay) {
    cancel(timer);
    timer = schedule(async () => {
      if (closed || win.isDestroyed()) return;
      const ready = await win.webContents.executeJavaScript(
        "typeof editorDirty !== 'undefined' && !editorDirty && !document.querySelector('dialog[open],#canvasTextEditor') && window.prepareHotReload?.() === true"
      ).catch(() => false);
      if (closed || win.isDestroyed()) return;
      if (!ready) return refresh(1000);
      win.webContents.reloadIgnoringCache();
    }, delay);
  }
  const watcher = watch(path.resolve(__dirname, '../gui'), {persistent: false}, (_, file) => {
    if (file && /\.(?:js|html|css)$/i.test(file) && !/^(main|preload)\.js$/i.test(file)) refresh(350);
  });
  win.once('closed', () => { closed = true; cancel(timer); watcher.close(); });
}

if (require.main === module) {
  const {app} = require('electron');
  const profile = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'qlabel-preview-'));
  for (const folder of ['appData','desktop','documents']) {
    const dir = path.join(profile, folder);
    fs.mkdirSync(dir);
    app.setPath(folder, dir);
  }
  require('../gui/startup-association').startRegistration = () => null;
  app.once('browser-window-created', (_, win) => watchEditorFiles(win));
  require('../gui/main');
}

module.exports = {watchEditorFiles};
