'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const PictureScannerCamera=require('../gui/picture-scanner-camera.js');

test('Picture menu exposes a working scanner/camera entry',()=>{
  const source=fs.readFileSync(path.join(__dirname,'../gui/tool-menus.js'),'utf8');
  assert.match(source,/item\('Insert from Scanner or Camera…','scanner'\)/,'scanner entry is enabled in the picture menu');
  assert.match(source,/scanner:async\(\)=>/,'picture menu opens the scanner/camera flow');
  assert.match(source,/PictureScannerCamera\.open/,'scanner action invokes PictureScannerCamera');
  assert.match(fs.readFileSync(path.join(__dirname,'../gui/picture-scanner-camera.js'),'utf8'),/Scanner and Camera Setup/,'setup dialog matches BarTender title');
});

test('device setup visibility follows saved preferences',()=>{
  assert.equal(PictureScannerCamera.shouldShowDeviceSetup({alwaysUse:true,deviceId:''}),true);
  assert.equal(PictureScannerCamera.shouldShowDeviceSetup({alwaysUse:true,deviceId:'cam-1'}),false);
  assert.equal(PictureScannerCamera.shouldShowDeviceSetup({alwaysUse:false,deviceId:'cam-1'}),true);
  const devices=[{deviceId:'a',label:'A'},{deviceId:'b',label:'B'}];
  assert.equal(PictureScannerCamera.pickDefaultDevice(devices,{deviceId:'b',deviceLabel:'B'}).deviceId,'b');
  assert.equal(PictureScannerCamera.pickDefaultDevice(devices,{deviceId:'missing',deviceLabel:'B'}).deviceId,'b');
});
