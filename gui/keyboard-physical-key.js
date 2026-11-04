(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.KeyboardPhysicalKey = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function physicalLetter(event) {
    const code = String(event?.code || '');
    if (/^Key([A-Z])$/.test(code)) return code.slice(3).toLowerCase();
    return null;
  }

  function physicalKeyUpper(event) {
    const code = String(event?.code || '');
    const keyMatch = code.match(/^Key([A-Z])$/);
    if (keyMatch) return keyMatch[1];
    const digitMatch = code.match(/^Digit([0-9])$/);
    if (digitMatch) return digitMatch[1];
    const key = String(event?.key || '');
    if (key.length === 1) return key.toUpperCase();
    return '';
  }

  /** Ctrl/Cmd shortcuts and letter tools — IME layout does not change event.code. */
  function shortcutKey(event) {
    const letter = physicalLetter(event);
    if (letter) return letter;
    const code = String(event?.code || '');
    const digit = code.match(/^Digit([0-9])$/);
    if (digit) return digit[1];
    const key = String(event?.key || '');
    if (key.length === 1) return key.toLowerCase();
    return key.toLowerCase();
  }

  function matchesPhysicalLetter(event, letter) {
    if (!letter || letter.length !== 1) return false;
    const expected = letter.toLowerCase();
    const physical = physicalLetter(event);
    if (physical) return physical === expected;
    const key = String(event?.key || '');
    return key.length === 1 && key.toLowerCase() === expected;
  }

  return {
    physicalLetter,
    physicalKeyUpper,
    shortcutKey,
    matchesPhysicalLetter,
    normalizeKey: shortcutKey,
  };
});
