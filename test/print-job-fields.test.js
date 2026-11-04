'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Job = require('../gui/print-job-fields');

test('Print Job Fields catalog lists all 24 BarTender-style entries', () => {
  assert.equal(Job.PRINT_JOB_FIELDS.length, 24);
  const labels = Job.PRINT_JOB_FIELDS.map(([, label]) => label);
  assert.ok(labels.includes('Application Edition'));
  assert.ok(labels.includes('Printed Template Numbers on Page'));
  assert.ok(labels.includes('User Name'));
});

test('legacy job keys resolve through lookupJobValue', () => {
  const values = Job.buildPrintJobValues({ printer: 'ZT610', jobId: 'Batch-1', index: 2, total: 5 }, { name: 'label.qlabel' });
  assert.equal(Job.lookupJobValue(values, 'printer'), 'ZT610');
  assert.equal(Job.lookupJobValue(values, 'jobId'), 'Batch-1');
  assert.equal(Job.lookupJobValue(values, 'page'), 3);
  assert.equal(Job.lookupJobValue(values, 'document'), 'label.qlabel');
});

test('data source dialog job select is populated from catalog', () => {
  const fs = require('node:fs');
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM('<div id="sidebarDataFields"></div><body></body>', { runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  try {
    w.editing = { data_sources: {}, elements: [] };
    w.settings = {};
    w.ResizeObserver = class { observe() {} disconnect() {} };
    w.placeholderNames = () => [];
    w.eval(fs.readFileSync(require.resolve('../gui/print-job-fields'), 'utf8'));
    w.eval(fs.readFileSync(require.resolve('../gui/data-sources'), 'utf8'));
    const options = [...w.document.querySelector('[name="key"]').options].map(o => o.textContent);
    assert.equal(options.length, 24);
    assert.ok(options.includes('Page Number'));
    assert.ok(options.includes('Total Number of Records'));
    const group = w.document.querySelector('[data-group="Print Job Fields"]');
    assert.equal(group.querySelectorAll('.source-group-children .source-job-catalog').length, 24);
    const sample = group.querySelector('.source-job-catalog');
    assert.ok(sample?.querySelector('.source-item-icon svg'), 'each print job row shows the category icon');
    const style = w.document.querySelector('style');
    assert.match(style?.textContent || '', /--source-icon-col:22px/);
    assert.match(style?.textContent || '', /--source-child-icon-col:39px/);
    assert.match(style?.textContent || '', /source-group-children \.source-item\{[^}]*margin:1px 0!important/);
    assert.equal(group.classList.contains('is-expanded'),false,'Print Job Fields starts collapsed');
    assert.equal(group.querySelector('.source-group-children').hidden,true);
    assert.ok(group.querySelector('.source-group-chevron svg'));
  } finally {
    dom.window.close();
  }
});
