(function () {
  'use strict';
  // Arrow beside the zoom panel (vertically centred on it) that hides the right-hand floating tools (zoom panel and object align rail), plus an arrow to bring them back.
  // The hide arrow only appears while the pointer is over the zoom panel. Once the tools are hidden, hovering anywhere over the zoom panel's old footprint shows the show arrow.
  const pane = document.querySelector('.preview-pane');
  const zoom = document.getElementById('previewZoomControl');
  if (!pane || !zoom || document.getElementById('rightRailHide')) return;
  const KEY = 'qlabel.rightRailHidden';
  const icon = path => `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
  const make = (id, title, path) => {
    const button = document.createElement('button');
    button.type = 'button'; button.id = id; button.className = 'right-rail-toggle';
    button.title = title; button.setAttribute('aria-label', title);
    button.innerHTML = icon(path);
    return button;
  };
  const hide = make('rightRailHide', 'Hide right tools', 'm6 4 4 4-4 4');
  const reveal = make('rightRailReveal', 'Show right tools', 'm10 4-4 4 4 4');
  hide.setAttribute('aria-expanded', 'true');
  // Invisible hover zone the size of the zoom panel: people remember where the panel was, so hovering anywhere there reveals the arrow.
  const zone = document.createElement('div');
  zone.id = 'rightRailZone';
  zone.setAttribute('aria-hidden', 'true');
  const style = document.createElement('style');
  style.textContent = '.right-rail-toggle{position:absolute;top:0;right:0;z-index:26;display:grid;place-items:center;width:22px;height:28px;padding:0;border:1px solid #d7dee8;border-radius:6px;background:rgba(255,255,255,.92);color:#64748b;cursor:pointer;box-shadow:0 2px 8px rgba(15,23,42,.1);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}'
    + '.right-rail-toggle:hover{color:#15803d;background:#e7f6ec;border-color:#cde8d5}.right-rail-toggle:focus-visible{outline:2px solid var(--accent,#16a34a);outline-offset:2px}.right-rail-toggle[hidden]{display:none!important}'
    + '#rightRailHide{opacity:0;pointer-events:none;transition:opacity .12s ease}#rightRailHide.is-visible,#rightRailHide:focus-visible{opacity:1;pointer-events:auto}'
    + '#rightRailReveal{opacity:0;transition:opacity .12s ease}#rightRailReveal:hover,#rightRailReveal:focus-visible,#rightRailReveal.is-visible{opacity:1}'
    + '#rightRailZone{position:absolute;z-index:25;display:none}.preview-pane.is-right-rail-hidden #rightRailZone{display:block}'
    + '.preview-pane.is-right-rail-hidden #previewZoomControl,.preview-pane.is-right-rail-hidden #objectTools{display:none!important}';
  document.head.append(style);

  // Place both arrows level with the middle of the zoom panel and size the hover zone to it. The last measured box is kept while the panel is hidden.
  let box = null;
  const place = () => {
    const paneRect = pane.getBoundingClientRect();
    if (zoom.getClientRects().length) {
      const r = zoom.getBoundingClientRect();
      box = { right: paneRect.right - r.right, left: paneRect.right - r.left, middle: r.top - paneRect.top + r.height / 2, top: r.top - paneRect.top, width: r.width, height: r.height };
    }
    if (!box) return;
    const top = `${Math.round(box.middle - 14)}px`;
    hide.style.top = reveal.style.top = top;
    hide.style.right = `${Math.round(box.left + 4)}px`;
    reveal.style.right = `${Math.round(box.right)}px`;
    zone.style.top = `${Math.round(box.top - 6)}px`;
    zone.style.right = `${Math.round(box.right - 6)}px`;
    zone.style.width = `${Math.round(box.width + 12)}px`;
    zone.style.height = `${Math.round(box.height + 12)}px`;
  };

  const grace = (button) => {
    let timer = null;
    return on => {
      clearTimeout(timer);
      if (on) { button.classList.add('is-visible'); return; }
      timer = setTimeout(() => button.classList.remove('is-visible'), 160);
    };
  };
  const showHide = grace(hide), showReveal = grace(reveal);
  for (const node of [zoom, hide]) {
    node.addEventListener('pointerenter', () => { place(); showHide(true); });
    node.addEventListener('pointerleave', () => showHide(false));
  }
  for (const node of [zone, reveal]) {
    node.addEventListener('pointerenter', () => showReveal(true));
    node.addEventListener('pointerleave', () => showReveal(false));
  }
  zoom.addEventListener('focusin', () => showHide(true));
  zoom.addEventListener('focusout', () => showHide(false));

  const apply = hidden => {
    if (hidden) place();
    pane.classList.toggle('is-right-rail-hidden', hidden);
    hide.hidden = hidden; reveal.hidden = !hidden;
    hide.classList.remove('is-visible'); reveal.classList.remove('is-visible');
    hide.setAttribute('aria-expanded', String(!hidden));
    if (!hidden) place();
    try { localStorage.setItem(KEY, hidden ? '1' : '0'); } catch {}
  };
  hide.onclick = () => { apply(true); };
  reveal.onclick = () => { apply(false); };
  pane.append(zone, hide, reveal);

  new ResizeObserver(place).observe(pane);
  window.addEventListener('resize', place);
  let stored = false;
  try { stored = localStorage.getItem(KEY) === '1'; } catch {}
  place();
  apply(stored);
  requestAnimationFrame(place);
})();
