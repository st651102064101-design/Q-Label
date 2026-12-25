(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.RibbonKeytips = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TAB_KEYS = {
    File: 'F',
    Home: 'H',
    Insert: 'N',
    Layout: 'L',
    Picture: 'P',
    Data: 'A',
    View: 'V',
    Tools: 'T',
    Help: 'Y',
  };

  const FILE_MENU_KEYS = {
    New: 'N',
    'Open…': 'O',
    'Recent Files…': 'R',
    'Close label': 'C',
    Save: 'S',
    'Save As…': 'A',
    'Edit History…': 'E',
    'Page Setup…': 'U',
    'Print Preview': 'V',
    'Print…': 'P',
    'Print History': 'I',
    Export: 'X',
    Exit: 'Q',
  };

  let layer = null;
  let wired = false;
  let active = false;
  let altHeld = false;
  let stage = 'root';
  const bindings = new Map();
  let navigation = { tab: '', group: null, file: false };

  function computeStyle(el) {
    return (typeof getComputedStyle === 'function' ? getComputedStyle : window.getComputedStyle)(el);
  }

  function projectHomeOpen() {
    const home = document.getElementById('projectHome');
    if (!home || home.hidden) return false;
    const style = computeStyle(home);
    return style.display !== 'none' && style.visibility !== 'hidden';
  }

  function blocked() {
    if (projectHomeOpen()) return true;
    if (window.ModalWindowStack?.top?.()) return true;
    if (document.querySelector('dialog[open], .tis-picker-backdrop')) return true;
    const help = document.getElementById('helpModal');
    if (help && computeStyle(help).display !== 'none') return true;
    return false;
  }

  function visible(el) {
    if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
    const style = computeStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function badge(key, target) {
    const rect = target.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return null;
    const tip = document.createElement('span');
    tip.className = 'ribbon-keytip';
    tip.textContent = key;
    tip.style.left = `${Math.round(rect.left + 2)}px`;
    tip.style.top = `${Math.round(rect.top + 2)}px`;
    return tip;
  }

  function bindClick(key, target, run) {
    bindings.set(key, { run });
    return badge(key, target);
  }

  function ensureInit() {
    if (wired || typeof document === 'undefined' || !document.body) return wired;
    layer = document.createElement('div');
    layer.className = 'ribbon-keytips-layer';
    layer.setAttribute('aria-hidden', 'true');
    layer.hidden = true;
    document.body.append(layer);
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('resize', refresh);
    window.addEventListener('scroll', refresh, true);
    const style = document.createElement('style');
    style.textContent = '.ribbon-keytips-layer{position:fixed;inset:0;z-index:10050;pointer-events:none}.ribbon-keytips-layer[hidden]{display:none!important}.ribbon-keytip{position:fixed;min-width:14px;padding:1px 4px;border:1px solid #8a8886;border-radius:2px;background:#fff7c2;color:#1f1f1f;font:600 11px/14px "Segoe UI",Tahoma,sans-serif;box-shadow:0 1px 2px #0002;pointer-events:none;text-transform:uppercase;letter-spacing:.02em}body.ribbon-keytips-active .ribbon-tab,body.ribbon-keytips-active .ribbon-command,body.ribbon-keytips-active .ribbon-quick-button,body.ribbon-keytips-active .tool-search,body.ribbon-keytips-active .ribbon-group,body.ribbon-keytips-active .icon-btn{outline:1px solid #0000}';
    document.head.append(style);
    wired = true;
    return wired;
  }

  function clear() {
    if (!layer) return;
    layer.replaceChildren();
    layer.hidden = true;
    active = false;
    stage = 'root';
    navigation = { tab: '', group: null, file: false };
    bindings.clear();
    document.body.classList.remove('ribbon-keytips-active');
  }

  function paint(nodes) {
    if (!layer) return;
    if (!altHeld) {
      clear();
      return;
    }
    layer.replaceChildren();
    for (const node of nodes) if (node) layer.append(node);
    layer.hidden = false;
    document.body.classList.add('ribbon-keytips-active');
    active = true;
  }

  function nextKey(label, used, preferred) {
    if (preferred && !used.has(preferred)) return preferred;
    const words = String(label || '').trim().split(/\s+/);
    for (const word of words) {
      const key = word.replace(/[^A-Za-z0-9]/g, '')[0]?.toUpperCase();
      if (key && !used.has(key)) return key;
    }
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    for (const key of alphabet) if (!used.has(key)) return key;
    return '1';
  }

  function assignKeys(targets, runFor, keyFor) {
    const tips = [];
    const used = new Set();
    targets.forEach((target, index) => {
      if (!visible(target)) return;
      const label = target.querySelector?.('.fm-label')?.textContent
        || target.querySelector?.('.ribbon-group-label')?.textContent
        || target.title
        || target.getAttribute('aria-label')
        || '';
      const preferred = keyFor?.(target, label, index);
      let key = preferred || (index < 9 ? String(index + 1) : nextKey(label, used));
      while (used.has(key)) key = nextKey(label, used);
      used.add(key);
      const tip = bindClick(key, target, () => runFor(target));
      if (tip) tips.push(tip);
    });
    return tips;
  }

  function showRoot() {
    bindings.clear();
    stage = 'root';
    navigation = { tab: '', group: null, file: false };
    const tips = [];
    document.querySelectorAll('.ribbon-quick-commands .ribbon-quick-button').forEach((button, index) => {
      const key = String(index + 1);
      const tip = bindClick(key, button, () => button.click());
      if (tip) tips.push(tip);
    });
    const search = document.querySelector('.tool-search');
    if (search && visible(search)) {
      const tip = bindClick('Q', search, () => {
        const input = document.getElementById('toolSearchInput');
        input?.focus({ preventScroll: true });
        input?.select();
      });
      if (tip) tips.push(tip);
    }
    const print = document.getElementById('edPrintBtn');
    if (print && visible(print)) {
      const tip = bindClick('P', print, () => print.click());
      if (tip) tips.push(tip);
    }
    const settings = document.getElementById('settingsBtn');
    if (settings && visible(settings)) {
      const tip = bindClick('0', settings, () => settings.click());
      if (tip) tips.push(tip);
    }
    document.querySelectorAll('.ribbon-tabs .ribbon-tab').forEach(tab => {
      const name = tabName(tab);
      const key = TAB_KEYS[name];
      if (!key) return;
      const tip = bindClick(key, tab, () => {
        tab.click();
        queueMicrotask(() => {
          if (name === 'File') showFileMenu();
          else showRibbonGroups(name);
        });
      });
      if (tip) tips.push(tip);
    });
    paint(tips);
  }

  function showFileMenu() {
    bindings.clear();
    stage = 'file';
    navigation = { tab: 'File', group: null, file: true };
    const menu = document.querySelector('.ribbon-file-menu');
    if (!menu || menu.hidden) return clear();
    const items = [...menu.querySelectorAll(':scope > [role="menuitem"], :scope > .fm-group > [role="menuitem"]')].filter(visible);
    paint(assignKeys(items, target => target.click(), (_target, label) => FILE_MENU_KEYS[label.trim()]));
  }

  function groupCommands(group) {
    return [...group.querySelectorAll('.ribbon-items .ribbon-command')].filter(visible);
  }

  function showRibbonGroups(tabName) {
    bindings.clear();
    stage = 'groups';
    navigation = { tab: tabName, group: null, file: false };
    const panel = document.getElementById(`ribbon-${tabName.toLowerCase()}`);
    if (!panel || panel.hidden) return clear();
    const groups = [...panel.querySelectorAll('.ribbon-group')].filter(group => groupCommands(group).length);
    const tips = [];
    const used = new Set();
    if (groups.length) {
      for (const group of groups) {
        const label = group.querySelector('.ribbon-group-label')?.textContent?.trim() || 'Group';
        const key = nextKey(label, used);
        used.add(key);
        const anchor = group.querySelector('.ribbon-items') || group;
        const tip = bindClick(key, anchor, () => showGroupCommands(group));
        if (tip) tips.push(tip);
      }
    }
    if (tabName === 'Home') {
      const format = document.querySelector('.text-format-tools:not([hidden])');
      if (format && format.querySelector('.text-format-row button')) {
        const key = nextKey('Text formatting', used, 'T');
        used.add(key);
        const tip = bindClick(key, format, () => showGroupCommands(format));
        if (tip) tips.push(tip);
      }
    }
    if (!tips.length) {
      showGroupCommands(panel, true);
      return;
    }
    paint(tips);
  }

  function showGroupCommands(container, flatPanel) {
    bindings.clear();
    stage = 'commands';
    navigation.group = container;
    let commands = [];
    if (flatPanel || container.classList.contains('ribbon-panel')) {
      commands = [...container.querySelectorAll('.ribbon-command')].filter(visible);
    } else if (container.classList.contains('text-format-tools')) {
      commands = [...container.querySelectorAll('.text-format-row button')].filter(visible);
    } else {
      commands = groupCommands(container);
    }
    if (!commands.length) return clear();
    paint(assignKeys(commands, target => target.click()));
  }

  function showRibbonPanel(tabName) {
    showRibbonGroups(tabName);
  }

  function activate(options = {}) {
    if (!ensureInit() || active || blocked()) return false;
    if (!options.force && !altHeld) return false;
    showRoot();
    return true;
  }

  function retreat() {
    if (stage === 'commands' && navigation.file) {
      showFileMenu();
      return true;
    }
    if (stage === 'commands' && navigation.tab && navigation.group) {
      showRibbonGroups(navigation.tab);
      return true;
    }
    if (stage === 'groups' || stage === 'file') {
      showRoot();
      return true;
    }
    clear();
    return true;
  }

  function consumeKey(event) {
    if (!active || event.ctrlKey || event.metaKey) return false;
    if (event.key === 'Escape') {
      event.preventDefault();
      return retreat();
    }
    if (event.key.length !== 1) return false;
    const key = event.key.toUpperCase();
    const binding = bindings.get(key);
    if (!binding) return false;
    event.preventDefault();
    event.stopImmediatePropagation();
    const run = binding.run;
    if (stage === 'commands') clear();
    run();
    return true;
  }

  function tabName(tab) {
    return tab?.dataset?.ribbonTab
      || (typeof window !== 'undefined' && window.ribbonTabName?.(tab))
      || tab?.querySelector?.('.ribbon-tab-label')?.textContent?.trim()
      || tab?.textContent?.trim()
      || '';
  }

  function syncAltHeld(event) {
    altHeld = !!event?.altKey;
  }

  function onWindowBlur() {
    altHeld = false;
    if (active) clear();
  }

  function onKeyDown(event) {
    syncAltHeld(event);
    if (!active && !event.altKey && event.key !== 'Alt') return;
    if (blocked()) {
      if (active) clear();
      return;
    }
    if (active && !event.altKey && event.key !== 'Escape') {
      clear();
      return;
    }
    const letter = event.key.length === 1 ? event.key.toUpperCase() : '';
    const altChord = event.altKey && !event.ctrlKey && !event.metaKey && !event.repeat && letter;
    // Alt+Q focuses tool search; leave that shortcut to tool-search.js.
    if (altChord && letter === 'Q') return;
    if (altChord && !active) {
      event.preventDefault();
      if (!ensureInit()) return;
      showRoot();
      consumeKey(event);
      return;
    }
    if (event.key === 'Alt' && !event.repeat && !event.ctrlKey && !event.metaKey) {
      altHeld = true;
      if (!active && !blocked()) {
        event.preventDefault();
        showRoot();
      }
      return;
    }
    if (consumeKey(event)) return;
  }

  function onKeyUp(event) {
    syncAltHeld(event);
    if (event.key === 'Alt') altHeld = false;
    if (!altHeld && active) clear();
  }

  function refresh() {
    if (blocked()) {
      if (active) clear();
      return;
    }
    if (!active || !altHeld) {
      if (active) clear();
      return;
    }
    if (stage === 'root') showRoot();
    else if (stage === 'file') showFileMenu();
    else if (stage === 'groups' && navigation.tab) showRibbonGroups(navigation.tab);
    else if (stage === 'commands' && navigation.group) showGroupCommands(navigation.group);
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ensureInit);
    else ensureInit();
  }

  return {
    activate,
    clear,
    consumeKey,
    ensureInit,
    retreat,
    TAB_KEYS,
    FILE_MENU_KEYS,
    showRoot,
    showRibbonGroups,
    showRibbonPanel,
    showFileMenu,
    showGroupCommands,
    _bindings: () => bindings,
    _stage: () => stage,
    _setAltHeldForTest: value => { altHeld = !!value; },
  };
});
