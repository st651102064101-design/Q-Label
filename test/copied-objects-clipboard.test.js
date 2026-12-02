'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

// Copying objects must reach the system clipboard, so Ctrl+V works in another project or window.
test('object copy writes to the system clipboard and paste reads it back', () => {
  const main = read('gui/main.js'), preload = read('gui/preload.js'), renderer = read('gui/renderer.js'), menu = read('gui/object-context-menu.js');
  assert.match(main, /clipboard\.writeBuffer\(COPIED_OBJECTS_FORMAT/);
  assert.match(main, /clipboard\.readBuffer\(COPIED_OBJECTS_FORMAT\)/);
  assert.match(preload, /writeCopiedObjects: \(json\) => ipcRenderer\.sendSync\('copied-objects-write', json\) === true/);
  assert.match(preload, /readCopiedObjects: \(\) => ipcRenderer\.sendSync\('copied-objects-read'\)/);
  assert.match(renderer, /window\.zebra\?\.writeCopiedObjects\?\.\(JSON\.stringify\(\{elements:elementClipboard,sources:elementClipboardSources\}\)\)/);
  assert.match(renderer, /function pasteElement\(point=null\) \{\s*loadCopiedObjects\(\);/);
  assert.match(renderer, /key==='v'&&\(elementClipboard\|\|window\.zebra\?\.readCopiedObjects/);
  assert.match(menu, /label === 'Paste' \? !\(elementClipboard\?\.length\|\|window\.zebra\?\.readCopiedObjects/);
});
