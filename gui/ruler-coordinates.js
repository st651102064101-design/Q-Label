(function (root) {
  'use strict';

  function savedRulerCoordinatesVisible(saved) {
    return saved?.showRulerCoordinates !== false;
  }

  function isRulerCoordinatesVisible() {
    return !root.document.body.classList.contains('ruler-coordinates-hidden');
  }

  function applyRulerCoordinates(visible, { persist = false } = {}) {
    const show = !!visible;
    root.document.body.classList.toggle('ruler-coordinates-hidden', !show);
    const toggle = root.document.getElementById('showRulerCoordinates');
    if (toggle) toggle.checked = show;
    const label = root.document.getElementById('showRulerCoordinatesLabel');
    if (label) {
      label.textContent = show
        ? 'Rulers with pointer numbers (e.g. 3.28 in)'
        : 'Rulers without pointer numbers';
    }
    root.updateRulerPointerMarkers?.();
    if (persist && root.zebra?.saveSettings) {
      void root.zebra.saveSettings({ showRulerCoordinates: show });
    }
    const doc = root.document;
    if (doc) {
      const EventCtor = doc.defaultView?.Event || root.Event;
      doc.dispatchEvent(new EventCtor('ruler-coordinates-changed'));
    }
    return show;
  }

  function toggleRulerCoordinates({ persist = true } = {}) {
    return applyRulerCoordinates(!isRulerCoordinatesVisible(), { persist });
  }

  const api = {
    savedRulerCoordinatesVisible,
    isRulerCoordinatesVisible,
    applyRulerCoordinates,
    toggleRulerCoordinates
  };
  if (typeof module !== 'undefined') module.exports = api;
  root.RulerCoordinates = api;
})(typeof window !== 'undefined' ? window : globalThis);
