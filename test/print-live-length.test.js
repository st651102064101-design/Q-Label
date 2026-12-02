'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), net = require('net');
const { connectionKey } = require('../lib/printer-media-profile');

// Loopback stand-in for a Zebra that answers getvar/~HI and records every command.
function fakePrinter(lengthDots) {
  const commands = [];
  const server = net.createServer(socket => {
    let buffer = '';
    socket.on('data', chunk => {
      buffer += chunk.toString('latin1');
      let index;
      while ((index = buffer.indexOf('\r\n')) >= 0) {
        const command = buffer.slice(0, index); buffer = buffer.slice(index + 2); commands.push(command);
        let reply = '';
        if (command === '~HI') reply = '\x02ZT411-600dpi,V92.21.39Z,24,8176KB\x03';
        else if (command.includes('label_length_always')) reply = '"no"';
        else if (command.includes('media_type')) reply = '"gap/notch"';
        else if (command.includes('"zpl.label_length"')) reply = `"${lengthDots}"`;
        socket.write(reply + '\r\n');
      }
    });
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve({ server, commands, port: server.address().port })));
}

const template = { name: 't', dpi: 609.6, width_mm: 73.9902, height_mm: 53.0098, margin_mm: { top: 0, bottom: 0, left: 0, right: 0 }, media_tracking: 'Y', elements: [{ type: 'box', x_mm: 2.4, y_mm: 2.3, width_mm: 69.5, height_mm: 48.7, thickness_mm: 3.13 }] };

async function runtimeFor(live, initial) {
  const printer = await fakePrinter(live);
  const connection = { type: 'ip', ip: '127.0.0.1', port: printer.port };
  const key = connectionKey(connection);
  let current = typeof initial === 'function' ? initial(key) : initial;
  const handlers = new Map(), sent = [];
  const runtime = require('../gui/print-ipc')({
    ipcMain: { handle: (name, fn) => handlers.set(name, fn) }, dialog: {}, settings: () => current,
    saveSettings: patch => { current = { ...current, ...patch }; return {}; }, printerNames: async () => [],
    sendNetwork: async (_h, _p, buffer) => sent.push(buffer.toString('latin1')),
    sendWindowsPrinterByName: async () => {}, sendUSBWindows: async () => {}, sendUSBUnix: async () => {}
  });
  return { printer, connection, key, handlers, runtime, sent, settings: () => current, close: () => printer.server.close() };
}

test('prepare reads the printer when no measurement is remembered under the selected printer name', async () => {
  // The measurement was taken under another name; the selected queue has none.
  const env = await runtimeFor(1191, () => ({ printerProfiles: { 'Zebra ZT411 (600 dpi)': { length_dots: 1183, dots_per_mm: 24 } } }));
  try {
    const result = await env.handlers.get('prepare-print-job')(null, { template, connection: env.connection, data: {}, copies: 1 });
    assert.equal(result.ok, true, result.error);
    assert.equal(result.printerProfile.length_dots, 1191);
    assert.equal(env.settings().printerProfiles[env.key].length_dots, 1191);
    assert.equal(env.settings().printerProfiles['Zebra ZT411 (600 dpi)'].length_dots, 1183, 'other printers keep their own measurement');
    assert.equal(result.template.print_media.height_mm, 1191 / (600 / 25.4), 'job uses the measured sticker length');
    assert.equal(result.template.print_media.override_label_length, undefined, 'a template without a Page Setup paper size follows the printer');
    assert.equal(result.template.print_media.fit, 'fill');
    assert.ok(!env.printer.commands.some(c => c.includes('~JC') || c.includes('^XA')), 'reading must not feed or print');
    assert.equal(env.sent.length, 0);
  } finally { env.close(); }
});

test('prepare replaces a stale remembered length and leaves an unchanged one alone', async () => {
  const env = await runtimeFor(1191, key => ({ printerProfiles: { [key]: { length_dots: 1183, dots_per_mm: 24, label_height_mm: 1183 / 24, tracking: 'gap/notch', width_mm: 73.9902, gap_y_mm: 0 } } }));
  try {
    const first = await env.handlers.get('prepare-print-job')(null, { template, connection: env.connection, data: {}, copies: 1 });
    assert.equal(first.printerProfile.length_dots, 1191);
    const before = env.printer.commands.length;
    const second = await env.handlers.get('prepare-print-job')(null, { template, connection: env.connection, data: {}, copies: 1 });
    assert.equal(second.ok, true);
    assert.equal(second.printerProfile, null);
    assert.deepEqual(env.printer.commands.slice(before), ['! U1 getvar "zpl.label_length"'], 'only the length is asked when it matches');
  } finally { env.close(); }
});

