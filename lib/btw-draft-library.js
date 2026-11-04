'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {PNG} = require('pngjs');
const {readNativeObjectExport} = require('./btw-object-package');
const {extractBtwPreview, previewEdgeColor} = require('./btw-preview');
const {stripSurroundWhiteFromPngBuffer}=require('./picture-surround-alpha');
const {convertNativeObjects} = require('./btw-native-object-converter');
const ANCHORS = {TopLeft:[0,0],TopCenter:[.5,0],TopRight:[1,0],CenterLeft:[0,.5],Center:[.5,.5],CenterRight:[1,.5],BottomLeft:[0,1],BottomCenter:[.5,1],BottomRight:[1,1]};
const DEFAULT_EXPORT_ROOT = 'D:/QLabelNativeLibraryAudit-20261023/verified-export';

function pictureAssetFromPng(buffer) {
  let png;
  try { png = PNG.sync.read(stripSurroundWhiteFromPngBuffer(buffer)); } catch { return null; }
  if (png.width < 1 || png.height < 1 || png.width > 4096 || png.height > 4096 || png.width * png.height > 4000000) return null;
  const stride = Math.ceil(png.width / 8);
  const bytes = Buffer.alloc(stride * png.height);
  for (let y = 0; y < png.height; y++) for (let x = 0; x < png.width; x++) {
    const i = (y * png.width + x) * 4;
    const ink = png.data[i + 3] > 127 && png.data[i] * 0.299 + png.data[i + 1] * 0.587 + png.data[i + 2] * 0.114 < 180;
    if (ink) bytes[y * stride + (x >> 3)] |= 128 >> (x & 7);
  }
  if (!bytes.some(Boolean)) bytes[0] |= 128;
  return {
    kind: 'native-object-picture',
    color_image_data: 'data:image/png;base64,' + buffer.toString('base64'),
    bitmap_width: png.width,
    bitmap_height: png.height,
    bitmap_hex: bytes.toString('hex'),
    transparent_background: true,
    picture_ink_preview: true
  };
}

function pictureAssetsFromExport(exportDir, objects) {
  const assets = {};
  for (const object of objects) {
    if (!object.pictureFile) continue;
    const file = path.join(exportDir, object.pictureFile);
    if (!fs.existsSync(file)) continue;
    const asset = pictureAssetFromPng(fs.readFileSync(file));
    if (asset) assets[object.name] = asset;
  }
  return assets;
}

function millimeters(value) {
  const n = parseFloat(value);
  return Number.isFinite(n) ? n : null;
}

function upcCaption(text) {
  const digits = String(text || '').replace(/\D/g, '');
  if (digits.length !== 12) return '';
  return `${digits[0]} ${digits.slice(1, 6)} ${digits.slice(6, 11)} ${digits[11]}`;
}

function shiftOntoLabel(elements, key, span) {
  const negative = elements.filter(element => element.type === 'line' && element[key] < -0.2);
  if (!negative.length) return;
  const min = Math.min(...negative.map(element => element[key]));
  let shift = Number(span) > 0 ? Number(span) / 2 : -min;
  if (min + shift < -0.2) shift = -min;
  for (const element of negative) element[key] += shift;
}

function textSpanMm(element) {
  const em = (Number(element.font_size_pt) || 9) * 25.4 / 72;
  const lines = String(element.text || '').split('\n');
  const bold = element.bold || Number(element.native_object?.properties?.Font?.['@Weight']) >= 700;
  let widest = em * 0.4;
  for (const line of lines) {
    const chars = [...line];
    const digits = chars.length > 0 && chars.every(ch => /[\d\s./:+-]/.test(ch));
    const uppercase = chars.length > 0 && chars.every(ch => /[\W\d\s]/.test(ch) || ch === ch.toUpperCase());
    const perChar = digits ? 0.62 : uppercase ? (bold ? 0.68 : 0.62) : bold ? 0.58 : 0.52;
    widest = Math.max(widest, chars.length * em * perChar);
  }
  return widest;
}

