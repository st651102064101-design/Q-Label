'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {fitDraftSheetToArtwork} = require('../gui/draft-sheet');

test('a draft label larger than its artwork shrinks to the artwork', () => {
  const template = {
    width_mm: 215.9,
    height_mm: 279.4,
    bartender_library_template: {draft_geometry: true},
    page: {enabled: true, manual_template: false, width_mm: 215.9, height_mm: 279.4, rows: 1, columns: 1},
    elements: [{x_mm: 8, y_mm: 5, width_mm: 200, height_mm: 130}]
  };
  fitDraftSheetToArtwork(template);
  assert.equal(template.width_mm, 215.9);
  assert.equal(template.height_mm, 135);
  assert.equal(template.page.manual_template, true);
  assert.equal(template.page.height_mm, 135);
});

test('a draft already filled by its artwork keeps its size', () => {
  const template = {
    width_mm: 215.9,
    height_mm: 139.7,
    bartender_library_template: {draft_geometry: true},
    elements: [{x_mm: 8, y_mm: 5, width_mm: 200, height_mm: 129.5}]
  };
  fitDraftSheetToArtwork(template);
  assert.equal(template.width_mm, 215.9);
  assert.equal(template.height_mm, 139.7);
});

test('inch-sized draft coordinates on a large sheet are converted to millimeters', () => {
  const template = {
    width_mm: 215.9,
    height_mm: 279.4,
    bartender_library_template: {draft_geometry: true},
    elements: [{x_mm: 0.3, y_mm: 0.2, width_mm: 8.2, height_mm: 5.3}]
  };
  fitDraftSheetToArtwork(template);
  assert.ok(template.width_mm > 200);
  assert.ok(template.height_mm > 130);
  assert.equal(template.elements[0].width_mm, 8.2 * 25.4);
});
