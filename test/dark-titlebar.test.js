'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('theme changes update the native title bar using a restricted bridge',()=>{
 const main=fs.readFileSync(require.resolve('../gui/main'),'utf8'),preload=fs.readFileSync(require.resolve('../gui/preload'),'utf8'),renderer=fs.readFileSync(require.resolve('../gui/renderer'),'utf8');
 assert.match(preload,/setTitleBarTheme:.*titlebar-theme/);assert.match(renderer,/setTitleBarTheme\?\.\(t/);assert.match(main,/ipcMain\.on\('titlebar-theme'/);assert.match(main,/event\.sender!==mainWindow\.webContents/);assert.match(main,/setTitleBarOverlay/);
});