test('print refreshes the length before building and sending the job', async () => {
  const env = await runtimeFor(1191, key => ({ printerProfiles: { [key]: { length_dots: 1183, dots_per_mm: 24, tracking: 'gap/notch', width_mm: 73.9902, gap_y_mm: 0 } } }));
  try {
    const result = await env.runtime.print({ template, connection: env.connection, data: {}, copies: 1 });
    assert.equal(result.ok, true);
    assert.equal(env.settings().printerProfiles[env.key].length_dots, 1191);
    assert.equal(env.sent.length, 1);
  } finally { env.close(); }
});

test('manual size mode and print-to-file never query the printer', async () => {
  const env = await runtimeFor(1191, key => ({ printerMediaModes: { [key]: 'manual' }, printerProfiles: {} }));
  try {
    const manual = await env.handlers.get('prepare-print-job')(null, { template, connection: env.connection, data: {}, copies: 1 });
    assert.equal(manual.ok, true);
    assert.equal(manual.printerProfile, null);
    const toFile = await env.handlers.get('prepare-print-job')(null, { template, connection: env.connection, data: {}, copies: 1, toFile: true });
    assert.equal(toFile.ok, true);
    assert.equal(env.printer.commands.length, 0);
  } finally { env.close(); }
});

test('an unreachable printer keeps the remembered measurement and still prepares the job', async () => {
  const env = await runtimeFor(1191, () => ({ printerProfiles: {} }));
  env.close();
  const connection = { type: 'ip', ip: '127.0.0.1', port: env.printer.port };
  const result = await env.handlers.get('prepare-print-job')(null, { template, connection, data: {}, copies: 1 });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.printerProfile, null);
  assert.deepEqual(env.settings().printerProfiles, {});
});

test('a page wider than its template margins keeps the whole page raster at full width on the sticker', () => {
  const { preparePrintJob } = require('../lib/print-job');
  const PG = require('../gui/print-geometry');
  const connection = { type: 'printer', printer: 'ZDesigner ZT411-600dpi ZPL' };
  const settings = { printerProfiles: { [connection.printer]: { length_dots: 1191, dots_per_mm: 24, label_height_mm: 1191 / 24, tracking: 'gap/notch', width_mm: 65.9384, gap_y_mm: 0 } } };
  // 70 x 49.6 mm sticker with 2.032 mm side margins: the template is 65.94 mm wide.
  const doc = { name: 't', dpi: 609.6, width_mm: 65.9384, height_mm: 49.6062, margin_mm: { top: 0, bottom: 0, left: 2.032, right: 2.032 }, media_tracking: 'Y', stock: { type: 'die-cut' },
    page: { enabled: true, manual_template: true, unit: 'in', width_mm: 70.0024, height_mm: 49.6062, rows: 1, columns: 1, left_mm: 2.032, right_mm: 2.032, top_mm: 0, bottom_mm: 0, gap_x_mm: 0, gap_y_mm: 0, manual_gap: true },
    elements: [{ type: 'box', x_mm: 2.4, y_mm: 2.3, width_mm: 61, height_mm: 45, thickness_mm: 3 }] };
  const prepared = preparePrintJob({ template: doc, connection, data: {}, copies: 1 }, settings);
  assert.ok(Math.abs(prepared.template.print_media.width_mm - 70.0024) < 1e-9, 'measured width is the page, not the template');
  const w = 1654, h = 1191, bytes = Buffer.alloc(Math.ceil(w / 8) * h);
  const image = PG.sheetImageElement({ cells: 1, originX: 0, originY: 0, paperW: 70.0024, paperH: 49.6062 }, { width: w, height: h, hex: bytes.toString('hex') });
  const sheet = PG.fitSheetToMeasuredMedia(JSON.parse(JSON.stringify(prepared.template)), image);
  assert.ok(Math.abs(sheet.elements[0].width_mm - 70.0024) < 0.01, 'raster is not squeezed horizontally');
  assert.ok(Math.abs(sheet.elements[0].height_mm - h / (600 / 25.4)) < 0.01);
  const zpl = preparePrintJob({ template: doc, connection, data: {}, copies: 1, recordTemplates: [{ data: {}, template: sheet }] }, settings).zpl.toString('latin1');
  assert.match(zpl, /\^PW1654\b/);
  assert.match(zpl, /\^FO0,0\^GFA,\d+,\d+,207,/, '1654 dots per row, placed at the sticker origin');
});

test('an installation that never read a printer does not query it at print time', async () => {
  const env = await runtimeFor(1191, () => ({ printerProfiles: {} }));
  try {
    const result = await env.handlers.get('prepare-print-job')(null, { template, connection: env.connection, data: {}, copies: 1 });
    assert.equal(result.ok, true);
    assert.equal(result.printerProfile, null);
    assert.equal(env.printer.commands.length, 0);
  } finally { env.close(); }
});
