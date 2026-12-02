'use strict';
(function (root) {
  // A library item is editable when it is one of Q-Label's own templates: its objects are Q-Label objects.
  function status(item) {
    return item?.source === 'qlabel' ? 'editable' : 'preview-only';
  }
  function summary(item) {
    return status(item) === 'editable' ? { status: 'editable', label: 'Editable objects' } : { status: 'preview-only', label: 'Preview only' };
  }
  const api = { status, summary, isEditable: item => status(item) === 'editable' };
  root.QLabelLibraryEditability = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
