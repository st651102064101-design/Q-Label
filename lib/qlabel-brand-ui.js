'use strict';

/** User-visible copy that must not mirror BarTender product naming or trade dress. */
const TEMPLATE_LIBRARY = Object.freeze({
  title: 'Label templates',
  subtitle: 'Browse designs from your Q LABEL library',
  dialogTitle: 'Label templates — Q LABEL',
});

const STOCK_UI = Object.freeze({
  importedCatalogOption: 'Manufacturer catalog',
});

const DATA_ENTRY_UI = Object.freeze({
  emptyFieldsHint: 'Add fields from an imported data entry form.',
});

const WIZARD_UI = Object.freeze({
  libraryNotice: 'Some library designs open for preview only until Q LABEL finishes import support for that file.',
});

const TEMPLATE_LIBRARY_MEDIA = Object.freeze({
  usePackagedFilterIcons: true,
  filterIconsBase: 'assets/template-browser',
});

module.exports = {
  TEMPLATE_LIBRARY,
  STOCK_UI,
  DATA_ENTRY_UI,
  WIZARD_UI,
  TEMPLATE_LIBRARY_MEDIA,
};
