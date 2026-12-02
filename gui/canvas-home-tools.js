(function (root) {
  'use strict';

  let selectPreferred = true;

  function syncCanvasSelectCursor() {
    const selectActive = isSelectActive();
    const frame = document.getElementById('previewFrame');
    const svg = document.querySelector('#previewFrame .canvaswrap > svg');
    frame?.classList.toggle('is-canvas-select-mode', selectActive);
    svg?.classList.toggle('is-canvas-select-mode', selectActive);
    if (selectActive && svg) svg.style.cursor = '';
  }

  function syncButtons() {
    const dataEditActive = !!root.DataEditTool?.isActive?.();
    const selectActive = !dataEditActive && selectPreferred;
    for (const button of document.querySelectorAll('.canvas-select-tool-toggle')) {
      button.setAttribute('aria-pressed', String(selectActive));
      button.classList.toggle('is-active', selectActive);
    }
    syncCanvasSelectCursor();
  }

  function isTypingTarget(event) {
    return !!event.target?.closest?.('input,textarea,select,[contenteditable="true"],[role="textbox"]');
  }

  function canvasInlineEditorEmpty() {
    const textEditor = document.getElementById('canvasTextEditor');
    if (textEditor?.isConnected) return !String(textEditor.value || '').trim();
    const barcodeEditor = document.getElementById('canvasBarcodeEditor');
    if (barcodeEditor?.isConnected) return !String(barcodeEditor.value || '').trim();
    return true;
  }

  /** Select (mouse) via A when Data Edit is armed but the user has not started typing yet. */
  function canShortcutActivateSelect() {
    if (!root.DataEditTool?.isActive?.()) return false;
    // A paper text box that is open takes the letters as typing; the A key must never switch tools while it exists.
    if (document.getElementById('canvasTextEditor')?.isConnected) return false;
    return canvasInlineEditorEmpty();
  }

  // Select commits an active inline edit before changing tools. A user who has typed text
  // must never lose it merely by returning to the mouse selection tool.
  function commitPaperTyping() {
    const typing = document.getElementById('canvasTextEditor');
    if (typing?.isConnected) {
      if (root.CanvasTextEditor?.commit) root.CanvasTextEditor.commit();
      else typing.blur();
    }
    const barcodeTyping = document.getElementById('canvasBarcodeEditor');
    if (barcodeTyping?.isConnected) barcodeTyping.blur();
    // The caret and selection helpers live outside the label; hide any left behind so no caret keeps blinking after Select.
    for (const id of ['canvasTextCaret', 'canvasTextSelection', 'canvasBarcodeCaret', 'canvasBarcodeCaretLine']) {
      const helper = document.getElementById(id);
      if (helper && !(typing?.isConnected) && !(barcodeTyping?.isConnected)) helper.hidden = true;
    }
  }
  // Pressing Select runs before the editor naturally loses focus, so commit on press.
  document.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.target?.closest?.('.canvas-select-tool-toggle')) return;
    // Switching on press prevents a native blur from rebuilding the ribbon under the pointer.
    activateSelect({ focusPreview: false });
  }, true);

  function activateSelect(options = {}) {
    selectPreferred = true;
    if (root.DataEditTool?.isActive?.()) {
      root.DataEditTool.setActive(false, { preservePlacement: !!options.preservePlacement });
    } else {
      root.cancelSidebarPlacement?.();
    }
    // Data Edit owns the object commands. Leave that mode before committing so the commit redraw
    // cannot briefly expose Cut, Copy, Paste, Duplicate, or Delete object in the ribbon.
    commitPaperTyping();
    syncButtons();
    if (options.focusPreview !== false) {
      document.getElementById('previewFrame')?.focus({ preventScroll: true });
    }
    document.dispatchEvent(new CustomEvent('canvas-home-tool-changed', { detail: { tool: 'select' } }));
  }

  function activateDataEdit(options = {}) {
    selectPreferred = false;
    root.DataEditTool?.setActive(true);
    syncButtons();
    if (options.focusPreview !== false) {
      document.getElementById('previewFrame')?.focus({ preventScroll: true });
    }
    document.dispatchEvent(new CustomEvent('canvas-home-tool-changed', { detail: { tool: 'data-edit' } }));
  }

  function noteDataEditActivated() {
    selectPreferred = false;
    root.clearEditorObjectSelectionForDataEdit?.();
    syncButtons();
  }

  function isDataEditBlockingObjectChrome() {
    return !!root.DataEditTool?.isActive?.();
  }

  function isDataEditIdleForObjectTools() {
    if (!root.DataEditTool?.isActive?.()) return false;
    return (
      !document.getElementById('canvasTextEditor')?.isConnected
      && !document.getElementById('canvasBarcodeEditor')?.isConnected
    );
  }

  function isSelectActive() {
    return !root.DataEditTool?.isActive?.() && selectPreferred;
  }

  document.addEventListener('data-edit-mode-changed', syncButtons);
  document.addEventListener('preview-updated', syncCanvasSelectCursor);
  document.addEventListener('canvas-home-tool-changed', syncCanvasSelectCursor);

  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (event.isComposing || event.keyCode === 229) return;
    if (document.body?.classList?.contains('ribbon-keytips-active')) return;
    if (!root.getEditingTemplate?.()) return;
    const letter =
      root.KeyboardPhysicalKey?.physicalLetter?.(event)
      ?? (String(event.key || '').length === 1 ? String(event.key).toLowerCase() : '');
    if (letter === 't') {
      if (isTypingTarget(event)) return;
      event.preventDefault();
      activateDataEdit();
      return;
    }
    if (letter !== 'a') return;
    if (!canShortcutActivateSelect()) return;
    const canvasEditor = event.target?.closest?.('#canvasTextEditor,#canvasBarcodeEditor');
    if (canvasEditor?.isConnected) return;
    if (isTypingTarget(event)) return;
    event.preventDefault();
    activateSelect();
  });

  root.CanvasHomeTools = {
    activateSelect,
    activateDataEdit,
    syncButtons,
    noteDataEditActivated,
    isSelectActive,
    canShortcutActivateSelect,
    isDataEditBlockingObjectChrome,
    isDataEditIdleForObjectTools,
    returnToSelectAfterDataEdit: () => activateSelect({ focusPreview: true }),
  };
})(typeof window !== 'undefined' ? window : globalThis);