function humanReadableStyle(element) {
  const human = element.native_object?.properties?.HumanReadable;
  if (!human || typeof human !== 'object') return null;
  const font = human.Font || human.BarCodeTextData?.Font;
  const size = Number(font?.['@PointSize']);
  const family = font?.['@FontName'];
  if (!family || !(size > 0)) return null;
  return {family, size, bold: Number(font['@Weight']) >= 700, placement: human['@Placement'] === 'Top' ? 'top' : 'bottom'};
}

function barcodeFootprintMm(element) {
  if (!element?.barcode_spec) return {width: Math.max(0, Number(element.width_mm) || 0), height: Math.max(0, Number(element.height_mm) || 0)};
  const barHeight = Math.max(0, Number(element.height_mm) || 0);
  const showText = element.barcode_spec.show_text !== false;
  if (!showText) return {width: Math.max(0, Number(element.width_mm) || 0), height: barHeight};
  const fontPt = Number(element.font_size_pt) || Number(element.hri_height_mm) * 72 / 25.4 || 8;
  const gap = Number(element.hri_gap_mm);
  const hriGap = Number.isFinite(gap) ? gap : 0.3;
  return {width: Math.max(0, Number(element.width_mm) || 0), height: barHeight + hriGap + fontPt * 25.4 / 72};
}

function keepInsideLabel(element, labelWidthMm, labelHeightMm) {
  const width = Number(labelWidthMm), height = Number(labelHeightMm);
  const sideMargin = 0.8, bottomMargin = 1.2;
  if (element.y_mm < 0) element.y_mm = 0;
  if (element.x_mm < 0 && element.type !== 'line') element.x_mm = sideMargin;
  if (element.barcode_spec) {
    const footprint = barcodeFootprintMm(element);
    const innerW = Math.max(1, width - sideMargin * 2);
    if (footprint.width > innerW + 0.05 && footprint.width > 0) {
      const scale = innerW / footprint.width;
      element.width_mm = Math.max(1, Number(element.width_mm) * scale);
    }
    if (element.x_mm < sideMargin) element.x_mm = sideMargin;
    if (width > 0 && element.x_mm + element.width_mm > width - sideMargin) {
      element.x_mm = Math.max(sideMargin, width - sideMargin - element.width_mm);
    }
    const maxY = height - bottomMargin - barcodeFootprintMm(element).height;
    if (height > 0 && element.y_mm > maxY) element.y_mm = Math.max(0, maxY);
    return;
  }
  if (width > 0 && element.width_mm > 0 && element.x_mm < width && element.x_mm + element.width_mm > width + 0.2) {
    element.width_mm = Math.max(1, width - element.x_mm);
    if (element.text_box_width_mm > element.width_mm) element.text_box_width_mm = element.width_mm;
  }
  if (height > 0 && element.height_mm > 0 && element.y_mm < height && element.y_mm + element.height_mm > height + 0.2) {
    element.height_mm = Math.max(1, height - element.y_mm);
    if (element.text_box_height_mm > element.height_mm) element.text_box_height_mm = element.height_mm;
  }
}

function oleColor(value) {
  return typeof value === 'string' && /^00[0-9a-f]{6}$/i.test(value)
    ? '#' + value.slice(6, 8).toLowerCase() + value.slice(4, 6).toLowerCase() + value.slice(2, 4).toLowerCase()
    : null;
}

function squareBarcodeWidth(xml) {
  return xml.replace(/<(BarCode-QR-Code|BarCode-DataMatrix|BarCode-Aztec)\b([^>]*?)>/g, (tag, name, attrs) => {
    if (/\bWidth=/.test(attrs)) return tag;
    const height = attrs.match(/\bHeight="([^"]+)"/);
    if (!height) return tag;
    return `<${name}${attrs} Width="${height[1]}">`;
  });
}

function centeredDraftXml(xml, labelWidthMm) {
  const x = Number(labelWidthMm);
  if (!(x > 0)) return xml;
  return xml.replace(/<Text\b([^>]*?)>/g, (tag, attrs) => {
    if (/\bPosition\.X=/.test(attrs) || !/\bPosition\.Y=/.test(attrs)) return tag;
    if (!/\bHorizontalAlignment="Center"/.test(attrs) && !/\bReferencePoint="TopCenter"/.test(attrs)) return tag;
    return `<Text${attrs} Position.X="${(x / 2).toFixed(4)} mm">`;
  });
}

