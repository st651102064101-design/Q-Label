'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { shiftGraphicX } = require('../lib/print-calibration');
const { preparePrintJobAsync } = require('../lib/print-job');

// One row of a 1-bit graphic: stride 2 bytes = 16 dots. Dot 0 black.
function graphic(rows, stride, bits) {
  const bytes = Buffer.alloc(stride * rows);
  for (const [x, y] of bits) bytes[y * stride + (x >> 3)] |= 128 >> (x & 7);
  return bytes;
}
function dotsOf(zpl) {
  const m = zpl.match(/\^GFA,(\d+),(\d+),(\d+),([0-9A-F]+)\^FS/);
  const stride = Number(m[3]), bytes = Buffer.from(m[4], 'hex'), out = [];
  for (let i = 0; i < bytes.length; i++) for (let bit = 0; bit < 8; bit++) if (bytes[i] & (128 >> bit)) out.push([(i % stride) * 8 + bit, Math.floor(i / stride)]);
  return out;
}

test('shiftGraphicX moves the artwork right by the given dots and keeps the page width', () => {
  const zpl = Buffer.from('^XA^FO0,0^GFA,' + 4 + ',' + 4 + ',2,' + graphic(2, 2, [[0, 0], [15, 1]]).toString('hex').toUpperCase() + '^FS^XZ', 'ascii');
  assert.deepEqual(dotsOf(shiftGraphicX(zpl, 3).toString('ascii')), [[3, 0]], 'dot at 0 moves to 3; dot at 15 falls off the right edge');
  assert.deepEqual(dotsOf(shiftGraphicX(zpl, 0).toString('ascii')), [[0, 0], [15, 1]], 'zero offset leaves the picture unchanged');
});

test('a negative horizontal offset moves the artwork left and drops the dots that leave the edge', () => {
  const zpl = Buffer.from('^XA^FO0,0^GFA,4,4,2,' + graphic(2, 2, [[0, 0], [5, 1]]).toString('hex').toUpperCase() + '^FS^XZ', 'ascii');
  assert.deepEqual(dotsOf(shiftGraphicX(zpl, -2).toString('ascii')), [[3, 1]]);
});

test('Horizontal offset reaches a full-page picture as moved artwork, not as a label-shift command', async () => {
  const width = 16, height = 8;
  const bits = [[0, 0], [1, 0], [2, 0]];
  const hex = graphic(height, 2, bits).toString('hex');
  const template = {
    name: 'horizontal', width_mm: 2.54 * width / 8 * 5, height_mm: 2.54 * height / 8 * 5, dpi: 203, tear_off: 0, elements: [{
      type: 'image', x_mm: 0, y_mm: 0, width_mm: 10, height_mm: 5, bitmap_width: width, bitmap_height: height, bitmap_hex: hex,
    }],
  };
  const base = { template, connection: { type: 'ip', ip: '127.0.0.1', port: 9100 }, copies: 1, enabledIndices: [0], offsetX: 0, offsetY: 0 };
  const settings = { printCalibration: {}, printerVerticalOffsets: {} };
  const plain = await preparePrintJobAsync(base, settings, { serialStore: null });
  const moved = await preparePrintJobAsync({ ...base, offsetX: 2.5 }, settings, { serialStore: null });
  const z0 = plain.zpl.toString('ascii'), z1 = moved.zpl.toString('ascii');
  assert.doesNotMatch(z1, /\^LS[1-9-]/, 'no ^LS shift for a full-page picture');
  const before = dotsOf(z0), after = dotsOf(z1);
  const shift = Math.round(2.5 * 203 / 25.4);
  const stride = Number(z0.match(/\^GFA,\d+,\d+,(\d+)/)[1]) * 8;
  assert.deepEqual(after, before.map(([x, y]) => [x + shift, y]).filter(([x]) => x < stride), 'the picture moves right by the offset and keeps its width');
});

test('the saved per-printer horizontal offset moves the picture the same way for every label size', async () => {
  const bitmap = (w, h) => ({ type: 'image', x_mm: 0, y_mm: 0, width_mm: 10, height_mm: 5, bitmap_width: w, bitmap_height: h, bitmap_hex: graphic(h, w / 8, [[0, 0]]).toString('hex') });
  const connection = { type: 'ip', ip: '192.168.1.5', port: 9100 };
  for (const size of [{ w: 16, h: 8 }, { w: 24, h: 12 }]) {
    const template = { name: 'horizontal saved', width_mm: 20, height_mm: 10, dpi: 203, tear_off: 0, elements: [bitmap(size.w, size.h)] };
    const base = { template, connection, copies: 1, enabledIndices: [0], offsetX: 0, offsetY: 0 };
    const plain = await preparePrintJobAsync(base, { printCalibration: {}, printerVerticalOffsets: {} }, { serialStore: null });
    const saved = await preparePrintJobAsync(base, { printCalibration: {}, printerVerticalOffsets: {}, printerHorizontalOffsets: { 'ip:192.168.1.5': 2.5 } }, { serialStore: null });
    const shift = Math.round(2.5 * 203 / 25.4);
    assert.deepEqual(dotsOf(saved.zpl.toString('ascii')), dotsOf(plain.zpl.toString('ascii')).map(([x, y]) => [x + shift, y]).filter(([x]) => x < Number(plain.zpl.toString('ascii').match(/\^GFA,\d+,\d+,(\d+)/)[1]) * 8), 'size ' + size.w + ' moves by the saved offset');
  }
});
test('already rasterized records still print when the first design object was disabled',async()=>{
 const template={width_mm:50,height_mm:30,dpi:203,elements:[
  {type:'text',enabled:false,text:'off',x_mm:0,y_mm:0,height_mm:4},
  {type:'text',text:'on',x_mm:1,y_mm:1,height_mm:4}
 ]};
 const payload={template,connection:{type:'ip',ip:'127.0.0.1'},copies:1,enabledIndices:[1],now:12345};
 const prepared=await preparePrintJobAsync(payload,{},{serialStore:null});
 const sheet={...template,elements:[{type:'image',x_mm:0,y_mm:0,width_mm:10,height_mm:5,bitmap_width:8,bitmap_height:1,bitmap_hex:'FF'}]};
 const result=await preparePrintJobAsync({...payload,recordTemplates:[{data:prepared.dataList[0],template:sheet}]},{},{serialStore:null});
 assert.match(result.zpl.toString('ascii'),/\^GFA,/);
 assert.equal(result.previewTemplates[0].elements[0].type,'image');
});
