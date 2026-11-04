'use strict';

const brand = require('../lib/application-brand');

const {
  APP_NAME,
  APP_ID,
  DOCUMENT_ICON_FALLBACKS,
  APP_ICON_FILES,
  isRuntimeFallbackTitle,
  applicationUserModelId,
} = brand;

function applicationIconPath({ packaged, resourcesPath, sourceRoot }) {
  const path = require('node:path');
  const fs = require('node:fs');
  if (!packaged) return path.join(sourceRoot, 'build', 'icon.png');
  for (const name of APP_ICON_FILES) {
    const candidate = path.join(resourcesPath, name);
    if (fs.existsSync(candidate)) return candidate;
  }
  if (process.platform === 'win32' && process.execPath && !brand.isBlockedAssociationExecutable(process.execPath)) {
    return process.execPath;
  }
  return path.join(sourceRoot, 'build', 'icon.png');
}

function isDocumentTypeIconPath(iconPath) {
  const base = String(iconPath || '').split(',')[0].trim().toLowerCase();
  if (!base) return false;
  return /qlabel-(document|project|worddoc|file-v\d+)\.ico$/i.test(base.replace(/\\/g, '/'));
}

function desktopShortcutIconPath({ packaged, resourcesPath, sourceRoot, execPath }) {
  const icon = applicationIconPath({ packaged, resourcesPath, sourceRoot });
  if (icon && !isDocumentTypeIconPath(icon)) return icon;
  if (process.platform === 'win32' && execPath && !brand.isBlockedAssociationExecutable(execPath)) return execPath;
  return icon;
}

function documentIconPath({ packaged, resourcesPath, sourceRoot }) {
  const path = require('node:path');
  const fs = require('node:fs');
  const roots = packaged
    ? DOCUMENT_ICON_FALLBACKS.map((name) => path.join(resourcesPath, name))
    : DOCUMENT_ICON_FALLBACKS.map((name) => path.join(sourceRoot, 'build', name));
  for (const candidate of roots) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  return null;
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

function configureApplicationIdentity(app, { packaged = false, displayVersion = '' } = {}) {
  if (!app) return;
  app.setName(APP_NAME);
  if (typeof app.setAboutPanelOptions === 'function') {
    app.setAboutPanelOptions({
      applicationName: APP_NAME,
      applicationVersion: displayVersion ? String(displayVersion) : undefined,
    });
  }
  if (process.platform === 'win32') {
    process.title = APP_NAME;
    app.setAppUserModelId(applicationUserModelId({ packaged }));
  }
}

function installMainProcessBranding(app, options = {}) {
  configureApplicationIdentity(app, options);
}

function pinBrowserWindowTitle(win, title) {
  if (!win || (typeof win.isDestroyed === 'function' && win.isDestroyed())) return;
  const defaultTitle = () => String((typeof title === 'function' ? title() : title) || applicationWindowTitle('')).trim() || APP_NAME;
  const setSafeTitle = (next) => {
    if (typeof win.isDestroyed === 'function' && win.isDestroyed()) return;
    win.setTitle(next);
  };
  setSafeTitle(defaultTitle());
  const onPageTitleUpdated = (event, pageTitle) => {
    if (typeof win.isDestroyed === 'function' && win.isDestroyed()) return;
    if (isDocumentWindowTitle(pageTitle)) {
      setSafeTitle(pageTitle);
      return;
    }
    if (isBrandedWindowTitle(pageTitle)) {
      setSafeTitle(pageTitle);
      return;
    }
    if (isRuntimeFallbackTitle(pageTitle)) {
      event.preventDefault();
      setSafeTitle(defaultTitle());
      return;
    }
    event.preventDefault();
    setSafeTitle(defaultTitle());
  };
  win.on('page-title-updated', onPageTitleUpdated);
  win.once?.('closed', () => win.removeListener?.('page-title-updated', onPageTitleUpdated));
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

function registerWindowsFileAssociations(options = {}) {
  if (process.platform !== 'win32') return { ok: true, skipped: true, reason: 'not-windows' };
  const association = require('../lib/windows-qlabel-association');
  return association.registerWindowsQlabelDocumentType({
    appName: APP_NAME,
    ...options,
  });
}

module.exports = {
  ...brand,
  applicationIconPath,
  desktopShortcutIconPath,
  isDocumentTypeIconPath,
  documentIconPath,
  normalizeDisplayVersion,
  applicationWindowTitle,
  documentWindowTitle,
  isBrandedWindowTitle,
  isDocumentWindowTitle,
  isFallbackProcessTitle: isRuntimeFallbackTitle,
  configureApplicationIdentity,
  installMainProcessBranding,
  registerWindowsFileAssociations,
  pinBrowserWindowTitle,
  applyWindowTitle,
};
