'use strict';
// New Document Wizard, "Select the Printer" page: choose between a Windows printer and ZPL over LAN. For ZPL the
// page size comes from the printer; when it cannot be read, the user edits the preset values.
(() => {
  // Zebra ZT411 600 dpi with 76 x 125 mm stock: used until the printer has been read.
  const PRESET = Object.freeze({ dpi: 600, width_mm: 76, height_mm: 125 });
  const validIp = ip => /^\d{1,3}(?:\.\d{1,3}){3}$/.test(String(ip || '').trim()) && String(ip).trim().split('.').every(part => Number(part) <= 255);
  function checkValues(input = {}) {
    const ip = String(input.ip || '').trim(), dpi = Number(input.dpi), width = Number(input.width_mm), height = Number(input.height_mm);
    if (!validIp(ip)) return { ok: false, error: 'Enter the printer IP address, for example 192.168.1.5' };
    if (!Number.isInteger(dpi) || dpi < 72 || dpi > 2400) return { ok: false, error: 'Read the printer to get its resolution (dpi)' };
    if (Number.isNaN(width)) return { ok: false, error: 'Measure the label width and enter it in the Width box' };
    if (!(width >= 5 && width <= 300) ||!(height >= 5 && height <= 1000)) return { ok: false, error: 'The label size is not valid (width 5-300 mm, height 5-1000 mm)' };
    return { ok: true, ip, dpi, width_mm: width, height_mm: height };
  }
  // The size boxes use the same units as System Settings; everything else keeps working in mm. A dot depends on the dpi.
  const UNITS = Object.freeze(Object.fromEntries([['mm', 1, 2], ['cm', 10, 3], ['in', 25.4, 4], ['mil', 0.0254, 1], ['pt', 25.4 / 72, 2], ['dots', 0, 0]].map(([key, factor, digits]) => [key, Object.freeze({ factor, label: key, digits })])));
  const mmPer = (unit, dpi) => unit === 'dots' ? 25.4 / (Number(dpi) || PRESET.dpi) : UNITS[unit].factor;
  const toUnit = (mm, unit, dpi) => String(Number((Number(mm) / mmPer(unit, dpi)).toFixed(UNITS[unit].digits)));
  const toMm = (text, unit, dpi) => String(text).trim() === '' ? NaN : Number((Number(text) * mmPer(unit, dpi)).toFixed(6));
  if (typeof module !== 'undefined' && module.exports) module.exports = { PRESET, UNITS, validIp, checkValues, toUnit, toMm };
  if (typeof document === 'undefined') return;

  function mount(section, { onChange, savedIp = () => '', savedUnit = () => 'mm', savedZpl = () => false, onUnitChange = () => {} }) {
    const printerLabel = section.querySelector('label[for="nwPrinter"]'), picker = section.querySelector('.nw-printer-picker');
    const modes = document.createElement('div');
    modes.className = 'nw-print-method';
    modes.innerHTML = '<label><input type="radio" name="nwPrintMethod" id="nwMethodDriver" value="driver" checked><span>Windows printer (Driver)</span></label><label><input type="radio" name="nwPrintMethod" id="nwMethodZpl" value="zpl"><span>ZPL over LAN (Zebra)</span></label>';
    const panel = document.createElement('div');
    panel.id = 'nwZplPanel';
    panel.hidden = true;
    panel.innerHTML = '<div class="nw-zpl-row"><label for="nwZplIp">Printer IP</label><input id="nwZplIp" type="text" placeholder="192.168.1.5" autocomplete="off"></div><div class="nw-zpl-row"><button type="button" id="nwZplRead" data-q-action-styled="true">Read from printer</button><button type="button" id="nwZplCalibrate" data-q-action-styled="true">Calibrate (new labels)</button></div><div class="nw-zpl-row"><label for="nwZplDpi">dpi</label><input id="nwZplDpi" type="text" readonly tabindex="-1" placeholder="—" title="Read from the printer"><label for="nwZplWidth">Width</label><input id="nwZplWidth" type="text" inputmode="decimal"><label for="nwZplHeight">Height</label><input id="nwZplHeight" type="text" readonly tabindex="-1" placeholder="—" title="Calibrated length read from the printer"><button type="button" id="nwZplRefresh" data-q-action-styled="true" title="Read dpi and height from the printer" aria-label="Read dpi and height from the printer">&#8635;</button><label for="nwZplUnit">Unit</label><select id="nwZplUnit"><option value="mm">mm</option><option value="cm">cm</option><option value="in">in</option><option value="mil">mil</option><option value="pt">pt</option><option value="dots">dots</option></select></div><div class="nw-zpl-row"><button type="button" id="nwZplSaveWidth" data-q-action-styled="true">Save width to printer</button></div><p id="nwZplStatus" role="status" aria-live="polite"></p>';
    printerLabel.before(modes);
    picker.after(panel);
    const style = document.createElement('style');
    style.textContent = '#newLabelWizard .nw-print-method{display:flex;gap:18px;margin:0 0 6px}#newLabelWizard .nw-print-method label{justify-content:flex-start;gap:5px;margin:0}#newLabelWizard .nw-zpl-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:0 0 6px}#newLabelWizard .nw-zpl-row label{margin:0}#newLabelWizard .nw-zpl-row input{width:64px}#newLabelWizard #nwZplIp{width:140px}#newLabelWizard #nwZplUnit{width:80px!important;flex:0 0 80px}#newLabelWizard #nwZplDpi{width:56px}#newLabelWizard #nwZplDpi,#newLabelWizard #nwZplHeight{background:#eee;color:#444}#newLabelWizard .nw-zpl-row button{min-height:28px;padding:3px 10px;border:1px solid #aaa;border-radius:3px;background:#fff;color:#222;cursor:pointer}#newLabelWizard #nwZplRead,#newLabelWizard #nwZplCalibrate,#newLabelWizard #nwZplSaveWidth{display:none!important}#newLabelWizard #nwZplStatus{font-size:12px;color:#92400e}#newLabelWizard #nwZplStatus[data-state=ok]{color:#166534}';
    document.head.append(style);
    const q = id => panel.querySelector('#nwZpl' + id);
    let ticket = 0, reading = false, unit = 'mm', lastMedia = null, ruler = null, widthToSave = false, widthTyped = false;
    // Keeps the exact mm behind each box, so switching units back and forth never rounds the size away.
    const exact = {};
    const sizeMm = id => exact[id]?.text === q(id).value ? exact[id].mm : toMm(q(id).value, unit, q('Dpi').value);
    const showSize = (id, mm) => { q(id).value = Number.isFinite(mm) ? toUnit(mm, unit, q('Dpi').value) : q(id).value; exact[id] = { text: q(id).value, mm }; };
    const clearSize = id => { q(id).value = ''; delete exact[id]; };
    const active = () => modes.querySelector('#nwMethodZpl').checked;
    const values = () => checkValues({ ip: q('Ip').value, dpi: q('Dpi').value, width_mm: sizeMm('Width'), height_mm: sizeMm('Height') });
    const status = (text, ok = false) => { q('Status').textContent = text; q('Status').dataset.state = ok ? 'ok' : 'warn'; };
    function fill(media) {
      // The dpi box only ever shows what a printer reported.
      q('Dpi').value = media.fromPrinter ? String(media.dpi) : '';
      // The width is never filled in: the printer only stores a setting, so the user measures it. A typed width stays.
      if (!widthTyped) clearSize('Width');
      if (media.fromPrinter) showSize('Height', Number(media.height_mm)); else clearSize('Height');
    }
    // The printer can measure only the label length. Its width is a stored setting that does not follow a new roll.
    const showMedia = () => {
      const show = mm => toUnit(mm, unit, lastMedia.dpi), size = mm => `${show(mm)} ${UNITS[unit].label}`;
      if (lastMedia.calibrated) status(ruler?.ok ? `Calibrated: height ${size(lastMedia.height_mm)}. A millimetre ruler was printed. Enter the number where the label edge cuts it in the Width box. Finish saves that width in the printer.` : `Calibrated: height ${size(lastMedia.height_mm)}. The ruler did not print (${ruler?.error || 'unknown error'}). Measure the width yourself and enter it in the Width box. Finish saves it in the printer.`);
      else status(`Read from ${lastMedia.model}: ${lastMedia.dpi} dpi, calibrated height ${size(lastMedia.height_mm)}. Enter the label width.`, true);
    };
    function changeUnit(next) {
      const width = sizeMm('Width'), height = sizeMm('Height');
      unit = UNITS[next] ? next : 'mm';
      q('Unit').value = unit;
      showSize('Width', width);
      showSize('Height', height);
      if (lastMedia) showMedia();
    }
    function sync() {
      printerLabel.hidden = active();
      picker.hidden = active();
      panel.hidden = !active();
      onChange();
    }
    async function read(calibrate) {
      const ip = q('Ip').value.trim();
      if (!validIp(ip)) { status('Enter the printer IP address, for example 192.168.1.5'); return; }
      if (calibrate && armedCalibrate !== ip) {
        disarmSave();
        armedCalibrate = ip;
        q('Calibrate').textContent = 'Click again to confirm';
        status('This feeds blank labels, then prints a width ruler on one label.');
        return;
      }
      const current = ++ticket;
      disarmSave();
      widthToSave = false;
      reading = true; q('Read').disabled = q('Calibrate').disabled = q('SaveWidth').disabled = q('Refresh').disabled = true;
      status(calibrate ? 'Calibrating and reading…' : 'Reading from the printer…');
      let result;
      try { result = await window.zebra.printerDetect({ ip, port: 9100, calibrate }); }
      catch (error) { result = { ok: false, error: error.message }; }
      if (current !== ticket) return;
      reading = false; q('Read').disabled = q('Calibrate').disabled = q('SaveWidth').disabled = q('Refresh').disabled = false;
      if (result?.ok) {
        fill({ ...result.media, fromPrinter: true });
        lastMedia = { ...result.media, calibrated: !!calibrate };
        // Calibrate means new stock: leave the width empty so an old value is not accepted by mistake. The ruler is in mm.
        if (calibrate) { ruler = result.ruler; widthToSave = true; changeUnit('mm'); onUnitChange(unit); widthTyped = false; q('Width').value = ''; delete exact.Width; q('Width').focus(); }
        showMedia();
      } else lastMedia = null, q('Dpi').value = '', clearSize('Height'), status(`Could not read the printer (${result?.error || 'unknown error'}). A new document needs the resolution from the printer.`);
      onChange();
    }
    // Writing changes the printer for everyone, so the first click only asks; the second one writes. No native confirm box:
    // it can leave the window without keyboard focus.
    let armed = '', armedCalibrate = '';
    function disarmSave() { armed = armedCalibrate = ''; q('SaveWidth').textContent = 'Save width to printer'; q('Calibrate').textContent = 'Calibrate (new labels)'; }
    async function saveWidth() {
      const v = values();
      if (!v.ok) { disarmSave(); status(v.error); return; }
      const size = `${toUnit(v.width_mm, unit, v.dpi)} ${UNITS[unit].label}`, key = v.ip + '|' + v.width_mm;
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
      try { result = await window.zebra.printerSetWidth({ ip: v.ip, port: 9100, width_mm: v.width_mm }); }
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
      try { result = await window.zebra.printerSetWidth({ ip: v.ip, port: 9100, width_mm: v.width_mm }); }
      catch (error) { result = { ok: false, error: error.message }; }
      if (!result?.ok) return { ok: false, error: `Could not save the width to the printer (${result?.error || 'unknown error'})` };
      widthToSave = false;
      return { ok: true };
    }
    for (const id of ['Ip', 'Width']) q(id).addEventListener('input', disarmSave);
    modes.addEventListener('change', () => {
      sync();
      if (active() && validIp(q('Ip').value)) void read(false);
    });
    q('Read').onclick = q('Refresh').onclick = () => read(false);
    q('Width').addEventListener('input', () => { widthTyped = true; });
    q('Calibrate').onclick = () => read(true);
    q('Ip').addEventListener('change', () => { if (validIp(q('Ip').value)) void read(false); });
    for (const id of ['Ip', 'Width', 'Height']) q(id).addEventListener('input', onChange);
    // Another address is another printer: its dpi has to be read again.
    q('Ip').addEventListener('input', () => { ticket++; reading = false; lastMedia = null; widthToSave = false; widthTyped = false; q('Dpi').value = ''; clearSize('Height'); q('Read').disabled = q('Calibrate').disabled = q('SaveWidth').disabled = q('Refresh').disabled = false; onChange(); });
    q('Unit').addEventListener('change', () => { changeUnit(q('Unit').value); onUnitChange(unit); onChange(); });
    function reset() {
      ticket++; reading = false;
      // After a ZPL document the page opens on ZPL and reads the printer without being asked.
      const startZpl = savedZpl() && validIp(savedIp());
      modes.querySelector(startZpl ? '#nwMethodZpl' : '#nwMethodDriver').checked = true;
      widthTyped = false;
      q('Read').disabled = q('Calibrate').disabled = q('SaveWidth').disabled = q('Refresh').disabled = false;
      disarmSave();
      q('Ip').value = savedIp() || '';
      unit = UNITS[savedUnit()] ? savedUnit() : 'mm';
      q('Unit').value = unit;
      lastMedia = null;
      widthToSave = false;
      fill(PRESET);
      status('The printer has not been read yet');
      sync();
      if (startZpl) void read(false);
    }
    return { active, values, reset, commitWidth, busy: () => reading };
  }
  window.ZplWizard = { PRESET, UNITS, validIp, checkValues, toUnit, toMm, mount };
})();
