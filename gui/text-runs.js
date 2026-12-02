(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TextRuns = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  // Per-character formatting for text objects. An object keeps `text_runs`: [{start, end, ...style}] where start/end are
  // UTF-16 offsets into `text` (the same offsets a textarea reports) and a style key overrides the object's own value.
  // Rendering (SVG and printer raster) lives in preview.js; this module only edits the ranges.
  const BOOLEAN_KEYS = ['bold', 'italic', 'underline', 'strike', 'text_inverse'];
  const STYLE_KEYS = [...BOOLEAN_KEYS, 'font_family', 'font_size_pt', 'text_color', 'text_background'];

  const styleOf = run => { const out = {}; for (const key of STYLE_KEYS) if (Object.hasOwn(run, key) && run[key] !== undefined) out[key] = run[key]; return out; };
  const sameStyle = (a, b) => { const ka = Object.keys(styleOf(a)), kb = Object.keys(styleOf(b)); return ka.length === kb.length && ka.every(key => Object.hasOwn(b, key) && Object.is(a[key], b[key])); };

  // Sorted, clamped, no empty or style-less runs, neighbours with equal style merged.
  function normalize(runs, length = Infinity) {
    const clean = [];
    for (const run of Array.isArray(runs) ? runs : []) {
      const start = Math.max(0, Math.min(length, Math.floor(Number(run.start))));
      const end = Math.max(0, Math.min(length, Math.floor(Number(run.end))));
      if (!(end > start) || !Object.keys(styleOf(run)).length) continue;
      clean.push({ start, end, ...styleOf(run) });
    }
    clean.sort((a, b) => a.start - b.start);
    const merged = [];
    for (const run of clean) {
      const last = merged[merged.length - 1];
      if (last && last.end === run.start && sameStyle(last, run)) last.end = run.end;
      else merged.push({ ...run });
    }
    return merged;
  }

  // Style of the run covering one character (empty object when none does).
  function styleAt(runs, index) {
    const run = (runs || []).find(item => item.start <= index && index < item.end);
    return run ? styleOf(run) : {};
  }

  // Effective value of a style key for one character: the run's own value, else the object's.
  const valueAt = (runs, element, key, index) => { const own = styleAt(runs, index); return Object.hasOwn(own, key) ? own[key] : element?.[key]; };

  // True when every character in [start, end) has the (boolean) style on.
  function allHave(runs, element, key, start, end) {
    if (!(end > start)) return false;
    for (let index = start; index < end; index++) if (!valueAt(runs, element, key, index)) return false;
    return true;
  }

  // Applies a style patch to [start, end). A patch value of undefined removes that key from the range.
  function apply(runs, start, end, patch, length = Infinity) {
    start = Math.max(0, Math.floor(start)); end = Math.min(length, Math.floor(end));
    const current = normalize(runs, length);
    if (!(end > start)) return current;
    const out = [];
    const merge = base => { const next = { ...base }; for (const [key, value] of Object.entries(patch)) { if (value === undefined) delete next[key]; else next[key] = value; } return next; };
    let cursor = start;
    for (const run of current) {
      if (run.end <= start || run.start >= end) { out.push(run); continue; }
      if (run.start < start) out.push({ ...run, end: start });
      const from = Math.max(run.start, start), to = Math.min(run.end, end);
      if (from > cursor) out.push({ start: cursor, end: from, ...merge({}) });
      out.push({ ...merge(styleOf(run)), start: from, end: to });
      cursor = to;
      if (run.end > end) out.push({ ...run, start: end });
    }
    if (cursor < end) out.push({ start: cursor, end, ...merge({}) });
    return normalize(out, length);
  }

  // Keeps ranges attached to the same characters after the text changed from oldText to newText. Typing at the
  // end of a styled run, or inside one, continues that style.
  function adjustForEdit(runs, oldText, newText) {
    const before = String(oldText ?? ''), after = String(newText ?? '');
    if (!Array.isArray(runs) || !runs.length || before === after) return normalize(runs, after.length);
    let prefix = 0;
    const limit = Math.min(before.length, after.length);
    while (prefix < limit && before[prefix] === after[prefix]) prefix++;
    let suffix = 0;
    while (suffix < limit - prefix && before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) suffix++;
    const inserted = after.length - prefix - suffix, delta = after.length - before.length, tail = before.length - suffix;
    const mapStart = pos => pos < prefix ? pos : pos >= tail ? pos + delta : prefix + inserted;
    const mapEnd = pos => pos <= prefix ? (pos === prefix && inserted > 0 ? pos + inserted : pos) : pos >= tail ? pos + delta : prefix;
    return normalize(runs.map(run => ({ ...run, start: mapStart(run.start), end: mapEnd(run.end) })), after.length);
  }

  return { BOOLEAN_KEYS, STYLE_KEYS, normalize, styleAt, valueAt, allHave, apply, adjustForEdit };
});
