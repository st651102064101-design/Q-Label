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
  // The page acts as in the focused window the user works in, but the window never takes the keyboard from the user's programs.
  // An unfocused page sends no blur event, so scripts that ran at the same time failed by taking the focus from each other.
  const script = process.argv.slice(1).find(arg => /\.c?js$/.test(arg) && fs.existsSync(arg));
  const source = script ? fs.readFileSync(script, 'utf8') : '';
  const ownDebugger = /\bdebugger\b/.test(source) && /\.attach\(/.test(source) && !/\.isAttached\(/.test(source);
  app.on('browser-window-created', (_, win) => {
    win.setOpacity(0);
    win.show = () => win.showInactive();
    const page = win.webContents;
    page.setBackgroundThrottling(false);
    if (ownDebugger) return;
    win.focus = () => {};
    page.focus = () => {};
    page.on('did-start-loading', () => {
      if (page.debugger.isAttached()) return;
      page.debugger.attach('1.3');
      page.debugger.sendCommand('Emulation.setFocusEmulationEnabled', {enabled: true}).catch(() => {});
    });
  });
});

