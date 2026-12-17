'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

test('number spinner hold repeats stepUp while pointer is down on the spinner', () => {
  const dom = new JSDOM(
    `<body><input type="number" id="size" min="1" max="100" step="0.1" value="12" style="width:80px"></body>`,
    { runScripts: 'outside-only', pretendToBeVisual: true }
  );
  const { window } = dom;
  window.eval(fs.readFileSync(require.resolve('../gui/number-spinner-hold.js'), 'utf8'));
  const input = window.document.getElementById('size');
  Object.defineProperty(input, 'offsetWidth', { configurable: true, value: 80 });
  Object.defineProperty(input, 'clientWidth', { configurable: true, value: 62 });
  input.getBoundingClientRect = () => ({ left: 100, top: 50, width: 80, height: 30, right: 180, bottom: 80 });
  const inputs = [];
  input.addEventListener('input', () => inputs.push(Number(input.value)));
  const down = new window.PointerEvent('pointerdown', {
    bubbles: true,
    button: 0,
    pointerId: 1,
    pointerType: 'mouse',
    clientX: 175,
    clientY: 55
  });
  input.dispatchEvent(down);
  assert.equal(Number(input.value), 12.1);
  return new Promise((resolve, reject) => {
    window.setTimeout(() => {
      try {
        assert.ok(inputs.length >= 2, 'held spinner should repeat input events');
        input.dispatchEvent(new window.PointerEvent('pointerup', { bubbles: true, button: 0, pointerId: 1 }));
        dom.window.close();
        resolve();
      } catch (error) {
        dom.window.close();
        reject(error);
      }
    }, 500);
  });
});

test('a box with its own spin buttons is left alone: a click places the caret and Up steps once', () => {
  // Object Properties X/Y/W/H hide the browser arrows and draw their own buttons and Up/Down keys.
  const dom = new JSDOM(
    `<body><span class="op-position-spin"><input type="number" id="x" step="any" value="34.3" style="width:37px"></span></body>`,
    { runScripts: 'outside-only', pretendToBeVisual: true }
  );
  const { window } = dom;
  try {
    const input = window.document.getElementById('x');
    input.addEventListener('keydown', event => {
      if (event.key !== 'ArrowUp') return;
      event.preventDefault();
      input.value = String(Number((Number(input.value) + 0.1).toFixed(8)));
    });
    window.eval(fs.readFileSync(require.resolve('../gui/number-spinner-hold.js'), 'utf8'));
    input.getBoundingClientRect = () => ({ left: 100, top: 50, width: 37, height: 31, right: 137, bottom: 81 });
    const middle = { bubbles: true, cancelable: true, button: 0, clientX: 118, clientY: 58 };
    const mouse = new window.MouseEvent('mousedown', middle);
    input.dispatchEvent(mouse);
    assert.equal(mouse.defaultPrevented, false, 'the caret can be placed anywhere in the box');
    input.dispatchEvent(new window.PointerEvent('pointerdown', { ...middle, pointerId: 1, pointerType: 'mouse' }));
    input.dispatchEvent(new window.PointerEvent('pointerdown', { ...middle, clientX: 134, pointerId: 1, pointerType: 'mouse' }));
    assert.equal(input.value, '34.3', 'clicking the box does not change the value');
    input.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
    assert.equal(input.value, '34.4', 'Up steps once, by the box itself');
  } finally {
    dom.window.close();
  }
});
