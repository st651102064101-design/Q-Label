'use strict';
(function (root) {
  // Identities whose BTW bytes match a bundled verified native package.
  // Cloud copies are preview-only until their own file hash is verified.
  const EDITABLE = [{
    sha256: '4c4afa8060191968c5d34f06865a029c4f53c25164e14b094e368040be18b783',
    name: 'A4A Label',
    objectCount: 4,
    catalogIds: ['local:c:\\programdata\\seagull\\printstation\\wwwroot\\templates\\military\\mil-std-130\\a4a label.btw'],
    paths: ['c:\\programdata\\seagull\\printstation\\wwwroot\\templates\\military\\mil-std-130\\a4a label.btw']
  }];
  function norm(value) {
    return String(value || '').replace(/\//g, '\\').trim().toLowerCase();
  }
  function match(item) {
    if (!item || typeof item !== 'object') return null;
    const id = norm(item.id);
    const paths = [item.relative_path, item.resolved_path, item.path].map(norm).filter(Boolean);
    return EDITABLE.find(entry =>
      entry.catalogIds.some(catalogId => norm(catalogId) === id)
      || entry.paths.some(path => paths.includes(path))
    ) || null;
  }
  function status(item) {
    return match(item) ? 'editable' : 'preview-only';
  }
  function summary(item) {
    const entry = match(item);
    if (!entry) return { status: 'preview-only', label: 'Preview only' };
    return { status: 'editable', label: 'Editable objects', objectCount: entry.objectCount, name: entry.name, sha256: entry.sha256 };
  }
  const api = { status, summary, match, entries: () => EDITABLE.map(entry => ({ ...entry })) };
  root.QLabelLibraryEditability = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
