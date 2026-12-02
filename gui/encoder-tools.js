(function () {
  'use strict';
  // Insert tab "Encoder" button: dropdown with RFID tags, watermarks and information, same layout as BarTender.
  const barcodeButton = document.getElementById('insertBarcodeTool');
  const group = barcodeButton?.parentElement;
  if (!group || !window.RfidEncoder || document.getElementById('insertEncoderTool')) return;
  const Rfid = window.RfidEncoder;

  const icon = '<svg data-icon="encoder" viewBox="0 0 24 24" fill="none" aria-hidden="true">'
    + '<rect x="3" y="12" width="18" height="9" rx="1.8" fill="#faf5ff" stroke="#7e22ce" stroke-width="1.3"/>'
    + '<path d="M3 15.4h18" stroke="#7e22ce" stroke-width="1.5"/><rect x="5.5" y="17.6" width="5" height="1.8" rx=".5" fill="#f59e0b"/>'
    + '<circle cx="12" cy="6.4" r="1.2" fill="#7e22ce"/><path d="M8.6 3.6a5 5 0 0 0 0 5.6M15.4 3.6a5 5 0 0 1 0 5.6M6.4 1.9a8 8 0 0 0 0 9M17.6 1.9a8 8 0 0 1 0 9" stroke="#7e22ce" stroke-width="1.25" stroke-linecap="round"/></svg>';

  const trigger = barcodeButton.cloneNode(false);
  trigger.id = 'insertEncoderTool';
  trigger.removeAttribute('data-insert-tool');
  trigger.dataset.insertTool = 'rfid';
  trigger.title = 'Encoder: adds an encoder object to the template. Supports RFID tags.';
  trigger.setAttribute('aria-label', 'Insert Encoder');
  trigger.setAttribute('aria-haspopup', 'menu');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.innerHTML = icon + '<span class="ribbon-caption">Encoder</span><span class="ribbon-dropdown-arrow" aria-hidden="true">▾</span>';
  trigger.draggable = true;
  barcodeButton.after(trigger);

  const menu = document.createElement('div');
  menu.className = 'encoder-menu'; menu.hidden = true; menu.setAttribute('role', 'menu');
  document.body.append(menu);
  const style = document.createElement('style');
  style.textContent = '.encoder-menu{position:fixed;inset:auto;margin:0;z-index:3100;width:300px;overflow-x:hidden;padding:6px;border:1px solid var(--border);background:var(--card,#fff);color:var(--text);box-shadow:0 6px 20px #0003}'
    + '.encoder-menu small{display:block;margin:6px 4px 3px;color:var(--muted,#64748b);font-weight:600}.encoder-menu small:first-child{margin-top:2px}'
    + '.encoder-menu button{display:flex;align-items:center;gap:8px;width:100%;min-height:28px;padding:4px 8px;border:0;background:transparent;color:inherit;font:inherit;text-align:left;white-space:normal;cursor:pointer;border-radius:4px}'
    + '.encoder-menu button:hover:not(:disabled),.encoder-menu button:focus-visible{background:var(--hover,#eef2f7)}.encoder-menu button:disabled{opacity:.5;cursor:default}'
    + '#encoderInfoDialog{width:min(460px,92vw);padding:0;border:1px solid var(--border);border-radius:8px;background:var(--card,#fff);color:var(--text)}#encoderInfoDialog header{display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid var(--border)}#encoderInfoDialog section{padding:12px 14px}#encoderInfoDialog ul{margin:4px 0 12px;padding-left:18px}#encoderInfoDialog footer{display:flex;justify-content:flex-end;padding:10px 14px;border-top:1px solid var(--border)}';
  document.head.append(style);

  const hideMenu = () => { if (window.FloatingMenuTopLayer) window.FloatingMenuTopLayer.hide(menu); else menu.hidden = true; trigger.setAttribute('aria-expanded', 'false'); };
  const showMenu = () => { if (window.FloatingMenuTopLayer) window.FloatingMenuTopLayer.show(menu); else menu.hidden = false; trigger.setAttribute('aria-expanded', 'true'); };
  window.closeEncoderMenu = hideMenu;

  function openInfo() {
    let dialog = document.getElementById('encoderInfoDialog');
    if (!dialog) {
      dialog = document.createElement('dialog'); dialog.id = 'encoderInfoDialog';
      dialog.innerHTML = '<header><strong>Supported encoding technologies</strong><button type="button" aria-label="Close">×</button></header><section>'
        + '<strong>Available</strong><ul>' + Rfid.TECHNOLOGIES.map(item => `<li>${item.label}</li>`).join('') + '</ul>'
        + '<strong>Not supported yet</strong><ul><li>Digimarc watermarks</li><li>Magnetic Stripe</li><li>Smart Card</li></ul>'
        + '<p>RFID encoding writes hexadecimal data to a Gen 2 tag on a Zebra RFID printer using the ZPL ^RF command.</p></section>'
        + '<footer><button type="button" class="primary">Close</button></footer>';
      dialog.querySelectorAll('button').forEach(button => { button.onclick = () => dialog.close(); });
      document.body.append(dialog);
    }
    dialog.showModal();
  }
  function insertEncoder(technology) {
    Rfid.useTechnology(technology);
    try { window.useObjectTool?.('rfid'); } finally { Rfid.useTechnology(null); }
  }

  function openMenu() {
    if (!menu.hidden) { hideMenu(); return; }
    window.closeBarcodeMenu?.();
    menu.replaceChildren();
    for (const entry of Rfid.MENU_GROUPS) {
      const heading = document.createElement('small'); heading.textContent = entry.title; menu.append(heading);
      for (const item of entry.items) {
        const button = document.createElement('button'); button.type = 'button'; button.setAttribute('role', 'menuitem'); button.textContent = item.label;
        if (item.unsupported) { button.disabled = true; button.title = 'Not supported yet'; }
        else if (item.info) button.onclick = () => { hideMenu(); openInfo(); };
        else {
          // Click arms click-to-place, drag drops straight onto the label; both insert this exact technology.
          button.dataset.insertTool = 'rfid'; button.draggable = true;
          button._placementPayload = () => ({ kind: 'recent-object', value: Rfid.defaults(item.id) });
          button.addEventListener('click', () => hideMenu());
          button.addEventListener('dragstart', () => setTimeout(hideMenu, 0));
        }
        menu.append(button);
      }
    }
    const rect = trigger.getBoundingClientRect();
    menu.style.left = Math.min(rect.left, window.innerWidth - 310) + 'px'; menu.style.top = rect.bottom + 'px';
    showMenu();
  }
  trigger.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); openMenu(); });
  document.addEventListener('pointerdown', event => { if (!menu.hidden && !menu.contains(event.target) && !trigger.contains(event.target)) hideMenu(); }, true);
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !menu.hidden) { hideMenu(); trigger.focus(); } });
  window.openEncoderMenu = openMenu;

  const registry = window.RibbonHoverMenus?.registry;
  registry?.push({ name: 'encoder', button: () => trigger, menu: () => menu, isOpen() { return !menu.hidden; }, open() { openMenu(); }, close() { hideMenu(); } });
})();