function placeRightAlignedLine(element, labelWidthMm) {
  const width = Number(labelWidthMm);
  const props = element.native_object?.properties;
  if (element.type !== 'line' || props?.['@HorizontalAlignment'] !== 'Right' || !(width > 0)) return;
  const ax = millimeters(props['@StartPoint.X']);
  const bx = millimeters(props['@EndPoint.X']);
  const ay = millimeters(props['@StartPoint.Y']);
  const by = millimeters(props['@EndPoint.Y']);
  if ([ax, bx, ay, by].some(value => value == null) || Math.max(ax, bx) > width / 2) return;
  Object.assign(element, require('../gui/line-geometry').fromEndpoints({x: width - ax, y: ay}, {x: width - bx, y: by}, element.thickness_mm));
}

function recoverDroppedObjects(converted) {
  const present = new Set(converted.elements.map(element => element.name || element.label));
  for (const record of converted.objects) {
    const name = record.name || record.id;
    if (record.elementId || present.has(name)) continue;
    const props = record.properties || {};
    const width = millimeters(props['@Width']) ?? millimeters(props['@FixedWidth']) ?? 8;
    const height = millimeters(props['@Height']) ?? millimeters(props['@FixedHeight']) ?? 4;
    const boxWidth = Math.max(Math.abs(width), 0.4);
    const boxHeight = Math.max(Math.abs(height), 0.4);
    const anchor = ANCHORS[props['@ReferencePoint']] || [0, 0];
    const type = record.nativeType || '';
    const element = {
      id: record.id,
      name,
      label: name,
      x_mm: (millimeters(props['@Position.X']) ?? 0) - boxWidth * anchor[0],
      y_mm: (millimeters(props['@Position.Y']) ?? 0) - boxHeight * anchor[1],
      width_mm: boxWidth,
      height_mm: boxHeight,
      source_format: 'btw-native-object',
      native_object: {id: record.id, type, name: record.name, properties: props, xml: record.xml},
      draft_recovered: true
    };
    if (type.startsWith('BarCode-')) {
      element.type = 'image';
      element.barcode_spec = {bcid: 'code128', text: '0', show_text: false, draft_box: true};
    } else if (type === 'Ellipse') {
      element.type = 'ellipse';
      element.fill_color = oleColor(props['@Color']) || 'none';
      element.stroke_color = '#000000';
    } else if (['Box', 'Shape', 'GridLayout', 'Table', 'Picture'].includes(type)) {
      element.type = 'box';
      element.fill_color = oleColor(props['@Color']) || 'none';
      element.stroke_color = '#000000';
    } else {
      element.type = 'text';
      element.text = name;
      element.font_size_pt = 8;
      element.text_wrap = true;
      element.text_auto_fit = false;
    }
    converted.elements.push(element);
    record.elementId = element.id;
    present.add(name);
  }
}

