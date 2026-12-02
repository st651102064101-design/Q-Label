(function (root) {
  'use strict';

  const BUTTON_SIZE = 28;
  function isRulerVisible() {
    return root.RulerVisibility?.isRulerVisible?.() ?? document.body.classList.contains('ruler-fixed');
  }
  const rulerClearance = () => root.RulerVisibility?.edgeClearance?.() ?? (root.RulerLabels?.THICKNESS ?? 20) + 6;
  const sidebarEdgeInset = () => rulerClearance();
  const sidebarHoverStrip = () => (isRulerVisible() ? rulerClearance() : 40);
  const CHEVRON_LEFT =
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="M15 6l-6 6 6 6"/></svg>';
  const CHEVRON_RIGHT =
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="M9 6l6 6-6 6"/></svg>';

  function blockContextMenu(event) {
    event.preventDefault();
    event.stopPropagation();
  }

  function positionHide(main, sidebar, hide) {
    if (!main || !sidebar || !hide || hide.hidden || sidebar.classList.contains('is-collapsed')) return;
    const s = sidebar.getBoundingClientRect();
    const m = main.getBoundingClientRect();
    // Layout coordinates stay stable while the sidebar's slide transform animates.
    const left = sidebar.offsetParent === main ? sidebar.offsetLeft : s.left - m.left;
    hide.style.left = `${left + s.width + sidebarEdgeInset() + BUTTON_SIZE / 2}px`;
    hide.style.top = `${s.top - m.top + s.height / 2}px`;
  }

  function positionReveal(main, sidebar, reveal) {
    if (!main || !sidebar || !reveal || reveal.hidden) return;
    const s = sidebar.getBoundingClientRect();
    const m = main.getBoundingClientRect();
    reveal.style.left = `${sidebarEdgeInset() + BUTTON_SIZE / 2}px`;
    reveal.style.top = `${s.top - m.top + s.height / 2}px`;
  }

  function pointerOverButton(button, pointer) {
    if (!pointer || !button || button.hidden) return false;
    const b = button.getBoundingClientRect();
    return pointer.x >= b.left && pointer.x <= b.right && pointer.y >= b.top && pointer.y <= b.bottom;
  }

  function hoverShowsHide(sidebar, pointer, hide) {
    if (!pointer || hide.hidden) return false;
    const s = sidebar.getBoundingClientRect();
    const pad = sidebarEdgeInset();
    const btnLeft = s.right + pad;
    const btnRight = btnLeft + BUTTON_SIZE;
    const inSidebar = pointer.x >= s.left && pointer.x <= s.right && pointer.y >= s.top && pointer.y <= s.bottom;
    const onControl = pointer.x >= btnLeft && pointer.x <= btnRight && pointer.y >= s.top && pointer.y <= s.bottom;
    const inBridge = pointer.x > s.right && pointer.x < btnLeft && pointer.y >= s.top && pointer.y <= s.bottom;
    return inSidebar || onControl || inBridge;
  }

  function hoverShowsReveal(main, sidebar, pointer, reveal) {
    if (!pointer || !main || !sidebar || !reveal || reveal.hidden) return false;
    const s = sidebar.getBoundingClientRect();
    const m = main.getBoundingClientRect();
    const stripRight = m.left + sidebarHoverStrip();
    const inRulerStrip =
      pointer.x >= m.left &&
      pointer.x <= stripRight &&
      pointer.y >= s.top &&
      pointer.y <= s.bottom;
    return inRulerStrip || pointerOverButton(reveal, pointer);
  }

  function syncChevronHover(hide, reveal, pointer) {
    if (hide) hide.dataset.chevronHover = String(pointerOverButton(hide, pointer));
    if (reveal && !reveal.hidden) reveal.dataset.chevronHover = String(pointerOverButton(reveal, pointer));
    else if (reveal) reveal.dataset.chevronHover = 'false';
  }

  // Publish how far the design status bar must stay clear of the left edge:
  // the sidebar width while it is open, or ruler clearance plus the reveal tab
  // while the collapsed tab is showing. Cleared otherwise.
  function syncInset(sidebar, reveal) {
    const style = document.documentElement.style;
    let inset = '';
    if (!sidebar.classList.contains('is-collapsed')) inset = `${sidebar.offsetWidth}px`;
    else if (reveal && !reveal.hidden && reveal.dataset.hoverVisible === 'true') inset = `${sidebarEdgeInset() + (reveal.offsetWidth || BUTTON_SIZE)}px`;
    if (inset) style.setProperty('--insert-sidebar-inset', inset);
    else style.removeProperty('--insert-sidebar-inset');
  }

  function setCollapsed(sidebar, main, hide, reveal, collapsed, persist) {
    sidebar.classList.toggle('is-collapsed', collapsed);
    sidebar.dataset.collapsed = String(collapsed);
    reveal.hidden = !collapsed;
    reveal.setAttribute('aria-expanded', String(!collapsed));
    if (hide) {
      hide.hidden = collapsed;
      hide.setAttribute('aria-expanded', String(!collapsed));
      if (!collapsed) positionHide(main, sidebar, hide);
    }
    if (collapsed) positionReveal(main, sidebar, reveal);
    if (typeof settings !== 'undefined' && settings) {
      settings.insertSidebarCollapsed = collapsed;
      if (persist && root.zebra?.saveSettings) {
        clearTimeout(setCollapsed._saveTimer);
        setCollapsed._saveTimer = setTimeout(() => root.zebra.saveSettings({ insertSidebarCollapsed: collapsed }), 180);
      }
    }
    root.dispatchEvent(new CustomEvent('insert-sidebar-collapsed-changed', { detail: { collapsed } }));
    if (hide) {
      hide.dataset.chevronHover = 'false';
      if (document.activeElement === hide) hide.blur();
    }
    if (reveal) {
      reveal.dataset.hoverVisible = 'false';
      reveal.dataset.chevronHover = 'false';
      if (document.activeElement === reveal) reveal.blur();
    }
    syncInset(sidebar, reveal);
  }

  function bind() {
    const sidebar = document.getElementById('insertSidebar');
    const main = sidebar?.closest('.main');
    if (!sidebar || !main || sidebar.dataset.collapseBound === 'true') return;
    sidebar.dataset.collapseBound = 'true';

    sidebar.querySelector('.insert-sidebar-collapse-bar')?.remove();

    let hide = document.getElementById('insertSidebarHide');
    if (!hide) {
      hide = document.createElement('button');
      hide.type = 'button';
      hide.id = 'insertSidebarHide';
      hide.className = 'insert-sidebar-hide';
      hide.title = 'Hide insert sidebar';
      hide.setAttribute('aria-label', 'Hide insert sidebar');
      hide.setAttribute('aria-expanded', 'true');
      hide.setAttribute('aria-controls', sidebar.id);
      hide.innerHTML = CHEVRON_LEFT;
      hide.oncontextmenu = blockContextMenu;
      main.append(hide);
    }

    let reveal = document.getElementById('insertSidebarShow');
    if (!reveal) {
      reveal = document.createElement('button');
      reveal.type = 'button';
      reveal.id = 'insertSidebarShow';
      reveal.className = 'insert-sidebar-reveal';
      reveal.hidden = true;
      reveal.title = 'Show insert sidebar';
      reveal.setAttribute('aria-label', 'Show insert sidebar');
      reveal.setAttribute('aria-controls', sidebar.id);
      reveal.innerHTML = CHEVRON_RIGHT;
      reveal.oncontextmenu = blockContextMenu;
      main.insertBefore(reveal, sidebar.nextSibling);
    }

    hide.onclick = () => setCollapsed(sidebar, main, hide, reveal, true, true);
    reveal.onclick = () => setCollapsed(sidebar, main, hide, reveal, false, true);

    let pointer = null;
    const updateHover = () => {
      hide.dataset.hoverVisible = String(hoverShowsHide(sidebar, pointer, hide));
      reveal.dataset.hoverVisible = String(hoverShowsReveal(main, sidebar, pointer, reveal));
      syncChevronHover(hide, reveal, pointer);
      syncInset(sidebar, reveal);
    };
    const trackPointer = event => {
      if (event.pointerType === 'touch') return;
      pointer = { x: event.clientX, y: event.clientY };
      updateHover();
    };
    // Track pointer on the whole document so leaving the chevron clears accent state reliably.
    root.document.addEventListener('pointermove', trackPointer, true);
    main.addEventListener('pointerleave', () => { pointer = null; updateHover(); });
    root.document.addEventListener(
      'pointerdown',
      event => {
        if (event.pointerType === 'touch') return;
        const target = event.target;
        if (hide && target !== hide && !hide.contains(target) && document.activeElement === hide) hide.blur();
        if (reveal && target !== reveal && !reveal.contains(target) && document.activeElement === reveal) reveal.blur();
      },
      true
    );
    const sync = () => {
      positionHide(main, sidebar, hide);
      positionReveal(main, sidebar, reveal);
      updateHover();
    };
    if (!sidebar._collapsePosObs && typeof ResizeObserver === 'function') {
      sidebar._collapsePosObs = new ResizeObserver(sync);
      sidebar._collapsePosObs.observe(sidebar);
    }
    root.addEventListener('resize', sync);
    root.addEventListener('insert-sidebar-collapsed-changed', sync);
    root.document.addEventListener('ruler-visibility-changed', sync);

    const startCollapsed = !!(typeof settings !== 'undefined' && settings && settings.insertSidebarCollapsed);
    setCollapsed(sidebar, main, hide, reveal, startCollapsed, false);
    requestAnimationFrame(sync);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();

  function restoreFromSettings() {
    const sidebar = document.getElementById('insertSidebar');
    const main = sidebar?.closest('.main');
    if (!sidebar || !main || sidebar.dataset.collapseBound !== 'true') return;
    const hide = document.getElementById('insertSidebarHide');
    const reveal = document.getElementById('insertSidebarShow');
    const collapsed = !!(typeof settings !== 'undefined' && settings && settings.insertSidebarCollapsed);
    setCollapsed(sidebar, main, hide, reveal, collapsed, false);
  }

  root.InsertSidebarCollapse = {
    bind,
    setCollapsed,
    restoreFromSettings,
    positionHide,
    positionReveal,
    hoverShowsHide,
    hoverShowsReveal,
    pointerOverButton,
    syncChevronHover
  };
})(typeof window !== 'undefined' ? window : globalThis);
