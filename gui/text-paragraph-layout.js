(function () {
  'use strict';

  const ANCHOR_FRACTION = {
    TopLeft: [0, 0],
    TopCenter: [0.5, 0],
    TopRight: [1, 0],
    CenterLeft: [0, 0.5],
    Center: [0.5, 0.5],
    CenterRight: [1, 0.5],
    BottomLeft: [0, 1],
    BottomCenter: [0.5, 1],
    BottomRight: [1, 1],
  };

  function anchorFraction(referencePoint) {
    return ANCHOR_FRACTION[referencePoint] || ANCHOR_FRACTION.TopLeft;
  }

  function innerLabelWidthMm(label) {
    const w = Number(label?.width_mm) || 0;
    if (!(w > 0)) return 0;
    const m = label?.margin_mm || {};
    return Math.max(0.1, w - (Number(m.left) || 0) - (Number(m.right) || 0));
  }

  function minElementXMm(label) {
    const m = label?.margin_mm || {};
    return -(Number(m.left) || 0);
  }

  function topLeftFromElement(element, boxW, boxH) {
    const x = Number(element.x_mm) || 0;
    const y = Number(element.y_mm) || 0;
    if (!element.native_text_layout) return { x, y };
    const [fx, fy] = anchorFraction(element.native_text_layout.reference_point);
    return { x: x - boxW * fx, y: y - boxH * fy };
  }

  function elementFromTopLeft(element, topLeftX, topLeftY, boxW, boxH) {
    if (!element.native_text_layout) {
      return { x_mm: topLeftX, y_mm: topLeftY };
    }
    const [fx, fy] = anchorFraction(element.native_text_layout.reference_point);
    return { x_mm: topLeftX + boxW * fx, y_mm: topLeftY + boxH * fy };
  }

  function boxTopLeftForAlign(label, align, boxW) {
    const innerW = innerLabelWidthMm(label);
    const minX = minElementXMm(label);
    const w = Math.min(Math.max(0.1, boxW), innerW);
    if (align === 'right') return { topLeftX: minX + innerW - w, boxW: w };
    if (align === 'center') return { topLeftX: minX + (innerW - w) / 2, boxW: w };
    return { topLeftX: minX, boxW: w };
  }

  /** Snap the text box horizontally on the label; preserve vertical anchor. */
  function applyTextParagraphAlign(element, label, align, metrics = {}) {
    if (element?.type !== 'text' || !label) return element;
    const innerW = innerLabelWidthMm(label);
    if (!(innerW > 0)) return element;
    const a = align || element.text_align || 'left';
    let boxW = Number(metrics.boxWidth ?? element.text_box_width_mm);
    if (!(boxW > 0)) boxW = innerW;
    const boxH = Math.max(0.1, Number(metrics.boxHeight ?? element.text_box_height_mm ?? element.height_mm) || 4);
    const scaleX = Math.max(.05,Math.min(20,Number(element.text_scale_x)||1));
    const { topLeftX, boxW: renderedWidth } = boxTopLeftForAlign(label, a, boxW * scaleX);
    const clampedW = renderedWidth / scaleX;
    const current = topLeftFromElement(element, clampedW, boxH);
    const xy = elementFromTopLeft(element, topLeftX, current.y, clampedW, boxH);
    return { ...element, text_box_width_mm: clampedW, x_mm: xy.x_mm, y_mm: xy.y_mm };
  }

  const api = {
    applyTextParagraphAlign,
    innerLabelWidthMm,
    minElementXMm,
    topLeftFromElement,
    elementFromTopLeft,
    boxTopLeftForAlign,
    anchorFraction,
  };
  if (typeof window !== 'undefined') window.TextParagraphLayout = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
