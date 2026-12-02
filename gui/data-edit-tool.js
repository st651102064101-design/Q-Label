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
    if (active && !options.keepSelection) root.CanvasHomeTools?.noteDataEditActivated?.();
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

  // While a Data Edit text editor is open every selection overlay is hidden (CSS), so a click on another object lands on
  // the paper layer. Look the object up by its hit rectangle instead, topmost first, so that click can open it.
  function editableObjectAt(event) {
    const svg = root.liveOverlay?.();
    const editing = getEditing();
    if (!svg || !editing || !event) return null;
    const hits = [...svg.querySelectorAll('.hit[data-hit]')];
    for (let i = hits.length - 1; i >= 0; i--) {
      const index = Number(hits[i].dataset.hit);
      if (!isEditableElement(editing.elements?.[index])) continue;
      const rect = hits[i].getBoundingClientRect();
      if (event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom) return { index };
    }
    return null;
  }

  function isPaperPlacementTarget(event) {
    if (!event?.target) return false;
    // An object that cannot be edited here (picture, shape, locked object) must not swallow the click:
    // placing text over it is what the tool is for. Editable objects keep their own click handling.
    const hit = event.target?.closest?.('.hit[data-hit]');
    if (hit && isEditableElement(getEditing()?.elements?.[Number(hit.dataset.hit)])) return false;
    if (event.target?.closest?.('.handle-hit, .rotation-hit, .line-controls, .preview-scrollbar, .paper-corner-control, .paper-corner-hit, #previewZoomControl, button, input, select, textarea, [contenteditable="true"]')) {
      return false;
    }
    const frame = document.getElementById('previewFrame');
    return !!frame?.contains(event.target);
  }

  function openAtPaper(event, capturedPoint = null, attempt = 0) {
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
      // A previous editor that cannot close (it is not focused, or is already closing) must not turn this into an endless
      // microtask loop that freezes the window.
      if (attempt >= 3) return false;
      if (root.CanvasTextEditor?.commit) root.CanvasTextEditor.commit(); else previousEditor.blur();
      queueMicrotask(() => openAtPaper(event, point, attempt + 1));
      return true;
    }
    const item = insert('text', point, '', { skipTextFocus: true, alignInkToPoint: true });
    if (!item) return false;
    const index = getEditorSelIndex(editing);
    root.focusTextProperty?.(index, false, '', 0, event?.clientX, event?.clientY, root.getUndoDepth?.() ?? null);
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
    // The editor can rebuild #previewFrame while switching canvas tools. Bind once
    // at the document capture phase so the next Data Edit activation always reaches
    // the current paper, rather than a discarded frame instance.
    if (document.documentElement?.dataset.dataEditPaperBound === 'true') return;
    document.documentElement.dataset.dataEditPaperBound = 'true';
    document.addEventListener(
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
    editableObjectAt,
  };
})(typeof window !== 'undefined' ? window : globalThis);
