(function () {
  const sidebar = document.getElementById('insertSidebar');
  const frame = document.getElementById('previewFrame');
  if (!sidebar || !frame) return;
  const grip=document.createElement('div');
  grip.setAttribute('role','separator');grip.setAttribute('aria-label','Resize tools sidebar');grip.setAttribute('aria-orientation','vertical');grip.tabIndex=0;
  grip.style.cssText='position:absolute;right:0;top:0;bottom:0;width:8px;z-index:20;cursor:ew-resize;touch-action:none;background:transparent';
  sidebar.append(grip);
  const setWidth=value=>{const max=Math.max(150,Math.min(400,window.innerWidth-320)),width=Math.max(150,Math.min(max,Number(value)||164));sidebar.style.width=width+'px';sidebar.style.minWidth=width+'px';sidebar.style.flexBasis=width+'px';grip.setAttribute('aria-valuenow',String(Math.round(width)));return width;};
  try{setWidth(localStorage.getItem('qlabel-sidebar-width'));}catch{setWidth(164);}
  grip.addEventListener('pointerdown',event=>{if(event.button!==0)return;event.preventDefault();const start=event.clientX,width=sidebar.getBoundingClientRect().width;document.body.classList.add('resize-ew');grip.setPointerCapture(event.pointerId);const move=e=>setWidth(width+e.clientX-start),finish=()=>{document.body.classList.remove('resize-ew');grip.removeEventListener('pointermove',move);try{localStorage.setItem('qlabel-sidebar-width',String(sidebar.getBoundingClientRect().width));}catch{}};grip.addEventListener('pointermove',move);grip.addEventListener('pointerup',finish,{once:true});grip.addEventListener('pointercancel',finish,{once:true});});
  grip.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight'].includes(event.key))return;event.preventDefault();const width=setWidth(sidebar.getBoundingClientRect().width+(event.key==='ArrowRight'?10:-10));try{localStorage.setItem('qlabel-sidebar-width',String(width));}catch{}});
  window.addEventListener('resize',()=>setWidth(sidebar.getBoundingClientRect().width));
  const iconColors=document.createElement('style');
  iconColors.textContent=`
    #insertSidebar .insert-tool[data-add] > svg { color:#334155; }
    #insertSidebar .insert-tool[data-add="picture"] > svg { color:#2874b9; }
    #insertSidebar .insert-tool[data-add="text"] > svg { color:#2563a6; }
    #insertSidebar .insert-tool[data-add="rectangle"] > svg,
    #insertSidebar .insert-tool[data-add="ellipse"] > svg,
    #insertSidebar .insert-tool[data-add="line"] > svg { color:#7c3aed; }
    #insertSidebar .insert-tool[data-add="barcode"] > svg,
    #insertSidebar .insert-tool[data-add="qrcode"] > svg,
    #insertSidebar .insert-tool[data-add="datamatrix"] > svg { color:#111827; }
    #insertSidebar .source-group[data-group] .source-group-header svg { color:#3974a8; stroke:currentColor; }
    #insertSidebar .source-group[data-group="Database Fields"] .source-group-header svg,
    #insertSidebar .source-group[data-group="Table Data Fields"] .source-group-header svg { color:#138b62; }
    #insertSidebar .source-group[data-group="Time"] .source-group-header svg,
    #insertSidebar .source-group[data-group="Date"] .source-group-header svg { color:#d27715; }
    #insertSidebar .source-group[data-group="Serial Number"] .source-group-header svg { color:#7956bf; }
    #insertSidebar .source-group[data-group="Data Entry Fields"] .source-group-header svg { color:#c26b22; }
    #insertSidebar .source-group[data-group="Named Data Sources"] .source-group-header svg { color:#ad5491; }
    #insertSidebar .source-group[data-group="Libraries"] .source-group-header svg { color:#a87921; }
    #insertSidebar .source-group[data-group="Global Data Fields"] .source-group-header svg { color:#168e98; }
    #insertSidebar .source-group[data-group="Object Values"] .source-group-header svg { color:#7355b6; }
    #insertSidebar .source-group[data-group="Print Job Fields"] .source-group-header svg { color:#2972a5; }
    #insertSidebar .source-group[data-group="External File"] .source-group-header svg { color:#b56e24; }
    #insertSidebar .source-group[data-group="Script / Expressions"] .source-group-header svg { color:#b15862; }
    #insertSidebar .source-group[data-group] .source-item .source-item-icon svg { stroke:currentColor; }
    #insertSidebar .source-group[data-group] .source-item .source-item-icon { color:#3974a8; }
    #insertSidebar .source-group[data-group="Database Fields"] .source-item .source-item-icon,
    #insertSidebar .source-group[data-group="Table Data Fields"] .source-item .source-item-icon { color:#138b62; }
    #insertSidebar .source-group[data-group="Time"] .source-item .source-item-icon,
    #insertSidebar .source-group[data-group="Date"] .source-item .source-item-icon { color:#d27715; }
    #insertSidebar .source-group[data-group="Serial Number"] .source-item .source-item-icon { color:#7956bf; }
    #insertSidebar .source-group[data-group="Data Entry Fields"] .source-item .source-item-icon { color:#c26b22; }
    #insertSidebar .source-group[data-group="Named Data Sources"] .source-item .source-item-icon { color:#ad5491; }
    #insertSidebar .source-group[data-group="Libraries"] .source-item .source-item-icon { color:#a87921; }
    #insertSidebar .source-group[data-group="Global Data Fields"] .source-item .source-item-icon { color:#168e98; }
    #insertSidebar .source-group[data-group="Print Job Fields"] .source-item .source-item-icon { color:#2972a5; }
    #insertSidebar .source-group[data-group="External File"] .source-item .source-item-icon { color:#b56e24; }
    #insertSidebar .source-group[data-group="Script / Expressions"] .source-item .source-item-icon { color:#b15862; }
  `;
  document.head.append(iconColors);
  let raster, pixels, paper, timer, generation = 0, updateFrame = 0;
  function update() {
    if (updateFrame) return;
    updateFrame = requestAnimationFrame(() => {
      updateFrame = 0;
      updateNow();
    });
  }
  function updateNow() {
    const bounds = paper?.getBoundingClientRect();
    const width = raster?.width || 0, height = raster?.height || 0;
    sidebar.querySelectorAll('.insert-tool,.insert-sidebar-title,.source-group summary,.source-item,.source-empty').forEach(item => {
      const rect = item.getBoundingClientRect();
      let light = 0, count = 0;
      for (const fx of [.25, .5, .75]) for (const fy of [.35, .65]) {
        const x = rect.left + rect.width * fx, y = rect.top + rect.height * fy;
        let luminance = .28;
        if (bounds && x >= bounds.left && x < bounds.right && y >= bounds.top && y < bounds.bottom) {
          luminance = 1;
          if (pixels && width && height && bounds.width && bounds.height) {
            const px = Math.min(width - 1, Math.floor((x - bounds.left) / bounds.width * width));
            const py = Math.min(height - 1, Math.floor((y - bounds.top) / bounds.height * height));
            const offset = (py * width + px) * 4;
            luminance = (.2126*pixels[offset]+.7152*pixels[offset+1]+.0722*pixels[offset+2])/255;
          }
        }
        light += luminance; count++;
      }
      const ink = light/count > .55 ? '#111827' : '#ffffff';
      if (item.style.getPropertyValue('--sidebar-ink') !== ink) item.style.setProperty('--sidebar-ink', ink);
    });
  }
  function render() {
    if (frame.querySelector('svg.is-object-moving')) return;
    const next = frame.querySelector('.canvaswrap svg');
    let copy = null, xml = '', width = 700, height = 1;
    if (next) {
      const box = next.viewBox.baseVal;
      copy = next.cloneNode(true);
      height = Math.max(1, Math.min(1400, Math.round(width*box.height/box.width)));
      copy.setAttribute('width', width); copy.setAttribute('height', height);
      // Selection chrome is not artwork: drop it so handle or zoom updates do not trigger a new raster.
      copy.querySelectorAll('[data-editor-overlay],.multi-selection-chrome,.multi-selection-frame,.multi-selection-toolbar').forEach(node => node.remove());
      xml = new XMLSerializer().serializeToString(copy);
      if (next === paper && xml === lastXml && raster) return;
    }
    const id = ++generation;
    paper = next;
    raster = null; pixels = null; update();
    if (!paper) return;
    lastXml = xml;
    // A data URL avoids the blob store round trip that could stall the main thread while the browser process was busy painting.
    const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
    const img = new Image();
    img.onload = () => {
      if (id !== generation) return;
      raster = document.createElement('canvas'); raster.width=width; raster.height=height;
      const ctx=raster.getContext('2d'); ctx.fillStyle='white'; ctx.fillRect(0,0,width,height); ctx.drawImage(img,0,0,width,height);
      pixels = ctx.getImageData(0, 0, width, height).data;
      update();
    };
    img.onerror = () => { lastXml = ''; };
    img.src=url;
  }
  // Only artwork changes need a new contrast raster. Selection handles, hover outlines and zoom/pan chrome change constantly and used to re-rasterise the whole paper each time, which made selected objects stutter.
  const overlayNode = node => !!node && (node.nodeType === 1 ? node : node.parentElement)?.closest?.('[data-editor-overlay],defs[data-editor-chrome]');
  const overlayMutation = record => {
    if (!record || !record.target || record.type === undefined) return false;
    if (record.type === 'attributes') return !!overlayNode(record.target);
    const nodes = [...record.addedNodes, ...record.removedNodes];
    return nodes.length > 0 && nodes.every(node => node.nodeType === 3 || !!overlayNode(node));
  };
  let lastRender = 0, lastXml = '';
  const guardedRender = () => {
    if (document.body.classList.contains('preview-navigating') || performance.now() - lastRender < 500) { timer = setTimeout(guardedRender, 250); return; }
    lastRender = performance.now();
    render();
  };
  const schedule = records => { if (Array.isArray(records) && records.length && records.every(overlayMutation)) return; clearTimeout(timer); if (frame.querySelector('svg.is-object-moving')) return; timer=setTimeout(guardedRender,80); };
  new MutationObserver(schedule).observe(frame,{childList:true,subtree:true,attributes:true,attributeFilter:['viewBox','transform','x','y','width','height']});
  frame.addEventListener('scroll', update); sidebar.addEventListener('scroll', update);
  new ResizeObserver(schedule).observe(frame);
  new MutationObserver(update).observe(sidebar,{childList:true,subtree:true});
  render();
})();
