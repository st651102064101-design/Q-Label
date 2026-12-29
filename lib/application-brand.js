'use strict';

/** Single source of truth for Q Label product identity (never Electron/Node branding). */
const APP_NAME = 'Q-Label';
const APP_ID = 'com.qlabel.app';
const DOCUMENT_EXTENSION = '.qlabel';
const DOCUMENT_PROG_ID = 'QLabel.LabelDocument';
const DOCUMENT_TYPE_LABEL = `${APP_NAME} document`;
// The design that the user chose: a page with a folded corner, a green square with a white Q and four green lines.
const DOCUMENT_ICON_FILE = 'qlabel-file-v1458.ico';
const DOCUMENT_SVG_FILE = 'qlabel-project.svg';
const APP_ICON_FILES = ['qlabel-app.ico', 'build/icon.ico'];
const DOCUMENT_ICON_FALLBACKS = [
  DOCUMENT_ICON_FILE,
  'qlabel-worddoc.ico',
  'qlabel-project.ico',
  'qlabel-document.ico',
];
const RUNTIME_FALLBACK_TITLES = Object.freeze(['electron', 'node', 'node.js']);
const BLOCKED_ASSOCIATION_EXECUTABLES = Object.freeze(['node.exe', 'nodejs.exe', 'electron.exe']);

function isRuntimeFallbackTitle(pageTitle) {
  const normalized = String(pageTitle || '').trim().toLowerCase();
  return RUNTIME_FALLBACK_TITLES.includes(normalized);
}

function isBlockedAssociationExecutable(exePath) {
  const base = require('node:path').basename(String(exePath || '')).toLowerCase();
  return BLOCKED_ASSOCIATION_EXECUTABLES.includes(base);
}

function applicationUserModelId({ packaged = false } = {}) {
  return packaged ? APP_ID : `${APP_ID}.dev`;
}

module.exports = {
  APP_NAME,
  APP_ID,
  DOCUMENT_EXTENSION,
  DOCUMENT_PROG_ID,
  DOCUMENT_TYPE_LABEL,
  DOCUMENT_ICON_FILE,
  DOCUMENT_SVG_FILE,
  APP_ICON_FILES,
  DOCUMENT_ICON_FALLBACKS,
  RUNTIME_FALLBACK_TITLES,
  BLOCKED_ASSOCIATION_EXECUTABLES,
  isRuntimeFallbackTitle,
  isBlockedAssociationExecutable,
  applicationUserModelId,
};
