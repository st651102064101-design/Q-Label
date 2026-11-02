'use strict';
(function (root) {
  const data = root.QLabelIndustryBatchData || require('./library-industry-batches-data');
  function fileName(item) {
    const named = item?.btw_file_name || item?.relative_path || item?.resolved_path || item?.path || '';
    return String(named).split(/[\\/]/).pop();
  }
  function blockers(item) {
    const row = data.measured[fileName(item)];
    if (!row || row.admitted) return [];
    return row.slice();
  }
  function summarize(items, statusOf = () => 'preview-only') {
    const counts = { editable: 0, preview: 0, barcode: 0, text: 0, multiColumn: 0, other: 0, unmeasured: 0, admittedName: 0 };
    for (const item of items || []) {
      if (statusOf(item) === 'editable') { counts.editable++; continue; }
      counts.preview++;
      const row = data.measured[fileName(item)];
      if (!row) { counts.unmeasured++; continue; }
      if (row.admitted) { counts.admittedName++; continue; }
      if (row.includes('barcode')) counts.barcode++;
      if (row.includes('text')) counts.text++;
      if (row.includes('multi-column')) counts.multiColumn++;
      if (row.includes('other')) counts.other++;
    }
    return counts;
  }
  function sentence(industries, counts) {
    const title = industries.join(' + ');
    let text = `${title} batch: ${counts.editable} editable, ${counts.preview} preview-only. Measured blockers: barcode ${counts.barcode}, text ${counts.text}, multi-column ${counts.multiColumn}, other ${counts.other}. Not in the measured export: ${counts.unmeasured}.`;
    if (counts.admittedName) text += ` ${counts.admittedName} preview card keeps an admitted filename and stays preview-only until its own file hash matches.`;
    return text;
  }
  const api = { fileName, blockers, summarize, sentence, measured: data.measured };
  root.QLabelIndustryBatches = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
