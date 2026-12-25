'use strict';
const bitmap = require('../gui/bitmap');
const QRCode = require('qrcode');
const Barcode = require('../gui/barcode');
const bwipjs = require('bwip-js');
const ObjectData=require('../gui/object-data');
const LineDash=require('../gui/line-dash');
const LineCompound=require('../gui/line-compound');
const ObjectPropertyValues=require('../gui/object-property-values');
const RfidEncoder=require('../gui/rfid-encoder');

/**
 * Costruttore di etichette ZPL per Zebra ZD410.
 * Converte un "template" JSON dinamico (misure in mm) + dati in un buffer ZPL pronto da inviare alla stampante.
 */

/** On-segments [offset, length] (dots) of a dash pattern along `total` dots; null when the line is solid. */
function dashSegments(el, total, dpi) {
  const pattern = LineDash.dashArray(el).map((mm) => Math.max(1, mmToDots(mm, dpi)));
  if (!pattern.length || total <= 0) return null;
  const segments = [];
  let cursor = 0, index = 0;
  while (cursor < total && segments.length < 5000) {
    const length = Math.min(pattern[index % pattern.length], total - cursor);
    if (index % 2 === 0) segments.push([cursor, length]);
    cursor += pattern[index % pattern.length];
    index++;
  }
  return segments;
}
/** Dashed ^GB bars for one horizontal or vertical side. */
function dashedSide(out, el, x, y, length, thickness, horizontal, dpi) {
  const segments = dashSegments(el, length, dpi);
  if (!segments) return false;
  for (const [offset, size] of segments) {
    out.push(horizontal ? `^FO${x + offset},${y}^GB${size},${thickness},${thickness}^FS` : `^FO${x},${y + offset}^GB${thickness},${size},${thickness}^FS`);
  }
  return true;
}

/** One bar (solid or dashed) along a horizontal or vertical side. */
function sideBar(out, el, x, y, length, thickness, horizontal, dpi) {
  if (length <= 0) return;
  if (dashedSide(out, el, x, y, length, thickness, horizontal, dpi)) return;
  out.push(horizontal ? `^FO${x},${y}^GB${length},${thickness},${thickness}^FS` : `^FO${x},${y}^GB${thickness},${length},${thickness}^FS`);
}
/** Compound stripes in dots: offset from the outer edge and stripe width. */
function compoundBands(el, dpi) {
  return LineCompound.stripes(el).map((b) => ({ from: mmToDots(b.from, dpi), width: Math.max(1, mmToDots(b.width, dpi)) }));
}

function mmToDots(mm, dpi) {
  return Math.round((Number(mm) || 0) * (dpi / 25.4));
}

function zebraModuleDots(el) {
  const n = Number(el && el.module_width);
  if (!Number.isFinite(n) || n <= 0) return 2;
  // Fractional modules are used only by the print-safe-area transform to
  // preserve the barcode's overall scale when fitting to label margins.
  return Math.max(1, n);
}

function hriStyle(dpi,el={}) {
  const height=mmToDots(Number(el.hri_height_mm)||3, dpi);
  return {
    gap: mmToDots(0.6, dpi),
    height,
    boxHeight: Math.max(height,mmToDots(Number(el.hri_box_height_mm)||Number(el.hri_height_mm)||3,dpi)),
    width: mmToDots(3, dpi),
  };
}

// Sostituisce i placeholder {{campo}} con i valori presenti in data.
// Se un campo manca, lascia una stringa vuota (evita "{{undefined}}" in stampa).
function fillPlaceholders(str, data) {
  if (typeof str !== 'string') return str;
  return str.replace(/\{\{\s*([\w.\-]+)\s*\}\}/g, (_, key) => {
    const val = key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), data);
    return val === undefined || val === null ? '' : String(val);
  });
}

