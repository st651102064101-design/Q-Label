'use strict';
(() => {
  // Label templates: browse and pick one of Q-Label's own templates (gui/own-template-library.js).
  const PAGE_SIZE = 50;
  let dialog;
  let onPick = null;
  let page = 0;
  let query = '';

  function catalog() {
    return window.QLabelOwnTemplateLibrary || { templates: [], count: 0, page_size: PAGE_SIZE };
  }

  function editabilityStatus(item) {
    return window.QLabelLibraryEditability?.status(item) || 'preview-only';
  }

  function filteredTemplates() {
    const q = query.trim().toLowerCase();
    return (catalog().templates || [])
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }))
      .filter((item) => !q || `${item.name} ${item.description} ${item.industry || ''} ${item.sizes || ''}`.toLowerCase().includes(q));
  }

  // A small drawing of the label built from its own objects, so a card never needs a picture file.
  function thumbnailSvg(item) {
    const width = Number(item.width_mm) || 1, height = Number(item.height_mm) || 1;
    const parts = [];
    for (const element of item.elements || []) {
      const x = Number(element.x_mm) || 0, y = Number(element.y_mm) || 0, w = Number(element.width_mm) || 0, h = Number(element.height_mm) || 0;
      if (element.type === 'box') parts.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#475569" stroke-width="${Math.max(.3, width / 150)}"/>`);
      else if (element.barcode_spec) parts.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#334155" opacity=".85"/>`);
      else if (element.type === 'text') parts.push(`<rect x="${x}" y="${y + h * .2}" width="${Math.min(w, Math.max(2, String(element.text || '').split('\n')[0].length * (Number(element.font_size_pt) || 9) * .17))}" height="${Math.max(.8, h * .45)}" fill="#94a3b8"/>`);
    }
    return `<svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${String(item.name).replace(/"/g, '')}"><rect width="${width}" height="${height}" fill="#fff" stroke="#cbd5e1" stroke-width="${Math.max(.3, width / 200)}"/>${parts.join('')}</svg>`;
  }

  function ensureDialog() {
    if (dialog) return dialog;
    dialog = document.createElement('dialog');
    dialog.id = 'templateBrowserDialog';
    dialog.className = 'template-browser-dialog';
    const brand = window.QLabelBrandUi || {};
    const libraryTitle = brand.templateLibraryTitle || 'Label templates';
    const librarySubtitle = brand.templateLibrarySubtitle || 'Browse designs from your Q-Label library';
    dialog.innerHTML = `<form method="dialog"><header class="tb-header"><div><strong>${libraryTitle}</strong><p>${librarySubtitle}</p></div><button type="button" class="tb-close" aria-label="Close">×</button></header><div class="tb-toolbar"><div class="tb-search"><input id="tbSearch" type="search" placeholder="Search" aria-label="Search templates"></div></div><main id="tbGrid" class="tb-grid"></main><footer class="tb-footer"><div class="tb-pager"><button type="button" id="tbPrev" aria-label="Previous page">‹</button><div id="tbPages" class="tb-pages"></div><button type="button" id="tbNext" aria-label="Next page">›</button></div><p id="tbStatus"></p></footer></form>`;
    document.body.append(dialog);
    const style = document.createElement('style');
    style.textContent = `#templateBrowserDialog.template-browser-dialog{border:1px solid #15803d;border-radius:4px;padding:0;width:min(980px,calc(100vw - 24px));height:min(720px,calc(100vh - 24px));overflow:hidden;color:#0f172a;font:13px 'Segoe UI',sans-serif}#templateBrowserDialog.template-browser-dialog[open]{overflow:hidden!important;max-height:none}#templateBrowserDialog::backdrop{background:rgba(15,23,42,.45)}#templateBrowserDialog form{display:flex;flex-direction:column;height:100%;min-height:0;overflow:hidden;margin:0}#templateBrowserDialog .tb-header{display:flex;justify-content:space-between;align-items:flex-start;padding:18px 20px;background:linear-gradient(90deg,#15803d,#16a34a);color:#fff}#templateBrowserDialog .tb-header strong{font-size:22px;font-weight:600}#templateBrowserDialog .tb-header p{margin:4px 0 0;font-size:13px;color:#fff}#templateBrowserDialog .tb-close{border:0;background:transparent;color:#fff;font-size:22px;line-height:1;cursor:pointer;padding:0 4px}#templateBrowserDialog .tb-toolbar{display:flex;align-items:center;gap:12px;padding:12px 16px;border-bottom:1px solid #e2e8f0;background:#fff}#templateBrowserDialog .tb-search{flex:1;display:flex;align-items:center;border:1px solid #cbd5e1;border-radius:4px;padding:4px 10px}#templateBrowserDialog .tb-search input{flex:1;border:0;outline:0;font:inherit}#templateBrowserDialog .tb-grid{grid-auto-rows:max-content;flex:1;min-height:0;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:14px;padding:16px;background:#f1f5f9;align-content:start}#templateBrowserDialog .tb-card{display:flex;flex-direction:column;border:1px solid #cbd5e1;border-radius:2px;background:#fff;cursor:pointer;text-align:left;padding:0;overflow:hidden}#templateBrowserDialog .tb-card:hover,#templateBrowserDialog .tb-card:focus-visible{outline:2px solid #16a34a;outline-offset:-2px}#templateBrowserDialog .tb-thumb{flex:none;width:100%;box-sizing:border-box;aspect-ratio:4/3;background:#f8fafc;border-bottom:1px solid #e2e8f0;display:flex;align-items:center;justify-content:center;overflow:hidden;padding:8px}#templateBrowserDialog .tb-thumb svg{width:100%;height:100%;display:block}#templateBrowserDialog .tb-card-body{padding:10px 10px 12px;display:flex;flex-direction:column;gap:6px;min-height:110px}#templateBrowserDialog .tb-card-body strong{color:#15803d;font-size:15px;line-height:1.2}#templateBrowserDialog .tb-card-body small{color:#334155;line-height:1.35;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}#templateBrowserDialog .tb-size{color:#475569;font-size:12px}#templateBrowserDialog .tb-editability{align-self:flex-start;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:#dcfce7;color:#166534}#templateBrowserDialog .tb-editability[data-state=preview-only]{background:#f1f5f9;color:#64748b}#templateBrowserDialog .tb-tag{margin-top:auto;color:#15803d;font-size:12px;font-weight:600}#templateBrowserDialog .tb-footer{padding:10px 16px;border-top:1px solid #e2e8f0;background:#fff;display:flex;flex-direction:column;gap:8px}#templateBrowserDialog .tb-pager{display:flex;align-items:center;gap:8px;justify-content:center}#templateBrowserDialog .tb-pages{display:flex;gap:4px;flex-wrap:wrap;justify-content:center}#templateBrowserDialog .tb-pages button{min-width:28px;height:28px;border:1px solid #cbd5e1;background:#fff;border-radius:2px;cursor:pointer;font:inherit}#templateBrowserDialog .tb-pages button[aria-current=page]{background:#16a34a;border-color:#16a34a;color:#fff}#templateBrowserDialog #tbStatus{margin:0;text-align:center;color:#64748b;font-size:12px}#templateBrowserDialog button:focus-visible{outline:2px solid #16a34a;outline-offset:2px}`;
    document.head.append(style);
    dialog.querySelector('.tb-close').onclick = () => dialog.close('cancel');
    dialog.querySelector('#tbSearch').oninput = (event) => { query = event.target.value; page = 0; renderGrid(); };
    dialog.querySelector('#tbPrev').onclick = () => { page = Math.max(0, page - 1); renderGrid(); };
    dialog.querySelector('#tbNext').onclick = () => { page += 1; renderGrid(); };
    dialog.addEventListener('close', () => { onPick = null; });
    return dialog;
  }

  function formatSize(item) {
    if (item.sizes) return item.sizes;
    if (item.width_in && item.height_in) return `${item.width_in}" x ${item.height_in}"`;
    return '';
  }

  function chooseTemplate(item) {
    if (!onPick) return;
    const pick = onPick;
    onPick = null;
    pick({ ...item, source: item.source || 'qlabel' });
    dialog.close('ok');
  }

  function renderGrid() {
    const list = filteredTemplates();
    const size = catalog().page_size || PAGE_SIZE;
    const totalPages = Math.max(1, Math.ceil(list.length / size));
    page = Math.min(page, totalPages - 1);
    const slice = list.slice(page * size, page * size + size);
    const grid = dialog.querySelector('#tbGrid');
    grid.scrollTop = 0;
    grid.replaceChildren(...slice.map((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tb-card';
      btn.dataset.id = item.id;
      btn.innerHTML = '<div class="tb-thumb"></div><div class="tb-card-body"><strong></strong><small></small><span class="tb-size"></span><span class="tb-editability"></span><span class="tb-tag"></span></div>';
      btn.querySelector('.tb-thumb').innerHTML = thumbnailSvg(item);
      btn.querySelector('strong').textContent = item.name;
      btn.querySelector('small').textContent = item.description || '';
      btn.querySelector('.tb-size').textContent = formatSize(item);
      const state = editabilityStatus(item);
      const editability = btn.querySelector('.tb-editability');
      editability.dataset.state = state;
      editability.textContent = state === 'editable' ? 'Editable objects' : 'Preview only';
      btn.querySelector('.tb-tag').textContent = item.industry || '';
      btn.onclick = () => chooseTemplate(item);
      return btn;
    }));
    const pages = dialog.querySelector('#tbPages');
    pages.replaceChildren();
    for (let i = 0; i < totalPages; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = String(i + 1);
      if (i === page) b.setAttribute('aria-current', 'page');
      b.onclick = () => { page = i; renderGrid(); };
      pages.append(b);
    }
    dialog.querySelector('#tbPrev').disabled = page <= 0;
    dialog.querySelector('#tbNext').disabled = page >= totalPages - 1;
    const from = list.length ? page * size + 1 : 0;
    const to = Math.min(list.length, (page + 1) * size);
    dialog.querySelector('#tbStatus').textContent = `${from} - ${to}, of ${list.length} templates found`;
  }

  function openLocalBrowser(pick) {
    onPick = pick;
    page = 0;
    query = '';
    const d = ensureDialog();
    d.querySelector('#tbSearch').value = '';
    renderGrid();
    d.showModal();
  }

  function openTemplateBrowser(pick) {
    // Switched off: no dialog is built.
    if (window.QLabelBrandUi?.templateLibraryEnabled === false) return Promise.resolve({ mode: 'cancel', item: null });
    return new Promise((resolve) => {
      let settled = false;
      const finish = (payload) => {
        if (settled) return;
        settled = true;
        resolve(payload);
      };
      const d = ensureDialog();
      openLocalBrowser((item) => {
        pick?.(item);
        finish({ mode: 'local', item });
      });
      d.addEventListener('close', () => finish({ mode: 'cancel', item: null }), { once: true });
    });
  }

  window.QLabelTemplateThumbnail = { svg: thumbnailSvg, dataUrl: (item) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(thumbnailSvg(item))}` };
  window.openTemplateBrowser = openTemplateBrowser;
})();
