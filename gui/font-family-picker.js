(function () {
  'use strict';

  const systemFallbacks = [
    'Arial',
    'Arial Unicode MS',
    'Cambria',
    'Cambria Math',
    'Segoe UI Symbol',
    'Segoe UI Historic',
    'Segoe UI Emoji',
    'Symbol',
    'Wingdings',
    'Wingdings 2',
    'Wingdings 3',
    'Webdings'
  ];
  const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
  const menuState = new WeakMap();
  let installedFamilies = [];
  let scanTimer = 0;
  let stylesInjected = false;

  function normalize(values) {
    const families = new Map();
    for (const value of values) {
      if (typeof value !== 'string' || !value.trim()) continue;
      const family = value.trim();if(window.FontPolicy&&!window.FontPolicy.allowed(family))continue;
      const key = family.toLocaleLowerCase('en-US');
      if (!families.has(key)) families.set(key, family);
    }
    return [...families.values()].sort(collator.compare);
  }

  function familiesKey(families) {
    return families.join('\u0000');
  }

  function anyFontMenuOpen() {
    return !!document.querySelector('.format-font-menu:not([hidden])');
  }

  function injectStyles() {
    if (stylesInjected) return;
    stylesInjected = true;
    const style = document.createElement('style');
    style.textContent =
      '.format-font-shell{position:relative;display:flex;align-items:stretch;vertical-align:middle;flex:1 1 auto;width:100%;min-width:0}.format-font-native{position:absolute!important;width:1px!important;height:1px!important;margin:0!important;padding:0!important;border:0!important;opacity:0!important;pointer-events:none!important;clip:rect(0 0 0 0)}.format-font-trigger{position:relative;box-sizing:border-box;display:block;flex:1 1 auto;width:100%;min-width:0;height:30px;padding:3px 26px 3px 8px;border:1px solid var(--border,#cbd5e1);border-radius:3px;background:var(--card,#fff);color:var(--text,#1f2937);font:13px "Segoe UI",sans-serif;text-align:left;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;-webkit-font-smoothing:antialiased}.format-font-trigger:after{content:"";position:absolute;right:8px;top:50%;width:0;height:0;margin-top:-2px;border:4px solid transparent;border-top-color:var(--muted,#64748b);pointer-events:none}.format-font-menu{position:fixed;z-index:10040;box-sizing:border-box;display:flex;flex-direction:column;align-items:stretch;width:min(420px,96vw);min-width:min(420px,96vw);max-height:min(520px,70vh);border:1px solid var(--border,#cbd5e1);border-radius:8px;background:var(--card,#fff);color:var(--text,#1f2937);box-shadow:0 16px 40px rgba(15,23,42,.22);overflow:hidden;font:16px "Segoe UI",sans-serif;transform:translateZ(0);text-align:left}.format-font-menu[hidden]{display:none!important}.format-font-menu-search{box-sizing:border-box;width:100%;padding:10px 12px;border:0;border-bottom:1px solid var(--border,#e2e8f0);background:var(--card,#fff);color:inherit;font:15px "Segoe UI",sans-serif;text-align:left;outline:none}.format-font-menu-search:focus{border-bottom-color:var(--accent,#16a34a)}.format-font-menu-list{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;align-items:stretch;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;padding:4px 0;scrollbar-width:thin;text-align:left}.format-font-menu-list button{display:block;width:100%;max-width:100%;box-sizing:border-box;min-height:44px;padding:10px 12px;border:0;border-radius:0;background:transparent;color:inherit;font-size:17px;line-height:1.2;text-align:left;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}.format-font-menu-list button:hover,.format-font-menu-list button:focus-visible{background:color-mix(in srgb,var(--accent,#16a34a) 10%,var(--card,#fff));outline:none}.format-font-menu-list button[aria-selected=true]{background:#0078d4;color:#fff}.ocm-home-format label.format-font-label{width:210px;flex-basis:210px}.ocm-home-format .format-font-trigger{height:30px;font-size:13px}';
    style.textContent += '.text-format-row label.format-font-label{display:flex!important;flex:0 0 190px!important;width:190px!important;min-width:190px!important;max-width:190px!important}.text-format-row label.format-font-label .format-font-shell{display:flex!important;flex:1 1 100%!important;width:100%!important;min-width:0!important}.text-format-row label.format-font-label .format-font-trigger{display:block!important;flex:1 1 100%!important;width:100%!important;min-width:0!important;max-width:none!important;height:30px!important;padding:3px 26px 3px 8px!important;border:1px solid var(--border,#cbd5e1)!important;background:var(--card,#fff)!important;font:13px "Segoe UI",sans-serif!important;text-align:left!important}';
    document.head.append(style);
  }

  function selectedFont(select) {
    const selectedIndices =
      typeof editorSelection !== 'undefined' && editorSelection?.size
        ? [...editorSelection]
        : typeof editorSel !== 'undefined'
          ? [editorSel]
          : [];
    return (
      select.value ||
      (typeof editing !== 'undefined' && editing
        ? selectedIndices.map(index => editing.elements[index]).find(Boolean)?.font_family
        : '') ||
      'Arial'
    );
  }

  function syncSelectOptions(select, families, current) {
    const key = familiesKey(families);
    const state = menuState.get(select) || {};
    if (state.optionsKey === key && select.options.length === families.length) return false;
    select.replaceChildren(
      ...families.map(family => {
        const option = document.createElement('option');
        option.value = family;
        option.textContent = family;
        return option;
      })
    );
    state.optionsKey = key;
    menuState.set(select, state);
    if (current && families.some(f => f.toLocaleLowerCase('en-US') === current.toLocaleLowerCase('en-US'))) {
      select.value = current;
    }
    return true;
  }

  function previewFontFace(node, family) {
    if (!family) return;
    node.style.fontFamily = `${JSON.stringify(family)}, "Segoe UI", sans-serif`;
  }

  function markSelectedInList(list, current) {
    for (const button of list.querySelectorAll('button[data-font-family]')) {
      const selected = button.dataset.fontFamily === current;
      button.setAttribute('aria-selected', String(selected));
    }
  }

  function buildMenuList(select, families, filterText) {
    const state = menuState.get(select);
    if (!state?.menu) return;
    const list = state.menu.querySelector('.format-font-menu-list');
    const query = String(filterText || '')
      .trim()
      .toLocaleLowerCase('en-US');
    const filtered = query ? families.filter(f => f.toLocaleLowerCase('en-US').includes(query)) : families;
    const current = select.value || selectedFont(select);
    const renderKey = `${familiesKey(families)}\n${query}`;
    if (state.menuRenderKey === renderKey) {
      markSelectedInList(list, current);
      return;
    }
    state.menuRenderKey = renderKey;
    const makeButton = family => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.fontFamily = family;
      button.textContent = family;
      button.setAttribute('role', 'option');
      button.setAttribute('aria-selected', String(family === current));
      previewFontFace(button, family);
      button.onclick = () => {
        select.value = family;
        select.dispatchEvent(new Event('change', { bubbles: true }));
        closeMenu(select);
        state.trigger?.focus({ preventScroll: true });
      };
      return button;
    };
    // Rendering ~300 buttons with per-font previews in one frame blocks the click for seconds,
    // so paint the first batch now and append the rest in later frames.
    const FIRST_BATCH = 30, NEXT_BATCH = 40;
    const token = (state.renderToken = (state.renderToken || 0) + 1);
    const fragment = document.createDocumentFragment();
    filtered.slice(0, FIRST_BATCH).forEach(family => fragment.append(makeButton(family)));
    let offset = FIRST_BATCH;
    const appendMore = () => {
      if (state.renderToken !== token || offset >= filtered.length) return;
      const more = document.createDocumentFragment();
      filtered.slice(offset, offset + NEXT_BATCH).forEach(family => more.append(makeButton(family)));
      offset += NEXT_BATCH;
      list.append(more);
      requestAnimationFrame(appendMore);
    };
    requestAnimationFrame(appendMore);
    list.replaceChildren(fragment);
    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.style.padding = '12px 16px';
      empty.style.color = 'var(--muted,#64748b)';
      empty.style.fontSize = '15px';
      empty.textContent = 'No matching fonts';
      list.replaceChildren(empty);
    }
    menuState.set(select, state);
  }

  function positionMenu(select, menu) {
    const anchor = menuState.get(select)?.trigger || select;
    const rect = anchor.getBoundingClientRect();
    const margin = 8;
    const width = Math.min(Math.max(Math.round(rect.width * 2), 420), window.innerWidth - margin * 2);
    menu.style.width = `${width}px`;
    menu.style.minWidth = `${width}px`;
    let left = rect.left;
    if (left + width > window.innerWidth - margin) left = window.innerWidth - width - margin;
    if (left < margin) left = margin;
    menu.style.left = `${left}px`;
    menu.style.right = 'auto';
    const below = rect.bottom + 4;
    const above = rect.top - menu.offsetHeight - 4;
    menu.style.top =
      below + menu.offsetHeight <= window.innerHeight - margin || below <= above
        ? `${below}px`
        : `${Math.max(margin, above)}px`;
  }

  function closeMenu(select) {
    const state = menuState.get(select);
    if (!state?.menu || state.menu.hidden) return;
    state.menu.hidden = true;
    state.trigger?.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', state.onPointerDown, true);
    document.removeEventListener('keydown', state.onKeyDown, true);
    window.removeEventListener('resize', state.onReposition, true);
    state.open = false;
  }

  function openMenu(select, families) {
    injectStyles();
    let state = menuState.get(select);
    if (!state?.shell) attachCustomPicker(select);
    state = menuState.get(select);
    if (!state) return;
    if (state.open) {
      closeMenu(select);
      return;
    }
    if (!state.menu) {
      const menu = document.createElement('div');
      menu.className = 'format-font-menu';
      menu.hidden = true;
      menu.setAttribute('role', 'listbox');
      menu.setAttribute('aria-label', 'Font family');
      const search = document.createElement('input');
      search.type = 'search';
      search.className = 'format-font-menu-search';
      search.placeholder = 'Search fonts';
      search.setAttribute('aria-label', 'Search fonts');
      search.autocomplete = 'off';
      const list = document.createElement('div');
      list.className = 'format-font-menu-list';
      menu.append(search, list);
      document.body.append(menu);
      state.menu = menu;
      state.search = search;
      search.addEventListener('input', () => {
        state.menuRenderKey = '';
        buildMenuList(select, state.families || families, search.value);
      });
      menuState.set(select, state);
    }
    state.families = families;
    if (state.search) state.search.value = '';
    buildMenuList(select, families, '');
    state.menu.hidden = false;
    state.trigger?.setAttribute('aria-expanded', 'true');
    positionMenu(select, state.menu);
    state.open = true;
    state.onPointerDown = event => {
      const target = event.target;
      if (state.menu?.contains(target) || state.trigger?.contains(target) || select.contains(target)) return;
      closeMenu(select);
    };
    state.onKeyDown = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu(select);
        state.trigger?.focus({ preventScroll: true });
      }
    };
    state.onReposition = () => positionMenu(select, state.menu);
    document.addEventListener('pointerdown', state.onPointerDown, true);
    document.addEventListener('keydown', state.onKeyDown, true);
    window.addEventListener('resize', state.onReposition, true);
    (state.search || state.menu).focus({ preventScroll: true });
  }

  function attachCustomPicker(select) {
    if (select.dataset.customFontPicker === 'true') return;
    injectStyles();
    select.dataset.customFontPicker = 'true';
    select.classList.add('format-font-native');
    const shell = document.createElement('div');
    shell.className = 'format-font-shell';
    select.parentNode.insertBefore(shell, select);
    select.closest('label')?.classList.add('format-font-label');
    shell.append(select);
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'format-font-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.title = select.title || select.getAttribute('aria-label') || 'Font family';
    trigger.setAttribute('aria-label', trigger.title);
    shell.append(trigger);
    trigger.addEventListener('pointerdown', event => {
      const cellEditor = document.querySelector('.table-cell-editor');
      if (cellEditor?.isConnected && cellEditor.selectionStart !== cellEditor.selectionEnd) event.preventDefault();
    });
    trigger.addEventListener('click', () => {
      if (select.disabled) return;
      const state = menuState.get(select);
      openMenu(select, state?.families || normalize([...installedFamilies, ...systemFallbacks, ...[...select.options].map(o => o.value)]));
    });
    select.addEventListener('change', () => syncTrigger(select, trigger));
    menuState.set(select, { shell, trigger, open: false });
    syncTrigger(select, trigger);
  }

  function syncTrigger(select, trigger) {
    if (!trigger) return;
    const family = select.value || selectedFont(select) || 'Arial';
    trigger.textContent = family;
    previewFontFace(trigger, family);
  }

  function enhance(select) {
    if (!(select instanceof HTMLSelectElement) || !select.matches('.format-font')) return;
    const current = selectedFont(select);
    const families = normalize([
      ...installedFamilies,
      ...systemFallbacks,
      ...[...select.options].map(option => option.value),
      current
    ]);
    const state = menuState.get(select);
    const optionsChanged = syncSelectOptions(select, families, current);
    attachCustomPicker(select);
    const next = menuState.get(select);
    if (!next) return;
    next.families = families;

    if (next.open) {
      if (optionsChanged) {
        next.menuRenderKey = '';
        buildMenuList(select, families, next.search?.value || '');
      } else {
        markSelectedInList(next.menu?.querySelector('.format-font-menu-list'), select.value || current);
      }
      return;
    }

    syncTrigger(select, next.trigger);
  }

  function scan(root = document) {
    if (root.matches?.('.format-font')) enhance(root);
    root.querySelectorAll?.('.format-font').forEach(enhance);
  }

  function scheduleScan() {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(() => {
      if (anyFontMenuOpen()) return;
      scan();
    }, 40);
  }

  scan();
  new MutationObserver(records =>
    records.forEach(record => record.addedNodes.forEach(node => {
      if (node.nodeType === Node.ELEMENT_NODE && !record.target.closest?.('#previewFrame')) scheduleScan();
    }))
  ).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('editor-selection-changed', scheduleScan);
  document.addEventListener('preview-updated', scheduleScan);
  Promise.resolve(window.zebra?.getInstalledFontFamilies?.())
    .then(values => {
      if (Array.isArray(values)) installedFamilies = normalize(values);
      scheduleScan();
    })
    .catch(() => scheduleScan());
})();
