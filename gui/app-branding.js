'use strict';

const APP_NAME = 'Q Label';
const APP_ID = 'com.qlabel.app';

function applicationIconPath({ packaged, resourcesPath, sourceRoot }) {
  const path = require('node:path');
  return packaged ? path.join(resourcesPath, 'qlabel-document.ico') : path.join(sourceRoot, 'build', 'icon.png');
}

function normalizeDisplayVersion(displayVersionLabel) {
  const raw = String(displayVersionLabel ?? '').trim().replace(/^v/i, '');
  if (!raw) return '';
  return /^\d+(?:\.\d{1,2})?$/.test(raw) ? Number(raw).toFixed(3) : raw;
}

function applicationWindowTitle(displayVersionLabel) {
  const version = normalizeDisplayVersion(displayVersionLabel);
  return version ? `${APP_NAME} (${version})` : APP_NAME;
}

function documentWindowTitle(documentName) {
  const name = String(documentName || '').trim().replace(/\.(json|qlabel)$/i, '');
  if (!name) return '';
  return `${name} - ${APP_NAME}`;
}

function isBrandedWindowTitle(pageTitle) {
  const normalized = String(pageTitle || '').trim().toLowerCase();
  if (!normalized) return false;
  if (normalized === APP_NAME.toLowerCase()) return true;
  return normalized.startsWith(`${APP_NAME.toLowerCase()} (`) && normalized.endsWith(')');
}

function isDocumentWindowTitle(pageTitle) {
  const normalized = String(pageTitle || '').trim();
  const suffix = ` - ${APP_NAME}`;
  return normalized.length > suffix.length && normalized.endsWith(suffix);
}

function configureApplicationIdentity(app, { packaged = false } = {}) {
  if (!app) return;
  app.setName(APP_NAME);
  if (process.platform === 'win32') {
    app.setAppUserModelId(packaged ? APP_ID : `${APP_ID}.dev`);
  }
}

function pinBrowserWindowTitle(win, title) {
  if (!win) return;
  const defaultTitle = () => String((typeof title === 'function' ? title() : title) || applicationWindowTitle('')).trim() || APP_NAME;
  win.setTitle(defaultTitle());
  win.on('page-title-updated', (event, pageTitle) => {
    if (isDocumentWindowTitle(pageTitle)) {
      win.setTitle(pageTitle);
      return;
    }
    if (isBrandedWindowTitle(pageTitle)) {
      win.setTitle(pageTitle);
      return;
    }
    event.preventDefault();
    win.setTitle(defaultTitle());
  });
}

function applyWindowTitle(win, pageTitle, fallbackTitle) {
  if (!win || win.isDestroyed()) return '';
  const normalized = String(pageTitle || '').trim();
  const next = isDocumentWindowTitle(normalized) || isBrandedWindowTitle(normalized)
    ? normalized
    : defaultTitleFromProvider(fallbackTitle);
  win.setTitle(next);
  return next;
}

function defaultTitleFromProvider(fallbackTitle) {
  return String((typeof fallbackTitle === 'function' ? fallbackTitle() : fallbackTitle) || applicationWindowTitle('')).trim() || APP_NAME;
}

if (typeof module !== 'undefined') {
  module.exports = {
    APP_NAME,
    APP_ID,
    applicationIconPath,
    normalizeDisplayVersion,
    applicationWindowTitle,
    documentWindowTitle,
    isBrandedWindowTitle,
    isDocumentWindowTitle,
    configureApplicationIdentity,
    pinBrowserWindowTitle,
    applyWindowTitle,
  };
}
