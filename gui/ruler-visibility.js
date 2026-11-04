(function (root) {
  'use strict';

  const RULER_BAND_GAP = 6;
  const HIDDEN_EDGE_INSET = 6;
  const HIDDEN_TOP_BAND_GAP = 4;
  const HIDDEN_CHEVRON_BAND = 48;

  function savedRulerVisible(saved) {
    if (typeof saved?.rulerVisible === 'boolean') return saved.rulerVisible;
    if (saved?.rulerMode === 'fixed') return true;
    if (saved?.rulerMode === 'auto-hide' || saved?.rulerMode === 'hidden') return false;
    return false;
  }

  function isRulerVisible() {
    return root.document.body.classList.contains('ruler-fixed');
  }

  function rulerThickness() {
    if (!isRulerVisible()) return 0;
    return Number(root.RulerLabels?.THICKNESS) || 20;
  }

  /** Horizontal inset for sidebar chevrons and similar controls beside the canvas edge. */
  function edgeClearance() {
    return isRulerVisible() ? rulerThickness() + RULER_BAND_GAP : HIDDEN_EDGE_INSET;
  }

  /** Vertical gap between preview frame top and navbar chevron band when rulers are hidden. */
  function topBandGap() {
    return isRulerVisible() ? RULER_BAND_GAP : HIDDEN_TOP_BAND_GAP;
  }

  /**
   * @param {{ top: number }} frameRect
   * @param {number} [rulerPointerTop]
   */
  function navbarChevronAnchorY(frameRect, rulerPointerTop = 0) {
    const top = Number(frameRect?.top) || 0;
    const buttonHalf = 14;
    if (!isRulerVisible()) return top + HIDDEN_TOP_BAND_GAP + buttonHalf;
    const pad = rulerThickness();
    const rulerTop = Number(rulerPointerTop) || 0;
    return top + rulerTop + pad + RULER_BAND_GAP + buttonHalf;
  }

  /**
   * @param {{ top: number, left: number, width: number, height: number }} frameRect
   * @param {number} [rulerPointerTop]
   */
  function navbarChevronZone(frameRect, rulerPointerTop = 0) {
    const top = Number(frameRect?.top) || 0;
    const left = Number(frameRect?.left) || 0;
    const width = Number(frameRect?.width) || 0;
    if (!isRulerVisible()) {
      const zoneTop = top + HIDDEN_TOP_BAND_GAP;
      return { zoneTop, zoneBottom: top + HIDDEN_CHEVRON_BAND, frameLeft: left, frameRight: left + width };
    }
    const pad = rulerThickness();
    const rulerTop = Number(rulerPointerTop) || 0;
    const zoneTop = top + rulerTop;
    const zoneBottom = zoneTop + pad + RULER_BAND_GAP + 28;
    return { zoneTop, zoneBottom, frameLeft: left, frameRight: left + width };
  }

  function applyRulerVisibility(visible, { persist = false } = {}) {
    const show = !!visible;
    root.document.body.classList.toggle('ruler-fixed', show);
    const ruler = root.document.getElementById('previewRuler');
    const yRuler = root.document.getElementById('previewLeftRuler');
    const display = show ? 'block' : 'none';
    if (ruler) ruler.style.display = display;
    if (yRuler) yRuler.style.display = display;
    if (show && typeof root.updatePreviewRuler === 'function') root.updatePreviewRuler();
    else if (typeof root.updateRulerPointerMarkers === 'function') root.updateRulerPointerMarkers();
    else if (typeof root.drawPreviewRuler === 'function') root.drawPreviewRuler();
    if (persist && root.zebra?.saveSettings) {
      void root.zebra.saveSettings({ rulerVisible: show, rulerMode: show ? 'fixed' : 'hidden' });
    }
    const doc = root.document;
    if (doc) {
      const EventCtor = doc.defaultView?.Event || root.Event;
      doc.dispatchEvent(new EventCtor('ruler-visibility-changed'));
    }
    return show;
  }

  function toggleRulerVisibility({ persist = true } = {}) {
    return applyRulerVisibility(!isRulerVisible(), { persist });
  }

  const api = {
    savedRulerVisible,
    isRulerVisible,
    applyRulerVisibility,
    toggleRulerVisibility,
    rulerThickness,
    edgeClearance,
    topBandGap,
    navbarChevronAnchorY,
    navbarChevronZone,
    RULER_BAND_GAP,
    HIDDEN_EDGE_INSET,
    HIDDEN_TOP_BAND_GAP,
    HIDDEN_CHEVRON_BAND,
  };
  if (typeof module !== 'undefined') module.exports = api;
  root.RulerVisibility = api;
})(typeof window !== 'undefined' ? window : globalThis);