function safeFieldData(text) {
  // Encoders need original data; escaping belongs only at the ZPL field boundary.
  return String(text);
}
function fieldCommand(text){
  const parts=Array.isArray(text)?text.map(String):[String(text)];
  if(!parts.some(value=>/[\x00-\x1f\x7f-\uffff^~\\]/.test(value)))return `^FD${parts.join('\\&')}^FS`;
  const escaped=parts.map(value=>Array.from(Buffer.from(value,'utf8'),byte=>byte<32||byte>126||[94,126,92].includes(byte)?'\\'+byte.toString(16).padStart(2,'0').toUpperCase():String.fromCharCode(byte)).join('')).join('\\&');
  return `^CI28^FH\\^FD${escaped}^FS`;
}

// Editor measures text from the top of the box. ^FT uses the baseline, so
// the baseline is placed at yTop+height to keep the glyphs in that same box.
function appendText(lines, x, yTop, text, font, rotate, h, w) {
  if (rotate) {
    lines.push(`^FO${x},${yTop}`);
    lines.push(`^A${font}${rotate},${h},${w}`);
  } else {
    lines.push(`^FT${x},${yTop + h}`);
    lines.push(`^A${font}N,${h},${w}`);
  }
  lines.push(fieldCommand(text));
}

function appendLinearBarcode(lines, el, dpi, x, y, text, cmd, data) {
  const height = el.bar_height_dots || mmToDots(el.bar_height_mm || 10, dpi);
  const moduleWidth = zebraModuleDots(el);
  let bits = [];
  if (el.type === 'ean13') {
    const encoded = Barcode.encodeEAN13(text);
    // renderElement refuses data that is not an EAN-13 before it gets here; never print a label without its barcode.
    if (!encoded) throw new Error(Barcode.objectDataProblem(el, text) || 'This barcode has no valid EAN-13 data.');
    text = encoded.digits;
    bits = Array.from(encoded.bits, bit => bit === '1');
  } else {
    const widths = el.type === 'code39' ? Barcode.encode39(text)
      : el.type === 'code93' ? Barcode.encode93(text) : Barcode.encode128B(text);
    widths.forEach((width, index) => { for (let i = 0; i < width; i++) bits.push(index % 2 === 0); });
  }
  const barW = bits.length * moduleWidth;
  const stride = Math.ceil(barW / 8);
  const row = Buffer.alloc(stride);
  for (let px = 0; px < barW; px++) {
    if (bits[Math.floor(px / moduleWidth)]) row[px >> 3] |= 0x80 >> (px & 7);
  }
  const bytes = Buffer.alloc(stride * height);
  for (let py = 0; py < height; py++) row.copy(bytes, py * stride);
  lines.push(`^FO${x},${y}^GFA,${bytes.length},${bytes.length},${stride},${bytes.toString('hex').toUpperCase()}^FS`);
  if (el.show_text !== false) {
    text = data?.['$qlabel.sources']?.objects?.[el.id]?.hriText ?? text;
    const hri = hriStyle(dpi,el);
    const fontH = hri.height;
    // Use a wider font cell so Zebra font 0 captions do not print visibly
    // condensed compared with the editor preview. ^BY from the bars stays in
    // effect and would magnify this text by the module width, so reset it.
    const fontW = el.text_wrap
      ? Math.max(1, Math.round(fontH * 0.72))
      : Math.max(1, Math.min(Math.round(fontH * 0.72),Math.floor(barW/(Math.max(1,String(text).length)*0.75))));
    const offsetDots = Math.max(-hri.gap, mmToDots(Number(el.hri_offset_mm) || 0, dpi));
    const alignment=el.vertical_align||'top';
    const alignOffset=alignment==='middle'?Math.floor((hri.boxHeight-fontH)/2):alignment==='bottom'?hri.boxHeight-fontH:0;
    const tyTop = y + height + hri.gap + offsetDots + alignOffset;
    lines.push('^BY1');
    // Place HRI by its top edge so the whole font cell ends at the label edge;
    // baseline placement left unused space below the caption on printed labels.
    const align=el.hri_align||'center';
    lines.push(`^FO${x},${tyTop}`);
    lines.push(`^A0N,${fontH},${fontW}`);
    // Let the printer measure proportional glyphs and center them over bars.
    const lineCapacity=el.text_wrap?Math.max(1,Math.floor(barW/Math.max(1,fontW*.75))):String(text).length;
    const characters=Array.from(String(text));
    const linesOfText=[];
    for(let i=0;i<characters.length;i+=lineCapacity)linesOfText.push(characters.slice(i,i+lineCapacity).join(''));
    const displayText=el.text_wrap?linesOfText.join('\\&'):String(text);
    lines.push(`^FB${barW},${el.text_wrap?Math.max(1,linesOfText.length):1},0,${align==='left'?'L':align==='right'?'R':'C'},0`);
    lines.push(fieldCommand(el.text_wrap?linesOfText:displayText));
  }
}

