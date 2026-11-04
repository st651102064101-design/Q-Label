(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.EditorWordHotkeys = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function normalizeKey(event) {
    const bus = typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : {};
    if (bus.KeyboardPhysicalKey?.shortcutKey) return bus.KeyboardPhysicalKey.shortcutKey(event);
    const code = String(event.code || '');
    if (/^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase();
    return String(event.key || '').toLowerCase();
  }

  function isEditableTarget(event) {
    return !!event.target?.closest?.('input,textarea,select,[contenteditable="true"],[role="textbox"]');
  }

  /** Find/replace in the open label (not the home template list). */
  function labelFindReplaceActive(event, inEditor) {
    if (!inEditor) return false;
    const target = event.target;
    if (!target?.closest) return true;
    if (target.closest('#tplSearch,#toolSearchInput,#tplList,aside.nav')) return false;
    if (target.closest('dialog[open],[role="dialog"]')) return false;
    if (target.closest('#editorView,#previewFrame,#insertSidebar,.edbar,.ribbon-tabs,.ribbon-panel,.object-context-menu')) return true;
    if (target.closest('input,textarea,[contenteditable="true"],[role="textbox"]')) return false;
    return true;
  }

  function tryShortcut(event, ctx) {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return false;
    if (isEditableTarget(event) && !event.target?.closest?.('#canvasTextEditor')) return false;
    if (!ctx?.editing) return false;

    const key = normalizeKey(event);
    const code = String(event.code || '');

    const formatKey = event.shiftKey && code === 'KeyX'
      ? 'strike'
      : ({ KeyB: 'bold', KeyI: 'italic', KeyU: 'underline' }[code]
        || { b: 'bold', i: 'italic', u: 'underline' }[key]);
    if (formatKey && ctx.toggleFormattingShortcut?.(formatKey)) {
      event.preventDefault();
      event.stopPropagation();
      return true;
    }

    const align = { l: 'left', e: 'center', r: 'right', j: 'justify' }[key];
    if (!event.shiftKey && align && ctx.textTargets?.().length
      && ctx.textTargets().every(item => ctx.supportsControl?.(item, 'text_align'))) {
      ctx.change?.('text_align', align);
      event.preventDefault();
      event.stopPropagation();
      return true;
    }

    const grow = event.key === '>' || (code === 'Period' && event.shiftKey);
    const shrink = event.key === '<' || (code === 'Comma' && event.shiftKey);
    if (event.shiftKey && (grow || shrink) && ctx.textTargets?.().length
      && ctx.supportsControl?.(ctx.textTargets()[0], 'font_size_pt')) {
      const target = ctx.textTargets()[0];
      const current = Number(target.font_size_pt)
        || (target.table_model ? Number(target.table_model.fontSize) * 72 / 25.4 : 11);
      const next = Math.max(1, Math.min(1000, current + (grow ? 1 : -1)));
      ctx.change?.('font_size_pt', next);
      event.preventDefault();
      event.stopPropagation();
      return true;
    }

    if (!event.shiftKey && key === 'd') {
      const targets = (ctx.textTargets?.() || []).filter(item => ctx.supportsControl?.(item, 'font_family'));
      if (!targets.length) return false;
      const index = ctx.editing.elements.indexOf(targets[0]);
      if (index < 0) return false;
      event.preventDefault();
      event.stopPropagation();
      ctx.openFontDialog?.(index);
      return true;
    }

    return false;
  }

  function wireDocumentListener(root) {
    if (!root || root.__editorWordHotkeysWired || typeof document === 'undefined') return;
    root.__editorWordHotkeysWired = true;
    document.addEventListener('keydown', event => {
      if (window.ModalWindowStack?.blocksEditorInput?.(event)) return;
      if (event.target?.closest?.('.object-source-editor, .ose-source-tree, .ose-modal')) return;
      const ctx = typeof window.__editorWordHotkeyContext === 'function' ? window.__editorWordHotkeyContext() : null;
      tryShortcut(event, ctx);
    }, true);
  }

  wireDocumentListener(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);

  return { tryShortcut, normalizeKey, isEditableTarget, labelFindReplaceActive, wireDocumentListener };
});
