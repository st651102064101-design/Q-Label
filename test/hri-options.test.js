'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const H = require('../gui/hri-options');
const V = require('../gui/hri-vbscript');
const { encode } = require('../lib/barcode-catalog');

const base = { bcid: 'code128', text: 'ABC123456', x_mm: 0.254, bar_height_mm: 10, show_text: true, sym: {} };
const rows = async extra => { const r = await encode({ ...base, ...extra }); return r; };

test('VB Script transform runs a safe subset: string functions, logic and loops', () => {
  assert.equal(V.execute('Function Main()\n Main = Left(Value,3) & "-" & Mid(Value,4)\nEnd Function', '123456'), '123-456');
  assert.equal(V.execute('Value = UCase(Value) & "!"', 'abc'), 'ABC!');
  assert.equal(V.execute('Function Main()\n Dim i, s\n For i = 1 To Len(Value) Step 2\n  s = s & Mid(Value, i, 1)\n Next\n Main = s\nEnd Function', 'abcdef'), 'ace');
  assert.equal(V.execute('Function Main()\n If Len(Value) > 3 Then\n  Main = "long"\n Else\n  Main = "short"\n End If\nEnd Function', 'abcd'), 'long');
  assert.equal(V.execute('Function Main()\n Main = Replace(Value, "-", "") & Right("0000" & CStr(5), 4)\nEnd Function', 'A-B'), 'AB0005');
  assert.equal(V.execute('', 'same'), 'same');
});

test('VB Script cannot reach files, programs or the network, and endless loops stop', () => {
  for (const code of ['x = CreateObject("WScript.Shell")', 'Main = GetObject("a")', 'Shell("calc")', 'Set f = CreateObject("Scripting.FileSystemObject")'])
    assert.throws(() => V.execute(code, 'x'), /not available in Q.Label VB Script|unsupported|unexpected|undefined/i, code);
  assert.throws(() => V.execute('Function Main()\n Do While True\n Loop\nEnd Function', 'x'), /ran too long/);
  assert.throws(() => V.validate('If x Then'), /VB Script/);
});

test('human readable transforms run in BarTender order: template, search and replace, VB script, prefix and suffix', () => {
  const spec = { hri: { ...H.defaults(), template: { enabled: true, pattern: '??-??-??' }, replace: { enabled: true, actions: [{ operation: 'replace', search: '-', replace: '.', syntax: 'literal' }] },
    vb: { enabled: true, source: 'Function Main()\n Main = "<" & Value & ">"\nEnd Function' }, affix: { enabled: true, prefix: 'P', suffix: 'S' } } };
  assert.equal(H.displayText(spec, '123456'), 'P<12.34.56>S');
  assert.equal(H.displayText({ hri: { ...H.defaults(), template: { enabled: false, pattern: '??-??' } } }, '1234'), '1234', 'a switched-off transform does nothing');
  assert.equal(H.displayText({}, 'plain'), 'plain');
});

test('placement, alignment and offsets reach the encoder and change the bitmap', async () => {
  const plain = await rows({}), bottom = await rows({ hri: { gap_mm: 0.762 } }), top = await rows({ hri: { placement: 'top', gap_mm: 0.762 } });
  assert.notEqual(plain.bitmap_hex, bottom.bitmap_hex);
  assert.notEqual(top.bitmap_hex, bottom.bitmap_hex, 'top differs from bottom');
  const bigGap = await rows({ hri: { gap_mm: 3 } });
  assert.ok(bigGap.bitmap_height > bottom.bitmap_height, 'a larger vertical offset makes the symbol taller');
  const topBig = await rows({ hri: { placement: 'top', gap_mm: 3 } });
  assert.ok(topBig.bitmap_height > top.bitmap_height, 'the offset also applies above the bars');
  for (const align of ['left', 'right', 'justify']) assert.notEqual((await rows({ hri: { align, gap_mm: 0.762 } })).bitmap_hex, bottom.bitmap_hex, align);
  assert.notEqual((await rows({ hri: { h_offset_mm: 2, gap_mm: 0.762 } })).bitmap_hex, bottom.bitmap_hex, 'horizontal offset');
  assert.equal((await rows({})).bitmap_hex, plain.bitmap_hex, 'without settings the barcode looks as before');
});