function renderElement(el, dpi, data, preserveEdges = false) {
  el=ObjectData.artwork(el,data,true);
  const x = mmToDots(el.x_mm ?? el.x, dpi);
  const y = mmToDots(el.y_mm ?? el.y, dpi);
  const lines = [];

  // Un codice a barre/QR con dato vuoto può bloccare la stampante: in quel caso salta l'elemento.
  const barcodeTypes = ['barcode128', 'code39', 'ean13', 'code93', 'qrcode', 'datamatrix'];
  if (barcodeTypes.includes(el.type)) {
    const t = safeFieldData(ObjectData.resolve(el, data, true));
    if (!t || !t.trim()) return '';
    // Data the symbology cannot encode stops the job with the reason, instead of printing other bars or dropping characters.
    const problem = Barcode.objectDataProblem(el, t);
    if (problem) throw new Error(problem);
  }

  switch (el.type) {
    case 'image': {
      const native=require('./symbology-print').renderCode128(el,dpi,data);if(native!==null){lines.push(native);break;}
      const b = bitmap.raster(el, mmToDots(el.width_mm, dpi), mmToDots(el.height_mm, dpi), preserveEdges);
      const hex = Buffer.from(b.bytes).toString('hex').toUpperCase();
      lines.push(`^FO${x},${y}^GFA,${b.bytes.length},${b.bytes.length},${b.stride},${hex}^FS`);
      break;
    }
    case 'text': {
      const text = safeFieldData(ObjectData.resolve(el, data, true));
      const font = el.font || '0';
      const h = Math.max(1,Math.round((el.height_dots || mmToDots(el.height_mm || 3, dpi))*(Number(el.text_scale_y)||1)));
      const w = Math.max(1,Math.round((el.width_dots || mmToDots(el.width_mm || 3, dpi))*(Number(el.text_scale_x)||1)));
      // A text object made in the editor (it has a font size) is a box: width_mm is the width of the box, not of one character.
      // The application normally sends it as a picture; when it reaches this printer-font path, size the characters from the font
      // size and keep the box width, instead of stretching every character to the width of the box.
      if (Number(el.font_size_pt) > 0 && !el.height_dots && !el.width_dots) {
        const size = Math.max(1, Math.round(Number(el.font_size_pt) * dpi / 72)), box = Math.max(1, mmToDots(el.width_mm || 30, dpi));
        lines.push(`^FO${x},${y}`, `^A${font}${el.rotate || 'N'},${size},${size}`, `^FB${box},${el.text_wrap ? 999 : 1},0,${el.text_align === 'center' ? 'C' : el.text_align === 'right' ? 'R' : 'L'},0`, fieldCommand(el.text_wrap ? text.split(/\r?\n/) : text.replace(/\r?\n/g, ' ')));
        break;
      }
      if (el.text_wrap) {
        const boxWidth = Math.max(1, mmToDots(Number(el.text_box_width_mm) || 30, dpi) * (Number(el.text_scale_x) || 1));
        lines.push(`^FO${x},${y}`, `^A${font}${el.rotate || 'N'},${h},${w}`, `^FB${Math.round(boxWidth)},999,0,${el.text_align === 'center' ? 'C' : el.text_align === 'right' ? 'R' : 'L'},0`, fieldCommand(text.split(/\r?\n/)));
      } else appendText(lines, x, y, text, font, el.rotate, h, w);
      break;
    }
    case 'barcode128': {
      const text = safeFieldData(ObjectData.resolve(el, data, true));
      appendLinearBarcode(lines, el, dpi, x, y, text, '^BCN,{h},N,N,N', data);
      break;
    }
    case 'code39': {
      const text = safeFieldData(ObjectData.resolve(el, data, true));
      appendLinearBarcode(lines, el, dpi, x, y, text, '^B3N,N,{h},N,N', data);
      break;
    }
    case 'ean13': {
      const raw = safeFieldData(ObjectData.resolve(el, data, true));
      appendLinearBarcode(lines, el, dpi, x, y, raw.trim(), '^BEN,{h},N,N', data);
      break;
    }
    case 'code93': {
      const text = safeFieldData(ObjectData.resolve(el, data, true));
      appendLinearBarcode(lines, el, dpi, x, y, text, '^BAN,{h},N,N', data);
      break;
    }
    case 'datamatrix': {
      const text = safeFieldData(ObjectData.resolve(el, data, true));
      const prepared=data?.['$qlabel.sources']?.objects?.[el.id],symbol=prepared?.matrix||require('./source-matrix').encodeMatrix('datamatrix',{text,bytes:prepared?.bytes});
      const matrix={pixx:symbol.width,pixy:symbol.height,pixs:symbol.data};
      if (!matrix || !matrix.pixx || !matrix.pixy || !matrix.pixs) throw new Error('Unable to encode Data Matrix.');
      // The editor presents magnification as a physical symbol size (4 mm per
      // step). Native ^BX treats it as printer dots per module, which made the
      // printed symbol much smaller than its preview. Rasterize the same matrix
      // at the exact preview dimensions instead.
      const side = Math.max(1, Math.min(4096, mmToDots((Number(el.magnification) || 5) * 4, dpi)));
      const stride = Math.ceil(side / 8);
      const bytes = Buffer.alloc(stride * side);
      for (let py = 0; py < side; py++) {
        const row = Math.min(matrix.pixy - 1, Math.floor(py * matrix.pixy / side));
        for (let px = 0; px < side; px++) {
          const col = Math.min(matrix.pixx - 1, Math.floor(px * matrix.pixx / side));
          if (matrix.pixs[row * matrix.pixx + col]) bytes[py * stride + (px >> 3)] |= 0x80 >> (px & 7);
        }
      }
      lines.push(`^FO${x},${y}`);
      lines.push(`^GFA,${bytes.length},${bytes.length},${stride},${bytes.toString('hex').toUpperCase()}^FS`);
      break;
    }
    case 'qrcode': {
      const text = safeFieldData(ObjectData.resolve(el, data, true));
      // Render the same matrix and physical size as the editor. ^BQ's native
      // magnification is in printer dots, not the millimetres used by the UI.
      const prepared=data?.['$qlabel.sources']?.objects?.[el.id],symbol=prepared?.matrix||require('./source-matrix').encodeMatrix('qrcode',{text,bytes:prepared?.bytes});
      const matrix={size:symbol.width,data:symbol.data};
      const size = Math.max(matrix.size, mmToDots(Number(el.width_mm) || (el.magnification || 4) * 5, dpi));
      const stride = Math.ceil(size / 8);
      const bytes = Buffer.alloc(stride * size);
      for (let py = 0; py < size; py++) {
        const row = Math.min(matrix.size - 1, Math.ceil((py + 1) * matrix.size / size) - 1);
        for (let px = 0; px < size; px++) {
          const col = Math.min(matrix.size - 1, Math.ceil((px + 1) * matrix.size / size) - 1);
          if (matrix.data[row * matrix.size + col]) bytes[py * stride + (px >> 3)] |= 0x80 >> (px & 7);
        }
      }
      lines.push(`^FO${x},${y}^GFA,${bytes.length},${bytes.length},${stride},${bytes.toString('hex').toUpperCase()}^FS`);
      break;
    }
    case 'line': {
      if(el.line_style==='erase')break;
      const w = mmToDots(el.width_mm, dpi);
      const h = mmToDots(el.height_mm, dpi);
      const thickness = el.thickness_dots || mmToDots(el.thickness_mm || 0.3, dpi) || 1;
      if (LineCompound.isCompound(el) && (h <= thickness || w <= thickness)) {
        const horizontal = h <= thickness;
        for (const band of compoundBands(el, dpi)) {
          if (horizontal) sideBar(lines, el, x, y + band.from, Math.max(1, w), band.width, true, dpi);
          else sideBar(lines, el, x + band.from, y, Math.max(1, h), band.width, false, dpi);
        }
        break;
      }
      if (h <= thickness && dashedSide(lines, el, x, y, Math.max(1, w), thickness, true, dpi)) break;
      if (w <= thickness && dashedSide(lines, el, x, y, Math.max(1, h), thickness, false, dpi)) break;
      lines.push(`^FO${x},${y}`);
      if (h <= thickness) lines.push(`^GB${Math.max(1, w)},${thickness},${thickness}^FS`);
      else if (w <= thickness) lines.push(`^GB${thickness},${Math.max(1, h)},${thickness}^FS`);
      else lines.push(`^GD${w},${h},${thickness},B,L^FS`);
      break;
    }
    case 'box': {
      if(el.line_style==='erase')break;
      const w = mmToDots(el.width_mm, dpi);
      const h = mmToDots(el.height_mm, dpi);
      const thickness = el.thickness_dots || mmToDots(el.thickness_mm || 0.3, dpi) || 1;
      if (LineCompound.isCompound(el) && w > 0 && h > 0) {
        for (const band of compoundBands(el, dpi)) {
          const inset = band.from, bw = w - 2 * inset, bh = h - 2 * inset;
          if (bw <= 0 || bh <= 0) continue;
          sideBar(lines, el, x + inset, y + inset, bw, band.width, true, dpi);
          sideBar(lines, el, x + inset, y + inset + Math.max(0, bh - band.width), bw, band.width, true, dpi);
          sideBar(lines, el, x + inset, y + inset, bh, band.width, false, dpi);
          sideBar(lines, el, x + inset + Math.max(0, bw - band.width), y + inset, bh, band.width, false, dpi);
        }
        break;
      }
      if (LineDash.dashArray(el).length && w > 0 && h > 0) {
        dashedSide(lines, el, x, y, w, thickness, true, dpi);
        dashedSide(lines, el, x, y + Math.max(0, h - thickness), w, thickness, true, dpi);
        dashedSide(lines, el, x, y, h, thickness, false, dpi);
        dashedSide(lines, el, x + Math.max(0, w - thickness), y, h, thickness, false, dpi);
        break;
      }
      lines.push(`^FO${x},${y}`);
      lines.push(`^GB${w},${h},${thickness}^FS`);
      break;
    }
    case 'ellipse': {
      if(el.line_style==='erase')break;
      const w=mmToDots(el.width_mm,dpi),h=mmToDots(el.height_mm,dpi);
      const thickness=el.thickness_dots||mmToDots(el.thickness_mm||0.3,dpi)||1;
      if (LineCompound.isCompound(el)) {
        for (const band of compoundBands(el, dpi)) {
          const ew = w - 2 * band.from, eh = h - 2 * band.from;
          if (ew > 0 && eh > 0) lines.push(`^FO${x + band.from},${y + band.from}^GE${ew},${eh},${band.width}^FS`);
        }
        break;
      }
      lines.push(`^FO${x},${y}^GE${w},${h},${thickness}^FS`);
      break;
    }
    case 'inverse': {
      const w=mmToDots(el.width_mm,dpi),h=mmToDots(el.height_mm,dpi);
      lines.push(`^FO${x},${y}^GB${w},${h},${Math.min(w,h)}^FS`);
      break;
    }
    case 'rfid': {
      // The encoder has no printed artwork: it only writes the tag (^RF) while the label prints.
      lines.push(RfidEncoder.zpl(el, safeFieldData(ObjectData.resolve(el, data, true))));
      break;
    }
    default:
      throw new Error(`Tipo di elemento non supportato: ${el.type}`);
  }
  return lines.join('');
}

