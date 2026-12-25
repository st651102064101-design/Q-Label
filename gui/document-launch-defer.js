'use strict';

(function loadRemainingGuiScripts() {
  const DEFERRED_SCRIPTS = [
    'qlabel-brand-ui.js',
    'zpl-wizard.js',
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
    'database-prerequisites.js',
    'database-native-flow.js',
    'database-table-selection.js',
    'database-setup.js',
    'vendor/sql-asm.js',
    'database-engine.js',
    'database-manager.js',
    'print-job-fields.js',
    'data-type-category-dialog.js',
    'data-sources.js',
    'page-setup-capabilities.js',
    'template-scaling.js',
    'stock-antenna-catalog.js',
    'stock-guides.js',
    'page-setup.js',
    'page-setup-wizard.js',
    'stock-guides-ui.js',
    'ruler-visibility.js',
    'ruler-coordinates.js',
    'workspace-modals.js',
    'save-as-flow.js',
    'ribbon-help-icons.js',
    'label-action-icons.js',
    'file-menu-hover.js',
    'ribbon-tab-behavior.js',
    'undo-dropdown.js',
    'object-overflow-warning.js',
    'object-name-editor.js',
    'ribbon.js',
    'ribbon-keytips.js',
    'word-symbols.js',
    'halal-symbols.js',
    'formatting-capabilities.js',
    'editor-word-hotkeys.js',
    'text-paragraph-layout.js',
    'formatting-toolbar.js',
    'number-spinner-hold.js',
    'font-family-picker.js',
    'svg-select.js',
    'tis-symbols.js',
    'barcode-type-icons.js',
    'insert-tools.js',
    'table-design.js',
    'table-axis-operations.js',
    'table-context-menu.js',
    'object-properties-document.js',
    'object-position.js',
    'object-properties-position.js',
    'object-properties-border.js',
    'object-properties-line.js','print-condition-dialog.js','object-properties-pages.js',
    'symbology-profiles.js',
    'object-properties-symbology.js',
    'hri-vbscript.js',
    'hri-options.js',
    'object-properties-hri.js',
    'object-properties.js',
    'object-context-menu.js',
    'table-tools.js',
    'layer-order.js',
    'layer-manager.js',
    'stock-catalog.js',
    'stock-catalog-ui.js',
    'stock-apply.js',
    'stock-preview.js',
    'new-label-stock-mode.js',
    'sticker-ruler.js',
    'own-template-library.js',
    'library-editability.js',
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
    'ribbon-hover-menus.js',
    'encoder-tools.js',
    'template-pages.js',
    'database-record-navigator.js',
    'action-button-ui.js',
    'page-add-hover.js',
    'sidebar-contrast.js',
    'insert-sidebar-collapse.js',
    'right-rail-toggle.js',
  ];

  const CRITICAL_SCRIPTS = ['data-source-engine.js','page-setup-capabilities.js','template-scaling.js','stock-antenna-catalog.js','stock-guides.js','page-setup.js','page-setup-wizard.js','stock-guides-ui.js','ruler-visibility.js','ruler-coordinates.js','workspace-modals.js','save-as-flow.js','ribbon-help-icons.js','label-action-icons.js','file-menu-hover.js','ribbon-tab-behavior.js','undo-dropdown.js','ribbon.js','formatting-capabilities.js','editor-word-hotkeys.js','text-paragraph-layout.js','formatting-toolbar.js','number-spinner-hold.js','table-design.js','object-properties-document.js','object-position.js','object-properties-position.js','object-properties-border.js','object-properties-line.js','print-condition-dialog.js','object-properties-pages.js','object-properties-symbology.js','object-properties.js','modal-windows.js','object-context-menu.js','shape-definitions.js','shape-tools.js','floating-menu-top-layer.js','template-pages.js','page-add-hover.js'];
  function loadOrdered(files, done) {
    let remaining = files.length;
    if (!remaining) return done();
    const settled = () => { if (--remaining === 0) done(); };
    for (const file of files) {
      const script = document.createElement('script');
      // Classic dynamic scripts with async=false fetch in parallel but execute
      // in insertion order. Keep the document's second batch behind first paint.
      script.async = false;
      script.src = file;
      script.onload = settled;
      script.onerror = () => {
        console.error('Required editor script could not load:', script.src);
        window.zebra?.documentReady?.({error:'A required editor component could not load.'});
        settled();
      };
      document.body.appendChild(script);
    }
  }

  async function finishStartup() {
    await window.initializeQlabelApplication?.();
    window.QLabelStartup?.mark('tools-ready');
    if(window.__QLABEL_OPENING_DOCUMENT__&&window.openTemplateBrowser){const open=window.openTemplateBrowser;window.openTemplateBrowser=async(...args)=>{await window.QLabelStartup.loadScript('sticker-ruler.js');await window.QLabelStartup.loadScript('own-template-library.js');return open(...args);};}
  }

  if (!window.__QLABEL_OPENING_DOCUMENT__) {
    loadOrdered(DEFERRED_SCRIPTS, finishStartup);
    return;
  }

  loadOrdered(CRITICAL_SCRIPTS,async()=>{
    window.QLabelStartup?.mark('critical-tools-ready');
    await window.__qlabelRunDocumentLaunchCore?.();
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      window.QLabelStartup?.mark('document-first-paint');
      const optional=DEFERRED_SCRIPTS.filter(file=>!CRITICAL_SCRIPTS.includes(file)&&!['word-symbols.js','own-template-library.js'].includes(file));
      loadOrdered(optional,finishStartup);
    }));
  });
})();
