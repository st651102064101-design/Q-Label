'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const Store = require('../lib/source-serialization');

const config = { id: 'n', start: 1, count: 12, step: 1 };

test('reset forgets the counters a document remembered and leaves other documents alone', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qlabel-serial-')), store = Store.createStore(path.join(dir, 'ledger.json'));
  await store.reserve('doc-a', 'job-1', [config]); await store.markAccepted('job-1');
  await store.reserve('doc-b', 'job-2', [config]); await store.markAccepted('job-2');
  assert.deepEqual(await store.peek('doc-a', [{ ...config, count: 1 }]), { n: 13 }, 'the next label of doc-a continues after 12');
  assert.deepEqual(await store.reset('doc-a'), { reset: 1 });
  assert.deepEqual(await store.peek('doc-a', [{ ...config, count: 1 }]), { n: 1 }, 'doc-a starts again at its start value');
  assert.deepEqual(await store.peek('doc-b', [{ ...config, count: 1 }]), { n: 13 }, 'doc-b is untouched');
  assert.deepEqual(await store.reset('doc-a'), { reset: 0 }, 'resetting twice is harmless');
});

test('the design view asks for start values and the print dialog can reset the counters', () => {
  const ipc = fs.readFileSync(path.join(__dirname, '../lib/source-ipc.js'), 'utf8');
  const renderer = fs.readFileSync(path.join(__dirname, '../gui/renderer.js'), 'utf8');
  const dialog = fs.readFileSync(path.join(__dirname, '../gui/print-dialog.js'), 'utf8');
  assert.ok(ipc.includes('configs.length&&!context.design?await serialStore.peekState('), 'the design view does not read the remembered counters');
  assert.ok(ipc.includes("'reset-source-serialization'"));
  assert.ok(renderer.includes('index:databasePreviewRecord,design:true}'), 'the editor marks its requests as design');
  assert.ok(dialog.includes('id="pdResetCounters"') && dialog.includes('Reset serial counters'));
});