function draftFromNativeObjectsXml(xml, {labelWidthMm = null, labelHeightMm = null, pictureAssets = null} = {}) {
  const exported = readNativeObjectExport(xml);
  const converted = convertNativeObjects('<Objects>' + exported.objects.map(object => squareBarcodeWidth(centeredDraftXml(object.xml, labelWidthMm))).join('') + '</Objects>', {pictureAssets: pictureAssets || {}});
  for (const source of Object.values(converted.sourceDefinitions || {})) {
    const pattern = source?.native?.node?.DateDataType?.['@_Pattern'];
    if (typeof pattern === 'string' && pattern && source.dataType?.kind === 'text') source.dataType = {kind: 'date', pattern};
  }
  const document = {elements: converted.elements, sourceDefinitions: converted.sourceDefinitions, dataSourceSchemaVersion: 1};
  let evaluated = null;
  try { evaluated = require('../gui/source-resolver').evaluateDocument(document); } catch { evaluated = null; }
  for (const element of converted.elements) {
    if (!element.name) element.name = element.label || element.type;
    const resolved = evaluated?.objects?.[element.id];
    if (resolved?.text != null) {
      element.text = resolved.text;
      element.sourceTextSnapshot = resolved.sourceText || resolved.text;
      if (element.barcode_spec) element.barcode_spec.text = resolved.text;
    }
    if (element.type === 'text' && !(element.height_mm > 0) && element.font_size_pt > 0) element.height_mm = element.font_size_pt * 25.4 / 72;
    const reference = element.native_object?.properties?.['@ReferencePoint'];
    const anchor = ANCHORS[reference];
    const paragraphWidth = millimeters(element.native_object?.properties?.Paragraph?.['@ParagraphWidth']);
    // VerticalAlignment Bottom stores that edge as a distance up from the label bottom.
    // A bottom reference point without that alignment stays in top-down coordinates.
    if (anchor && anchor[1] === 1 && element.native_object?.properties?.['@VerticalAlignment'] === 'Bottom' && Number(labelHeightMm) > 0) element.y_mm = Number(labelHeightMm) - element.y_mm;
    if (element.native_object?.properties?.['@ConditionalPrintType'] === 'Never') element.print_when = {mode: 'never'};
    if ((element.type === 'box' || element.type === 'ellipse') && element.native_object?.properties?.['@Mode'] === 'Solid') {
      const fill = oleColor(element.native_object.properties['@Color']);
      if (fill) element.fill_color = fill;
    }
    if (element.type === 'text' && paragraphWidth > 0) {
      element.text_wrap = true;
      element.text_auto_fit = false;
      element.text_box_width_mm = element.width_mm;
      if (element.height_mm > 0) element.text_box_height_mm = element.height_mm;
      if (anchor) {
        element.x_mm -= element.width_mm * anchor[0];
        element.y_mm -= (element.height_mm || 0) * anchor[1];
      }
    } else if (element.type === 'text' && anchor && element.height_mm > 0) {
      const span = textSpanMm(element);
      element.width_mm = span;
      element.text_box_width_mm = span;
      element.text_box_height_mm = element.height_mm;
      element.text_wrap = false;
      element.text_auto_fit = false;
      element.x_mm -= span * anchor[0];
      element.y_mm -= element.height_mm * anchor[1];
    } else if (element.type === 'text' && element.width_mm > 0) {
      element.text_wrap = true;
      element.text_auto_fit = true;
      element.text_box_width_mm = element.width_mm;
      if (element.height_mm > 0) element.text_box_height_mm = element.height_mm;
    }
    placeRightAlignedLine(element, labelWidthMm);
    if (element.barcode_spec && anchor && element.width_mm > 0 && element.height_mm > 0 && !element.barcode_spec.native_upca) {
      element.x_mm -= element.width_mm * anchor[0];
      element.y_mm -= element.height_mm * anchor[1];
    }
    if (element.barcode_spec && element.width_mm > 0 && element.height_mm > 0) element.barcode_spec.draft_box = true;
    const hri = element.barcode_spec && element.barcode_spec.hri_visibility !== 'none' ? humanReadableStyle(element) : null;
    if (hri) {
      element.font_family = hri.family;
      element.font_size_pt = hri.size;
      if (hri.bold) element.bold = true;
      element.barcode_spec.show_text = true;
      element.hri_placement = hri.placement;
      element.hri_gap_mm = 0.3;
      element.hri_align = 'center';
    }
    const pattern = element.barcode_spec?.hri_visibility === 'data-source'
      ? element.native_object?.properties?.HumanReadable?.Transforms?.EmbeddedDataSource?.Transforms?.CharacterTemplateTransform?.['@CharacterTemplate']
      : '';
    if (pattern) element.barcode_spec.draft_hri_template = pattern;
    keepInsideLabel(element, labelWidthMm, labelHeightMm);
  }
  let displayed = null;
  try { displayed = require('../gui/source-resolver').evaluateDocument(document); } catch { displayed = null; }
  for (const element of converted.elements) {
    const caption = displayed?.objects?.[element.id]?.hriText;
    if (element.barcode_spec?.hri_visibility === 'data-source' && caption) element.barcode_display_text = caption;
    const grouped = element.barcode_spec?.bcid === 'upca' && !element.barcode_spec.native_hri ? upcCaption(element.barcode_spec.text) : '';
    if (grouped) element.barcode_display_text = grouped;
  }
  shiftOntoLabel(converted.elements, 'x_mm', labelWidthMm);
  shiftOntoLabel(converted.elements, 'y_mm', labelHeightMm);
  recoverDroppedObjects(converted);
  const present = new Set(converted.elements.map(element => element.name || element.label));
  for (const object of exported.objects) {
    if (!object.name || present.has(object.name)) continue;
    converted.elements.push({
      id: `draft-${object.index}`,
      name: object.name,
      label: object.name,
      type: 'text',
      text: object.name,
      x_mm: 0,
      y_mm: 0,
      width_mm: 8,
      height_mm: 4,
      font_size_pt: 8,
      text_wrap: true,
      draft_recovered: true
    });
    present.add(object.name);
  }
  return {
    draft: true,
    verification: {complete: false, scope: 'draft-xml-geometry'},
    elements: converted.elements,
    sourceDefinitions: converted.sourceDefinitions,
    dataSourceSchemaVersion: 1,
    limitations: ['Draft objects use the XML box. A bottom reference is measured from the label bottom only when VerticalAlignment is Bottom. Right-aligned rules whose endpoints are on the left are placed on the right. Square barcodes without a cached width use their height. A solid box uses its object color. Data-source human-readable text uses the visible barcode substrings and their character template. UPC-A digits are grouped for display. Sample text marked never-print stays on the design. Objects the converter drops are kept as a draft box, text, or Code 128 placeholder from the exported size. That placeholder is not the native shape, table, rich text, RFID, picture, or barcode. A solid cover color is read from the embedded preview edge when the object export has no full-page background. Module width and glyph width are not native-verified.']
  };
}

