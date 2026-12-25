'use strict';

// Keep the user's projects, profile, shell associations and clipboard out of runtime tests.
if (process.versions.electron && process.type === 'browser') process.nextTick(() => {
  const {app} = require('electron');
  const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'qlabel-retest-'));
  app.setPath('documents', temp);
  app.setPath('desktop', temp);
  app.setPath('userData', temp);
  app.setPath('sessionData', temp);
  const {clipboard}=require('electron'), buffers=new Map();
  clipboard.writeBuffer=(k,v)=>buffers.set(k,Buffer.from(v));
  clipboard.readBuffer=k=>buffers.get(k)||Buffer.alloc(0);
  clipboard.writeText=v=>buffers.set('text',v);
  clipboard.readText=()=>buffers.get('text')||'';
  clipboard.writeImage=v=>buffers.set('image',v);
  setTimeout(()=>{console.error('Timeout after 120s');app.exit(1)},120000).unref();
  app.setPath('appData', temp);
  require(path.join(__dirname, '../../gui/startup-association')).startRegistration = () => null;
  app.on('browser-window-created', (_, win) => {
    win.setOpacity(0);
    win.show = () => win.showInactive();
    win.webContents.setBackgroundThrottling(false);
  });
});

