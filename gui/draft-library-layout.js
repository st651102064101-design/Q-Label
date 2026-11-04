'use strict';
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DraftLibraryLayout = api;
})(typeof window !== 'undefined' ? window : globalThis, function libraryLayoutFactory() {

function libraryStockHint(template) {
  const name = String(template?.bartender_library_template?.name || '');
  const zweckform = name.match(/Zweckform\s+(\d+)/i);
  if (zweckform) return {manufacturer: 'Zweckform', stockCode: zweckform[1]};
  const avery = name.match(/Avery\s+(?:International\s+)?([A-Z]?\d+)/i);
  if (avery) return {manufacturer: 'Avery International', stockCode: avery[1]};
  return null;
}

function findCatalogStockByHint(catalog, hint) {
  if (!catalog?.getManufacturers || !hint?.manufacturer || !hint?.stockCode) return null;
  const prefix = `${hint.stockCode} `;
  for (const manufacturer of catalog.getManufacturers()) {
    if (manufacturer !== hint.manufacturer) continue;
    for (const stock of catalog.getStocks(manufacturer)) {
      if (String(stock.name).startsWith(prefix)) return stock;
    }
  }
  return null;
}

function findCatalogStockByLabelSize(widthMm, heightMm, catalog, hint = null, tolerance = 0.35) {
  if (!catalog?.getManufacturers || !(Number(widthMm) > 0 && Number(heightMm) > 0)) return null;
  let best = null;
  let bestScore = Infinity;
  for (const manufacturer of catalog.getManufacturers()) {
    for (const stock of catalog.getStocks(manufacturer)) {
      const dw = Math.abs(Number(stock.width_mm) - widthMm);
      const dh = Math.abs(Number(stock.height_mm) - heightMm);
      if (dw > tolerance || dh > tolerance) continue;
      let score = dw + dh;
      if (hint?.manufacturer && manufacturer === hint.manufacturer) score -= 0.4;
      if (hint?.stockCode && String(stock.name).startsWith(`${hint.stockCode} `)) score -= 1.2;
      if (score < bestScore) {
        bestScore = score;
        best = stock;
      }
    }
  }
  return best;
}

function isBarcodeElement(element) {
  return !!(element?.barcode_spec || ['barcode128', 'code39', 'code93', 'ean13', 'qrcode', 'datamatrix'].includes(element?.type));
}

function barcodeFootprintMm(element) {
  const barHeight = Math.max(0, Number(element.height_mm) || 0);
  const showText = element.barcode_spec?.show_text !== false;
  if (!showText) return {width: Math.max(0, Number(element.width_mm) || 0), height: barHeight};
  const fontPt = Number(element.font_size_pt) || Number(element.hri_height_mm) * 72 / 25.4 || 8;
  const gap = Number(element.hri_gap_mm);
  const hriGap = Number.isFinite(gap) ? gap : 0.3;
  const hriHeight = fontPt * 25.4 / 72;
  return {width: Math.max(0, Number(element.width_mm) || 0), height: barHeight + hriGap + hriHeight};
}

function fitDraftElementsToLabel(template, {sideMargin = 0.8, bottomMargin = 1.2, topMargin = 0.3} = {}) {
  const labelW = Number(template.width_mm);
  const labelH = Number(template.height_mm);
  if (!(labelW > 0 && labelH > 0) || !Array.isArray(template.elements)) return template;
  const innerW = Math.max(1, labelW - sideMargin * 2);
  const innerH = Math.max(1, labelH - topMargin - bottomMargin);
  for (const element of template.elements) {
    if (element?.draft_cover_background) continue;
    if (isBarcodeElement(element)) {
      let footprint = barcodeFootprintMm(element);
      if (footprint.width > innerW + 0.05) {
        const scale = innerW / footprint.width;
        element.width_mm = Math.max(1, Number(element.width_mm) * scale);
        if (element.text_box_width_mm != null) element.text_box_width_mm = element.width_mm;
        footprint = barcodeFootprintMm(element);
      }
      if (footprint.height > innerH + 0.05) {
        const scale = innerH / footprint.height;
        element.height_mm = Math.max(1, Number(element.height_mm) * scale);
        footprint = barcodeFootprintMm(element);
      }
      element.x_mm = Math.max(sideMargin, Math.min(element.x_mm, labelW - sideMargin - element.width_mm));
      if (element.x_mm + element.width_mm > labelW - sideMargin) {
        element.x_mm = Math.max(sideMargin, labelW - sideMargin - element.width_mm);
      }
      const maxY = labelH - bottomMargin - footprint.height;
      if (element.y_mm > maxY) element.y_mm = Math.max(topMargin, maxY);
      if (element.y_mm < topMargin) element.y_mm = topMargin;
      continue;
    }
    if (Number(element.width_mm) > 0 && element.x_mm + element.width_mm > labelW - sideMargin) {
      element.width_mm = Math.max(0.4, labelW - sideMargin - Math.max(0, element.x_mm));
      if (element.text_box_width_mm > element.width_mm) element.text_box_width_mm = element.width_mm;
    }
    if (Number(element.height_mm) > 0 && element.y_mm + element.height_mm > labelH - bottomMargin) {
      element.height_mm = Math.max(0.4, labelH - bottomMargin - Math.max(0, element.y_mm));
      if (element.text_box_height_mm > element.height_mm) element.text_box_height_mm = element.height_mm;
    }
    if (element.x_mm < sideMargin && element.type !== 'line') element.x_mm = sideMargin;
  }
  return template;
}

return {
  libraryStockHint,
  findCatalogStockByHint,
  findCatalogStockByLabelSize,
  isBarcodeElement,
  barcodeFootprintMm,
  fitDraftElementsToLabel,
};
});