test('visibility: none and an empty text print no human readable characters', async () => {
  const shown = await rows({ hri: { gap_mm: 0.762 } }), hidden = await rows({ show_text: false, hri: { gap_mm: 0.762, placement: 'top' } });
  assert.ok(hidden.bitmap_height < shown.bitmap_height, 'hidden text leaves only the bars');
  const emptied = await rows({ hri_text: '', hri: { gap_mm: 0.762 } });
  assert.equal(emptied.bitmap_height, hidden.bitmap_height);
  const deleted = await rows({ hri: { gap_mm: 0.762, replace: { enabled: true, actions: [{ operation: 'delete', search: 'ABC123456', syntax: 'literal' }] } } });
  assert.equal(deleted.hri_display_text, '');
});

test('transformed text is what is printed and what the styled path displays', async () => {
  const r = await rows({ hri: { gap_mm: 0.762, template: { enabled: true, pattern: '???-???-???' } } });
  assert.equal(r.hri_display_text, 'ABC-123-456');
  const bars = await rows({ show_text: false, hri: { gap_mm: 0.762, template: { enabled: true, pattern: '???-???-???' } } });
  assert.equal(bars.hri_display_text, 'ABC-123-456', 'the styled path draws this text itself');
  const encoded = await rows({ show_text: false });
  assert.equal(bars.bitmap_hex, encoded.bitmap_hex, 'the bars are never changed by a human readable transform');
});

test('symbology specific options: Code 39 start/stop, quiet zone indicators and check digit text', async () => {
  assert.deepEqual(H.optionsFor('code128'), [], 'Code 128 has none, like BarTender');
  const c39 = { bcid: 'code39', text: 'AB12' };
  const stars = await rows({ ...c39, hri: { gap_mm: 0.762 } }), noStars = await rows({ ...c39, hri: { gap_mm: 0.762, opts: { startStop: false } } });
  assert.notEqual(stars.bitmap_hex, noStars.bitmap_hex);
  const ean = { bcid: 'ean13', text: '5901234123457' };
  const plainEan = await rows({ ...ean, hri: { gap_mm: 0.762 } }), quiet = await rows({ ...ean, hri: { gap_mm: 0.762, opts: { quiet: true } } });
  assert.ok(quiet.bitmap_width > plainEan.bitmap_width, 'quiet zone indicators add the < and > marks');
  const itf = { bcid: 'interleaved2of5', text: '1234', sym: { check: true } };
  assert.notEqual((await rows({ ...itf, hri: { gap_mm: 0.762, opts: { checkText: true } } })).bitmap_hex, (await rows({ ...itf, hri: { gap_mm: 0.762 } })).bitmap_hex, 'check digit shown');
  const codabar = { bcid: 'rationalizedCodabar', text: 'A1234B' };
  assert.equal((await rows({ ...codabar, hri: { gap_mm: 0.762, opts: { startStop: false } } })).hri_display_text, '1234');
});