function loadDraftLibraryPackage(bytes, {exportRoot = process.env.QLABEL_NATIVE_EXPORT_ROOT || DEFAULT_EXPORT_ROOT, labelWidthMm = null, labelHeightMm = null} = {}) {
  if (!Buffer.isBuffer(bytes) || !exportRoot) return null;
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const dir = path.join(exportRoot, sha256);
  const file = path.join(dir, 'objects.xml');
  if (!fs.existsSync(file)) return null;
  const xml = fs.readFileSync(file, 'utf8');
  const exported = readNativeObjectExport(xml);
  const draft = draftFromNativeObjectsXml(xml, {labelWidthMm, labelHeightMm, pictureAssets: pictureAssetsFromExport(dir, exported.objects)});
  if (!draft.elements.length) return null;
  addCoverBackground(draft.elements, bytes, labelWidthMm, labelHeightMm);
  draft.sha256 = sha256;
  return draft;
}

function addCoverBackground(elements, bytes, labelWidthMm, labelHeightMm) {
  const width = Number(labelWidthMm), height = Number(labelHeightMm);
  if (!(width > 0 && height > 0) || !Array.isArray(elements) || !Buffer.isBuffer(bytes)) return false;
  const covers = element => (element?.type === 'box' || element?.type === 'rectangle') && Number(element.width_mm) >= width * 0.9 && Number(element.height_mm) >= height * 0.9 && Number(element.x_mm) <= width * 0.05 && Number(element.y_mm) <= height * 0.05;
  if (elements.some(element => element?.draft_cover_background || covers(element))) return false;
  let color = null;
  try {
    const art = extractBtwPreview(bytes, {width_in: width / 25.4, height_in: height / 25.4});
    color = art && previewEdgeColor(art.png_data_url);
  } catch { color = null; }
  if (!color) return false;
  elements.unshift({id: 'draft-cover-background', name: 'Background', label: 'Background', type: 'box', x_mm: 0, y_mm: 0, width_mm: width, height_mm: height, fill_color: color, stroke_color: 'none', thickness_mm: 0, line_style: 'erase', draft_cover_background: true});
  return true;
}

function applySavedDraftCover(template) {
  const library = template?.bartender_library_template;
  if (!library?.draft_geometry || !library.path || !fs.existsSync(library.path) || !Array.isArray(template.elements)) return template;
  try { addCoverBackground(template.elements, fs.readFileSync(library.path), template.width_mm, template.height_mm); } catch { /* keep the saved objects when the source preview cannot be read */ }
  return template;
}

module.exports = {draftFromNativeObjectsXml, loadDraftLibraryPackage, pictureAssetFromPng, addCoverBackground, applySavedDraftCover};
