(function (root) {
  'use strict';

  const MATRIX_TYPES = ['qrcode', 'datamatrix'];
  const LINEAR_TYPES = ['barcode128', 'code39', 'code93', 'ean13'];

  function isEditableElement(element) {
    if (!element || element.locked || element.enabled === false) return false;
    if (element.type === 'text') return true;
    if (LINEAR_TYPES.includes(element.type) || MATRIX_TYPES.includes(element.type)) return true;
    if (root.isBarcodeElement?.(element)) return true;
    return false;
  }

  let active = false;
  function syncToggleUi() {
    for (const button of document.querySelectorAll('.data-edit-tool-toggle')) {
      button.setAttribute('aria-pressed', String(active));
      button.classList.toggle('is-active', active);
    }
    const frame = document.getElementById('previewFrame');
    frame?.classList.toggle('is-data-edit-mode', active);
    frame?.closest('.preview-pane')?.classList.toggle('is-data-edit-mode', active);
    const svg = document.querySelector('#previewFrame .canvaswrap > svg');
    svg?.classList.toggle('is-data-edit-mode', active);
  }

  function isActive() {
    return active;
  }

  function syncPlacementCursor() {
    if (!active) {
      root.cancelSidebarPlacement?.();
    }
  }

  function setActive(value, options = {}) {
    active = !!value;
    syncToggleUi();
    if (active) root.CanvasHomeTools?.noteDataEditActivated?.();
    else root.CanvasHomeTools?.syncButtons?.();
    if (!options.preservePlacement) syncPlacementCursor();
    document.dispatchEvent(new CustomEvent('data-edit-mode-changed', { detail: { active } }));
  }

  function toggle() {
    setActive(!active);
  }

  function getEditing() {
    return root.getEditingTemplate?.() || null;
  }

  function getEditorSelIndex(editing) {
    const sel = root.getEditorSel?.();
    return Number.isInteger(sel) ? sel : editing.elements.length - 1;
  }

  function caretAtClick(svg, index, clientX, clientY) {
    const textNode = svg?.querySelector('[data-label-element="' + index + '"] text');
    if (!textNode) return null;
    try {
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const char = textNode.getCharNumAtPosition(pt.matrixTransform(textNode.getScreenCTM().inverse()));
      return char >= 0 ? char + 1 : null;
    } catch {
      return null;
    }
  }

  function openAt(index, clientX, clientY) {
    if (!active) return false;
    const editing = getEditing();
    const element = editing?.elements?.[index];
    if (!isEditableElement(element)) return false;
    if (element.type === 'text') {
      const svg = root.liveOverlay?.() || null;
      const caret = caretAtClick(svg, index, clientX, clientY);
      root.focusTextProperty?.(index, false, null, caret, clientX, clientY);
      return true;
    }
    root.focusBarcodeData?.(index, clientX);
    return true;
  }

  function isPaperPlacementTarget(event) {
    if (!event?.target) return false;
    if (event.target?.closest?.('.hit[data-hit]')) return false;
    if (event.target?.closest?.('.handle-hit, .rotation-hit, .line-controls, .preview-scrollbar, .paper-corner-control, .paper-corner-hit, #previewZoomControl, button, input, select, textarea, [contenteditable="true"]')) {
      return false;
    }
    const frame = document.getElementById('previewFrame');
    return !!frame?.contains(event.target);
  }

  function openAtPaper(event, capturedPoint = null) {
    if (!active || event?.button !== 0 || event.altKey || event.shiftKey || event.ctrlKey || event.metaKey) return false;
    if (!capturedPoint && !isPaperPlacementTarget(event)) return false;
    const point = capturedPoint
      || root.captureEditorPlacementPoint?.(event)
      || root.captureEditorPastePoint?.(event);
    const editing = getEditing();
    if (!point || !editing) return false;
    root.cancelTextClick?.();
    const insert = root.insertEditorElement;
    if (typeof insert !== 'function') return false;
    const previousEditor = document.getElementById('canvasTextEditor');
    if (previousEditor) {
      previousEditor.blur();
      queueMicrotask(() => openAtPaper(event, point));
      return true;
    }
    const item = insert('text', point, '', { skipTextFocus: true, alignInkToPoint: true });
    if (!item) return false;
    const index = getEditorSelIndex(editing);
    root.focusTextProperty?.(index, false, '', 0, event?.clientX, event?.clientY);
    return true;
  }

  function paperPointerTarget(event) {
    if (!event?.target) return false;
    if (
      event.target.closest?.(
        '#ribbon-home,.edbar,#insertSidebar,.text-format-tools,.ocm-home-format,button,input,select,textarea,[contenteditable="true"]',
      )
    ) {
      return false;
    }
    const frame = document.getElementById('previewFrame');
    return !!frame?.contains(event.target);
  }

  function bindPaperPointerDown() {
    const frame = document.getElementById('previewFrame');
    if (!frame || frame.dataset.dataEditPaperBound === 'true') return;
    frame.dataset.dataEditPaperBound = 'true';
    frame.addEventListener(
      'pointerdown',
      (event) => {
        if (!active || event.button !== 0) return;
        if (!paperPointerTarget(event)) return;
        if (!openAtPaper(event)) return;
        event.preventDefault();
        event.stopPropagation();
      },
      true,
    );
  }
  bindPaperPointerDown();
  if (typeof document !== 'undefined' && document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindPaperPointerDown);
  }

  document.addEventListener('keydown', (event) => {
    if (!active || event.key !== 'Escape') return;
    if (document.getElementById('canvasTextEditor') || document.getElementById('canvasBarcodeEditor')) return;
    root.CanvasHomeTools?.activateSelect?.();
  });

  root.DataEditTool = {
    isEditableElement,
    isActive,
    setActive,
    toggle,
    openAt,
    openAtPaper,
    isPaperPlacementTarget,
  };
})(typeof window !== 'undefined' ? window : globalThis);
