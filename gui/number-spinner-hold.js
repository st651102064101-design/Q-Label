(function () {
  'use strict';

  function spinnerInset(input) {
    const chrome = input.offsetWidth - input.clientWidth;
    return Math.max(16, chrome > 0 ? chrome : 18);
  }

  // step="any" makes stepUp()/stepDown() throw, so move by one step of the typed precision and respect min/max.
  function stepBy(input, direction) {
    try {
      if (direction > 0) input.stepUp(); else input.stepDown();
      return;
    } catch (_error) {}
    const min = input.min !== '' ? Number(input.min) : -Infinity;
    const max = input.max !== '' ? Number(input.max) : Infinity;
    // A box starts with one decimal (0.0, step 0.1). Whatever decimals the user types are kept: 0.127 moves by 0.001, 0.0000 by 0.0001.
    const typed = /\.(\d+)/.exec(String(input.value));
    const places = Math.min(6, Math.max(1, typed ? typed[1].length : 1));
    const next = Math.min(max, Math.max(min, (parseFloat(input.value) || 0) + direction * Math.pow(10, -places)));
    input.value = next.toFixed(places);
  }

  function bind(input) {
    if (!(input instanceof HTMLInputElement) || input.type !== 'number' || input.dataset.spinnerHoldBound === 'true') {
      return;
    }
    input.dataset.spinnerHoldBound = 'true';
    // Keyboard Up/Down goes through the same step, so the browser's own step (1 for step="any") never applies.
    // The browser also steps the box on mousedown in the arrow area (by 1 when step="any"). Stop that, so only the step above applies.
    input.addEventListener('mousedown', event => {
      if (event.button !== 0) return;
      const rect = input.getBoundingClientRect();
      if (event.clientX >= rect.right - spinnerInset(input)) event.preventDefault();
    });
    input.addEventListener('keydown', event => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      stepBy(input, event.key === 'ArrowUp' ? 1 : -1);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    input.addEventListener('pointerdown', event => {
      if (event.button !== 0 || event.pointerType === 'touch') return;
      const rect = input.getBoundingClientRect();
      const inset = spinnerInset(input);
      if (event.clientX < rect.right - inset) return;
      event.preventDefault();
      // preventDefault also stops the box taking focus, so do it here: focus is what other parts of the page react to.
      if (document.activeElement !== input) input.focus({ preventScroll: true });
      const stepUp = event.clientY < rect.top + rect.height / 2;
      const tick = () => {
        stepBy(input, stepUp ? 1 : -1);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      };
      tick();
      let delay = 360;
      let timer = null;
      let active = true;
      const repeat = () => {
        if (!active) return;
        tick();
        delay = Math.max(40, Math.round(delay * 0.86));
        timer = setTimeout(repeat, delay);
      };
      timer = setTimeout(repeat, delay);
      const stop = () => {
        if (!active) return;
        active = false;
        clearTimeout(timer);
        input.dispatchEvent(new Event('change', { bubbles: true }));
        input.removeEventListener('pointerup', stop);
        input.removeEventListener('pointercancel', stop);
        document.removeEventListener('pointerup', stop);
        document.removeEventListener('pointercancel', stop);
      };
      input.addEventListener('pointerup', stop);
      input.addEventListener('pointercancel', stop);
      document.addEventListener('pointerup', stop);
      document.addEventListener('pointercancel', stop);
    });
  }

  function scan(root = document) {
    if (root.matches?.('input[type=number]')) bind(root);
    root.querySelectorAll?.('input[type=number]').forEach(bind);
  }

  scan();
  new MutationObserver(records =>
    records.forEach(record =>
      record.addedNodes.forEach(node => {
        if (node.nodeType === Node.ELEMENT_NODE) scan(node);
      })
    )
  ).observe(document.documentElement, { childList: true, subtree: true });

  window.NumberSpinnerHold = { bind, scan, spinnerInset };
})();
