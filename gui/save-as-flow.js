(function (root, factory) {
  const flow = factory();
  if (typeof module === 'object' && module.exports) module.exports = flow;
  if (root) root.LabelSaveAsFlow = flow;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  let pendingSave = null;
  function saveAs(dependencies) {
    if (pendingSave) return pendingSave;
    pendingSave = runSaveAs(dependencies).finally(() => { pendingSave = null; });
    return pendingSave;
  }

  async function runSaveAs({ getEditing, isFirstSave, getPrinter, rememberPrinter, readEditorIntoDraft, saveFile, saveTemplate, reloadTemplates, selectTemplate, setEditorStatus, alert, clearUnsavedBeforeSelect, finalizeSavedCopy }) {
    if (!getEditing()) return;
    readEditorIntoDraft();
    const storage=globalThis.DatabaseImport?.connections?.storage;
    const draft = storage?storage.packProject(storage.clone(getEditing())):structuredClone(getEditing());
    const firstSave = isFirstSave?.();
    const printer = firstSave && getPrinter?.();
    const result = await saveFile({
      documentKind: 'label',
      defaultName: (draft.name || 'label') + (firstSave ? '' : '-copy') + '.qlabel',
      content: JSON.stringify(draft, null, 2),
    });
    if (result.canceled) {
      if (result.error) alert(result.error);
      return result;
    }
    const filePath = String(result.path || '');
    if (!filePath) throw new Error('The save dialog did not return a file path');
    const name = filePath.split(/[\\/]/).pop().replace(/\.(json|qlabel)$/i, '');
    draft.name = name;
    if (!result.file) throw new Error('The saved document is outside the project folder.');
    const saved = {ok:true,file:result.file,name};
    // The dialog can choose a different name. Save the queue before selecting the new file.
    if (printer && rememberPrinter) {
      try { await rememberPrinter(printer, saved.file); }
      catch (error) { console.warn('Unable to save project printer', error); }
    }
    await reloadTemplates();
    if (clearUnsavedBeforeSelect) clearUnsavedBeforeSelect();
    await selectTemplate(saved.file);
    if (finalizeSavedCopy) finalizeSavedCopy(saved);
    setEditorStatus('ok', 'Saved successfully: ' + filePath);
    return { ...result, name, saved };
  }

  return { saveAs };
});
