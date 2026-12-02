'use strict';
// Q-Label's own list of common label sizes.
// Every entry is a plain measurement of a common label format (rolls in inches and millimetres, sheets of A4 and US Letter)
// written by hand in this file. Nothing is read from a manufacturer's or another product's catalog, and no brand or
// product number appears here. See docs/own-stock-catalog.md.
//
// The API keeps the names getManufacturers / getStocks / getStock that the wizard and Page Setup already call.
// Here a "manufacturer" is simply the group the size belongs to (for example "Roll labels (mm)").
(function exposeStockCatalog(root) {
  const MM_PER_INCH = 25.4;
  const round = value => Math.round(value * 10000) / 10000;
  const ROLL_INCH = 'Roll labels (inch)', ROLL_MM = 'Roll labels (mm)', SHEET_A4 = 'Sheet labels (A4)', SHEET_LETTER = 'Sheet labels (Letter)';
  const byGroup = new Map();

  function add(stock) {
    const list = byGroup.get(stock.manufacturer) || [];
    list.push(Object.freeze(stock));
    byGroup.set(stock.manufacturer, list);
  }

  // A roll holds one label per row. The page is the label itself; the printer decides the gap between labels.
  function roll(group, name, widthMm, heightMm, shape = 0) {
    add({
      manufacturer: group, name,
      width_mm: round(widthMm), height_mm: round(heightMm), paper_width_mm: round(widthMm), paper_height_mm: round(heightMm),
      columns: 1, rows: 1, margin_top_mm: 0, margin_left_mm: 0, margin_right_mm: 0, margin_bottom_mm: 0, gap_x_mm: 0, gap_y_mm: 0,
      orientation: 0, printer_type: 'Roll', shape, corners_or_hole: 0, border_or_diameter_mm: 0, placeholder_or_border_mm: 0,
    });
  }

  // A sheet holds columns x rows labels centred on the page, with a gap between columns and none between rows.
  function sheet(group, name, paperWidthMm, paperHeightMm, columns, rows, widthMm, heightMm, gapXMm) {
    add({
      manufacturer: group, name,
      width_mm: round(widthMm), height_mm: round(heightMm), paper_width_mm: paperWidthMm, paper_height_mm: paperHeightMm,
      columns, rows,
      margin_top_mm: round((paperHeightMm - rows * heightMm) / 2), margin_bottom_mm: round((paperHeightMm - rows * heightMm) / 2),
      margin_left_mm: round((paperWidthMm - columns * widthMm - (columns - 1) * gapXMm) / 2), margin_right_mm: round((paperWidthMm - columns * widthMm - (columns - 1) * gapXMm) / 2),
      gap_x_mm: gapXMm, gap_y_mm: 0,
      orientation: 0, printer_type: 'Page', shape: 0, corners_or_hole: 0, border_or_diameter_mm: 0, placeholder_or_border_mm: 0,
    });
  }

  for (const [width, height] of [[1, 1], [1.5, 1], [2, 1], [2, 2], [2.25, 1.25], [3, 1], [3, 2], [4, 1], [4, 2], [4, 3], [4, 4], [4, 6]]) roll(ROLL_INCH, `${width} x ${height} in`, width * MM_PER_INCH, height * MM_PER_INCH);
  roll(ROLL_INCH, 'Round 2 in', 2 * MM_PER_INCH, 2 * MM_PER_INCH, 1);

  for (const [width, height] of [[30, 20], [40, 20], [40, 30], [50, 25], [50, 30], [60, 40], [70, 40], [80, 50], [100, 50], [100, 70], [100, 100], [100, 150]]) roll(ROLL_MM, `${width} x ${height} mm`, width, height);
  roll(ROLL_MM, 'Round 50 mm', 50, 50, 1);

  for (const [columns, rows, width, height] of [[2, 4, 99.1, 67.7], [2, 7, 99.1, 38.1], [2, 8, 99.1, 33.9], [3, 7, 63.5, 38.1], [3, 8, 63.5, 33.9], [5, 13, 38.1, 21.2]]) {
    sheet(SHEET_A4, `${columns} x ${rows} (${width} x ${height} mm)`, 210, 297, columns, rows, width, height, 2.5);
  }

  for (const [columns, rows, width, height] of [[3, 10, 2.625, 1], [2, 10, 4, 1], [2, 7, 4, 1.333], [2, 5, 4, 2], [2, 3, 4, 3.333]]) {
    sheet(SHEET_LETTER, `${columns} x ${rows} (${width} x ${height} in)`, 215.9, 279.4, columns, rows, width * MM_PER_INCH, height * MM_PER_INCH, 3.175);
  }

  // Natural order: "2 x 1 in" before "10 x 1 in", numbers compared as numbers.
  function compareNames(a, b) {
    const left = a.toLowerCase().match(/\d+|\D+/g) || [], right = b.toLowerCase().match(/\d+|\D+/g) || [];
    for (let i = 0; i < Math.min(left.length, right.length); i++) {
      const x = left[i], y = right[i];
      if (x === y) continue;
      if (/^\d+$/.test(x) && /^\d+$/.test(y)) { const delta = Number(x) - Number(y); if (delta) return delta; }
      else return x < y ? -1 : 1;
    }
    return left.length - right.length;
  }
  for (const list of byGroup.values()) list.sort((a, b) => compareNames(a.name, b.name));
  const groups = [...byGroup.keys()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));

  root.QLabelStockCatalog = Object.freeze({
    getManufacturers: () => groups.slice(),
    getStocks: group => (byGroup.get(String(group || '')) || []).slice(),
    getStock: (group, name) => (byGroup.get(String(group || '')) || []).find(stock => stock.name === String(name)) || null,
  });
})(typeof window === 'undefined' ? globalThis : window);
