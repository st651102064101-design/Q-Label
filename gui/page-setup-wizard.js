'use strict';
// Page Setup Wizard (the Wizard... button in Page Setup). It edits the open document in place:
// Page Setup keeps its own Cancel/OK, so a wizard Finish can still be cancelled from there.
(() => {
  const button = document.getElementById('setupWizard');
  if (!button) return;
  const STEPS = ['Stock Selection', 'Items per Page', 'Dimensions', 'Finished'];
  const HELP = [
    'A Stock specifies the size of the page, and the size, number, and position of the items on the page. You may select a predefined Stock or specify your own custom settings.',
    'Most media has only a single item per page of stock. Some media have several: enter how many items are across and down the page.',
    'Enter the size of one item, the unused margins around the items and the gap between them.',
    'When you press Finish, these settings are applied to the current document. Use Cancel in Page Setup to undo them.',
  ];
  const dialog = document.createElement('dialog');
  dialog.id = 'pageSetupWizard';
  dialog.innerHTML = '<header><strong>Page Setup Wizard</strong><button type="button" id="psWizClose" aria-label="Close">x</button></header>'
    + '<form><div class="psw-body"><div class="psw-main"><h3 id="pswTitle"></h3><p id="pswHelp"></p>'
    + '<section data-step="0"><label><input type="radio" name="pswMode" value="custom"> Specify custom settings</label>'
    + '<label><input type="radio" name="pswMode" value="predefined" checked> Use a predefined stock</label>'
    + '<div class="psw-indent"><label>Category<select id="pswCategory"></select></label><label>Stock name<select id="pswStock" size="9"></select></label></div></section>'
    + '<section data-step="1" hidden><label>Items across (columns)<input id="pswCols" type="number" min="1" step="1"></label><label>Items down (rows)<input id="pswRows" type="number" min="1" step="1"></label></section>'
    + '<section data-step="2" hidden><label>Item width<input id="pswWidth" type="number" min="0" step="any"></label><label>Item height<input id="pswHeight" type="number" min="0" step="any"></label>'
    + '<label>Left margin<input id="pswLeft" type="number" min="0" step="any"></label><label>Top margin<input id="pswTop" type="number" min="0" step="any"></label>'
    + '<label>Gap across<input id="pswGapX" type="number" min="0" step="any"></label><label>Gap down<input id="pswGapY" type="number" min="0" step="any"></label></section>'
    + '<section data-step="3" hidden><pre id="pswSummary"></pre></section><p id="pswError" role="alert"></p></div>'
    + '<aside><svg id="pswPreview" viewBox="0 0 200 270" aria-label="Page preview"></svg><small id="pswSize"></small></aside></div>'
    + '<footer><button type="button" id="pswBack">&lt; Back</button><button type="button" id="pswNext">Next &gt;</button><button type="button" id="pswFinish">Finish</button><button type="button" id="pswCancel">Cancel</button></footer></form>';
  document.body.append(dialog);
  const style = document.createElement('style');
  style.textContent = '#pageSetupWizard{padding:0;border:1px solid #888;width:min(640px,94vw);font-size:12px}#pageSetupWizard::backdrop{background:rgba(0,0,0,.25)}'
    + '#pageSetupWizard>header{display:flex;justify-content:space-between;align-items:center;padding:6px 10px;border-bottom:1px solid var(--border,#ccc)}'
    + '#pageSetupWizard .psw-body{display:flex;gap:14px;padding:12px 14px;min-height:330px}#pageSetupWizard .psw-main{flex:1;min-width:0}'
    + '#pageSetupWizard h3{margin:0 0 6px;font-size:14px}#pageSetupWizard section{display:flex;flex-direction:column;gap:8px;margin-top:10px}#pageSetupWizard section[hidden]{display:none}'
    + '#pageSetupWizard label{display:flex;gap:8px;align-items:center;justify-content:space-between}#pageSetupWizard section[data-step="0"]>label{justify-content:flex-start}'
    + '#pageSetupWizard .psw-indent{display:flex;flex-direction:column;gap:6px;margin-left:22px}#pageSetupWizard .psw-indent[data-off=true]{opacity:.45;pointer-events:none}'
    + '#pageSetupWizard select[size]{width:100%;min-height:150px}#pageSetupWizard input[type=number]{width:110px}'
    + '#pageSetupWizard aside{width:200px;display:flex;flex-direction:column;align-items:center;gap:6px}#pageSetupWizard #pswPreview{width:200px;height:270px;background:#dbe6f5;border:1px solid #9aa5b1}#pageSetupWizard footer button svg{width:14px;height:14px}'
    + '#pageSetupWizard footer{display:flex;justify-content:flex-end;gap:8px;padding:8px 14px;border-top:1px solid var(--border,#ccc)}#pswError{color:#991b1b;margin:6px 0 0}#pswSummary{margin:0;white-space:pre-wrap;font:inherit}';
  document.head.append(style);

  const q = id => dialog.querySelector('#' + id);
  const catalog = () => window.QLabelStockCatalog;
  let step = 0;
  let state = null;
  const unit = () => (typeof measureUnit === 'function' ? measureUnit() : 'mm');
  const dpi = () => (typeof measureDpi === 'function' ? measureDpi() : 203);
  const toUnit = mm => (typeof mmToUnit === 'function' ? mmToUnit(mm, unit(), dpi()) : mm);
  const toMm = v => (typeof unitToMm === 'function' ? unitToMm(v, unit(), dpi()) : Number(v));
  const suffix = () => (typeof unitSuffix === 'function' ? unitSuffix(unit()) : 'mm');
  const usesPredefined = () => dialog.querySelector('[name=pswMode]:checked')?.value === 'predefined';
  const currentStock = () => (usesPredefined() ? catalog()?.getStock(q('pswCategory').value, q('pswStock').value) : null);
  const activeSteps = () => (usesPredefined() ? [0, 3] : [0, 1, 2, 3]);

  function readCustom() {
    const n = (id, fallback) => { const v = Number(q(id).value); return Number.isFinite(v) ? v : fallback; };
    return {
      cols: Math.max(1, Math.round(n('pswCols', 1))), rows: Math.max(1, Math.round(n('pswRows', 1))),
      width: toMm(n('pswWidth', 0)), height: toMm(n('pswHeight', 0)),
      left: toMm(n('pswLeft', 0)), top: toMm(n('pswTop', 0)), gapX: toMm(n('pswGapX', 0)), gapY: toMm(n('pswGapY', 0)),
    };
  }
  // Geometry the wizard would apply, in mm, from either the chosen stock or the custom fields.
  function geometry() {
    const stock = currentStock();
    if (stock) {
      return {
        name: stock.name, paperW: Number(stock.paper_width_mm), paperH: Number(stock.paper_height_mm), cols: Number(stock.columns) || 1, rows: Number(stock.rows) || 1,
        width: Number(stock.width_mm), height: Number(stock.height_mm), left: Number(stock.margin_left_mm) || 0, top: Number(stock.margin_top_mm) || 0,
        gapX: Number(stock.gap_x_mm) || 0, gapY: Number(stock.gap_y_mm) || 0, round: stock.shape === 1,
      };
    }
    const c = readCustom();
    return {
      name: 'Custom', ...c, round: false,
      paperW: c.width * c.cols + c.left * 2 + (c.cols - 1) * c.gapX, paperH: c.height * c.rows + c.top * 2 + (c.rows - 1) * c.gapY,
    };
  }
  const fmtSize = (w, h) => `${toUnit(w)} x ${toUnit(h)} ${suffix()}`;

  function drawPreview() {
    const g = geometry(), svg = q('pswPreview');
    if (!(g.paperW > 0 && g.paperH > 0)) { svg.innerHTML = ''; q('pswSize').textContent = ''; return; }
    const scale = Math.min(170 / g.paperW, 240 / g.paperH), pw = g.paperW * scale, ph = g.paperH * scale, x = (200 - pw) / 2, y = (270 - ph) / 2;
    let cells = '';
    for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
      const lx = x + (g.left + c * (g.width + g.gapX)) * scale, ly = y + (g.top + r * (g.height + g.gapY)) * scale, lw = g.width * scale, lh = g.height * scale;
      cells += g.round
        ? `<ellipse cx="${lx + lw / 2}" cy="${ly + lh / 2}" rx="${lw / 2}" ry="${lh / 2}" fill="#fff" stroke="#111" stroke-width=".8"/>`
        : `<rect x="${lx}" y="${ly}" width="${lw}" height="${lh}" rx="${Math.min(3, lw / 8)}" fill="#fff" stroke="#111" stroke-width=".8"/>`;
    }
    svg.innerHTML = `<rect x="${x}" y="${y}" width="${pw}" height="${ph}" fill="#f4f4f4" stroke="#555" stroke-width="1"/>${cells}`;
    q('pswSize').textContent = `Template Size: ${fmtSize(g.width, g.height)}`;
  }

  function fillStocks() {
    const group = q('pswCategory').value, list = q('pswStock'), keep = state?.stockName;
    list.replaceChildren(...(catalog()?.getStocks(group) || []).map(stock => { const o = document.createElement('option'); o.value = o.textContent = stock.name; return o; }));
    if (keep && [...list.options].some(o => o.value === keep)) list.value = keep; else if (list.options.length) list.selectedIndex = 0;
  }
  function initFields() {
    const page = editing.page || {};
    const set = (id, mm) => { q(id).value = toUnit(mm); };
    q('pswCols').value = Math.max(1, Number(page.columns) || 1); q('pswRows').value = Math.max(1, Number(page.rows) || 1);
    set('pswWidth', editing.width_mm); set('pswHeight', editing.height_mm);
    set('pswLeft', page.left_mm || 0); set('pswTop', page.top_mm || 0); set('pswGapX', page.gap_x_mm || 0); set('pswGapY', page.gap_y_mm || 0);
  }
  function summary() {
    const g = geometry(), lines = [`Stock: ${g.name}`, `Page size: ${fmtSize(g.paperW, g.paperH)}`, `Items: ${g.cols} across x ${g.rows} down`, `Item size: ${fmtSize(g.width, g.height)}`];
    if (g.left || g.top) lines.push(`Margins: left ${toUnit(g.left)}, top ${toUnit(g.top)} ${suffix()}`);
    if (g.gapX || g.gapY) lines.push(`Gaps: across ${toUnit(g.gapX)}, down ${toUnit(g.gapY)} ${suffix()}`);
    return lines.join('\n');
  }
  function validate() {
    q('pswError').textContent = '';
    if (usesPredefined()) { if (!currentStock()) return q('pswError').textContent = 'Choose a stock from the list.', false; return true; }
    const c = readCustom();
    if (!(c.width > 0 && c.height > 0)) return q('pswError').textContent = 'The item width and height must be greater than zero.', false;
    return true;
  }
  function render() {
    const order = activeSteps(), pos = order.indexOf(step), real = order[Math.max(0, pos)];
    q('pswTitle').textContent = STEPS[real]; q('pswHelp').textContent = HELP[real];
    dialog.querySelectorAll('section[data-step]').forEach(s => { s.hidden = Number(s.dataset.step) !== real; });
    dialog.querySelector('.psw-indent').dataset.off = String(!usesPredefined());
    if (real === 3) q('pswSummary').textContent = summary();
    q('pswBack').disabled = pos <= 0; q('pswNext').disabled = pos >= order.length - 1;
    drawPreview();
  }
  function go(delta) {
    const order = activeSteps();
    if (delta > 0 && !validate()) return;
    step = order[Math.min(order.length - 1, Math.max(0, order.indexOf(step) + delta))];
    render();
  }

  function apply() {
    if (!editing || !validate()) return false;
    readEditorIntoDraft(); pushSnapshot();
    const stock = currentStock();
    if (stock) {
      window.StockApply.applyCatalogStockToTemplate(editing, stock);
    } else {
      const c = readCustom(), page = editing.page || (editing.page = { enabled: true, manual_template: true });
      const cells = c.cols * c.rows;
      editing.width_mm = c.width; editing.height_mm = c.height;
      Object.assign(page, {
        rows: c.rows, columns: c.cols, left_mm: c.left, right_mm: c.left, top_mm: c.top, bottom_mm: c.top, gap_x_mm: c.gapX, gap_y_mm: c.gapY,
        width_mm: c.width * c.cols + c.left * 2 + (c.cols - 1) * c.gapX, height_mm: c.height * c.rows + c.top * 2 + (c.rows - 1) * c.gapY,
        manual_template: true, enabled: cells > 1 || c.left > 0 || c.top > 0 || !!page.enabled,
      });
      editing.stock = { ...(editing.stock || {}), name: 'Custom', type: editing.stock?.type || 'die-cut' };
    }
    refreshEditorUI(); touchEditor();
    if (typeof refreshPageSetup === 'function') refreshPageSetup();
    if (typeof renderStockList === 'function') renderStockList();
    window.dispatchEvent?.(new Event('qlabel-page-setup-wizard-applied'));
    return true;
  }

  function open() {
    if (!editing || dialog.open) return;
    const names = (catalog()?.getManufacturers() || []).filter(n => String(n).trim());
    const printer = window.getDocumentPrinter?.() || '';
    q('pswCategory').replaceChildren(...names.map(n => { const o = document.createElement('option'); o.value = o.textContent = n; return o; }));
    const known = catalog()?.getStock?.(editing.stock?.manufacturer, editing.stock?.name) ? editing.stock : null;
    q('pswCategory').value = known?.manufacturer || window.StockCatalogUi?.defaultStockCategoryForPrinter?.(printer, catalog()) || names[0] || '';
    state = { stockName: known?.name };
    fillStocks(); initFields();
    dialog.querySelector('[name=pswMode][value=predefined]').checked = !!names.length;
    dialog.querySelector('[name=pswMode][value=custom]').checked = !names.length;
    step = 0; q('pswError').textContent = ''; render(); dialog.showModal();
  }

  button.disabled = false; button.removeAttribute('aria-describedby'); button.title = 'Open the Page Setup Wizard';
  button.addEventListener('click', open);
  q('pswCategory').onchange = () => { state = null; fillStocks(); drawPreview(); };
  q('pswStock').onchange = drawPreview;
  dialog.querySelectorAll('[name=pswMode]').forEach(r => r.addEventListener('change', render));
  dialog.addEventListener('input', event => { if (event.target.matches('input[type=number]')) drawPreview(); });
  q('pswBack').onclick = () => go(-1);
  q('pswNext').onclick = () => go(1);
  q('pswFinish').onclick = () => { if (apply()) dialog.close('finish'); };
  q('pswCancel').onclick = q('psWizClose').onclick = () => dialog.close('cancel');
  dialog.querySelector('form').addEventListener('submit', event => event.preventDefault());
  // "Fit paper to layout": the print check refuses labels that do not fit the paper, so offer the one-click fix it asks for.
  function fitPaperToLayout() {
    if (!editing) return false;
    const u = (typeof settings !== 'undefined' && settings && settings.unit) || 'mm';
    const mm = (id, key) => (typeof readPageFieldMm === 'function' ? readPageFieldMm(id, key, u) : Number(editing.page?.[key]) || 0);
    const value = id => document.getElementById(id);
    const rows = Math.max(1, Math.floor(Number(value('pageRows')?.value) || editing.page?.rows || 1));
    const cols = Math.max(1, Math.floor(Number(value('pageCols')?.value) || editing.page?.columns || 1));
    const left = mm('pageLeft', 'left_mm'), top = mm('pageTop', 'top_mm');
    const right = value('pageTemplateManual')?.checked === false ? mm('pageRight', 'right_mm') : left;
    const bottom = value('pageTemplateManual')?.checked === false ? mm('pageBottom', 'bottom_mm') : top;
    const gapX = cols > 1 ? mm('pageGapX', 'gap_x_mm') : 0, gapY = rows > 1 ? mm('pageGapY', 'gap_y_mm') : 0;
    const width = Math.round((left + right + cols * Number(editing.width_mm) + (cols - 1) * gapX) * 10000) / 10000;
    const height = Math.round((top + bottom + rows * Number(editing.height_mm) + (rows - 1) * gapY) * 10000) / 10000;
    if (!(width > 0 && height > 0)) return false;
    pushSnapshot();
    editing.page = { ...(editing.page || {}), width_mm: width, height_mm: height };
    refreshEditorUI(); touchEditor();
    if (typeof refreshPageSetup === 'function') refreshPageSetup();
    return true;
  }
  const paperRow = document.getElementById('pageW')?.closest('.row');
  if (paperRow && !document.getElementById('pageFitPaper')) {
    const fit = document.createElement('button');
    fit.type = 'button'; fit.id = 'pageFitPaper'; fit.textContent = 'Fit paper to layout';
    fit.title = 'Set the paper size to exactly hold the rows, columns, margins and gaps';
    fit.addEventListener('click', fitPaperToLayout);
    paperRow.after(fit);
  }
  window.PageSetupWizard = Object.freeze({ open, apply, geometry, dialog, fitPaperToLayout });
})();