/**
 * Renderizza un singolo set di dati usando un template.
 * @param {object} template - { dpi, width_mm, height_mm, elements: [...] }
 * @param {object} data - valori da inserire nei placeholder {{campo}}
 * @returns {string} ZPL per una etichetta (senza ^XA/^XZ)
 */
// Fit stale positions to the printable template without changing symbol sizes.
function printableElement(el, template, data, originX, originY) {
  const dpi = template.dpi || 203, dpm = dpi / 25.4;
  let w = Number(el.width_mm) || 0, h = Number(el.height_mm) || 0;
  if (['barcode128', 'code39', 'code93', 'ean13'].includes(el.type)) {
    const text = safeFieldData(ObjectData.resolve(el, data, true) || '');
    let modules;
    const ean = el.type === 'ean13' ? Barcode.encodeEAN13(text) : null;
    if (ean) modules = ean.bits.length;
    else if (el.type === 'ean13') modules = 95;
    else modules = (el.type === 'code39' ? Barcode.encode39(text) : el.type === 'code93' ? Barcode.encode93(text) : Barcode.encode128B(text)).reduce((a,b)=>a+b,0);
    w = Math.ceil(modules * zebraModuleDots(el) / 8) * 8 / dpm;
    const hriOffset = el.show_text === false ? 0 : Math.max(-0.6, Number(el.hri_offset_mm) || 0);
    const hriBoxHeight=Math.max(Number(el.hri_height_mm)||3,Number(el.hri_box_height_mm)||Number(el.hri_height_mm)||3);
    h = (el.bar_height_dots || mmToDots(el.bar_height_mm || 10, dpi)) / dpm + (el.show_text === false ? 0 : hriBoxHeight+.6 + hriOffset);
  } else if (el.type === 'datamatrix') w = h = (Number(el.magnification) || 5) * 4;
  else if (el.type === 'qrcode') w = h = Number(el.width_mm) || (Number(el.magnification) || 4) * 5;
  else if (el.type === 'text') {
    const text = String(ObjectData.resolve(el, data, true) || '');
    h = (el.height_dots || mmToDots(el.height_mm || 3, dpi)) / dpm;
    w = text.length * (el.width_dots || mmToDots(el.width_mm || h, dpi)) / dpm * 0.66;
  } else if (el.type === 'line') {
    const thickness = (el.thickness_dots || mmToDots(el.thickness_mm || 0.3,dpi) || 1) / dpm;
    w = Math.max(w, thickness); h = Math.max(h, thickness);
  }
  // Preserve the authored position. Edge clipping must never move a symbol.
  const x=Number(el.x_mm ?? el.x ?? 0),y=Number(el.y_mm ?? el.y ?? 0);
  if(!Number.isFinite(x)||!Number.isFinite(y))throw Error('Invalid element position');
  return { ...el, x_mm: originX + x, y_mm: originY + y };
}

