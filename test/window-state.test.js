'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { settingsPatchForWindow, shouldRestoreFullScreen, shouldRestoreMaximized } = require('../lib/window-state');

test('settingsPatchForWindow stores bounds only for normal windowed mode', () => {
  const win = {
    isFullScreen: () => false,
    isMaximized: () => false,
    getBounds: () => ({ x: 40, y: 30, width: 1280, height: 800 }),
  };
  assert.deepEqual(settingsPatchForWindow(win), {
    windowFullScreen: false,
    windowMaximized: false,
    windowBounds: { x: 40, y: 30, width: 1280, height: 800 },
  });
});

test('settingsPatchForWindow records maximized without overwriting bounds', () => {
  const win = {
    isFullScreen: () => false,
    isMaximized: () => true,
    getBounds: () => ({ x: 0, y: 0, width: 1920, height: 1080 }),
  };
  assert.deepEqual(settingsPatchForWindow(win), {
    windowFullScreen: false,
    windowMaximized: true,
  });
});

test('settingsPatchForWindow records fullscreen separately from maximized', () => {
  const win = {
    isFullScreen: () => true,
    isMaximized: () => true,
    getBounds: () => ({ x: 0, y: 0, width: 1920, height: 1080 }),
  };
  assert.deepEqual(settingsPatchForWindow(win), {
    windowFullScreen: true,
    windowMaximized: false,
  });
  assert.equal(shouldRestoreFullScreen({ windowFullScreen: true }), true);
  assert.equal(shouldRestoreMaximized({ windowMaximized: true, windowFullScreen: true }), false);
  assert.equal(shouldRestoreMaximized({ windowMaximized: true }), true);
});
