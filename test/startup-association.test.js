'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
test('file association registration starts in a worker without waiting for completion',()=>{
 const {startRegistration}=require('../gui/startup-association');let received;
 class FakeWorker extends EventEmitter{constructor(path,options){super();received={path,options};}unref(){this.unreferenced=true;}}
 const errors=[],worker=startRegistration({appPath:'Q-Label.exe',appDir:'source'}, {Worker:FakeWorker,warn:message=>errors.push(message)});
 assert.equal(received.options.workerData.appPath,'Q-Label.exe');assert.equal(worker.unreferenced,true);assert.deepEqual(errors,[]);
 worker.emit('message',{ok:false,error:'registration failed'});assert.match(errors[0],/registration failed/);
});
test('application creates its window before starting file association registration',()=>{
 const source=require('node:fs').readFileSync(require.resolve('../gui/main'),'utf8');
 const start=source.indexOf('app.whenReady().then(() => {');const body=source.slice(start,source.indexOf("app.on('activate'",start));
 assert.ok(body.indexOf('createWindow();')>=0);assert.ok(body.indexOf('createWindow();')<body.indexOf('startRegistration('));
 assert.doesNotMatch(body,/registerWindowsFileAssociations\(/);
});
