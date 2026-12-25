'use strict';
(function (root) {
  // Immutable raster strings recur on every draw. Keep a small bounded validation cache.
  const validRasters=[];
  function validHex(hex){
    if(validRasters.includes(hex))return true;
    if(!/^[0-9a-f]+$/i.test(hex))return false;
    if(hex.length>=4096&&hex.length<=4194304){validRasters.unshift(hex);if(validRasters.length>3)validRasters.pop();}
    return true;
  }
  function isValidRaster(element) {
    const sw = Number(element?.bitmap_width), sh = Number(element?.bitmap_height);
    const hex = element?.bitmap_hex || '';
    return Number.isInteger(sw) && Number.isInteger(sh) && sw >= 1 && sh >= 1 && sw <= 8192 && sh <= 8192 && sw * sh <= 16000000 && typeof hex === 'string' && hex.length === Math.ceil(sw / 8) * sh * 2 && validHex(hex);
  }
  const digits = new Uint8Array(128);
  for (let n = 0; n < 16; n++) {
    const c = n.toString(16);
    digits[c.charCodeAt(0)] = digits[c.toUpperCase().charCodeAt(0)] = n;
  }
  function decode(hex, width, stride) {
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = (digits[hex.charCodeAt(i * 2)] << 4) | digits[hex.charCodeAt(i * 2 + 1)];
    }
    // Stored padding must never turn into ink on a non-byte-aligned label.
    if (width % 8) {
      const mask = 255 << (8 - width % 8);
      for (let i = stride - 1; i < bytes.length; i += stride) bytes[i] &= mask;
    }
    return bytes;
  }

  const boundsCache = new WeakMap();
  function inkBounds(element) {
    const width = Number(element.bitmap_width), height = Number(element.bitmap_height);
    const hex = element.bitmap_hex, previous = boundsCache.get(element);
    if (previous && previous.width === width && previous.height === height && previous.hex === hex) return previous.bounds;
    if (!isValidRaster(element)) return null;
    const stride = Math.ceil(width / 8), bytes = decode(hex, width, stride);
    let left = width, top = height, right = -1, bottom = -1;
    for (let y = 0; y < height; y++) {
      const row = y * stride;
      let first = 0, last = stride - 1;
      while (first <= last && !bytes[row + first]) first++;
      if (first > last) continue;
      while (!bytes[row + last]) last--;
      const end = bytes[row + last];
      left = Math.min(left, first * 8 + Math.clz32(bytes[row + first]) - 24);
      right = Math.max(right, last * 8 + Math.clz32(end & -end) - 24);
      top = Math.min(top, y);
      bottom = y;
    }
    const bounds = right < 0 ? null : Object.freeze({ x: left, y: top, width: right - left + 1, height: bottom - top + 1 });
    boundsCache.set(element, { width, height, hex, bounds });
    return bounds;
  }
  function raster(element, width, height, preserveEdges = false) {
    const sw = Number(element.bitmap_width), sh = Number(element.bitmap_height);
    const hex = element.bitmap_hex || '';
    if (!isValidRaster(element)) throw new Error('Invalid image bitmap');
    width = Math.max(1, Math.round(width)); height = Math.max(1, Math.round(height));
    if (width * height > 16000000) throw new Error('Image exceeds maximum print size');
    const stride = Math.ceil(width / 8), sourceStride = Math.ceil(sw / 8);
    const source = decode(hex, sw, sourceStride);
    if (sw === width && sh === height) return { width, height, stride, bytes: source };
    const bytes = new Uint8Array(stride * height);
    // Calibrated full-sheet printing must keep the last authored row and column.
    const sample = (i, from, to) => preserveEdges && to > 1 && to < from
      ? Math.round(i * (from - 1) / (to - 1)) : Math.floor(i * from / to);
    const sourceX = new Uint16Array(width);
    for (let x = 0; x < width; x++) sourceX[x] = sample(x, sw, width);
    let previousRow = -1;
    for (let y = 0; y < height; y++) {
      const row = sample(y, sh, height) * sourceStride;
      const target = y * stride;
      if (row === previousRow) {
        bytes.copyWithin(target, target - stride, target);
        continue;
      }
      previousRow = row;
      for (let x = 0; x < width; x++) {
        const sx = sourceX[x];
        if (source[row + (sx >> 3)] & (128 >> (sx & 7))) bytes[target + (x >> 3)] |= 128 >> (x & 7);
      }
    }
    return { width, height, stride, bytes };
  }
  function runs(bitmap, visit) {
    for (let y = 0; y < bitmap.height; y++) {
      let start = -1;
      for (let x = 0; x <= bitmap.width; x++) {
        const black = x < bitmap.width && (bitmap.bytes[y * bitmap.stride + (x >> 3)] & (128 >> (x & 7)));
        if (black && start < 0) start = x;
        if (!black && start >= 0) { visit(start, y, x - start); start = -1; }
      }
    }
  }
  function removeBackground(element) {
    if(element?.type!=='image'||element.placeholder||element.table_model||element.barcode_spec||element.shape_preset)throw new Error('Select a picture or SVG first.');
    if(element.source_format==='svg'){
      element.transparent_background=true;
      element.text_background='none';
      element.text_inverse=false;
      delete element.picture_ink_preview;
      return element;
    }
    // The embedded bitmap stores ink only; white pixels are represented by zero bits.
    // Validate it before removing the separate background painted by the preview.
    raster(element,Number(element.bitmap_width),Number(element.bitmap_height));
    element.transparent_background=true;
    element.text_background='none';
    element.text_inverse=false;
    element.picture_ink_preview=true;
    delete element.color_image_data;
    return element;
  }
  const api = { isValidRaster, inkBounds, raster, runs, removeBackground };
  if (typeof module !== 'undefined') module.exports = api;
  else root.LabelBitmap = api;
})(typeof window === 'undefined' ? globalThis : window);