function renderLabelBody(template, data, opts = {}) {
  template=require('../gui/font-policy').sanitize(template);
  if((template.elements||[]).some(object=>object.border&&object.border.kind!=='none'||object.type==='line'&&(Number(object.line_transparency)>0||object.start_cap&&object.start_cap!=='none'||object.end_cap&&object.end_cap!=='none'))){template=require('./object-raster').compileTemplate(template,data,opts.enabledIndices);opts={...opts,enabledIndices:undefined};}
  const dpi = template.dpi || 203;
  const parts = [];
  const page = template.page?.enabled ? template.page : null;
  const paperW = page ? Number(page.width_mm) : Number(template.width_mm);
  const paperH = page ? Number(page.height_mm) : Number(template.height_mm);
  const rows = page ? Number(page.rows) : 1, cols = page ? Number(page.columns) : 1;
  if (!(paperW > 0 && paperH > 0 && Number.isInteger(rows) && rows > 0 && rows <= 100 && Number.isInteger(cols) && cols > 0 && cols <= 100)) throw new Error('Invalid paper dimensions or layout');
  if (page) {
    // Say which side is too small and by how much, in the unit the user works in (there is no "Fit template size" button).
    const needW = (Number(page.left_mm)||0)+(Number(page.right_mm)||0)+cols*template.width_mm+(cols-1)*(Number(page.gap_x_mm)||0);
    const needH = (Number(page.top_mm)||0)+(Number(page.bottom_mm)||0)+rows*template.height_mm+(rows-1)*(Number(page.gap_y_mm)||0);
    const fmt = mm => template.unit === 'in' ? Number((mm/25.4).toFixed(3)) + ' in' : Number(mm.toFixed(2)) + ' mm';
    const problems = [];
    if (needW > paperW + 0.01) problems.push(`width: ${cols} column(s) with margins and gaps need ${fmt(needW)} but the paper is ${fmt(paperW)}`);
    if (needH > paperH + 0.01) problems.push(`height: ${rows} row(s) with margins and gaps need ${fmt(needH)} but the paper is ${fmt(paperH)}`);
    if (problems.length) throw new Error('The labels do not fit the paper (' + problems.join('; ') + '). In Page Setup, make the paper at least that size, or reduce the Rows/Columns, margins, gaps or template size.');
  }
  parts.push(`^PW${mmToDots(paperW, dpi)}`);
  // Gap/mark stock must use the sensor-calibrated feed pitch. Forcing ^LL,Y
  // replaces that registration and can print across the gap onto another label.
  if((template.media_tracking||'Y')==='N')parts.push(`^LL${mmToDots(paperH, dpi)},N`);
  else if(template.print_media&&template.print_media.override_label_length)parts.push(`^LL${mmToDots(paperH, dpi)}`);
  const margin = template.margin_mm || {};
  parts.push('^LH0,0');
  parts.push(template.print_orientation === 'inverted' ? '^POI' : '^PON');
  parts.push(template.mirror ? '^PMY' : '^PMN');
  parts.push(template.negative ? '^LRY' : '^LRN');
  // Print calibration is applied after media tracking so it moves this format.
  const labelTopDots = Number(opts.labelTopDots) || 0;
  parts.push(`^LS${Math.round(Number(opts.labelShiftDots) || 0)}`);
  parts.push('^FWN');
  // Modalità di stampa: 'T' = tear-off (strappo), la stampante fa avanzare l'etichetta
  // fino alla barra di strappo dopo la stampa. Default: tear-off.
  parts.push(`^MM${template.print_mode || 'T'}`);
  // Return the next label to the printhead before exposing its first row.
  // Tear-off stock otherwise inherits a partial/default backfeed sequence.
  if((template.print_mode||'T')==='T')parts.push('~JSB');
  // Rilevamento media: 'Y' = etichette con gap/spazio (default per rotoli comuni).
  // Usare 'M' per etichette con tacca nera (black mark).
  parts.push(`^MN${template.media_tracking || 'Y'}`);
  parts.push(`^LT${Math.round(labelTopDots)}`);
  const tear = Number(template.tear_off);
  if (template.tear_off !== undefined && Number.isFinite(tear)) {
    if (!Number.isInteger(tear) || tear < -120 || tear > 120) throw new Error('Tear-off must be an integer from -120 to 120');
    parts.push(`~TA${tear < 0 ? '-' : ''}${String(Math.abs(tear)).padStart(3, '0')}`);
  }
  // Intensità/velocità: l'opzione globale (opts) ha priorità sul template.
  const darkness = (opts && opts.darkness !== undefined && opts.darkness !== '' && opts.darkness !== null) ? opts.darkness : template.darkness;
  const speed = (opts && opts.speed !== undefined && opts.speed !== '' && opts.speed !== null) ? opts.speed : template.speed;
  if (darkness !== undefined) parts.push(`~SD${darkness}`);
  if (speed !== undefined) parts.push(`^PR${speed}`);

  // Selezione elementi da stampare:
  // - opts.enabledIndices (array di indici) sovrascrive tutto (usato dalla GUI)
  // - altrimenti si rispetta il flag "enabled" del singolo elemento (default: true)
  const enabledSet = Array.isArray(opts.enabledIndices) ? new Set(opts.enabledIndices) : null;
  const elements = template.elements || [];
  for(let cell=0;cell<rows*cols;cell++) {
    let row = template.print_order === 'columns' ? cell % rows : Math.floor(cell / cols);
    let col = template.print_order === 'columns' ? Math.floor(cell / rows) : cell % cols;
    if(String(template.print_corner).startsWith('bottom')) row=rows-1-row;
    if(String(template.print_corner).endsWith('right')) col=cols-1-col;
    const originX = (page ? (Number(page.left_mm)||0)+col*(template.width_mm+(Number(page.gap_x_mm)||0)) : 0) + (Number(margin.left)||0);
    const originY = (page ? (Number(page.top_mm)||0)+row*(template.height_mm+(Number(page.gap_y_mm)||0)) : 0) + (Number(margin.top)||0);

  if (template.print_border) {
    const thickness=Math.max(1,mmToDots(Number(template.border_width_mm)||0.3,dpi));
    const inset=Math.min(mmToDots(require('../gui/print-geometry').printBorderInsetMm(template),dpi),Math.floor(Math.min(mmToDots(template.width_mm,dpi),mmToDots(template.height_mm,dpi))/4));
    const width=mmToDots(template.width_mm,dpi)-2*inset,height=mmToDots(template.height_mm,dpi)-2*inset;
    if(template.label_shape==='circle'){
      const diameter=Math.min(width,height),offsetX=Math.floor((width-diameter)/2),offsetY=Math.floor((height-diameter)/2);
      parts.push('^FO'+(mmToDots(originX,dpi)+inset+offsetX)+','+(mmToDots(originY,dpi)+inset+offsetY)+'^GC'+diameter+','+thickness+'^FS');
    }else parts.push('^FO'+(mmToDots(originX,dpi)+inset)+','+(mmToDots(originY,dpi)+inset)+(template.label_shape==='ellipse'?'^GE'+width+','+height+','+thickness:'^GB'+width+','+height+','+thickness+',B,'+(template.label_shape==='rounded'?8:0))+'^FS');
  }
  if (template.print_background && template.background) {
    const bg = { ...template.background, type: 'image', x_mm: 0, y_mm: 0, width_mm: template.width_mm, height_mm: template.height_mm };
    parts.push(renderElement({ ...bg, x_mm: originX, y_mm: originY }, dpi, data));
  }
  elements.forEach((el, i) => {
    const on = enabledSet ? enabledSet.has(i) : el.enabled !== false;
    if (on&&ObjectPropertyValues.shouldPrintObject(el,{mode:'print',values:data})) parts.push(renderElement(printableElement(el, template, data, originX, originY), dpi, data, opts.preserveRasterEdges));
  });
  }
  return parts.join('\n');
}

