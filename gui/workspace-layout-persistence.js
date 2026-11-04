(function (root) {
  'use strict';

  /** @typedef {import('./workspace-layout-keys')} WorkspaceLayoutKeys */

  function settingsSnapshot(incoming) {
    if (incoming && typeof incoming === 'object') return incoming;
    if (typeof settings !== 'undefined' && settings) return settings;
    return root.settings || {};
  }

  function applyPreviewScrollbars(saved) {
    const pairs = [
      ['showHorizontalPreviewScrollbar', 'previewHorizontalScrollbar', 'preview-hide-horizontal-scrollbar'],
      ['showVerticalPreviewScrollbar', 'previewVerticalScrollbar', 'preview-hide-vertical-scrollbar'],
    ];
    for (const [id, key, hiddenClass] of pairs) {
      const input = document.getElementById(id);
      const show = saved[key] !== false;
      if (input) input.checked = show;
      document.body.classList.toggle(hiddenClass, !show);
    }
    document.getElementById('previewFrame')?.querySelectorAll('.preview-scrollbar').forEach(track => {
      track._syncPreviewScrollbar?.();
    });
  }

  function restoreWorkspaceLayout(incoming) {
    const saved = settingsSnapshot(incoming);
    if (incoming && typeof settings !== 'undefined' && settings) {
      Object.assign(settings, saved);
    }
    root.settings = typeof settings !== 'undefined' ? settings : saved;

    root.NavbarCollapse?.bind?.();
    const nav = document.querySelector('.edbar');
    if (nav && root.NavbarCollapse?.setCollapsed) {
      const hide = document.getElementById('navbarCollapseHide');
      const reveal = document.getElementById('navbarCollapseShow');
      root.NavbarCollapse.setCollapsed(nav, hide, reveal, !!saved.navbarCollapsed, false);
    }

    root.InsertSidebarCollapse?.bind?.();
    const sidebar = document.getElementById('insertSidebar');
    const main = sidebar?.closest('.main');
    if (sidebar && main && root.InsertSidebarCollapse?.setCollapsed) {
      const hide = document.getElementById('insertSidebarHide');
      const reveal = document.getElementById('insertSidebarShow');
      root.InsertSidebarCollapse.setCollapsed(sidebar, main, hide, reveal, !!saved.insertSidebarCollapsed, false);
    }

    if (root.RulerVisibility?.applyRulerVisibility) {
      root.RulerVisibility.applyRulerVisibility(root.RulerVisibility.savedRulerVisible(saved), { persist: false });
    }
    if (root.RulerCoordinates?.applyRulerCoordinates) {
      root.RulerCoordinates.applyRulerCoordinates(root.RulerCoordinates.savedRulerCoordinatesVisible(saved), {
        persist: false,
      });
    }

    applyPreviewScrollbars(saved);

    root.dispatchEvent(new CustomEvent('workspace-layout-restored', { detail: { settings: saved } }));
    return saved;
  }

  root.addEventListener('qlabel-workspace-settings-hydrated', event => {
    restoreWorkspaceLayout(event.detail?.settings);
  });

  root.WorkspaceLayoutPersistence = {
    restoreWorkspaceLayout,
    applyPreviewScrollbars,
    settingsSnapshot,
  };
})(typeof window !== 'undefined' ? window : globalThis);
