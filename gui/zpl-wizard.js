'use strict';
// New Document Wizard, "Select the Printer" page: choose between a Windows printer and ZPL over LAN. For ZPL the
// page size comes from the printer; when it cannot be read, the user edits the preset values.
(() => {
  // Zebra ZT411 600 dpi with 76 x 125 mm stock: used until the printer has been read.
  const PRESET = Object.freeze({ dpi: 600, width_mm: 76, height_mm: 125 });
  const LABEL_SIZES = Object.freeze([[30, 20], [40, 30], [50, 30]].map(Object.freeze));
  const validIp = ip => /^\d{1,3}(?:\.\d{1,3}){3}$/.test(String(ip || '').trim()) && String(ip).trim().split('.').every(part => Number(part) <= 255);
  function checkValues(input = {}) {
    const ip = String(input.ip || '').trim(), dpi = Number(input.dpi), width = Number(input.width_mm), height = Number(input.height_mm);
    // incomplete: something is only not filled in yet. That is shown by the empty box, not as an alarm.
    if (!validIp(ip)) return { ok: false, incomplete: true, error: 'Enter the printer IP address, for example 192.168.1.5' };
    if (!Number.isInteger(dpi) || dpi < 72 || dpi > 2400) return { ok: false, incomplete: true, error: 'Read the printer to get its resolution (dpi)' };
    if (Number.isNaN(width)) return { ok: false, incomplete: true, error: 'Enter the label width (the whole liner, including the side edges)' };
    if (Number.isNaN(height)) return { ok: false, incomplete: true, error: 'Enter the label height (the sticker plus the gap)' };
    if (!(width >= 5 && width <= 300) || !(height >= 5 && height <= 1000)) return { ok: false, error: 'The label size is not valid (width 5-300 mm, height 5-1000 mm)' };
    const gap = input.gap_mm === undefined || input.gap_mm === '' || Number.isNaN(Number(input.gap_mm)) ? 0 : Number(input.gap_mm);
    if (!(gap >= 0 && gap <= 500)) return { ok: false, error: 'The gap must be between 0 and 500 mm' };
    return { ok: true, ip, dpi, width_mm: width, height_mm: height, gap_mm: gap };
  }
  // The size boxes use the same units as System Settings; everything else keeps working in mm. A dot depends on the dpi.
  const UNITS = Object.freeze(Object.fromEntries([['mm', 1, 2], ['cm', 10, 3], ['in', 25.4, 4], ['mil', 0.0254, 1], ['pt', 25.4 / 72, 2], ['dots', 0, 0]].map(([key, factor, digits]) => [key, Object.freeze({ factor, label: key, digits })])));
  const mmPer = (unit, dpi) => unit === 'dots' ? 25.4 / (Number(dpi) || PRESET.dpi) : UNITS[unit].factor;
  const toUnit = (mm, unit, dpi) => String(Number((Number(mm) / mmPer(unit, dpi)).toFixed(UNITS[unit].digits)));
  const toMm = (text, unit, dpi) => String(text).trim() === '' ? NaN : Number((Number(text) * mmPer(unit, dpi)).toFixed(6));
  // The newest valid address stays first. Typing and choosing use the same list.
  function printerRecord(entry) {
    if (entry && typeof entry === 'object') return validIp(entry.ip) ? { ip: String(entry.ip).trim(), name: String(entry.name || '').trim() } : null;
    return validIp(entry) ? { ip: String(entry).trim(), name: '' } : null;
  }
  function rememberPrinter(list, ip, name = '') {
    const records = (Array.isArray(list) ? list : []).map(printerRecord).filter(Boolean);
    const previous = records.find(item => item.ip === String(ip || '').trim());
    const next = printerRecord({ ip, name: String(name || '').trim() || previous?.name || '' });
    if (!next) return records.slice(0, 12);
    return [next, ...records.filter(item => item.ip !== next.ip)].slice(0, 12);
  }
  function knownPrinters(settings = {}) {
    const older = [...Object.values(settings.printerProfiles || {}).map(profile => profile && { ip: profile.host, name: profile.model || '' }), ...(settings.printerAddresses || [])];
    if (settings.ip) older.push({ ip: settings.ip, name: settings.printerName || '' });
    return older.reduce((list, entry) => { const record = printerRecord(entry); return record ? rememberPrinter(list, record.ip, record.name) : list; }, []);
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { PRESET, LABEL_SIZES, UNITS, validIp, checkValues, toUnit, toMm, rememberPrinter, knownPrinters };
  if (typeof document === 'undefined') return;

  function mount(section, { onChange: notifyChange, savedIp = () => '', knownPrinters = () => [], rememberPrinter = () => {}, savedUnit = () => 'mm', savedZpl = () => false, onUnitChange = () => {}, wizardStep = () => -1, labelSizeOnSideEdges = false, sideEdgesMm = () => 0 } = {}) {
    const printerLabel = section.querySelector('label[for="nwPrinter"]'), picker = section.querySelector('.nw-printer-picker');
    const modes = document.createElement('div');
    modes.className = 'nw-print-method';
    modes.innerHTML = '<label><input type="radio" name="nwPrintMethod" id="nwMethodDriver" value="driver" checked><span>Windows printer (Driver)</span></label><label><input type="radio" name="nwPrintMethod" id="nwMethodZpl" value="zpl"><span>ZPL over LAN (Zebra)</span></label>';
    const panel = document.createElement('div');
    panel.id = 'nwZplPanel';
    panel.hidden = true;
    panel.innerHTML = '<div class="nw-zpl-row"><label for="nwZplIp">Printer</label><span class="nw-zpl-ip"><input id="nwZplIp" type="text" placeholder="Type an IP" autocomplete="off"><button type="button" id="nwZplPick" aria-label="Show printers on this network" title="Show printers on this network">▾</button><div id="nwZplPrinterList" class="nw-zpl-menu" hidden></div></span><button type="button" id="nwZplRefresh" data-q-action-styled="true" title="Reconnect and read this printer" aria-label="Reconnect">Reconnect</button></div><div class="nw-zpl-row"><button type="button" id="nwZplRead" data-q-action-styled="true">Read from printer</button><select id="nwZplMedia" aria-label="Label type" title="How the printer finds the next label. Gap / notch is for stickers on a liner; black mark is for stock with a printed mark."><option value="gap">Gap / notch labels</option><option value="mark">Black mark</option></select><button type="button" id="nwZplCalibrate" data-q-action-styled="true">Calibrate</button></div><div class="nw-zpl-row"><label for="nwZplDpi">dpi</label><input id="nwZplDpi" type="text" readonly tabindex="-1" placeholder="—" title="Read from the printer"><label for="nwZplWidth">Width</label><input id="nwZplWidth" type="number" min="0" step="any" aria-required="false" title="Label width on the liner (sticker only, not the gap)"><label for="nwZplHeight">Height</label><input id="nwZplHeight" type="number" min="0" step="any" readonly tabindex="-1" placeholder="—" title="Sticker height from the printer. The gap is not included."><label for="nwZplGap">Gap</label><input id="nwZplGap" type="number" min="0" step="any" title="Clear liner between stickers. The printer cannot measure this."></div><div class="nw-zpl-row"><button type="button" id="nwZplSaveWidth" data-q-action-styled="true">Save width to printer</button></div><p id="nwZplStatus" role="status" aria-live="polite"></p>';
    printerLabel.before(modes);
    picker.after(panel);
    const style = document.createElement('style');
    style.textContent = `
      #newLabelWizard:has(.nw-body[data-step="1"]){border-radius:14px;background:#f3f5fc}
      #newLabelWizard:has(.nw-body[data-step="1"]) .nw-window-title{background:linear-gradient(105deg,#087745,#099658)}
      #newLabelWizard:has(.nw-body[data-step="1"]) .nw-heading-copy strong{font-size:21px;color:#101831}
      #newLabelWizard:has(.nw-body[data-step="1"]) footer{background:#fafbff;padding-inline:14px}

      #newLabelWizard .nw-body[data-step="1"]{background:#f0f2fa;padding:10px 14px!important;overflow:visible!important}
      #newLabelWizard .nw-body[data-step="1"] .nw-pages{overflow:visible!important}
      #newLabelWizard:has(.nw-body[data-step="1"]){height:auto!important}
      #newLabelWizard #nwPrinterSelection{container-type:inline-size}
      #newLabelWizard .nw-printer-card{box-sizing:border-box;margin-bottom:10px;padding:10px 12px;border:1px solid #d6daed;border-radius:11px;background:#fbfcff;box-shadow:0 2px 6px #18254a0d;color:#101831}
      #newLabelWizard .nw-printer-card h3{display:flex;align-items:center;gap:8px;margin:0 0 8px;font-size:14px}
      #newLabelWizard .nw-printer-card h3 span{display:grid;place-items:center;width:22px;height:22px;border-radius:50%;background:#078a52;color:white}
      #newLabelWizard .nw-printer-grid,#newLabelWizard .nw-size-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;align-items:start}
      #newLabelWizard .nw-printer-grid[data-mode="driver"]{grid-template-columns:1fr}
      #newLabelWizard .nw-print-method{display:grid;grid-template-columns:1fr 1fr;gap:6px}
      #newLabelWizard .nw-print-method label{display:flex;justify-content:flex-start;gap:5px;margin:0;padding:8px 6px;min-height:42px;border:1px solid #d6daed;border-radius:8px;background:#f8f9fd;cursor:pointer}
      #newLabelWizard .nw-print-method label:has(:checked),#newLabelWizard .nw-size-options button[aria-pressed="true"]{background:#e5f7ed;border-color:#078a52;color:#075c39}
      #newLabelWizard .nw-print-method input{accent-color:#078a52}
      #newLabelWizard .nw-zpl-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:0 0 6px}
      #newLabelWizard .nw-zpl-row label{margin:0}
      #newLabelWizard .nw-zpl-ip{position:relative;display:inline-flex;flex:1;min-width:120px}
      #newLabelWizard .nw-zpl-ip.is-connected #nwZplIp{border-color:#078a52;box-shadow:0 0 0 1px #078a5240}
      #newLabelWizard .nw-zpl-ip-connected{display:inline-flex;flex:0 0 22px;width:22px;height:22px;align-items:center;justify-content:center;padding:0;background:transparent}
      #newLabelWizard .nw-zpl-ip-connected svg{display:block;width:22px;height:22px}
      #newLabelWizard .nw-zpl-ip-connected svg circle{fill:#078a52;stroke:none}
      #newLabelWizard .nw-zpl-ip-connected svg path{stroke:#fff;stroke-width:2;fill:none}
      #newLabelWizard .nw-zpl-printer-name{flex:1 1 100%;width:100%;margin:0 0 4px;padding:0 2px;font-size:12px;line-height:1.35;font-weight:600;color:#0b5b37}
      #newLabelWizard #nwZplIp{box-sizing:border-box;width:100%;padding-right:26px}
      #newLabelWizard #nwZplPick{position:absolute;right:1px;inset-block:1px;width:24px;padding:0;border:0;background:transparent}
      #nwZplPrinterList[hidden]{display:none!important}
      #newLabelWizard .nw-zpl-ip>#nwZplPrinterList:not(.nw-zpl-menu-floating){position:absolute;z-index:5;top:calc(100% + 4px);left:0;width:300px;max-width:min(320px,80vw);max-height:320px;overflow:auto}
      #nwZplPrinterList,#nwZplPrinterList.nw-zpl-menu-floating{box-sizing:border-box;padding:6px 0;background:#fff;border:1px solid #c4cce1;border-radius:10px;box-shadow:0 8px 24px #18254a24}
      #nwZplPrinterList.nw-zpl-menu-floating{position:fixed!important;z-index:2147483647!important;overflow:auto;max-width:min(320px,96vw)}
      #nwZplPrinterList .nw-zpl-menu-status{display:flex;align-items:center;gap:8px;margin:0 8px 6px;padding:8px 10px;border-radius:8px;background:#f1f3f9;color:#4b5570;font-size:12px}
      #nwZplPrinterList .nw-zpl-menu-status.is-connected{background:#e8f8ef;color:#0b5b37}
      #nwZplPrinterList .nw-zpl-menu-status b{font-weight:600}
      #nwZplPrinterList .nw-zpl-menu-label{padding:8px 12px 3px;font-size:11px;font-weight:600;color:#6b7492}
      #nwZplPrinterList .nw-zpl-menu-item,#nwZplPrinterList .nw-zpl-menu-footer{display:flex;align-items:center;gap:9px;width:100%;min-height:0;margin:0;padding:7px 12px;border:0;border-radius:0;background:transparent;color:#192742;font-size:13px;text-align:left;box-shadow:none;cursor:pointer}
      #nwZplPrinterList .nw-zpl-menu-item:hover,#nwZplPrinterList .nw-zpl-menu-item.is-current{background:#e8f8ef}
      #nwZplPrinterList .nw-zpl-menu-item:focus-visible,#nwZplPrinterList .nw-zpl-menu-footer:focus-visible{outline:2px solid #078a52;outline-offset:-2px}
      #nwZplPrinterList .nw-zpl-menu-text{display:grid;min-width:0}
      #nwZplPrinterList .nw-zpl-menu-text small{color:#6b7492;font-size:11px}
      #nwZplPrinterList .nw-zpl-menu-footer{margin-top:4px;border-top:1px solid #e2e8f0;color:#0b5b37}
      #nwZplPrinterList .nw-zpl-menu-empty{padding:6px 12px 8px;color:#6b7492;font-size:12px}
      #nwZplPrinterList svg{flex:0 0 15px;width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
      #nwZplPrinterList .nw-zpl-menu-status svg{color:#0f9d58}
      #newLabelWizard .nw-zpl-loading{padding:8px;color:#334155}
      #newLabelWizard .nw-zpl-loading::before{content:"";display:inline-block;width:10px;height:10px;margin-right:6px;border:2px solid #cbd5e1;border-top-color:#078a52;border-radius:50%;animation:nw-zpl-spin .7s linear infinite}
      @keyframes nw-zpl-spin{to{transform:rotate(360deg)}}
      @media(prefers-reduced-motion:reduce){#newLabelWizard .nw-zpl-loading::before{animation:none}}
      #newLabelWizard .nw-size-options{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px}
      #newLabelWizard .nw-printer-card button{min-height:29px;padding:4px 7px;border:1px solid #d6daed;border-radius:7px;background:#f8f9fd;color:#192742;cursor:pointer}
      #newLabelWizard .nw-printer-card button:disabled{opacity:.55;cursor:default}
      #newLabelWizard .nw-size-options button{min-height:57px;font-size:11px;white-space:normal}
      #newLabelWizard .nw-size-options button span{display:block;margin-bottom:4px;font-size:18px;line-height:1}
      #newLabelWizard .nw-size-options button[aria-pressed="true"]{position:relative;font-weight:600}
      #newLabelWizard .nw-size-options button[aria-pressed="true"]::after{content:"";position:absolute;inset:5px 5px auto auto;width:7px;height:7px;border-radius:50%;background:#078a52}
      #newLabelWizard .nw-size-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px 6px}
      #newLabelWizard .nw-size-field .unit-number{box-sizing:border-box;width:100%;border-radius:0;border-color:#9aa5b1}
      #newLabelWizard .nw-size-field .unit-number input[type=number]{box-sizing:border-box;height:22px;padding:2px 4px;text-align:right;border:0!important}
      #newLabelWizard .nw-size-field #nwZplDpi{box-sizing:border-box;width:100%;height:22px;padding:2px 4px;border:1px solid #ccd3e8;border-radius:0}
      #newLabelWizard .nw-size-field #nwZplGapPreset{margin-top:4px}
      #newLabelWizard .nw-size-field{display:grid;gap:3px;min-width:0}
      #newLabelWizard .nw-size-field label{justify-content:start;margin:0}
      #newLabelWizard .nw-size-field :is(input,select){box-sizing:border-box;width:100%!important;min-width:0}
      #newLabelWizard .nw-printer-card :is(input[type="text"],select:not([size])){border:1px solid #ccd3e8;border-radius:6px;background:#fff;padding-inline-start:7px}
      #newLabelWizard .nw-printer-card input[readonly]{background:#edf0f8}
      #newLabelWizard #nwZplRead{display:none!important}
      #newLabelWizard .nw-zpl-size-dock{display:none!important}
      #newLabelWizard #nwZplLabelSize{margin:0 0 16px;padding:12px 0 0;border:0;border-top:1px solid #bcc4cd}
      #newLabelWizard #nwZplLabelSize:not(:empty){display:block}
      #newLabelWizard #nwZplLabelSize .nw-size-fields{grid-template-columns:repeat(3,minmax(0,1fr))}
      #newLabelWizard #nwZplLabelSize .nw-zpl-row{margin-top:8px}
      #newLabelWizard #nwZplLabelSize #nwZplStatus{margin-top:8px}
      #newLabelWizard .nw-printer-status{display:flex;flex-wrap:wrap;align-items:center;gap:5px 12px;padding:8px 10px;border:1px solid #c2ddff;border-radius:9px;background:#e8f3ff;font-size:12px}
      #newLabelWizard .nw-printer-status p{margin:0}
      #newLabelWizard #nwZplReady{color:#087346;font-weight:600}
      #newLabelWizard #nwZplStatus{margin:6px 0 0;padding:6px 9px;border-radius:7px;font-size:12px;line-height:1.35}
      #newLabelWizard #nwZplStatus:empty{display:none}
      #newLabelWizard #nwZplStatus[data-state="ok"]{background:#e8f6ee;color:#075c39}
      #newLabelWizard #nwZplStatus[data-state="warn"]{background:#fff4e0;color:#854211}
      #newLabelWizard #nwZplStatus[data-state="info"]{background:#eef3fb;color:#3a4a6b}
      #newLabelWizard .nw-printer-status{position:sticky;bottom:0;z-index:2}
      #newLabelWizard .nw-printer-status:not(:has(p:not([hidden]))){display:none}
      #newLabelWizard .nw-size-left{display:grid;gap:8px;align-content:start}
      #newLabelWizard .nw-size-diagram svg{display:block;width:100%;height:auto;max-height:64px}
      #newLabelWizard .nw-size-field small{color:#5a6585;font-size:10.5px;line-height:1.2}
      #newLabelWizard #nwZplGapPreset{box-sizing:border-box;width:100%;min-width:0;padding-inline-start:5px;border:1px solid #ccd3e8;border-radius:6px;background:#fff;font-size:12px}
      #newLabelWizard .nw-printer-card [aria-invalid="true"]{border-color:#d93025!important;box-shadow:0 0 0 2px #d9302526}
      #newLabelWizard .nw-printer-grid[hidden],#newLabelWizard .nw-zpl-connection[hidden],#newLabelWizard #nwZplPanel[hidden],#newLabelWizard #nwZplReady[hidden],#newLabelWizard #nwZplIpConnected[hidden],#newLabelWizard #nwZplPrinterName[hidden]{display:none}
      @container(min-width:551px){#newLabelWizard .nw-zpl-connection,#newLabelWizard .nw-size-fields{border-inline-start:1px solid #d6daed;padding-inline-start:10px}}
      @container(max-width:550px){#newLabelWizard .nw-printer-grid,#newLabelWizard .nw-size-grid{grid-template-columns:1fr}}
    `;
    document.head.append(style);
    // The printer menu is moved to <body> while open, so fall back to the document.
    const q = id => section.querySelector('#nwZpl' + id) || document.querySelector('#nwZpl' + id);
    const block = (className, html = '') => {
      const el = document.createElement('div');
      el.className = className;
      el.innerHTML = html;
      return el;
    };
    const printerCard = block('nw-printer-card', '<h3><span aria-hidden="true">1</span>Printer</h3>');
    const printerGrid = block('nw-printer-grid');
    const connection = block('nw-zpl-connection');
    const [ipRow, actions, dimensions] = panel.querySelectorAll('.nw-zpl-row');
    ipRow.querySelector('label').hidden = true;
    q('Ip').setAttribute('aria-label', 'Printer IP');
    // Messages sit under the buttons that cause them, inside the first card, so nobody has to scroll to see them.
    connection.append(ipRow, actions, q('Status'));
    section.prepend(printerCard);
    printerCard.append(printerGrid, printerLabel, picker);
    printerGrid.append(modes, connection);

    const sizeDock = block('nw-zpl-size-dock');
    sizeDock.hidden = true;

    const fields = block('nw-size-fields');
    const hints = { Width: 'liner: sticker + side edges', Height: 'liner: sticker + gap', Gap: 'top + bottom' };
    for (const id of ['Width', 'Height', 'Gap', 'Dpi']) {
      const field = block('nw-size-field');
      const input = q(id);
      if (id !== 'Dpi') input.dataset.measureUnit = 'system';
      field.append(dimensions.querySelector(`label[for="nwZpl${id}"]`), input);
      if (hints[id]) { const hint = document.createElement('small'); hint.textContent = hints[id]; field.append(hint); }
      fields.append(field);
    }
    dimensions.remove();
    const saveRow = q('SaveWidth').closest('.nw-zpl-row');
    sizeDock.append(fields, saveRow);
    panel.append(sizeDock);
    const statusBar = block('nw-printer-status', '<p id="nwZplDiscovery" role="status" hidden></p><p id="nwZplReady" hidden>✓ Label size is ready to use</p>');
    panel.append(statusBar);
    q('Gap').title = 'The clear liner between two stickers: the space below one sticker plus the space above the next (for example 0.1 + 0.1 = 0.2 cm). Left and right margins are asked on a later page. Leave it at 0 if the stickers touch.';
    q('Gap').placeholder = '0';
    q('Width').title = 'Width of the whole liner: the sticker plus the unused edge on the left and right. The sticker width is worked out from it.';
    // Common gaps in a dropdown beside the Gap box. Values are kept in mm and labelled in the current unit.
    const GAP_PRESETS = [0, 1, 2, 3, 5], DEFAULT_GAP_MM = 2;
    const gapSelect = document.createElement('select');
    gapSelect.id = 'nwZplGapPreset';
    gapSelect.setAttribute('aria-label', 'Common gap values');
    gapSelect.title = 'Pick a common gap. Choose Other to type your own value.';
    q('Gap').closest('.nw-size-field')?.append(gapSelect);

    let ticket = 0, reading = false, unit = 'mm', lastMedia = null, ruler = null, widthToSave = false, widthTyped = false;
    let heightMode = 'printer';
    function setSizeMode(mode) {
      heightMode = mode === 'custom' ? 'custom' : 'printer';
      // The Height box is always editable. A value from the printer is only a starting point.
      q('Height').readOnly = false;
      q('Height').tabIndex = mode === 'custom' ? 0 : -1;
      q('Height').title = heightMode === 'printer' ? 'Height of one liner step: the sticker height measured by the printer plus the gap.' : 'Height of one liner step: the sticker height plus the gap.';
    }
    setSizeMode('printer');
    // Keeps the exact mm behind each box, so switching units back and forth never rounds the size away.
    const exact = {};
    const sizeMm = id => exact[id]?.text === q(id).value ? exact[id].mm : toMm(q(id).value, unit, q('Dpi').value);
    const showSize = (id, mm) => { q(id).value = Number.isFinite(mm) ? toUnit(mm, unit, q('Dpi').value) : q(id).value; exact[id] = { text: q(id).value, mm }; };
    const clearSize = id => { q(id).value = ''; delete exact[id]; };
    // 0.2 cm (0.1 top + 0.1 bottom) is the usual gap, so it is the default.
    function syncGapPresets() {
      const current = sizeMm('Gap');
      const shown = Number.isFinite(current) ? current : 0;
      const dpi = q('Dpi').value;
      const options = GAP_PRESETS.map(mm => {
        const option = document.createElement('option');
        option.value = String(mm);
        option.textContent = mm === 0 ? '0 (touching)' : `${toUnit(mm, unit, dpi)} ${UNITS[unit].label}${mm === DEFAULT_GAP_MM ? ' · usual' : ''}`;
        return option;
      });
      const other = document.createElement('option');
      other.value = 'other';
      other.textContent = 'Other…';
      gapSelect.replaceChildren(...options, other);
      gapSelect.value = GAP_PRESETS.includes(shown) ? String(shown) : 'other';
    }
    gapSelect.onchange = () => {
      if (gapSelect.value === 'other') { q('Gap').focus(); q('Gap').select(); return; }
      showSize('Gap', Number(gapSelect.value));
      onChange();
    };
    let foundPrinters = [], connectedIp = '';
    const ipConnectedBadge = document.createElement('span');
    ipConnectedBadge.id = 'nwZplIpConnected';
    ipConnectedBadge.className = 'nw-zpl-ip-connected';
    ipConnectedBadge.hidden = true;
    ipConnectedBadge.setAttribute('role', 'img');
    const printerNameLine = document.createElement('p');
    printerNameLine.id = 'nwZplPrinterName';
    printerNameLine.className = 'nw-zpl-printer-name';
    printerNameLine.hidden = true;
    ipRow.querySelector('.nw-zpl-ip').insertAdjacentElement('afterend', ipConnectedBadge);
    ipRow.insertAdjacentElement('afterend', printerNameLine);
    const menuIcons = {
      connectedCheck: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="#078a52"/><path d="m6.25 10.15 2.4 2.35 5.1-5.35" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      check: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5"/><path d="m5.2 8.2 2 2 3.6-3.9"/></svg>',
      clock: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.2"/><path d="M8 4.6V8l2.3 1.6"/></svg>',
      printer: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 6V2.8h7V6"/><rect x="2.5" y="6" width="11" height="5" rx="1"/><path d="M4.5 9.8h7v3.4h-7z"/></svg>',
      pencil: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13l.6-2.7 6.9-6.9 2.1 2.1-6.9 6.9z"/></svg>'
    };
    ipConnectedBadge.innerHTML = menuIcons.connectedCheck;
    let connectedPrinterName = '';
    const printerDisplayName = ip => connectedPrinterName || lastMedia?.model || printers().find(printer => printer.ip === ip)?.name || '';
    function syncConnectionIndicator() {
      const ip = q('Ip').value.trim();
      const linked = !reading && validIp(ip) && connectedIp === ip && q('Dpi').value !== '';
      ipConnectedBadge.hidden = !linked;
      ipConnectedBadge.setAttribute('aria-label', linked ? `Connected to ${printerDisplayName(ip) || ip}` : '');
      const name = linked ? printerDisplayName(ip) : '';
      printerNameLine.textContent = name;
      printerNameLine.hidden = !name;
      q('Ip').closest('.nw-zpl-ip').classList.toggle('is-connected', linked);
    }
    const menuText = (ip, name) => { const text = document.createElement('span'); text.className = 'nw-zpl-menu-text'; text.append(ip); if (name) { const small = document.createElement('small'); small.textContent = name; text.append(small); } return text; };
    const menuItem = (ip, name, icon, current) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'nw-zpl-menu-item' + (current ? ' is-current' : '');
      item.dataset.ip = ip;
      item.setAttribute('aria-current', current ? 'true' : 'false');
      item.innerHTML = icon;
      item.append(menuText(ip, name));
      item.onclick = () => choosePrinter(ip, name);
      return item;
    };
    const menuLabel = text => { const label = document.createElement('div'); label.className = 'nw-zpl-menu-label'; label.textContent = text; return label; };
    function resetIpState() {
      ticket++; reading = false; lastMedia = null; widthToSave = false;
      if (heightMode === 'printer') { widthTyped = false; clearSize('Height'); }
      q('Dpi').value = ''; connectedIp = ''; connectedPrinterName = '';
      disarmSave();
      status('');
      q('Read').disabled = q('Calibrate').disabled = q('SaveWidth').disabled = q('Refresh').disabled = false;
      syncConnectionIndicator();
    }
    function choosePrinter(ip, name) {
      menuOpen(false);
      clearTimeout(connectTimer);
      if (q('Ip').value.trim() !== ip) { q('Ip').value = ip; resetIpState(); }
      keepAddress(ip, name);
      void read(false);
    }
    let menuAnchor = null;
    const menuIpHost = () => q('Ip').closest('.nw-zpl-ip');
    function positionPrinterMenu() {
      const list = q('PrinterList');
      if (list.hidden) return;
      const rect = q('Ip').getBoundingClientRect();
      const width = Math.max(Math.round(rect.width), 300);
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
      const maxHeight = Math.min(320, window.innerHeight - 16);
      const spaceBelow = window.innerHeight - rect.bottom - 8;
      const spaceAbove = rect.top - 8;
      const openUp = spaceBelow < 200 && spaceAbove > spaceBelow;
      const height = Math.min(maxHeight, openUp ? spaceAbove : spaceBelow);
      list.style.left = `${left}px`;
      list.style.width = `${width}px`;
      list.style.maxHeight = `${height}px`;
      list.style.top = openUp ? `${Math.max(8, rect.top - height - 4)}px` : `${rect.bottom + 4}px`;
    }
    function attachPrinterMenuPortal() {
      const list = q('PrinterList');
      if (list.dataset.portal === 'body') return;
      menuAnchor = { parent: list.parentElement, next: list.nextSibling };
      document.body.append(list);
      list.dataset.portal = 'body';
      list.classList.add('nw-zpl-menu-floating');
    }
    function detachPrinterMenuPortal() {
      const list = q('PrinterList');
      if (list.dataset.portal !== 'body' || !menuAnchor) return;
      menuAnchor.parent.insertBefore(list, menuAnchor.next);
      menuAnchor = null;
      delete list.dataset.portal;
      list.classList.remove('nw-zpl-menu-floating');
      list.style.cssText = '';
    }
    function menuOpen(open) {
      const list = q('PrinterList');
      if (open) {
        attachPrinterMenuPortal();
        list.hidden = false;
        positionPrinterMenu();
        q('Pick').setAttribute('aria-expanded', 'true');
        window.addEventListener('resize', positionPrinterMenu);
        window.addEventListener('scroll', positionPrinterMenu, true);
        document.addEventListener('pointerdown', closeOnOutside, true);
      } else {
        list.hidden = true;
        q('Pick').setAttribute('aria-expanded', 'false');
        window.removeEventListener('resize', positionPrinterMenu);
        window.removeEventListener('scroll', positionPrinterMenu, true);
        document.removeEventListener('pointerdown', closeOnOutside, true);
        detachPrinterMenuPortal();
      }
    }
    function closeOnOutside(event) {
      const list = q('PrinterList'), host = menuIpHost();
      if (list.contains(event.target) || host?.contains(event.target)) return;
      menuOpen(false);
    }
    const showPrinterList = (loading = false) => {
      const list = q('PrinterList'), typed = q('Ip').value.trim();
      const recents = printers();
      const recentIps = new Set(recents.map(printer => printer.ip));
      const head = document.createElement('div');
      head.className = 'nw-zpl-menu-status' + (connectedIp ? ' is-connected' : '');
      if (connectedIp) {
        head.innerHTML = menuIcons.check;
        const text = document.createElement('span');
        text.append('Connected to ');
        const strong = document.createElement('b');
        strong.textContent = connectedIp;
        text.append(strong);
        head.append(text);
      } else {
        const text = document.createElement('span');
        text.textContent = 'Not connected';
        head.append(text);
      }
      const rows = [head];
      if (recents.length) {
        rows.push(menuLabel('Recent IP'));
        for (const printer of recents) rows.push(menuItem(printer.ip, printer.name, menuIcons.clock, printer.ip === typed));
      }
      rows.push(menuLabel('Printers on LAN'));
      if (loading) {
        const row = document.createElement('div');
        row.className = 'nw-zpl-loading';
        row.textContent = 'Loading…';
        rows.push(row);
      } else if (!foundPrinters.length) {
        const empty = document.createElement('div');
        empty.className = 'nw-zpl-menu-empty';
        empty.textContent = 'No Zebra printer found on this network (search uses SNMP; it will not wake non-Zebra printers on port 9100)';
        rows.push(empty);
      } else {
        for (const printer of foundPrinters) if (!recentIps.has(printer.ip)) rows.push(menuItem(printer.ip, printer.name, menuIcons.printer, printer.ip === typed));
      }
      if (!loading) {
        const search = document.createElement('button');
        search.type = 'button';
        search.className = 'nw-zpl-menu-footer nw-zpl-menu-search';
        search.innerHTML = menuIcons.printer;
        const searchText = document.createElement('span');
        searchText.textContent = 'Search for printers on this network…';
        search.append(searchText);
        search.onclick = event => { event.stopPropagation(); void runNetworkSearch(); };
        rows.push(search);
      }
      const footer = document.createElement('button');
      footer.type = 'button';
      footer.className = 'nw-zpl-menu-footer';
      footer.innerHTML = menuIcons.pencil;
      const footerText = document.createElement('span');
      footerText.textContent = 'Enter IP Address…';
      footer.append(footerText);
      footer.onclick = () => { menuOpen(false); q('Ip').focus(); q('Ip').select(); };
      rows.push(footer);
      list.replaceChildren(...rows);
      if (!list.hidden) positionPrinterMenu();
    };
    async function runNetworkSearch() {
      if (!active() || q('PrinterList').hidden) return;
      showPrinterList(true);
      q('Discovery').hidden = false;
      q('Discovery').textContent = 'Looking for printers on this network…';
      let result;
      try { result = await window.zebra.printerDiscover(); }
      catch (error) { result = { ok: false, error: error.message }; }
      if (q('PrinterList').hidden) return;
      foundPrinters = result?.ok ? result.printers || [] : [];
      showPrinterList();
      q('Discovery').textContent = result?.ok ? (foundPrinters.length ? `Found ${foundPrinters.length} Zebra printer${foundPrinters.length === 1 ? '' : 's'}.` : 'No Zebra printer found via SNMP. Type its IP or enable SNMP on the printer.') : `Could not look for printers (${result?.error || 'unknown error'})`;
    }
    const printers = () => knownPrinters().map(printerRecord).filter(Boolean);
    const keepAddress = (ip, name) => { if (!validIp(ip)) return; rememberPrinter(ip, name); };
    const active = () => modes.querySelector('#nwMethodZpl').checked;
    const connectionValues = () => {
      const ip = String(q('Ip').value || '').trim(), dpi = Number(q('Dpi').value);
      if (!validIp(ip)) return { ok: false, incomplete: true, error: 'Enter the printer IP address, for example 192.168.1.5' };
      if (!Number.isInteger(dpi) || dpi < 72 || dpi > 2400) return { ok: false, incomplete: true, error: 'Read the printer to get its resolution (dpi)' };
      return { ok: true, ip, dpi };
    };
    // The Width and Height boxes hold the whole liner. The sticker is the liner minus the side edges (width) or minus the gap (height).
    const edgesMm = () => { const edges = Number(sideEdgesMm()); return Number.isFinite(edges) && edges > 0 ? edges : 0; };
    const gapOrZero = () => { const gap = sizeMm('Gap'); return Number.isFinite(gap) ? gap : 0; };
    const stickerWidth = () => sizeMm('Width') - edgesMm();
    const stickerHeight = () => sizeMm('Height') - gapOrZero();
    // The margins and the gap are cut out of the liner, so they can never be as large as the liner itself.
    const showLength = mm => `${toUnit(mm, unit, q('Dpi').value)} ${UNITS[unit].label}`;
    function relationError() {
      const liner = sizeMm('Width'), height = sizeMm('Height'), gap = sizeMm('Gap'), edges = edgesMm();
      if (Number.isFinite(liner) && edges > 0 && edges >= liner) return { ok: false, field: 'Width', error: `The left and right margins (${showLength(edges)} together) are not smaller than the width (${showLength(liner)}). Reduce the margins or increase the width.` };
      if (Number.isFinite(height) && Number.isFinite(gap) && gap > 0 && gap >= height) return { ok: false, field: 'Gap', error: `The gap (${showLength(gap)}) is not smaller than the height (${showLength(height)}). Reduce the gap or increase the height.` };
      return null;
    }
    const values = () => relationError() || checkValues({ ip: q('Ip').value, dpi: q('Dpi').value, width_mm: stickerWidth(), height_mm: stickerHeight(), gap_mm: sizeMm('Gap') });
    const partialDims = () => ({ width_mm: stickerWidth(), height_mm: stickerHeight(), gap_mm: sizeMm('Gap'), dpi: Number(q('Dpi').value) });
    const onSizeStep = () => !labelSizeOnSideEdges || wizardStep() === 4;
    const READY_AUTO_MS = 6500;
    let readyDismissed = false, readyTimer = 0;
    function dismissReadyBanner() {
      readyDismissed = true;
      clearTimeout(readyTimer);
      readyTimer = 0;
      q('Ready').hidden = true;
    }
    function updateReadyBanner(labelReady) {
      const show = active() && !reading && labelReady;
      if (!show) {
        readyDismissed = false;
        clearTimeout(readyTimer);
        readyTimer = 0;
        q('Ready').hidden = true;
        return;
      }
      if (readyDismissed) {
        q('Ready').hidden = true;
        return;
      }
      if (q('Ready').hidden) {
        q('Ready').hidden = false;
        clearTimeout(readyTimer);
        readyTimer = setTimeout(dismissReadyBanner, READY_AUTO_MS);
      }
    }
    const onChange = () => {
      syncGapPresets();
      // The printer measures the sticker; the Height box shows the liner step, so it follows the gap.
      if (heightMode === 'printer' && lastMedia?.fromPrinter && Number.isFinite(Number(lastMedia.height_mm)) && Number.isFinite(sizeMm('Gap'))) showSize('Height', Number(lastMedia.height_mm) + sizeMm('Gap'));
      const conn = connectionValues(), v = values();
      updateReadyBanner(onSizeStep() && v.ok);
      if (active() && !reading) {
        if (onSizeStep()) {
          if (!v.ok && !v.incomplete) { status(v.error); problem = true; if (v.field) markInvalid(q(v.field)); }
          else if (!v.ok) { status(`Still needed: ${v.error}`, 'info'); hinted = true; }
          else if (problem || hinted) status('');
        } else if (!conn.ok && !conn.incomplete) { status(conn.error); problem = true; }
        else if (!conn.ok) { status(`Still needed: ${conn.error}`, 'info'); hinted = true; }
        else if (problem || hinted) status('');
      }
      syncConnectionIndicator();
      notifyChange();
    };
    let problem = false, hinted = false;
    const status = (text, state = false) => { problem = false; hinted = false; q('Status').textContent = text; q('Status').dataset.state = state === 'info' ? 'info' : state ? 'ok' : 'warn'; };
    // Called when the user presses Next or Finish with an incomplete size: say what is missing next to the printer and point at the box.
    function placeLabelSize(host) {
      const dock = host || sizeDock;
      // Moving the boxes drops keyboard focus, so a box that is already in place is left alone (render runs on every keystroke).
      const target = host || sizeDock;
      if (fields.parentElement !== target || saveRow.parentElement !== target) {
        target.replaceChildren();
        target.append(fields, saveRow);
      }
      sizeDock.hidden = true;
      queueMicrotask(() => document.dispatchEvent(new Event('change')));
    }
    function markInvalid(node) {
      if (!node?.setAttribute) return;
      node.setAttribute('aria-invalid', 'true');
      node.addEventListener('input', () => node.removeAttribute('aria-invalid'), { once: true });
    }
    // Keeps the red outline on the box that is wrong, also when the cause was changed somewhere else (for example a margin).
    function syncValidity() {
      if (!active() || !onSizeStep()) return;
      const v = values();
      // A box that is only empty keeps the red outline set by Next until it is typed in, so it is not cleared here.
      if (v.incomplete) return;
      for (const id of ['Width', 'Height', 'Gap']) q(id).removeAttribute('aria-invalid');
      if (!v.ok) { status(v.error); problem = true; if (v.field) markInvalid(q(v.field)); }
      else if (problem) status('');
    }
    function reportProblem() {
      const onPrinter = !onSizeStep();
      const v = onPrinter ? connectionValues() : values();
      if (v.ok) return;
      status(v.error, onPrinter && v.incomplete ? 'info' : 'warn');
      problem = true;
      const target = onPrinter
        ? (!validIp(q('Ip').value.trim()) ? q('Ip') : q('Dpi').value === '' ? q('Refresh') : q('Ip'))
        : (v.field ? q(v.field) : Number.isNaN(sizeMm('Width')) ? q('Width')
          : Number.isNaN(sizeMm('Height')) ? q('Height')
            : Number.isNaN(sizeMm('Gap')) ? q('Gap')
              : q('Dpi').value === '' ? q('Refresh') : q('Width'));
      markInvalid(target);
      target.focus?.();
      target.scrollIntoView?.({ block: 'nearest' });
    }
    function fill(media) {
      const width = sizeMm('Width'), height = sizeMm('Height'), gap = sizeMm('Gap');
      // The dpi box only ever shows what a printer reported.
      q('Dpi').value = media.fromPrinter ? String(media.dpi) : '';
      // The width is never filled in: the printer only stores a setting, so the user measures it. A typed width stays.
      if (!widthTyped) clearSize('Width');
      else if (Number.isFinite(width)) showSize('Width', width);
      if (heightMode === 'printer') {
        if (media.fromPrinter) showSize('Height', Number(media.height_mm) + (Number.isFinite(gap) ? gap : 0)); else clearSize('Height');
      } else if (Number.isFinite(height)) showSize('Height', height);
      if (Number.isFinite(gap)) showSize('Gap', gap);
    }
    // The printer can measure only the label length. Its width is a stored setting that does not follow a new roll.
    const showMedia = () => {
      const show = mm => toUnit(mm, unit, lastMedia.dpi), size = mm => `${show(mm)} ${UNITS[unit].label}`;
      if (lastMedia.calibrated) status(ruler?.ok ? `Calibrated: height ${size(lastMedia.height_mm)}. Read the ruler label that was printed and type the width.` : `Calibrated: height ${size(lastMedia.height_mm)}. The ruler did not print (${ruler?.error || 'unknown error'}); measure the width yourself.`, !!ruler?.ok);
      else {
        const heightNote = `${lastMedia.dpi} dpi · sticker height ${size(lastMedia.height_mm)}`;
        // The printer page only confirms the connection; the label height is explained on the size page.
        status(labelSizeOnSideEdges && !onSizeStep() ? `${lastMedia.dpi} dpi · sticker height ${size(lastMedia.height_mm)}` : `${lastMedia.model} · ${heightNote}`, true);
      }
    };
    function changeUnit(next) {
      const width = sizeMm('Width'), height = sizeMm('Height'), gap = sizeMm('Gap');
      unit = UNITS[next] ? next : 'mm';
      showSize('Width', width);
      showSize('Height', height);
      if (Number.isFinite(gap)) showSize('Gap', gap);
      syncGapPresets();
      if (lastMedia) showMedia();
    }
    function sync() {
      printerLabel.hidden = active();
      picker.hidden = active();
      connection.hidden = !active();
      printerGrid.dataset.mode = active() ? 'zpl' : 'driver';
      panel.hidden = !active();
      // A hidden required box blocks the whole wizard form (Finish does nothing), so Width is required only for ZPL.
      const width = q('Width');
      if (width) { width.required = active(); width.setAttribute('aria-required', String(active())); }
      onChange();
    }
    async function read(calibrate) {
      clearTimeout(connectTimer);
      const ip = q('Ip').value.trim();
      if (!validIp(ip)) { status('Enter the printer IP address, or choose one already used'); return; }
      keepAddress(ip);
      const current = ++ticket;
      disarmSave();
      widthToSave = false;
      reading = true; q('Read').disabled = q('Calibrate').disabled = q('SaveWidth').disabled = q('Refresh').disabled = true;
      status(calibrate ? 'Calibrating and reading…' : 'Reading from the printer…');
      onChange();
      let result;
      try { result = await window.zebra.printerDetect({ ip, port: 9100, calibrate, mediaType: q('Media').value }); }
      catch (error) { result = { ok: false, error: error.message }; }
      if (current !== ticket) return;
      reading = false; q('Read').disabled = q('Calibrate').disabled = q('SaveWidth').disabled = q('Refresh').disabled = false;
      if (result?.ok) {
        if (calibrate) setSizeMode('printer');
        fill({ ...result.media, fromPrinter: true });
        lastMedia = { ...result.media, calibrated: !!calibrate };
        // Calibrate means new stock: leave the width empty so an old value is not accepted by mistake. The ruler is in mm.
        if (calibrate) { ruler = result.ruler; widthToSave = true; window.setMeasurementUnit?.('mm'); changeUnit('mm'); onUnitChange(unit); widthTyped = false; q('Width').value = ''; delete exact.Width; q('Width').focus(); }
        keepAddress(ip, result.media.model);
        connectedIp = ip;
        connectedPrinterName = String(result.media.model || '').trim();
        showMedia();
      } else {
        lastMedia = null;
        connectedIp = '';
        connectedPrinterName = '';
        q('Dpi').value = '';
        if (heightMode === 'printer') clearSize('Height');
        status(`Could not read the printer (${result?.error || 'unknown error'}). A new document needs the resolution from the printer.`);
      }
      onChange();
    }
    // Writing changes the printer for everyone, so the first click only asks; the second one writes. No native confirm box:
    // it can leave the window without keyboard focus.
    let armed = '';
    function disarmSave() { armed = ''; q('SaveWidth').textContent = 'Save width to printer'; }
    async function saveWidth() {
      const v = values();
      if (!v.ok) { disarmSave(); status(v.error); return; }
      const linerWidth = sizeMm('Width'), size = `${toUnit(linerWidth, unit, v.dpi)} ${UNITS[unit].label}`, key = v.ip + '|' + linerWidth;
      if (armed !== key) {
        armed = key;
        q('SaveWidth').textContent = 'Click again to confirm';
        status(`This sets the print width of ${v.ip} to ${size} and saves the printer's current settings. It affects everyone who uses this printer.`);
        return;
      }
      disarmSave();
      const current = ++ticket;
      reading = true; q('Read').disabled = q('Calibrate').disabled = q('SaveWidth').disabled = q('Refresh').disabled = true;
      status('Saving the width to the printer…');
      onChange();
      let result;
      try { result = await window.zebra.printerSetWidth({ ip: v.ip, port: 9100, width_mm: linerWidth }); }
      catch (error) { result = { ok: false, error: error.message }; }
      if (current !== ticket) return;
      reading = false; q('Read').disabled = q('Calibrate').disabled = q('SaveWidth').disabled = q('Refresh').disabled = false;
      lastMedia = null;
      if (result?.ok) {
        widthToSave = false;
        showSize('Width', result.saved.width_mm);
        status(`Saved to the printer: width ${toUnit(result.saved.width_mm, unit, q('Dpi').value)} ${UNITS[unit].label}`, true);
      } else status(`Could not save the width (${result?.error || 'unknown error'})`);
      onChange();
    }
    q('SaveWidth').onclick = saveWidth;
    // Finish after a calibration stores the entered width, so the next read of the same stock gets all three values.
    async function commitWidth() {
      if (!active() || !widthToSave) return { ok: true };
      const v = values();
      if (!v.ok) return v;
      let result;
      try { result = await window.zebra.printerSetWidth({ ip: v.ip, port: 9100, width_mm: sizeMm('Width') }); }
      catch (error) { result = { ok: false, error: error.message }; }
      if (!result?.ok) return { ok: false, error: `Could not save the width to the printer (${result?.error || 'unknown error'})` };
      widthToSave = false;
      return { ok: true };
    }
    for (const id of ['Ip', 'Width', 'Gap']) q(id).addEventListener('input', disarmSave);
    modes.addEventListener('change', () => {
      sync();
      if (active() && validIp(q('Ip').value)) void read(false);
    });
    q('Read').onclick = q('Refresh').onclick = () => read(false);
    q('Width').addEventListener('input', () => { widthTyped = true; if (heightMode === 'printer') setSizeMode('custom'); });
    // Typing in Height keeps the typed value: a later read from the printer must not overwrite it.
    q('Height').addEventListener('input', () => { if (heightMode === 'printer') setSizeMode('custom'); });
    q('Calibrate').onclick = () => read(true);
    q('Media').onchange = disarmSave;
    q('Ip').addEventListener('change', () => { const ip = q('Ip').value.trim(); if (!validIp(ip)) return; keepAddress(ip); void read(false); });
    q('Ip').addEventListener('blur', () => { const ip = q('Ip').value.trim(); if (validIp(ip)) keepAddress(ip); });
    for (const id of ['Ip', 'Width', 'Height', 'Gap']) q(id).addEventListener('input', onChange);
    for (const id of ['Width', 'Height', 'Gap']) {
      q(id).addEventListener('input', dismissReadyBanner);
      q(id).addEventListener('change', dismissReadyBanner);
    }
    gapSelect.addEventListener('change', dismissReadyBanner);
    // A finished address connects by itself. Pausing avoids connecting to each octet while the address is still being typed.
    let connectTimer = 0;
    q('Ip').addEventListener('keydown', event => { if (event.key === 'Escape') menuOpen(false); });
  q('Ip').addEventListener('input', () => {
      clearTimeout(connectTimer);
      resetIpState();
      if (!q('PrinterList').hidden) showPrinterList();
      q('Discovery').hidden = true;
      onChange();
    });
    q('Pick').onclick = async () => {
      if (!q('PrinterList').hidden) { menuOpen(false); return; }
      menuOpen(true);
      showPrinterList(false);
      q('Discovery').hidden = !foundPrinters.length;
      if (foundPrinters.length) q('Discovery').textContent = `Found ${foundPrinters.length} printer${foundPrinters.length === 1 ? '' : 's'}.`;
    };
    document.addEventListener('measurement-unit-changed', event => {
      if (!section.isConnected) return;
      changeUnit(event.detail.unit);
      if (active()) onUnitChange(unit);
      onChange();
    });
    function reset() {
      ticket++; reading = false;
      readyDismissed = false;
      clearTimeout(readyTimer);
      readyTimer = 0;
      q('Ready').hidden = true;
      clearTimeout(connectTimer);
      // After a ZPL document the page opens on ZPL and reads the printer without being asked.
      const startZpl = savedZpl() && validIp(savedIp());
      modes.querySelector(startZpl ? '#nwMethodZpl' : '#nwMethodDriver').checked = true;
      widthTyped = false;
      q('Read').disabled = q('Calibrate').disabled = q('SaveWidth').disabled = q('Refresh').disabled = false;
      disarmSave();
      foundPrinters = [];
      connectedIp = '';
      menuOpen(false);
      q('Discovery').hidden = true;
      q('Ip').value = validIp(savedIp()) ? String(savedIp()).trim() : '';
      unit = UNITS[savedUnit()] ? savedUnit() : 'mm';
      lastMedia = null;
      widthToSave = false;
      setSizeMode('printer');
      showSize('Gap', DEFAULT_GAP_MM);
      fill(PRESET);
      status('The printer has not been read yet');
      sync();
      if (startZpl) void read(false);
    }
    showSize('Gap', DEFAULT_GAP_MM);
    syncGapPresets();
    queueMicrotask(() => document.dispatchEvent(new Event('change')));
    return { active, syncValidity, values, connectionValues, partialDims, placeLabelSize, reset, commitWidth, reportProblem, busy: () => reading };
  }
  window.ZplWizard = { PRESET, UNITS, validIp, checkValues, toUnit, toMm, rememberPrinter, knownPrinters, mount };
})();
