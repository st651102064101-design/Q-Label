'use strict';

const WINDOW_STATE_KEYS = ['windowMaximized', 'windowFullScreen', 'windowBounds'];

/** @typedef {{ x?: number, y?: number, width?: number, height?: number }} WindowBounds */

/**
 * Build the settings.json patch for the current BrowserWindow geometry.
 * @param {{ isFullScreen: () => boolean, isMaximized: () => boolean, getBounds: () => WindowBounds }} win
 */
function settingsPatchForWindow(win) {
  if (!win) return {};
  const windowFullScreen = win.isFullScreen();
  const windowMaximized = !windowFullScreen && win.isMaximized();
  const patch = { windowFullScreen, windowMaximized };
  if (!windowFullScreen && !windowMaximized) patch.windowBounds = win.getBounds();
  return patch;
}

/**
 * @param {Record<string, unknown>|null|undefined} settings
 */
function shouldRestoreFullScreen(settings) {
  return !!settings?.windowFullScreen;
}

/**
 * @param {Record<string, unknown>|null|undefined} settings
 */
function shouldRestoreMaximized(settings) {
  return !!settings?.windowMaximized && !settings?.windowFullScreen;
}

/**
 * Renderer saves merge many preferences at shutdown; keep window geometry owned by the main process.
 * @param {Record<string, unknown>} current
 * @param {Record<string, unknown>} patch
 */
function applyWindowStateToMergedSettings(current, patch) {
  const fromMain = patch.__windowStateFromMain === true;
  for (const key of WINDOW_STATE_KEYS) {
    if (fromMain && Object.hasOwn(patch, key)) continue;
    if (current[key] !== undefined) patch[key] = current[key];
  }
  delete patch.__windowStateFromMain;
  return patch;
}

module.exports = {
  WINDOW_STATE_KEYS,
  settingsPatchForWindow,
  shouldRestoreFullScreen,
  shouldRestoreMaximized,
  applyWindowStateToMergedSettings,
};
