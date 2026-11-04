(function (root) {
  'use strict';

  const BUTTON_SIZE = 28;
  const CHEVRON_UP =
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="M6 14l6-6 6 6"/></svg>';
  const CHEVRON_DOWN =
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="M6 10l6 6 6-6"/></svg>';

  function blockContextMenu(event) {
    event.preventDefault();
    event.stopPropagation();
  }

  function isRulerVisible() {
    return root.RulerVisibility?.isRulerVisible?.() ?? document.body.classList.contains('ruler-fixed');
  }

  function rulerPad() {
    return isRulerVisible() ? (root.RulerVisibility?.rulerThickness?.() ?? root.RulerLabels?.THICKNESS ?? 20) : 0;
  }

  const RULER_BAND_GAP = root.RulerVisibility?.RULER_BAND_GAP ?? 6;
  const HIDDEN_TOP_BAND_GAP = root.RulerVisibility?.HIDDEN_TOP_BAND_GAP ?? 4;
  const RIBBON_TRANSITION_MS = 220;

  function ensureRibbonBody(nav) {
    if (!nav) return null;
    let body = nav.querySelector('.ribbon-body');
    if (body) return body;
    const tabs = nav.querySelector(':scope > .ribbon-tabs');
    if (!tabs) return null;
    body = document.createElement('div');
    body.className = 'ribbon-body';
    nav.insertBefore(body, tabs);
    const move = [...nav.querySelectorAll(':scope > .ribbon-tabs, :scope > .ribbon-panel, :scope > #ribbon-table')];
    move.forEach(el => body.append(el));
    return body;
  }

  function navbarMetrics(nav) {
    const frame = document.getElementById('previewFrame');
    const ruler = document.getElementById('previewRuler');
    if (!frame) return null;
    const fr = frame.getBoundingClientRect();
    const rulerVisible = isRulerVisible();
    const rulerTop = rulerVisible && ruler ? Number(ruler.dataset.pointerTop) || 0 : 0;
    let zoneTop;
    let zoneBottom;
    let anchorY;
    if (root.RulerVisibility?.navbarChevronZone) {
      const zone = root.RulerVisibility.navbarChevronZone(fr, rulerTop);
      zoneTop = zone.zoneTop;
      zoneBottom = zone.zoneBottom;
      anchorY = root.RulerVisibility.navbarChevronAnchorY(fr, rulerTop);
    } else if (rulerVisible) {
      zoneTop = fr.top + rulerTop;
      zoneBottom = zoneTop + rulerPad() + RULER_BAND_GAP + BUTTON_SIZE;
      anchorY = fr.top + rulerTop + rulerPad() + RULER_BAND_GAP + BUTTON_SIZE / 2;
    } else {
      zoneTop = fr.top + HIDDEN_TOP_BAND_GAP;
      zoneBottom = zoneTop + BUTTON_SIZE;
      anchorY = fr.top + HIDDEN_TOP_BAND_GAP + BUTTON_SIZE / 2;
    }
    const rulerBandTop = zoneTop;
    const collapsed = !!nav?.classList.contains('is-navbar-collapsed');
    const quickAccess = nav?.querySelector('.ribbon-quick-access');
    let ribbonRect = null;
    if (nav && collapsed && quickAccess) ribbonRect = quickAccess.getBoundingClientRect();
    else if (nav && !collapsed) ribbonRect = nav.getBoundingClientRect();
    return {
      centerX: fr.left + fr.width / 2,
      frameLeft: fr.left,
      frameRight: fr.right,
      zoneTop: rulerBandTop,
      zoneBottom,
      ribbonTop: ribbonRect?.top ?? null,
      ribbonBottom: ribbonRect?.bottom ?? null,
      ribbonLeft: ribbonRect?.left ?? null,
      ribbonRight: ribbonRect?.right ?? null,
      anchorY,
      frame
    };
  }

  function pointerOverButton(button, pointer) {
    if (!pointer || !button || button.hidden) return false;
    const b = button.getBoundingClientRect();
    return pointer.x >= b.left && pointer.x <= b.right && pointer.y >= b.top && pointer.y <= b.bottom;
  }

  function pointerInRibbonHoverZone(metrics, pointer) {
    if (!pointer || !metrics || metrics.ribbonTop == null || metrics.ribbonBottom == null) return false;
    return (
      pointer.x >= metrics.ribbonLeft &&
      pointer.x <= metrics.ribbonRight &&
      pointer.y >= metrics.ribbonTop &&
      pointer.y <= metrics.ribbonBottom
    );
  }

  function pointerInRulerBandHoverZone(metrics, pointer) {
    if (!pointer || !metrics) return false;
    return (
      pointer.x >= metrics.frameLeft &&
      pointer.x <= metrics.frameRight &&
      pointer.y >= metrics.zoneTop &&
      pointer.y <= metrics.zoneBottom
    );
  }

  function hoverShowsNavbarControl(metrics, pointer, control) {
    if (!pointer || !metrics || !control || control.hidden) return false;
    return (
      pointerInRulerBandHoverZone(metrics, pointer) ||
      pointerInRibbonHoverZone(metrics, pointer) ||
      pointerOverButton(control, pointer)
    );
  }

  function syncChevronHover(hide, reveal, pointer) {
    if (hide && !hide.hidden) hide.dataset.chevronHover = String(pointerOverButton(hide, pointer));
    else if (hide) hide.dataset.chevronHover = 'false';
    if (reveal && !reveal.hidden) reveal.dataset.chevronHover = String(pointerOverButton(reveal, pointer));
    else if (reveal) reveal.dataset.chevronHover = 'false';
  }

  function positionControl(control, metrics) {
    if (!control || control.hidden || !metrics) return;
    control.style.left = `${metrics.centerX}px`;
    control.style.top = `${metrics.anchorY}px`;
  }

  function applyNavbarHeight(nav) {
    if (!nav) return;
    const height = Math.max(0, Math.ceil(nav.getBoundingClientRect().height));
    document.documentElement.style.setProperty('--visible-navbar-height', `${height}px`);
  }

  function trackNavbarHeightDuringTransition(nav) {
    if (!nav || root.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
    const started = performance.now();
    const tick = () => {
      applyNavbarHeight(nav);
      if (performance.now() - started < RIBBON_TRANSITION_MS + 40) root.requestAnimationFrame(tick);
    };
    root.requestAnimationFrame(tick);
  }

  function setCollapsed(nav, hide, reveal, collapsed, persist) {
    const ribbonBody = ensureRibbonBody(nav);
    nav.classList.toggle('is-navbar-collapsed', collapsed);
    nav.dataset.collapsed = String(collapsed);
    if (ribbonBody) ribbonBody.setAttribute('aria-hidden', String(collapsed));
    reveal.hidden = !collapsed;
    reveal.setAttribute('aria-expanded', String(!collapsed));
    if (hide) {
      hide.hidden = collapsed;
      hide.setAttribute('aria-expanded', String(!collapsed));
    }
    applyNavbarHeight(nav);
    trackNavbarHeightDuringTransition(nav);
    root.updatePreviewRuler?.();
    if (typeof settings !== 'undefined' && settings) {
      settings.navbarCollapsed = collapsed;
      if (persist && root.zebra?.saveSettings) {
        clearTimeout(setCollapsed._saveTimer);
        setCollapsed._saveTimer = setTimeout(() => root.zebra.saveSettings({ navbarCollapsed: collapsed }), 180);
      }
    }
    root.dispatchEvent(new CustomEvent('navbar-collapsed-changed', { detail: { collapsed } }));
    if (hide) {
      hide.dataset.hoverVisible = 'false';
      hide.dataset.chevronHover = 'false';
      if (document.activeElement === hide) hide.blur();
    }
    if (reveal) {
      reveal.dataset.hoverVisible = 'false';
      reveal.dataset.chevronHover = 'false';
      if (document.activeElement === reveal) reveal.blur();
    }
  }

  function resyncAfterRibbonStructure() {
    const nav = document.querySelector('.edbar');
    if (!nav || nav.dataset.navbarCollapseBound !== 'true') return;
    ensureRibbonBody(nav);
    const hide = document.getElementById('navbarCollapseHide');
    const reveal = document.getElementById('navbarCollapseShow');
    const collapsed =
      nav.classList.contains('is-navbar-collapsed') ||
      !!(typeof settings !== 'undefined' && settings && settings.navbarCollapsed);
    setCollapsed(nav, hide, reveal, collapsed, false);
    requestAnimationFrame(() => {
      applyNavbarHeight(nav);
      hide && positionControl(hide, navbarMetrics(nav));
      reveal && positionControl(reveal, navbarMetrics(nav));
    });
  }

  function bind() {
    const nav = document.querySelector('.edbar');
    const pane = document.querySelector('.preview-pane');
    if (!nav || !pane || nav.dataset.navbarCollapseBound === 'true') return;
    nav.dataset.navbarCollapseBound = 'true';
    ensureRibbonBody(nav);

    let hide = document.getElementById('navbarCollapseHide');
    if (!hide) {
      hide = document.createElement('button');
      hide.type = 'button';
      hide.id = 'navbarCollapseHide';
      hide.className = 'navbar-chevron navbar-chevron-hide';
      hide.title = 'Hide ribbon';
      hide.setAttribute('aria-label', 'Hide ribbon');
      hide.setAttribute('aria-expanded', 'true');
      hide.setAttribute('aria-controls', nav.id || 'editorRibbon');
      hide.innerHTML = CHEVRON_UP;
      hide.oncontextmenu = blockContextMenu;
      document.body.append(hide);
    }

    let reveal = document.getElementById('navbarCollapseShow');
    if (!reveal) {
      reveal = document.createElement('button');
      reveal.type = 'button';
      reveal.id = 'navbarCollapseShow';
      reveal.className = 'navbar-chevron navbar-chevron-reveal';
      reveal.hidden = true;
      reveal.title = 'Show ribbon';
      reveal.setAttribute('aria-label', 'Show ribbon');
      reveal.setAttribute('aria-controls', nav.id || 'editorRibbon');
      reveal.innerHTML = CHEVRON_DOWN;
      reveal.oncontextmenu = blockContextMenu;
      document.body.append(reveal);
    }

    hide.onclick = () => setCollapsed(nav, hide, reveal, true, true);
    reveal.onclick = () => setCollapsed(nav, hide, reveal, false, true);

    let pointer = null;
    const updateHover = () => {
      const metrics = navbarMetrics(nav);
      positionControl(hide, metrics);
      positionControl(reveal, metrics);
      hide.dataset.hoverVisible = String(hoverShowsNavbarControl(metrics, pointer, hide));
      reveal.dataset.hoverVisible = String(hoverShowsNavbarControl(metrics, pointer, reveal));
      syncChevronHover(hide, reveal, pointer);
    };

    const trackPointer = event => {
      if (event.pointerType === 'touch') return;
      pointer = { x: event.clientX, y: event.clientY };
      updateHover();
    };

    root.document.addEventListener('pointermove', trackPointer, true);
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
      applyNavbarHeight(nav);
      updateHover();
    };
    if (typeof ResizeObserver === 'function') {
      const obs = new ResizeObserver(sync);
      obs.observe(nav);
      const frame = document.getElementById('previewFrame');
      if (frame) obs.observe(frame);
    }
    root.addEventListener('resize', sync);
    root.addEventListener('scroll', updateHover, true);
    root.addEventListener('navbar-collapsed-changed', sync);
    root.addEventListener('insert-sidebar-collapsed-changed', sync);
    root.document.addEventListener('ruler-visibility-changed', sync);
    root.document.addEventListener('ribbon-structure-ready', resyncAfterRibbonStructure);
    if (nav.querySelector('.ribbon-body')) resyncAfterRibbonStructure();

    const startCollapsed = !!(typeof settings !== 'undefined' && settings && settings.navbarCollapsed);
    setCollapsed(nav, hide, reveal, startCollapsed, false);
    requestAnimationFrame(sync);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();

  function restoreFromSettings() {
    const nav = document.querySelector('.edbar');
    if (!nav || nav.dataset.navbarCollapseBound !== 'true') return;
    const hide = document.getElementById('navbarCollapseHide');
    const reveal = document.getElementById('navbarCollapseShow');
    const collapsed = !!(typeof settings !== 'undefined' && settings && settings.navbarCollapsed);
    setCollapsed(nav, hide, reveal, collapsed, false);
  }

  root.NavbarCollapse = {
    bind,
    setCollapsed,
    restoreFromSettings,
    navbarMetrics,
    hoverShowsNavbarControl,
    pointerOverButton,
    RULER_BAND_GAP
  };
})(typeof window !== 'undefined' ? window : globalThis);
