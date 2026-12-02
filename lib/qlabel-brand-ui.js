'use strict';

/** User-visible copy that must not mirror BarTender product naming or trade dress. */
const TEMPLATE_LIBRARY = Object.freeze({
  title: 'Label templates',
  subtitle: 'Browse designs from your Q-Label library',
  dialogTitle: 'Label templates — Q-Label',
});

const STOCK_UI = Object.freeze({
  importedCatalogOption: 'Common sizes',
});

const DATA_ENTRY_UI = Object.freeze({
  emptyFieldsHint: 'Add fields from an imported data entry form.',
});

const WIZARD_UI = Object.freeze({
  libraryNotice: 'Some library designs open for preview only until Q-Label finishes import support for that file.',
});

module.exports = {
  TEMPLATE_LIBRARY,
  STOCK_UI,
  DATA_ENTRY_UI,
  WIZARD_UI,
};