test('the page writes barcode_spec.hri, the element fields of the styled path, and validates its dialogs', async () => {
  const dom = new JSDOM('<body><form></form></body>', { url: 'http://localhost' }), w = dom.window, d = w.document;
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  w.HriOptions = H; w.HriVbScript = V; w.SourceTransforms = require('../gui/source-transforms');
  const P = require('../gui/object-properties-hri');
  let o = { type: 'image', font_family: 'Arial', barcode_spec: { bcid: 'code39', text: 'AB12', show_text: true, x_mm: 0.254, sym: {} } }, diagnostics = [], hidden = [];
  const page = P.mount(d.querySelector('form'), { getObject: () => structuredClone(o), update: fn => fn(o), onDiagnostic: m => diagnostics.push(m),
    dataSources: () => [{ id: 's1', name: 'Part', visible: true }], setSourceVisible: (id, v) => hidden.push([id, v]) });
  const fire = (name, value) => { const n = d.querySelector(`[name="${name}"]`); n.value = value; n.dispatchEvent(new w.Event('change', { bubbles: true })); };
  assert.equal(d.querySelector('[name="hri.select"]').disabled, true);
  fire('hri.placement', 'top'); fire('hri.align', 'right'); fire('hri.gap_mm', '2'); fire('hri.h_offset_mm', '1.5');
  assert.equal(o.barcode_spec.hri.placement, 'top'); assert.equal(o.barcode_spec.hri.align, 'right');
  assert.equal(o.barcode_spec.hri.gap_mm, 50.8, 'typed in inches, stored in mm'); assert.equal(o.barcode_spec.hri.h_offset_mm, 38.1);
  assert.equal(o.hri_placement, 'top'); assert.equal(o.hri_align, 'right'); assert.equal(o.hri_h_offset_mm, o.barcode_spec.hri.h_offset_mm);
  d.querySelector('[name="hri.visibility"][value="none"]').click(); assert.equal(o.barcode_spec.show_text, false);
  d.querySelector('[name="hri.visibility"][value="data-source"]').click(); assert.equal(o.barcode_spec.show_text, true); assert.equal(o.barcode_spec.hri_visibility, 'data-source');
  assert.equal(d.querySelector('[name="hri.select"]').disabled, false);
  d.querySelector('[name="hri.select"]').click(); const pick = d.querySelector('dialog'); pick.querySelector('input[type=checkbox]').click(); pick.querySelector('[data-dialog-action="ok"]').click();
  assert.deepEqual(hidden, [['s1', false]]);
  assert.ok(d.querySelector('[name="hri.opt.startStop"]'), 'Code 39 offers Show Start/Stop Characters');
  d.querySelector('[name="hri.opt.startStop"]').click(); assert.equal(o.barcode_spec.hri.opts.startStop, false);
  // character template dialog with live preview
  d.querySelector('[name="hri.edit.template"]').click(); let dialog = d.querySelector('dialog');
  const use = dialog.querySelector('[name="hri.use"]'); use.checked = true; use.dispatchEvent(new w.Event('change'));
  const pattern = dialog.querySelector('[name="hri.template"]'); pattern.value = '??-??'; pattern.dispatchEvent(new w.Event('input'));
  assert.equal(dialog.querySelector('output').textContent, 'AB-12');
  dialog.querySelector('[data-dialog-action="ok"]').click(); assert.deepEqual(o.barcode_spec.hri.template, { enabled: true, pattern: '??-??' });
  assert.equal(d.querySelector('[name="hri.summary.template"]').value, '??-??');
  // an invalid script is refused and the dialog stays open
  d.querySelector('[name="hri.edit.vb"]').click(); dialog = d.querySelector('dialog');
  const on = dialog.querySelector('[name="hri.use"]'); on.checked = true; on.dispatchEvent(new w.Event('change'));
  const source = dialog.querySelector('[name="hri.vb"]'); source.value = 'x = CreateObject("WScript.Shell")'; source.dispatchEvent(new w.Event('input'));
  dialog.querySelector('[data-dialog-action="ok"]').click();
  assert.equal(d.querySelector('dialog'), null, 'a script the preview cannot run is still accepted (Windows Script Host runs it)');
  assert.equal(o.barcode_spec.hri.vb.enabled, true);
  d.querySelector('[name="hri.edit.vb"]').click(); const bad = d.querySelector('dialog'), text = bad.querySelector('[name="hri.vb"]'); text.value = 'If x Then'; text.dispatchEvent(new w.Event('input'));
  bad.querySelector('[data-dialog-action="ok"]').click(); assert.ok(d.querySelector('dialog'), 'a syntax error keeps the dialog open'); assert.match(d.querySelector('dialog .sym-error').textContent, /VB Script/);
  d.querySelector('dialog [data-dialog-action="cancel"]').click();
  page.dispose(); dom.window.close();
});

