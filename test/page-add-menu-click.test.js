'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../gui/template-pages.js'), 'utf8');

// Hovering the caret opens the page menu, so the click that follows must not close it again.
test('clicking the add-page caret after hover keeps its menu open', () => {
  const code = source.match(/addMenuButton\.onclick=[^\n]*?;(?=collapseHide\.onclick)/);
  assert.ok(code, 'caret click handler');
  const menu = { hidden: true }, addMenuButton = {};
  vm.runInNewContext(code[0], { menu, addMenuButton, showAddMenu: () => { menu.hidden = false; }, closeMenu: () => { menu.hidden = true; } });
  menu.hidden = false; // opened by hover
  for (const click of [1, 2, 3]) {
    addMenuButton.onclick({});
    assert.equal(menu.hidden, false, 'click ' + click);
  }
});

test('pressing on the caret icon does not count as pressing outside the menu', () => {
  const line = source.split('\n').find(text => text.includes("document.addEventListener('pointerdown'"));
  assert.ok(line);
  const icon = {}, outside = {}, addMenuButton = { contains: node => node === addMenuButton || node === icon };
  let handler, closed = 0;
  vm.runInNewContext(line, { document: { addEventListener: (_type, fn) => { handler = fn; } }, menu: { contains: () => false }, collapseHide: { contains: () => false }, addMenuButton, closeMenu: () => closed++ });
  handler({ target: icon });
  handler({ target: addMenuButton });
  assert.equal(closed, 0);
  handler({ target: outside });
  assert.equal(closed, 1);
});