/**
 * Genera lo ZPL completo per N copie / N record di dati.
 * @param {object} template
 * @param {object[]} dataList - array di oggetti dati, una etichetta per elemento
 * @param {object} opts - { copiesPerLabel: number, enabledIndices: number[] }
 * @returns {Buffer}
 */
function buildZpl(template, dataList, opts = {}) {
  const copies = opts.copiesPerLabel || 1;
  const chunks = [];
  let lastBody = null, repeat = 0;
  const flush = () => { if (lastBody !== null) chunks.push(`^XA\n${lastBody}\n^PQ${repeat}\n^XZ`); };
  for (const data of dataList) {
    const body = renderLabelBody(opts.templateForData ? opts.templateForData(data) : template, data, opts);
    if (opts.optimizeCopies) {
      if (body === lastBody) repeat += copies;
      else { flush(); lastBody = body; repeat = copies; }
      continue;
    }
    for (let i = 0; i < copies; i++) {
      chunks.push(`^XA\n${body}\n^PQ1\n^XZ`);
    }
  }
  if (opts.optimizeCopies) flush();
  return Buffer.from(chunks.join('\n'), 'ascii');
}

/**
 * Estrae la lista dei placeholder {{campo}} presenti in un template,
 * nell'ordine in cui appaiono, senza duplicati. Utile alla GUI per generare i campi.
 */
function extractPlaceholders(template) {
  const found = [];
  const seen = new Set();
  const scan = (str) => {
    if (typeof str !== 'string') return;
    const re = /\{\{\s*([\w.\-]+)\s*\}\}/g;
    let m;
    while ((m = re.exec(str)) !== null) {
      if (!seen.has(m[1])) {
        seen.add(m[1]);
        found.push(m[1]);
      }
    }
  };
  for (const el of template.elements || []) scan(el.text);
  return found;
}

module.exports = { mmToDots, fillPlaceholders, buildZpl, renderLabelBody, extractPlaceholders, printableElement };
