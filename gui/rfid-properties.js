(function () {
  'use strict';
  // Property pages of the RFID Encoder object: RFID, Security and Error Handling (Data Sources uses the shared data source editor).
  const Rfid = window.RfidEncoder;
  if (!Rfid) return;

  const style = document.createElement('style');
  style.textContent = '#objectProperties form .rfid-group{margin:10px 0 0;padding:0;border:0}#objectProperties form .rfid-group>legend{padding:0;margin:0 0 6px;font-weight:600}'
    + '#objectProperties form .rfid-note{margin:4px 0 0;color:var(--muted,#64748b);font-size:11px}#objectProperties form .rfid-inline{display:flex;align-items:center;gap:10px}#objectProperties form .rfid-inline>label{flex:1 1 auto}'
    + '#objectProperties form .rfid-radio{display:flex;align-items:center;gap:8px;margin:4px 0}#objectProperties form .rfid-radio input{width:auto;margin:0}'
    + '#objectProperties form .rfid-errors{display:grid;grid-template-columns:180px minmax(0,1fr);gap:16px;align-items:start}#objectProperties form .rfid-errors select[size]{width:100%;min-height:132px}'
    + '#objectProperties form .rfid-checks label{display:flex;align-items:center;gap:8px;margin:5px 0}#objectProperties form .rfid-checks input[type=checkbox]{width:auto;margin:0}#objectProperties form .rfid-checks .rfid-sub{margin-left:26px}';
  document.head.append(style);

  // Fill any setting missing from older or hand-edited files so every control has a value.
  function ensure(draft) {
    const base = Rfid.defaults(draft.rfid?.technology).rfid, cfg = draft.rfid = draft.rfid || {};
    for (const [key, value] of Object.entries(base)) if (cfg[key] === undefined) cfg[key] = structuredClone(value);
    cfg.security = { ...base.security, ...(cfg.security || {}) };
    cfg.error_handling = { ...base.error_handling, ...(cfg.error_handling || {}) };
    for (const id of Object.keys(base.error_handling)) cfg.error_handling[id] = { ...base.error_handling[id], ...(cfg.error_handling[id] || {}) };
    return cfg;
  }

  function field(caption, control) {
    const label = document.createElement('label'), title = document.createElement('span');
    title.textContent = caption; label.append(title, control); return label;
  }
  function select(options, value, onChange, disabled = false) {
    const input = document.createElement('select');
    for (const item of options) {
      const [id, text] = Array.isArray(item) ? item : [item.id ?? item, item.label ?? item];
      const option = document.createElement('option'); option.value = id; option.textContent = text; input.append(option);
    }
    input.value = value; input.disabled = disabled; input.onchange = () => onChange(input.value);
    return input;
  }
  function text(value, onChange, disabled = false) {
    const input = document.createElement('input'); input.type = 'text'; input.value = value ?? ''; input.disabled = disabled;
    input.oninput = () => onChange(input.value); return input;
  }
  function checkbox(caption, checked, onChange, disabled = false) {
    const label = document.createElement('label'), input = document.createElement('input');
    input.type = 'checkbox'; input.checked = !!checked; input.disabled = disabled; input.onchange = () => onChange(input.checked);
    label.append(input, document.createTextNode(caption)); return label;
  }
  function group(title) {
    const box = document.createElement('fieldset'), legend = document.createElement('legend');
    box.className = 'rfid-group'; legend.textContent = title; box.append(legend); return box;
  }
  function note(message) { const p = document.createElement('p'); p.className = 'rfid-note'; p.textContent = message; return p; }

  function rfidPage(form, draft, cfg, change, rerender) {
    form.append(field('Encoder Type', select(Rfid.TECHNOLOGIES, cfg.technology, value => { cfg.technology = value; change(); })));
    form.append(field('Action', select([['write', 'Write Data']], cfg.action, () => {}, true)));

    const location = group('Data Location');
    location.append(field('Location', select(Rfid.LOCATIONS, cfg.location, value => { cfg.location = value; cfg.start_block = Rfid.defaultStartBlock(value); change(); rerender(); })));
    const start = document.createElement('input');
    start.type = 'number'; start.min = '0'; start.step = '1'; start.value = String(cfg.start_block);
    start.oninput = () => { if (!start.checkValidity() || start.value === '') return; cfg.start_block = Math.max(0, Math.floor(Number(start.value))); change(); };
    const row = document.createElement('div'); row.className = 'rfid-inline';
    row.append(field('Start Block', start), note(`(Block Size: ${Rfid.BLOCK_BITS} bits)`));
    location.append(row); form.append(location);

    const format = group('Data Format');
    format.append(field('Encoding Scheme', select(Rfid.SCHEMES, cfg.scheme, value => { cfg.scheme = value; change(); rerender(); })));
    if (cfg.scheme !== 'Hexadecimal') format.append(note('Only Hexadecimal data can be printed so far. Other schemes are saved with the template.'));
    form.append(format);

    const options = document.createElement('button'); options.type = 'button'; options.textContent = 'Encoder Options...'; options.disabled = true; options.title = 'No extra options are available yet';
    form.append(options);
  }

  function securityPage(form, draft, cfg, change, rerender) {
    const security = cfg.security, custom = security.mode === 'document';
    for (const [value, caption] of [['driver', "Use driver's settings"], ['document', 'Specify security settings for this document']]) {
      const label = document.createElement('label'), input = document.createElement('input');
      label.className = 'rfid-radio'; input.type = 'radio'; input.name = 'rfid-security-mode'; input.checked = security.mode === value;
      input.onchange = () => { security.mode = value; change(); rerender(); };
      label.append(input, document.createTextNode(caption)); form.append(label);
    }
    if (!custom) return;
    const access = group('Access Control');
    access.append(field('EPC/UII Block', select(Rfid.ACCESS_LEVELS, security.epc, value => { security.epc = value; change(); })));
    const userRow = document.createElement('div'); userRow.className = 'rfid-inline';
    const range = document.createElement('button'); range.type = 'button'; range.textContent = 'Range...'; range.disabled = true; range.title = 'User block ranges are not available yet';
    userRow.append(field('User Block', select(Rfid.ACCESS_LEVELS, security.user, value => { security.user = value; change(); })), range);
    access.append(userRow);
    access.append(field('TID Block', select([['lock_permanently', 'Lock Permanently']], 'lock_permanently', () => {}, true)));
    access.append(field('Access Password', select(Rfid.ACCESS_LEVELS, security.access, value => { security.access = value; change(); rerender(); })));
    access.append(field('Kill Password', select(Rfid.ACCESS_LEVELS, security.kill, value => { security.kill = value; change(); })));
    form.append(access);

    const password = group('Access Password'), passwordOn = security.access !== 'open';
    password.append(field('New Password', text(security.access_password_new, value => { security.access_password_new = value; change(); }, !passwordOn)));
    password.append(field('Old Password', text(security.access_password_old, value => { security.access_password_old = value; change(); }, !passwordOn)));
    form.append(password);

    const kill = group('Kill Password');
    kill.append(checkbox('Modify Kill Password', security.modify_kill, value => { security.modify_kill = value; change(); rerender(); }));
    if (security.modify_kill) {
      kill.append(field('Password Source', select(Rfid.PASSWORD_SOURCES, security.kill_password_source, value => { security.kill_password_source = value; change(); })));
      kill.append(field('New Kill Password', text(security.kill_password, value => { security.kill_password = value; change(); })));
    } else kill.append(field('New Kill Password', text('', () => {}, true)));
    form.append(kill);
    form.append(note('Security settings are saved with the template. Lock and password commands are not sent to the printer yet.'));
  }

  function errorPage(form, draft, cfg, change, rerender, state) {
    const condition = state.condition && Rfid.ERROR_CONDITIONS.some(item => item.id === state.condition) ? state.condition : Rfid.ERROR_CONDITIONS[0].id;
    state.condition = condition;
    const settings = cfg.error_handling[condition];
    const layout = document.createElement('div'); layout.className = 'rfid-errors';
    const list = document.createElement('select'); list.size = Rfid.ERROR_CONDITIONS.length; list.setAttribute('aria-label', 'Error Condition');
    for (const item of Rfid.ERROR_CONDITIONS) { const option = document.createElement('option'); option.value = item.id; option.textContent = item.label; list.append(option); }
    list.value = condition; list.onchange = () => { state.condition = list.value; rerender(); };
    const left = document.createElement('div'), title = document.createElement('div'); title.textContent = 'Error Condition:'; left.append(title, list);

    const right = document.createElement('div'), heading = document.createElement('div'); heading.textContent = 'Actions to take:';
    const checks = document.createElement('div'); checks.className = 'rfid-checks';
    const toggle = (key, caption, disabled = false) => checkbox(caption, settings[key], value => { settings[key] = value; change(); rerender(); }, disabled);
    checks.append(toggle('display_warning', 'Display warning in design area'));
    // An encoder has no artwork, so it never prints when something is wrong.
    const noPrint = toggle('do_not_print', 'Do not print object', true); noPrint.querySelector('input').checked = true; checks.append(noPrint);
    checks.append(toggle('use_placeholder', 'Use placeholder data'));
    const placeholder = field('Data', text(settings.placeholder_data, value => { settings.placeholder_data = value; change(); }, !settings.use_placeholder)); placeholder.classList.add('rfid-sub'); checks.append(placeholder);
    checks.append(toggle('write_log', 'Write message to log'));
    checks.append(toggle('invalidate_label', 'Invalidate label'));
    const styleField = field('Style', select(['Large X'], settings.invalidate_style || 'Large X', value => { settings.invalidate_style = value; change(); }, !settings.invalidate_label)); styleField.classList.add('rfid-sub'); checks.append(styleField);
    checks.append(toggle('ask_abort', 'Ask user whether to abort print job'));
    checks.append(toggle('always_abort', 'Always abort print job'));
    right.append(heading, checks);
    layout.append(left, right); form.append(layout);
    form.append(note('These choices are saved with the template. Printing stops with a message when the hexadecimal data is invalid; the other actions are not applied yet.'));
  }

  const pageState = {};
  function mount(form, { page, draft, onChange }) {
    const cfg = ensure(draft), change = () => onChange?.();
    const rerender = () => { form.replaceChildren(); build(); };
    const build = () => {
      if (page === 'RFID') rfidPage(form, draft, cfg, change, rerender);
      else if (page === 'Security') securityPage(form, draft, cfg, change, rerender);
      else if (page === 'Error Handling') errorPage(form, draft, cfg, change, rerender, pageState);
    };
    build();
  }
  window.RfidProperties = { mount, ensure, pages: ['RFID', 'Security', 'Error Handling'] };
})();