test('found by sweeping every symbology: matrix codes, fixed digit layouts, borders and MaxiCode', async () => {
  // matrix symbols: no characters until Visibility is Full, then the text is printed and the symbol keeps its size
  const qr = { bcid: 'qrcode', text: 'QR Code' };
  const bare = await rows(qr), full = await rows({ ...qr, hri: { gap_mm: 0.762 } }), off = await rows({ ...qr, show_text: false, hri: { gap_mm: 0.762, template: { enabled: true, pattern: '??-%' } } });
  assert.equal(H.visibility(qr), 'none'); assert.equal(H.visibility({ ...qr, hri: {} }), 'full');
  assert.ok(full.bitmap_height > bare.bitmap_height, 'Full prints the characters under the symbol');
  assert.equal(off.bitmap_hex, bare.bitmap_hex, 'a transform alone never makes characters appear');
  assert.ok(Math.abs(full.physical_width_mm / full.bitmap_width - bare.physical_width_mm / bare.bitmap_width) < 1e-9, 'the modules keep their size when text is added');
  // EAN/UPC: the standard digit layout is kept, Position does not apply
  const ean = { bcid: 'ean13', text: '5901234123457' };
  const eanPlain = await rows(ean), eanSet = await rows({ ...ean, hri: { placement: 'top', align: 'left', gap_mm: 3, h_offset_mm: 2 } });
  assert.equal(eanSet.bitmap_hex, eanPlain.bitmap_hex); assert.ok(H.fixedLayout('ean13') && H.fixedLayout('upca') && !H.fixedLayout('code128'));
  // ITF-14: the gap is measured from the bearer bars, not from the bars inside them
  const itf = { bcid: 'itf14', text: '09521234543213' };
  const itf0 = await rows({ ...itf, hri: { gap_mm: 0 } }), itf2 = await rows({ ...itf, hri: { gap_mm: 2 } }), itfNone = await rows({ ...itf, show_text: false });
  assert.ok(itf0.bitmap_height > itfNone.bitmap_height, 'with no gap the text still sits below the border, not inside it');
  assert.ok(itf2.bitmap_height > itf0.bitmap_height);
  // MaxiCode: a new symbol from the list encodes (Auto mode) and offers no human readable settings
  await rows({ bcid: 'maxicode', text: 'Hello MaxiCode' });
  assert.equal(require('../gui/symbology-profiles').maxicodeAutoMode('[)>\x1e01\x1d96152382802\x1d840\x1d001\x1dA\x1e\x04'), 2);
  assert.equal(require('../gui/symbology-profiles').maxicodeAutoMode('[)>\x1e01\x1d96B1050\x1d056\x1d999\x1dA\x1e\x04'), 3);
  assert.equal(H.visibility({ bcid: 'maxicode' }), 'none'); assert.equal(H.visibility({ bcid: 'maxicode', hri: {} }), 'full');
});

test('the printed label matches the preview: Human Readable settings and White on black are not left to the printer', () => {
  const { renderCode128 } = require('../lib/symbology-print');
  const o = { type: 'image', x_mm: 5, y_mm: 5, width_mm: 30, height_mm: 12, bitmap_width: 300, barcode_spec: { bcid: 'code128', text: '12345678', x_mm: 0.33, bar_height_mm: 10, print_method: 'hybrid', show_text: true } };
  assert.match(renderCode128(o, 203, {}), /\^BC/, 'a plain Code 128 is still drawn by the printer');
  assert.equal(renderCode128({ ...o, barcode_spec: { ...o.barcode_spec, hri: { placement: 'top' } } }, 203, {}), null, 'Human Readable settings need the host bitmap');
  assert.equal(renderCode128({ ...o, barcode_spec: { ...o.barcode_spec, print_method: 'printer', sym: { inverse: true } } }, 203, {}), null, 'White on black needs the host bitmap');
});

test('MaxiCode prints human readable characters (drawn around the finished symbol) and VB script runs on Windows Script Host', async () => {
  const maxi = { bcid: 'maxicode', text: 'Hello MaxiCode' };
  const bare = await rows(maxi), bottom = await rows({ ...maxi, hri: { gap_mm: 0.762 } }), top = await rows({ ...maxi, hri: { placement: 'top', gap_mm: 0.762 } }), tmpl = await rows({ ...maxi, hri: { gap_mm: 0.762, template: { enabled: true, pattern: '??-%' } } });
  assert.ok(bottom.bitmap_height > bare.bitmap_height, 'text under the symbol'); assert.ok(top.bitmap_height === bottom.bitmap_height && top.bitmap_hex !== bottom.bitmap_hex, 'text above the symbol');
  assert.equal(tmpl.hri_display_text, 'He-llo MaxiCode'); assert.notEqual(tmpl.bitmap_hex, bottom.bitmap_hex);
  assert.equal(H.visibility(maxi), 'none', 'starts without text like the other matrix symbols');
  if (process.platform === 'win32') {
    const dictionary = 'Function Main()\n Dim d\n Set d = CreateObject("Scripting.Dictionary")\n d.Add "k", "X"\n Main = d("k") & Value\nEnd Function';
    assert.equal((await rows({ hri: { gap_mm: 0.762, vb: { enabled: true, source: dictionary } } })).hri_display_text, 'XABC123456', 'a script using Windows objects works');
    assert.equal((await rows({ hri: { gap_mm: 0.762, vb: { enabled: true, source: 'Function Main()\n Main = LCase(Value)\nEnd Function' } } })).hri_display_text, 'abc123456');
  }
});
