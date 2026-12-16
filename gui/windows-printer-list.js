'use strict';

(function exposeWindowsPrinterList(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WindowsPrinterList = api;
})(typeof globalThis === 'object' ? globalThis : this, () => {
  function comparePrinterNames(left, right) {
    return String(left || '').localeCompare(String(right || ''), undefined, {
      sensitivity: 'base',
      numeric: true,
    });
  }

  function sortPrinterNames(names) {
    return [...names].sort(comparePrinterNames);
  }

  function defaultPrinterDisplayLabel(defaultQueueName) {
    const name = String(defaultQueueName || '').trim();
    if (!name) return '';
    return `Default (currently ${name})`;
  }

  const DEFAULT_PRINTER_ROW = /^Default \(currently .+\)$/;

  function isDefaultPrinterRow(displayName) {
    return DEFAULT_PRINTER_ROW.test(String(displayName || '').trim());
  }

  function resolveWindowsPrinterQueueName(displayName) {
    const text = String(displayName || '').trim();
    const match = text.match(/^Default \(currently (.+)\)$/);
    return match ? match[1].trim() : text;
  }

  /** Pick the saved printer, else Windows' Default row, else the first installed queue. */
  function preferredPrinterListEntry(names, selectedValue) {
    const list = Array.isArray(names) ? names : [];
    const selected = String(selectedValue || '').trim();
    if (selected && list.includes(selected)) return selected;
    const defaultRow = list.find((name) => DEFAULT_PRINTER_ROW.test(name));
    if (defaultRow) return defaultRow;
    return list[0] || '';
  }

  /** Installed queues plus BarTender-style Default row, sorted like the native wizard. */
  function buildBarTenderPrinterList(installedNames, defaultQueueName) {
    const sorted = sortPrinterNames(
      [...new Set((installedNames || []).map((name) => String(name || '').trim()).filter(Boolean))],
    );
    const label = defaultPrinterDisplayLabel(defaultQueueName);
    if (!label || !defaultQueueName || !sorted.includes(defaultQueueName)) return sorted;
    if (sorted.includes(label)) return sorted;
    // The Default row stands for that queue, so list it only once.
    return sortPrinterNames([...sorted.filter((name) => name !== defaultQueueName), label]);
  }

  function normalizeWindowsPrinterNames(stdout) {
    return sortPrinterNames(
      String(stdout || '')
        .split(/\r?\n/)
        .map((name) => name.trim())
        .filter(Boolean),
    );
  }

  function fillPrinterSelect(select, displayNames, selectedValue) {
    if (!select) return '';
    let names = Array.isArray(displayNames) ? displayNames.slice() : [];
    let selected = String(selectedValue || '').trim();
    const defaultRow = names.find((name) => DEFAULT_PRINTER_ROW.test(name));
    if (selected && defaultRow && !names.includes(selected) && resolveWindowsPrinterQueueName(defaultRow) === selected) selected = defaultRow;
    if (selected && !names.includes(selected)) names = sortPrinterNames([...names, selected]);
    const doc = select.ownerDocument || select.document;
    select.replaceChildren(
      ...names.map((name) => {
        const option = doc.createElement('option');
        option.value = name;
        option.textContent = name;
        return option;
      }),
    );
    const value = preferredPrinterListEntry(names, selected);
    if (value) select.value = value;
    return select.value;
  }

  return {
    comparePrinterNames,
    sortPrinterNames,
    defaultPrinterDisplayLabel,
    isDefaultPrinterRow,
    resolveWindowsPrinterQueueName,
    preferredPrinterListEntry,
    buildBarTenderPrinterList,
    normalizeWindowsPrinterNames,
    fillPrinterSelect,
  };
});
