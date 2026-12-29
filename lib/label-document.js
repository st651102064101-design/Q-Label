'use strict';

const LABEL_DOCUMENT_EXTENSION = 'qlabel';

const LABEL_DOCUMENT_FILTER = {
  name: 'Q LABEL documents',
  extensions: [LABEL_DOCUMENT_EXTENSION],
};

function isLabelDocumentSave(options = {}) {
  if (options.documentKind === 'label') return true;
  const name = String(options.defaultName || '');
  return /\.qlabel$/i.test(name);
}

function labelDocumentOpenDialogOptions({ defaultPath } = {}) {
  return {
    defaultPath: defaultPath || '',
    properties: ['openFile'],
    filters: [
      LABEL_DOCUMENT_FILTER,
      { name: 'Verified local label imports', extensions: ['btw'] },
      { name: 'JSON documents', extensions: ['json'] },
      { name: 'All files', extensions: ['*'] },
    ],
  };
}

function labelDocumentSaveDialogOptions({ defaultName } = {}) {
  const ext = `.${LABEL_DOCUMENT_EXTENSION}`;
  let defaultPath = defaultName || `label${ext}`;
  if (!/\.(qlabel|json)$/i.test(defaultPath)) defaultPath += ext;
  return {
    defaultPath,
    filters: [
      LABEL_DOCUMENT_FILTER,
      { name: 'JSON documents', extensions: ['json'] },
      { name: 'All files', extensions: ['*'] },
    ],
  };
}

function normalizeSavedLabelDocumentPath(filePath) {
  const p = String(filePath || '');
  if (!p) return p;
  if (!/\.(qlabel|json)$/i.test(p)) return `${p}.${LABEL_DOCUMENT_EXTENSION}`;
  return p;
}

// Word-style suggestion: when the default file already exists, offer "name (1).qlabel", "name (2).qlabel", ...
function uniqueLabelDocumentDefaultPath(defaultPath, exists = () => false) {
  const p = String(defaultPath || '');
  const m = p.match(/^(.*)\.(qlabel|json)$/i);
  if (!m || !exists(p)) return p;
  for (let n = 1; ; n++) {
    const candidate = `${m[1]} (${n}).${m[2]}`;
    if (!exists(candidate)) return candidate;
  }
}

function basenameWithoutLabelExtension(filePath) {
  const base = String(filePath || '').split(/[\\/]/).pop() || '';
  return base.replace(/\.(json|qlabel)$/i, '');
}

module.exports = {
  LABEL_DOCUMENT_EXTENSION,
  LABEL_DOCUMENT_FILTER,
  isLabelDocumentSave,
  labelDocumentOpenDialogOptions,
  labelDocumentSaveDialogOptions,
  normalizeSavedLabelDocumentPath,
  uniqueLabelDocumentDefaultPath,
  basenameWithoutLabelExtension,
};
