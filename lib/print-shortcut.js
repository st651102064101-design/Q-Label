'use strict';

function isPrintShortcut(input) {
  if (!input || input.type !== 'keyDown' || input.isAutoRepeat) return false;
  if (!input.control && !input.meta) return false;
  return String(input.key || '').toLowerCase() === 'p' || input.code === 'KeyP';
}

// File > Print Preview. The physical key counts too, so a Thai keyboard layout works.
function isPrintPreviewShortcut(input) {
  if (!input || input.type !== 'keyDown' || input.isAutoRepeat || input.shift || input.alt) return false;
  if (!input.control && !input.meta) return false;
  return String(input.key || '').toLowerCase() === 'r' || input.code === 'KeyR';
}

module.exports = { isPrintShortcut, isPrintPreviewShortcut };
