'use strict';
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DraftSheet = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const rootRef = () => (typeof window !== 'undefined' ? window : globalThis);
  const layout = rootRef().DraftLibraryLayout
    || (typeof require === 'function' ? require('../lib/draft-library-layout') : null);

  function extent(elements) {
    let maxX = 0, maxY = 0;
    for (const element of elements || []) {
      const x = Number(element.x_mm) || 0;
      const y = Number(element.y_mm) || 0;
      maxX = Math.max(maxX, x + Math.abs(Number(element.width_mm) || 0));
      maxY = Math.max(maxY, y + Math.abs(Number(element.height_mm) || 0));
    }
    return {maxX, maxY};
  }

  function catalogLookup() {
    return rootRef().QLabelStockCatalog || null;
  }

  function applyDraftStockPresentation(template, stock) {
    if (!stock) return template;
    template.width_mm = Number(stock.width_mm);
    template.height_mm = Number(stock.height_mm);
    const stockApply = rootRef().StockApply || null;
    if (stockApply?.applyCatalogStockToTemplate) stockApply.applyCatalogStockToTemplate(template, stock);
    else if (stockApply?.resolveLabelShapeFromStock) Object.assign(template, stockApply.resolveLabelShapeFromStock(stock));
    return template;
  }

  function fitDraftSheetToArtwork(template) {
    if (!template?.bartender_library_template?.draft_geometry || !Array.isArray(template.elements) || !template.elements.length) return template;
    const {maxX, maxY} = extent(template.elements);
    if (!(maxX > 1 && maxY > 1)) return template;
    const width = Number(template.width_mm) || maxX;
    const height = Number(template.height_mm) || maxY;
    if (maxX < 12 && maxY < 12 && (width > 100 || height > 100)) {
      for (const element of template.elements) {
        for (const key of ['x_mm', 'y_mm', 'width_mm', 'height_mm', 'thickness_mm']) {
          if (element[key] != null) element[key] = Number(element[key]) * 25.4;
        }
      }
      return fitDraftSheetToArtwork(template);
    }
    const catalog = catalogLookup();
    const hint = layout?.libraryStockHint?.(template) || null;
    const stock = layout?.findCatalogStockByHint?.(catalog, hint)
      || layout?.findCatalogStockByLabelSize?.(width, height, catalog, hint)
      || layout?.findCatalogStockByLabelSize?.(maxX, maxY, catalog, hint);
    if (stock) applyDraftStockPresentation(template, stock);
    else {
      if (width > maxX * 1.08) template.width_mm = maxX;
      else template.width_mm = Math.max(width, maxX);
      if (height > maxY * 1.08) template.height_mm = maxY;
      else template.height_mm = Math.max(height, maxY);
    }
    layout?.fitDraftElementsToLabel?.(template);
    template.page = {
      ...(template.page || {}),
      enabled: true,
      manual_template: true,
      manual_gap: true,
      unit: template.page?.unit || template.unit || 'mm',
      width_mm: template.width_mm,
      height_mm: template.height_mm,
      rows: 1,
      columns: 1,
      left_mm: 0,
      right_mm: 0,
      top_mm: 0,
      bottom_mm: 0,
      gap_x_mm: 0,
      gap_y_mm: 0
    };
    return template;
  }

  return {fitDraftSheetToArtwork, applyDraftStockPresentation};
});
