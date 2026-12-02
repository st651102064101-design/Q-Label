(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RfidEncoder = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  // RFID Encoder object (RAIN RFID, Gen 2). Layout and option lists follow the BarTender Encoder object
  // (menu, "RFID Tags Properties" pages RFID / Security / Error Handling / Data Sources).
  // Printing: Zebra ZPL ^RF (Read or Write RFID Format), ^RFW,H,<start block>,<bytes>,<memory bank>.
  // Memory bank values per the ZPL RFID command reference: 1 = EPC, 2 = TID, 3 = user. A block is 16 bits.

  const TECHNOLOGIES = [
    { id: 'rain-gs1-epc', label: 'RAIN RFID - GS1 EPC', group: 'RFID Tags' },
    { id: 'rain-iso', label: 'RAIN RFID - ISO', group: 'RFID Tags' },
  ];
  const MENU_GROUPS = [
    { title: 'RFID Tags', items: TECHNOLOGIES.map(item => ({ id: item.id, label: item.label })) },
    { title: 'Watermarks', items: [{ id: 'digimarc', label: 'Digimarc', unsupported: true }] },
    { title: 'Information', items: [{ id: 'info', label: 'View all supported encoding technologies...', info: true }] },
  ];
  const LOCATIONS = [
    { id: 'attribute_bits', label: 'Attribute Bits', bank: 1, start: 1 },
    { id: 'epc', label: 'EPC - Electronic Product Code', bank: 1, start: 2 },
    { id: 'user', label: 'User Data', bank: 3, start: 0 },
  ];
  // Encoding schemes in the order BarTender lists them. Only Hexadecimal is encoded for printing today.
  const SCHEMES = ['Hexadecimal', 'EPC URI', 'SGTIN-96', 'SGTIN-198', 'DSGTIN+', 'SGCN+', 'SGTIN+', 'SSCC-96', 'SSCC+', 'SGLN-96', 'SGLN-195', 'SGLN+', 'GRAI-96', 'GRAI-170', 'GRAI+', 'GIAI-96', 'GIAI-202', 'GSRN-96', 'GSRN+', 'GSRNP-96', 'GSRNP+', 'GDTI-96', 'GDTI-174', 'GDTI+', 'GIAI+', 'CPI-96', 'CPI-VAR', 'CPI+', 'SGCN-96', 'GID-96', 'USDOD-96', 'ADI-VAR', 'ITIP-110', 'ITIP-212', 'ITIP+', 'Custom Scheme'];
  const ACCESS_LEVELS = [
    ['open', 'Open'], ['lock', 'Lock'], ['lock_permanently', 'Lock Permanently'], ['unlock', 'Unlock'],
    ['unlock_permanently', 'Unlock Permanently'], ['unlock_relock', 'Unlock / Relock'], ['unlock_relock_permanently', 'Unlock / Relock Permanently'],
  ];
  const PASSWORD_SOURCES = [['constant', 'Constant Value'], ['named', 'Named Data Source'], ['database', 'Database Field']];
  const ERROR_CONDITIONS = [
    { id: 'data_empty', label: 'Data is Empty' },
    { id: 'data_invalid', label: 'Data is Invalid' },
    { id: 'file_not_found', label: 'File is Not Found' },
    { id: 'script_error', label: 'Script Error' },
  ];
  const ERROR_ACTIONS = [
    ['display_warning', 'Display warning in design area'],
    ['do_not_print', 'Do not print object'],
    ['use_placeholder', 'Use placeholder data'],
    ['write_log', 'Write message to log'],
    ['invalidate_label', 'Invalidate label'],
    ['ask_abort', 'Ask user whether to abort print job'],
    ['always_abort', 'Always abort print job'],
  ];

  function errorDefaults() {
    // Data is Empty and File is Not Found match the BarTender screenshots. Data is Invalid and Script Error were not
    // shown, so they start like File is Not Found.
    const base = { display_warning: false, do_not_print: true, use_placeholder: false, placeholder_data: '', write_log: true, invalidate_label: false, invalidate_style: 'Large X', ask_abort: false, always_abort: false };
    return {
      data_empty: { ...base },
      data_invalid: { ...base, display_warning: true, ask_abort: true },
      file_not_found: { ...base, display_warning: true, ask_abort: true },
      script_error: { ...base, display_warning: true, ask_abort: true },
    };
  }
  // The insert menu picks a technology for the next inserted encoder (set, insert, then cleared).
  let pendingTechnology = null;
  const useTechnology = id => { pendingTechnology = TECHNOLOGIES.some(item => item.id === id) ? id : null; };
  function defaults(technology) {
    technology = technology || pendingTechnology || 'rain-gs1-epc';
    return {
      type: 'rfid', label: 'RFID Encoder', x_mm: 3, y_mm: 3, width_mm: 10, height_mm: 10, text: '1234ABCD',
      rfid: {
        technology, action: 'write', location: 'epc', start_block: 2, scheme: 'Hexadecimal',
        security: { mode: 'driver', epc: 'open', user: 'open', access: 'open', kill: 'open', modify_kill: false, kill_password_source: 'constant', kill_password: '', access_password_new: '', access_password_old: '' },
        error_handling: errorDefaults(),
      },
    };
  }
  const technologyLabel = id => (TECHNOLOGIES.find(item => item.id === id) || TECHNOLOGIES[0]).label;
  const locationFor = id => LOCATIONS.find(item => item.id === id) || LOCATIONS[1];
  // Starting block that matches a data location (EPC memory starts at block 2 after the CRC and PC words).
  const defaultStartBlock = locationId => locationFor(locationId).start;
  const BLOCK_BITS = 16;

  function normalizeHex(text) {
    const compact = String(text ?? '').replace(/\s+/g, '');
    if (!compact) return { ok: false, empty: true, hex: '', bytes: 0, error: 'Data is empty' };
    if (!/^[0-9A-Fa-f]+$/.test(compact)) return { ok: false, hex: compact, bytes: 0, error: 'Data must contain only hexadecimal digits (0-9, A-F)' };
    if (compact.length % 2) return { ok: false, hex: compact, bytes: 0, error: 'Hexadecimal data needs an even number of digits' };
    return { ok: true, hex: compact.toUpperCase(), bytes: compact.length / 2 };
  }
  // ZPL for one encoder object: write the hexadecimal value to the chosen memory bank.
  function zpl(element, text) {
    const config = element.rfid || {};
    if ((config.action || 'write') !== 'write') throw new Error('RFID Encoder: only Write Data is supported');
    const scheme = config.scheme || 'Hexadecimal';
    if (scheme !== 'Hexadecimal') throw new Error(`RFID Encoder: the "${scheme}" encoding scheme cannot be printed yet; choose Hexadecimal`);
    const result = normalizeHex(text);
    if (result.empty) return '';
    if (!result.ok) throw new Error(`RFID Encoder: ${result.error}`);
    const location = locationFor(config.location);
    const start = Number.isInteger(Number(config.start_block)) && Number(config.start_block) >= 0 ? Number(config.start_block) : location.start;
    if (result.bytes % 2 && location.bank === 1) throw new Error('RFID Encoder: tag memory is written in 16-bit blocks, use a whole number of 2-byte blocks');
    return `^RFW,H,${start},${result.bytes},${location.bank}^FD${result.hex}^FS`;
  }
  // Short text for the design-area placeholder.
  function summary(element) {
    const config = element.rfid || {};
    return `${technologyLabel(config.technology)}`;
  }

  return { TECHNOLOGIES, MENU_GROUPS, LOCATIONS, SCHEMES, ACCESS_LEVELS, PASSWORD_SOURCES, ERROR_CONDITIONS, ERROR_ACTIONS, BLOCK_BITS, useTechnology, defaults, errorDefaults, technologyLabel, locationFor, defaultStartBlock, normalizeHex, zpl, summary };
});
