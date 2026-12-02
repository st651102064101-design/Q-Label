'use strict';
// Sticker size ruler: a top scale (width) and a left scale (height) drawn as ordinary Q-Label objects,
// so the label prints at actual size and the last mark at the sticker edge gives its width and height.
// Used by scripts/generate-own-template-library.js (library cards) and by the New Label wizard, which
// rebuilds the scales for the size chosen there.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.StickerRuler = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const TICK_MM = 0.2;
  const UNITS = {
    mm: { mmPerUnit: 1, suffix: 'mm', name: 'millimetres' },
    in: { mmPerUnit: 25.4, suffix: 'in', name: 'inches' },
  };

  // Marks for one scale of `lengthMm`: each has its position in mm, a tick length and an optional label.
  function marks(lengthMm, unit) {
    const out = [];
    if (unit === 'in') {
      const sixteenth = 25.4 / 16;
      const count = Math.floor(lengthMm / sixteenth + 1e-9);
      for (let i = 0; i <= count; i++) {
        const at = i * sixteenth, whole = i % 16 === 0, half = i % 8 === 0, quarter = i % 4 === 0;
        const len = whole ? 5 : half ? 3.6 : quarter ? 2.6 : i % 2 === 0 ? 1.8 : 1.2;
        out.push({ at, len, label: half && i > 0 ? String(i / 16) : null });
      }
      return out;
    }
    const count = Math.floor(lengthMm + 1e-9);
    for (let i = 0; i <= count; i++) {
      const len = i % 10 === 0 ? 5 : i % 5 === 0 ? 3.4 : 1.8;
      out.push({ at: i, len, label: i > 0 && i % 10 === 0 ? String(i) : null });
    }
    return out;
  }

  const round = value => Math.round(value * 10000) / 10000;

  /**
   * Builds the ruler objects for a label of widthMm x heightMm in 'mm' or 'in'.
   * Every object stays inside the label; names follow the object type with independent counters.
   */
  function build(widthMm, heightMm, unit = 'mm') {
    const W = Number(widthMm), H = Number(heightMm);
    if (!(W >= 10 && H >= 10)) throw Error('The ruler needs a label of at least 10 x 10 mm.');
    if (!UNITS[unit]) throw Error('Ruler unit must be mm or in.');
    const counters = { box: 0, text: 0 };
    const nameFor = kind => `${kind === 'box' ? 'Box' : 'Text'} ${++counters[kind]}`;
    const tick = (x, y, w, h) => ({ type: 'box', name: nameFor('box'), x_mm: round(x), y_mm: round(y), width_mm: round(w), height_mm: round(h), thickness_mm: 0.1, fill_color: '#000000', stroke_color: '#000000' });
    const text = (x, y, w, h, value, o = {}) => ({ type: 'text', name: nameFor('text'), x_mm: round(x), y_mm: round(y), width_mm: round(w), height_mm: round(h), text: value, font_family: 'Arial', font_size_pt: o.pt ?? 7, bold: !!o.bold, text_align: o.align || 'left', text_wrap: o.wrap === true, text_auto_fit: false, text_box_width_mm: round(w), text_box_height_mm: round(h) });
    const place = (at, length) => Math.min(Math.max(0, at - TICK_MM / 2), length - TICK_MM);
    const elements = [];
    // Top scale: width. Marks hang from the top edge; labels sit under the longest marks.
    for (const mark of marks(W, unit)) {
      const x = place(mark.at, W);
      elements.push(tick(x, 0, TICK_MM, Math.min(mark.len, H)));
      if (mark.label && mark.at + 4 <= W && H >= 14) elements.push(text(Math.max(0, mark.at - 4), 5.4, 8, 3, mark.label, { align: 'center' }));
    }
    // Left scale: height. Marks start at the left edge; labels sit to the right of the longest marks.
    for (const mark of marks(H, unit)) {
      if (mark.at < 7) continue; // the corner belongs to the top scale
      const y = place(mark.at, H);
      elements.push(tick(0, y, Math.min(mark.len, W), TICK_MM));
      if (mark.label && mark.at + 1.6 <= H && W >= 20) elements.push(text(5.6, Math.max(0, mark.at - 1.5), 8, 3, mark.label));
    }
    const u = UNITS[unit];
    if (W >= 40 && H >= 30) {
      elements.push(text(14, 11, Math.min(W - 18, 70), 4, `STICKER RULER (${u.suffix})`, { pt: 9, bold: true }));
      elements.push(text(14, 16, Math.min(W - 18, 70), 11, `Width: top scale at the right edge of the sticker.\nHeight: left scale at the bottom edge.\nPrinted at actual size in ${u.name}.`, { pt: 6.5, wrap: true }));
    } else {
      { const x = Math.max(0, Math.min(10, W - 8)); elements.push(text(x, Math.min(9, H - 3), Math.min(8, W - x), 3, u.suffix, { pt: 7, bold: true })); }
    }
    return elements;
  }

  return { build, marks, UNITS, TICK_MM };
});
