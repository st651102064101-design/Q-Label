(function () {
  'use strict';

  function spinnerInset(input) {
    const chrome = input.offsetWidth - input.clientWidth;
    return Math.max(16, chrome > 0 ? chrome : 18);
  }

  function bind(input) {
    if (!(input instanceof HTMLInputElement) || input.type !== 'number' || input.dataset.spinnerHoldBound === 'true') {
      return;
    }
    input.dataset.spinnerHoldBound = 'true';
    input.addEventListener('pointerdown', event => {
      if (event.button !== 0 || event.pointerType === 'touch') return;
      const rect = input.getBoundingClientRect();
      const inset = spinnerInset(input);
      if (event.clientX < rect.right - inset) return;
      event.preventDefault();
      const stepUp = event.clientY < rect.top + rect.height / 2;
      const tick = () => {
        if (stepUp) input.stepUp();
        else input.stepDown();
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
