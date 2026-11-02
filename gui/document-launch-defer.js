'use strict';

(function loadRemainingGuiScripts() {
  const DEFERRED_SCRIPTS = [
    'new-label-wizard.js',
    'project-home.js',
    'image-export.js',
    'image-export-dialog.js',
    'data-source-engine.js',
    'source-preview.js',
    'database-import.bundle.js',
    'database-field-names.js',
    'database-type-icons.js',
    'database-provider-types.js',
    'database-native-flow.js',
    'database-setup.js',
    'vendor/sql-asm.js',
    'database-engine.js',
    'database-manager.js',
    'data-sources.js',
    'page-setup-capabilities.js',
    'template-scaling.js',
    'stock-antenna-catalog.js',
    'stock-guides.js',
    'page-setup.js',
    'stock-guides-ui.js',
    'ruler-visibility.js',
    'workspace-modals.js',
    'save-as-flow.js',
    'ribbon-help-icons.js',
    'label-action-icons.js',
    'file-menu-hover.js',
    'ribbon-tab-behavior.js',
    'undo-dropdown.js',
    'ribbon.js',
    'word-symbols.js',
    'halal-symbols.js',
    'formatting-capabilities.js',
    'formatting-toolbar.js',
    'font-family-picker.js',
    'svg-select.js',
    'tis-symbols.js',
    'insert-tools.js',
    'table-design.js',
    'table-axis-operations.js',
    'table-context-menu.js',
    'table-tools.js',
    'object-properties-document.js',
    'object-position.js',
    'object-properties-position.js',
    'object-properties-border.js',
    'object-properties-pages.js',
    'object-properties-symbology.js',
    'object-properties.js',
    'object-context-menu.js',
    'layer-order.js',
    'layer-manager.js',
    'stock-catalog.js',
    'stock-catalog-ui.js',
    'stock-apply.js',
    'stock-preview.js',
    'new-label-stock-mode.js',
    'template-library-catalog.js',
    'template-browser-filter-catalog.js',
    'library-editability.js',
    'library-industry-batches-data.js',
    'library-industry-batches.js',
    'template-browser.js',
    'photo-registration.js',
    'print-calibration.js',
    'print-dialog.js',
    'modal-preview.js',
    'page-design-options.js',
    'tool-search.js',
    'ribbon-title-layout.js',
    'modal-windows.js',
    'barcode-categories.js',
    'barcode-catalog.js',
    'shape-definitions.js',
    'shape-tools.js',
    'floating-menu-top-layer.js',
    'tool-menus.js',
    'ribbon-hover-menus.js',
    'template-pages.js',
    'database-record-navigator.js',
    'action-button-ui.js',
    'page-add-hover.js',
    'sidebar-contrast.js',
  ];

  const CRITICAL_SCRIPTS = ['data-source-engine.js','page-setup-capabilities.js','template-scaling.js','stock-antenna-catalog.js','stock-guides.js','page-setup.js','stock-guides-ui.js','ruler-visibility.js','workspace-modals.js','save-as-flow.js','ribbon-help-icons.js','label-action-icons.js','file-menu-hover.js','ribbon-tab-behavior.js','undo-dropdown.js','ribbon.js','table-design.js','shape-definitions.js','shape-tools.js'];
  function loadSequential(index, done, files=DEFERRED_SCRIPTS) {
    if (index >= files.length) {
      done();
      return;
    }
    const script = document.createElement('script');
    script.src = files[index];
    script.async = false;
    script.onload = () => loadSequential(index + 1, done, files);
    script.onerror = () => {console.error('Required editor script could not load:',script.src);window.zebra?.documentReady?.({error:'A required editor component could not load.'});loadSequential(index + 1, done, files);};
    document.body.appendChild(script);
  }

  async function finishStartup() {
    await window.initializeQlabelApplication?.();
    window.QLabelStartup?.mark('tools-ready');
    if(window.__QLABEL_OPENING_DOCUMENT__&&window.openTemplateBrowser){const open=window.openTemplateBrowser;window.openTemplateBrowser=async(...args)=>{await window.QLabelStartup.loadScript('template-library-catalog.js');return open(...args);};}
  }

  if (!window.__QLABEL_OPENING_DOCUMENT__) {
    loadSequential(0, finishStartup);
    return;
  }

  loadSequential(0,async()=>{
    window.QLabelStartup?.mark('critical-tools-ready');
    await window.__qlabelRunDocumentLaunchCore?.();
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      window.QLabelStartup?.mark('document-first-paint');
      const optional=DEFERRED_SCRIPTS.filter(file=>!CRITICAL_SCRIPTS.includes(file)&&!['word-symbols.js','template-library-catalog.js'].includes(file));
      loadSequential(0,finishStartup,optional);
    }));
  },CRITICAL_SCRIPTS);
})();
