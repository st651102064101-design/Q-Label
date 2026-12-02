'use strict';
(function (root) {
  function isZebraFamilyPrinter(printerName) {
    const n = String(printerName || '').toLowerCase();
    return /zdesigner|zebra|\bzt\d|\bzd\d/.test(n);
  }

  function pickGroup(groups, preferred) {
    for (const name of preferred) {
      if (groups.includes(name)) return name;
    }
    return groups[0] || '';
  }

  /**
   * Every printer is offered the same list of sizes. Only the group that is selected first depends on the printer:
   * label printers start on a roll group, page printers (PDF, office printers) on a sheet group.
   */
  function defaultStockCategoryForPrinter(printerName, catalog) {
    const groups = catalog?.getManufacturers?.() || [];
    if (isZebraFamilyPrinter(printerName)) return pickGroup(groups, ['Roll labels (inch)', 'Roll labels (mm)']);
    return pickGroup(groups, ['Sheet labels (A4)', 'Sheet labels (Letter)']);
  }

  /** Keep the catalog order. */
  function sortManufacturersForPrinter(manufacturers, _printerName) {
    return manufacturers.slice();
  }

  root.StockCatalogUi = Object.freeze({
    defaultStockCategoryForPrinter,
    sortManufacturersForPrinter,
    isZebraFamilyPrinter,
  });
})(typeof window === 'undefined' ? globalThis : window);
