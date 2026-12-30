'use strict';

const el = (id) => document.getElementById(id);
const t = (k, v) => window.I18N.t(k, v);
const debounce = (fn, ms = 120) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
function humanize(name) { const s = String(name).replace(/[_\-.]/g, ' ').trim(); return s.charAt(0).toUpperCase() + s.slice(1); }

let templates = [];        // riepiloghi
let current = null;        // riepilogo selezionato
let rawTemplate = null;    // JSON completo del template selezionato (per anteprima/stampa)
let editing = null;        // bozza in modifica (editor)
window.getEditingTemplate = () => editing;
let scanFieldName = null;
let settings = {};
let availablePrinters = null;
let installedPrinterWatchStarted = false;
async function refreshInstalledPrinterList() {
  if (!window.zebra?.listPrinters) return;
  try {
    const printers = await window.zebra.listPrinters();
    if (!Array.isArray(printers) || !printers.length) return;
    const sel = el('printerSelect');
    if (!sel) return;
    const previous = sel.value;
    const isDefaultRow = window.WindowsPrinterList?.isDefaultPrinterRow;
    const followingDefault = typeof isDefaultRow === 'function' && (isDefaultRow(previous) || isDefaultRow(settings.printer));
    availablePrinters = printers;
    let selected = followingDefault
      ? (window.WindowsPrinterList?.preferredPrinterListEntry?.(printers, '') || '')
      : window.ProjectPrinterSelection.resolveProjectPrinter(settings, current?.file, printers);
    if (!followingDefault && previous && printers.includes(previous)) selected = previous;
    const fill = window.WindowsPrinterList?.fillPrinterSelect;
    if (typeof fill === 'function') fill(sel, printers, selected);
    else {
      for (const name of printers) {
        let option = [...sel.options].find((item) => item.value === name);
        if (!option) { option = document.createElement('option'); option.value = name; sel.append(option); }
        option.textContent = name;
      }
      if (selected) sel.value = selected;
    }
    if (sel.value && settings.printer !== sel.value) {
      settings.printer = sel.value;
      await window.zebra.saveSettings({ printer: sel.value });
    }
    updateConnSummary();
    if (!editing) window.updateProjectHomePrinterFooter?.();
    document.dispatchEvent(new CustomEvent('installed-printers-changed', { detail: { printers } }));
  } catch (error) {
    console.warn('Printer list refresh failed:', error);
  }
}
function startInstalledPrinterWatch() {
  if (installedPrinterWatchStarted) return;
  installedPrinterWatchStarted = true;
  const run = debounce(() => { if (document.visibilityState === 'visible') void refreshInstalledPrinterList(); }, 400);
  document.addEventListener('visibilitychange', run);
  window.addEventListener('focus', run);
  setInterval(run, 12000);
}
function applyProjectPrinter(file,printers=availablePrinters){
  const printer=window.ProjectPrinterSelection.applyProjectPrinter(settings,file,el('printerSelect'),printers);
  if(printer&&settings.printer!==printer){settings.printer=printer;void window.zebra.saveSettings({printer});}
  updateConnSummary();
  return printer;
}
window.rememberProjectPrinter=(printer,file=current?.file)=>{
  const projectPrinters=window.ProjectPrinterSelection.rememberProjectPrinter(settings,file,printer);
  settings.printer=printer;
  return window.zebra.saveSettings({printer,projectPrinters});
};
let editorSel = null;      // indice elemento selezionato nell'editor
let editorSelection = new Set(); // multi-selection indices in the editor canvas
let elementClipboard = null;
let elementClipboardSources = null;
let lastPastePointMm = null;
let pendingDataEditPaperPlacement = null;
let pendingDataEditOpen = null;
let pendingImageDropMm = null;
let pendingImageFormat = 'image';
let pendingImageReplaceIndex = null;
let activeInsertPayload = null;
let temporalDragGhost=null;
function temporalDragCategory(payload){
  if(payload?.kind==='source-category'&&window.DataSourcesUI?.isTemporalCategory?.(payload.value))return payload.value;
  if(payload?.kind==='field')return window.DataSourcesUI?.temporalCategoryForField?.(payload.value)||null;
  return null;
}
function isTemporalDragPayload(payload){return !!temporalDragCategory(payload);}
function ensureTemporalDragGhost(category,fieldName=null){
  const label=window.DataSourcesUI?.temporalDragPreviewText?.(category,fieldName)||'';
  if(!label)return null;
  if(!temporalDragGhost){
    temporalDragGhost=document.createElement('div');
    temporalDragGhost.className='temporal-drag-ghost';
    temporalDragGhost.setAttribute('aria-hidden','true');
    temporalDragGhost.style.cssText='position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;padding:5px 9px;border:1px solid #16a34a;border-radius:7px;background:#fff;color:#111827;font:600 13px/1.2 Segoe UI,sans-serif;box-shadow:0 2px 8px #163b2426;white-space:nowrap;will-change:transform;';
    document.body.append(temporalDragGhost);
  }
  temporalDragGhost.textContent=label;
  temporalDragGhost.hidden=false;
  return temporalDragGhost;
}
function moveTemporalDragGhost(x,y){if(!temporalDragGhost||temporalDragGhost.hidden)return;temporalDragGhost.style.transform=`translate(${x+12}px,${y+12}px)`;}
function clearTemporalDragGhost(){if(temporalDragGhost){temporalDragGhost.remove();temporalDragGhost=null;}}
function hideNativeDragImage(event){
  const blank=document.createElement('div');
  blank.style.cssText='position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;';
  document.body.append(blank);
  event.dataTransfer?.setDragImage(blank,0,0);
  requestAnimationFrame(()=>blank.remove());
}
// While an object is dragged in from the Insert panel the text editor box (a child of <body>, outside the label frame) must not
// catch the drop: the editor is open over the label, so the drop landed on it and the new object was silently lost.
// Records the last press on an object's glyphs or frame so the editor it opens can show its caret at once.
document.addEventListener('pointerdown',event=>{if(event.target?.closest?.('.hit[data-hit]'))window.__glyphPressAt=Date.now();},true);
(()=>{const style=document.createElement('style');style.textContent='body.is-insert-dragging #canvasTextEditor,body.is-insert-dragging #canvasBarcodeEditor,body.is-insert-dragging #canvasTextSelection,body.is-insert-dragging #canvasTextCaret{pointer-events:none!important}';document.head.append(style);})();
function armInsertDrag(event,payload){
  if(!payload)return;
  document.body.classList.add('is-insert-dragging');
  activeInsertPayload=payload;
  const transfer=event?.dataTransfer;
  if(transfer){
    try{
      transfer.effectAllowed='copy';
      const encoded=JSON.stringify(payload);
      transfer.setData('application/x-bratender-insert',encoded);
      transfer.setData('text/plain',payload.kind==='field'?String(payload.value||''):payload.kind==='source-category'?String(payload.value||''):' ');
    }catch{}
  }
  if(isTemporalDragPayload(payload)){
    const temporal=temporalDragCategory(payload);
    const fieldName=payload.kind==='field'?payload.value:null;
    if(temporal&&ensureTemporalDragGhost(temporal,fieldName)){
      if(event)hideNativeDragImage(event);
      moveTemporalDragGhost(event?.clientX??0,event?.clientY??0);
    }
  }
}
window.armInsertDrag=armInsertDrag;
function dispatchLabelInsertDrop(clientX,clientY,payload){
  if(!payload)return;
  armInsertDrag(null,payload);
  const frame=el('previewFrame');if(!frame)return;
  const drop=new Event('drop',{bubbles:true,cancelable:true});
  Object.assign(drop,{clientX,clientY,dataTransfer:{getData:()=>JSON.stringify(payload)}});
  frame.dispatchEvent(drop);
}
window.dispatchLabelInsertDrop=dispatchLabelInsertDrop;
let sidebarPlacement=null,placementGhost=null,placementFrame=null,placementPointer=null;
function cancelSidebarPlacement(){sidebarPlacement=null;placementGhost?.remove();placementGhost=null;if(placementFrame!==null)cancelAnimationFrame(placementFrame);placementFrame=null;}
function catalogBarcodePlacementDraft(payload){
  const bitmap=payload?.preview,spec=payload?.value;
  const widthPx=Number(bitmap?.bitmap_width),heightPx=Number(bitmap?.bitmap_height),hex=String(bitmap?.bitmap_hex||'');
  if(!(widthPx>0)||!(heightPx>0)||!hex||!spec)return null;
  const dpi=Number(editing?.dpi)||203,widthMm=widthPx*25.4/dpi;
  return {type:'image',transparent_background:false,width_mm:widthMm,height_mm:widthMm*heightPx/widthPx,bitmap_width:widthPx,bitmap_height:heightPx,bitmap_hex:hex,barcode_spec:structuredClone(spec)};
}
function fieldPlacementValue(payload){
  if(payload?.kind==='object-value')return String(payload.value??'');
  if(payload?.kind!=='field')return '';
  const name=String(payload.value||''),data=sampleData(editing);
  if(data&&Object.hasOwn(data,name)&&String(data[name]??'').trim()!=='')return String(data[name]);
  const row=editing?.database_connection?.rows?.[Number(window.databasePreviewRecord)||0];
  if(row&&Object.hasOwn(row,name)&&String(row[name]??'').trim()!=='')return String(row[name]);
  const fields=editing?.database_connection?.fields;
  if(fields&&Object.hasOwn(fields,name)&&String(fields[name]??'').trim()!=='')return String(fields[name]);
  return name;
}
function armSidebarPlacement(source,payload){
  if(!editing)return;
  if(payload.kind!=='data-edit-place'&&window.DataEditTool?.isActive?.())window.DataEditTool.setActive(false,{preservePlacement:true});
  cancelSidebarPlacement();sidebarPlacement={payload,template:editing};
  placementGhost=document.createElement('div');placementGhost.setAttribute('aria-hidden','true');
  source.blur();
  if(payload.kind==='tool'&&payload.value==='text'){
    const label=String(payload.textStyle?.text||'Text').trim()||'Text';
    placementGhost.className='field-placement-ghost';
    placementGhost.style.cssText='position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;opacity:.92;will-change:transform;box-sizing:border-box;max-width:160px;padding:5px 9px;border:1px solid #16a34a;border-radius:7px;background:#fff;color:#111827;font:600 13px/1.2 "Segoe UI",sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;box-shadow:0 2px 8px #163b2426;';
    placementGhost.textContent=label;
  }else if(payload.kind==='data-edit-place'){
    placementGhost.className='data-edit-placement-ghost';
    placementGhost.style.cssText='position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;opacity:.92;will-change:transform;box-sizing:border-box;padding:4px;border:1px solid #16a34a;border-radius:6px;background:#fff;box-shadow:0 2px 8px #163b2426;';
    const icon=window.ToolPlacement?.ghost(source,document);
    if(icon){icon.style.width='28px';icon.style.height='28px';placementGhost.append(icon);}
    else placementGhost.textContent='Text';
  }else if(payload.kind==='field'||payload.kind==='object-value'){
    const label=window.ToolPlacement.ghostLabel(fieldPlacementValue(payload),payload.value)||'…';
    placementGhost.className='field-placement-ghost';
    placementGhost.style.cssText='position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;opacity:.92;will-change:transform;box-sizing:border-box;max-width:140px;padding:5px 9px;border:1px solid #16a34a;border-radius:7px;background:#fff;color:#111827;font:600 13px/1.2 "Segoe UI",sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;box-shadow:0 2px 8px #163b2426;';
    placementGhost.textContent=label;
  }else{
    placementGhost.style.cssText='position:fixed;left:0;top:0;width:39px;height:39px;z-index:2147483647;pointer-events:none;opacity:.75;will-change:transform;';
    const icon=window.ToolPlacement.ghost(source,document);
    if(icon){placementGhost.append(icon);}
    else if(payload.kind==='recent-object'){
      try{const item={...payload.value,x_mm:0,y_mm:0},box=window.LabelPreview.computeBoxes({...editing,elements:[item]},sampleData(editing))[0];placementGhost.innerHTML=window.LabelPreview.renderPreviewSVG({...editing,width_mm:Math.max(1,box?.w||20),height_mm:Math.max(1,box?.h||20),margin_mm:{left:0,top:0},page:{enabled:false},elements:[item]},sampleData(editing),[0],qrCache);placementGhost.querySelector('svg')?.setAttribute('width','36');placementGhost.querySelector('svg')?.setAttribute('height','36');}catch{placementGhost.textContent='+';}
    }else placementGhost.innerHTML='<svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor"><rect x="3" y="3" width="18" height="18"/><path d="M12 6v12M6 12h12"/></svg>';
  }
  document.body.append(placementGhost);
  if(placementPointer)placementGhost.style.transform=`translate(${placementPointer.x+12}px,${placementPointer.y+12}px)`;
}
window.armSidebarPlacement=armSidebarPlacement;
document.addEventListener('pointermove',event=>{placementPointer={x:event.clientX,y:event.clientY};if(!sidebarPlacement||placementFrame!==null)return;placementFrame=requestAnimationFrame(()=>{placementFrame=null;if(placementGhost)placementGhost.style.transform=`translate(${placementPointer.x+12}px,${placementPointer.y+12}px)`;});},{passive:true});
document.addEventListener('keydown',event=>{if(sidebarPlacement&&event.key==='Escape'){event.preventDefault();cancelSidebarPlacement();if(window.DataEditTool?.isActive?.())window.DataEditTool.setActive(false);}},true);
document.addEventListener('dragstart',cancelSidebarPlacement,true);
document.addEventListener('click',event=>{
  // The ribbon Barcode button opens its dropdown; only menu entries and drags place an object.
  if(event.target.closest?.('#insertBarcodeTool,#insertEncoderTool,#insertTextTool,#insertPictureTool'))return;
  if(event.target.closest?.('#sidebarDataFields .source-item,#sidebarDataFields .source-group-header.source-category-draggable'))return;
  const source=event.target.closest?.('#insertSidebar .insert-tool,[data-add],[data-insert-tool],.shape-preset-choice,.bc-card,#addImageBtn');
  const payload=source&&window.ToolPlacement.payload(source);
  if(payload){
    event.preventDefault();event.stopImmediatePropagation();
    armSidebarPlacement(source,payload);
    if(source.closest('.tool-menu'))window.LineMenus?.close();
    source.closest('dialog')?.close();
    if(source.closest('.barcode-menu'))window.closeBarcodeMenu?.();if(source.closest('.encoder-menu'))window.closeEncoderMenu?.();return;
  }
},true);
document.addEventListener('pointerdown',event=>{
  if(!sidebarPlacement||event.button!==0)return;
  if(sidebarPlacement.template!==editing){cancelSidebarPlacement();return;}
  const frame=el('previewFrame'),point=frame?.contains(event.target)?placementPointFromEvent(event):null;
  if(!point)return;
  event.preventDefault();event.stopImmediatePropagation();
  const payload=sidebarPlacement.payload,template=editing,startClient={x:event.clientX,y:event.clientY};
  const inverseTargetHit=event.target.closest?.('.hit[data-hit]'),inverseTargetIndex=Number.isInteger(Number(inverseTargetHit?.dataset.hit))?Number(inverseTargetHit?.dataset.hit):-1;
  const svg=liveOverlay(),inverse=svg.getScreenCTM()?.inverse(),ns='http://www.w3.org/2000/svg';
  const ghostImage=placementGhost?.querySelector('svg,img');
  const preview=document.createElementNS(ns,'svg');preview.setAttribute('pointer-events','none');preview.setAttribute('preserveAspectRatio','none');preview.setAttribute('overflow','hidden');
  if(ghostImage?.tagName.toLowerCase()==='svg'){
    preview.setAttribute('viewBox',ghostImage.getAttribute('viewBox')||'0 0 24 24');
    for(const name of ['fill','stroke','stroke-width','stroke-linecap','stroke-linejoin'])if(ghostImage.hasAttribute(name))preview.setAttribute(name,ghostImage.getAttribute(name));
    for(const child of ghostImage.childNodes)preview.append(child.cloneNode(true));
  }else if(ghostImage){
    preview.setAttribute('viewBox','0 0 100 100');const image=document.createElementNS(ns,'image');image.setAttribute('href',ghostImage.src);image.setAttribute('width','100');image.setAttribute('height','100');image.setAttribute('preserveAspectRatio','none');preview.append(image);
  }
  preview.setAttribute('width','0');preview.setAttribute('height','0');preview.style.display='none';
  const shapeDraft=payload.kind==='shape-preset'?{shape_preset:payload.value,thickness_mm:.3,fill_color:'none',stroke_color:'#111111'}:payload.kind==='recent-object'&&payload.value.shape_preset?payload.value:null;
  const primitiveDraft=payload.kind==='tool'?createInsertElementDraft(payload.value):payload.kind==='recent-object'?payload.value:payload.kind==='catalog-barcode'?catalogBarcodePlacementDraft(payload):null;
  if(primitiveDraft?.type==='text'&&payload.textStyle)Object.assign(primitiveDraft,payload.textStyle);
  const sizeSingleLineText=payload.kind==='tool'&&payload.value==='text'&&payload.textStyle&&!payload.textStyle.text_wrap&&!payload.textStyle.text_effect&&!payload.textStyle.text_markup&&!payload.textStyle.text_runs;
  const ensurePlacementTextFont=item=>{if(sizeSingleLineText&&item?.type==='text'&&!(Number(item.font_size_pt)>0))item.font_size_pt=Math.max(1,(Number(item.height_mm)||3)*.9*72/25.4);};
  ensurePlacementTextFont(primitiveDraft);
  const isLine=primitiveDraft?.type==='line';
  const linePreview=isLine?document.createElementNS(ns,'line'):null;
  if(linePreview){linePreview.setAttribute('stroke',primitiveDraft.stroke_color||'#111');linePreview.setAttribute('stroke-width',primitiveDraft.thickness_mm||.3);linePreview.setAttribute('pointer-events','none');svg.append(linePreview);}
  const naturalBox=payload.kind==='recent-object'?window.LabelPreview.computeBoxes({...editing,elements:[payload.value]},sampleData(editing))[0]:null;
  let aspectRatio=naturalBox?.w&&naturalBox?.h?naturalBox.w/naturalBox.h:shapeDraft?20/15:1;
  if(primitiveDraft?.type==='text'){
    const tw=Number(primitiveDraft.text_box_width_mm),th=Number(primitiveDraft.text_box_height_mm);
    if(tw>0&&th>0)aspectRatio=tw/th;
    else{const nb=window.LabelPreview.computeBoxes({...editing,margin_mm:{left:0,top:0},elements:[{...primitiveDraft,x_mm:0,y_mm:0}]},sampleData(editing))[0];if(nb?.w&&nb?.h)aspectRatio=nb.w/nb.h;}
  }
  preview.style.color='#334155';svg.append(preview);if(placementGhost)placementGhost.style.visibility='hidden';
  const outline=document.createElementNS(ns,'rect');outline.setAttribute('fill','none');outline.setAttribute('stroke','#16a34a');outline.setAttribute('stroke-width','1');outline.setAttribute('vector-effect','non-scaling-stroke');outline.setAttribute('pointer-events','none');svg.append(outline);
  let end=point,latest=event,raf=null;
  const update=()=>{
    raf=null;if(inverse)end=new DOMPoint(latest.clientX,latest.clientY).matrixTransform(inverse);
    if(latest.shiftKey){const dx=end.x-point.x,dy=end.y-point.y;if(isLine){const length=Math.hypot(dx,dy),angle=Math.round(Math.atan2(dy,dx)/(Math.PI/4))*(Math.PI/4);end={x:point.x+length*Math.cos(angle),y:point.y+length*Math.sin(angle)};}else{const w=Math.max(Math.abs(dx),Math.abs(dy)*aspectRatio);end={x:point.x+(dx<0?-1:1)*w,y:point.y+(dy<0?-1:1)*w/aspectRatio};}}
    const w=Math.abs(end.x-point.x),h=Math.abs(end.y-point.y);
    outline.setAttribute('x',Math.min(point.x,end.x));outline.setAttribute('y',Math.min(point.y,end.y));outline.setAttribute('width',w);outline.setAttribute('height',h);
    preview.setAttribute('x',Math.min(point.x,end.x));preview.setAttribute('y',Math.min(point.y,end.y));preview.setAttribute('width',w);preview.setAttribute('height',h);
    preview.style.display=w>0&&h>0?'':'none';
    if(isLine){preview.style.display='none';outline.style.display='none';linePreview.setAttribute('x1',point.x);linePreview.setAttribute('y1',point.y);linePreview.setAttribute('x2',end.x);linePreview.setAttribute('y2',end.y);return;}
    if(shapeDraft&&w>0&&h>0){preview.setAttribute('viewBox',`0 0 ${w} ${h}`);preview.innerHTML=window.ShapeTools.render({...shapeDraft,width_mm:w,height_mm:h},0,0);}
    else if(payload.kind==='tool'&&payload.value==='image'&&w>0&&h>0){
      // A picture that has no file yet: keep showing its icon, scaled to the dragged frame, instead of an empty box.
      preview.setAttribute('preserveAspectRatio','xMidYMid meet');
    }
    else if(primitiveDraft&&w>0&&h>0){
      const draft=structuredClone(primitiveDraft),data=sampleData(editing);
      const original=window.LabelPreview.computeBoxes({...editing,elements:[draft]},data)[0];
      if(original){
        applyElementBox(draft,{x:0,y:0,w:Math.max(.3,w),h:Math.max(.3,h)},original,{sizeSingleLineText});
        draft.x_mm=0;draft.y_mm=0;draft.text_box_border=false;
        const box=window.LabelPreview.computeBoxes({...editing,margin_mm:{left:0,top:0},elements:[draft]},data)[0];
        const renderedWidth=Math.max(.01,box.w),renderedHeight=Math.max(.01,box.h),renderedX=Math.min(point.x,end.x),renderedY=Math.min(point.y,end.y);
        // Barcode modules and matrix magnification are quantized when an object
        // is committed. Draw that same post-quantization box while dragging.
        preview.setAttribute('x',renderedX);preview.setAttribute('y',renderedY);preview.setAttribute('viewBox',`0 0 ${renderedWidth} ${renderedHeight}`);
        preview.setAttribute('width',renderedWidth);preview.setAttribute('height',renderedHeight);
        outline.setAttribute('x',renderedX);outline.setAttribute('y',renderedY);outline.setAttribute('width',renderedWidth);outline.setAttribute('height',renderedHeight);
        preview.removeAttribute('stroke');preview.removeAttribute('stroke-width');
        // Editor placeholders let a picture without its bitmap draw its icon instead of throwing (which also stopped the drop).
        // The editor canvas renders native barcodes as design-sheet raster artwork.
        // Use the identical mode while placing, so bars and HRI do not change on drop.
        preview.innerHTML=window.LabelPreview.renderElement(draft,editing.dpi||203,data,qrCache,{editorPlaceholders:true,designSheet:true,mode:'design'});
        if(draft.type==='text'){
          const ink=textInkBounds(svg,preview);
          if(ink){outline.setAttribute('x',ink.x);outline.setAttribute('y',ink.y);outline.setAttribute('width',ink.w);outline.setAttribute('height',ink.h);}
        }
      }
    }
  };
  // Matrix artwork is supplied asynchronously. Start it at placement time and
  // repaint the temporary SVG when it arrives, rather than letting the first
  // render after drop be the first one with the real Data Matrix/QR artwork.
  if(primitiveDraft?.type==='qrcode'||primitiveDraft?.type==='datamatrix'){
    const placementData=sampleData(editing),value=window.ObjectData.resolve(primitiveDraft,placementData);
    if(value){
      const refreshMatrixPreview=()=>{if(preview.isConnected&&raf===null)raf=requestAnimationFrame(update);};
      void ensureQR(primitiveDraft.type==='qrcode'?[value]:[],refreshMatrixPreview,primitiveDraft.type==='datamatrix'?[value]:[]);
    }
  }
  const move=ev=>{latest=ev;if(raf===null)raf=requestAnimationFrame(update);};
  const cleanup=()=>{if(raf!==null)cancelAnimationFrame(raf);outline.remove();preview.remove();linePreview?.remove();window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',cancel);document.removeEventListener('keydown',escape,true);document.removeEventListener('keyup',escape,true);};
  const cancel=()=>{cleanup();cancelSidebarPlacement();};
  const escape=ev=>{if(ev.key==='Escape')cancel();else if(ev.key==='Shift'){latest={clientX:latest.clientX,clientY:latest.clientY,shiftKey:ev.type==='keydown'};if(raf===null)raf=requestAnimationFrame(update);}};
  const up=ev=>{
    latest=ev;update();cleanup();cancelSidebarPlacement();if(editing!==template)return;
    const dragged=Math.hypot(ev.clientX-startClient.x,ev.clientY-startClient.y)>4;
    const origin=dragged?{x:Math.min(point.x,end.x),y:Math.min(point.y,end.y)}:point;
    const client=new DOMPoint(origin.x,origin.y).matrixTransform(svg.getScreenCTM());
    activeInsertPayload=payload;
    const drop=new Event('drop',{bubbles:true,cancelable:true});Object.assign(drop,{clientX:client.x,clientY:client.y,inverseTargetIndex,dataTransfer:{getData:()=>JSON.stringify(payload)}});frame.dispatchEvent(drop);
    // insertEditorElement refreshes the draft and can replace every object instance.
    // editorSel is deliberately maintained by the insertion/reorder path, unlike object identity.
    const inserted=Number.isInteger(editorSel)&&editorSel>=0?editing.elements[editorSel]:editing.elements.at(-1);
    if(dragged&&isLine&&inserted){const model=window.LineGeometry.fromEndpoints(point,end,inserted.thickness_mm);model.x_mm-=Number(editing.margin_mm?.left)||0;model.y_mm-=Number(editing.margin_mm?.top)||0;Object.assign(inserted,model);renderEditorElements();drawEditorCanvas();touchEditor();return;}
    if(dragged&&inserted){const item=inserted;ensurePlacementTextFont(item);const box=window.LabelPreview.computeBoxes(editing,sampleData(editing)).find(box=>editing.elements[box.index]===item);if(!box&&item.type==='inverse'){/* No measured box for an inverse object: size it straight from the dragged rectangle. */item.x_mm=Math.max(0,origin.x-(editing.margin_mm?.left||0));item.y_mm=Math.max(0,origin.y-(editing.margin_mm?.top||0));item.width_mm=Math.max(.3,Math.abs(end.x-point.x));item.height_mm=Math.max(.3,Math.abs(end.y-point.y));if(inverseTargetIndex>=0)alignInverseToTargetBottom(item,inverseTargetIndex);placeInverseBelowCovered(item);renderEditorElements();drawEditorCanvas();touchEditor();}
    if(box){applyElementBox(item,{x:origin.x,y:origin.y,w:Math.max(.3,Math.abs(end.x-point.x)),h:Math.max(.3,Math.abs(end.y-point.y))},box,{sizeSingleLineText});if(item.type==='inverse'){if(inverseTargetIndex>=0)alignInverseToTargetBottom(item,inverseTargetIndex);placeInverseBelowCovered(item);}renderEditorElements();drawEditorCanvas();touchEditor();}}
  };
  window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',cancel);document.addEventListener('keydown',escape,true);document.addEventListener('keyup',escape,true);
},true);
let editorGrid = { show: false, snap: true, step: 0.5 };
window.resetNewProjectView=()=>{window.resetObjectPropertiesView?.();editorGrid.show=false;settings.gridShow=false;const checkbox=el('chkGrid');if(checkbox){checkbox.checked=false;checkbox.dispatchEvent(new Event('change',{bubbles:true}));}};
let editorGapVisible = false;
let importedRows = null;   // righe importate da CSV (stampa in blocco)
let databasePreviewRecord = 0;
window.databasePreviewRecord = databasePreviewRecord;
const qrCache = {};        // valore QR -> { size, data } (matrice reale)
let tplFilter = '';        // filtro ricerca template
let history = [];          // storico stampe
let undoStack = [];        // editor: stati precedenti
let redoStack = [];        // editor: stati rifatti
let editRevisions = [];    // persisted editor revisions for the current label
const MAX_EDIT_REVISIONS = 5;
let editHistoryFile = null;
let editHistoryPersistTimer = null;
let defaultCopies = 1;     // copie predefinite (impostazioni)
let printDarkness = '';    // intensità stampa (~SD) globale
let printSpeed = '';       // velocità stampa (^PR) globale
let defaultLanguage = 'zpl'; // linguaggio predefinito per i nuovi modelli
let printInProgress = false;
let appInitializing = true;

const MM_PROPS = ['x_mm', 'y_mm', 'height_mm', 'width_mm', 'bar_height_mm', 'thickness_mm'];
const UNITS = {
  mm: { mm: 1, decimals: 2, step: 0.1, label: 'mm' },
  cm: { mm: 10, decimals: 2, step: 0.01, label: 'cm' },
  in: { mm: 25.4, decimals: 4, step: 0.01, label: 'in' },
  mil: { mm: 0.0254, decimals: 1, step: 1, label: 'mil' },
  pt: { mm: 25.4 / 72, decimals: 1, step: 0.5, label: 'pt' },
  dots: { mm: 0, decimals: 0, step: 1, label: 'dots' },
};

function measureUnit() {
  return (settings && settings.unit) || (editing && editing.unit) || 'mm';
}
function measureDpi() {
  return Number((editing && editing.dpi) || (rawTemplate && rawTemplate.dpi) || 203) || 203;
}
function unitMeta(unit) {
  return UNITS[unit] || UNITS.mm;
}
function mmPerUnit(unit, dpi) {
  if ((unit || measureUnit()) === 'dots') return 25.4 / (dpi || measureDpi());
  return unitMeta(unit || measureUnit()).mm;
}
function mmToUnit(mm, unit, dpi) {
  const n = Number(mm);
  if (!Number.isFinite(n)) return '';
  const u = unit || measureUnit();
  const info = unitMeta(u);
  const v = n / mmPerUnit(u, dpi);
  if (info.decimals === 0) return Math.round(v);
  return parseFloat(v.toFixed(info.decimals));
}
function unitToMm(v, unit, dpi) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  const u = unit || measureUnit();
  return Math.round(n * mmPerUnit(u, dpi) * 10000) / 10000;
}
function unitSuffix(unit) {
  return unitMeta(unit || measureUnit()).label;
}
function formatSize(wMm, hMm, unit, dpi) {
  const u = unit || 'mm';
  const decimals=u==='in'?3:u==='mil'||u==='dots'?0:2;
  const format=value=>u==='in'?Number(value.toFixed(decimals)).toString():value.toFixed(decimals);
  return `${format(mmToUnit(wMm, u, dpi))} × ${format(mmToUnit(hMm, u, dpi))} ${unitSuffix(u)}`;
}
function updateMeasureLabels() {
  const u = unitSuffix();
  const w = document.querySelector('[data-i18n="ed.width"]');
  const h = document.querySelector('[data-i18n="ed.height"]');
  if (w) w.textContent = t('ed.width') + ' (' + u + ')';
  if (h) h.textContent = t('ed.height') + ' (' + u + ')';
  const unit=unitMeta(measureUnit()),step=unit.step,dimensionStep='0.01';
  if (el('edW')) el('edW').step = dimensionStep;
  if (el('edH')) el('edH').step = dimensionStep;
  const suffix=unitSuffix();
  for(const id of ['pageTop','pageBottom','pageLeft','pageRight','pageGapX','pageGapY','stockLeft','stockRight','setVerticalOffset','setHorizontalOffset']){const input=el(id),label=input?.previousElementSibling;if(label)label.textContent=label.textContent.replace(/\s*\([^)]*\)\s*$/,'')+` (${suffix})`;}
  const gridLabel=document.querySelector('[data-i18n="set.gridStep"]');if(gridLabel)gridLabel.textContent=`Grid step (${suffix})`;
  for(const id of ['setStep','gridStep']){const select=el(id);if(select)for(const option of select.options)option.textContent=`${mmToUnit(Number(option.value),measureUnit(),measureDpi())} ${suffix}`;}
  const offset=el('setVerticalOffset');if(offset){offset.step=String(step);const connection=getConnection(),key=connection.printer||`${connection.type}:${connection.ip||connection.usb||''}`;offset.min=String(mmToUnit(-5,measureUnit(),measureDpi()));offset.max=String(mmToUnit(5,measureUnit(),measureDpi()));if(document.activeElement!==offset)offset.value=String(mmToUnit(settings?.printerVerticalOffsets?.[key]??0,measureUnit(),measureDpi()));const help=offset.nextElementSibling;if(help)help.textContent=`Positive moves the print down; negative moves it up. Saved separately for each printer. Default: ${mmToUnit(0,measureUnit(),measureDpi())} ${suffix}.`;}
}

// Page Setup, object properties and the new-label wizard share one system
// measurement unit. A suffix selector must change that shared value, not only
// its own HTML select element.
window.setMeasurementUnit=function(nextUnit){
  const next=UNITS[nextUnit]?nextUnit:'mm',previous=measureUnit();
  if(next===previous)return;
  // Read the current controls before conversion so their physical mm values
  // survive a unit change exactly.
  if(editing)readEditorIntoDraft();
  measurementUnitChanging=true;
  try{
    settings.unit=next;
    if(editing){editing.unit=next;if(editing.page)editing.page.unit=next;}
    if(el('setUnit'))el('setUnit').value=next;
    updateMeasureLabels();
    if(editing){refreshEditorUI();touchEditor();}
  }finally{measurementUnitChanging=false;}
  window.zebra.saveSettings({unit:next});
  document.dispatchEvent(new CustomEvent('measurement-unit-changed',{detail:{unit:next,previousUnit:previous}}));
  if(editing)updateEditorPreview();
};

function fillPh(str, data) {
  if (typeof str !== 'string') return '';
  return str.replace(/\{\{\s*([\w.\-]+)\s*\}\}/g, (_, k) => { const v = (data || {})[k]; return v == null ? '' : String(v); });
}
function qrValuesOf(tpl, data, includeEmptyDesignSample = false) {
  const vals = [];
  (tpl.elements || []).forEach((e) => { if (e.type === 'qrcode') { const v = window.ObjectData.resolve(e, data); if (v) vals.push(v); else if (includeEmptyDesignSample) vals.push(' '); } });
  return vals;
}
function dmValuesOf(tpl, data, includeEmptyDesignSample = false) {
  const vals = [];
  (tpl.elements || []).forEach((e) => { if (e.type === 'datamatrix') { const v = window.ObjectData.resolve(e, data); if (v) vals.push(v); else if (includeEmptyDesignSample) vals.push(' '); } });
  return vals;
}
// Recupera QR e DataMatrix mancanti dal processo principale, poi ridisegna.
async function ensureQR(values, rerender, dmValues) {
  const pending=ensureQR.pending||(ensureQR.pending=new Map());
  const shared=(key,load)=>{if(pending.has(key))return pending.get(key);const flight=Promise.resolve().then(load).finally(()=>pending.delete(key));pending.set(key,flight);return flight;};
  let added = false;
  for (const v of values) {
    if (!(Number(qrCache[v]?.size) > 0)) {
      try {
        const m = await shared('qr:'+v,()=>window.zebra.qrMatrix(v));
        if (m && Number(m.size) > 0 && Array.isArray(m.data) && m.data.length >= m.size * m.size) { qrCache[v] = m; added = true; }
        else delete qrCache[v];
      } catch (_) { delete qrCache[v]; }
    }
  }
  for (const v of (dmValues || [])) {
    const key = 'dm:' + v;
    if (!qrCache[key]) {
      try { const url = await shared(key,()=>window.zebra.dmImage(v)); if (url) { qrCache[key] = url; added = true; } else delete qrCache[key]; } catch (_) { delete qrCache[key]; }
    }
  }
  if (added && typeof rerender === 'function') rerender();
}

// Parser CSV semplice: rileva delimitatore (, o ;), gestisce virgolette. Prima riga = intestazioni.
function parseCSV(text) {
  text = text.replace(/^﻿/, ''); // rimuove il BOM aggiunto da Excel
  const lines = text.replace(/\r\n?/g, '\n').split('\n').filter((l) => l.trim().length);
  if (!lines.length) return [];
  const delim = lines[0].split(';').length > lines[0].split(',').length ? ';' : ',';
  const parseLine = (line) => {
    const out = []; let cur = ''; let q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else { if (c === '"') q = true; else if (c === delim) { out.push(cur); cur = ''; } else cur += c; }
    }
    out.push(cur); return out;
  };
  const headers = parseLine(lines[0]).map((h) => h.trim());
  return lines.slice(1).map((l) => {
    const cells = parseLine(l); const o = {};
    headers.forEach((h, i) => { o[h] = (cells[i] ?? '').trim(); });
    return o;
  });
}

/* ============================ STAMPA ============================ */

function pickScanField(fields) {
  const textFields = fields.filter((f) => !f.type || f.type === 'text');
  const priority = textFields.find((f) => /codice|cf|barcode|qr|matricola|seriale|ean/i.test(f.name));
  return (priority || textFields[textFields.length - 1] || null)?.name || null;
}
function fieldLabel(field) { return field.label || humanize(field.name); }

function placeholderNames(tpl) {
  const found = [];
  const seen = new Set();
  const re = /\{\{\s*([\w.\-]+)\s*\}\}/g;
  for (const e of (tpl && tpl.elements) || []) {
    const texts=[e.text,e.barcode_spec?.text].filter(text=>typeof text==='string');
    if(e.table_model)for(const row of e.table_model.values||[])for(const value of row||[])texts.push(String(value??''));
    for(const text of texts){re.lastIndex=0;let m;while((m=re.exec(text))){if(!seen.has(m[1])){seen.add(m[1]);found.push(m[1]);}}}
  }
  return found;
}

// Texts and all barcodes can show a field. A barcode from "Choose a barcode" is a picture that keeps its data in barcode_spec.
function canHoldField(element){return !!element&&(!!element.barcode_spec||['text','barcode128','code39','code93','ean13','qrcode','datamatrix'].includes(element.type));}
function putFieldIn(element,text){if(element.barcode_spec)element.barcode_spec={...element.barcode_spec,text};else element.text=text;}

function seedTemplateValues(tpl, file) {
  if (!tpl.values || typeof tpl.values !== 'object') tpl.values = {};
  const page = file && (settings.pages || {})[file];
  if (page && page.data) {
    placeholderNames(tpl).forEach((n) => {
      if ((tpl.values[n] == null || tpl.values[n] === '') && page.data[n]) tpl.values[n] = page.data[n];
    });
  }
  return tpl.values;
}

function renderFields(tpl) {
  const container = el('fields');
  container.innerHTML = '';
  scanFieldName = null;
  const values = (rawTemplate && rawTemplate.values) || {};
  const fields = tpl.fields || [];
  const hint = el('printValuesHint');
  if (hint) hint.style.display = fields.length ? 'block' : 'none';
  fields.forEach((field) => {
    const wrap = document.createElement('div');
    wrap.className = 'field';
    const label = document.createElement('label');
    label.textContent = fieldLabel(field);
    wrap.appendChild(label);
    const val = document.createElement('div');
    val.className = 'value-ro';
    const v = values[field.name];
    val.textContent = (v != null && String(v) !== '') ? String(v) : '—';
    wrap.appendChild(val);
    container.appendChild(wrap);
  });
}

function renderElementsToggle(tpl) {
  const box = el('elementsBox'); const container = el('elements');
  if (!box || !container) return;
  container.innerHTML = '';
  box.style.display = 'none';
}

function onFieldKeydown(e) {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const inputs = Array.from(document.querySelectorAll('#fields input[data-field]'));
  const idx = inputs.indexOf(e.target);
  if (idx > -1 && idx < inputs.length - 1) inputs[idx + 1].focus();
  else doPrint();
}

function collectData() {
  const data = {};
  const src = (el('editorView').style.display !== 'none' && editing) ? editing : rawTemplate;
  if (src && src.values) Object.assign(data, src.values);
  document.querySelectorAll('#edValues [data-value-name]').forEach((inp) => {
    data[inp.dataset.valueName] = (inp.value || '').trim();
  });
  // Stored form entries must not override a selected database record during export.
  for(const name of Object.keys(data))if(['table','database-missing'].includes(src?.data_sources?.[name]?.type))delete data[name];
  return data;
}
function collectMulti() {
  const qtys = Array.from(document.querySelectorAll('#fields .qty[data-multi]'));
  if (qtys.length === 0) return null;
  const field = qtys[0].dataset.multi;
  const items = qtys.map((q) => ({ value: q.dataset.value, qty: Number(q.value) || 0 })).filter((it) => it.qty > 0);
  return { field, items };
}
function collectEnabledIndices() {
  if (el('editorView').style.display !== 'none' && editing) {
    return (editing.elements || []).map((e, i) => (e.enabled === false ? -1 : i)).filter((i) => i >= 0);
  }
  return (rawTemplate?.elements || []).map((_, i) => i);
}
function getConnection() {
  const type = el('connType').value;
  if (type === 'printer') return { type, printer: el('printerSelect').value };
  if (type === 'ip') return { type, ip: el('ipInput').value.trim(), port: 9100 };
  if (type === 'usb') return { type, usb: el('usbInput').value.trim() };
  return { type };
}
function setStatus(kind, msg) { setEditorStatus(kind, msg); }
function applyTheme(t) {
  document.body.classList.toggle('dark', t === 'dark');
  window.zebra?.setTitleBarTheme?.(t);
  const b = el('themeBtn'); if (b) b.textContent = t === 'dark' ? '☀️' : '🌙';
}

// Applica le impostazioni salvate ai controlli e alle variabili globali.
function applySettings(s) {
  applyTheme(s.theme || 'light');
  defaultCopies = Number(s.defaultCopies) || 1;
  printDarkness = (s.darkness === undefined || s.darkness === null) ? '' : s.darkness;
  printSpeed = (s.speed === undefined || s.speed === null) ? '' : s.speed;
  defaultLanguage = 'zpl';
  editorGrid.show = s.gridShow === true;
  editorGrid.snap = s.gridSnap !== false;
  editorGrid.step = Number(s.gridStep) || 0.5;
  // sincronizza i controlli inline dell'anteprima
  if (el('chkGrid')) el('chkGrid').checked = editorGrid.show;
  if (el('chkSnap')) el('chkSnap').checked = editorGrid.snap;
  if (el('gridStep')) el('gridStep').value = String(editorGrid.step);
}

function showSettingsPanel(panelId) {
  const nav = el('settingsNav');
  if (!nav) return;
  nav.querySelectorAll('[data-settings-nav]').forEach((button) => {
    const active = button.dataset.settingsNav === panelId;
    button.setAttribute('aria-current', active ? 'page' : 'false');
  });
  document.querySelectorAll('.settings-panel[data-settings-panel]').forEach((panel) => {
    const active = panel.dataset.settingsPanel === panelId;
    panel.classList.toggle('is-active', active);
    panel.hidden = !active;
  });
  const body = el('settingsModal')?.querySelector('.settings-scroll-body');
  if (body) body.scrollTop = 0;
}

function initSettingsNav() {
  const nav = el('settingsNav');
  if (!nav || nav.dataset.bound) return;
  nav.dataset.bound = '1';
  nav.addEventListener('click', (event) => {
    const button = event.target.closest('[data-settings-nav]');
    if (button) showSettingsPanel(button.dataset.settingsNav);
  });
  showSettingsPanel('connection');
}

// Popola i campi del pannello Impostazioni dai valori correnti.
function fillSettingsModal() {
  initSettingsNav();
  const connection = getConnection();
  const key = connection.printer || `${connection.type}:${connection.ip || connection.usb || ''}`;
  el('setVerticalOffset').value = mmToUnit(settings.printerVerticalOffsets?.[key] ?? 0, settings.unit||'mm', measureDpi());
  if (el('setHorizontalOffset')) el('setHorizontalOffset').value = mmToUnit(settings.printerHorizontalOffsets?.[key] ?? 0, settings.unit||'mm', measureDpi());
  el('setTheme').value = document.body.classList.contains('dark') ? 'dark' : 'light';
  el('setCopies').value = defaultCopies || 1;
  el('setDarkness').value = printDarkness === '' ? '' : printDarkness;
  el('setSpeed').value = printSpeed === '' ? '' : printSpeed;
  el('setGrid').checked = editorGrid.show;
  el('setSnap').checked = editorGrid.snap;
  if(el('setAutoSave'))el('setAutoSave').checked=autoSaveEnabled;
  el('setStep').value = String(editorGrid.step);
  if (el('setUnit')) el('setUnit').value = (settings && settings.unit) || 'mm';
}

// Legge il pannello, aggiorna variabili + controlli e salva.
function commitSettings() {
  const connection = getConnection();
  const key = connection.printer || `${connection.type}:${connection.ip || connection.usb || ''}`;
  settings.printerVerticalOffsets = settings.printerVerticalOffsets || {};
  const previousUnit=settings.unit||'mm';
  settings.printerVerticalOffsets[key] = Math.max(-5, Math.min(5, unitToMm(el('setVerticalOffset').value, previousUnit, measureDpi())));
  settings.printerHorizontalOffsets = settings.printerHorizontalOffsets || {};
  if (el('setHorizontalOffset')) settings.printerHorizontalOffsets[key] = Math.max(-5, Math.min(5, unitToMm(el('setHorizontalOffset').value, previousUnit, measureDpi())));
  const theme = el('setTheme').value;
  applyTheme(theme);
  defaultCopies = Math.max(1, Number(el('setCopies').value) || 1);
  printDarkness = el('setDarkness').value === '' ? '' : Math.max(0, Math.min(30, Number(el('setDarkness').value)));
  printSpeed = el('setSpeed').value === '' ? '' : Math.max(1, Math.min(6, Number(el('setSpeed').value)));
  defaultLanguage = 'zpl';
  editorGrid.show = el('setGrid').checked;
  editorGrid.snap = el('setSnap').checked;
  editorGrid.step = Number(el('setStep').value) || 0.5;
  if (el('chkGrid')) el('chkGrid').checked = editorGrid.show;
  if (el('chkSnap')) el('chkSnap').checked = editorGrid.snap;
  if (el('gridStep')) el('gridStep').value = String(editorGrid.step);
  const unit = (el('setUnit') && UNITS[el('setUnit').value]) ? el('setUnit').value : ((settings && settings.unit) || 'mm');
  settings.unit = unit;
  updateMeasureLabels();
  window.zebra.saveSettings({
    theme, defaultCopies, darkness: printDarkness, speed: printSpeed,
    printerVerticalOffsets: settings.printerVerticalOffsets,
    printerHorizontalOffsets: settings.printerHorizontalOffsets,
    defaultLanguage: 'zpl', gridShow: editorGrid.show, gridSnap: editorGrid.snap, gridStep: editorGrid.step,
    unit,
  });
  if (el('editorView').style.display !== 'none') {
    if (editing) { editing.unit = unit; if (editing.page) editing.page.unit = unit; refreshEditorUI(); touchEditor(); }
    updateEditorPreview();
  }
}

function rememberPrintPage() {
  if (!current) return;
  rememberPrintPageInMemory();
  window.zebra.saveSettings({ pages: settings.pages });
}
function rememberPrintPageInMemory() {
  if (!current) return;
  const multi = {};
  document.querySelectorAll('#fields .qty[data-multi]').forEach((q) => { multi[q.dataset.value] = q.value; });
  const pages = Object.assign({}, settings.pages || {});
  pages[current.file] = {
    data: collectData(),
    copies: el('copies').value,
    enabled: collectEnabledIndices(),
    multi,
  };
  settings.pages = pages;
}
const rememberPrintPageSoon = debounce(rememberPrintPage, 250);

function applyPrintPage(file) {
  const page = (settings.pages || {})[file];
  if (!page) return;
  if (page.data) {
    Object.keys(page.data).forEach((k) => {
      const node = el('f_' + k);
      if (node) node.value = page.data[k];
    });
  }
  if (page.multi) {
    document.querySelectorAll('#fields .qty[data-multi]').forEach((q) => {
      if (page.multi[q.dataset.value] != null) q.value = page.multi[q.dataset.value];
    });
  }
  if (Array.isArray(page.enabled)) {
    document.querySelectorAll('.elem-cb').forEach((cb) => {
      cb.checked = page.enabled.includes(Number(cb.dataset.index));
    });
  }
  if (page.copies) el('copies').value = page.copies;
}

function getPreviewJob() {
  const inEditor = el('editorView').style.display !== 'none';
  if (inEditor) {
    if (!editing) return null;
    return {
      template: editing,
      data: sampleData(editing),
      enabledIndices: (editing.elements || []).map((_, i) => i),
      editor: true,
    };
  }
  if (!rawTemplate) return null;
  let data = collectData();
  if (importedRows && importedRows.length) data = { ...data, ...importedRows[0] };
  const multi = collectMulti();
  if (multi) {
    const first = multi.items[0];
    data[multi.field] = first ? first.value : (current.fields.find((f) => f.name === multi.field)?.options?.[0] || '');
  }
  return { template: rawTemplate, data, enabledIndices: collectEnabledIndices(), editor: false };
}

function stylePreviewVisual(node) {
  node.classList.add('visual');
  node.style.width = '100%';
  node.style.height = 'auto';
  node.style.imageRendering = node.tagName === 'CANVAS' ? 'pixelated' : 'auto';
  return node;
}

function replacePreviewVisual(node) {
  const wrap = el('previewFrame').querySelector('.canvaswrap');
  stylePreviewVisual(node);
  if (wrap) {
    const old = wrap.querySelector('.visual');
    if (old) old.replaceWith(node);
    else wrap.insertBefore(node, wrap.firstChild);
  } else {
    el('previewFrame').innerHTML = '';
    el('previewFrame').appendChild(node);
  }
}

let previewGen = 0;
let printerPreviewTimer = null;
function schedulePrinterPreview() {
  /* Live preview stays local so the label never goes blank while a remote render loads. */
}
async function runPrinterPreview() {
  return;
}

function updatePrintPreview() {
  if (!rawTemplate) return;
  let data = collectData();
  if (importedRows && importedRows.length) {
    data = { ...data, ...importedRows[0] }; // anteprima con la prima riga del CSV
  }
  const multi = collectMulti();
  if (multi) { const first = multi.items[0]; data[multi.field] = first ? first.value : (current.fields.find(f => f.name === multi.field)?.options?.[0] || ''); }
  ensureQR(qrValuesOf(rawTemplate, data), updatePrintPreview, dmValuesOf(rawTemplate, data));
  // Data a barcode cannot encode stops the preview with the reason (the same message printing gives).
  try { el('previewFrame').innerHTML = window.LabelPreview.renderPreviewSVG(rawTemplate, data, collectEnabledIndices(), qrCache); }
  catch (error) { el('previewFrame').textContent = error.message; }
  el('previewNote').textContent = `${rawTemplate.dpi || 203} dpi`;
  rememberPrintPageSoon();
}

async function exportPrintImage() {
  return window.openImageExport();
}
async function testConnection() {
  const box = el('connStatus');
  box.style.color = '#94a3b8';
  box.textContent = t('dyn.testRunning');
  const r = await window.zebra.testConnection(getConnection());
  box.style.color = r.ok ? '#059669' : '#dc2626';
  box.textContent = (r.ok ? '✓ ' : '✗ ') + (r.ok ? r.message : (r.error || 'errore'));
}

async function refreshServerStatus() {
}

async function runDiagnostics() {
  const box = el('diagResults');
  box.innerHTML = '<span style="color:var(--muted);font-size:12px;">' + t('dyn.diagRunning') + '</span>';
  const res = await window.zebra.diagnose(getConnection());
  const rows = (res && res.results) || [];
  if (!rows.length) { box.innerHTML = ''; return; }
  box.innerHTML = rows.map((r) =>
    `<div style="display:flex;gap:8px;align-items:flex-start;padding:6px 8px;border:1px solid var(--border);border-radius:7px;margin-bottom:6px;background:var(--card);">
      <span style="font-size:14px;">${r.ok ? '✅' : '❌'}</span>
      <div style="font-size:12px;"><b>${r.label}</b><br><span style="color:var(--muted);">${r.detail}</span></div>
    </div>`).join('');
}

async function exportTemplate() {
  let tpl;
  if (el('editorView').style.display !== 'none' && editing) { readEditorIntoDraft(); tpl = editing; }
  else tpl = rawTemplate;
  if (!tpl) return;
  const base = (el('edName') && el('edName').value.trim()) || tpl.name || 'template';
  const r = await window.zebra.saveFile({ defaultName: base + '.json', content: JSON.stringify(labelForSave(tpl), null, 2) });
  if (r.error) setEditorStatus('err', r.error);
  else if (!r.canceled) setEditorStatus('ok', t('dyn.exported', { p: r.path }));
}

async function exportTemplateSVG() {
  if (el('editorView').style.display !== 'none' && editing) readEditorIntoDraft();
  const tpl = editing || rawTemplate;
  if (!tpl) return;
  const base = (el('edName') && el('edName').value.trim()) || tpl.name || 'template';
  let svg;
  // Data a barcode cannot encode stops the export with the reason instead of saving an SVG with wrong bars.
  try {
    let data = sampleData(tpl);
    if (tpl.dataSourceSchemaVersion === 1) {
      data = await preparedValues(tpl, collectData(), { recordIndex: databasePreviewRecord, index: databasePreviewRecord, design: true });
    }
    const wrong = (data['$qlabel.sources']?.diagnostics || []).filter((d) => d.severity === 'error'), condition = wrong.find((d) => d.code === 'print-when-source');
    if (condition) throw Error(condition.message);
    // What Print when hides for this record is not exported either, so its barcode does not stop the export.
    const indices = collectEnabledIndices(), printed = window.ObjectPropertyValues?.printedIndices(tpl, data, indices) || indices;
    const barcode = wrong.find((d) => tpl.elements.some((e, i) => e.id === d.objectId && e.barcode_spec && (!printed || printed.includes(i))));
    if (barcode) throw Error(barcode.message);
    // The old text of an object must not get into the file as if it were its value.
    const Problems = window.SourceProblems, problems = Problems ? Problems.exported(Problems.find(tpl, data), printed) : [];
    if (problems.length && !await Problems.ask(Problems.describe(problems, 'Export'), document)) return;
    svg = window.LabelPreview.renderPreviewSVG(tpl, data, printed, qrCache, {
      paperPage: !!tpl.page?.enabled,
      designSheet: true,
    });
  } catch (error) { setEditorStatus('err', error.message); return; }
  const result = await window.zebra.saveFile({ defaultName: `${base}.svg`, content: svg });
  if (result.error) setEditorStatus('err', result.error);
  else if (!result.canceled) setEditorStatus('ok', t('dyn.exported', { p: result.path }));
}

async function shareExport(format) {
  el('shareExportDialog')?.close();
  if (format === 'json') return exportTemplate();
  if (format === 'svg') return exportTemplateSVG();
  if (format === 'png') return exportPrintImage();
}

async function importTemplate() {
  const r = await window.zebra.pickFile('label');
  if (r.canceled) { if (r.error) setEditorStatus('err', r.error); return; }
  let json;
  try { json = JSON.parse(r.content); json=window.DatabaseImport?.connections?.storage?.unpackProject(json)??json; } catch (e) { setEditorStatus('err', t('dyn.badJson', { e: e.message })); return; }
  if(r.nativeImport){
    if(!await window.prepareEditorNavigation())return;
    if(json.native_forms?.length || json.native_forms && Object.keys(json.native_forms).length){
      const proceed=await window.confirmAction({title:'Import BarTender document',message:json.data_entry_form?.enabled?'The verified fields are available in Print and Preview. The original BarTender form layout is retained as reference.':'Q-Label can open the label objects in this document. The original BarTender data entry forms are retained as reference information.',confirmLabel:'Import label'});
      if(!proceed)return;
    }
    const imported=await window.zebra.createTemplate(json);
    if(!imported?.ok){setEditorStatus('err',imported?.error||'Could not save the imported label.');return;}
    await reloadTemplates();
    await selectTemplate(imported.file,false,{...json,name:imported.name});
    return;
  }
  const file = r.file || r.name;
  const requested = findTemplateByFile(file);
  const targetFile = requested?.file || file;
  if (reopenSameProjectIfActive(targetFile)) {
    setEditorStatus('ok', t('dyn.imported'));
    return;
  }
  if (!await window.prepareEditorNavigation()) return;
  if (!findTemplateByFile(file)) await reloadTemplates();
  if ((await selectTemplate(file, false, json)) !== false) setEditorStatus('ok', t('dyn.imported'));
  else setEditorStatus('err', 'Could not open the selected label.');
}

function livePrintTemplate() {
  if (el('editorView').style.display !== 'none' && editing) {
    readEditorIntoDraft();
    return copyLabelState(editing);
  }
  return rawTemplate ? copyLabelState(rawTemplate) : null;
}

function setPrintButtonMessage(button, message) {
  if (!button) return;
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9V3h12v6 M6 17H3V9h18v8h-3 M6 14h12v7H6z M17 12h1"/></svg>';
  const status = document.createElement('span'); status.className = 'toolbar-status'; status.textContent = message; button.append(status);
  button.setAttribute('aria-label',message); button.title=message;
}
async function doPrint() {
  if (printInProgress) return;
  printInProgress = true;
  const button = el('edPrintBtn');
  let buttonResult = 'sent';
  let buttonMessage = 'Sent to printer';
  let buttonError = '';
  if (button) {
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    setPrintButtonMessage(button, 'Preparing print…');
  }
  setStatus('info', 'Preparing print…');
  try {
    // Let Chromium paint the disabled/progress state before IPC or disk work.
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    if (el('editorView').style.display !== 'none') await persistEditor();
    const tpl = livePrintTemplate();
    if (!tpl && !current) throw new Error('Select or create a template before printing.');
    const data = collectData();
    const mult = Number(el('copies').value) || 1;
    const file = (current && current.file) || ((tpl && tpl.name) ? tpl.name + '.json' : '');

    // Stampa in blocco da CSV
    if (importedRows && importedRows.length) {
      const total = importedRows.length * mult;
      setStatus('info', t('dyn.sendingCsv', { n: total }));
      if (button) setPrintButtonMessage(button, 'Printing…');
      const payload = {
        file, template: tpl, data, copies: el('copies').value, connection: getConnection(),
        enabledIndices: collectEnabledIndices(), rows: importedRows,
        darkness: printDarkness, speed: printSpeed,
      };
      const res = await window.zebra.print(payload);
      if (res && res.ok) { setStatus('ok', t('dyn.sentCsv', { n: res.count })); await recordHistory(payload, res.count); }
      else { buttonResult = 'failed'; buttonMessage = 'Print failed — Retry'; buttonError = res?.error || 'Unknown printer error'; setStatus('err', t('dyn.printErr', { e: buttonError })); }
      return;
    }

    const multi = collectMulti();
    if (multi && multi.items.length === 0) { buttonResult = 'failed'; buttonMessage = 'Print failed — Retry'; setStatus('err', t('dyn.tubesMin')); return; }
    const total = multi ? multi.items.reduce((s, it) => s + it.qty, 0) * mult : mult;
    setStatus('info', t('dyn.sending', { n: total }));
    if (button) setPrintButtonMessage(button, 'Printing…');
    const payload = {
      file, template: tpl, data, copies: el('copies').value, connection: getConnection(),
      enabledIndices: collectEnabledIndices(), multiField: multi ? multi.field : null, multiItems: multi ? multi.items : null,
      darkness: printDarkness, speed: printSpeed,
    };
    const res = await window.zebra.print(payload);
    if (res && res.ok) {
      setStatus('ok', t('dyn.sent', { n: res.count }));
      await recordHistory(payload, res.count);
    } else { buttonResult = 'failed'; buttonMessage = 'Print failed — Retry'; buttonError = res?.error || 'Unknown printer error'; setStatus('err', t('dyn.printErr', { e: buttonError })); }
  } catch (error) {
    buttonResult = 'failed';
    buttonMessage = 'Print failed — Retry';
    buttonError = error?.message || String(error);
    setStatus('err', t('dyn.printErr', { e: buttonError }));
  } finally {
    printInProgress = false;
    if (button) {
      button.disabled = false;
      button.removeAttribute('aria-busy');
      setPrintButtonMessage(button, buttonMessage);
      button.title = buttonError || (buttonResult === 'sent' ? 'The printer accepted the label.' : 'Click to retry printing.');
      window.setTimeout(() => { if (!printInProgress && button) setPrintButtonMessage(button, t('ed.print')); }, buttonResult === 'sent' ? 1800 : 5000);
    }
  }
}

function csvCell(v) {
  const s = String(v == null ? '' : v);
  return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function sampleForField(name) {
  if (/codice|cf|sku|ean|barcode|matricola|seriale|id/i.test(name)) return 'ABC-123456';
  return humanize(name);
}

async function downloadCsvTemplate() {
  if (!current) return;
  const fields = current.fields.map((f) => f.name);
  if (!fields.length) { setStatus('err', t('dyn.csvNoFields')); return; }
  const header = fields.map(csvCell).join(',');
  const sample = fields.map((f) => csvCell(sampleForField(f))).join(',');
  const content = '﻿' + header + '\r\n' + sample + '\r\n'; // BOM per Excel
  const r = await window.zebra.saveFile({ defaultName: current.name + '-esempio.csv', content });
  if (!r.canceled) setStatus('ok', t('dyn.csvSaved', { p: r.path }));
}

let csvRaw = null; // { name, cols, rows } dell'ultimo CSV importato

// Ricostruisce importedRows applicando la mappatura campo→colonna scelta nei menu.
function applyCsvMapping() {
  if (!csvRaw || !current) return;
  const map = {};
  current.fields.forEach((f) => { const s = el('map_' + f.name); if (s) map[f.name] = s.value; });
  importedRows = csvRaw.rows.map((r) => {
    const o = {};
    current.fields.forEach((f) => { const col = map[f.name]; o[f.name] = col ? (r[col] ?? '') : ''; });
    return o;
  });
  updatePrintPreview();
}

async function importCsv() {
  if (!current) return;
  const r = await window.zebra.pickFile('csv');
  if (r.canceled) { if (r.error) setStatus('err', r.error); return; }
  const rows = parseCSV(r.content);
  if (!rows.length) { setStatus('err', t('dyn.csvNoRows')); return; }

  const cols = Object.keys(rows[0]);
  csvRaw = { name: r.name, cols, rows };
  const fields = current.fields;

  const banner = el('csvBanner');
  banner.style.display = 'block';
  const norm = (s) => s.toLowerCase().replace(/[_\-.\s]/g, '');
  const rowsHtml = fields.map((f) => {
    const autoCol = cols.find((c) => norm(c) === norm(f.name)) || '';
    const opts = [`<option value="">${t('dyn.csvEmpty')}</option>`]
      .concat(cols.map((c) => `<option value="${c}"${c === autoCol ? ' selected' : ''}>${c}</option>`))
      .join('');
    return `<div style="display:flex;align-items:center;gap:8px;margin:3px 0;">
      <span style="min-width:150px;font-weight:600;">${fieldLabel(f)}</span>
      <span style="color:var(--muted);">←</span>
      <select id="map_${f.name}" style="flex:1;">${opts}</select>
    </div>`;
  }).join('');

  banner.innerHTML = t('dyn.csvMap', { n: rows.length, name: r.name }) +
    `<div style="margin:8px 0;">${rowsHtml}</div>` +
    `${t('dyn.csvThenPrint')} <a href="#" id="csvCancel">${t('dyn.csvCancel')}</a>`;
  el('csvCancel').onclick = (e) => { e.preventDefault(); csvRaw = null; importedRows = null; banner.style.display = 'none'; updatePrintPreview(); };
  fields.forEach((f) => { const s = el('map_' + f.name); if (s) s.addEventListener('change', applyCsvMapping); });
  applyCsvMapping();
}

/* ============================ SIDEBAR / TEMPLATE ============================ */

function renderTemplateList() {
  const list = el('tplList'); list.innerHTML = '';
  if (!templates.length) {
    const empty = document.createElement('div');
    empty.className = 'mini';
    empty.textContent = 'No templates. Use + New template to create one.';
    list.appendChild(empty);
    return;
  }
  const q = tplFilter.trim().toLowerCase();
  templates
    .filter((tpl) => !q || tpl.name.toLowerCase().includes(q) || (tpl.description || '').toLowerCase().includes(q))
    .forEach((tpl) => {
      const b = document.createElement('button');
      b.innerHTML = `${tpl.name}<br><span class="tag">${formatSize(tpl.width_mm, tpl.height_mm, tpl.unit, tpl.dpi)} · ${tpl.editable ? t('dyn.custom') : t('dyn.factory')}</span>`;
      if (current && tpl.file === current.file) b.classList.add('active');
      b.onclick = () => selectTemplate(tpl.file);
      list.appendChild(b);
    });
}

/* ---- Storico stampe ---- */
function historyPreviewTemplate(payload) {
  const template = window.DatabaseImport?.connections?.storage?.unpackProject(payload?.template)??payload?.template;
  if (!template) return null;
  const data = payload.data || {};
  return {
    template: {
      ...template,
      elements: (template.elements || []).map((element) => (
        element.type === 'text' && !(window.ObjectData?.resolve(element, data) || '').trim()
          ? { ...element, text: 'Text' }
          : element
      )),
    },
    data,
    enabled: payload.enabledIndices,
  };
}
function liveHistorySvg(entry) {
  const job = historyPreviewTemplate(entry?.payload);
  if (!job || !window.LabelPreview) return '';
  return window.LabelPreview.renderPreviewSVG(job.template, job.data, job.enabled, qrCache, { paperPage: true, designSheet: true, editorPlaceholders: true });
}
async function captureHistoryPreview(payload) {
  const job = historyPreviewTemplate(payload);
  if (!job || !window.LabelPreview) return '';
  try {
    job.data = await preparedValues(job.template, window.DataSourceEngine.mergeValues(job.data, payload.rows?.[0]), { recordIndex: 0, index: 0 });
    await ensureQR(qrValuesOf(job.template, job.data), null, dmValuesOf(job.template, job.data));
    const svg = window.LabelPreview.renderPreviewSVG(job.template, job.data, window.ObjectPropertyValues?.printedIndices(job.template, job.data, job.enabled) || job.enabled, qrCache, { paperPage: true, designSheet: true });
    const paper = job.template.page?.enabled ? job.template.page : job.template;
    const widthMm = Number(paper.width_mm) || 50, heightMm = Number(paper.height_mm) || 25;
    const scale = 720 / Math.max(widthMm, heightMm);
    const width = Math.max(1, Math.round(widthMm * scale)), height = Math.max(1, Math.round(heightMm * scale));
    const url = URL.createObjectURL(new Blob([svg.replace('<svg ', `<svg width="${width}" height="${height}" `)], { type: 'image/svg+xml;charset=utf-8' }));
    try {
      const image = new Image();
      await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error('preview')); image.src = url; });
      const canvas = document.createElement('canvas');
      canvas.width = width; canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(image, 0, 0, width, height);
      return canvas.toDataURL('image/jpeg', 0.82);
    } finally { URL.revokeObjectURL(url); }
  } catch (_) { return ''; }
}
function historyPreviewDialog() {
  let dialog = el('historyPreviewDialog');
  if (dialog) return dialog;
  dialog = document.createElement('dialog');
  dialog.id = 'historyPreviewDialog';
  dialog.className = 'hist-preview-dialog';
  dialog.innerHTML = '<header><strong id="histPreviewTitle"></strong><button type="button" class="hist-preview-close" aria-label="Close">×</button></header><div class="hist-preview-body" id="histPreviewBody"></div><footer><button type="button" class="ghost" id="histPreviewReprint"></button><button type="button" id="histPreviewDone"></button></footer>';
  dialog.querySelector('#histPreviewReprint').textContent = t('dyn.reprint');
  dialog.querySelector('#histPreviewDone').textContent = t('common.close');
  document.body.append(dialog);
  const close = () => dialog.close();
  dialog.querySelector('.hist-preview-close').onclick = close;
  dialog.querySelector('#histPreviewDone').onclick = close;
  dialog.addEventListener('click', (event) => { if (event.target === dialog) close(); });
  return dialog;
}
async function showHistoryPreview(index) {
  const entry = history[index];
  if (!entry) return;
  if (!entry.preview) {
    const job = historyPreviewTemplate(entry.payload);
    if (job) await ensureQR(qrValuesOf(job.template, job.data), null, dmValuesOf(job.template, job.data));
  }
  const dialog = historyPreviewDialog();
  const when = entry.ts ? new Date(entry.ts).toLocaleString(undefined, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
  dialog.querySelector('#histPreviewTitle').textContent = [entry.templateName || t('dyn.historyPreview'), when].filter(Boolean).join(' · ');
  const body = dialog.querySelector('#histPreviewBody');
  body.replaceChildren();
  if (entry.preview) {
    const image = document.createElement('img');
    image.src = entry.preview;
    image.alt = entry.templateName || t('dyn.historyPreview');
    body.append(image);
  } else {
    const wrap = document.createElement('div');
    wrap.className = 'hist-preview-svg';
    const svg = liveHistorySvg(entry);
    if (svg) wrap.innerHTML = svg;
    else wrap.textContent = t('dyn.historyNoPreview');
    body.append(wrap);
  }
  dialog.querySelector('#histPreviewReprint').onclick = () => { dialog.close(); reprint(index); };
  dialog.showModal();
}
// The list view is windowed, so a long history costs nothing to show; the file only keeps pictures of the newest prints.
const HISTORY_LIMIT = 300, HISTORY_PREVIEWS = 20, HISTORY_ROW_HEIGHT = 34, HISTORY_GRID_PAGE = 60;
async function recordHistory(payload, count) {
  const stored = { ...payload };
  delete stored.recordTemplates;
  if(stored.template)stored.template=window.DatabaseImport?.connections?.storage?.packProject(stored.template)??stored.template;
  // Reprint must include every selected record in its original order.
  const entry = { ts: Date.now(), templateName: current ? current.name : (payload.file || 'Label'), count, payload: stored, preview: '' };
  history.unshift(entry);
  history = history.slice(0, HISTORY_LIMIT);
  history.forEach((item, position) => { if (position >= HISTORY_PREVIEWS && item.preview) item.preview = ''; });
  renderHistory();
  // The first label exactly as it was printed, when the job carries the finished pictures.
  const printed = payload.recordTemplates?.[0]?.template;
  entry.preview = await captureHistoryPreview(printed ? { template: printed } : stored);
  window.zebra.saveSettings({ history });
  renderHistory();
}
function renderHistory() {
  const box = el('historyBox'), listEl = el('historyList');
  if (!box || !listEl) return;
  box.style.display = 'block';
  let controls = box.querySelector('.hist-controls');
  if (!controls) {
    controls = document.createElement('div');
    controls.className = 'hist-controls';
    controls.innerHTML = '<label for="historySearch">Search history</label><input id="historySearch" type="search" placeholder="Search printed text"><span class="hist-count" aria-live="polite"></span><div class="hist-toggle" role="group" aria-label="View"><button type="button" data-history-view="list" data-q-action-styled="true">List</button><button type="button" data-history-view="grid" data-q-action-styled="true">Grid</button></div>';
    box.insertBefore(controls, listEl);
    let searchTimer = 0;
    controls.querySelector('input').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(renderHistory, 160); });
    controls.querySelectorAll('[data-history-view]').forEach(button => button.addEventListener('click', () => {
      if (listEl.dataset.view === button.dataset.historyView) return;
      listEl.dataset.view = button.dataset.historyView;
      renderHistory();
    }));
  }
  if (!listEl.dataset.view) listEl.dataset.view = 'list';
  controls.querySelectorAll('[data-history-view]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.historyView === listEl.dataset.view)));
  const query = controls.querySelector('input').value.trim().toLocaleLowerCase();
  const matchesPrintedText = (entry, when) => {
    const values = [entry.templateName, entry.count, when, entry.payload?.file];
    const visitData = value => {
      if (typeof value === 'string') {
        if (value.length <= 16384 && !/^data:/i.test(value)) values.push(value);
      } else if (typeof value === 'number' || typeof value === 'boolean') values.push(value);
      else if (Array.isArray(value)) value.forEach(visitData);
      else if (value && typeof value === 'object') {
        for (const key of Object.keys(value)) {
          if (!/bitmap|image|artwork|base64|binary/i.test(key)) visitData(value[key]);
        }
      }
    };
    const payload = entry.payload || {};
    visitData(payload.data); visitData(payload.rows); visitData(payload.multiItems);
    const visitElements = elements => {
      if (!Array.isArray(elements)) return;
      for (const element of elements) {
        if (!element || typeof element !== 'object') continue;
        values.push(element.text, element.barcode_spec?.text, element.data_prefix, element.data_suffix);
      }
    };
    visitElements(payload.template?.elements);
    for (const page of payload.template?.template_pages || []) visitElements(page?.design?.elements);
    return values.some(value => value != null && String(value).toLocaleLowerCase().includes(query));
  };
  listEl.replaceChildren();
  listEl.onscroll = null;
  const countEl = controls.querySelector('.hist-count');
  if (!history.length) {
    countEl.textContent = '';
    const empty = document.createElement('p');
    empty.className = 'hist-empty';
    empty.textContent = t('dyn.historyEmpty');
    listEl.append(empty);
    return;
  }
  // Formatting a date is slow at this scale: do it only for rows that are shown (or searched).
  const whenOf = entry => new Date(entry.ts).toLocaleString(undefined, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const found = [];
  history.forEach((entry, index) => {
    if (query && !matchesPrintedText(entry, whenOf(entry))) return;
    found.push({ entry, index });
  });
  countEl.textContent = query ? found.length + ' / ' + history.length : String(history.length);
  if (!found.length) {
    const empty = document.createElement('p');
    empty.className = 'hist-empty';
    empty.textContent = 'No matching print history.';
    listEl.append(empty);
    return;
  }
  const actionButton = (label, onclick) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ghost';
    button.dataset.qActionStyled = 'true';
    button.textContent = label;
    button.onclick = onclick;
    return button;
  };
  if (listEl.dataset.view === 'list') {
    // Compact one-line rows without pictures. Only the rows in view exist in the page, so tens of thousands of rows stay light.
    const spacer = document.createElement('div');
    spacer.className = 'hist-spacer';
    spacer.style.height = found.length * HISTORY_ROW_HEIGHT + 'px';
    listEl.append(spacer);
    let first = -1, last = -1;
    const draw = () => {
      const top = listEl.scrollTop, height = listEl.clientHeight || 400;
      const from = Math.max(0, Math.floor(top / HISTORY_ROW_HEIGHT) - 6), to = Math.min(found.length, Math.ceil((top + height) / HISTORY_ROW_HEIGHT) + 6);
      if (from === first && to === last) return;
      first = from; last = to;
      const rows = document.createDocumentFragment();
      for (let n = from; n < to; n++) {
        const { entry, index } = found[n];
        const when = whenOf(entry);
        const row = document.createElement('div');
        row.className = 'hist-row';
        row.style.top = n * HISTORY_ROW_HEIGHT + 'px';
        const title = document.createElement('span');
        title.className = 'hist-row-title';
        title.textContent = (entry.templateName || 'Label') + ' \u2014 ' + entry.count + ' ' + t('dyn.labels');
        const time = document.createElement('span');
        time.className = 'hist-row-time';
        time.textContent = when;
        row.append(title, time, actionButton(t('dyn.historyView'), () => showHistoryPreview(index)), actionButton(t('dyn.reprint'), () => reprint(index)));
        rows.append(row);
      }
      spacer.replaceChildren(rows);
    };
    listEl.onscroll = () => requestAnimationFrame(draw);
    listEl.scrollTop = 0;
    draw();
    return;
  }
  // Grid keeps its pictures, so it shows one page at a time.
  const drawGrid = limit => {
    listEl.replaceChildren();
    found.slice(0, limit).forEach(({ entry, index }) => {
      const when = whenOf(entry);
      const item = document.createElement('article');
      item.className = 'hist-item' + (entry.preview || entry.payload?.template ? ' has-preview' : '');
      const thumb = document.createElement('button');
      thumb.type = 'button';
      thumb.className = 'hist-thumb';
      thumb.title = t('dyn.historyView');
      thumb.setAttribute('aria-label', t('dyn.historyView'));
      if (entry.preview) {
        const image = document.createElement('img');
        image.src = entry.preview;
        image.alt = entry.templateName || t('dyn.historyPreview');
        thumb.append(image);
      } else {
        const svgWrap = document.createElement('div');
        svgWrap.className = 'hist-thumb-svg';
        const svg = liveHistorySvg(entry);
        if (svg) svgWrap.innerHTML = svg;
        else svgWrap.classList.add('is-empty');
        thumb.append(svgWrap);
      }
      thumb.onclick = () => showHistoryPreview(index);
      const meta = document.createElement('div');
      meta.className = 'meta';
      const title = document.createElement('b');
      title.textContent = `${entry.templateName || 'Label'} \u2014 ${entry.count} ${t('dyn.labels')}`;
      const time = document.createElement('small');
      time.textContent = when;
      meta.append(title, document.createElement('br'), time);
      const actions = document.createElement('div');
      actions.className = 'hist-actions';
      actions.append(actionButton(t('dyn.historyView'), () => showHistoryPreview(index)), actionButton(t('dyn.reprint'), () => reprint(index)));
      item.append(thumb, meta, actions);
      listEl.append(item);
    });
    if (found.length > limit) {
      const more = actionButton('Show more (' + (found.length - limit) + ' left)', () => drawGrid(limit + HISTORY_GRID_PAGE));
      more.className = 'hist-more';
      listEl.append(more);
    }
  };
  drawGrid(HISTORY_GRID_PAGE);
}
async function reprint(i) {
  const h = history[i]; if (!h) return;
  setStatus('info', t('dyn.sending', { n: h.count || '' }));
  const payload={...h.payload};
  if(payload.template)payload.template=window.DatabaseImport?.connections?.storage?.unpackProject(payload.template)??payload.template;
  const res = await window.zebra.print(payload);
  if (res && res.ok) setStatus('ok', t('dyn.reprinted', { n: res.count }));
  else setStatus('err', t('dyn.printErr', { e: res?.error || '?' }));
}
window.PrintHistory = { render: renderHistory, record: recordHistory, show: showHistoryPreview, items: () => history, set(items) { history = Array.isArray(items) ? items : []; renderHistory(); } };

const startupDeadline=Date.now()+15000;
const startupTimeout=Symbol('startup-timeout');
async function startupRequest(label,action,fallback){
  const remaining=Math.max(0,startupDeadline-Date.now());
  if(!remaining){console.warn(`Startup continued without ${label}: startup IPC deadline elapsed.`);return fallback;}
  let timer;
  try{
    const value=await Promise.race([Promise.resolve().then(action),new Promise(resolve=>{timer=setTimeout(()=>resolve(startupTimeout),remaining);})]);
    if(value===startupTimeout){console.warn(`Startup continued without ${label}: IPC did not respond in time.`);return fallback;}
    return value??fallback;
  }catch(error){console.warn(`Startup continued without ${label}:`,error);return fallback;}
  finally{clearTimeout(timer);}
}

function beginStartupRequests(){
  return {
    settings: startupRequest('settings',()=>window.zebra.getSettings(),{}),
    templates: startupRequest('label list',()=>window.zebra.listTemplates(),[]),
  };
}
function publishStartupHomeData(nextSettings, nextTemplates) {
  if (nextSettings && typeof nextSettings === 'object') settings = nextSettings;
  globalThis.settings = settings;
  if (Array.isArray(nextTemplates)) templates = nextTemplates;
  if (typeof window.formatProjectSize !== 'function') window.formatProjectSize = tpl => formatSize(tpl.width_mm, tpl.height_mm, measureUnit(), tpl.dpi);
  window.__QLABEL_HOME_DATA_READY__ = true;
  if (typeof window.projectHomeData !== 'function') {
    window.projectHomeData = () => ({
      templates,
      lastTemplate: settings?.lastTemplate || null,
      printer: settings?.printer || '',
      pinnedTemplates: settings?.pinnedTemplates || [],
      hiddenRecentTemplates: settings?.hiddenRecentTemplates || [],
      recentFiles: Array.isArray(settings?.recentTemplateFiles) ? settings.recentTemplateFiles : [],
    });
  }
  if (typeof window.__QLABEL_REVEAL_STARTUP_HOME__ === 'function') window.__QLABEL_REVEAL_STARTUP_HOME__();
  else window.refreshProjectHome?.();
}
function startStartupData() {
  if (window.__QLABEL_STARTUP_REQUESTS__) return window.__QLABEL_STARTUP_REQUESTS__;
  window.__QLABEL_HOME_DATA_READY__ = false;
  const requests = beginStartupRequests();
  window.__QLABEL_STARTUP_REQUESTS__ = requests;
  const versionReady = window.zebra?.appVersion?.().then(version => { window.VersionDisplay?.apply(version); }).catch(() => {});
  Promise.all([requests.settings, requests.templates, versionReady]).then(([nextSettings, nextTemplates]) => {
    publishStartupHomeData(nextSettings, nextTemplates);
  }).catch(() => { window.__QLABEL_HOME_DATA_READY__ = true; window.refreshProjectHome?.(); });
  return requests;
}

function recentProjectKey(value) {
  const base = String(value || '').split(/[/\\]/).pop() || '';
  return base.replace(/\.(json|qlabel)$/i, '').toLowerCase();
}

function recentEntryMatchesFile(entry, file) {
  const targetKey = recentProjectKey(file);
  const item = typeof entry === 'string' ? { file: entry } : entry;
  if (!item) return false;
  if (item.file === file) return true;
  if (item.file && recentProjectKey(item.file) === targetKey) return true;
  if (item.path && recentProjectKey(item.path) === targetKey) return true;
  return false;
}

function isSameProjectFile(left, right) {
  return !!(left && right && recentProjectKey(left) === recentProjectKey(right));
}

function findTemplateByFile(file) {
  return templates.find(item => item.file === file) || templates.find(item => isSameProjectFile(item.file, file));
}

function purgeRecentProjectReference(file) {
  if (!file || !settings) return;
  const basename = String(file).split(/[/\\]/).pop();
  const removedEntries = (settings.recentTemplateFiles || []).filter(entry => recentEntryMatchesFile(entry, file));
  settings.recentTemplateFiles = (settings.recentTemplateFiles || []).filter(entry => !recentEntryMatchesFile(entry, file));
  const hidden = new Set(settings.hiddenRecentTemplates || []);
  if (basename) hidden.add(basename);
  hidden.add(recentProjectKey(file));
  for (const entry of removedEntries) {
    const item = typeof entry === 'string' ? { file: entry } : entry;
    if (item?.file) {
      hidden.add(item.file);
      hidden.add(recentProjectKey(item.file));
    }
    if (item?.path) {
      const pathBase = String(item.path).split(/[/\\]/).pop();
      if (pathBase) hidden.add(pathBase);
      hidden.add(recentProjectKey(item.path));
    }
  }
  settings.hiddenRecentTemplates = [...hidden];
}

function rememberRecentTemplate(file){
  if(!file||!settings)return;
  const recent=Array.isArray(settings.recentTemplateFiles)?settings.recentTemplateFiles:[];
  const info=findTemplateByFile(file);
  settings.recentTemplateFiles=[{file,accessedAt:new Date().toISOString(),...(info?.editable&&info.path?{path:info.path,name:info.name}: {})},...recent.map(item=>typeof item==='string'?{file:item,accessedAt:''}:item).filter(item=>item?.file&&!recentEntryMatchesFile(item,file))].slice(0,50);
  settings.hiddenRecentTemplates=(settings.hiddenRecentTemplates||[]).filter(item=>item!==file&&!recentEntryMatchesFile({file:item},file));
  window.zebra.saveSettings({recentTemplateFiles:settings.recentTemplateFiles,hiddenRecentTemplates:settings.hiddenRecentTemplates}).catch(error=>console.warn('Could not save recent labels:',error));
}

function reopenSameProjectIfActive(targetFile) {
  if (!isSameProjectFile(current?.file, targetFile) || !editing) return false;
  dismissStartupPresentation();
  window.hideProjectHome?.();
  rememberRecentTemplate(current.file);
  syncWindowDocumentTitle();
  ensureEditorPreviewVisible();
  requestAnimationFrame(() => ensureEditorPreviewVisible());
  return true;
}

async function selectTemplate(file, startup = false, preloaded = null) {
  const requested=findTemplateByFile(file);
  const targetFile=requested?.file||file;
  if(requested?.missing){if(!startup)await window.alertAction({title:'File not found',message:`The file may have been moved, renamed, or deleted.\n${requested.path || targetFile}`});return false;}
  if (!startup && reopenSameProjectIfActive(targetFile)) return true;
  if(!startup&&window.getCloseState?.().dirty&&!await window.prepareEditorNavigation())return false;
  const navigationGeneration = window.__qlabelNavigationGeneration = (window.__qlabelNavigationGeneration || 0) + 1;
  if (!startup) {
    dismissStartupPresentation();
    window.hideProjectHome?.();
    el('editorView').style.display = 'block';
    el('previewControls').style.display = 'flex';
    el('previewHint').style.display = 'block';
  }
  const showPreviewLoading = startup && !preloaded;
  if (showPreviewLoading) setPreviewLoading(true);
  try {
    if (current && !isSameProjectFile(current.file, targetFile)) rememberPrintPage();
    const previousCurrent=current;
    current = requested;
    if (!current && preloaded) {
      current = {
        file: targetFile,
        name: preloaded.name || targetFile.replace(/\.(json|qlabel)$/i, ''),
        editable: true,
        description: preloaded.description || '',
        dpi: preloaded.dpi || 203,
        width_mm: preloaded.width_mm,
        height_mm: preloaded.height_mm,
        fields: [],
        elements: [],
      };
      if (!templates.some(item => isSameProjectFile(item.file, targetFile))) templates.push(current);
    }
    if (!current) return false;
    applyProjectPrinter(targetFile);
    importedRows = null; csvRaw = null;
    let loaded = preloaded;
    if (!loaded) {
      try {
        loaded = startup
          ? await startupRequest(`label ${targetFile}`, () => window.zebra.loadTemplateRaw(targetFile), null)
          : await window.zebra.loadTemplateRaw(targetFile);
      } catch (error) {
        if (navigationGeneration !== window.__qlabelNavigationGeneration) return false;
        current = previousCurrent;
        if (!startup && requested?.editable && /not found|ENOENT/i.test(String(error))) await window.alertAction({title:'File not found',message:`The file may have been moved, renamed, or deleted.\n${requested.path || targetFile}`});
        else if (!startup) window.alert(String(error));
        return false;
      }
    }
    if (navigationGeneration !== window.__qlabelNavigationGeneration) return false;
    if(!loaded){if(startup){current=null;openEditor(blankTemplate());}return false;}
    rememberRecentTemplate(targetFile);
    rawTemplate = window.PrintGeometry.normalizeTemplate(loaded, getConnection());
    seedTemplateValues(rawTemplate, targetFile);
    if (rawTemplate.bartender_library_template?.objects_decomposed) {
      try { await encodeLibraryDecomposedBarcodes(rawTemplate); }
      catch (error) { console.warn('Using saved barcode preview:', error); }
      if (navigationGeneration !== window.__qlabelNavigationGeneration) return false;
    }

    renderTemplateList();
    el('copies').value = defaultCopies || 1;
    applyPrintPage(targetFile);
    window.zebra.saveSettings({ lastTemplate: targetFile });
    if (!startup) {
      editing = null;
      openEditor(rawTemplate);
      ensureEditorPreviewVisible();
      void Promise.resolve(window.zebra.loadEditHistory?.(targetFile)).then(savedHistory => {
        if (!isSameProjectFile(current?.file, targetFile)) return;
        restoreEditHistory(savedHistory, targetFile);
        if (!editRevisions.length) recordEditRevision(editing, 'Opened label');
      }).catch(error => console.warn('Could not load edit history:', error));
    }
    return true;
  } finally {
    if (showPreviewLoading) setPreviewLoading(false);
  }
}

function isLabelDocumentLaunchPresentation() {
  return labelDocumentLaunchActive
    || labelDocumentOpenBusy
    || document.documentElement.classList.contains('qlabel-open-document');
}

function ensureEditorPreviewVisible() {
  if (isLabelDocumentLaunchPresentation() && appInitializing) appInitializing = false;
  const frame = el('previewFrame');
  if (!frame) return;
  frame.classList.remove('preview-loading');
  frame.removeAttribute('aria-busy');
  if (editing && !frame.querySelector('.canvaswrap > svg')) drawEditorCanvas?.();
}

function setPreviewLoading(loading) {
  const frame=el('previewFrame');
  if(!frame)return;
  if (isLabelDocumentLaunchPresentation()) {
    ensureEditorPreviewVisible();
    return;
  }
  const active=!!loading;
  if(active)frame.classList.remove('preview-page-fits');
  frame.classList.toggle('preview-loading',active);
  frame.setAttribute('aria-busy',String(active));
}

/* ============================ EDITOR ============================ */

function blankTemplate() {
  return { name: 'new-template', description: '', language: 'zpl', dpi: 300, unit: (settings && settings.unit) || 'mm', width_mm: 51, height_mm: 25, tear_off: 0, margin_mm: {top:0,bottom:0,left:0,right:0},
    field_meta: {}, values: {}, elements: [{ label: 'text 1', type: 'text', x_mm: 3, y_mm: 3, font: '0', height_mm: 3, width_mm: 3, text: '{{text}}' }] };
}

const pageFields = {pageW:'width_mm', pageH:'height_mm', pageTop:'top_mm', pageBottom:'bottom_mm', pageLeft:'left_mm', pageRight:'right_mm', pageGapX:'gap_x_mm', pageGapY:'gap_y_mm'};
function pageSetupFocusedFieldId(){
  if(measurementUnitChanging)return null;
  const dialog=document.getElementById('pageSetupDialog');
  const active=document.activeElement;
  if(!dialog?.open||!active?.id||!dialog.contains(active))return null;
  if(!active.matches('input,select,textarea'))return null;
  return active.id;
}
window.dismissFloatingCanvasEditors=()=>{
  document.getElementById('canvasTextEditor')?.blur();
  document.getElementById('canvasBarcodeEditor')?.blur();
  document.querySelector('.table-cell-editor')?.blur();
};
function formatPageGapInput(valueMm,unit,dpi){return Number(mmToUnit(valueMm,unit,dpi)).toFixed(2);}
function formatPageMarginInput(valueMm,unit,dpi){
  const value=Number(valueMm)/mmPerUnit(unit,dpi);
  return Number.isFinite(value)?value.toFixed(2):'';
}
function limitPageMarginInput(input){
  const value=input.value;
  const match=/^(-?\d*\.\d{2})\d+$/.exec(value);
  if(match)input.value=match[1];
}
// Keep the displayed Page Setup measurements at two decimal places before
// their normal input handlers read them, including pasted values.
document.addEventListener('input',event=>{
  const input=event.target;
  if(input instanceof HTMLInputElement&&input.type==='number'&&(['pageW','pageH','pageTop','pageBottom','pageLeft','pageRight','pageGapX','pageGapY','edW','edH','shapeRadius'].includes(input.id)||input.closest('#objectProperties,#newLabelWizard')))limitPageMarginInput(input);
},true);
function applyPageLayoutAction(action){
  if(!editing?.page)return false;
  const page={...editing.page,enabled:true};
  for(const key of ['left_mm','right_mm','top_mm','bottom_mm','gap_x_mm','gap_y_mm'])page[key]=Number(page[key])||0;
  const cols=Math.max(1,Number(page.columns)||1),rows=Math.max(1,Number(page.rows)||1);
  const horizontal=page.left_mm+page.right_mm+(cols-1)*page.gap_x_mm;
  const vertical=page.top_mm+page.bottom_mm+(rows-1)*page.gap_y_mm;
  let width=editing.width_mm,height=editing.height_mm;
  if(action==='preset'){page.width_mm=63.5;page.height_mm=63.5;}
  else if(action==='paper'){page.width_mm=horizontal+width*cols;page.height_mm=vertical+height*rows;}
  if(action==='template'||(action==='preset'&&page.manual_template===false)){
    if(action==='template')page.manual_template=false;
    width=(page.width_mm-horizontal)/cols;height=(page.height_mm-vertical)/rows;
  }
  const status=el(action==='paper'?'pageFitPaperStatus':'setupLayoutActionStatus');
  if(!(width>0&&height>0)||pageLayoutProblem(page,width,height)){
    if(status)status.textContent='The layout does not fit. Reduce the margins, gaps or template size.';
    return false;
  }
  const oldPaperWidth=Number(editing.page.width_mm),oldPaperHeight=Number(editing.page.height_mm);
  const paperChanged=Math.abs(page.width_mm-oldPaperWidth)>1e-8||Math.abs(page.height_mm-oldPaperHeight)>1e-8;
  const changed=Object.keys(page).some(key=>page[key]!==editing.page[key])||width!==editing.width_mm||height!==editing.height_mm;
  if(changed){pushSnapshot();editing.page=page;editing.width_mm=width;editing.height_mm=height;refreshEditorUI();touchEditor();}
  if(status){
    if(action==='paper'){
      const size=(w,h)=>`${Number(w.toFixed(4))} × ${Number(h.toFixed(4))} mm`;
      status.textContent=paperChanged?`Paper size: ${size(oldPaperWidth,oldPaperHeight)} → ${size(page.width_mm,page.height_mm)}.`:`Paper already fits: ${size(page.width_mm,page.height_mm)}.`;
    }else status.textContent=changed?(action==='template'?'Template fitted to the layout.':'Paper size updated.'):(action==='template'?'The template already fits.':'The paper is already this size.');
  }
  return true;
}
function readPageFieldMm(id,key,unit){
  const input=el(id),previous=editing.page?.[key];
  if(['top_mm','bottom_mm','left_mm','right_mm'].includes(key)&&Number.isFinite(previous)&&input.value===formatPageMarginInput(previous,unit,editing.dpi))return previous;
  // Changing only the measurement unit rewrites every field in the new unit (2 decimals for cm); reading that text back
  // would round the paper to 73.9 mm. A field that still shows the stored value keeps it exactly.
  if(Number.isFinite(previous)&&[formatPageMarginInput(previous,unit,editing.dpi),formatPageGapInput(previous,unit,editing.dpi),String(mmToUnit(previous,unit,editing.dpi))].includes(input.value))return previous;
  // Margins may be negative: a negative bottom margin lets the template run past the paper edge.
  const mm=unitToMm(input.value,unit,editing.dpi);
  return ['top_mm','bottom_mm','left_mm','right_mm'].includes(key)?mm:Math.max(0,mm);
}
function refreshPageGapControls(p){
  const rows=Math.max(1,Number(p.rows)||1),cols=Math.max(1,Number(p.columns)||1);
  const multiLayout=cols>=2||rows>=2;
  // Labels of the versions before 1.001 have no manual_gap entry; their gap was typed when the layout was set manually.
  const manual=multiLayout&&!!(p.manual_gap??p.manual_template);
  for(const id of ['pageGapHeading','pageGapRow','pageGapXField','pageGapYField'])el(id).hidden=false;
  el('pageGapX').disabled=cols<2||!manual;el('pageGapY').disabled=rows<2||!manual;
  if(el('pageGapManual')){
    el('pageGapManual').checked=manual;
    el('pageGapManual').disabled=!multiLayout;
    el('pageGapManual').title=multiLayout?'Calculate the gap automatically or enter it manually.':'Add another row or column to edit gaps manually.';
  }
}
// The gaps that spread labels of a fixed size evenly over the paper.
function calculatedPageGaps(p){
  return {gap_x_mm:p.columns>1?Math.max(0,(p.width_mm-p.left_mm-p.right_mm-p.columns*editing.width_mm)/(p.columns-1)):0,gap_y_mm:p.rows>1?Math.max(0,(p.height_mm-p.top_mm-p.bottom_mm-p.rows*editing.height_mm)/(p.rows-1)):0};
}
// The gap that was ticked by itself and not typed yet. It still follows the paper, the margins and the label size.
let calculatedGapKey=null;
function pageGapKey(p){return [current?.file,p?.gap_x_mm,p?.gap_y_mm].join('|');}
// Typing a number is one edit, however many digits it has: '1' can be the beginning of '10'. The layout before the first digit is kept.
// Every digit starts from it again, and a number that is refused goes back to it.
let layoutEdit=null;
function layoutState(){return {page:editing.page&&{...editing.page},width_mm:editing.width_mm,height_mm:editing.height_mm,gapKey:calculatedGapKey};}
function setLayoutState(state){editing.page=state.page&&{...state.page};editing.width_mm=state.width_mm;editing.height_mm=state.height_mm;calculatedGapKey=state.gapKey;}
function beginLayoutEdit(id){
  if(!editing||document.activeElement!==el(id))layoutEdit=null;
  else if(layoutEdit?.id!==id||layoutEdit.ended||layoutEdit.file!==current?.file)layoutEdit={id,file:current?.file,start:layoutState()};
}
function restartLayoutEdit(id){
  if(!editing||layoutEdit?.id!==id||layoutEdit.file!==current?.file)return;
  const text=el(id).value;setLayoutState(layoutEdit.start);refreshPageSetup();
  for(const [field,key] of [['edW','width_mm'],['edH','height_mm']])el(field).value=formatPageMarginInput(editing[key],(settings&&settings.unit)||'mm',editing.dpi);
  if(el(id).value!==text)el(id).value=text;
}
// The whole label was opened, undone, restored or cancelled: the gap it has now was not calculated here, and no half typed number belongs to it.
function layoutReplaced(){calculatedGapKey=null;layoutEdit=null;}
// Q-Label behaviour: another number of rows or columns ticks "Set Manually", so the gap can be typed at once.
// A gap that nobody has typed is still the calculated one: it follows the new number, so the labels stay spread over the paper.
function pageCountEdited(id){
  const key={pageRows:'rows',pageCols:'columns'}[id],p=editing.page||{},count=key&&Math.max(1,Math.min(100,Math.floor(Number(el(id).value)||1)));
  if(!key||count===Math.max(1,Number(p[key])||1))return false;
  if(p.manual_template!==false&&el('pageGapManual').checked){
    const [gap,other]=key==='columns'?['gap_x_mm','gap_y_mm']:['gap_y_mm','gap_x_mm'],known=p[key]>1?gap:other;
    if(Math.abs(p[known]-calculatedPageGaps(p)[known])<.01){
      const calculated=pageGapKey(p)===calculatedGapKey;p[gap]=calculatedPageGaps({...p,[key]:count})[gap];if(calculated)calculatedGapKey=pageGapKey(p);
      el(key==='columns'?'pageGapX':'pageGapY').value=formatPageGapInput(p[gap],(settings&&settings.unit)||'mm',editing.dpi);
    }
  }
  return true;
}
function tickPageGapManual(){
  if(el('pageGapManual').disabled)return;
  const calculated=!el('pageGapManual').checked&&editing.page?.manual_template!==false;
  el('pageGapManual').checked=true;readPageSetup();if(calculated)calculatedGapKey=pageGapKey(editing.page);
}
// One row and one column: the label is the whole sheet, so its size always follows the paper and the page margins.
function applySingleSheetTemplate(page,{writeDom=false,unit,preserveId=null}={}){
  const sheet=window.PrintGeometry.sheetLabelSize({page});
  if(!sheet)return false;
  editing.width_mm=sheet.width_mm;editing.height_mm=sheet.height_mm;
  if(writeDom){const u=unit||(settings&&settings.unit)||'mm';if(preserveId!=='edW')el('edW').value=formatPageMarginInput(sheet.width_mm,u,editing.dpi);if(preserveId!=='edH')el('edH').value=formatPageMarginInput(sheet.height_mm,u,editing.dpi);}
  return true;
}
window.applySingleSheetTemplate=applySingleSheetTemplate;
function syncTemplateSizeFields(p){
  const locked=!p.manual_template;
  el('edW').readOnly=false;el('edH').readOnly=false;el('edW').disabled=locked;el('edH').disabled=locked;
  el('edW').title=el('edH').title='';
}
// The label size was edited in a single sheet. The paper never moves: the label stays centred and the margins take the rest
// (Right follows Left and Bottom follows Top), so the label still fills the sheet inside its margins and keeps the typed size.
// Returns the problem text when the label is larger than the paper, so the edit is refused instead of snapping back.
function applySingleSheetPaper(){
  const page=editing.page;
  if(!page?.enabled||page.manual_template===false||!window.PrintGeometry.sheetLabelSize({page}))return '';
  const next={...page};
  for(const [size,first,second] of [['width_mm','left_mm','right_mm'],['height_mm','top_mm','bottom_mm']]){
    const paper=Number(page[size]),label=Number(editing[size]);
    if(!(paper>0&&label>0)||Math.abs(paper-(Number(page[first])||0)-(Number(page[second])||0)-label)<.001)continue;
    if(label>paper+.001)return 'The label is larger than the paper. The paper size is not changed, so reduce the label size.';
    next[first]=next[second]=(paper-label)/2;
  }
  editing.page=next;
  const unit=(settings&&settings.unit)||'mm';
  for(const [id,key] of [['pageLeft','left_mm'],['pageRight','right_mm'],['pageTop','top_mm'],['pageBottom','bottom_mm']])if(el(id)&&next[key]!==page[key])el(id).value=formatPageMarginInput(next[key],unit,editing.dpi);
  return '';
}
window.applySingleSheetPaper=applySingleSheetPaper;
// True while a Width/Height edit of the label is being read back, so the margins follow it before the page fields are read.
let templateSizeEditing=false;
// Set while that edit is read back when the label cannot fit the paper; the Width/Height listener refuses the edit with it.
let templateSizeProblem='';
// The layout (margins, gaps, label size) must fit the paper. Returns the problem text, or '' when it fits.
function pageLayoutProblem(page=editing?.page,labelW=editing?.width_mm,labelH=editing?.height_mm){
  if(!page?.enabled)return '';
  const cols=Math.max(1,Number(page.columns)||1),rows=Math.max(1,Number(page.rows)||1),num=v=>Number(v)||0;
  const usedW=num(page.left_mm)+num(page.right_mm)+(cols-1)*num(page.gap_x_mm),usedH=num(page.top_mm)+num(page.bottom_mm)+(rows-1)*num(page.gap_y_mm);
  if(usedW>=num(page.width_mm)-.001||usedH>=num(page.height_mm)-.001)return 'Margins and gaps are larger than the paper and leave no printable label area. Reduce the margin or gap without changing the paper size.';
  if(page.manual_template!==false&&(usedW+cols*num(labelW)>num(page.width_mm)+.001||usedH+rows*num(labelH)>num(page.height_mm)+.001))return 'The label size and margins do not fit on the paper. The paper size is not changed, so reduce the label size or margins.';
  return '';
}
function rejectLayoutEdit(snapshot,message){
  setLayoutState(snapshot);
  measurementUnitChanging=true;try{refreshPageSetup();}finally{measurementUnitChanging=false;}
  for(const id of ['edW','edH'])if(el(id))el(id).value=formatPageMarginInput(id==='edW'?editing.width_mm:editing.height_mm,(settings&&settings.unit)||'mm',editing.dpi);
  setEditorStatus('err',message);void window.alertAction?.({title:'Does not fit the paper',message});
}
let measurementUnitChanging=false; // true while the unit selector rewrites page fields; read by pageSetupFocusedFieldId
function refreshPageSetup() {
  const p=editing.page || {};el('pageEnabled').checked=!!p.enabled; const pageUnit=(settings&&settings.unit)||'mm';
  el('pageTemplateManual').checked=p.manual_template!==false;
  const rows=Math.max(1,Number(p.rows)||1),cols=Math.max(1,Number(p.columns)||1);
  refreshPageGapControls(p);
  syncTemplateSizeFields(p);
  const preserveId=pageSetupFocusedFieldId();
  for(const [id,key] of Object.entries(pageFields)){if(id===preserveId)continue;el(id).step='any';el(id).value=formatPageMarginInput(p[key] ?? (key==='width_mm'?editing.width_mm:key==='height_mm'?editing.height_mm:0), pageUnit, editing.dpi);}
  for(const id of ['pageGapX','pageGapY']){if(id===preserveId)continue;el(id).step='any';el(id).value=formatPageGapInput(p[pageFields[id]]??0,pageUnit,editing.dpi);}
  const marginDefault=key=>p[key]??((key==='left_mm'||key==='right_mm')&&p.left_mm===undefined&&p.right_mm===undefined?1.27:0);
  const mirrorMargins=p.manual_template===false;
  for(const id of ['pageTop','pageBottom','pageLeft','pageRight']){el(id).step='any';if(id===preserveId)continue;el(id).value=formatPageMarginInput(marginDefault(pageFields[id]),pageUnit,editing.dpi);}
  el('pageRight').disabled=mirrorMargins;el('pageBottom').disabled=mirrorMargins;
  if(preserveId!=='pageRows')el('pageRows').value=p.rows || 1;
  if(preserveId!=='pageCols')el('pageCols').value=p.columns || 1;
  if(p.enabled&&!p.manual_template){const w=(Number(p.width_mm)-Number(p.left_mm||0)-Number(p.right_mm||0)-(cols-1)*Number(p.gap_x_mm||0))/cols,h=(Number(p.height_mm)-Number(p.top_mm||0)-Number(p.bottom_mm||0)-(rows-1)*Number(p.gap_y_mm||0))/rows;if(w>0&&h>0){editing.width_mm=w;editing.height_mm=h;if(preserveId!=='edW')el('edW').value=formatPageMarginInput(w,pageUnit,editing.dpi);if(preserveId!=='edH')el('edH').value=formatPageMarginInput(h,pageUnit,editing.dpi);}}
}
function readPageSetup(options={}) {
  const writeDom=options.writeDom!==false;
  const preserveId=writeDom?(options.preserveFieldId??pageSetupFocusedFieldId()):null;
  const unit=(settings&&settings.unit)||'mm';
  const p={...editing.page,enabled:el('pageEnabled').checked,unit,manual_template:el('pageTemplateManual').checked,manual_gap:!el('pageGapManual')?.disabled&&!!el('pageGapManual')?.checked,rows:Math.max(1,Math.min(100,Math.floor(Number(el('pageRows').value)||1))),columns:Math.max(1,Math.min(100,Math.floor(Number(el('pageCols').value)||1)))};

  for(const [id,key] of Object.entries(pageFields)) p[key]=readPageFieldMm(id,key,unit);
  if(!p.manual_template){
    const switched=editing.page?.manual_template!==false;
    if(switched||p.left_mm!==editing.page?.left_mm)p.right_mm=p.left_mm;
    if(switched||p.top_mm!==editing.page?.top_mm)p.bottom_mm=p.top_mm;
    if(writeDom){if(preserveId!=='pageRight')el('pageRight').value=formatPageMarginInput(p.right_mm,unit,editing.dpi);if(preserveId!=='pageBottom')el('pageBottom').value=formatPageMarginInput(p.bottom_mm,unit,editing.dpi);}
  }
  el('pageRight').disabled=el('pageBottom').disabled=!p.manual_template;
  const calculatedGap=p.enabled&&p.manual_template&&p.manual_gap&&pageGapKey(p)===calculatedGapKey;
  if(calculatedGap){Object.assign(p,calculatedPageGaps(p));if(writeDom)for(const [id,key] of [['pageGapX','gap_x_mm'],['pageGapY','gap_y_mm']])el(id).value=formatPageGapInput(p[key],unit,editing.dpi);}
  // With one column (or one row) there is nothing to separate, so that gap follows the other one,
  // the same way Right and Bottom follow Left and Top.
  if(p.manual_gap){
    const followX=p.columns<2&&(p.rows>=2||preserveId==='pageGapY'),followY=p.rows<2&&(p.columns>=2||preserveId==='pageGapX');
    if(followX){p.gap_x_mm=p.gap_y_mm;if(writeDom&&preserveId!=='pageGapX')el('pageGapX').value=formatPageGapInput(p.gap_x_mm,unit,editing.dpi);}
    else if(followY){p.gap_y_mm=p.gap_x_mm;if(writeDom&&preserveId!=='pageGapY')el('pageGapY').value=formatPageGapInput(p.gap_y_mm,unit,editing.dpi);}
  }
  const sizeBeforeLayout={width_mm:editing.width_mm,height_mm:editing.height_mm};
  if(p.enabled)applySingleSheetTemplate(p,{writeDom,unit,preserveId});
  // Without a separate paper size the paper is the label: editing it resizes the label. A catalog stock keeps its own label size.
  else if(options.paperEdited&&!(Number(editing.stock?.paper_width_mm)>0||Number(editing.stock?.paper_height_mm)>0)){
    const [key,field]=options.paperEdited==='pageW'?['width_mm','edW']:['height_mm','edH'];
    if(p[key]>0){editing[key]=p[key];if(writeDom)el(field).value=formatPageMarginInput(p[key],unit,editing.dpi);}
  }
  if(p.enabled&&p.manual_template&&!p.manual_gap){Object.assign(p,calculatedPageGaps(p));if(writeDom){if(preserveId!=='pageGapX')el('pageGapX').value=formatPageGapInput(p.gap_x_mm,unit,editing.dpi);if(preserveId!=='pageGapY')el('pageGapY').value=formatPageGapInput(p.gap_y_mm,unit,editing.dpi);}}
  if(p.enabled&&(p.width_mm-p.left_mm-p.right_mm-(p.columns-1)*p.gap_x_mm<=0||p.height_mm-p.top_mm-p.bottom_mm-(p.rows-1)*p.gap_y_mm<=0)){
    const manualGap=!el('pageGapManual')?.disabled&&!!el('pageGapManual')?.checked;
    if(manualGap!==!!editing.page?.manual_gap){editing.page={...editing.page,manual_gap:manualGap};}
    if(writeDom){
      refreshPageGapControls({...editing.page,manual_gap:manualGap,rows:p.rows,columns:p.columns});
      // The label keeps its gap, so the fields must not go on showing the 0 that was calculated for the refused size.
      if(calculatedGap)for(const id of ['pageGapX','pageGapY'])el(id).value=formatPageGapInput(editing.page[pageFields[id]],unit,editing.dpi);
    }
    editing.width_mm=sizeBeforeLayout.width_mm;editing.height_mm=sizeBeforeLayout.height_mm;
    if(writeDom){if(preserveId!=='edW')el('edW').value=formatPageMarginInput(editing.width_mm,unit,editing.dpi);if(preserveId!=='edH')el('edH').value=formatPageMarginInput(editing.height_mm,unit,editing.dpi);}
    setEditorStatus('err','Margins and gaps leave no printable label area.');
    return false;
  }
  editing.page=p;
  if(writeDom){
    calculatedGapKey=calculatedGap?pageGapKey(p):null;refreshPageGapControls(p);syncTemplateSizeFields(p);
    if(p.enabled&&!p.manual_template){
      const w=(p.width_mm-p.left_mm-p.right_mm-(p.columns-1)*p.gap_x_mm)/p.columns;
      const h=(p.height_mm-p.top_mm-p.bottom_mm-(p.rows-1)*p.gap_y_mm)/p.rows;
      if(w>0&&h>0){editing.width_mm=w;editing.height_mm=h;if(preserveId!=='edW')el('edW').value=formatPageMarginInput(w,unit,editing.dpi);if(preserveId!=='edH')el('edH').value=formatPageMarginInput(h,unit,editing.dpi);}
    }
  }
}
window.readPageSetup=readPageSetup;

function commitLayoutCountsWithUsableGaps(){
  const unit=(settings&&settings.unit)||'mm',rows=Math.max(1,Math.min(100,Math.floor(Number(el('pageRows').value)||1))),columns=Math.max(1,Math.min(100,Math.floor(Number(el('pageCols').value)||1)));
  const p={...editing.page,enabled:el('pageEnabled').checked,unit,manual_template:el('pageTemplateManual').checked,manual_gap:!el('pageGapManual')?.disabled&&!!el('pageGapManual')?.checked,rows,columns};
  for(const [id,key]of Object.entries(pageFields))if(key!=='gap_x_mm'&&key!=='gap_y_mm')p[key]=readPageFieldMm(id,key,unit);
  p.gap_x_mm=Math.max(0,Number(editing.page?.gap_x_mm)||0);p.gap_y_mm=Math.max(0,Number(editing.page?.gap_y_mm)||0);
  const printableWidth=p.width_mm-p.left_mm-p.right_mm,printableHeight=p.height_mm-p.top_mm-p.bottom_mm;
  if(!(printableWidth>0&&printableHeight>0))return false;
  if(columns>1&&printableWidth-(columns-1)*p.gap_x_mm<=0)p.gap_x_mm=0;
  if(rows>1&&printableHeight-(rows-1)*p.gap_y_mm<=0)p.gap_y_mm=0;
  editing.page=p;refreshPageGapControls(p);syncTemplateSizeFields(p);
  if(!p.manual_template){const width=(printableWidth-(columns-1)*p.gap_x_mm)/columns,height=(printableHeight-(rows-1)*p.gap_y_mm)/rows;if(width>0&&height>0){editing.width_mm=width;editing.height_mm=height;el('edW').value=formatPageMarginInput(width,unit,editing.dpi);el('edH').value=formatPageMarginInput(height,unit,editing.dpi);}}
  if(p.enabled)applySingleSheetTemplate(p,{writeDom:true,unit});
  return true;
}

function refreshEditorUI() {
  editing = window.PrintGeometry.normalizeTemplate(editing, getConnection());
  ensureCornerRadiusDesignReference();
  window.ObjectNames?.normalizeDefaults(editing.elements);
  refreshPageSetup();
  el('printBackground').checked = !!editing.print_background;
  el('backgroundOpacity').value = Math.round((editing.background?.opacity || 0.5) * 100);
  // With no background uploaded there is nothing to manage: hide Remove, Print and Opacity.
  for(const id of ['clearBackgroundBtn','printBackground','backgroundOpacity']){const node=el(id),target=id==='backgroundOpacity'||id==='printBackground'?node.closest('label'):node;if(target)target.style.display=editing.background?'':'none';}
  el('edDesc').value = editing.description || '';
  editing.unit = (settings && settings.unit) || 'mm';
  el('edDpi').value = String(editing.dpi || 203); el('edTear').value = editing.tear_off ?? 0;
  el('edDpi').disabled = !!(getConnection().type === 'printer' && window.PrintGeometry.printerDpi(getConnection().printer));
  el('edW').value = formatPageMarginInput(editing.width_mm, editing.unit, editing.dpi);
  el('edH').value = formatPageMarginInput(editing.height_mm, editing.unit, editing.dpi);
  el('stockName').value = editing.stock?.name || '';
  el('stockType').value = editing.stock?.type || ({ N: 'continuous', M: 'black-mark' }[editing.media_tracking] || 'die-cut');
  for (const id of ['stockLeft', 'stockRight']) if (el(id)) el(id).step = 'any';
  el('stockLeft').value = mmToUnit(editing.stock?.liner_left_mm ?? 1.27, editing.unit, editing.dpi);
  el('stockRight').value = mmToUnit(editing.stock?.liner_right_mm ?? 1.27, editing.unit, editing.dpi);
  editing.language = 'zpl';
  updateMeasureLabels();
  renderEditorElements();   renderFieldMeta();
  lastValueNames = '';
  renderEditorValues();
  updateEditorPreview();
}
function migrateDatabaseFieldAliases(template) {
  if(template.database_connections?.length)return false;
  const fields=template.database_connection?.fields||{},sources=template.data_sources||{};
  const imported=Object.entries(fields).filter(([name])=>sources[name]?.category==='Database Fields');
  if(!imported.length)return false;
  const importedNames=new Set(imported.map(([name])=>name)),used=new Set([...Object.keys(sources),...Object.values(template.sourceDefinitions||{}).map(source=>source.name)].filter(name=>!importedNames.has(name))),renames={};
  for(const [oldName,column] of imported){
    const base=String(column||'').normalize('NFKC').replace(/[^A-Za-z0-9_.-]/g,'_').replace(/^[^A-Za-z]+/,'field_');
    if(!base)continue;let name=base,suffix=2;while(used.has(name))name=`${base}_${suffix++}`;used.add(name);if(name!==oldName)renames[oldName]=name;
  }
  if(!Object.keys(renames).length)return false;
  window.SourceModel.renameFields(template,renames);return true;
}

// Already-saved library labels retain their shared data source references.
async function encodeLibraryDecomposedBarcodes(template) {
  if (!template?.bartender_library_template?.objects_decomposed || !window.zebra?.barcodeEncode) return;
  const resolved = window.SourceResolver?.evaluateDocument?.(template);
  for (const element of template.elements || []) {
    const spec = element.barcode_spec;
    const bcid = spec?.bcid || (element.type === 'datamatrix' ? 'datamatrix' : '');
    if (!bcid) continue;
    const text = String(resolved?.objects?.[element.id]?.text ?? spec?.text ?? element.text ?? '');
    if (!text) continue;
    const result = await window.zebra.barcodeEncode({ ...spec, bcid, text, show_text: false });
    if (!result?.ok || !result.bitmap_hex) continue;
    element.barcode_spec ??= { bcid, show_text: false };
    element.barcode_bars = { bitmap_width: result.bitmap_width, bitmap_height: result.bitmap_height, bitmap_hex: result.bitmap_hex };
  }
}

function syncWindowDocumentTitle() {
  const vd = window.VersionDisplay;
  if (!vd) return;
  let name = '';
  if (editing?.name) name = String(editing.name).trim();
  else if (current?.name) name = String(current.name).trim();
  else if (current?.file) name = String(current.file).replace(/\.(json|qlabel)$/i, '');
  const title = vd.documentWindowTitle(name);
  if (title) {
    document.title = title;
    window.zebra.setWindowTitle?.(title);
  } else if (window.appDisplayVersion) {
    vd.apply(String(window.appDisplayVersion).replace(/^v/i, ''));
    window.zebra.setWindowTitle?.(document.title);
  }
}

let labelDocumentOpenBusy = false;
// Preload exposes __QLABEL_OPENING_DOCUMENT__ as read-only; track launch state here.
let labelDocumentLaunchActive = window.__QLABEL_OPENING_DOCUMENT__ === true;
let resolveWorkspaceBootstrap;
const workspaceBootstrapPromise = new Promise(resolve => { resolveWorkspaceBootstrap = resolve; });
let labelDocumentLaunchSuppressUntil = labelDocumentLaunchActive ? Date.now() + 1500 : 0;

function syncLabelDocumentLaunchSuppress() {
  return labelDocumentLaunchActive
    || labelDocumentOpenBusy
    || Date.now() < labelDocumentLaunchSuppressUntil;
}

function clearDocumentFileLaunchPresentation() {
  document.documentElement.classList.remove('qlabel-open-document', 'qlabel-editor-from-file');
}

function finishLabelDocumentLaunch() {
  labelDocumentOpenBusy = false;
  labelDocumentLaunchActive = false;
  labelDocumentLaunchSuppressUntil = Date.now() + 1500;
  document.documentElement.classList.remove('qlabel-open-document');
  if (current?.file) document.documentElement.classList.add('qlabel-editor-from-file');
  dismissNewLabelWizard();
  syncLabelDocumentLaunchSuppress();
}

function isOpeningDocumentFromFile() {
  return labelDocumentLaunchActive
    || labelDocumentOpenBusy
    || document.documentElement.classList.contains('qlabel-open-document');
}

function shouldSuppressNewLabelWizard() {
  return syncLabelDocumentLaunchSuppress();
}

function dismissNewLabelWizard() {
  const dialog = document.getElementById('newLabelWizard');
  if (dialog?.open) dialog.close();
}

window.dismissNewLabelWizard = dismissNewLabelWizard;
window.shouldSuppressNewLabelWizard = shouldSuppressNewLabelWizard;
syncLabelDocumentLaunchSuppress();

let sharedPreloadedDocumentPromise = null;
function ensurePreloadedDocumentLoading() {
  if (sharedPreloadedDocumentPromise || !labelDocumentLaunchActive) return sharedPreloadedDocumentPromise;
  if (window.__QLABEL_PRELOADED_DOCUMENT_PROMISE__) {
    sharedPreloadedDocumentPromise = window.__QLABEL_PRELOADED_DOCUMENT_PROMISE__;
    return sharedPreloadedDocumentPromise;
  }
  sharedPreloadedDocumentPromise = window.zebra.getLaunchLabelPath?.().catch(() => null).then(async (path) => {
    if (!path) return null;
    const absPath = String(path).trim();
    const file = absPath.split(/[/\\]/).pop();
    if (!file) return null;
    try {
      const json = await window.zebra.loadTemplateFromPath?.(absPath)
        || await window.zebra.loadTemplateRaw(file);
      return { path: absPath, file, json };
    } catch (error) {
      return { path: absPath, file, error };
    }
  });
  return sharedPreloadedDocumentPromise;
}
if (labelDocumentLaunchActive) ensurePreloadedDocumentLoading();

function ensureTemplateEntryForDocumentSync(absPath, loadedJson = null) {
  if (!loadedJson || typeof loadedJson !== 'object') return;
  const file = String(absPath || '').split(/[/\\]/).pop();
  if (!file || findTemplateByFile(file)) return;
  templates.push({
    file,
    path: absPath,
    editable: true,
    name: loadedJson.name || file.replace(/\.(json|qlabel)$/i, ''),
    description: loadedJson.description || '',
    dpi: loadedJson.dpi || 203,
    width_mm: loadedJson.width_mm,
    height_mm: loadedJson.height_mm,
    fields: [],
    elements: [],
  });
}

async function ensureTemplateEntryForDocumentPath(absPath, loadedJson = null) {
  const file = String(absPath || '').split(/[/\\]/).pop();
  if (!file || findTemplateByFile(file)) return;
  if (loadedJson && typeof loadedJson === 'object') {
    templates.push({
      file,
      path: absPath,
      editable: true,
      name: loadedJson.name || file.replace(/\.(json|qlabel)$/i, ''),
      description: loadedJson.description || '',
      dpi: loadedJson.dpi || 203,
      width_mm: loadedJson.width_mm,
      height_mm: loadedJson.height_mm,
      fields: [],
      elements: [],
    });
    return;
  }
  const info = await window.zebra.describeLabelDocumentPath?.(absPath);
  if (info?.ok && info.file) {
    templates.push({
      file: info.file,
      path: info.path,
      editable: info.editable,
      name: info.name,
      description: info.description || '',
      dpi: info.dpi,
      width_mm: info.width_mm,
      height_mm: info.height_mm,
      fields: info.fields || [],
      elements: info.elements || [],
    });
    return;
  }
}

async function commitLoadedLabelToEditor(absPath, loaded) {
  if (!loaded || typeof loaded !== 'object') return false;
  const file = String(absPath || '').split(/[/\\]/).pop();
  if (!file) return false;
  ensureTemplateEntryForDocumentSync(absPath, loaded);
  if (!findTemplateByFile(file)) await ensureTemplateEntryForDocumentPath(absPath, loaded);
  const targetFile = findTemplateByFile(file)?.file || file;
  if (current && !isSameProjectFile(current.file, targetFile)) rememberPrintPage();
  let requested = findTemplateByFile(file);
  if (!requested) {
    requested = {
      file: targetFile,
      path: absPath,
      editable: true,
      name: loaded.name || targetFile.replace(/\.(json|qlabel)$/i, ''),
      description: loaded.description || '',
      dpi: loaded.dpi || 203,
      width_mm: loaded.width_mm,
      height_mm: loaded.height_mm,
      fields: [],
      elements: [],
    };
    templates.push(requested);
  }
  current = requested;
  applyProjectPrinter(targetFile);
  importedRows = null;
  csvRaw = null;
  rawTemplate = window.PrintGeometry.normalizeTemplate(loaded, getConnection());
  seedTemplateValues(rawTemplate, targetFile);
  editing = null;
  openEditor(rawTemplate, { deferSavedBaseline: true, deferUiRefresh: true });
  ensureEditorPreviewVisible();
  requestAnimationFrame(() => {
    ensureEditorPreviewVisible();
  });
  void Promise.resolve().then(() => {
    rememberRecentTemplate(targetFile);
    renderTemplateList();
    el('copies').value = defaultCopies || 1;
    applyPrintPage(targetFile);
    window.zebra.saveSettings({ lastTemplate: targetFile });
  });
  void Promise.resolve(window.zebra.loadEditHistory?.(targetFile)).then(savedHistory => {
    if (!isSameProjectFile(current?.file, targetFile)) return;
    restoreEditHistory(savedHistory, targetFile);
    if (!editRevisions.length) recordEditRevision(editing, 'Opened label');
  }).catch(error => console.warn('Could not load edit history:', error));
  return true;
}

let labelDocumentOpenFlight = null;

async function openLabelDocumentFromPath(labelPath, preloadedJson = null) {
  if (!labelPath) return;
  const absPath = String(labelPath).trim();
  if (labelDocumentOpenFlight?.absPath === absPath) return labelDocumentOpenFlight.promise;
  const promise = openLabelDocumentFromPathOnce(absPath, preloadedJson);
  labelDocumentOpenFlight = { absPath, promise };
  try {
    return await promise;
  } finally {
    if (labelDocumentOpenFlight?.promise === promise) labelDocumentOpenFlight = null;
  }
}

async function openLabelDocumentFromPathOnce(absPath, preloadedJson = null) {
  await workspaceBootstrapPromise;
  const file = absPath.split(/[/\\]/).pop();
  if (!file) return;
  labelDocumentOpenBusy = true;
  window.QLabelStartup?.mark('document-open-request');
  syncLabelDocumentLaunchSuppress();
  prepareDocumentFileLaunchPresentation();
  dismissNewLabelWizard();
  const requested = findTemplateByFile(file);
  const targetFile = requested?.file || file;
  if (reopenSameProjectIfActive(targetFile)) {
    finishLabelDocumentLaunch();
    return;
  }
  if (editing && !await window.prepareEditorNavigation()) {
    finishLabelDocumentLaunch();
    return;
  }
  try {
    const loaded = preloadedJson
      || await window.zebra.loadTemplateFromPath?.(absPath)
      || await window.zebra.loadTemplateRaw(file);
    window.QLabelStartup?.mark('document-data-ready');
    await ensureTemplateEntryForDocumentPath(absPath, loaded);
    const opened = loaded
      ? await commitLoadedLabelToEditor(absPath, loaded)
      : (await selectTemplate(file, false, loaded)) !== false;
    if (opened) {
      syncWindowDocumentTitle();
      ensureEditorPreviewVisible();
      requestAnimationFrame(() => ensureEditorPreviewVisible());
      await ensureQR(qrValuesOf(editing,sampleData(editing),true),()=>drawEditorCanvas(),dmValuesOf(editing,sampleData(editing),true));
      window.QLabelStartup?.mark('document-content-ready');
      await window.QLabelStartup?.afterPaint();
      window.QLabelStartup?.mark('document-painted');
      window.zebra?.documentReady?.({timings:window.QLabelStartup?.snapshot()});
    } else setEditorStatus('err', 'Could not open the selected label.');
  } catch (error) {
    setEditorStatus('err', String(error.message || error));
    window.zebra?.documentReady?.({error:String(error.message||error)});
    window.alert(`Could not open this Q-Label document.\n${absPath}\n${error.message||error}`);
  } finally {
    finishLabelDocumentLaunch();
    ensureEditorPreviewVisible();
  }
}

window.zebra?.onOpenLabelDocument?.(payload => {
  labelDocumentLaunchActive = true;
  labelDocumentLaunchSuppressUntil = Date.now() + 1500;
  syncLabelDocumentLaunchSuppress();
  void openLabelDocumentFromPath(payload?.path);
});

function syncEditorSavedBaselineFromUi() {
  if (!current?.file || !rawTemplate || !editing) return;
  readingForSave = true;
  readEditorIntoDraft();
  readingForSave = false;
  const live = normalizedEditorSnapshot(editing);
  const saved = normalizedEditorSnapshot(rawTemplate);
  if (live && saved && live === saved) {
    editorDirty = false;
    factoryEdited = false;
    autoSavePolicy.cancel();
  }
}

// Page Setup, an object gesture or an inline editor pause canvas drawing. A document that opens must not inherit
// that pause from the previous one, or the old artwork stays on screen.
function releaseCanvasDrawBlockers(){
  for(const id of ['canvasTextEditor','canvasBarcodeEditor']){document.getElementById(id)?.blur();document.getElementById(id)?.remove();}
  window.pageSetupCanvasSnapshot=null;
  const setup=document.getElementById('pageSetupDialog');if(setup?.open)setup.close();
  activeObjectGesture=false;deferredGestureDraw=false;deferredDataEditCanvasDraw=false;
}

function openEditor(raw,{markEncodedDirty=true,deferSavedBaseline=false,deferUiRefresh=false}={}) {
  dismissNewLabelWizard();
  releaseCanvasDrawBlockers();
  autoSavePolicy.cancel();editorDirty=false;
  editing = copyLabelState(raw);
  // Multi-page documents keep each page's objects in template_pages[i].design.
  // Apply the active page so the editor shows what its thumbnail and page tab show.
  if (Array.isArray(editing.template_pages) && editing.template_pages.length) {
    const pageIndex = Math.max(0, Math.min(editing.template_pages.length - 1, Number(editing.template_page_active) || 0));
    const pageDesign = editing.template_pages[pageIndex]?.design;
    if (pageDesign) {
      for (const key of ['elements', 'designs', 'design_active', 'design_side']) {
        if (pageDesign[key] !== undefined) editing[key] = JSON.parse(JSON.stringify(pageDesign[key]));
      }
    }
  }
  const migratedDatabaseFields=migrateDatabaseFieldAliases(editing);
  adoptBarcodeFields();
  databasePreviewRecord = window.databasePreviewRecord = 0;
  factoryEdited = false;
  layoutReplaced();
  const page = editing.page || {};
  const near = (a, b) => Math.abs(Number(a) - b) < 0.02;
  // Repair the known inches conversion regression from v0.09/v0.10 on the
  // user's 2.5-inch page: 0.07 in margins were persisted as 0.7 in.
  if (editing.name === 'nuovo-modello' && near(editing.width_mm, 63.5) && near(editing.height_mm, 63.5) &&
      near(page.width_mm, 63.5) && near(page.height_mm, 63.5) &&
      ['top_mm', 'bottom_mm', 'left_mm', 'right_mm'].every((key) => near(page[key], 17.78))) {
    editing.width_mm = editing.height_mm = 2.36 * 25.4;
    editing.page = { ...page, enabled: true, unit: 'in', manual_template: false,
      top_mm: 0.07 * 25.4, bottom_mm: 0.07 * 25.4, left_mm: 0.07 * 25.4, right_mm: 0.07 * 25.4,
      gap_x_mm: 0, gap_y_mm: 0 };
    editing.margin_mm = { top: 0, bottom: 0, left: 0, right: 0 };
    editing.__layoutMigratedV012 = true;
  }
  let migratedLayout = editing.__layoutMigratedV012 === true;
  delete editing.__layoutMigratedV012;
  // One row and one column: the label is the whole sheet. A template left smaller than its paper (older files, or edits made
  // before the size followed the paper) printed in a corner; fit it to the sheet and carry the artwork along with it.
  {const fitted=window.PrintGeometry.fitTemplateToSheet(editing);if(fitted){editing=fitted.template;migratedLayout=true;}}
  seedTemplateValues(editing, current && current.file);
  editorSel = null; editorSelection.clear(); undoStack = []; redoStack = []; editRevisions=[]; editHistoryFile=current?.file||null;
  el('edName').value = (current && current.file ? current.file.replace(/\.(json|qlabel)$/i, '') : editing.name) || 'nuovo-modello';
  documentSaveHint = '';
  syncEdTitleText();
  syncWindowDocumentTitle();
  const finishEditorUiRefresh=()=>{
    refreshEditorUI();
    if (migratedLayout||migratedDatabaseFields) touchEditor();
    updateUndoButtons();
    ensureEditorPreviewVisible();
  };
  if (deferUiRefresh) {
    setMode('editor');
    ensureEditorPreviewVisible();
    queueMicrotask(finishEditorUiRefresh);
  } else {
    finishEditorUiRefresh();
    setMode('editor');
    ensureEditorPreviewVisible();
  }
  if (current?.file && rawTemplate) {
    if (deferSavedBaseline) queueMicrotask(() => syncEditorSavedBaselineFromUi());
    else syncEditorSavedBaselineFromUi();
  }
}

// --- Undo / Redo dell'editor (snapshot su operazioni strutturali) ---
function restoreEditHistory(saved,file){
  editHistoryFile=file||current?.file||null;
  const restored=window.EditHistory.restoreStacks(saved);
  editRevisions=restored.revisions.slice(-MAX_EDIT_REVISIONS);
  undoStack=restored.undoStack;
  redoStack=restored.redoStack;
  updateUndoButtons();
}
function persistEditHistory(sync=false){
  if(!editHistoryFile||!window.zebra.saveEditHistory)return;
  clearTimeout(editHistoryPersistTimer);editHistoryPersistTimer=null;
  const write=()=>{
    const payload=window.EditHistory.serializeHistoryPayload(editRevisions,undoStack,redoStack,MAX_EDIT_REVISIONS);
    if(sync){const result=window.zebra.saveEditHistorySync?.(editHistoryFile,payload);if(result&&!result.ok)console.warn('Could not save edit history:',result.error);return;}
    window.zebra.saveEditHistory(editHistoryFile,payload).then(result=>{if(result&&!result.ok)console.warn('Could not save edit history:',result.error);}).catch(error=>console.warn('Could not save edit history:',error));
  };
  if(sync){write();return;}
  // Disk serialization still walks large bitmaps — never do it on the gesture frame.
  editHistoryPersistTimer=setTimeout(()=>{editHistoryPersistTimer=null;write();},activeObjectGesture?240:120);
}
function recordEditRevision(state,label='Edit',options={}){
  editRevisions=window.EditHistory.recordRevision(editRevisions,state,label,MAX_EDIT_REVISIONS,options);
  if(!options.skipPersist)persistEditHistory();
}
function pushSnapshot() {
  if (!editing) return;
  // Capture geometry with shared bitmap string refs. JSON.stringify of large
  // images on the first drag/resize frame was freezing the UI for ~1s.
  const {undoStack:nextUndo,redoStack:nextRedo,snapshot}=window.EditHistory.pushUndoSnapshot(undoStack,redoStack,editing);
  undoStack=nextUndo;redoStack=nextRedo;
  updateUndoButtons();
  // Never bookkeep revisions mid-gesture — fingerprint/persist work hitch the drag.
  if(activeObjectGesture){pendingGestureRevision=snapshot;return;}
  recordEditRevision(snapshot,'Before edit',{reuseState:true});
}
function abandonInlineCanvasEditors(){
  if(window.CanvasTextEditor?.abandon){
    window.CanvasTextEditor.abandon();
    return;
  }
  const barcode=document.getElementById('canvasBarcodeEditor');
  if(barcode?.isConnected)barcode.blur();
}
function undo() {
  if (!undoStack.length) return;
  abandonInlineCanvasEditors();
  redoStack=redoStack.concat([window.EditHistory.cloneForUndo(editing)]);
  editing = window.EditHistory.reviveUndoEntry(undoStack.pop());layoutReplaced();
  editorSel = null; editorSelection.clear(); refreshEditorUI(); updateUndoButtons();
  recordEditRevision(editing,'Undo');persistEditHistory();
  touchEditor();
}
function redo() {
  if (!redoStack.length) return;
  abandonInlineCanvasEditors();
  undoStack=undoStack.concat([window.EditHistory.cloneForUndo(editing)]);
  editing = window.EditHistory.reviveUndoEntry(redoStack.pop());layoutReplaced();
  editorSel = null; editorSelection.clear(); refreshEditorUI(); updateUndoButtons();
  recordEditRevision(editing,'Redo');persistEditHistory();
  touchEditor();
}

function openEditHistory(){
  if(!editing)return;
  let dialog=el('editHistoryDialog');
  if(!dialog){
    dialog=document.createElement('dialog');dialog.id='editHistoryDialog';dialog.className='edit-history-dialog';
    dialog.innerHTML='<header><strong>Edit History</strong><button type="button" class="history-close" aria-label="Close">×</button></header><main><nav aria-label="Label revisions"></nav><section class="history-revision-preview"><p class="history-empty">Select a revision to preview.</p></section></main><footer><span class="history-revision-time"></span><div><button type="button" class="history-restore" disabled>Restore this revision</button><button type="button" class="history-done">Done</button></div></footer>';
    document.body.append(dialog);
    const style=document.createElement('style');style.textContent='.edit-history-dialog{box-sizing:border-box;width:min(940px,94vw);height:min(680px,90vh);max-width:94vw;max-height:90vh;padding:0;border:1px solid var(--border,#cbd5e1);border-radius:10px;background:var(--card,#fff);color:var(--text,#1f2937);font:13px Segoe UI,sans-serif}.edit-history-dialog::backdrop{background:#0f172a88;backdrop-filter:blur(2px)}.edit-history-dialog>header,.edit-history-dialog>footer{box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;border-bottom:1px solid var(--border,#d4dbe5)}.edit-history-dialog>header strong{font-size:16px}.edit-history-dialog>header .history-close{display:none}.edit-history-dialog>main{display:grid;grid-template-columns:minmax(210px,280px) minmax(0,1fr);min-height:0;height:calc(100% - 112px)}.edit-history-dialog nav{min-height:0;overflow:auto;border-right:1px solid var(--border,#d4dbe5);padding:8px}.edit-history-dialog nav button{display:block;width:100%;padding:9px 10px;margin:0 0 4px;border:1px solid transparent;border-radius:6px;background:transparent;color:inherit;text-align:left;cursor:pointer}.edit-history-dialog nav button:hover{background:#f1f5f9}.edit-history-dialog nav button[aria-current=true]{background:#e8f8ec;border-color:#a5b4fc}.edit-history-dialog nav small{display:block;margin-top:3px;color:var(--muted,#667085);font-size:11px}.history-revision-preview{min-width:0;min-height:0;overflow:auto;display:flex;align-items:center;justify-content:center;padding:20px;background:#d1d5db}.history-revision-preview svg{display:block;max-width:100%;max-height:100%;width:auto;height:auto;background:white;box-shadow:0 2px 10px #0003}.history-revision-preview .history-empty{color:#667085}.edit-history-dialog>footer{height:56px;border-top:1px solid var(--border,#d4dbe5);border-bottom:0}.edit-history-dialog>footer>div{display:flex;gap:8px}.edit-history-dialog>footer button{padding:7px 12px;border:1px solid var(--border,#cbd5e1);border-radius:5px;background:var(--card,#fff);color:inherit;cursor:pointer}.edit-history-dialog>footer .history-restore{background:#16a34a;border-color:#16a34a;color:white}.edit-history-dialog>footer .history-restore:disabled{opacity:.45;cursor:default}.edit-history-dialog .history-revision-time{color:var(--muted,#667085);font-size:12px}@media(max-width:620px){.edit-history-dialog>main{grid-template-columns:150px minmax(0,1fr)}.history-revision-preview{padding:8px}}';document.head.append(style);
    dialog.querySelector('.history-close').onclick=()=>dialog.close();dialog.querySelector('.history-done').onclick=()=>dialog.close();
  }
  const list=dialog.querySelector('nav'),preview=dialog.querySelector('.history-revision-preview'),restore=dialog.querySelector('.history-restore'),stamp=dialog.querySelector('.history-revision-time');
  const revisions=editRevisions.slice();const currentSnapshot=copyLabelState(editing);if(!revisions.length||!window.DatabaseImport.connections.storage.equal(revisions.at(-1).state,currentSnapshot))revisions.push({id:'current-preview',time:new Date().toISOString(),label:'Current state',state:currentSnapshot,ephemeral:true});
  list.replaceChildren();let selected=-1;
  const selectRevision=index=>{selected=index;[...list.children].forEach((button,i)=>button.setAttribute('aria-current',String(i===index)));const revision=revisions[index];if(!revision)return;stamp.textContent=new Date(revision.time).toLocaleString();restore.disabled=!!revision.ephemeral||window.DatabaseImport.connections.storage.equal(revision.state,editing);try{const state=revision.state,svg=window.LabelPreview.renderPreviewSVG(state,sampleData(state),null,qrCache,{paperPage:!!state.page?.enabled,designSheet:true});preview.innerHTML=svg;preview.querySelector('svg')?.setAttribute('aria-label',`Preview of revision ${index+1}`);}catch(error){preview.innerHTML='';const message=document.createElement('p');message.className='history-empty';message.textContent='This revision preview could not be rendered.';preview.append(message);console.warn('Could not render edit history preview:',error);}};
  revisions.forEach((revision,index)=>{const button=document.createElement('button');button.type='button';button.dataset.revision=String(index);const title=document.createElement('span');title.textContent=`${index+1}. ${revision.label||'Edit'}`;const date=document.createElement('small');date.textContent=new Date(revision.time).toLocaleString();button.append(title,date);button.onclick=()=>selectRevision(index);list.append(button);});
  restore.onclick=()=>{const revision=revisions[selected];if(!revision||revision.ephemeral)return;pushSnapshot();editing=copyLabelState(revision.state);layoutReplaced();editorSel=null;editorSelection.clear();el('edName').value=editing.name||current?.name||'';refreshEditorUI();renderEditorElements();drawEditorCanvas();recordEditRevision(editing,'Restored revision');updateUndoButtons();dialog.close();touchEditor();setEditorStatus('ok','Revision restored.');};
  if(revisions.length){selectRevision(revisions.length-1);if(!dialog.open)dialog.showModal();}else{preview.innerHTML='<p class="history-empty">No edit history yet. Changes will appear here as you edit this label.</p>';stamp.textContent='';restore.disabled=true;if(!dialog.open)dialog.showModal();}
}
window.openEditHistory=openEditHistory;

function freshGroupIds(elements){const ids=new Map();for(const element of elements||[]){if(!element?.group_id)continue;if(!ids.has(element.group_id))ids.set(element.group_id,`group-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,9)}`);element.group_id=ids.get(element.group_id);}return elements;}
function groupSelectedElements(ungroup=false){if(!editing)return false;const indices=[...new Set(editorSelection.size?[...editorSelection]:[editorSel])].filter(i=>Number.isInteger(i)&&editing.elements?.[i]);if(indices.some(i=>editing.elements[i].locked)||(ungroup? !indices.some(i=>editing.elements[i].group_id):indices.length<2))return false;readEditorIntoDraft();pushSnapshot();if(ungroup)indices.forEach(i=>delete editing.elements[i].group_id);else{const id=`group-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,9)}`;indices.forEach(i=>editing.elements[i].group_id=id);}editorSelection=new Set(indices);editorSel=indices.at(-1);renderEditorElements();drawEditorCanvas();touchEditor();updateUndoButtons();return true;}
window.groupSelectedElements=groupSelectedElements;

function resolveEditorObjectIndices() {
  if (!editing?.elements?.length) return [];
  const fromSelection = [...editorSelection].filter(index => Number.isInteger(index) && index >= 0 && editing.elements[index]);
  if (fromSelection.length) return fromSelection;
  if (Number.isInteger(editorSel) && editorSel >= 0 && editing.elements[editorSel]) return [editorSel];
  return [];
}
window.resolveEditorObjectIndices = resolveEditorObjectIndices;

function duplicateSelectedElement() {
  if (!editing) return false;
  const indices=[...new Set(resolveEditorObjectIndices())]
    .filter(index=>Number.isInteger(index)&&index>=0&&editing.elements?.[index]).sort((a,b)=>a-b);
  if(!indices.length)return false;
  readEditorIntoDraft();
  const copies=freshGroupIds(indices.map(index=>JSON.parse(JSON.stringify(editing.elements[index]))));
  pushSnapshot();
  if(editing.dataSourceSchemaVersion===1)window.SourceModel.cloneObjectSources(editing,copies);
  for(const copy of copies){copy.x_mm=(Number(copy.x_mm)||0)+1;copy.y_mm=(Number(copy.y_mm)||0)+1;}
  window.ObjectNames?.assignMany(copies,editing.elements);
  const insertion=indices.at(-1)+1;
  editing.elements.splice(insertion,0,...copies);copies.forEach(noteRecentObjectUsage);
  editorSelection=new Set(copies.map((_,offset)=>insertion+offset));
  editorSel=insertion+copies.length-1;
  refreshEditorUI();
  updateUndoButtons();
  touchEditor();
  return true;
}

function selectAllEditorElements() {
  if (!editing?.elements?.length) return false;
  editorSelection = new Set(editing.elements.map((_, index) => index));
  editorSel = editing.elements.length - 1;
  refreshEditorSelectionPresentation();
  return true;
}
function resolveSingleSelectedTextIndex() {
  if (!editing?.elements?.length) return -1;
  const indices = [...editorSelection].filter((i) => Number.isInteger(i) && i >= 0 && editing.elements[i]?.type === 'text');
  if (indices.length === 1) return indices[0];
  if (!editorSelection.size && Number.isInteger(editorSel) && editorSel >= 0 && editing.elements[editorSel]?.type === 'text') return editorSel;
  return -1;
}
function resolveCtrlATextEditIndex() {
  const single = resolveSingleSelectedTextIndex();
  if (single >= 0) return single;
  if (!editing?.elements?.length || !editorSelection.size) return -1;
  const selected = [...editorSelection].filter((i) => Number.isInteger(i) && i >= 0);
  if (!selected.length || !selected.every((i) => editing.elements[i]?.type === 'text')) return -1;
  if (Number.isInteger(editorSel) && editorSel >= 0 && editorSelection.has(editorSel)) return editorSel;
  return selected[0];
}
function selectAllCanvasTextEditor() {
  const canvasEditor = document.getElementById('canvasTextEditor');
  if (!canvasEditor?.isConnected) return false;
  canvasEditor.focus({ preventScroll: true });
  canvasEditor.select();
  window.CanvasTextEditor?.refresh?.();
  return true;
}
function copySelectedElement(cut = false) {
  if (!editing) return false;
  const indices=resolveEditorObjectIndices().filter(i=>!cut||!editing.elements[i].locked);
  if(!indices.length)return false;
  readEditorIntoDraft();
  elementClipboard = indices.map(i=>JSON.parse(JSON.stringify(editing.elements[i])));
  elementClipboardSources=editing.dataSourceSchemaVersion===1?structuredClone({sourceDocumentId:editing.sourceDocumentId,sourceDefinitions:editing.sourceDefinitions}):null;
  try{window.zebra?.writeCopiedObjects?.(JSON.stringify({elements:elementClipboard,sources:elementClipboardSources}));}catch(_){}
  document.dispatchEvent(new Event('editor-clipboard-change'));
  if (cut) {
    pushSnapshot();
    const removed=new Set(indices);editing.elements=editing.elements.filter((_,i)=>!removed.has(i));
    window.ObjectNames?.compactSequential(editing.elements);
    editorSel = null;
    editorSelection.clear();
    refreshEditorUI();
    updateUndoButtons();
    touchEditor();
  }
  return true;
}

// Takes the objects copied from any project or window (system clipboard) when there are any; otherwise this window's own copy.
function loadCopiedObjects() {
  try{
    const json=window.zebra?.readCopiedObjects?.();if(!json)return;
    const payload=JSON.parse(json);if(Array.isArray(payload?.elements)&&payload.elements.length){elementClipboard=payload.elements;elementClipboardSources=payload.sources||null;}
  }catch(_){}
}
function pasteElement(point=null) {
  loadCopiedObjects();
  if (!editing || !elementClipboard) return false;
  const paper=designPaperBounds(),requested=point||lastPastePointMm;
  const target=requested&&requested.x>=paper.x&&requested.x<=paper.x+paper.width&&requested.y>=paper.y&&requested.y<=paper.y+paper.height
    ?requested:{x:paper.x+paper.width/2,y:paper.y+paper.height/2};
  readEditorIntoDraft();
  const copies=freshGroupIds((Array.isArray(elementClipboard)?elementClipboard:[elementClipboard]).map(source=>JSON.parse(JSON.stringify(source))));
  const boxes=window.LabelPreview.computeBoxes({...editing,elements:copies},sampleData(editing));
  const left=Math.min(...boxes.map(box=>box.x)),top=Math.min(...boxes.map(box=>box.y)),right=Math.max(...boxes.map(box=>box.x+box.w)),bottom=Math.max(...boxes.map(box=>box.y+box.h));
  const aimX=editorGrid.snap?snapVal(target.x):target.x,aimY=editorGrid.snap?snapVal(target.y):target.y;
  const dx=Math.max(paper.x-left,Math.min(paper.x+paper.width-right,aimX-(left+right)/2));
  const dy=Math.max(paper.y-top,Math.min(paper.y+paper.height-bottom,aimY-(top+bottom)/2));
  for(const copy of copies){copy.x_mm=(Number(copy.x_mm)||0)+dx;copy.y_mm=(Number(copy.y_mm)||0)+dy;}
  pushSnapshot();
  editing.elements = editing.elements || [];
  if(elementClipboardSources){
    if(editing.dataSourceSchemaVersion!==1)Object.assign(editing,window.SourceModel.migrate(editing));
    window.SourceModel.cloneObjectSources(editing,copies,{sourceDocument:elementClipboardSources});
  }
  window.ObjectNames?.assignMany(copies,editing.elements);
  const first=editing.elements.length;editing.elements.push(...copies);copies.forEach(noteRecentObjectUsage);
  editorSelection=new Set(copies.map((_,i)=>first+i));editorSel=first+copies.length-1;
  refreshEditorUI();
  updateUndoButtons();
  touchEditor();
  return true;
}

function deleteSelectedElement() {
  if (!editing) return false;
  const indices = resolveEditorObjectIndices().filter(i => !editing.elements[i].locked).sort((a,b) => b-a);
  if (!indices.length) return false;
  readEditorIntoDraft();
  pushSnapshot();
  for (const index of indices) editing.elements.splice(index, 1);
  window.ObjectNames?.compactSequential(editing.elements);
  editorSel = null;
  editorSelection.clear();
  refreshEditorUI();
  updateUndoButtons();
  touchEditor();
  return true;
}

function countTemplateTextMatches(findText, elements = editing?.elements) {
  if (!findText) return 0;
  let count = 0;
  const countIn = value => {
    if (typeof value !== 'string' || !value.includes(findText)) return;
    for (let index = 0; (index = value.indexOf(findText, index)) !== -1; index += findText.length) count += 1;
  };
  for (const item of elements || []) {
    countIn(item.text);
    countIn(item.label);
    if (item.table_model?.values) {
      for (const row of item.table_model.values) for (const cell of row) countIn(String(cell ?? ''));
    }
  }
  return count;
}

function decorateTemplateFindButton(button, label, iconPath) {
  button.type = 'button';
  button.replaceChildren();
  button.style.display = 'inline-flex';
  button.style.alignItems = 'center';
  button.style.justifyContent = 'center';
  button.style.gap = '7px';
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  icon.setAttribute('width', '16');
  icon.setAttribute('height', '16');
  icon.style.cssText = 'display:block;flex:0 0 16px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round';
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', iconPath);
  icon.append(path);
  const text = document.createElement('span');
  text.textContent = label;
  button.append(icon, text);
}

function openTemplateFindDialog({ focusReplace = false, find: initialFind = '', replace: initialReplace = '' } = {}) {
  return new Promise(resolve => {
    const previousFocus = document.activeElement;
    const dialog = document.createElement('dialog');
    dialog.className = 'template-find-dialog modern-confirm-dialog';
    dialog.setAttribute('aria-labelledby', 'templateFindTitle');
    dialog.style.cssText = 'width:min(420px,calc(100vw - 32px));padding:0;border:1px solid var(--border,#d6dbe2);border-radius:12px;background:var(--card,#fff);color:var(--text,#202124);box-shadow:0 20px 60px #0004;font:14px "Segoe UI",Arial,sans-serif;';
    dialog.innerHTML = '<div style="padding:18px 20px 12px"><h2 id="templateFindTitle" style="margin:0 0 12px;font-size:17px;font-weight:600">Find in label</h2><label style="display:block;margin:0 0 10px">Find<input data-find type="text" autocomplete="off" spellcheck="false" style="display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:8px 10px;border:1px solid var(--border,#cbd5e1);border-radius:6px"></label><label style="display:block;margin:0">Replace with<input data-replace type="text" autocomplete="off" spellcheck="false" style="display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:8px 10px;border:1px solid var(--border,#cbd5e1);border-radius:6px"></label><p data-hint style="margin:10px 0 0;font-size:12px;color:var(--muted,#667085);line-height:1.45"></p></div><footer style="display:flex;justify-content:flex-end;gap:8px;padding:12px 20px 16px;border-top:1px solid var(--border,#e4e7ec)"><button type="button" data-cancel style="padding:8px 14px;border:1px solid var(--border,#cbd5e1);border-radius:7px;background:var(--card,#fff);color:inherit;cursor:pointer"></button><button type="button" data-ok style="padding:8px 14px;border:1px solid var(--accent,#16a34a);border-radius:7px;background:var(--accent,#16a34a);color:#fff;font-weight:600;cursor:pointer"></button></footer>';
    const findField = dialog.querySelector('[data-find]');
    const replaceField = dialog.querySelector('[data-replace]');
    const hint = dialog.querySelector('[data-hint]');
    const cancelButton = dialog.querySelector('[data-cancel]');
    const okButton = dialog.querySelector('[data-ok]');
    findField.value = initialFind;
    replaceField.value = initialReplace;
    const primaryLabel = focusReplace ? 'Replace all' : 'Find';
    decorateTemplateFindButton(cancelButton, 'Cancel', 'M6 6l12 12M18 6 6 18');
    decorateTemplateFindButton(okButton, primaryLabel, focusReplace ? 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5' : 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM21 21l-4.35-4.35');
    hint.textContent = focusReplace
      ? 'Replace every match in text objects, object names, and table cells.'
      : 'Leave Replace empty to count matches only, or enter text to replace all matches.';
    const syncHint = () => {
      if (focusReplace) return;
      const query = findField.value;
      if (!query) { hint.textContent = 'Leave Replace empty to count matches only, or enter text to replace all matches.'; return; }
      const matches = countTemplateTextMatches(query);
      hint.textContent = matches
        ? `${matches} match${matches === 1 ? '' : 'es'} in the label.`
        : 'No matches found yet for this text.';
    };
    findField.addEventListener('input', syncHint);
    replaceField.addEventListener('input', syncHint);
    const finish = value => {
      dialog.close();
      dialog.remove();
      previousFocus?.focus?.({ preventScroll: true });
      resolve(value);
    };
    cancelButton.onclick = () => finish(null);
    dialog.addEventListener('cancel', event => { event.preventDefault(); finish(null); });
    okButton.onclick = () => {
      const find = findField.value;
      if (!find) { findField.focus(); return; }
      finish({ find, replace: replaceField.value, replaceAll: focusReplace || replaceField.value.length > 0 });
    };
    dialog.addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); okButton.click(); }
    });
    document.body.append(dialog);
    dialog.showModal();
    syncHint();
    (focusReplace ? replaceField : findField).focus();
    findField.select?.();
  });
}

async function replaceTemplateText({ focusReplace = false } = {}) {
  if (!editing) return;
  const values = await openTemplateFindDialog({ focusReplace });
  if (!values?.find) return;
  const find = values.find;
  const replacement = values.replace ?? '';
  const shouldReplace = values.replaceAll;
  readEditorIntoDraft();
  const replaceIn = value => (typeof value === 'string' ? value.split(find).join(replacement) : value);
  if (!shouldReplace) {
    const matches = countTemplateTextMatches(find);
    if (!matches) {
      window.alert('No matches found in template elements.');
      return;
    }
    setEditorStatus('ok', `Found ${matches} match${matches === 1 ? '' : 'es'} in the label.`);
    return;
  }
  let matchCount = 0;
  pushSnapshot();
  for (const item of editing.elements || []) {
    if (typeof item.text === 'string' && item.text.includes(find)) {
      const before = item.text.split(find).length - 1;
      item.text = replaceIn(item.text);
      matchCount += before;
    }
    if (typeof item.label === 'string' && item.label.includes(find)) {
      const before = item.label.split(find).length - 1;
      item.label = replaceIn(item.label);
      matchCount += before;
    }
    if (item.table_model?.values) {
      for (let row = 0; row < item.table_model.values.length; row += 1) {
        for (let col = 0; col < item.table_model.values[row].length; col += 1) {
          const cell = String(item.table_model.values[row][col] ?? '');
          if (!cell.includes(find)) continue;
          matchCount += cell.split(find).length - 1;
          item.table_model.values[row][col] = replaceIn(cell);
        }
      }
    }
  }
  if (!matchCount) {
    undoStack.pop();
    updateUndoButtons();
    window.alert('No matches found in template elements.');
    return;
  }
  refreshEditorUI();
  updateUndoButtons();
  touchEditor();
  setEditorStatus('ok', `Replaced ${matchCount} match${matchCount === 1 ? '' : 'es'} in the label.`);
}
function updateUndoButtons() {
  window.HistoryButtonState.updateUndoRedoButtons(
    undoStack,
    redoStack,
    el('undoBtn'),
    el('redoBtn'),
    document.querySelector('.ribbon-quick-button[aria-label="Undo (Ctrl+Z)"]'),
    document.querySelector('.ribbon-quick-button[aria-label="Redo (Ctrl+Y)"]')
  );
}

// Etichette come chiavi i18n (risolte con t() al render).
const ALIGN_OPTS = [['left', 'align.left'], ['center', 'align.center'], ['right', 'align.right']];
const ALIGNABLE = ['text', 'barcode128', 'code39', 'code93', 'ean13'];
const LINEAR_BARCODES = ['barcode128', 'code39', 'code93', 'ean13'];

// Imposta l'allineamento di un elemento dai pulsanti rapidi (con undo).
// Senza box_width_mm, centro/destra si riferiscono all'intera etichetta (x_mm = margine).
function setElementAlign(index, align) {
  readEditorIntoDraft(); pushSnapshot();
  const elem = editing.elements[index];
  if (!elem) return;
  if (align === 'left') delete elem.align; else elem.align = align;
  renderEditorElements(); drawEditorCanvas();
}
const ELEMENT_PROPS = {
  image: [['width_mm', 'p.w', 'number'], ['height_mm', 'p.h', 'number']],
  text: [['text', 'p.text', 'text', 'full'], ['height_mm', 'p.h', 'number'], ['width_mm', 'p.w', 'number'], ['font', 'p.font', 'text']],
  barcode128: [['text', 'p.data', 'text', 'full'], ['bar_height_mm', 'p.barh', 'number'], ['module_width', 'p.module', 'number'], ['show_text', 'p.showtext', 'bool']],
  code39: [['text', 'p.data', 'text', 'full'], ['bar_height_mm', 'p.barh', 'number'], ['module_width', 'p.module', 'number'], ['show_text', 'p.showtext', 'bool']],
  ean13: [['text', 'p.dataDigits', 'text', 'full'], ['bar_height_mm', 'p.barh', 'number'], ['module_width', 'p.module', 'number'], ['show_text', 'p.showtext', 'bool']],
  code93: [['text', 'p.data', 'text', 'full'], ['bar_height_mm', 'p.barh', 'number'], ['module_width', 'p.module', 'number'], ['show_text', 'p.showtext', 'bool']],
  datamatrix: [['text', 'p.data', 'text', 'full'], ['magnification', 'p.dmsize', 'number']],
  qrcode: [['text', 'p.data', 'text', 'full'], ['width_mm', 'p.w', 'number']],
  box: [['width_mm', 'p.w', 'number'], ['height_mm', 'p.h', 'number'], ['thickness_mm', 'p.thick', 'number']],
  ellipse: [['width_mm', 'p.w', 'number'], ['height_mm', 'p.h', 'number'], ['thickness_mm', 'p.thick', 'number']],
  inverse: [['width_mm', 'p.w', 'number'], ['height_mm', 'p.h', 'number']],
  line: [['width_mm', 'p.w', 'number'], ['height_mm', 'p.h', 'number'], ['thickness_mm', 'p.thick', 'number']],
};

function clearEditorObjectSelectionForDataEdit() {
  if (!editing) return;
  if (editorSel === null && editorSelection.size === 0) return;
  editorSel = null;
  editorSelection.clear();
  renderEditorElements();
  drawEditorCanvas();
}
window.clearEditorObjectSelectionForDataEdit = clearEditorObjectSelectionForDataEdit;

function refreshObjectTools() {
  const bar = document.getElementById('objectTools');
  if (!bar) return;
  bar.hidden = editorSelection.size === 0 || !!window.DataEditTool?.isActive?.();
  const movable=[...editorSelection].map(index=>editing?.elements?.[index]).filter(item=>item&&!item.locked&&item.enabled!==false);
  const canDistribute = movable.length >= 3;
  bar.querySelectorAll('[data-object-action^="align"]').forEach(button=>{
    button.disabled=!movable.length;
    const position={alignLeft:'left edge',alignCenter:'horizontal center',alignRight:'right edge',alignTop:'top edge',alignMiddle:'vertical center',alignBottom:'bottom edge'}[button.dataset.objectAction];
    if(position){button.title='Move selection to the label '+position;button.setAttribute('aria-label',button.title);}
  });
  bar.querySelectorAll('[data-object-action^="distribute"]').forEach((button) => {
    button.disabled = !canDistribute;
    const direction = button.dataset.objectAction === 'distributeHorizontal' ? 'horizontally' : 'vertically';
    button.title = canDistribute ? `Distribute ${direction}` : `Select at least 3 objects to distribute ${direction}`;
    button.setAttribute('aria-label', button.title);
  });
}
function applyObjectAlignment(action,{toPage=false}={}) {
  const selectedIndices=editorSelection.size?[...editorSelection]:Number.isInteger(editorSel)&&editorSel>=0?[editorSel]:[];
  if (!editing || !selectedIndices.length) return;
  readEditorIntoDraft();
  const boxes = window.LabelPreview.computeBoxes(editing, sampleData(editing));
  const svg=liveOverlay(),data=sampleData(editing);
  const selected = selectedIndices.filter(index=>{
    const item=editing.elements[index];
    return item&&!item.locked&&item.enabled!==false;
  }).map(i => boxes.find(b=>b.index===i)).filter(Boolean).map(box=>{
    const item=editing.elements[box.index];
    const fitted=svg&&item.type==='text'?fitTextSelectionBounds(box,item,svg,data):box;
    const shape=selectionVisualBounds(fitted,item);
    return {...box,visual:window.ObjectDistanceGuides.bounds({...fitted,...shape,rotation_deg:item.type==='line'?0:item.rotation_deg})};
  });
  if (!selected.length) return;
  if (action.startsWith('distribute') && selected.length < 3) return;
  const offsets=new Map();
  const anchor = selected.find((box) => box.index === editorSel) || selected[0];
  const setX=(b,x)=>offsets.set(b.index,{x:x-b.x,y:0});
  const setY=(b,y)=>offsets.set(b.index,{x:0,y:y-b.y});
  const visual=b=>b.visual;
  const moveToX=(b,left)=>setX(b,b.x+left-visual(b).left),moveToY=(b,top)=>setY(b,b.y+top-visual(b).top);
  const page=designPaperBounds(),view=toPage?null:liveOverlay()?.viewBox?.baseVal;
  const pageLeft=Number.isFinite(view?.x)?view.x:page.x,pageTop=Number.isFinite(view?.y)?view.y:page.y;
  const pageRight=pageLeft+(Number(view?.width)||page.width),pageBottom=pageTop+(Number(view?.height)||page.height);
  if(toPage&&action.startsWith('align')){
    const left=Math.min(...selected.map(b=>visual(b).left)),right=Math.max(...selected.map(b=>visual(b).right));
    const top=Math.min(...selected.map(b=>visual(b).top)),bottom=Math.max(...selected.map(b=>visual(b).bottom));
    const dx={alignLeft:pageLeft-left,alignCenter:(pageLeft+pageRight-left-right)/2,alignRight:pageRight-right}[action];
    const dy={alignTop:pageTop-top,alignMiddle:(pageTop+pageBottom-top-bottom)/2,alignBottom:pageBottom-bottom}[action];
    for(const b of selected)offsets.set(b.index,{x:dx??0,y:dy??0});
  }else if(action==='alignLeft'){const x=selected.length===1?pageLeft:Math.min(...selected.map(b=>visual(b).left));selected.forEach(b=>moveToX(b,x));}
  else if(action==='alignCenter'){const x=selected.length===1?(pageLeft+pageRight)/2:(visual(anchor).left+visual(anchor).right)/2;selected.forEach(b=>moveToX(b,x-(visual(b).right-visual(b).left)/2));}
  else if(action==='alignRight'){const x=selected.length===1?pageRight:Math.max(...selected.map(b=>visual(b).right));selected.forEach(b=>moveToX(b,x-(visual(b).right-visual(b).left)));}
  else if(action==='alignTop'){const y=selected.length===1?pageTop:Math.min(...selected.map(b=>visual(b).top));selected.forEach(b=>moveToY(b,y));}
  else if(action==='alignMiddle'){const y=selected.length===1?(pageTop+pageBottom)/2:(visual(anchor).top+visual(anchor).bottom)/2;selected.forEach(b=>moveToY(b,y-(visual(b).bottom-visual(b).top)/2));}
  else if(action==='alignBottom'){const y=selected.length===1?pageBottom:Math.max(...selected.map(b=>visual(b).bottom));selected.forEach(b=>moveToY(b,y-(visual(b).bottom-visual(b).top)));}
  if(action==='distributeHorizontal'||action==='distributeVertical'){
    const horizontal=action==='distributeHorizontal',lo=horizontal?'left':'top',hi=horizontal?'right':'bottom';
    const sorted=[...selected].sort((a,b)=>visual(a)[lo]-visual(b)[lo]||a.index-b.index);
    const start=visual(sorted[0])[lo],end=Math.max(...sorted.map(b=>visual(b)[hi]));
    const size=b=>visual(b)[hi]-visual(b)[lo],total=sorted.reduce((sum,b)=>sum+size(b),0);
    let gap=(end-start-total)/(sorted.length-1),position=start;
    if(gap<0){
      const pageStart=horizontal?pageLeft:pageTop,pageEnd=horizontal?pageRight:pageBottom;
      const room=Math.max(0,pageEnd-pageStart-total);
      gap=Math.min(2,room/(sorted.length-1));
      position=Math.max(pageStart,Math.min(start,pageEnd-total-gap*(sorted.length-1)));
    }
    const move=horizontal?moveToX:moveToY;
    const crossEdge=horizontal?'top':'left';
    const crossStart=Math.min(...sorted.map(b=>visual(b)[crossEdge]));
    for(const b of sorted){
      move(b,position);
      if(toPage){
        const offset=offsets.get(b.index);
        offset[horizontal?'y':'x']=crossStart-visual(b)[crossEdge];
      }
      position+=size(b)+gap;
    }
  }
  if(![...offsets.values()].some(({x,y})=>Math.abs(x)>.000001||Math.abs(y)>.000001))return;
  pushSnapshot();
  for(const [index,{x,y}] of offsets){
    const item=editing.elements[index];
    if(Math.abs(x)>.000001)item.x_mm=(Number(item.x_mm)||0)+x;
    if(Math.abs(y)>.000001)item.y_mm=(Number(item.y_mm)||0)+y;
  }
  refreshObjectTools();renderEditorElements();drawEditorCanvas();touchEditor();updateUndoButtons();
}
document.addEventListener('click',event=>{
  const button=event.target.closest?.('#objectTools [data-object-action]');
  if(!button||button.disabled||window.DataEditTool?.isActive?.())return;
  applyObjectAlignment(button.dataset.objectAction,{toPage:true});
});

let lastSyncedEditorSel=null,editorSelectionChromeKey='';

function refreshEditorSelectionPresentation(){
  refreshSelectionPresentation({renderInspector:renderEditorElements,syncInspector:syncEditorSelectionRows,updateCanvasSelection,drawCanvas:drawEditorCanvas,allowLightCanvas:true});
}

function syncEditorSelectionRows(){
  const c=el('edElements');
  if(!c||!editing?.elements)return;
  const rows=c.querySelectorAll('.elrow[data-index]');
  if(rows.length!==editing.elements.length){renderEditorElements();lastSyncedEditorSel=editorSel;return;}
  const selChanged=lastSyncedEditorSel!==editorSel;
  lastSyncedEditorSel=editorSel;
  if(selChanged&&editorSel>=0){renderEditorElements();return;}
  if(selChanged&&editorSel<0){
    rows.forEach(row=>{
      row.classList.remove('open');
      const caret=row.querySelector('.elhead > span');
      if(caret)caret.textContent='▸';
      while(row.children.length>1)row.lastChild.remove();
    });
  }
}

function editorSelectionIndices(){
  return new Set([...editorSelection,editorSel].filter(i=>Number.isInteger(i)&&i>=0));
}

function clearEditorOverlayChrome(group){
  [...group.children].forEach(node=>{if(!node.matches('.hit,.hover-outline,.source-origin-badge,.source-problem-badge'))node.remove();});
}

function refitBoxForSelectionChrome(box,element,svg){
  const catalog=box.type==='image'&&element?.barcode_spec;
  if(['barcode128','code39','code93','ean13'].includes(box.type)||catalog)return {...box,...fitBarcodeSelectionBounds(box,element,svg)};
  if(element?.type==='text')return {...box,...fitTextSelectionBounds(box,element,svg)};
  return box;
}

function groupedSelectionLabel(indices){
  return window.EditorSelectionRender?.resolveGroupLabel(editing?.elements||[],indices)||null;
}

function multiSelectionBounds(selectedBoxes){
  const points=selectedBoxes.flatMap(b=>{
    const v=selectionVisualBounds(b,editing.elements[b.index]),a=(Number(editing.elements[b.index].rotation_deg)||0)*Math.PI/180,c=b.rotationCenter||{x:v.x+v.w/2,y:v.y+v.h/2};
    return [[v.x,v.y],[v.x+v.w,v.y],[v.x,v.y+v.h],[v.x+v.w,v.y+v.h]].map(([x,y])=>({x:c.x+(x-c.x)*Math.cos(a)-(y-c.y)*Math.sin(a),y:c.y+(x-c.x)*Math.sin(a)+(y-c.y)*Math.cos(a)}));
  });
  const left=Math.min(...points.map(p=>p.x)),top=Math.min(...points.map(p=>p.y)),right=Math.max(...points.map(p=>p.x)),bottom=Math.max(...points.map(p=>p.y));
  return {left,top,right,bottom,width:right-left,height:bottom-top};
}

function multiSelectionChromeMarkup(selectedBoxes,scale){
  if(selectedBoxes.length<=1)return '';
  const {left,top,width,height}=multiSelectionBounds(selectedBoxes);
  const groupLabel=groupedSelectionLabel(selectedBoxes.map(b=>b.index));
  const nameHtml=groupLabel?window.EditorSelectionRender.renderGroupSelectionName({x:left,y:top,w:width,h:height},groupLabel,scale):'';
  const tools=window.LineControls?window.LineControls.render([{x:left,y:top},{x:left+width,y:top+height}],selectedBoxes[0].index,scale,selectedBoxes.every(b=>editing.elements[b.index].locked),{showEndpoints:false,kind:'selection'}):'';
  const toolbar=tools?`<g class="multi-selection-toolbar">${tools}</g>`:'';
  return `<g class="multi-selection-chrome">${nameHtml}<rect class="multi-selection-frame" x="${left}" y="${top}" width="${width}" height="${height}" fill="none" stroke="#16a34a" stroke-width="1" stroke-dasharray="5 4" vector-effect="non-scaling-stroke" pointer-events="none"/>${toolbar}</g>`;
}

function paintEditorOverlayChrome(box,element,multiSelection,groupSelectionName,pxPerMm){
  const svg=liveOverlay();if(!svg)return;
  const group=svg.querySelector(`[data-editor-overlay="${box.index}"]`);if(!group||!element)return;
  clearEditorOverlayChrome(group);
  group.classList.add('is-selected');
  const visual=selectionVisualBounds(box,element),angle=element.type==='line'?0:Number(element.rotation_deg)||0;
  const pivot=box.rotationCenter||{x:visual.x+visual.w/2,y:visual.y+visual.h/2};
  const visualRotation=angle&&element.type!=='line'?` transform="rotate(${angle} ${pivot.x} ${pivot.y})"`: '';
  let html='';
  if(element.type!=='line')html+=`<rect class="sel" x="${visual.x}" y="${visual.y}" width="${visual.w}" height="${visual.h}"${visualRotation}/>`;
  if(!multiSelection)html+=elementHandlesSVG(visual.x,visual.y,visual.w,visual.h,box.index,element,visual,pxPerMm);
  else if(!groupSelectionName)html+=selectionNameSVG(visual,element);
  group.insertAdjacentHTML('beforeend',html);
}

function updateMultiSelectionFrame(svg,boxes){
  svg.querySelectorAll(':scope > .multi-selection-chrome, :scope > .multi-selection-frame, :scope > .multi-selection-toolbar').forEach(node=>node.remove());
  const selectedBoxes=boxes.filter(b=>editorSelection.has(b.index)||b.index===editorSel);
  if(selectedBoxes.length<=1)return;
  const matrix=svg.getScreenCTM(),scale=Math.max(.01,Math.hypot(matrix?.a||1,matrix?.b||0));
  svg.insertAdjacentHTML('beforeend',multiSelectionChromeMarkup(selectedBoxes,scale));
}

function editorOverlayPixelsPerMm(svg=liveOverlay()){
  const matrix=svg?.getScreenCTM?.();
  return Math.max(.01,Math.hypot(matrix?.a||1,matrix?.b||0));
}
let editorOverlayZoomSyncTimer=null;
function syncEditorOverlayToPreviewZoom(){
  // The selection chrome lives inside the transformed paper, so it already follows pan and zoom. Rebuilding it every frame (forced layouts plus ribbon and filmstrip refreshes) made selected pictures stutter, so wait until the motion settles.
  if(document.body?.classList.contains('preview-navigating')){
    clearTimeout(editorOverlayZoomSyncTimer);
    editorOverlayZoomSyncTimer=setTimeout(()=>{editorOverlayZoomSyncTimer=null;syncEditorOverlayToPreviewZoom();},220);
    return;
  }
  clearTimeout(editorOverlayZoomSyncTimer);editorOverlayZoomSyncTimer=null;
  if(!editing||activeObjectGesture)return;
  const svg=liveOverlay();
  if(!svg?._editorBoxes?.length)return;
  if(!editorSelection.size&&!(Number.isInteger(editorSel)&&editorSel>=0))return;
  updateCanvasSelection();
  // Pan and zoom never change the label content, so only listeners tied to an open inline text editor need this event (ribbon and filmstrip refreshes cost ~100 ms with a picture selected).
  if(document.getElementById('canvasTextEditor')?.isConnected||document.getElementById('canvasBarcodeEditor')?.isConnected)document.dispatchEvent(new Event('preview-updated'));
}

function updateCanvasSelection(){
  const svg=liveOverlay(),boxes=svg?._editorBoxes;
  if(!svg||!boxes)return false;
  const selected=editorSelectionIndices(),multiSelection=selected.size>1;
  const groupSelectionName=multiSelection&&groupedSelectionLabel([...selected]);
  const zoomKey=editorOverlayPixelsPerMm(svg).toFixed(4);
  const key=[...selected].sort((a,b)=>a-b).join(',')+'|'+editorSel+'|'+(multiSelection?(groupSelectionName?'g':'m'):'s')+'|z'+zoomKey;
  const prevSelected=new Set((editorSelectionChromeKey.split('|')[0]||'').split(',').filter(s=>s!=='').map(Number));
  svg.querySelectorAll('[data-editor-overlay].is-selected').forEach(group=>{const index=Number(group.dataset.editorOverlay);if(Number.isInteger(index))prevSelected.add(index);});
  const prevMulti=/\|[mg]$/.test(editorSelectionChromeKey);
  const modeChanged=prevMulti!==multiSelection;
  const touched=new Set();
  for(const i of selected)if(!prevSelected.has(i)||modeChanged||editorSelectionChromeKey!==key)touched.add(i);
  for(const i of prevSelected)if(!selected.has(i))touched.add(i);
  for(const box of boxes){
    const group=svg.querySelector(`[data-editor-overlay="${box.index}"]`),element=editing.elements[box.index];
    if(!group||!element)continue;
    const inSel=selected.has(box.index);
    if(!inSel){
      if(prevSelected.has(box.index)||touched.has(box.index)){clearEditorOverlayChrome(group);group.classList.remove('is-selected');}
      continue;
    }
    if(!touched.has(box.index)&&editorSelectionChromeKey===key)continue;
    let fitted=box;
    if(!multiSelection)fitted=refitBoxForSelectionChrome(box,element,svg);
    paintEditorOverlayChrome(fitted,element,multiSelection,groupSelectionName);
  }
  updateMultiSelectionFrame(svg,boxes);
  editorSelectionChromeKey=key;
  bindLineSelectionControls(svg);
  bindOverlayHandlePointerDown(svg);
  const cornerWrap=svg.closest('.canvaswrap');
  if(cornerWrap&&!paperCornerDragging){cornerWrap.querySelectorAll('.paper-corner-control,.paper-corner-hit').forEach(node=>node.remove());renderPaperCornerControl(cornerWrap,svg);}
  refreshObjectTools();
  document.dispatchEvent(new Event('editor-selection-changed'));
  return true;
}

function bindOverlayHandlePointerDown(svg){
  if(!svg||svg._overlayHandleBound)return;
  svg._overlayHandleBound=true;
  svg.addEventListener('pointerdown',event=>{
    if(event.button!==0)return;
    const handle=event.target.closest?.('.handle-hit,.handle,.rotation-hit,.hri-handle-hit,.stroke-width-hit,.table-divider-hit');
    if(!handle||!svg.contains(handle))return;
    event.preventDefault();event.stopPropagation();
    if(handle.matches('.table-divider-hit')){startTableDividerDrag(event,Number(handle.dataset.tableIndex),handle.dataset.tableAxis,Number(handle.dataset.tableDivider));return;}
    const index=Number(handle.dataset.handle??handle.dataset.rotate);
    if(!Number.isInteger(index))return;
    const mode=handle.matches('.rotation-hit')?'rotate':handle.matches('.hri-handle-hit')?'hri':handle.matches('.stroke-width-hit')?'stroke-width':'resize';
    if(mode==='hri'){try{handle.setPointerCapture(event.pointerId);}catch{}}
    startDrag(event,index,mode,mode==='resize'?handle.dataset.anchor:mode);
  });
}

function selectElement(i) {
  editorSel = i;
  const groupId=i>=0?editing?.elements?.[i]?.group_id:null;
  editorSelection = i >= 0 ? new Set(groupId?editing.elements.flatMap((element,index)=>element.group_id===groupId?[index]:[]):[i]) : new Set();
  refreshEditorSelectionPresentation();
  window.ObjectValueTree?.setSelected(el('sidebarDataFields'),i);
  const row = document.querySelector(`#edElements .elrow[data-index="${i}"]`);
  if (row) row.scrollIntoView({ block: 'nearest', behavior: 'auto' });
}

function renderEditorElements() {
  const c = el('edElements'); c.innerHTML = '';
  (editing.elements || []).forEach((elem, i) => {
    const open = i === editorSel;
    const row = document.createElement('div'); row.className = 'elrow' + (open ? ' open' : ''); row.dataset.index = i;
    row._boundObject=elem;

    // Header (fisarmonica): click per selezionare/espandere
    const head = document.createElement('div'); head.className = 'elhead';
    const caret = document.createElement('span'); caret.textContent = open ? '▾' : '▸'; caret.style.cssText = 'cursor:pointer;color:var(--muted);width:14px;';
    const title = document.createElement('span'); title.style.cssText = 'flex:1;cursor:pointer;font-weight:600;';
    title.innerHTML = `${elem.label || elem.type} <span class="etype">${elem.type}</span>`;
    caret.onclick = title.onclick = () => selectElement(open ? -1 : i);

    const up = document.createElement('button'); up.className = 'qbtn'; up.textContent = '↑'; up.title = 'Su';
    const dn = document.createElement('button'); dn.className = 'qbtn'; dn.textContent = '↓'; dn.title = 'Giù';
    const del = document.createElement('button'); del.className = 'qbtn'; del.textContent = '✕'; del.title = 'Elimina'; del.style.color = 'var(--err)';
    up.disabled = dn.disabled = del.disabled = !!elem.locked;
    up.onclick = () => { readEditorIntoDraft(); pushSnapshot(); if (i > 0) { [editing.elements[i - 1], editing.elements[i]] = [editing.elements[i], editing.elements[i - 1]]; editorSel = i - 1; editorSelection = new Set([editorSel]); } renderEditorElements(); drawEditorCanvas(); };
    dn.onclick = () => { readEditorIntoDraft(); pushSnapshot(); if (i < editing.elements.length - 1) { [editing.elements[i + 1], editing.elements[i]] = [editing.elements[i], editing.elements[i + 1]]; editorSel = i + 1; editorSelection = new Set([editorSel]); } renderEditorElements(); drawEditorCanvas(); };
    del.onclick = () => { readEditorIntoDraft(); pushSnapshot(); editing.elements.splice(i, 1); editorSel = null; editorSelection.clear(); renderEditorElements(); drawEditorCanvas(); };

    head.append(caret, title, up, dn, del);
    row.appendChild(head);

    if (open) {
      const bar = document.createElement('div'); bar.className = 'elhead'; bar.style.marginTop = '8px';
      const typeSel = document.createElement('select');
      ['text', 'barcode128', 'code39', 'code93', 'ean13', 'datamatrix', 'qrcode', 'box', 'ellipse', 'inverse', 'line', ...(elem.type === 'image' ? ['image'] : []), ...(elem.type === 'rfid' ? ['rfid'] : [])].forEach((t) => { const o = document.createElement('option'); o.value = t; o.textContent = t; if (t === elem.type) o.selected = true; typeSel.appendChild(o); });
      typeSel.onchange = () => { readEditorIntoDraft(); pushSnapshot(); editing.elements[i].type = typeSel.value; renderEditorElements(); drawEditorCanvas(); };
      const lbl = document.createElement('input'); lbl.type = 'text'; lbl.placeholder = t('dyn.elLabelPh'); lbl.value = elem.label || ''; lbl.dataset.prop = 'label'; lbl.style.flex = '1';
      const en = document.createElement('label'); en.className = 'checkbox'; en.style.margin = '0';
      const enc = document.createElement('input'); enc.type = 'checkbox'; enc.checked = elem.enabled !== false; enc.dataset.prop = 'enabled';
      en.append(enc, document.createTextNode(' ' + t('dyn.elActive')));
      bar.append(typeSel, lbl, en);
      // Pulsanti rapidi di allineamento (testo e barcode lineari).
      if (ALIGNABLE.includes(elem.type)) {
        const seg = document.createElement('div'); seg.className = 'alignseg';
        [['left', '⇤'], ['center', '↔'], ['right', '⇥']].forEach(([a, icon]) => {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'qbtn' + ((elem.align || 'left') === a ? ' on' : '');
          b.textContent = icon; b.title = t('align.' + a) + (a !== 'left' && !(Number(elem.box_width_mm) > 0) ? ' — ' + t('align.autoHint') : '');
          b.onclick = () => setElementAlign(i, a);
          seg.appendChild(b);
        });
        bar.appendChild(seg);
      }
      row.appendChild(bar);

      const grid = document.createElement('div'); grid.className = 'grid';
      const u = unitSuffix();
      const common = [['x_mm', 'p.x', 'number'], ['y_mm', 'p.y', 'number']];
      const props = common.concat(ELEMENT_PROPS[elem.type] || []);
      props.forEach(([prop, label, kind, span, options]) => {
        const fld = document.createElement('div'); fld.className = 'fld' + (span === 'full' ? ' full' : '');
        const l = document.createElement('label');
        l.textContent = MM_PROPS.includes(prop) ? `${t(label)} (${u})` : t(label);
        fld.appendChild(l);
        let input;
        if (kind === 'bool') {
          input = document.createElement('select');
          [['true', t('bool.yes')], ['false', t('bool.no')]].forEach(([v, txt]) => { const o = document.createElement('option'); o.value = v; o.textContent = txt; input.appendChild(o); });
          input.value = String(elem[prop] !== false);
        } else if (kind === 'select') {
          input = document.createElement('select');
          (options || []).forEach(([v, txt]) => { const o = document.createElement('option'); o.value = v; o.textContent = t(txt); input.appendChild(o); });
          input.value = elem[prop] || (options && options[0] && options[0][0]) || '';
        } else {
          input = document.createElement(prop==='text'&&elem.type==='text'?'textarea':'input');
          if(input.tagName==='TEXTAREA')input.rows=2;else input.type = kind === 'number' ? 'number' : 'text';
          if (kind === 'number') input.step = 'any';
          input.value = MM_PROPS.includes(prop) ? mmToUnit(elem[prop], editing.unit, editing.dpi) : (elem[prop] ?? '');
        }
        input.dataset.prop = prop;
        fld.appendChild(input); grid.appendChild(fld);
      });
      row.appendChild(grid);
      const applyFields = () => {
        if (!editing || !editing.elements[i]) return;
        const prev = editing.elements[i];
        editing.elements[i] = { ...prev, ...readElementRow(row, prev.type, editing.unit || measureUnit()) };
        drawEditorCanvas();
        touchEditor();
      };
      row.querySelectorAll('input, select, textarea').forEach((inp) => {
        inp.addEventListener('input', debounce(applyFields));
        inp.addEventListener('change', applyFields);
      });
    }
    c.appendChild(row);
  });
  renderEditorValues();
  lastSyncedEditorSel=editorSel;
}

function renderFieldMeta() {
  const c = el('edFieldMeta'); c.innerHTML = '';
  const meta = editing.field_meta || {};
  Object.keys(meta).forEach((name) => addFieldMetaRow(name, meta[name]));
}
function addFieldMetaRow(name, m) {
  const c = el('edFieldMeta');
  const row = document.createElement('div'); row.className = 'elrow fm-row';
  row.innerHTML = `
    <div class="grid" style="grid-template-columns:1fr 1fr;">
      <div class="fld"><label>${t('fm.name')}</label><input type="text" class="fm-name" value="${(name || '')}"></div>
      <div class="fld"><label>${t('fm.type')}</label><select class="fm-type">
        <option value="select">${t('fm.typeSelect')}</option>
        <option value="multi-qty">${t('fm.typeMulti')}</option>
      </select></div>
      <div class="fld full"><label>${t('fm.label')}</label><input type="text" class="fm-label" value="${(m && m.label) ? m.label : ''}"></div>
      <div class="fld full"><label>${t('fm.options')}</label><textarea class="fm-options" rows="4">${(m && m.options ? m.options.join('\n') : '')}</textarea></div>
    </div>
    <button type="button" class="qbtn fm-del" title="Remove field" aria-label="Remove field"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7"/></svg></button>`;
  row.querySelector('.fm-type').value = (m && m.type) || 'select';
  row.querySelector('.fm-del').onclick = () => { row.remove(); readEditorIntoDraft(); updateEditorPreview(); };
  row.querySelectorAll('input, select, textarea').forEach((inp) => inp.addEventListener('input', debounce(() => { readEditorIntoDraft(); updateEditorPreview(); })));
  c.appendChild(row);
}

// Legge un singolo elemento dell'editor (riga aperta) in un oggetto template.
function readElementRow(row, prevType, unit) {
  const typeSel = row.querySelector('select');
  const type = typeSel ? typeSel.value : prevType;
  const obj = { type };
  const u = unit || (editing && editing.unit) || measureUnit();
  const dpi = (editing && editing.dpi) || measureDpi();
  row.querySelectorAll('[data-prop]').forEach((inp) => {
    const prop = inp.dataset.prop; const val = inp.value;
    if (prop === 'enabled') { obj.enabled = inp.checked; return; }
    if (prop === 'show_text') { obj.show_text = (val === 'true'); return; }
    if (val === '') return;
    const raw = inp.type === 'number' && Number.isFinite(inp.valueAsNumber) ? inp.valueAsNumber : val;
    if (MM_PROPS.includes(prop)) {
      const original=row._boundObject;
      // Imported native coordinates have greater precision than the editor's
      // displayed units. An unchanged field must not rewrite the original.
      obj[prop]=(original?.native_object||prop==='x_mm'||prop==='y_mm')&&Number.isFinite(original?.[prop])&&Number(raw)===Number(mmToUnit(original[prop],u,dpi))?original[prop]:unitToMm(raw,u,dpi);
      return;
    }
    const numeric = ['x_mm', 'y_mm', 'height_mm', 'width_mm', 'bar_height_mm', 'module_width', 'magnification', 'thickness_mm'];
    obj[prop] = numeric.includes(prop) ? Number(raw) : val;
  });
  if (obj.enabled === true) delete obj.enabled; // default true: non serve salvarlo
  if (obj.align === 'left') delete obj.align; // default: non serve salvarlo
  return obj;
}

// Legge i controlli dell'editor dentro `editing`.
// NB: con la lista a fisarmonica solo la riga selezionata ha i campi nel DOM;
// le altre restano quelle già presenti in `editing` (anche le posizioni cambiate col trascinamento).
function readEditorIntoDraft() {
  if (!editing) return;
  const openRow = document.querySelector('#edElements .elrow.open');
  if (openRow && editorSel != null && editing.elements[editorSel]) {
    const prev = editing.elements[editorSel];
    const bound=openRow._boundObject;
    if(!bound||bound===prev||bound.id&&bound.id===prev.id)editing.elements[editorSel] = { ...prev, ...readElementRow(openRow, prev.type, editing.unit || measureUnit()) };
  }
  const liveTextEditor = document.getElementById('canvasTextEditor');
  const liveTextIndex = Number(liveTextEditor?.dataset.elementIndex);
  if (liveTextEditor && editing.elements[liveTextIndex]?.type === 'text') editing.elements[liveTextIndex].text = liveTextEditor.value;
  const desc = el('edDesc');
  if (desc) editing.description = desc.value.trim();
  const dpiNode = el('edDpi');
  editing.dpi = Number(dpiNode && dpiNode.value) || editing.dpi || 203;
  const u = editing.unit || measureUnit();
  const wNode = el('edW');
  const hNode = el('edH');
  // A label cannot be zero, negative or not a number wide: such an entry is ignored and the last valid size stays.
  // (a field that still shows the stored size, in whatever unit, keeps the exact millimetres)
  const sameShown = (node, mmNow) => Number.isFinite(Number(mmNow)) && [String(mmToUnit(mmNow,u,editing.dpi)),formatPageMarginInput(mmNow,u,editing.dpi)].includes(node.value);
  if (wNode && !sameShown(wNode, editing.width_mm)) { const mm = unitToMm(wNode.value, u, editing.dpi); if (Number.isFinite(mm) && mm > 0) editing.width_mm = mm; }
  if (hNode && !sameShown(hNode, editing.height_mm)) { const mm = unitToMm(hNode.value, u, editing.dpi); if (Number.isFinite(mm) && mm > 0) editing.height_mm = mm; }
  if (templateSizeEditing) templateSizeProblem = applySingleSheetPaper();
  readPageSetup();
  // Preserve legacy per-template padding from imported templates. The Page
  // setup controls page margins and no longer edits this legacy field.
  const printBg = el('printBackground');
  if (printBg) editing.print_background = printBg.checked;
  const opacity = el('backgroundOpacity');
  if (editing.background && opacity) editing.background.opacity = Number(opacity.value) / 100;
  const tearNode = el('edTear');
  const tear = tearNode ? tearNode.value : '';
  editing.tear_off = tear === '' ? undefined : Number(tear);
  editing.stock = {
    ...(editing.stock || {}),
    name: el('stockName').value.trim() || undefined,
    type: el('stockType').value,
    liner_left_mm: Math.max(0, unitToMm(el('stockLeft').value, u, editing.dpi)),
    liner_right_mm: Math.max(0, unitToMm(el('stockRight').value, u, editing.dpi)),
  };
  editing.media_tracking = { 'die-cut': 'Y', continuous: 'N', 'black-mark': 'M' }[editing.stock.type] || 'Y';
  editing.language = 'zpl';

  // field_meta
  const meta = {};
  document.querySelectorAll('#edFieldMeta .fm-row').forEach((row) => {
    const name = row.querySelector('.fm-name').value.trim();
    if (!name) return;
    const type = row.querySelector('.fm-type').value;
    const label = row.querySelector('.fm-label').value.trim();
    const options = row.querySelector('.fm-options').value.split(/\n/).map((s) => s.trim()).filter(Boolean);
    meta[name] = { type, options };
    if (label) meta[name].label = label;
  });
  editing.field_meta = meta;

  const values = Object.assign({}, editing.values || {});
  document.querySelectorAll('#edValues [data-value-name]').forEach((inp) => {
    values[inp.dataset.valueName] = inp.value;
  });
  editing.values = values;
  editing = window.PrintGeometry.normalizeTemplate(editing, getConnection());
  el('edDpi').value = String(editing.dpi);
  if (!readingForSave) touchEditor();
}

let readingForSave = false;
let editorDirty = false;
let factoryEdited = false;
let autoSaveEnabled = false;
const autoSavePolicy=window.AutoSavePolicy.create({save:()=>persistEditor(false),saveSettings:patch=>window.zebra.saveSettings(patch)});
let allowWindowClose = false;
let closePromptOpen = false;
// A field in a barcode from "Choose a barcode" works only with the source model, so a label that has one is converted.
function adoptBarcodeFields(){
  try{return !!window.SourceModel?.adoptSources?.(editing);}catch(error){setEditorStatus('err',error.message);return false;}
}
// While a barcode is typed on the canvas its text is not finished ({{a}}-{{b}}): it is connected to the data sources when the editor closes.
let nudgePanelTimer=null;
function touchEditor(typing, origin) {
  // An arrow key changes coordinates only. Rebuilding all source bindings here
  // makes key repeat scale with the number of fields in the document.
  if(typing!==true&&origin!=='nudge'){
    if(editing?.dataSourceSchemaVersion===1)window.SourceModel?.reconcileInPlace(editing);
    else adoptBarcodeFields();
  }
  if (current && !current.editable) factoryEdited = true;
  clearDocumentSaveHint();
  editorDirty = true;
  // Keep the model and save state current while the arrow keys repeat. A refresh of
  // every toolbar and side panel on each key can take longer than the repeat interval.
  if(nudgePanelTimer!==null){clearTimeout(nudgePanelTimer);nudgePanelTimer=null;}
  const notify=()=>document.dispatchEvent(new Event('preview-updated'));
  if(origin==='nudge')nudgePanelTimer=setTimeout(()=>{nudgePanelTimer=null;notify();},115);
  else queueMicrotask(notify);
  autoSavePolicy.markDirty();
}
function normalizedEditorSnapshot(template) {
  if (!template) return null;
  try {
    const value=window.PrintGeometry.normalizeTemplate(template, getConnection());
    return (window.DatabaseImport?.connections?.storage?.text||JSON.stringify)(value);
  } catch {
    return null;
  }
}
function hasUnsavedEditorChanges() {
  if (document.getElementById('projectHome')?.hidden === false) return false;
  if (el('editorView')?.style.display === 'none') return false;
  if (!editing) return false;
  if (factoryEdited) return true;
  if (!editorDirty) return false;
  if (current?.file && rawTemplate) {
    const live = normalizedEditorSnapshot(editing);
    const saved = normalizedEditorSnapshot(rawTemplate);
    if (live && saved && live === saved) {
      editorDirty = false;
      autoSavePolicy.cancel();
      return false;
    }
  }
  return true;
}
window.getAutoSaveEnabled=()=>autoSaveEnabled;
window.setAutoSaveEnabled=async enabled=>{autoSaveEnabled=await autoSavePolicy.setEnabled(enabled,{dirty:editorDirty});settings.autoSaveEnabled=autoSaveEnabled;return autoSaveEnabled;};
window.getCloseState=()=>({dirty:hasUnsavedEditorChanges(),name:editing?.name||current?.name||'Untitled label'});
window.saveBeforeClose=async()=>{if(!hasUnsavedEditorChanges())return true;await saveEditor(false);return !hasUnsavedEditorChanges();};
window.markNewLabelDraft=()=>{autoSavePolicy.cancel();editorDirty=true;factoryEdited=false;};
window.clearUnsavedStateForSaveAs=()=>{autoSavePolicy.cancel();editorDirty=false;factoryEdited=false;};
window.finalizeSaveAsCopy=saved=>{if(!saved?.file||!editing)return;autoSavePolicy.cancel();editorDirty=false;factoryEdited=false;rawTemplate=(editing.database_connection||editing.data_sources)?copyLabelState(editing):structuredClone(editing);editHistoryFile=saved.file;recordEditRevision(editing,'Saved');persistEditHistory();if(settings){settings.lastTemplate=saved.file;void window.zebra.saveSettings({lastTemplate:saved.file});}syncWindowDocumentTitle();};
window.discardChangesBeforeClose=()=>{
  autoSavePolicy.cancel();clearTimeout(editHistoryPersistTimer);
  document.getElementById('canvasTextEditor')?.blur();document.getElementById('canvasBarcodeEditor')?.blur();
  if(current?.file&&rawTemplate)openEditor(rawTemplate,{markEncodedDirty:false});
  else{editing=null;current=null;rawTemplate=null;editorSel=null;editorSelection.clear();editHistoryFile=null;editRevisions=[];undoStack=[];redoStack=[];syncLiveClockTicker();}
  autoSavePolicy.cancel();editorDirty=false;factoryEdited=false;
  if(!editing)void window.showProjectHome?.();
  return true;
};
window.prepareEditorNavigation=async()=>{
  if(!hasUnsavedEditorChanges())return true;
  if(autoSaveEnabled&&current?.file){await persistEditor(false);return !hasUnsavedEditorChanges();}
  const choice=await showUnsavedClosePrompt({closeWindow:false});
  return choice==='save'||choice==='discard';
};
function showUnsavedClosePrompt({closeWindow=true}={}){
  if(closePromptOpen)return Promise.resolve('cancel');
  closePromptOpen=true;
  window.zebra?.revealWindowForClosePrompt?.();
  window.zebra?.setModalWindowActive?.(true);
  return new Promise(resolve=>{
  const dialog=document.createElement('dialog');dialog.setAttribute('aria-labelledby','unsavedCloseTitle');
  dialog.style.cssText='width:min(480px,calc(100vw - 36px));box-sizing:border-box;padding:0;border:1px solid #d6dbe2;border-radius:12px;background:var(--card,#fff);color:var(--text,#202124);box-shadow:0 20px 60px #0004;font:14px "Segoe UI",Arial,sans-serif;';
  dialog.innerHTML='<div style="display:flex;gap:15px;align-items:flex-start;padding:24px 24px 16px"><span aria-hidden="true" style="display:grid;place-items:center;flex:0 0 40px;width:40px;height:40px;border-radius:50%;background:#fff7e6;color:#d97706;font-size:24px;font-weight:700">!</span><div><h2 id="unsavedCloseTitle" style="margin:0 0 8px;font-size:18px;font-weight:600">Save your changes?</h2><p class="unsaved-close-name" style="margin:0 0 8px;color:var(--text,#344054);font-weight:600"></p><p style="margin:0;color:var(--muted,#667085);line-height:1.5">If you choose Don’t Save, your changes will be discarded.</p></div></div><div style="display:flex;justify-content:flex-end;gap:9px;padding:14px 20px 18px;border-top:1px solid var(--border,#e4e7ec)"><button type="button" data-close-cancel style="min-width:88px;padding:8px 14px;border:1px solid var(--border,#cbd5e1);border-radius:7px;background:var(--card,#fff);color:inherit;cursor:pointer">Cancel</button><button type="button" data-close-discard style="min-width:108px;padding:8px 14px;border:1px solid var(--border,#cbd5e1);border-radius:7px;background:var(--card,#fff);color:inherit;cursor:pointer">Don’t Save</button><button type="button" data-close-save style="min-width:88px;padding:8px 14px;border:1px solid var(--accent,#16a34a);border-radius:7px;background:var(--accent,#16a34a);color:#fff;font-weight:600;cursor:pointer">Save</button></div>';
  dialog.querySelector('.unsaved-close-name').textContent=`Want to save your changes to “${editing?.name||current?.name||'Untitled label'}”?`;
  const saveButton=dialog.querySelector('[data-close-save]');saveButton.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 3h14l3 3v15H4zM8 3v6h9V3M8 21v-8h9v8"/></svg><span>Save</span>';saveButton.style.display='inline-flex';saveButton.style.alignItems='center';saveButton.style.justifyContent='center';saveButton.style.gap='7px';saveButton.style.background='#16a34a';saveButton.style.borderColor='#16a34a';
  document.body.append(dialog);
  const finish=choice=>{closePromptOpen=false;window.zebra?.setModalWindowActive?.(false);dialog.remove();resolve(choice);};
  dialog.querySelector('[data-close-cancel]').onclick=()=>{dialog.close();finish('cancel');};
  const opened=performance.now();dialog.querySelector('[data-close-discard]').onclick=event=>{/* The second click of a double click on what opened this question is not an answer. */if(event.detail>1&&performance.now()-opened<1000)return;window.discardChangesBeforeClose();if(closeWindow)allowWindowClose=true;dialog.close();finish('discard');if(closeWindow)approveAppWindowClose();};
  dialog.querySelector('[data-close-save]').onclick=async event=>{const button=event.currentTarget;button.disabled=true;try{const saved=await window.saveBeforeClose();if(saved){if(closeWindow)allowWindowClose=true;dialog.close();finish('save');if(closeWindow)approveAppWindowClose();}else button.disabled=false;}catch(error){button.disabled=false;setEditorStatus('err',error.message||String(error));}};
  dialog.addEventListener('cancel',event=>{event.preventDefault();dialog.close();finish('cancel');});
  // Something else can close it, for example the window below it. Without an answer the program could not ask again.
  dialog.addEventListener('close',()=>{if(dialog.isConnected)finish('cancel');});
  dialog.showModal();dialog.querySelector('[data-close-save]').focus();
  });
}
function approveAppWindowClose(){if(window.zebra.supportsWindowClosePrompt&&window.zebra.approveWindowClose)window.zebra.approveWindowClose();else window.close();}
const HOT_RELOAD_RESTORE_KEY='qlabel.hotReloadRestore';
window.prepareHotReload=()=>{
  // Source files changed, so the window reloads right away (even with unsaved edits). The reload used to
  // throw the open label away and land on the project chooser; keep the open label in session storage so
  // the next start reopens it, edits included.
  try{
    if(editing){
      try{readEditorIntoDraft();}catch{}
      sessionStorage.setItem(HOT_RELOAD_RESTORE_KEY,JSON.stringify({time:Date.now(),file:current?.file||null,dirty:!!editorDirty,template:editing}));
    }else sessionStorage.removeItem(HOT_RELOAD_RESTORE_KEY);
  }catch(error){console.warn('Could not keep the open label across the reload:',error);try{sessionStorage.removeItem(HOT_RELOAD_RESTORE_KEY);}catch{}}
  return true;
};
// Reopens the label that was open when the window was reloaded for a source change. Returns true when restored.
async function restoreAfterHotReload(){
  let state=null;
  try{const raw=sessionStorage.getItem(HOT_RELOAD_RESTORE_KEY);sessionStorage.removeItem(HOT_RELOAD_RESTORE_KEY);state=raw?JSON.parse(raw):null;}catch{return false;}
  if(!state?.template||Date.now()-Number(state.time||0)>120000)return false;
  try{
    if(state.file&&findTemplateByFile(state.file)){if(!await selectTemplate(state.file))return false;}
    else{
      dismissStartupPresentation();window.hideProjectHome?.();
      el('editorView').style.display='block';el('previewControls').style.display='flex';el('previewHint').style.display='block';
      current=null;rawTemplate=window.PrintGeometry.normalizeTemplate(state.template,getConnection());
    }
    openEditor(state.template,{markEncodedDirty:false});
    editorDirty=!!state.dirty;
    ensureEditorPreviewVisible?.();
    return true;
  }catch(error){console.warn('Could not reopen the label after the reload:',error);return false;}
}
async function persistEditor(force = autoSaveEnabled, options = {}) {
  autoSavePolicy.cancel();
  if (!editorDirty || !editing || (!force && !autoSaveEnabled)) return false;
  if(!current?.file)return false;
  if (current && !current.editable && !factoryEdited) return;
  readingForSave = true;
  readEditorIntoDraft();
  readingForSave = false;
  const name = (el('edName').value || '').trim();
  if (!name) return false;
  editing.name = name.replace(/\.json$/, '');
  editorDirty = false;
  const res = current.editable ? await window.zebra.saveTemplate(current.file,labelForSave(editing)) : await window.zebra.createTemplate(labelForSave(editing));
  if (res && res.ok) {
    if(res.name){editing.name=res.name;el("edName").value=res.name;}
    await reloadTemplates();
    current = templates.find((tpl) => tpl.file === res.file) || current;
    rawTemplate = copyLabelState(editing);
    if(editHistoryFile!==res.file){editHistoryFile=res.file;editRevisions=[];undoStack=[];redoStack=[];}
    recordEditRevision(editing, 'Autosaved');
    persistEditHistory();
    factoryEdited = false;
    renderTemplateList();
    return true;
  } else {
    editorDirty = true;
    if(options.throwOnFailure)throw Error('Could not save changes. Check the file location and available disk space, then try again.');
    return false;
  }
}

function flushAllStateOnExit() {
  try {
    autoSavePolicy.cancel();
    clearTimeout(editHistoryPersistTimer);
    if (editing && current?.file && editorDirty && autoSaveEnabled && el('editorView').style.display !== 'none') {
      readingForSave = true;
      readEditorIntoDraft();
      readingForSave = false;
      const name = (el('edName').value || '').trim();
      if (name) {
        editing.name = name.replace(/\.json$/i, '');
        const result = window.zebra.saveTemplateSync(current.file,labelForSave(editing),{createCopy:!current.editable});
        if (result?.ok) { if(result.name){editing.name=result.name;current={...current,file:result.file,name:result.name,editable:true};} editorDirty = false; editHistoryFile = result.file || current?.file || editHistoryFile; recordEditRevision(editing,'Saved on exit'); }
      }
    }
    persistEditHistory(true);
    rememberPrintPageInMemory();
    const persisted = { ...settings };
    persisted.lastTemplate = current?.file || settings.lastTemplate || null;
    persisted.theme = document.body.classList.contains('dark') ? 'dark' : 'light';
    persisted.defaultCopies = defaultCopies;
    persisted.darkness = printDarkness;
    persisted.speed = printSpeed;
    persisted.gridShow = editorGrid.show;
    persisted.gridSnap = editorGrid.snap;
    persisted.gridStep = editorGrid.step;
    persisted.unit = (editing && editing.unit) || persisted.unit || 'mm';
    persisted.uiLang = 'en';
    persisted.connType = el('connType')?.value || persisted.connType || 'printer';
    persisted.printer = el('printerSelect')?.value || persisted.printer || '';
    persisted.ip = el('ipInput')?.value?.trim() || persisted.ip || '';
    persisted.usb = el('usbInput')?.value?.trim() || persisted.usb || '';
    persisted.pages = settings.pages || {};
    persisted.history = history;
    delete persisted.windowMaximized;
    delete persisted.windowFullScreen;
    delete persisted.windowBounds;
    window.zebra.saveSettingsSync(persisted);
  } catch (_) {
    // Shutdown should not be blocked if one damaged field cannot be serialized.
  }
}
if(window.zebra.supportsWindowClosePrompt)window.zebra.onWindowCloseRequested?.(()=>{
  if(appInitializing||labelDocumentOpenBusy||labelDocumentLaunchActive){
    finishLabelDocumentLaunch();
    closePromptOpen=false;
    window.zebra?.setModalWindowActive?.(false);
    allowWindowClose=true;
    approveAppWindowClose();
    return;
  }
  if(hasUnsavedEditorChanges()){window.zebra.revealWindowForClosePrompt?.();showUnsavedClosePrompt();return;}
  allowWindowClose=true;
  approveAppWindowClose();
});
window.addEventListener('beforeunload',event=>{if(!window.zebra.supportsWindowClosePrompt&&!allowWindowClose&&hasUnsavedEditorChanges()){event.preventDefault();event.returnValue=false;showUnsavedClosePrompt();return;}flushAllStateOnExit();});

// The values for a drawing that leaves the program. A field in a barcode is encoded for it first; the design view does not wait for that.
async function preparedValues(tpl, data, context) {
  if (tpl?.dataSourceSchemaVersion !== 1) return data;
  // An export of the design has what the design view shows: a list that nobody filled in has its first choice.
  if (context.design) {
    data = { ...data };
    for (const [name, meta] of Object.entries(tpl.field_meta || {})) if (meta?.options?.[0] && String(data[name] ?? '') === '' && !['table', 'database-missing'].includes(tpl.data_sources?.[name]?.type)) data[name] = meta.options[0];
  }
  const all = { globals: settings.dataSourceGlobals, libraries: settings.dataSourceLibraries, ...context };
  const prepared = await window.zebra.prepareSourceInputs({ template: tpl, context: { ...all, inputs: data } });
  if (!prepared.ok) throw Error(prepared.error);
  return window.DataSourceEngine.resolve(tpl, data, { ...all, mode: 'preview', ...prepared.inputs });
}
function sampleData(tpl) {
  const data = {};
  const values = (tpl && tpl.values) || {};
  placeholderNames(tpl).forEach((name) => {
    // A field of the database has the value of the record. An empty one, or one that an earlier print kept in the label, must not stand in for it.
    const source = tpl.data_sources?.[name];
    if (source?.type === 'table' || source?.type === 'database-missing') return;
    if (values[name] != null && String(values[name]) !== '') data[name] = String(values[name]);
    else if ((tpl.field_meta || {})[name] && tpl.field_meta[name].options && tpl.field_meta[name].options[0]) data[name] = tpl.field_meta[name].options[0];
    else data[name] = '';
  });
  try{const context={globals:settings.dataSourceGlobals,libraries:settings.dataSourceLibraries,recordIndex:databasePreviewRecord,index:databasePreviewRecord,design:true},values=window.SourcePreview?window.SourcePreview.resolve(tpl,data,context):window.DataSourceEngine?window.DataSourceEngine.resolve(tpl,data,context):data;if(values['$qlabel.failure'])setEditorStatus('err',values['$qlabel.failure']);return values;}catch(error){setEditorStatus('err',error.message);data['$qlabel.failure']=error.message;return data;}
}
// Typing in the on-canvas text editor changes the data, the source inputs are prepared again and this event redrew the canvas under the
// editor: it lost focus and closed after the first character. While the editor is open it shows the text itself; the canvas is drawn
// when the editor commits.
// Back from another program the user may have put a file back, or connected the drive again.
window.addEventListener('focus',()=>{void window.SourcePreview?.retry?.();});
document.addEventListener('source-inputs-ready',()=>{if(!editing)return;const editor=document.getElementById('canvasTextEditor');if(editor?.isConnected&&document.activeElement===editor)return;updateEditorPreview();});

let lastValueNames = '';
function renderEditorValues() {
  const c = el('edValues');
  if (!c || !editing) return;
  const names = placeholderNames(editing);
  const key = names.join('\0');
  const existing = Array.from(c.querySelectorAll('[data-value-name]')).map((i) => i.dataset.valueName);
  if (key === lastValueNames && existing.join('\0') === key && names.length) return;
  lastValueNames = key;
  if (!editing.values) editing.values = {};
  c.innerHTML = '';
  if (!names.length) {
    const p = document.createElement('p');
    p.className = 'mini';
    p.textContent = t('ed.valuesNone');
    c.appendChild(p);
    return;
  }
  names.forEach((name) => {
    const wrap = document.createElement('div');
    wrap.className = 'field';
    const lab = document.createElement('label');
    lab.textContent = humanize(name);
    const input = document.createElement('input');
    input.type = 'text';
    input.autocomplete = 'off';
    input.dataset.valueName = name;
    input.value = editing.values[name] || '';
    input.addEventListener('input', debounce(() => {
      if (!editing.values) editing.values = {};
      editing.values[name] = input.value;
      touchEditor();
      updateEditorPreview();
    }));
    wrap.append(lab, input);
    c.appendChild(wrap);
  });
}

function updateEditorPreview() { drawEditorCanvas(); }

let liveClockTimer = null;
function syncLiveClockTicker() {
  const want = editing && !window.pageSetupCanvasSnapshot && window.DataSourceEngine?.usesLiveTime?.(editing);
  if (want && !liveClockTimer) {
    liveClockTimer = setInterval(() => {
      if (!editing || window.pageSetupCanvasSnapshot) {
        clearInterval(liveClockTimer);
        liveClockTimer = null;
        return;
      }
      if (!window.DataSourceEngine?.usesLiveTime?.(editing)) {
        clearInterval(liveClockTimer);
        liveClockTimer = null;
        return;
      }
      refreshLiveTimeDisplay();
    }, 1000);
  } else if (!want && liveClockTimer) {
    clearInterval(liveClockTimer);
    liveClockTimer = null;
  }
}
function refreshLiveTimeTextNodes(indices) {
  if (!editing || !window.ObjectData || !window.LabelPreview) return;
  const data = sampleData(editing);
  const svg = liveOverlay();
  if (!svg) return;
  const marginX = Number(editing.margin_mm?.left) || 0;
  const marginY = Number(editing.margin_mm?.top) || 0;
  const list = indices ?? editing.elements.map((_, index) => index);
  for (const index of list) {
    const element = editing.elements[index];
    if (!element || element.type !== 'text' || !window.DataSourceEngine?.elementUsesLiveTime?.(editing, element)) continue;
    const art = svg.querySelector(`[data-label-element="${index}"]`);
    if (!art) continue;
    const transform = art.getAttribute('transform') || '';
    const box = window.LabelPreview.computeBoxes({ ...editing, elements: [{ ...element, x_mm: (Number(element.x_mm) || 0) + marginX, y_mm: (Number(element.y_mm) || 0) + marginY }] }, data)[0];
    if (!box) continue;
    art.innerHTML = window.LabelPreview.renderElement({ ...element, x_mm: box.x, y_mm: box.y }, editing.dpi || 203, data, qrCache, { interactive: true });
    if (transform) art.setAttribute('transform', transform);
  }
}
function refreshLiveTimeDisplay() {
  if (!editing || !window.DataSourceEngine?.usesLiveTime?.(editing)) return;
  if (activeObjectGesture) refreshLiveTimeTextNodes();
  else updateEditorPreview();
}

function placeNewElementAtBottom(elem) {
  if (!editing || !elem) return elem;
  const box = window.LabelPreview.computeBoxes({ ...editing, elements: [elem] }, sampleData(editing))[0];
  const margin = editing.margin_mm || {};
  const left = Number(margin.left) || 0, right = Number(margin.right) || 0;
  const top = Number(margin.top) || 0, bottom = Number(margin.bottom) || 0;
  const usableW = Math.max(1, (Number(editing.width_mm) || 50) - left - right);
  const usableH = Math.max(1, (Number(editing.height_mm) || 25) - top - bottom);
  const w = Math.min(usableW, Math.max(0, Number(box?.w) || 0));
  const h = Math.min(usableH, Math.max(0, Number(box?.h) || 0));
  elem.x_mm = Math.max(0, (usableW - w) / 2);
  elem.y_mm = Math.max(0, usableH - h - Math.min(1, usableH * 0.05));
  return elem;
}

const insertElementDefaults={
  text:{label:'Text',type:'text',x_mm:3,y_mm:3,font:'0',height_mm:4.5,width_mm:4.5,text:'Text'},
  barcode128:{label:'Barcode',type:'barcode128',x_mm:3,y_mm:3,bar_height_mm:10,module_width:2,show_text:false,text:'{{campo}}'},
  code39:{label:'Code 39',type:'code39',x_mm:3,y_mm:3,bar_height_mm:10,module_width:2,show_text:true,text:'{{campo}}'},
  code93:{label:'Code 93',type:'code93',x_mm:3,y_mm:3,bar_height_mm:10,module_width:2,show_text:true,text:'{{campo}}'},
  ean13:{label:'EAN-13',type:'ean13',x_mm:3,y_mm:3,bar_height_mm:12,module_width:2,show_text:true,text:'{{campo}}'},
  qrcode:{label:'QR Code',type:'qrcode',x_mm:3,y_mm:3,magnification:4,text:'12345678'},
  datamatrix:{label:'Data Matrix',type:'datamatrix',x_mm:3,y_mm:3,magnification:5,text:'12345678'},
  box:{label:'Rectangle',type:'box',x_mm:2,y_mm:2,width_mm:20,height_mm:12,thickness_mm:0.3},
  ellipse:{label:'Ellipse',type:'ellipse',x_mm:2,y_mm:2,width_mm:20,height_mm:12,thickness_mm:0.3},
  inverse:{label:'Inverse',type:'inverse',x_mm:2,y_mm:2,width_mm:20,height_mm:12},
  line:{label:'Line',type:'line',x_mm:2,y_mm:10,width_mm:20,height_mm:0,thickness_mm:0.3},
  // RFID Encoder: defaults live in rfid-encoder.js so printing, the dialog and the insert menu share them.
  get rfid(){return window.RfidEncoder?.defaults();},
};
let textClickTimer=null,textClickGeneration=0;
function cancelTextClick(){clearTimeout(textClickTimer);textClickGeneration++;}
function editorHitRasterTemplate(template){
  const dpi=Number(template?.dpi)||203;
  const count=template?.elements?.length||0;
  if(!(dpi>96)||count<8)return template;
  return {...template,dpi:96};
}
function textCharIndexAtPoint(svg,index,clientX,clientY){
  // Formatted text renders one <text> per character run (data-char-start = its offset in the text), so test every node.
  const nodes=svg?[...svg.querySelectorAll('[data-label-element="'+index+'"] text')]:[];
  if(!nodes.length)return -1;
  const pt=svg.createSVGPoint();pt.x=clientX;pt.y=clientY;
  // Plain multiline text draws one <text> per line without data-char-start: find where each line begins in the whole text.
  const text=String(editing?.elements?.[index]?.text??'');let from=0;
  for(const node of nodes){
    let start=Number(node.dataset.charStart)||0;
    if(node.dataset.charStart===undefined){const content=node.textContent,at=text.indexOf(content,from);start=at>=0?at:from;from=start+content.length;}
    try{const matrix=node.getScreenCTM();if(!matrix)continue;const local=node.getCharNumAtPosition(pt.matrixTransform(matrix.inverse()));if(local>=0)return start+local;}catch{}
  }
  return -1;
}
// Caret position under the pointer measured on the open textarea, which is what the user sees (the hidden SVG text is not redrawn on each keystroke).
// Returns -1 outside the editor box. Rotated, effect and mixed-style text is drawn differently and keeps the SVG lookup.
function canvasTextEditorCaretAtPoint(input,element,clientX,clientY){
  if(!input||element?.text_runs?.length||element?.text_effect||Number(element?.rotation_deg)||element?.flip_x||element?.flip_y)return -1;
  const rect=input.getBoundingClientRect();
  if(!(rect.width>0&&rect.height>0)||clientX<rect.left||clientX>rect.right||clientY<rect.top||clientY>rect.bottom)return -1;
  const context=document.createElement('canvas').getContext('2d');context.font=input.style.fontWeight+' '+input.style.fontSize+' '+input.style.fontFamily;
  const x=(clientX-rect.left)*input.offsetWidth/rect.width,y=(clientY-rect.top)*input.offsetHeight/rect.height;
  const lines=input.value.split('\n'),row=Math.max(0,Math.min(lines.length-1,Math.floor(y/(parseFloat(input.style.lineHeight)||input.offsetHeight/lines.length))));
  const line=lines[row],spare=input.clientWidth-context.measureText(line).width,left=input.style.textAlign==='center'?spare/2:input.style.textAlign==='right'?spare:0;
  // Step by grapheme so the caret never lands between a Thai consonant and its vowel or tone mark.
  const ends=[0];for(const part of new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(line))ends.push(part.index+part.segment.length);
  let best=0,distance=Infinity;
  for(const end of ends){const d=Math.abs(left+context.measureText(line.slice(0,end)).width-x);if(d<distance){distance=d;best=end;}}
  return lines.slice(0,row).reduce((total,item)=>total+item.length+1,0)+best;
}
function labelMmDeltaFromScreenPixels(svg,originClientX,originClientY,deltaX,deltaY){
  const a=clientToMm({clientX:originClientX,clientY:originClientY},svg),b=clientToMm({clientX:originClientX+deltaX,clientY:originClientY+deltaY},svg);
  if(!a||!b)return null;
  return {x:b.x-a.x,y:b.y-a.y};
}
function nudgeTextElementByPaperCaretDelta(element,svg,deltaX,deltaY,anchorClientX,anchorClientY){
  if(!element||element.type!=='text'||!svg)return false;
  const delta=labelMmDeltaFromScreenPixels(svg,anchorClientX,anchorClientY,deltaX,deltaY);
  if(!delta)return false;
  element.x_mm=snapVal(Number(element.x_mm||0)+delta.x);
  element.y_mm=snapVal(Number(element.y_mm||0)+delta.y);
  return true;
}
function alignTextInkOriginToLabelPoint(element,pointLabelMm){
  if(!element||element.type!=='text'||!pointLabelMm)return;
  const margin=editing?.margin_mm||{left:0,top:0};
  const origin=window.LabelPreview?.textInkOriginLabelMm?.(element,String(element.text??''),margin);
  if(!origin)return;
  element.x_mm=snapVal(Number(element.x_mm||0)+(pointLabelMm.x-origin.x));
  element.y_mm=snapVal(Number(element.y_mm||0)+(pointLabelMm.y-origin.y));
}
// Vertical band that holds any ink of a rasterised object. A glyph cell reaches the full font box, so hovering above or below the letters inside it must not count as text.
function rasterPointInInkRows(canvas,svg,clientX,clientY){
  if(!canvas||!svg)return true;
  const point=clientToMm({clientX,clientY},svg),view=svg.viewBox.baseVal;
  if(!point||!view.width||!view.height)return true;
  if(!canvas.__inkRows){
    const {width,height}=canvas,data=canvas.getContext('2d').getImageData(0,0,width,height).data;let min=-1,max=-1;
    for(let y=0;y<height;y++){for(let x=0;x<width;x++){const i=(y*width+x)*4;if(data[i+3]>0&&data[i]*.299+data[i+1]*.587+data[i+2]*.114<150){if(min<0)min=y;max=y;break;}}}
    canvas.__inkRows={min,max};
  }
  const rows=canvas.__inkRows;if(rows.min<0)return true;
  const py=Math.floor((point.y-view.y)/view.height*canvas.height);
  return py>=rows.min&&py<=rows.max;
}
function rasterSampleIsInk(canvas,svg,clientX,clientY){
  if(!canvas||!svg)return false;
  const point=clientToMm({clientX,clientY},svg),view=svg.viewBox.baseVal;
  if(!point||!view.width||!view.height)return false;
  const px=Math.floor((point.x-view.x)/view.width*canvas.width),py=Math.floor((point.y-view.y)/view.height*canvas.height);
  if(px<0||py<0||px>=canvas.width||py>=canvas.height)return false;
  const pixel=canvas.getContext('2d').getImageData(px,py,1,1).data;
  return pixel[0]*.299+pixel[1]*.587+pixel[2]*.114<150;
}
// SVG counts the whole line box as the character, including the blank space above and below the letters. Only the
// height the letters really cover counts as the text; the rest of the frame drags the object.
let glyphMeasureContext=null;
function pointInGlyphBand(svg,index,clientX,clientY){
  for(const node of svg?.querySelectorAll('[data-label-element="'+index+'"] text')||[]){
    try{
      const matrix=node.getScreenCTM(),text=node.textContent;if(!matrix||!text)continue;
      const point=new DOMPoint(clientX,clientY).matrixTransform(matrix.inverse());
      if(node.getCharNumAtPosition(point)<0)continue;
      const style=getComputedStyle(node),size=parseFloat(style.fontSize);
      glyphMeasureContext||=document.createElement('canvas').getContext('2d');
      glyphMeasureContext.font=`${style.fontStyle} ${style.fontWeight} 100px ${style.fontFamily}`;
      const measure=glyphMeasureContext.measureText(text),baseline=node.getStartPositionOfChar(0).y,scale=size/100,pad=size*.04;
      if(point.y>=baseline-measure.actualBoundingBoxAscent*scale-pad&&point.y<=baseline+measure.actualBoundingBoxDescent*scale+pad)return true;
    }catch{return true;}
  }
  return false;
}
function textClickTargetsGlyph(svg,index,clientX,clientY){
  return textCharIndexAtPoint(svg,index,clientX,clientY)>=0&&pointInGlyphBand(svg,index,clientX,clientY);
}
async function editTextAtInk(index,x,y,token){
 const element=editing?.elements[index],svg=liveOverlay();if(element?.type!=='text'||!svg||!editorSelection.has(index))return;
 if(token!==textClickGeneration||editing?.elements[index]!==element||document.querySelector('dialog[open]'))return;
 const char=textCharIndexAtPoint(svg,index,x,y);
 if(char<0||element.locked)return;
 focusTextProperty(index,false,null,char+1,x,y);
}
function editorTextSelectionFrame(svg,index,element){
  if(!svg||!editing||!window.LabelPreview?.computeBoxes||element?.type!=='text')return null;
  const box=window.LabelPreview.computeBoxes(editing,sampleData(editing)).find(entry=>entry.index===index);
  if(!box)return null;
  return fitTextSelectionBounds({...box},element,svg);
}
function labelFrameToScreen(svg,frame){
  const ctm=svg?.getScreenCTM?.();
  if(!frame||!ctm)return null;
  const p1=svg.createSVGPoint(),p2=svg.createSVGPoint();
  p1.x=frame.x;p1.y=frame.y;
  p2.x=frame.x+frame.w;p2.y=frame.y+frame.h;
  const a=p1.matrixTransform(ctm),b=p2.matrixTransform(ctm);
  return {frame,left:Math.min(a.x,b.x),top:Math.min(a.y,b.y),width:Math.abs(b.x-a.x),height:Math.abs(b.y-a.y)};
}
function editorTextFrameScreen(svg,index,element){return labelFrameToScreen(svg,editorTextSelectionFrame(svg,index,element));}
function textBackgroundInnerFrameLabelMm(element,text){
  const fn=window.LabelPreview?.textBackgroundFrameLabelMm;
  if(!fn||element?.type!=='text')return null;
  return fn(element,text,editing?.margin_mm||{left:0,top:0});
}
function canvasTextInputScreenTopFromViewFrame(svg,element,inputValue,measureContext,input,textNode){
  const margin=editing?.margin_mm||{left:0,top:0};
  const origin=window.LabelPreview?.textInkOriginLabelMm?.(element,String(inputValue??''),margin);
  if(!origin||!svg||!measureContext||!input)return null;
  const ctm=svg.getScreenCTM();
  if(!ctm)return null;
  const metrics=measureContext.measureText(String(inputValue??'')||'Ag');
  const fontPx=parseFloat(input.style.fontSize)||16;
  const fontAsc=metrics.fontBoundingBoxAscent||fontPx*.8;
  const inkAsc=metrics.actualBoundingBoxAscent||fontAsc;
  const clipTop=Math.max(0,fontAsc-inkAsc);
  const lift=window.LabelPreview?.textBackgroundEditPaperLiftMm?.(origin.fontSizeMm??(Number(element.font_size_pt)||9)*25.4/72)??0;
  const pText=svg.createSVGPoint();
  pText.x=0;
  pText.y=origin.y-lift;
  const sText=pText.matrixTransform(ctm);
  return sText.y-clipTop;
}
// measureText treats a line break as a space, so multiline text must be measured line by line.
function canvasTextWidestLine(measureContext,value){return Math.max(...String(value||' ').split('\n').map(line=>measureContext.measureText(line||' ').width));}
function canvasTextInputScreenLeftFromViewFrame(svg,element,inputValue,measureContext,textNode){
  const margin=editing?.margin_mm||{left:0,top:0};
  const origin=window.LabelPreview?.textInkOriginLabelMm?.(element,String(inputValue??''),margin);
  if(!origin||!svg||!measureContext||!textNode)return null;
  const ctm=svg.getScreenCTM();
  if(!ctm)return null;
  const metrics=measureContext.measureText(String(inputValue??'')||'Ag');
  const textCtm=textNode.getScreenCTM?.();
  const sy=textCtm?Math.hypot(textCtm.c,textCtm.d):Math.hypot(ctm.c,ctm.d);
  const align=element.text_align||'left';
  const advance=canvasTextWidestLine(measureContext,inputValue)/Math.max(.05,sy);
  let xLabel=origin.x;
  if(align==='center'||align==='middle')xLabel-=advance/2;
  else if(align==='right'||align==='end')xLabel-=advance;
  const pText=svg.createSVGPoint();
  pText.x=xLabel;
  pText.y=0;
  return pText.matrixTransform(ctm).x;
}
function editorTextBackgroundInnerScreen(svg,index,element){
  const rect=svg?.querySelector(`[data-label-element="${index}"] [data-text-background="true"]`);
  const matrix=rect?.getScreenCTM?.();
  if(rect&&matrix){
    const box=rect.getBBox();
    const p1=svg.createSVGPoint(),p2=svg.createSVGPoint();
    p1.x=box.x;p1.y=box.y;p2.x=box.x+box.width;p2.y=box.y+box.height;
    const a=p1.matrixTransform(matrix),b=p2.matrixTransform(matrix);
    return {left:Math.min(a.x,b.x),top:Math.min(a.y,b.y),width:Math.abs(b.x-a.x),height:Math.abs(b.y-a.y)};
  }
  const inner=textBackgroundInnerFrameLabelMm(element,liveElementText(element)||' ');
  return labelFrameToScreen(svg,inner);
}
function editorTextBackgroundSelectionScreen(svg,index,element){
  const fitted=editorTextSelectionFrame(svg,index,element);
  if(fitted?.w>0&&fitted?.h>0)return labelFrameToScreen(svg,{x:fitted.x,y:fitted.y,w:fitted.w,h:fitted.h});
  return editorTextBackgroundInnerScreen(svg,index,element);
}
function syncCanvasTextEditorBackgroundSvg(svg,index,element,text){
  const value=String(text??'');
  const fill=element?.text_inverse?'#000':element?.text_background;
  const group=svg?.querySelector(`[data-label-element="${index}"]`);
  const previewNodes=group?.querySelectorAll('[data-text-background="true"]:not([data-text-background-live="true"])')||[];
  let live=group?.querySelector('[data-text-background-live="true"]');
  if(!svg||!group||!fill||fill==='none'||!value.length){
    if(live)live.style.visibility='hidden';
    previewNodes.forEach(node=>{node.style.visibility='';});
    return false;
  }
  const margin=editing?.margin_mm||{left:0,top:0};
  const paperTyping=document.getElementById('previewFrame')?.classList.contains('is-data-edit-text-editing')&&!!window.DataEditTool?.isActive?.();
  const frame=paperTyping
    ?window.LabelPreview?.textInkFrameLabelMm?.(element,value,margin)
    :window.LabelPreview?.textBackgroundFrameLabelMm?.(element,value,margin);
  if(!frame?.w){
    if(live)live.style.visibility='hidden';
    previewNodes.forEach(node=>{node.style.visibility='';});
    return false;
  }
  if(!live){
    live=document.createElementNS('http://www.w3.org/2000/svg','rect');
    live.setAttribute('data-text-background','true');
    live.setAttribute('data-text-background-live','true');
    group.prepend(live);
  }
  previewNodes.forEach(node=>{node.style.visibility='hidden';});
  live.setAttribute('x',frame.x);
  live.setAttribute('y',frame.y);
  live.setAttribute('width',frame.w);
  live.setAttribute('height',frame.h);
  live.setAttribute('fill',fill);
  live.style.visibility='';
  return true;
}
function applyCanvasTextEditorBackgroundFrame(svg,index,element,input,textNode){
  const text=input?.value??liveElementText(element);
  if(!input||!syncCanvasTextEditorBackgroundSvg(svg,index,element,text))return false;
  input.style.backgroundColor='transparent';
  input.style.paddingTop='0';
  return true;
}
function canvasTextCaretBox(metrics,advance,scaleX=1){
  const width=1/Math.max(.05,scaleX),hasInk=metrics.actualBoundingBoxAscent+metrics.actualBoundingBoxDescent>0;
  const left=hasInk?Math.max(0,-metrics.actualBoundingBoxLeft):0,right=hasInk?metrics.actualBoundingBoxRight+width:Math.max(width,metrics.width);
  return {x:Math.max(left,Math.min(advance,right-width)),y:hasInk?Math.max(0,metrics.fontBoundingBoxAscent-metrics.actualBoundingBoxAscent):0,width,height:hasInk?metrics.actualBoundingBoxAscent+metrics.actualBoundingBoxDescent:metrics.fontBoundingBoxAscent+metrics.fontBoundingBoxDescent};
}
function canvasTextCaretLineStyle(input,element,geometry,svg,index){
  const x=(geometry.x-(input.scrollLeft||0)),width=geometry.width;
  return {x,y:geometry.y-(input.scrollTop||0),width,height:geometry.height};
}
let pendingCanvasResizeCaret=null;
function canvasTextCaretForResize(index,selectionStart,selectionEnd,handleIndex){
  if(!Number.isInteger(index)||!Number.isInteger(selectionStart)||selectionStart!==selectionEnd||Number(handleIndex)!==index)return null;
  return selectionStart;
}
function applyDataEditFieldStyle(input){
  if(!window.DataEditTool?.isActive?.())return;
  if(input.id==='canvasBarcodeEditor'){
    input.style.background='#e31937';
    input.style.color='#fff';
    input.style.caretColor='#fff';
  }
}
function setBarcodeEditorValue(document,index,value,before){
  const element=document.elements[index],was=before?.elements?.[index],own=(object,key)=>!!object&&Object.prototype.hasOwnProperty.call(object,key);
  // Every key starts from the barcode as it was before the typing. The keys typed before a field was complete went into the value of the field
  // that the barcode shows, and a complete field that is typed over again must not stay in the barcode.
  if(was){
    for(const key of ['text','sourceTextSnapshot','dataSourceRefs']){if(own(was,key))element[key]=structuredClone(was[key]);else delete element[key];}
    if(element.barcode_spec)element.barcode_spec.text=was.barcode_spec?.text;
    for(const id of was.dataSourceRefs||[])if(own(before.sourceDefinitions,id))document.sourceDefinitions[id]=structuredClone(before.sourceDefinitions[id]);
  }
  const refs=element.dataSourceRefs||[],source=document.sourceDefinitions?.[refs[0]],name=source?.kind==='legacy'?source.config?.legacyName:source?.kind==='input'?source.config?.key:null;
  if(was&&name)for(const key of ['values','data_sources']){if(own(before[key],name))document[key][name]=structuredClone(before[key][name]);else if(document[key])delete document[key][name];}
  // A text with a field in it is the data of this barcode, never the value of the field that the barcode shows.
  if(/\{\{\s*[\w.\-]+\s*\}\}/.test(value)){
    if(element.barcode_spec)element.barcode_spec.text=value;else element.text=value;
    delete element.sourceTextSnapshot;return;
  }
  if(refs.length>1)throw Error('Edit combined data in Data Sources.');
  if(source?.name){
    if(source.kind==='embedded')source.config.value=value;
    else if(source.kind==='legacy'&&['constant','entry'].includes(source.config?.source?.type)){source.config.source.value=value;if(document.data_sources?.[source.config.legacyName])document.data_sources[source.config.legacyName].value=value;if(source.config.source.type==='entry'){document.values||={};document.values[source.config.legacyName]=value;}}
    else if(source.kind==='input'){document.values||={};document.values[source.config.key]=value;}
    else throw Error('This data source is calculated. Edit it in Data Sources.');
  }else{
    if(source&&source.kind!=='embedded')throw Error('This data source is calculated. Edit it in Data Sources.');
    element.text=value;if(element.barcode_spec)element.barcode_spec.text=value;
    if(source){source.config.value=value;element.sourceTextSnapshot=value;}
  }
}
function barcodeHumanReadableAt(svg,index,x,y){
  const element=editing?.elements?.[index];if(element?.locked||element?.enabled===false||element?.show_text===false||element?.barcode_spec?.show_text===false)return null;
  if(!window.isBarcodeElement?.(element))return null;
  return [...svg.querySelectorAll('[data-label-element="'+index+'"] text')].find(node=>{const r=node.getBoundingClientRect();return x>=r.left-2&&x<=r.right+2&&y>=r.top-2&&y<=r.bottom+2;})||null;
}
const barcodeClickPulse=new Map();
let barcodeHriEditTimer=null;
function cancelBarcodeHriEditTimer(){clearTimeout(barcodeHriEditTimer);barcodeHriEditTimer=null;}
window.cancelBarcodeHriEditTimer=cancelBarcodeHriEditTimer;
function scheduleBarcodeHriEdit(index,clientX){
  cancelBarcodeHriEditTimer();
  barcodeHriEditTimer=setTimeout(()=>{barcodeHriEditTimer=null;if(document.getElementById('canvasBarcodeEditor')?.dataset.elementIndex===String(index))return;focusBarcodeData(index,clientX);},400);
}
function openBarcodeOnDoubleClick(index){
  cancelBarcodeHriEditTimer();
  const element=editing?.elements?.[index];
  if(!element||element.locked||element.table_model||!window.isBarcodeElement?.(element))return false;
  cancelTextClick();
  document.getElementById('canvasBarcodeEditor')?.blur();
  if(!editorSelection.has(index)||editorSelection.size!==1)selectElement(index);
  window.openObjectProperties?.(index);
  queueMicrotask(()=>{const frame=el('previewFrame');frame?.focus({preventScroll:true});});
  return true;
}
function noteBarcodeClickPulse(index,clientX,clientY){
  const now=Date.now(),prev=barcodeClickPulse.get(index);
  if(prev&&now-prev.at<550&&Math.hypot(clientX-prev.x,clientY-prev.y)<12){
    barcodeClickPulse.delete(index);
    return true;
  }
  barcodeClickPulse.set(index,{at:now,x:clientX,y:clientY});
  return false;
}
function focusBarcodeData(index,clientX,caretIndex=null){
  document.getElementById('canvasBarcodeEditor')?.blur();
  const element=editing?.elements[index];if(!element||element.locked)return;
  const original=structuredClone(editing),input=document.createElement('input'),message=document.createElement('span'),caretHost=document.createElement('span'),caretLine=document.createElement('span');
  input.id='canvasBarcodeEditor';input.dataset.elementIndex=String(index);input.type='text';input.setAttribute('aria-label','Edit barcode data');input.value=String(liveElementText(element));input.autocomplete='off';input.spellcheck=false;
  input.style.cssText='position:fixed;z-index:100;box-sizing:border-box;min-width:0;min-height:0;border:0;border-radius:0;outline:0;background:transparent;color:#111;caret-color:transparent;padding:0;line-height:1;white-space:pre;';
  applyDataEditFieldStyle(input);
  message.id='canvasBarcodeError';input.setAttribute('aria-describedby',message.id);message.setAttribute('role','alert');message.style.cssText='position:fixed;z-index:102;background:#fff;color:#b42318;font:12px Segoe UI;padding:3px;';
  caretHost.id='canvasBarcodeCaret';caretHost.setAttribute('aria-hidden','true');caretHost.style.cssText='position:fixed;z-index:101;pointer-events:none;transform-origin:left top;';caretLine.id='canvasBarcodeCaretLine';caretLine.style.cssText='position:absolute;width:1px;background:#111;';caretHost.append(caretLine);
  const caretBlink=caretLine.animate?.([{opacity:1},{opacity:0}],{duration:1000,iterations:Infinity,easing:'steps(2,jump-none)'});
  const measureCanvas=document.createElement('canvas'),measureContext=measureCanvas.getContext('2d');
  let sequence=0,snapshot=false,closed=false,dataEditEscapeToSelect=false,pending=Promise.resolve(),textNode=null,textMatrix=null,screenScaleX=1,screenScaleY=1,fontPx=16,scaleX=1,rotation=0;
  const dataEditActive=!!window.DataEditTool?.isActive?.();
  function setMeasureFont(){if(!measureContext)return;measureContext.font=input.style.fontStyle+' '+input.style.fontWeight+' '+input.style.fontSize+' '+input.style.fontFamily;if('letterSpacing'in measureContext)measureContext.letterSpacing=input.style.letterSpacing;}
  function measureFont(style){fontPx=(parseFloat(style?.fontSize)||16)*screenScaleY;input.style.fontFamily=style?.fontFamily||'Arial,sans-serif';input.style.fontWeight=style?.fontWeight||'400';input.style.fontStyle=style?.fontStyle||'normal';input.style.fontSize=fontPx+'px';input.style.letterSpacing=style?.letterSpacing||'normal';input.style.transform='rotate('+rotation+'rad) scaleX('+scaleX+')';setMeasureFont();}
  // Barcode data can be italic too; this copy stays local because the text editor's helper is not in scope here.
  function applyItalicSkew(){const italic=!!editing?.elements?.[index]?.italic;const tf=(input.style.transform||'').replace(/\s*translateX\([^)]*\)/,'').replace(/\s*skewX\([^)]*\)/,'');input.style.transformOrigin='left top';input.style.transform=(tf+(italic?' skewX(-14deg)':'')).trim();}
  function position(){
    const svg=liveOverlay(),nodes=[...svg?.querySelectorAll('[data-label-element="'+index+'"] text')||[]];textNode=nodes[0]||null;
    if(!textNode){
      const group=svg?.querySelector('[data-label-element="'+index+'"]'),hit=svg?.querySelector('.hit[data-hit="'+index+'"]');
      const r=group?.getBoundingClientRect()||hit?.getBoundingClientRect();if(!r)return;
      input.style.fontFamily='Segoe UI,sans-serif';input.style.fontSize='14px';input.style.fontWeight='400';input.style.transform='none';
      input.style.left=(r.left+4)+'px';input.style.top=(r.top+4)+'px';input.style.width=Math.max(24,r.width-8)+'px';input.style.height=Math.max(20,r.height-8)+'px';
      input.style.lineHeight='20px';input.style.clipPath='';message.style.left=r.left+'px';message.style.top=(r.bottom+6)+'px';caretHost.hidden=true;return;
    }
    textMatrix=textNode.getScreenCTM();const r=textNode.getBoundingClientRect(),style=getComputedStyle(textNode);screenScaleX=textMatrix?Math.hypot(textMatrix.a,textMatrix.b):1;screenScaleY=textMatrix?Math.hypot(textMatrix.c,textMatrix.d):1;if(!(screenScaleX>0&&screenScaleY>0))return;
    scaleX=Math.max(.05,screenScaleX/screenScaleY);rotation=textMatrix?Math.atan2(textMatrix.b,textMatrix.a):0;measureFont(style);
    const baseline=svgTextAlphabeticBaseline(textNode),metrics=measureContext?.measureText(input.value||'Ag'),ascent=metrics?.fontBoundingBoxAscent||fontPx*.8,descent=metrics?.fontBoundingBoxDescent||fontPx*.2;
    input.style.lineHeight=(ascent+descent)+'px';input.style.height=(ascent+descent)+'px';
    const baselinePoint=svg.createSVGPoint();baselinePoint.x=baseline.x;baselinePoint.y=baseline.y;const screenBaseline=baselinePoint.matrixTransform(textMatrix);
    input.style.left=screenBaseline.x+'px';input.style.top=(screenBaseline.y-ascent)+'px';applyItalicSkew();
    const measuredWidth=metrics?.width||r.width/Math.max(.05,screenScaleX);input.style.width=Math.max(24,r.width/Math.max(.05,screenScaleX),measuredWidth+4)+'px';
    if(metrics){const decorated=!!(editing?.elements?.[index]?.underline||editing?.elements?.[index]?.strike),clipTop=Math.max(0,ascent-metrics.actualBoundingBoxAscent),clipBottom=decorated?0:Math.max(0,descent-metrics.actualBoundingBoxDescent);input.style.clipPath='inset('+clipTop+'px 0 '+clipBottom+'px 0)';}
    message.style.left=r.left+'px';message.style.top=r.bottom+6+'px';nodes.forEach(text=>text.style.visibility='hidden');syncCaret();
  }
  function syncCaret(){
    if(!input.isConnected||!textNode?.isConnected||!measureContext)return;
    const visible=document.activeElement===input&&input.selectionStart===input.selectionEnd;caretHost.hidden=!visible;if(!visible)return;
    setMeasureFont();
    const metrics=measureContext.measureText(input.value||' '),prefix=measureContext.measureText(input.value.slice(0,input.selectionStart)).width,geometry=canvasTextCaretBox(metrics,prefix,scaleX);
    caretHost.style.left=input.style.left;caretHost.style.top=input.style.top;caretHost.style.transform=input.style.transform;caretHost.style.color=input.style.color;
    caretLine.style.left=(geometry.x-input.scrollLeft)+'px';caretLine.style.top=(geometry.y-input.scrollTop)+'px';caretLine.style.height=geometry.height+'px';
  }
  async function apply(){const token=++sequence,value=input.value;try{
    if(!value||/[\r\n]/.test(value))throw Error('Enter valid barcode data.');
    // A text with a field in it cannot be checked here: what is encoded is the value of each record.
    let encoded=null,bars=null;const target=editing.elements[index],field=/\{\{\s*[\w.\-]+\s*\}\}/.test(value);
    if(field);else if(target.barcode_spec){encoded=await window.zebra.barcodeEncode({...target.barcode_spec,text:value});if(!encoded.ok)throw Error(encoded.error||'Invalid barcode data');bars=await window.zebra.barcodeEncode({...target.barcode_spec,text:value,show_text:false});if(!bars.ok)throw Error(bars.error||'Invalid barcode data');}
    else if(['qrcode','datamatrix'].includes(target.type)){
      if(!String(value).trim())throw Error('Enter valid barcode data.');
    }else {if(['code39','code93'].includes(target.type)&&/[^0-9A-Z\-. $/+%]/.test(value))throw Error('Use uppercase letters, digits or valid Code 39/93 symbols.');if(target.type==='ean13'&&(!/^\d{12,13}$/.test(value)||value.length===13&&Number(value[12])!==window.Barcode.ean13CheckDigit(value.slice(0,12))))throw Error('Enter 12 digits or 13 digits with a valid check digit.');if(target.type==='barcode128'&&/[^\x20-\x7e]/.test(value))throw Error('Code 128 requires printable ASCII characters.');const fn=({barcode128:'code128SVG',code39:'code39SVG',code93:'code93SVG',ean13:'ean13SVG'})[target.type];if(!window.Barcode[fn](value,0,0,10,1))throw Error('Invalid barcode data for '+target.type);}
    if(closed||token!==sequence)return;
    const candidate=structuredClone(editing);setBarcodeEditorValue(candidate,index,value,original);
    if(!snapshot){pushSnapshot();snapshot=true;}
    Object.assign(editing,candidate);if(encoded)Object.assign(editing.elements[index],{bitmap_width:encoded.bitmap_width,bitmap_height:encoded.bitmap_height,bitmap_hex:encoded.bitmap_hex,barcode_display_text:value,barcode_bars:{bitmap_width:bars.bitmap_width,bitmap_height:bars.bitmap_height,bitmap_hex:bars.bitmap_hex}});
    message.textContent='';input.removeAttribute('aria-invalid');renderEditorElements();touchEditor(true);drawEditorCanvas();position();
  }catch(error){if(closed||token!==sequence)return;message.textContent=error.message;input.setAttribute('aria-invalid','true');}}
  const outside=event=>{if(input.contains(event.target))return;const handle=event.target?.closest?.('.handle-hit[data-anchor]'),caret=canvasTextCaretForResize(index,input.selectionStart,input.selectionEnd,handle?.dataset.handle);pendingCanvasResizeCaret=caret===null?null:{index,caret};input.blur();};
  const physLetter=(event,letter)=>window.KeyboardPhysicalKey?.matchesPhysicalLetter?.(event,letter)??(String(event.key||'').toLowerCase()===letter);input.oninput=()=>{pending=apply();};input.onkeydown=event=>{event.stopPropagation();if(dataEditActive&&physLetter(event,'a')&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!input.value.trim()){event.preventDefault();dataEditEscapeToSelect=true;sequence++;pending=Promise.resolve();Object.assign(editing,original);input.value=String(liveElementText(editing.elements[index]));input.blur();return;}if(event.key==='Escape'){event.preventDefault();if(dataEditActive)dataEditEscapeToSelect=true;sequence++;pending=Promise.resolve();Object.assign(editing,original);input.value=String(liveElementText(editing.elements[index]));input.blur();}else if(event.key==='Enter'){event.preventDefault();void pending.then(()=>{if(input.getAttribute('aria-invalid')!=='true')input.blur();else input.focus();});}};
  input.addEventListener('dblclick',event=>{event.preventDefault();event.stopPropagation();input.blur();openBarcodeOnDoubleClick(index);});
  input.addEventListener('select',syncCaret);input.addEventListener('keyup',syncCaret);input.addEventListener('click',syncCaret);input.addEventListener('input',syncCaret);input.addEventListener('scroll',syncCaret);input.addEventListener('focus',syncCaret);document.addEventListener('selectionchange',syncCaret);
  input.onblur=async()=>{await pending;closed=true;sequence++;document.removeEventListener('pointerdown',outside,true);window.removeEventListener('resize',position);document.removeEventListener('scroll',position,true);document.removeEventListener('selectionchange',syncCaret);caretBlink?.cancel?.();input.remove();message.remove();caretHost.remove();touchEditor();renderEditorElements();drawEditorCanvas();void persistEditor();if(dataEditEscapeToSelect)window.CanvasHomeTools?.returnToSelectAfterDataEdit?.();};
  document.body.append(input,message,caretHost);rulerPointer=null;updateRulerPointerMarkers();position();input.focus();const rect=input.getBoundingClientRect(),localX=Number.isFinite(clientX)?(clientX-rect.left)/Math.max(.05,scaleX):null;let caret=input.value.length;if(localX!==null&&measureContext){setMeasureFont();caret=0;let previous=0;for(let i=1;i<=input.value.length;i++){const advance=measureContext.measureText(input.value.slice(0,i)).width;if(localX<(previous+advance)/2)break;caret=i;previous=advance;}}if(Number.isInteger(caretIndex))caret=Math.max(0,Math.min(input.value.length,caretIndex));input.setSelectionRange(caret,caret);syncCaret();document.addEventListener('pointerdown',outside,true);window.addEventListener('resize',position);document.addEventListener('scroll',position,true);
}
function focusTextScreenBounds(svg,index){
  if(!svg||!editing||!window.LabelPreview?.computeBoxes)return null;
  const box=window.LabelPreview.computeBoxes(editing,sampleData(editing)).find(entry=>entry.index===index);
  if(!box||!(box.w>0)||!(box.h>0))return null;
  const margin=editing.margin_mm||{},x=(Number(box.x)||0)+(Number(margin.left)||0),y=(Number(box.y)||0)+(Number(margin.top)||0);
  const ctm=svg.getScreenCTM();if(!ctm)return null;
  const pt=svg.createSVGPoint(),pt2=svg.createSVGPoint();
  pt.x=x;pt.y=y;pt2.x=x+box.w;pt2.y=y+box.h;
  const a=pt.matrixTransform(ctm),b=pt2.matrixTransform(ctm);
  return {left:a.x,top:a.y,width:Math.max(24,Math.abs(b.x-a.x)),height:Math.max(20,Math.abs(b.y-a.y)),right:Math.max(a.x,b.x),bottom:Math.max(a.y,b.y)};
}
const CANVAS_TEXT_INLINE_FORMAT_KEYS=new Set(['font_family','font_size_pt','bold','italic','underline','strike','text_inverse','stroke_color','fill_color','line_spacing']);
const CANVAS_TEXT_LAYOUT_FORMAT_KEYS=new Set(['text_align','text_wrap','text_auto_fit','vertical_align','text_box_width_mm','text_box_height_mm','line_spacing']);
function canvasTextFormatToolbarTarget(target){
  return !!target?.closest?.('.text-format-tools,.text-format-row,#ribbon-home,.ribbon-panel,.ribbon-tabs,button[data-text-format],label.format-font,label.format-size');
}
function focusTextProperty(index,selectText=true,initialText=null,caret=null,clientX=null,clientY=null,initialInsertionHistoryDepth=null){
  // A locked text is not typed in, whichever way it is asked for (click, key, menu), as a locked barcode or table cell is not.
  const element=editing?.elements?.[index];if(element?.type!=='text'||element.locked)return;
  if(window.LabelPreview?.hasScript?.(element)&&window.TextScriptTools)return window.TextScriptTools.open(index,{selectText,initialText:initialText??undefined,start:caret??undefined,end:caret??undefined});
  const clickToType=!!window.DataEditTool?.isActive?.();
  const previewFrame=document.getElementById('previewFrame');
  window.CanvasTextEditor?.commit?.();
  previewFrame?.classList.add('is-canvas-text-editing');
  const originalText=String(editing.elements[index]?.text??'');
  let dataEditPaperTyping=clickToType&&!originalText.trim();
  window.__dataEditNewTextElement=dataEditPaperTyping?element:null;
  if(clickToType){
    editorSel=null;
    editorSelection.clear();
    previewFrame?.classList.add('is-data-edit-text-editing');
    queueMicrotask(()=>{window.CanvasHomeTools?.syncButtons?.();document.dispatchEvent(new CustomEvent('data-edit-mode-changed',{detail:{active:!!window.DataEditTool?.isActive?.()}}));});
  }
  const svg=liveOverlay(),hit=svg?.querySelector('[data-hit="'+index+'"]'),textNodes=[...svg?.querySelectorAll('[data-label-element="'+index+'"] text')||[]];let textNode=textNodes[0];
  const paperTypingAnchor=dataEditPaperTyping&&svg&&Number.isFinite(clientX)&&Number.isFinite(clientY)?clientToMm({clientX,clientY},svg):null;
  const textBounds=textNode?.getBoundingClientRect(),hitBounds=hit?.getBoundingClientRect();
  let bounds=(hitBounds?.width||hitBounds?.height)?hitBounds:(textBounds?.width||textBounds?.height)?textBounds:null;
  if(!bounds||!(bounds.width||bounds.height))bounds=focusTextScreenBounds(svg,index);
  if((!bounds||!(bounds.width||bounds.height))&&clickToType&&Number.isFinite(clientX)&&Number.isFinite(clientY)){
    bounds={left:clientX,top:clientY,width:24,height:20,right:clientX+24,bottom:clientY+20};
  }
  if(!bounds||!(bounds.width||bounds.height)){
    previewFrame?.classList.remove('is-data-edit-text-editing','is-canvas-text-editing');
    return;
  }
  const input=document.createElement('textarea');input.id='canvasTextEditor';input.dataset.elementIndex=String(index);input.setAttribute('aria-label','Edit text');input.wrap='off';input.rows=1;input.autocomplete='off';input.spellcheck=false;
  const editDisplayText=initialText!==null?initialText:String(element.text??'');
  input.value=editDisplayText;
  const textStyle=textNode?getComputedStyle(textNode):null,box=textNode?.getBBox(),textMatrix=textNode?.getScreenCTM();
  const screenScaleX=textMatrix?Math.hypot(textMatrix.a,textMatrix.b):1,screenScaleY=textMatrix?Math.hypot(textMatrix.c,textMatrix.d):1;
  const scaleX=Math.max(.05,screenScaleX/Math.max(.05,screenScaleY)),rotationRad=textMatrix?Math.atan2(textMatrix.b,textMatrix.a):0;
  const fontPx=(parseFloat(textStyle?.fontSize)||18)*screenScaleY;
  // Replace the rendered SVG glyph while editing so the original and editable
  // text can never appear as two separate copies. Anchor the editor to the
  // glyph's screen bounds, not to the much larger selection rectangle.
  // Multi-run and effect text keep their rendered SVG glyphs visible (the textarea cannot draw mixed styles or curves).
  // The textarea then becomes transparent below so only one copy of the text shows, while its caret and selection stay live.
  const keepSvgGlyphs=!!(element.text_runs?.length||element.text_effect);
  for(const node of textNodes)node.style.visibility=keepSvgGlyphs?'':'hidden';
  input.style.cssText='position:fixed;z-index:100;box-sizing:border-box;min-width:0;min-height:0;background:transparent;color:#111;caret-color:#111;border:0;border-radius:0;outline:none;padding:0;font-family:'+(textStyle?.fontFamily||'Arial,sans-serif')+';font-size:'+fontPx+'px;font-weight:'+(textStyle?.fontWeight||'600')+';line-height:1;white-space:pre;resize:none;overflow:hidden;transform:rotate('+rotationRad+'rad) scaleX('+scaleX+');transform-origin:left top;';
  if(window.DataEditTool?.isActive?.())input.style.pointerEvents='none';
  applyDataEditFieldStyle(input);
  const initialWidth=Math.max(24,(textBounds?.width||bounds.width)/Math.max(.05,screenScaleX));
  const measureCanvas=document.createElement('canvas'),measureContext=measureCanvas.getContext('2d');
  measureContext.font=input.style.fontWeight+' '+input.style.fontSize+' '+input.style.fontFamily;
  if(textNode?.getScreenCTM?.()){
    const baselinePoint=svg.createSVGPoint();
    const initialMetrics=measureContext.measureText(input.value||'Ag');
    const initialBaseline=svgTextAlphabeticBaseline(textNode);
    baselinePoint.x=initialBaseline.x;baselinePoint.y=initialBaseline.y-(initialMetrics.fontBoundingBoxAscent||fontPx*.8)/Math.max(.05,screenScaleY);
    const screenBaseline=baselinePoint.matrixTransform(textNode.getScreenCTM());
    input.style.left=screenBaseline.x+'px';input.style.top=screenBaseline.y+'px';input.style.width=initialWidth+'px';input.style.height=Math.max(24,textBounds?.height||bounds.height)+'px';
  }else{
    input.style.fontFamily='Segoe UI,sans-serif';input.style.fontSize='14px';input.style.fontWeight='400';input.style.transform='none';
    input.style.left=(bounds.left+4)+'px';input.style.top=(bounds.top+4)+'px';input.style.width=Math.max(24,bounds.width-8)+'px';input.style.height=Math.max(20,bounds.height-8)+'px';input.style.lineHeight='20px';
  }
  const fitCaretToGlyph=()=>{
    if(!measureContext)return;
    measureContext.font=input.style.fontWeight+' '+input.style.fontSize+' '+input.style.fontFamily;
    const metrics=measureContext.measureText(input.value||'Ag');
    const ascent=metrics.fontBoundingBoxAscent||fontPx*.8,descent=metrics.fontBoundingBoxDescent||fontPx*.2;
    const lineCount=input.value.split('\n').length;
    const fillBg=element.text_inverse?'#000':(element.text_background||'');
    const paintsBackground=fillBg&&fillBg!=='none'&&String(input.value??'').length>0;
    if(paintsBackground&&lineCount===1)syncCanvasTextEditorBackgroundSvg(svg,index,element,input.value);
    else syncCanvasTextEditorBackgroundSvg(svg,index,element,'');
    input.style.backgroundColor='transparent';
    const lineHeight=lineCount>1?Math.max(ascent+descent,(parseFloat(input.style.fontSize)||fontPx)*(Number(element.line_spacing)||1.2)):Math.max(ascent+descent,(metrics.fontBoundingBoxAscent||ascent)+(metrics.fontBoundingBoxDescent||descent));
    input.rows=lineCount;input.style.lineHeight=lineHeight+'px';input.style.height=(lineHeight*lineCount)+'px';
    input.style.paddingTop='0';
    const liveElement=editing?.elements?.[index]||element,decorated=!!(liveElement.underline||liveElement.strike),clipTop=Math.max(0,ascent-metrics.actualBoundingBoxAscent),clipBottom=decorated?0:Math.max(0,descent-metrics.actualBoundingBoxDescent);
    input.style.clipPath=lineCount>1||paintsBackground?'none':'inset('+clipTop+'px 0 '+clipBottom+'px 0)';
  };
  fitCaretToGlyph();
  // Native carets follow the font advance, which can extend past a tight ink frame.
  const CANVAS_TEXT_CARET_COLOR='#111';
  const caretHost=document.createElement('span'),caretLine=document.createElement('span');caretHost.id='canvasTextCaret';caretHost.setAttribute('aria-hidden','true');caretHost.style.cssText='position:fixed;z-index:101;pointer-events:none;transform-origin:left top;';caretLine.style.cssText='position:absolute;background:'+CANVAS_TEXT_CARET_COLOR+';';caretHost.append(caretLine);
  const selectionHost=document.createElement('span'),selectionFill=document.createElement('span');selectionHost.id='canvasTextSelection';selectionHost.setAttribute('aria-hidden','true');selectionHost.hidden=true;selectionHost.style.cssText='position:fixed;z-index:100;pointer-events:none;transform-origin:left top;';selectionFill.style.cssText='position:absolute;background:#b3d7ff;border-radius:1px;';selectionHost.append(selectionFill);
  const caretBlink=caretLine.animate?.([{opacity:1},{opacity:0}],{duration:1000,iterations:Infinity,easing:'steps(2,jump-none)'});
  // Effect text (curved, wavy...) places each glyph on its own path, so the caret and the selection follow those glyphs.
  let effectCaretEl=null,effectSelHost=null;
  const effectTextActive=()=>!!editing?.elements?.[index]?.text_effect&&!input.value.includes('\n');
  const syncEffectCaret=()=>{
    if(!effectCaretEl){
      if(!document.getElementById('qlabelEffectEditorStyle')){const style=document.createElement('style');style.id='qlabelEffectEditorStyle';style.textContent='#canvasTextEditor.effect-text-editor::selection{background:transparent;color:transparent}';document.head.append(style);}
      effectCaretEl=document.createElement('div');effectCaretEl.style.cssText='position:fixed;z-index:103;width:1.5px;background:#111;pointer-events:none';effectCaretEl.animate?.([{opacity:1},{opacity:1,offset:.49},{opacity:0,offset:.5},{opacity:0}],{duration:1000,iterations:Infinity});
      effectSelHost=document.createElement('div');effectSelHost.style.cssText='position:fixed;inset:0;z-index:101;pointer-events:none';document.body.append(effectSelHost,effectCaretEl);
    }
    input.classList.add('effect-text-editor');input.style.caretColor='transparent';
    const glyphs=[...svg.querySelectorAll('[data-label-element="'+index+'"] text')].map(node=>{const m=node.getScreenCTM(),k=m?Math.hypot(m.a,m.b):1,box=(()=>{try{return node.getBBox();}catch{return {width:0};}})();return{start:Number(node.dataset.charStart)||0,len:String(node.textContent).length,rect:node.getBoundingClientRect(),angle:m?Math.atan2(m.b,m.a)*180/Math.PI:0,cx:m?m.e:0,cy:m?m.f:0,half:box.width*k/2,fontPx:(parseFloat(node.getAttribute('font-size'))||0)*k};});
    const a=Math.min(input.selectionStart,input.selectionEnd),b=Math.max(input.selectionStart,input.selectionEnd);
    effectSelHost.replaceChildren();
    if(a!==b){for(const g of glyphs)if(g.start<b&&g.start+g.len>a){const box=document.createElement('div');box.style.cssText=`position:fixed;left:${g.rect.left}px;top:${g.rect.top}px;width:${Math.max(1,g.rect.width)}px;height:${Math.max(1,g.rect.height)}px;background:rgba(59,130,246,.28)`;effectSelHost.append(box);}}
    const before=glyphs.filter(g=>g.start+g.len<=a).at(-1),after=glyphs.find(g=>g.start>=a);
    const ref=before||after;
    effectCaretEl.hidden=a!==b||document.activeElement!==input||!ref;
    if(!effectCaretEl.hidden){
      // The glyph is rotated along the curve: an upright line of the glyph's own size, tilted by the same angle, at the glyph's leading/trailing edge.
      const rad=ref.angle*Math.PI/180,glyphH=Math.max(8,ref.fontPx*1.05),edge=(ref.half+1.5)*(before?1:-1),px=ref.cx+Math.cos(rad)*edge,py=ref.cy+Math.sin(rad)*edge;
      effectCaretEl.style.left=(px-.75)+'px';effectCaretEl.style.top=(py-glyphH/2)+'px';effectCaretEl.style.height=glyphH+'px';effectCaretEl.style.transformOrigin='50% 50%';effectCaretEl.style.transform='rotate('+ref.angle+'deg)';
    }
  };
  // The caret is drawn only after the pointer or the keyboard reaches the text itself. Opening the editor by selecting the object
  // focuses it, and a caret over the empty frame blinked for nothing.
  // The editor is usually opened by the same press that hit the glyphs, so it starts armed when that press was recent.
  // Paper typing (Data Edit clicked on empty paper) starts with its caret visible; a normal edit keeps the glyph-press rule.
  let caretArmed=clickToType||Date.now()-(window.__glyphPressAt||0)<1000;
  input.addEventListener('pointerdown',()=>{caretArmed=true;syncCaret();});
  // A press on the glyphs of this object (the canvas hit, not the editor box) arms the caret too.
  const armCaretOnGlyphs=event=>{if(event.target?.closest?.('.hit[data-hit="'+index+'"]')){caretArmed=true;syncCaret();}};
  document.addEventListener('pointerdown',armCaretOnGlyphs,true);
  input.addEventListener('keydown',()=>{caretArmed=true;});
  input.addEventListener('blur',()=>{caretArmed=false;});
  // An Inverse object above this text (earlier in the object order, overlapping it) inverts what is under it, so the text being
  // edited must show in white on the inverse, as it does on the label.
  const inverseCoversText=()=>{try{const boxes=window.LabelPreview.computeBoxes(editing,sampleData(editing)),mine=boxes.find(b=>b.index===index);if(!mine)return false;return boxes.some(b=>b.index<index&&editing.elements[b.index]?.type==='inverse'&&b.x<mine.x+mine.w&&b.x+b.w>mine.x&&b.y<mine.y+mine.h&&b.y+b.h>mine.y);}catch(e){return false;}};
  const syncCaret=()=>{
    // White text with difference blending: white on the black Inverse, black where the text runs past it onto white paper.
    // Text that is itself "white on black" (text_inverse) keeps its own white color; only an Inverse object above needs the blend.
    const coveredByInverse=inverseCoversText(),ownInverse=!!editing?.elements?.[index]?.text_inverse;
    input.style.color=ownInverse?'#fff':coveredByInverse?'#fff':'#111';
    if(keepSvgGlyphs)input.style.color='transparent';
    input.style.mixBlendMode=coveredByInverse&&!ownInverse?'difference':'normal';
    if(effectTextActive()){caretHost.hidden=true;selectionHost.hidden=true;syncEffectCaret();return;}
    if(effectCaretEl){effectCaretEl.hidden=true;effectSelHost.replaceChildren();input.classList.remove('effect-text-editor');}
    const nativeMultiline=input.value.includes('\n');
    // Mixed styles change glyph widths, so the single-font caret estimate would drift; let the textarea draw its own caret then.
    const useNativeCaret=nativeMultiline||!!(editing?.elements?.[index]?.text_runs?.length||editing?.elements?.[index]?.text_effect);
    input.classList.toggle('canvas-native-caret',useNativeCaret);
    input.style.caretColor=useNativeCaret?'#111':'transparent';
    const hasRange=input.selectionStart!==input.selectionEnd;
    const editorFocused=document.activeElement===input;
    caretHost.hidden=useNativeCaret||!editorFocused||hasRange||!caretArmed;
    measureContext.font=input.style.fontWeight+' '+input.style.fontSize+' '+input.style.fontFamily;
    const matrix=textNode?.getScreenCTM?.(),sx=matrix?Math.hypot(matrix.a,matrix.b)/Math.max(.05,Math.hypot(matrix.c,matrix.d)):1;
    if(hasRange&&!nativeMultiline){
      const start=Math.min(input.selectionStart,input.selectionEnd),end=Math.max(input.selectionStart,input.selectionEnd);
      const selectedText=input.value.slice(start,end)||' ';
      const lineMetrics=measureContext.measureText(selectedText);
      const prefixWidth=measureContext.measureText(input.value.slice(0,start)).width;
      const geometry=canvasTextCaretBox(lineMetrics,prefixWidth,sx);
      // The browser already paints the exact selection on the glyphs. Our own estimate (measured with one canvas font) landed up to a
      // character off and doubled the highlight, so it stays hidden.
      selectionHost.hidden=true;
      selectionHost.style.left=input.style.left;selectionHost.style.top=input.style.top;selectionHost.style.transform=input.style.transform;
      selectionFill.style.left=(geometry.x-input.scrollLeft)+'px';selectionFill.style.top=(geometry.y-input.scrollTop)+'px';
      selectionFill.style.width=Math.max(1,lineMetrics.width/Math.max(.05,sx))+'px';selectionFill.style.height=geometry.height+'px';
    }else selectionHost.hidden=true;
    if(caretHost.hidden)return;
    const metrics=measureContext.measureText(input.value||' ');
    const geometry=canvasTextCaretBox(metrics,measureContext.measureText(input.value.slice(0,input.selectionStart)).width,sx);
    const caretLineStyle=canvasTextCaretLineStyle(input,element,geometry,svg,index);
    caretHost.style.left=input.style.left;caretHost.style.top=input.style.top;caretHost.style.transform=input.style.transform;
    caretLine.style.left=caretLineStyle.x+'px';caretLine.style.top=caretLineStyle.y+'px';caretLine.style.width=caretLineStyle.width+'px';caretLine.style.height=caretLineStyle.height+'px';
    // Clip the unrotated caret to the visible editor, including its own padding.
    if(!Number(element.rotation_deg)){
      const rect=input.getBoundingClientRect(),top=parseFloat(input.style.top);
      if(rect.height>0&&Number.isFinite(top)){
        const y=Math.max(rect.top,Math.min(rect.bottom-1,top+caretLineStyle.y));
        caretLine.style.top=(y-top)+'px';
        caretLine.style.height=Math.max(1,Math.min(caretLineStyle.height,rect.bottom-y))+'px';
      }
    }
  };
  const syncBackgroundFrame=()=>{if(!input.isConnected)return;const target=editing?.elements?.[index];syncCanvasTextEditorBackgroundSvg(svg,index,target,input.value);fitCaretToGlyph();};
  for(const event of ['select','keyup','click','input','scroll','focus'])input.addEventListener(event,syncCaret);document.addEventListener('selectionchange',syncCaret);
  document.addEventListener('preview-updated',syncBackgroundFrame);
  const editorOverlay=svg.querySelector('[data-editor-overlay="'+index+'"]'),selectionRect=editorOverlay?.querySelector('.sel'),hitRect=editorOverlay?.querySelector('.hit[data-hit="'+index+'"]');
  if(editorOverlay&&clickToType)editorOverlay.style.visibility='hidden';
  let textBgFrame=null;
  const refreshDataEditTextBackground=()=>{
    textBgFrame=null;
    if(!input.isConnected||!clickToType)return;
    const target=editing?.elements?.[index];
    const fill=target?.text_inverse?'#000':'none';
    const showsBackground=String(input.value??'').length>0;
    if(!fill||fill==='none'||!showsBackground){input.style.backgroundColor='transparent';syncCanvasTextEditorBackgroundSvg(svg,index,target,'');return;}
    syncCanvasTextEditorBackgroundSvg(svg,index,target,input.value);
    input.style.backgroundColor='transparent';
    deferredDataEditCanvasDraw=true;
  };
  const scheduleDataEditTextBackground=()=>{if(textBgFrame===null)textBgFrame=requestAnimationFrame(refreshDataEditTextBackground);};
  let livePositionFrame=null,lastLiveTextMatrix='';
  const syncLiveTextPosition=()=>{
    livePositionFrame=null;
    if(!input.isConnected||!textNode?.isConnected)return;
    try{
      const matrix=textNode.getScreenCTM();if(!matrix)return;
      const matrixKey=[matrix.a,matrix.b,matrix.c,matrix.d,matrix.e,matrix.f].join(',');
      if(matrixKey===lastLiveTextMatrix){livePositionFrame=requestAnimationFrame(syncLiveTextPosition);return;}
      lastLiveTextMatrix=matrixKey;
      const sx=Math.hypot(matrix.a,matrix.b),sy=Math.hypot(matrix.c,matrix.d);if(!(sx>0&&sy>0))return;
      const style=getComputedStyle(textNode),fontSize=(parseFloat(style.fontSize)||18)*sy,scaleX=Math.max(.05,sx/sy),rotation=Math.atan2(matrix.b,matrix.a);
      input.style.fontSize=fontSize+'px';input.style.transform='rotate('+rotation+'rad) scaleX('+scaleX+')';applyItalicSkew();
      measureContext.font=input.style.fontWeight+' '+input.style.fontSize+' '+input.style.fontFamily;
      const target=editing?.elements?.[index];
      const fillBg=target?.text_inverse?'#000':(target?.text_background||'');
      const paintsBackground=fillBg&&fillBg!=='none'&&String(input.value??'').length>0&&!input.value.includes('\n');
      if(dataEditPaperTyping){
        syncLiveTextWidth();
        syncCaret();
      }else if(paintsBackground){
        syncLiveTextWidth();
        syncCaret();
      }else{
        const metrics=measureContext.measureText(input.value||'Ag'),box=textNode.getBBox(),point=svg.createSVGPoint();
        const glyphBaseline=svgTextAlphabeticBaseline(textNode);
        point.x=glyphBaseline.x;point.y=glyphBaseline.y-(metrics.fontBoundingBoxAscent||fontSize*.8)/sy;
        const screen=point.matrixTransform(matrix);
        input.style.left=screen.x+'px';input.style.top=screen.y+'px';
        syncLiveTextWidth();
        syncCaret();
      }
    }catch(error){console.debug('Could not reposition the live text editor:',error);}
    if(input.isConnected&&textNode.isConnected)livePositionFrame=requestAnimationFrame(syncLiveTextPosition);
  };
  const scheduleLiveTextPosition=()=>{if(livePositionFrame===null)livePositionFrame=requestAnimationFrame(syncLiveTextPosition);};
  const syncLiveTextWidth=()=>{
    if(!measureContext)return;
    measureContext.font=input.style.fontWeight+' '+input.style.fontSize+' '+input.style.fontFamily;
    const measured=Math.ceil(canvasTextWidestLine(measureContext,input.value))+2;
    input.style.width=Math.max(2,measured)+'px';fitCaretToGlyph();
    const textCtm=textNode?.getScreenCTM?.();
    if(textCtm&&textNode?.isConnected){
      const sy=Math.hypot(textCtm.c,textCtm.d),metrics=measureContext.measureText(input.value||' '),baseline=svgTextAlphabeticBaseline(textNode),point=svg.createSVGPoint();
      const anchor=textNode.getAttribute('text-anchor')||'start',advance=canvasTextWidestLine(measureContext,input.value)/Math.max(.05,sy);
      point.x=(parseFloat(textNode.getAttribute('x'))||0)-(anchor==='middle'?advance/2:anchor==='end'?advance:0);
      point.y=baseline.y-(metrics.fontBoundingBoxAscent||parseFloat(input.style.fontSize)*.8)/Math.max(.05,sy);
      const screen=point.matrixTransform(textCtm);input.style.left=screen.x+'px';input.style.top=screen.y+'px';
      // Per-character formatting draws one node per character, so a centred or right editor spans the drawn glyphs, not the first node.
      const styled=editing?.elements?.[index];
      if(styled?.text_runs?.length&&!Number(styled.rotation_deg)&&input.style.textAlign!=='left'){
        const rects=textNodes.map(node=>node.getBoundingClientRect()).filter(rect=>rect.width>0);
        if(rects.length){const left=Math.min(...rects.map(rect=>rect.left)),right=Math.max(...rects.map(rect=>rect.right)),stretch=Math.hypot(textCtm.a,textCtm.b)/Math.max(.05,sy);input.style.left=left+'px';input.style.width=((right-left)/Math.max(.05,stretch))+'px';}
      }
      if(dataEditPaperTyping){
        const viewTop=canvasTextInputScreenTopFromViewFrame(svg,element,input.value,measureContext,input,textNode);
        const viewLeft=canvasTextInputScreenLeftFromViewFrame(svg,element,input.value,measureContext,textNode);
        if(viewTop!=null)input.style.top=viewTop+'px';
        if(viewLeft!=null)input.style.left=viewLeft+'px';
      }
    }
    syncCaret();
    const target=editing?.elements?.[index];
    const fillBg=target?.text_inverse?'#000':(target?.text_background||'');
    const paintsBackground=fillBg&&fillBg!=='none'&&String(input.value??'').length>0&&!input.value.includes('\n');
    if(paintsBackground)syncCanvasTextEditorBackgroundSvg(svg,index,target,input.value);
    else syncCanvasTextEditorBackgroundSvg(svg,index,target,'');
    input.style.backgroundColor='transparent';
    const ctm=svg.getScreenCTM(),screenScale=ctm?Math.hypot(ctm.a,ctm.b):0;
    if(!selectionRect||!(screenScale>0))return;
    const fitted=target?editorTextSelectionFrame(svg,index,target):null;
    const liveInk=textInkBounds(svg,index,input.value||' ');
    if(!clickToType&&liveInk&&target&&textSelectionHugsInk(target)&&!paintsBackground&&!Number(target.rotation_deg)&&((Number(target.text_scale_x)||1)!==1||(Number(target.text_scale_y)||1)!==1)){
      const point=svg.createSVGPoint();point.x=liveInk.x;point.y=liveInk.y;
      const metrics=measureContext.measureText(input.value||'Ag'),clipTop=Math.max(0,(metrics.fontBoundingBoxAscent||0)-(metrics.actualBoundingBoxAscent||0));
      syncCaret();
    }
    const inkFrame=dataEditPaperTyping?window.LabelPreview?.textInkFrameLabelMm?.(target,String(input.value??''),editing?.margin_mm||{left:0,top:0}):null;
    const x=inkFrame?.w>0?inkFrame.x:(fitted?.x??liveInk?.x??(Number(selectionRect.getAttribute('x'))||0));
    const y=inkFrame?.w>0?inkFrame.y:(fitted?.y??liveInk?.y??(Number(selectionRect.getAttribute('y'))||0));
    const newWidth=Math.max(.3,inkFrame?.w>0?inkFrame.w:(fitted?.w??liveInk?.w??input.getBoundingClientRect().width/screenScale));
    const h=Math.max(.3,inkFrame?.w>0?inkFrame.h:(fitted?.h??liveInk?.h??(Number(selectionRect.getAttribute('height'))||.3)));
    selectionRect.setAttribute('x',x);selectionRect.setAttribute('y',y);selectionRect.setAttribute('width',newWidth);selectionRect.setAttribute('height',h);
    const outline=editorOverlay.querySelector('.hover-outline');if(outline){outline.setAttribute('x',x);outline.setAttribute('y',y);outline.setAttribute('width',newWidth);outline.setAttribute('height',h);}
    if(hitRect){hitRect.setAttribute('x',x);hitRect.setAttribute('y',y);hitRect.setAttribute('width',newWidth);hitRect.setAttribute('height',h);}
    const anchors={nw:[x,y],n:[x+newWidth/2,y],ne:[x+newWidth,y],e:[x+newWidth,y+h/2],se:[x+newWidth,y+h],s:[x+newWidth/2,y+h],sw:[x,y+h],w:[x,y+h/2]};
    editorOverlay.querySelectorAll('.handle-hit').forEach(handle=>{const pt=anchors[handle.dataset.anchor];if(!pt)return;if(handle.hasAttribute('cx')){handle.setAttribute('cx',pt[0]);handle.setAttribute('cy',pt[1]);}else{handle.setAttribute('x',pt[0]-.65);handle.setAttribute('y',pt[1]-.65);}});
    editorOverlay.querySelectorAll('.handle-dot').forEach(dot=>{const pt=anchors[dot.dataset.anchor];if(!pt)return;if(dot.hasAttribute('cx'))dot.setAttribute('cx',pt[0]);else dot.setAttribute('x',pt[0]-Number(dot.getAttribute('width'))/2);if(dot.hasAttribute('cy'))dot.setAttribute('cy',pt[1]);else dot.setAttribute('y',pt[1]-Number(dot.getAttribute('height'))/2);});
    editorOverlay.querySelectorAll('.rotation-hit,.rotation-dot').forEach(handle=>{handle.setAttribute('cx',x+newWidth/2);handle.setAttribute('cy',y-1.85);});
    editorOverlay.querySelectorAll('.rotation-stem').forEach(stem=>stem.setAttribute('d',`M ${x+newWidth/2} ${y} L ${x+newWidth/2} ${y-1.85}`));
    const floating=editorOverlay.querySelector('.line-controls');if(floating){floating.remove();const r=(Number(editing.elements[index].rotation_deg)||0)*Math.PI/180,pivot=liveInk?.rotationCenter||{x:x+newWidth/2,y:y+h/2},corners=[{x,y},{x:x+newWidth,y},{x:x+newWidth,y:y+h},{x,y:y+h}].map(p=>{const dx=p.x-pivot.x,dy=p.y-pivot.y;return{x:pivot.x+dx*Math.cos(r)-dy*Math.sin(r),y:pivot.y+dx*Math.sin(r)+dy*Math.cos(r)};});editorOverlay.insertAdjacentHTML('beforeend',window.LineControls.render([{x:Math.min(...corners.map(p=>p.x)),y:Math.min(...corners.map(p=>p.y))},{x:Math.max(...corners.map(p=>p.x)),y:Math.max(...corners.map(p=>p.y))}],index,screenScale,!!editing.elements[index].locked,{showEndpoints:false,kind:'text',showReset:window.TransformHistory?.has(editing.elements[index],index)}));bindLineSelectionControls(svg);}
    positionSelectionName(editorOverlay,{x,y,w:newWidth,h,rotationCenter:liveInk?.rotationCenter},editing.elements[index]);
  };
  const liveResizeObserver=new ResizeObserver(scheduleLiveTextPosition);liveResizeObserver.observe(previewFrame);liveResizeObserver.observe(svg);
  previewFrame?.addEventListener('wheel',scheduleLiveTextPosition,{passive:true});previewFrame?.addEventListener('scroll',scheduleLiveTextPosition,{passive:true});
  window.addEventListener('scroll',scheduleLiveTextPosition,true);
  const trackLiveTextPan=event=>{if(event.buttons)scheduleLiveTextPosition();};window.addEventListener('pointermove',trackLiveTextPan,{passive:true});
  let textSnapshotTaken=false,multilineFontApplied=false;
  const originalFont={font_family:element.font_family,font_size_pt:element.font_size_pt};
  input.addEventListener('input',()=>{
    if(!editing?.elements[index]||editing.elements[index].type!=='text')return;
    if(!textSnapshotTaken){if(initialInsertionHistoryDepth===null||undoStack.length!==initialInsertionHistoryDepth)pushSnapshot();textSnapshotTaken=true;}
    const target=editing.elements[index];
    // The legacy printer-font SVG path collapses line breaks. Keep its visible
    // font size while moving multiline text to the shared layout/print path.
    if(input.value.includes('\n')&&!target.font_family&&!target.text_wrap&&!target.text_runs&&!target.text_markup&&!target.text_effect){
      target.font_family=(textStyle?.fontFamily||'Arial').split(',')[0].replace(/["']/g,'').trim()||'Arial';
      target.font_size_pt=(parseFloat(textStyle?.fontSize)||Number(target.height_mm)||4.5)*72/25.4;
      multilineFontApplied=true;
    }
    const previousText=target.text;
    target.text=input.value;
    // Per-character formatting follows the characters when text is typed or deleted.
    if(target.text_runs?.length&&window.TextRuns){target.text_runs=window.TextRuns.adjustForEdit(target.text_runs,previousText,input.value);if(!target.text_runs.length)delete target.text_runs;refreshCanvasTextLayoutFromElement();}
    else if(target.text_effect)refreshCanvasTextLayoutFromElement();
    syncLiveTextWidth();
    if(dataEditPaperTyping&&Number.isFinite(clientX)&&Number.isFinite(clientY))alignPaperInkStartToClick();
    if(clickToType&&(target.text_background&&target.text_background!=='none'||target.text_inverse)){
      if(input.value.length>0)scheduleDataEditTextBackground();
      else input.style.backgroundColor='transparent';
    }
    touchEditor();
  });
  const refreshCanvasTextLayoutFromElement=()=>{
    const target=editing?.elements?.[index];
    if(!target||target.type!=='text'||!input.isConnected||!svg)return false;
    const group=svg.querySelector('[data-label-element="'+index+'"]');
    if(!group||!window.LabelPreview?.renderElement)return false;
    const data=sampleData(editing),dpi=Number(editing.dpi)||203,margin=editing.margin_mm||{left:0,top:0};
    const x=(Number(target.x_mm)||0)+Number(margin.left||0),y=(Number(target.y_mm)||0)+Number(margin.top||0);
    const box=window.LabelPreview.computeBoxes(editing,data).find(item=>item.index===index);
    // The data source still holds the text from before this keystroke; draw what is in the editor.
    const liveTarget=(target.text_runs?.length||target.text_effect)?{...target,dataSourceRefs:undefined,text:input.value}:target;
    let markup=window.LabelPreview.renderElement({...liveTarget,x_mm:x,y_mm:y},dpi,data,qrCache,{editorPlaceholders:true,designSheet:true,mode:'design'});
    if(box){
      const angle=Number(target.rotation_deg)||0,flipX=target.flip_x?-1:1,flipY=target.flip_y?-1:1;
      const pivotX=box.rotationCenter?.x??(box.x+(Number.isFinite(target.rotation_pivot_x_mm)?target.rotation_pivot_x_mm:box.w/2));
      const pivotY=box.rotationCenter?.y??(box.y+(Number.isFinite(target.rotation_pivot_y_mm)?target.rotation_pivot_y_mm:box.h/2));
      if(angle||flipX<0||flipY<0)markup=`<g transform="translate(${pivotX.toFixed(3)} ${pivotY.toFixed(3)}) rotate(${angle}) scale(${flipX} ${flipY}) translate(${(-pivotX).toFixed(3)} ${(-pivotY).toFixed(3)})">${markup}</g>`;
    }
    group.innerHTML=markup;
    textNodes.splice(0,textNodes.length,...group.querySelectorAll('text'));
    textNode=textNodes[0]||null;
    // With per-character formatting the textarea cannot show the styles, so the rendered text stays visible beneath a see-through textarea.
    const showRuns=!!(target.text_runs?.length||target.text_effect);
    textNodes.forEach(node=>{node.style.visibility=showRuns?'':'hidden';});
    lastLiveTextMatrix='';
    // A layout change (align, width) moves the text box itself, so the editor follows the box instead of the first click point.
    dataEditPaperTyping=false;
    const align=String(target.text_align||'left').toLowerCase();
    input.style.textAlign=align==='right'||align==='end'?'right':align==='center'||align==='middle'?'center':'left';
    applyTypographyFromElement();
    syncLiveTextWidth();
    syncLiveTextPosition();
    if(typeof syncCaret==='function')syncCaret();
    document.dispatchEvent(new Event('preview-updated'));
    return true;
  };
  // Italic is the same 14 degree skew as the SVG preview and the printed raster.
  function applyItalicSkew(){const italic=!!editing?.elements?.[index]?.italic;const tf=(input.style.transform||'').replace(/\s*translateX\([^)]*\)/,'').replace(/\s*skewX\([^)]*\)/,'');input.style.transformOrigin='left top';input.style.transform=(tf+(italic?' skewX(-14deg)':'')).trim();}
  const applyTypographyFromElement=()=>{
    const target=editing?.elements?.[index];if(!target||!input.isConnected)return;
    input.style.fontFamily=String(target.font_family||'Arial');
    input.style.fontWeight=target.bold?'700':'400';
    input.style.fontStyle='normal';applyItalicSkew();
    input.style.color=(target.text_runs?.length||target.text_effect)?'transparent':target.text_inverse?'#fff':'#111';
    const fillBg=target.text_inverse?'#000':(target.text_background||'');
    const showsBackground=String(input.value??'').length>0;
    if(showsBackground&&fillBg&&fillBg!=='none'&&!input.value.includes('\n'))syncCanvasTextEditorBackgroundSvg(svg,index,target,input.value);
    else syncCanvasTextEditorBackgroundSvg(svg,index,target,'');
    input.style.backgroundColor='transparent';
    input.style.textDecoration=[target.underline?'underline':'',target.strike?'line-through':''].filter(Boolean).join(' ')||'none';
    const matrix=textNode?.getScreenCTM?.(),sy=matrix?Math.hypot(matrix.c,matrix.d):screenScaleY;
    if(Number.isFinite(sy)&&sy>0)input.style.fontSize=((parseFloat(textNode&&getComputedStyle(textNode).fontSize)||Math.max(.1,Number(target.font_size_pt)||9)*25.4/72)*sy)+'px';
    fitCaretToGlyph();syncLiveTextWidth();syncCaret();
  };
  window.CanvasTextEditor={refresh:syncCaret,applyTypographyFromElement,refreshLayoutFromElement:refreshCanvasTextLayoutFromElement,scheduleBackgroundRefresh:scheduleDataEditTextBackground,syncBackgroundFrame,inlineFormatKeys:CANVAS_TEXT_INLINE_FORMAT_KEYS,layoutFormatKeys:CANVAS_TEXT_LAYOUT_FORMAT_KEYS,isRibbonTarget:canvasTextFormatToolbarTarget,getSelectionRange:()=>({start:input.selectionStart,end:input.selectionEnd}),restoreSelectionRange:(start,end)=>{input.setSelectionRange(start,end);syncCaret();},abandon:()=>{if(!input.isConnected||dismissingCanvasTextEditor)return;dismissCanvasTextEditor({abandon:true});},commit:()=>{if(!input.isConnected||dismissingCanvasTextEditor)return;dismissCanvasTextEditor();}};
  // Effect text: the textarea is not over the glyphs, so a click on a glyph moves the caret (double click selects the word) instead of closing the editor.
  let lastEffectGlyphClick=0;
  const effectGlyphClick=event=>{
    if(!effectTextActive()||event.button!==0||event.target?.closest?.('.handle-hit[data-anchor]'))return false;
    const hit=event.target?.closest?.('.hit[data-hit]');if(!hit||Number(hit.dataset.hit)!==index)return false;
    const glyphs=[...svg.querySelectorAll('[data-label-element="'+index+'"] text')].map(node=>({start:Number(node.dataset.charStart)||0,len:String(node.textContent).length,rect:node.getBoundingClientRect()}));
    if(!glyphs.length)return false;
    let best=glyphs[0],bestDistance=Infinity;
    for(const g of glyphs){const dx=Math.max(g.rect.left-event.clientX,0,event.clientX-g.rect.right),dy=Math.max(g.rect.top-event.clientY,0,event.clientY-g.rect.bottom),d=Math.hypot(dx,dy);if(d<bestDistance){bestDistance=d;best=g;}}
    let caretAt=event.clientX<best.rect.left+best.rect.width/2?best.start:best.start+best.len,from=caretAt,to=caretAt;
    const nowMs=performance.now(),isDouble=event.detail>=2||nowMs-lastEffectGlyphClick<450;lastEffectGlyphClick=isDouble?0:nowMs;
    if(isDouble){
      const value=input.value,pos=Math.min(best.start,Math.max(0,value.length-1));let found=null;
      if(typeof Intl!=='undefined'&&Intl.Segmenter){for(const part of new Intl.Segmenter(undefined,{granularity:'word'}).segment(value)){if(pos>=part.index&&pos<part.index+part.segment.length){found=part;break;}}}
      if(found){from=found.index;to=found.index+found.segment.length;}else{from=best.start;to=best.start+best.len;}
    }
    event.preventDefault();event.stopPropagation();
    input.focus({preventScroll:true});input.setSelectionRange(from,to);syncCaret();return true;
  };
  // input.blur() does nothing while focus sits in the ribbon (after a font size change); dismiss directly then.
  const closeEditorNow=()=>{if(document.activeElement===input)input.blur();else dismissCanvasTextEditor();};
  const finishOnOutsideClick=event=>{if(input.contains(event.target))return;if(canvasTextFormatToolbarTarget(event.target))return;if(effectGlyphClick(event))return;
    // Data Edit: a click on an existing object edits that object. Inside the text being edited it only moves the caret;
    // on another object the current editor commits first and then that object opens (never a new text box on top of it).
    if(clickToType&&event.button===0&&!event.altKey&&!event.shiftKey&&!event.ctrlKey&&!event.metaKey){
      const under=window.DataEditTool?.editableObjectAt?.(event);
      if(under){
        event.preventDefault();event.stopPropagation();
        if(under.index===index){const shown=canvasTextEditorCaretAtPoint(input,editing.elements[index],event.clientX,event.clientY),char=shown>=0?-1:textCharIndexAtPoint(svg,index,event.clientX,event.clientY),caret=shown>=0?shown:char>=0?char+1:input.value.length;input.focus({preventScroll:true});input.setSelectionRange(caret,caret);syncCaret();return;}
        pendingDataEditOpen={index:under.index,x:event.clientX,y:event.clientY};closeEditorNow();return;
      }
    }
    if(clickToType&&window.DataEditTool?.isPaperPlacementTarget?.(event)){const point=window.captureEditorPlacementPoint?.(event)||window.captureEditorPastePoint?.(event);if(point){if(!input.value.trim()&&!originalText.trim())cancelled=true;event.preventDefault();event.stopPropagation();pendingDataEditPaperPlacement={event,point};closeEditorNow();return;}}const handle=event.target?.closest?.('.handle-hit[data-anchor]'),caret=canvasTextCaretForResize(index,input.selectionStart,input.selectionEnd,handle?.dataset.handle);pendingCanvasResizeCaret=caret===null?null:{index,caret};input.blur();};window.addEventListener('pointerdown',finishOnOutsideClick,true);const keepEffectFocus=event=>{if(effectTextActive()&&event.button===0&&event.target?.closest?.('.hit[data-hit="'+index+'"]'))event.preventDefault();};window.addEventListener('mousedown',keepEffectFocus,true);
  // While the caret is showing, a double-click selects the clicked run of text between spaces and a third click selects all
  // of it. Thai has no spaces between words, so Chromium's own word selection is not used. The clicks can land on the editor
  // or on the object under it, so listen on the window.
  const selectOnMultiClick=event=>{
    if(!input.isConnected){window.removeEventListener('dblclick',selectOnMultiClick,true);window.removeEventListener('click',selectOnMultiClick,true);return;}
    const all=event.type==='click';
    if(all&&event.detail<3)return;
    if(event.target!==input&&window.DataEditTool?.editableObjectAt?.(event)?.index!==index)return;
    event.preventDefault();event.stopPropagation();input.focus({preventScroll:true});
    if(all)input.select();
    else{
      const text=input.value,shown=canvasTextEditorCaretAtPoint(input,editing.elements[index],event.clientX,event.clientY),hit=shown>=0?shown:textCharIndexAtPoint(svg,index,event.clientX,event.clientY);
      let at=Math.max(0,Math.min(text.length-1,hit>=0?hit:input.selectionStart));
      while(at>0&&/\s/.test(text[at]))at--;
      let start=at,end=at;
      while(start>0&&!/\s/.test(text[start-1]))start--;
      while(end<text.length&&!/\s/.test(text[end]))end++;
      input.setSelectionRange(start,end);
    }
    syncCaret();
  };
  window.addEventListener('dblclick',selectOnMultiClick,true);window.addEventListener('click',selectOnMultiClick,true);
  input.addEventListener('contextmenu',event=>{event.preventDefault();event.stopPropagation();const hit=liveOverlay()?.querySelector('.hit[data-hit="'+index+'"]');hit?.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2,clientX:event.clientX,clientY:event.clientY}));});
  input.addEventListener('click',event=>event.stopPropagation());
  let cancelled=false,dataEditEscapeToSelect=false,escapeDeselect=false;
  const clearDataEditSelection=()=>{if(!clickToType||!editing)return;editorSel=null;editorSelection.clear();renderEditorElements();drawEditorCanvas();};
  input.addEventListener('keydown',event=>{event.stopPropagation();if(event.isComposing||event.keyCode===229)return;const physA=window.KeyboardPhysicalKey?.matchesPhysicalLetter?.(event,'a')??event.key.toLowerCase()==='a';if((event.ctrlKey||event.metaKey)&&(event.code==='KeyA'||physA)){event.preventDefault();input.select();syncCaret();return;}if(clickToType&&physA&&!input.value.trim()&&!dataEditPaperTyping){event.preventDefault();dataEditEscapeToSelect=true;input.blur();return;}if(event.key==='Escape'){event.preventDefault();if(window.DataEditTool?.isActive?.())dataEditEscapeToSelect=true;else escapeDeselect=true;input.blur();return;}else if(event.key==='Enter'&&!event.shiftKey&&(!clickToType||event.ctrlKey||event.metaKey)){event.preventDefault();input.blur();}});
  let dismissingCanvasTextEditor=false;
  function dismissCanvasTextEditor({abandon=false}={}){
    if(dismissingCanvasTextEditor||!input.isConnected)return;
    dismissingCanvasTextEditor=true;
    window.removeEventListener('pointerdown',finishOnOutsideClick,true);window.removeEventListener('mousedown',keepEffectFocus,true);
    liveResizeObserver.disconnect();previewFrame?.removeEventListener('wheel',scheduleLiveTextPosition);previewFrame?.removeEventListener('scroll',scheduleLiveTextPosition);window.removeEventListener('scroll',scheduleLiveTextPosition,true);window.removeEventListener('pointermove',trackLiveTextPan);if(livePositionFrame!==null)cancelAnimationFrame(livePositionFrame);
    previewFrame?.classList.remove('is-data-edit-text-editing','is-canvas-text-editing');
    if(editorOverlay)editorOverlay.style.visibility='';
    svg?.querySelectorAll(`[data-label-element="${index}"] [data-text-background-live="true"]`).forEach(node=>node.remove());
    svg?.querySelectorAll(`[data-label-element="${index}"] [data-text-background="true"]`).forEach(node=>{node.style.visibility='';});
    document.removeEventListener('selectionchange',syncCaret);document.removeEventListener('pointerdown',armCaretOnGlyphs,true);document.removeEventListener('preview-updated',syncBackgroundFrame);caretBlink?.cancel();caretHost.remove();selectionHost.remove();effectCaretEl?.remove();effectSelHost?.remove();
    input.remove();for(const node of textNodes)node.style.visibility='';
    // The toolbar was last synced while the editor still existed, so Data Edit looked busy and its text tools stayed disabled.
    requestAnimationFrame(()=>document.dispatchEvent(new Event('editor-selection-changed')));
    if(abandon){
      deferredDataEditCanvasDraw=false;
      delete window.CanvasTextEditor;
      updateRulerPointerMarkers();
      return;
    }
    const commitValue=cancelled?originalText:input.value;
    if(editing?.elements[index]?.type!=='text'){delete window.CanvasTextEditor;return;}
    readEditorIntoDraft();
    const removeEmptyText=clickToType?!commitValue.trim():!cancelled&&!commitValue.trim();
    if(removeEmptyText){
      if((!textSnapshotTaken||clickToType)&&!(initialInsertionHistoryDepth!==null&&undoStack.length===initialInsertionHistoryDepth))pushSnapshot();
      editing.elements.splice(index,1);
      if(pendingDataEditOpen&&pendingDataEditOpen.index>index)pendingDataEditOpen.index--;
      window.ObjectNames?.compactSequential(editing.elements);
      editorSelection=new Set([...editorSelection].filter(i=>i!==index).map(i=>i>index?i-1:i));
      editorSel=editorSelection.size?[...editorSelection].at(-1):-1;
    }else{
      if(!textSnapshotTaken&&commitValue!==originalText)pushSnapshot();
      editing.elements[index].text=commitValue;
      if(clickToType)window.captureDataEditDraftFromText?.(editing.elements[index]);
      if(cancelled&&!clickToType&&multilineFontApplied)for(const key of ['font_family','font_size_pt']){if(originalFont[key]===undefined)delete editing.elements[index][key];else editing.elements[index][key]=originalFont[key];}
      // One Escape leaves the text and deselects the object (the text itself is kept).
      if((cancelled||escapeDeselect)&&!clickToType){editorSel=null;editorSelection.clear();}
    }
    if(clickToType){
      clearDataEditSelection();
    }
    if(dataEditEscapeToSelect){
      pendingDataEditPaperPlacement=null;
      window.CanvasHomeTools?.returnToSelectAfterDataEdit?.();
    }else if(clickToType)window.CanvasHomeTools?.syncButtons?.();
    refreshEditorUI();touchEditor();updateUndoButtons();void persistEditor();
    delete window.CanvasTextEditor;
    updateRulerPointerMarkers();
    if(deferredDataEditCanvasDraw){
      deferredDataEditCanvasDraw=false;
      drawEditorCanvas();
    }
    const pendingOpen=pendingDataEditOpen;pendingDataEditOpen=null;
    if(pendingOpen&&window.DataEditTool?.isActive?.()&&!dataEditEscapeToSelect&&editing?.elements?.[pendingOpen.index]){
      pendingDataEditPaperPlacement=null;
      queueMicrotask(()=>window.DataEditTool?.openAt?.(pendingOpen.index,pendingOpen.x,pendingOpen.y));
      return;
    }
    const pendingPaper=pendingDataEditPaperPlacement;
    if(pendingPaper&&window.DataEditTool?.isActive?.()&&!dataEditEscapeToSelect){
      pendingDataEditPaperPlacement=null;
      queueMicrotask(()=>window.DataEditTool?.openAtPaper?.(pendingPaper.event,pendingPaper.point));
    }
  }
  function shouldKeepCanvasTextEditorForFocus(target){
    return canvasTextFormatToolbarTarget(target)||!!target?.closest?.('.text-format-tools,.ocm-home-format');
  }
  input.addEventListener('blur',event=>{
    queueMicrotask(()=>{
      if(!input.isConnected||dismissingCanvasTextEditor)return;
      const next=event.relatedTarget||document.activeElement;
      if(shouldKeepCanvasTextEditorForFocus(next))return;
      dismissCanvasTextEditor();
    });
  });
  document.body.append(selectionHost,input,caretHost);rulerPointer=null;updateRulerPointerMarkers();
  applyTypographyFromElement();
  if(clickToType&&(element.text_background&&element.text_background!=='none'||element.text_inverse)){
    if(input.value.length>0)scheduleDataEditTextBackground();
    else input.style.backgroundColor='transparent';
  }
  syncLiveTextWidth();syncLiveTextPosition();input.focus({preventScroll:true});
  if(clickToType&&initialText===''){input.setSelectionRange(0,0);}
  else if(clickToType&&initialText===null){
    const at=caret!==null&&!String(element.text??'').includes('{{')?Math.max(0,Math.min(input.value.length,caret)):input.value.length;
    input.setSelectionRange(at,at);
  }
  else if(caret!==null&&initialText===null&&!String(element.text??'').includes('{{')){const at=Math.max(0,Math.min(input.value.length,caret));input.setSelectionRange(at,at);}
  else if(initialText===null&&selectText)input.select();
  else input.setSelectionRange(input.value.length,input.value.length);
  const alignPaperInkStartToClick=()=>{
    if(!dataEditPaperTyping||!paperTypingAnchor||!input.isConnected)return;
    const matrix=svg.getScreenCTM();if(!matrix)return;
    const anchor=svg.createSVGPoint();anchor.x=paperTypingAnchor.x;anchor.y=paperTypingAnchor.y;
    const screenAnchor=anchor.matrixTransform(matrix);
    for(let step=0;step<4;step++){
      syncLiveTextWidth();syncCaret();
      const inkLeft=input.getBoundingClientRect().left;
      const inkTop=input.getBoundingClientRect().top;
      const dx=screenAnchor.x-inkLeft,dy=screenAnchor.y-inkTop;
      if(Math.abs(dx)<.8&&Math.abs(dy)<.8)break;
      if(!nudgeTextElementByPaperCaretDelta(element,svg,dx,dy,screenAnchor.x,screenAnchor.y))break;
    }
  };
  syncCaret();
  document.dispatchEvent(new Event('editor-selection-changed'));
  if(dataEditPaperTyping&&Number.isFinite(clientX)&&Number.isFinite(clientY)){
    alignPaperInkStartToClick();
    requestAnimationFrame(alignPaperInkStartToClick);
  }
  if(clickToType){
    const ensureDataEditCaretFocus=()=>{if(!input.isConnected)return;input.focus({preventScroll:true});syncCaret();};
    requestAnimationFrame(ensureDataEditCaretFocus);
    queueMicrotask(ensureDataEditCaretFocus);
  }
}
function createInsertElementDraft(type,textValue=null){
  if(!insertElementDefaults[type])return null;
  const added={...insertElementDefaults[type]};
  if(textValue!==null&&Object.hasOwn(added,'text'))added.text=textValue;
  if(['barcode128','code39','code93','ean13'].includes(type)){
    if(textValue===null)added.text=type==='ean13'?'1234567890128':'12345678';
    added.show_text=true;
    added.module_width=Math.max(1,Math.round((Number(editing.dpi)||203)*.254/25.4));
    const box=window.LabelPreview.computeBoxes({...editing,elements:[added]},sampleData(editing))[0];
    added.bar_height_mm=Math.max(4,Math.min(25,(Number(box?.w)||25)*.42));
    added.hri_height_mm=Math.max(1.5,added.bar_height_mm*.28);
    added.font_family='Arial';added.font_size_pt=added.hri_height_mm*72/25.4;
    added.text_align='center';added.hri_align='center';added.text_auto_fit=true;
  }
  return added;
}
function insertEditorElement(type,point=null,textValue=null,options={}){
  if(!editing||!insertElementDefaults[type])return null;
  if(!options.skipHistory){readEditorIntoDraft();pushSnapshot();}
  const added=createInsertElementDraft(type,textValue);
  if(type==='text'&&activeInsertPayload?.kind==='tool')added.selection_top_inset_mm=5*25.4/96;
  if(type==='text'&&typeof window.getDataEditIdleDraft==='function'){
    const draftStyle=window.getDataEditIdleDraft();
    if(draftStyle)Object.assign(added,draftStyle);
  }
  if(point){
    const margin=editing.margin_mm||{};
    added.x_mm=Math.max(designPaperBounds().minX,snapVal(point.x-(Number(margin.left)||0)));
    added.y_mm=Math.max(designPaperBounds().minY,snapVal(point.y-(Number(margin.top)||0)));
    if(type==='text'&&options.alignInkToPoint)alignTextInkOriginToLabelPoint(added,point);
  }else placeNewElementAtBottom(added);
  editing.elements=editing.elements||[];
  if(added.type==='text'&&activeInsertPayload?.kind==='tool'&&activeInsertPayload.textStyle)Object.assign(added,activeInsertPayload.textStyle);
  window.ObjectNames?.assign(added,editing.elements);
  if(added.text!==undefined||added.barcode_spec?.text!==undefined)added.pendingSourceName=added.label;
  editing.elements.push(added);noteRecentObjectUsage(added);
  editorSel=editing.elements.length-1;editorSelection=new Set([editorSel]);
  if(!options.deferRender){renderEditorElements();drawEditorCanvas();updateEditorPreview();touchEditor();}
  if(type==='text'&&!options.skipTextFocus){
    const focusIndex=editorSel;
    const initialInsertionHistoryDepth=options.skipHistory?null:undoStack.length;
    requestAnimationFrame(()=>focusTextProperty(focusIndex,true,null,null,null,null,initialInsertionHistoryDepth));
  }
  return added;
}
window.insertEditorElement=insertEditorElement;
window.selectElement=selectElement;
window.focusTextProperty=focusTextProperty;
window.focusBarcodeData=focusBarcodeData;
window.openBarcodeOnDoubleClick=openBarcodeOnDoubleClick;
window.cancelTextClick=cancelTextClick;
window.liveOverlay=liveOverlay;
window.textGlyphUnderPoint=(index,x,y)=>{const svg=liveOverlay();return !!svg&&textClickTargetsGlyph(svg,index,x,y);};window.clearEditorObjectSelection=()=>{editorSel=null;editorSelection.clear();syncEditorSelectionRows();if(!updateCanvasSelection())drawEditorCanvas();};window.getEditorSel=()=>editorSel;window.getEditingTemplate=()=>editing;window.getUndoDepth=()=>undoStack.length;
window.TextScriptTools?.configure({
 template:()=>editing,indices:()=>{const input=document.getElementById('canvasTextEditor');return input?[Number(input.dataset.elementIndex)]:[...(editorSelection.size?editorSelection:Number.isInteger(editorSel)&&editorSel>=0?[editorSel]:[])];},svg:liveOverlay,snapshot:pushSnapshot,read:readEditorIntoDraft,undo,redo,
 full:()=>{renderEditorElements();drawEditorCanvas();},changed:touchEditor,save:()=>void persistEditor(),
 paint:index=>{
  const original=editing?.elements?.[index],svg=liveOverlay(),group=svg?.querySelector('[data-label-element="'+index+'"]');if(!original||!svg||!group)return;
  // Keep measured glyph/caret geometry while editing after all script styles have been removed. This override is never saved.
  const element=window.TextScriptTools.active(index)&&!window.LabelPreview.hasScript(original)?{...original,text_runs:[{start:0,end:String(original.text??'').length,script:'none'}]}:original;
  const view=element===original?editing:{...editing,elements:editing.elements.map((e,i)=>i===index?element:e)},data=sampleData(editing),margin=editing.margin_mm||{},boxes=window.LabelPreview.computeBoxes(view,data),box=boxes.find(b=>b.index===index);
  let markup=window.LabelPreview.renderElement({...element,x_mm:(Number(element.x_mm)||0)+(Number(margin.left)||0),y_mm:(Number(element.y_mm)||0)+(Number(margin.top)||0)},editing.dpi||203,data,qrCache,{mode:'design',editorPlaceholders:true});
  if(box){const angle=Number(element.rotation_deg)||0,fx=element.flip_x?-1:1,fy=element.flip_y?-1:1,pivot=box.rotationCenter||{x:box.x+box.w/2,y:box.y+box.h/2};if(angle||fx<0||fy<0)markup='<g transform="translate('+pivot.x+' '+pivot.y+') rotate('+angle+') scale('+fx+' '+fy+') translate('+(-pivot.x)+' '+(-pivot.y)+')">'+markup+'</g>';}
  group.innerHTML=markup;
  // Inverse copies reference this group with SVG <use>, so updating the source once keeps
  // Thai/complex-script layout, size and the inverted color exactly in sync.
  refreshOverflowHighlightFor(svg,index);
  svg._editorBoxes=boxes;editorSelectionChromeKey='';updateCanvasSelection();document.dispatchEvent(new Event('preview-updated'));
 }
});

// An Inverse object flips what is drawn above it, so a newly placed one must sit below every object it covers
// (under all of them when several overlap). Moves it in the stack and keeps it selected.
// While an Inverse is being dragged the label is not rebuilt, so show what it will invert right now: clipped, color-inverted copies of
// every other object are laid over the label inside the moving Inverse box. The next full redraw (on release) replaces them.
function updateLiveInversePreview(svg,item,box){
  if(!svg||!item||!box)return;
  const margin=editing?.margin_mm||{};
  let live=svg._liveInverse;
  if(!live||!live.rect.isConnected){
    // Built once per drag: the copies, clip and filter stay in the DOM and only the clip rectangle and filter region move each frame.
    const ns='http://www.w3.org/2000/svg';
    svg.querySelectorAll('[data-live-inverse],[data-live-inverse-defs]').forEach(node=>node.remove());
    svg.querySelectorAll('[data-inverse-element]').forEach(node=>node.setAttribute('display','none'));
    const defs=document.createElementNS(ns,'defs');defs.setAttribute('data-live-inverse-defs','true');
    defs.innerHTML='<clipPath id="live-inverse-clip" clipPathUnits="userSpaceOnUse"><rect x="0" y="0" width="0" height="0"/></clipPath><filter id="live-inverse-filter" filterUnits="userSpaceOnUse" x="0" y="0" width="0" height="0" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="-1 0 0 0 1 0 -1 0 0 1 0 0 -1 0 1 0 0 0 1 0"/></filter>';
    svg.insertBefore(defs,svg.firstChild);
    live={rect:defs.querySelector('rect'),filter:defs.querySelector('filter')};
    const groups=[...svg.querySelectorAll('[data-label-element]')];
    let anchor=groups[groups.length-1];
    if(anchor)groups.forEach(group=>{
      const k=Number(group.dataset.labelElement),other=editing.elements[k];
      if(!group.id||!other||other===item||other.type==='inverse'||other.enabled===false)return;
      const copy=document.createElementNS(ns,'g');copy.setAttribute('data-live-inverse',String(k));copy.setAttribute('clip-path','url(#live-inverse-clip)');copy.setAttribute('pointer-events','none');
      const use=document.createElementNS(ns,'use');use.setAttribute('href','#'+group.id);use.setAttribute('filter','url(#live-inverse-filter)');copy.appendChild(use);
      anchor.after(copy);anchor=copy;
    });
    svg._liveInverse=live;
  }
  const x=(Number(item.x_mm)||0)+(Number(margin.left)||0),y=(Number(item.y_mm)||0)+(Number(margin.top)||0);
  live.rect.setAttribute('x',x);live.rect.setAttribute('y',y);live.rect.setAttribute('width',box.w);live.rect.setAttribute('height',box.h);
  // Keep the filter region on the moving box so the browser only filters that small area each frame.
  live.filter.setAttribute('x',x);live.filter.setAttribute('y',y);live.filter.setAttribute('width',box.w);live.filter.setAttribute('height',box.h);
}
function placeInverseBelowCovered(item){
  if(item?.type!=='inverse'||!editing?.elements)return false;
  const index=editing.elements.indexOf(item);if(index<0)return false;
  const boxes=window.LabelPreview.computeBoxes(editing,sampleData(editing)),mine=boxes.find(box=>box.index===index);if(!mine)return false;
  const covered=boxes.filter(box=>box.index!==index&&editing.elements[box.index]?.type!=='inverse'&&editing.elements[box.index]?.enabled!==false&&box.x<mine.x+mine.w&&box.x+box.w>mine.x&&box.y<mine.y+mine.h&&box.y+box.h>mine.y);
  // Nothing under it: an inverse goes to the bottom of the layer order, below every other object.
  if(!covered.length){if(index===0)return false;editing.elements.splice(index,1);editing.elements.unshift(item);editorSel=0;editorSelection=new Set([0]);return true;}
  const lowest=Math.min(...covered.map(box=>box.index));
  if(lowest>=index)return false;
  editing.elements.splice(index,1);editing.elements.splice(lowest,0,item);
  editorSel=lowest;editorSelection=new Set([lowest]);
  return true;
}
function alignInverseToTargetBottom(element,targetIndex){
  if(element?.type!=='inverse'||!Number.isInteger(targetIndex)||targetIndex<0||!editing?.elements?.[targetIndex]||editing.elements[targetIndex]===element)return false;
  const boxes=window.LabelPreview.computeBoxes(editing,sampleData(editing)),targetBox=boxes.find(box=>box.index===targetIndex);
  return window.ToolPlacement.alignInverseToBottom(element,targetBox,editing.margin_mm?.top);
}
function isReplaceablePicture(element){
  return element?.type==='image' && !element.shape_preset && !element.barcode_spec && !element.symbol_font && !element.table_model;
}
function importPictureForElement(index){
  if(!isReplaceablePicture(editing?.elements?.[index]))return false;
  pendingImageReplaceIndex=index;
  pendingImageDropMm=null;
  pendingImageFormat=editing.elements[index].source_format==='svg'?'svg':'image';
  const input=el('imageFile');
  input.accept='image/png,image/jpeg,image/bmp,image/webp,image/svg+xml,.svg';
  input.click();
  return true;
}
window.isReplaceablePicture=isReplaceablePicture;
window.importPictureForElement=importPictureForElement;
window.removeImageBackground=index=>{
  if(!isReplaceablePicture(editing?.elements?.[index])||editing.elements[index].locked)return false;
  try{
    readEditorIntoDraft();
    const target=editing.elements[index];
    const updated=window.LabelBitmap.removeBackground(structuredClone(target));
    pushSnapshot();Object.assign(target,updated);
    renderEditorElements();drawEditorCanvas();touchEditor();void persistEditor();
    setEditorStatus('ok','Background removed.');return true;
  }catch(error){setEditorStatus('err',error.message);return false;}
};
function insertPicturePlaceholderAt(point){
  if(!editing||!point)return;
  readEditorIntoDraft();pushSnapshot();
  const margin=editing.margin_mm||{},width=Math.min(30,Math.max(8,(Number(editing.width_mm)||50)*.45)),height=width*.75;
  const maxX=Math.max(0,(Number(editing.width_mm)||50)-width),maxY=Math.max(0,(Number(editing.height_mm)||25)-height);
  const item={type:'image',placeholder:true,width_mm:width,height_mm:height,
    x_mm:snapVal(Math.max(0,Math.min(maxX,point.x-(Number(margin.left)||0)-width/2))),
    y_mm:snapVal(Math.max(0,Math.min(maxY,point.y-(Number(margin.top)||0)-height/2)))};
  window.ObjectNames?.assign(item,editing.elements);
  editing.elements.push(item);noteRecentObjectUsage(item);editorSel=editing.elements.length-1;editorSelection=new Set([editorSel]);
  renderEditorElements();drawEditorCanvas();touchEditor();
}

const recentToolNames={text:'Text',barcode128:'Code 128',code39:'Code 39',code93:'Code 93',ean13:'EAN-13',qrcode:'QR Code',datamatrix:'Data Matrix',image:'Picture',box:'Rectangle',ellipse:'Ellipse',line:'Line',inverse:'Inverse'};
const recentToolIcons={text:'<path d="M4 5h16M12 5v15M8 20h8"/>',barcode128:'<path d="M4 4v16M7 4v16M9 4v16M13 4v16M16 4v16M18 4v16M21 4v16"/>',code39:'<path d="M4 4v16M8 4v16M11 4v16M15 4v16M19 4v16M21 4v16"/>',code93:'<path d="M4 4v16M7 4v16M10 4v16M14 4v16M17 4v16M20 4v16"/>',ean13:'<path d="M4 4v16M6 4v16M9 4v16M11 4v16M13 4v16M16 4v16M18 4v16M20 4v16"/>',qrcode:'<path d="M4 4h7v7H4zM6 6v3h3V6zM13 4h7v7h-7zM15 6v3h3V6zM4 13h7v7H4zM6 15v3h3v-3zM14 14h3v3h-3zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z"/>',datamatrix:'<path d="M4 4h16v2H6v14H4zM6 8h2v2H6zM10 8h2v2h-2zM14 8h2v2h-2zM10 12h4v2h-4zM8 14h2v2H8zM14 16h2v2h-2zM18 10h2v10h-2z"/>',image:'<rect x="3" y="3" width="18" height="18"/><circle cx="9" cy="9" r="2"/><path d="m4 18 6-6 3 3 2-2 5 5"/>',box:'<rect x="4" y="5" width="16" height="14"/>',ellipse:'<ellipse cx="12" cy="12" rx="8" ry="6"/>',line:'<path d="m5 19 14-14"/><circle cx="5" cy="19" r="1"/><circle cx="19" cy="5" r="1"/>',inverse:'<rect x="4" y="5" width="16" height="14" fill="currentColor"/><path d="M8 10h8M8 14h5" stroke="white"/>'};
function recentObjectHash(value){let a=2166136261,b=5381;for(let index=0;index<value.length;index++){const code=value.charCodeAt(index);a=Math.imul(a^code,16777619);b=Math.imul(b,33)^code;}return`${value.length}:${(a>>>0).toString(36)}:${(b>>>0).toString(36)}`;}
function recentObjectIdentity(element){
  if(!element||typeof element!=='object')return'';
  if(element.table_model)return'table';
  if(element.shape_preset)return`shape:${element.shape_preset}`;
  if(element.symbol_font)return`symbol:${element.symbol_font_family||element.font_family||''}:${element.symbol_codepoint??element.text??''}`;
  if(element.source_format==='svg'&&element.svg_data)return`svg:${element.label||''}:${recentObjectHash(element.svg_data)}`;
  if(element.type==='image'&&element.bitmap_hex)return`bitmap:${element.bitmap_width}x${element.bitmap_height}:${recentObjectHash(element.bitmap_hex)}:${element.color_image_data?recentObjectHash(element.color_image_data):'mono'}`;
  const omit=new Set(['x_mm','y_mm','shape_baked','bitmap_hex','rendered_bitmap','cached_preview']);
  const stable=value=>Array.isArray(value)?value.map(stable):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).filter(key=>!omit.has(key)).sort().map(key=>[key,stable(value[key])])):value;
  return`${element.type||'object'}:${recentObjectHash(JSON.stringify(stable(element)))}`;
}
function recentObjectBaseName(element){
  const label=String(element?.label||'').trim().replace(/\s*\(\d+\)\s*$/,'');if(label)return label;
  if(element?.table_model)return`Table ${element.table_model.columns?.length||0}×${element.table_model.rows?.length||0}`;
  if(element?.shape_preset)return String(element.shape_preset).replace(/[-_]+/g,' ');
  if(element?.symbol_font){const code=element.symbol_codepoint??element.text??'';return`${element.symbol_font_family||element.font_family||'Symbol'} ${code}`.trim();}
  if(element?.bcid)return`${String(element.bcid).toUpperCase()}${element.text?` · ${String(element.text).slice(0,16)}`:''}`;
  if(element?.source_format==='svg')return`SVG · ${String(element.source_name||element.filename||'Graphic')}`;
  if(element?.type==='image')return`Picture · ${String(element.source_name||element.filename||`${element.bitmap_width||0}×${element.bitmap_height||0}`)}`;
  return recentToolNames[element?.type]||element?.type||'Object';
}
function uniqueRecentObjectNames(entries){
  const counts=new Map();
  for(const entry of entries){const base=recentObjectBaseName(entry.element),count=(counts.get(base)||0)+1;counts.set(base,count);entry.name=count===1?base:`${base} (${count})`;}
  return entries;
}
function normalizeRecentObjectEntries(entries){
  const result=[],seen=new Set(),seenNames=new Set();
  for(const entry of Array.isArray(entries)?entries:[]){if(!entry?.element)continue;const key=recentObjectIdentity(entry.element)||entry.key,name=recentObjectBaseName(entry.element).toLowerCase(),nameKey=entry.element.type==='image'?`${name}:${key}`:name;if(!key||seen.has(key)||seenNames.has(nameKey))continue;seen.add(key);seenNames.add(nameKey);result.push({...entry,key});if(result.length>=100)break;}
  return uniqueRecentObjectNames(result);
}
function recentObjectThumbnail(element){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  const node=(name,attrs={})=>{const item=document.createElementNS(ns,name);for(const [key,value] of Object.entries(attrs))item.setAttribute(key,String(value));return item;};
  if(element?.shape_preset&&window.ShapeTools){
    try{const geometry=window.ShapeTools.paths(element.shape_preset),width=Math.max(.1,Number(element.width_mm)||20),height=Math.max(.1,Number(element.height_mm)||15),scale=Math.min(20/width,20/height),displayW=width*scale,displayH=height*scale;
      const shape=node('svg',{x:(24-displayW)/2,y:(24-displayH)/2,width:displayW,height:displayH,viewBox:`${geometry.bounds.x} ${geometry.bounds.y} ${geometry.bounds.w} ${geometry.bounds.h}`,preserveAspectRatio:'none'}),fill=element.fill_color||'none',stroke=element.stroke_color||'#111111';
      for(const part of geometry){const path=node('path',{d:part.d,transform:`scale(${21600/part.w} ${21600/part.h})`,fill:part.fill?fill:'none',stroke:part.stroke?stroke:'none','stroke-width':Math.max((Number(element.thickness_mm)||.3)*part.w/width,geometry.bounds.w/22*part.w/21600),'stroke-linejoin':'round'});path.style.setProperty('fill',part.fill?fill:'none','important');path.style.setProperty('stroke',part.stroke?stroke:'none','important');shape.append(path);}svg.append(shape);return svg;
    }catch(error){console.warn('Recent shape preview failed:',error);}
  }
  if(!element?.bitmap_hex&&(element?.symbol_font||element?.font_family&&element?.type==='text')){
    const text=node('text',{x:12,y:19,'text-anchor':'middle','dominant-baseline':'alphabetic','font-family':element.font_family||'Arial','font-size':20,fill:element.text_color||'#111111',stroke:'none'});text.textContent=String(element.text||'');svg.append(text);return svg;
  }
  if(element?.source_format==='svg'&&element?.svg_data){
    try{const parsed=new DOMParser().parseFromString(String(element.svg_data),'image/svg+xml'),root=parsed.documentElement,viewBox=String(root.getAttribute('viewBox')||'').trim().split(/[\s,]+/).map(Number);if(root.localName==='svg'&&viewBox.length===4&&viewBox.every(Number.isFinite)&&viewBox[2]>0&&viewBox[3]>0){const inline=node('svg',{x:2,y:2,width:20,height:20,viewBox:viewBox.join(' '),preserveAspectRatio:'xMidYMid meet'});for(const child of [...root.children])inline.append(document.importNode(child,true));svg.append(inline);return svg;}}catch(error){console.warn('Recent SVG preview failed:',error);}
  }
  const width=Number(element?.bitmap_width),height=Number(element?.bitmap_height),hex=String(element?.bitmap_hex||'');
  if(Number.isInteger(width)&&width>0&&Number.isInteger(height)&&height>0&&hex.length===Math.ceil(width/8)*height*2&&!/[^0-9a-f]/i.test(hex)){
    const cols=20,rows=20,source=new Uint8Array(width*height),stride=Math.ceil(width/8);for(let y=0;y<height;y++)for(let x=0;x<width;x++)source[y*width+x]=(parseInt(hex.slice((y*stride+(x>>3))*2,(y*stride+(x>>3))*2+2),16)&(128>>(x&7)))?1:0;
    const pathData=[];for(let y=0;y<rows;y++){let run=-1;for(let x=0;x<=cols;x++){let on=false;if(x<cols){const x0=Math.floor(x*width/cols),x1=Math.max(x0+1,Math.ceil((x+1)*width/cols)),y0=Math.floor(y*height/rows),y1=Math.max(y0+1,Math.ceil((y+1)*height/rows));outer:for(let sy=y0;sy<Math.min(y1,height);sy++)for(let sx=x0;sx<Math.min(x1,width);sx++)if(source[sy*width+sx]){on=true;break outer;}}if(on&&run<0)run=x;if((!on||x===cols)&&run>=0){pathData.push(`M${run} ${y}h${x-run}v1h-${x-run}z`);run=-1;}}}
    if(pathData.length){const ratio=width/height,displayW=ratio>=1?20:20*ratio,displayH=ratio>=1?20/ratio:20,offsetX=2+(20-displayW)/2,offsetY=2+(20-displayH)/2,path=node('path',{d:pathData.join(''),transform:`translate(${offsetX} ${offsetY}) scale(${displayW/20} ${displayH/20})`,fill:'#111111',stroke:'none','shape-rendering':'crispEdges'});path.style.setProperty('fill','#111111','important');path.style.setProperty('stroke','none','important');svg.append(path);return svg;}
  }
  svg.innerHTML=recentToolIcons[element?.type]||recentToolIcons.image;return svg;
}
async function clearRecentObjects(){
  const previous={entries:settings.recentObjectEntries,tools:settings.recentObjectTools};
  settings.recentObjectEntries=[];settings.recentObjectTools=[];renderRecentToolButtons();
  const cleared={entries:settings.recentObjectEntries,tools:settings.recentObjectTools};
  try{await window.zebra.saveSettings({recentObjectEntries:[],recentObjectTools:[]});return true;}
  catch(error){
    if(settings.recentObjectEntries===cleared.entries&&settings.recentObjectTools===cleared.tools){settings.recentObjectEntries=previous.entries;settings.recentObjectTools=previous.tools;renderRecentToolButtons();}
    console.warn('Could not clear recent objects:',error);
    if(typeof setEditorStatus==='function')setEditorStatus('err','Could not clear recent objects');
    return false;
  }
}
function bindRecentObjectsClearMenu(grid){
  const area=grid.closest('.insert-recent-objects')||grid;if(area._recentClearMenuBound)return;area._recentClearMenuBound=true;
  const menu=document.createElement('div');menu.className='recent-objects-menu';menu.setAttribute('role','menu');menu.setAttribute('aria-label','Recently Used Objects');menu.hidden=true;
  const button=document.createElement('button');button.type='button';button.setAttribute('role','menuitem');
  button.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Clear</span>';
  menu.append(button);document.body.append(menu);
  if(!document.getElementById('recentObjectsMenuStyle')){const style=document.createElement('style');style.id='recentObjectsMenuStyle';style.textContent='.recent-objects-menu{position:fixed;z-index:6100;min-width:155px;padding:5px;border:1px solid var(--border,#d7dee8);border-radius:8px;background:var(--card,#fff);box-shadow:0 8px 26px #0003}.recent-objects-menu[hidden]{display:none}.recent-objects-menu button{display:flex;align-items:center;gap:9px;width:100%;padding:8px 12px;border:0;border-radius:4px;background:transparent;color:var(--text,#1f2937);font:13px Segoe UI,sans-serif;text-align:left;cursor:pointer}.recent-objects-menu button:hover,.recent-objects-menu button:focus-visible{background:#e7f6ec;outline:none}.recent-objects-menu button:disabled{opacity:.4;cursor:default}';document.head.append(style);}
  const close=()=>{menu.hidden=true;};
  area.addEventListener('contextmenu',event=>{
    close();if(event.target.closest('.insert-tool'))return;
    event.preventDefault();event.stopPropagation();
    button.disabled=!(settings.recentObjectEntries?.length||settings.recentObjectTools?.length);menu.hidden=false;
    menu.style.left=Math.max(4,Math.min(event.clientX,window.innerWidth-(menu.offsetWidth||167)-4))+'px';
    menu.style.top=Math.max(4,Math.min(event.clientY,window.innerHeight-(menu.offsetHeight||44)-4))+'px';
    button.focus({preventScroll:true});
  });
  button.addEventListener('click',()=>{close();void clearRecentObjects();});
  document.addEventListener('pointerdown',event=>{if(!menu.contains(event.target))close();});
  document.addEventListener('keydown',event=>{if(event.key==='Escape')close();});
  document.addEventListener('scroll',event=>{if(!menu.contains(event.target))close();},true);window.addEventListener('blur',close);
}
function renderRecentToolButtons(){
  const grid=el('recentObjectTools');if(!grid)return;bindRecentObjectsClearMenu(grid);const stored=JSON.stringify(settings.recentObjectEntries||[]);settings.recentObjectEntries=normalizeRecentObjectEntries(settings.recentObjectEntries);if(stored!==JSON.stringify(settings.recentObjectEntries))window.zebra.saveSettings({recentObjectEntries:settings.recentObjectEntries}).catch(error=>console.warn('Could not clean duplicate recent objects:',error));grid.replaceChildren();
  for(const entry of settings.recentObjectEntries||[]){
    const button=document.createElement('button');button.type='button';button.className='insert-tool';button.title='Add '+entry.name;button.draggable=true;
    button.addEventListener('dragstart',event=>{activeInsertPayload=window.ToolPlacement?.beginRecentObjectDrag(event,entry.element)||null;});
    button.append(recentObjectThumbnail(entry.element));const caption=document.createElement('span');caption.className='recent-object-caption';caption.textContent=entry.name;caption.title=entry.name;button.append(caption);
    button._placementElement=entry.element;
    button.onclick=()=>armSidebarPlacement(button,{kind:'recent-object',value:entry.element});grid.append(button);
  }
  const tools=Array.isArray(settings.recentObjectTools)?settings.recentObjectTools:[];
  for(const type of new Set(tools)){if(!recentToolNames[type]||(settings.recentObjectEntries||[]).some(entry=>recentObjectBaseName(entry.element).toLowerCase()===recentToolNames[type].toLowerCase()))continue;const button=document.createElement('button');button.type='button';button.className='insert-tool';button.draggable=true;button.dataset.add=type;button.title=`Add ${recentToolNames[type]} to the label`;button.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true">${recentToolIcons[type]}</svg><span></span>`;button.querySelector('span').textContent=recentToolNames[type];grid.append(button);}
  if(!grid.children.length){const empty=document.createElement('div');empty.className='source-empty';empty.textContent='Objects you use will appear here.';grid.append(empty);}
}
function initializeInsertSidebarResizer(){
  const sidebar=el('insertSidebar'),recent=sidebar?.querySelector('.insert-recent-objects'),sources=sidebar?.querySelector('.insert-data-sources');
  if(!sidebar||!recent||!sources||sidebar.querySelector('.insert-sidebar-resizer'))return;
  const handle=document.createElement('div');handle.className='insert-sidebar-resizer';handle.setAttribute('role','separator');handle.setAttribute('aria-orientation','horizontal');handle.setAttribute('aria-label','Resize Data Sources area');handle.setAttribute('aria-valuemin','20');handle.setAttribute('aria-valuemax','90');handle.tabIndex=0;sidebar.insertBefore(handle,sources);
  let recentRatio=Number(settings.insertSidebarRecentHeightRatio);if(Number.isFinite(recentRatio)&&recentRatio>0){requestAnimationFrame(()=>resizeRecent(recentRatio*sidebar.clientHeight,false));}
  function resizeRecent(requested,persist=true){
    const sidebarHeight=sidebar.clientHeight,footer=sidebar.querySelector('.insert-sidebar-footer'),handleHeight=handle.offsetHeight||7,available=Math.max(180,sidebarHeight-(footer?.offsetHeight||0)-handleHeight);
    const min=Math.min(110,available*.25),sourceMin=110,max=Math.max(min,available-sourceMin),height=Math.max(min,Math.min(max,requested));
    recent.style.flex=`0 0 ${height}px`;sources.style.flex='1 1 0px';recentRatio=height/Math.max(1,sidebarHeight);handle.setAttribute('aria-valuenow',String(Math.round(recentRatio*100)));
    if(persist){settings.insertSidebarRecentHeightRatio=recentRatio;clearTimeout(handle._saveTimer);handle._saveTimer=setTimeout(()=>window.zebra.saveSettings({insertSidebarRecentHeightRatio:recentRatio}),180);}
  }
  handle.addEventListener('pointerdown',event=>{if(event.button!==0)return;event.preventDefault();handle.setPointerCapture(event.pointerId);document.body.classList.add('resizing-insert-sidebar');const move=next=>{const bounds=sidebar.getBoundingClientRect();resizeRecent(next.clientY-bounds.top);};const up=()=>{handle.releasePointerCapture?.(event.pointerId);document.body.classList.remove('resizing-insert-sidebar');handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',up);handle.removeEventListener('pointercancel',up);};handle.addEventListener('pointermove',move);handle.addEventListener('pointerup',up);handle.addEventListener('pointercancel',up);});
  handle.addEventListener('keydown',event=>{if(!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;event.preventDefault();const current=recent.getBoundingClientRect().height,step=event.shiftKey?48:16,min=110;resizeRecent(event.key==='Home'?min:event.key==='End'?sidebar.clientHeight:current+(event.key==='ArrowDown'?step:-step));});
  window.addEventListener('resize',()=>{if(recentRatio)resizeRecent(recentRatio*sidebar.clientHeight,false);});
}
function noteRecentObjectTool(type){if(!recentToolNames[type])return;settings.recentObjectTools=[type,...(settings.recentObjectTools||[]).filter(item=>item!==type)];renderRecentToolButtons();window.zebra.saveSettings({recentObjectTools:settings.recentObjectTools});}
function noteRecentObjectUsage(element){
  if(!element)return;
  const specific=element.symbol_font||element.shape_preset||element.bcid||element.barcode_bars||element.table_model||element.type==='image';
  if(!specific){noteRecentObjectTool(element.type);return;}
  const copy=JSON.parse(JSON.stringify(element));delete copy.x_mm;delete copy.y_mm;
  const key=recentObjectIdentity(copy),name=recentObjectBaseName(element);
  const entries=normalizeRecentObjectEntries(settings.recentObjectEntries);
  settings.recentObjectEntries=uniqueRecentObjectNames([{key,name,element:copy},...entries.filter(entry=>recentObjectIdentity(entry.element)!==key)].slice(0,100));
  renderRecentToolButtons();window.zebra.saveSettings({recentObjectEntries:settings.recentObjectEntries});
}
window.noteRecentObjectUsage=noteRecentObjectUsage;
window.noteRecentObjectTool=noteRecentObjectTool;
window.useObjectTool=type=>{noteRecentObjectTool(type==='svg'?'image':type);if(type==='image'||type==='svg'){pendingImageDropMm=null;pendingImageFormat=type;el('imageFile').accept=type==='svg'?'image/svg+xml,.svg':'image/png,image/jpeg';el('imageFile').click();return;}insertEditorElement(type);};

function renderSidebarDataSources(){
  const host=el('sidebarDataFields');if(!host)return;
  if(window.DataSourcesUI)window.DataSourcesUI.render();
  else{
  const priorOpen=new Map([...host.querySelectorAll('details')].map(details=>[details.dataset.group,details.open]));
  host.replaceChildren();
  const group=(title,open=false)=>{const details=document.createElement('details');details.className='source-group';details.dataset.group=title;details.open=priorOpen.has(title)?priorOpen.get(title):open;const summary=document.createElement('summary');summary.textContent=title;details.append(summary);host.append(details);return details;};
  const embedded=group('Embedded Data',true),fields=editing?placeholderNames(editing):[];
  if(fields.length){for(const name of fields){const item=document.createElement('button');item.type='button';item.className='source-item';item.draggable=true;item.dataset.sourceField=name;item.textContent=humanize(name);item.title='Drag to add this field or drop it on text/barcode to bind it';embedded.append(item);}}
  else{const empty=document.createElement('div');empty.className='source-empty';empty.textContent='No fields in this label';embedded.append(empty);}
  const objectValues=group('Object Values');
  const sources=(editing?.elements||[]).map((element,index)=>({element,index})).filter(({element})=>(window.ObjectValueTree?.listsElement?.(element)??('text'in element||element.barcode_spec))&&(window.ObjectValueTree?.isNamed?.(element,editing)??true));
  if(sources.length){sources.forEach(({element:source,index})=>{const item=document.createElement('button');item.type='button';item.className='source-item';item.draggable=true;item.dataset.sourceField='object.'+index;item.textContent=window.ObjectValueTree?.caption(source,index,editing)||(source.label||`${source.type} ${index+1}`);item.title='Click to select. Drag to use this object value.';objectValues.append(item);});}
  else{const empty=document.createElement('div');empty.className='source-empty';empty.textContent='No named objects';objectValues.append(empty);}
  }
  if(window.ObjectValueTree){window.ObjectValueTree.bind(host,selectElement,{properties:index=>{selectElement(index);openObjectProperties(index);},remove:index=>{selectElement(index);editorSelection=new Set([index]);deleteSelectedElement();}});window.ObjectValueTree.decorate(host,editing?.elements||[],editorSel,editing);}
}

function designPaperBounds(){
  const paper=window.pageSetupCanvasSnapshot||editing,m=paper?.margin_mm||{},x=0,y=0;
  const width=Number(paper?.width_mm)||50,height=Number(paper?.height_mm)||25;
  return {x,y,width,height,minX:x-(Number(m.left)||0),minY:y-(Number(m.top)||0),maxX:x+width,maxY:y+height};
}
// Keep the red overflow highlight of one object in step with its drawn text while it is repainted (typing, deleting).
function refreshOverflowHighlightFor(svg,index,knownBox){
  const group=svg?.querySelector(`[data-overflow-highlight="${index}"]`),shape=svg?.querySelector(`[data-overflow-highlight-shape="${index}"]`);
  if(!group||!shape||!editing?.elements?.[index])return;
  const box=knownBox||window.LabelPreview?.computeBoxes?.(editing,sampleData(editing))?.find(b=>b.index===index);
  if(!box)return;
  const element=editing.elements[index],paper=designPaperBounds();
  let area=box;
  if(element.type==='text'&&!Number(element.rotation_deg)){const grown=textDrawnBounds(box,element,svg);if(grown)area={...box,x:grown.x,y:grown.y,w:grown.w,h:grown.h};}
  const angle=Number(element.rotation_deg)||0;
  const bounds=window.ObjectDistanceGuides?.bounds({...area,rotation_deg:angle})||{left:area.x,top:area.y,right:area.x+area.w,bottom:area.y+area.h};
  const outside=objectOverflowsPaperShape(bounds,paper);
  shape.setAttribute('d',window.SvgSelectionHandles.overflowHighlightPath(area,angle));
  if(outside)group.removeAttribute('display');else group.setAttribute('display','none');
}
function objectOverflowsPaperShape(bounds,paper,shape=editing?.label_shape,radius=editing?.corner_radius_mm??2){
  const right=paper.x+paper.width,bottom=paper.y+paper.height,epsilon=.001;
  if(bounds.left<paper.x-epsilon||bounds.top<paper.y-epsilon||bounds.right>right+epsilon||bounds.bottom>bottom+epsilon)return true;
  const left=Math.max(bounds.left,paper.x),top=Math.max(bounds.top,paper.y),insideRight=Math.min(bounds.right,right),insideBottom=Math.min(bounds.bottom,bottom);
  if(insideRight<=left||insideBottom<=top)return false;
  if(shape==='ellipse'||shape==='circle'){
    const rx=shape==='circle'?Math.min(paper.width,paper.height)/2:paper.width/2,ry=shape==='circle'?rx:paper.height/2,cx=paper.x+paper.width/2,cy=paper.y+paper.height/2;
    return [[left,top],[insideRight,top],[left,insideBottom],[insideRight,insideBottom]].some(([x,y])=>((x-cx)/rx)**2+((y-cy)/ry)**2>1+epsilon);
  }
  if(shape!=='rounded')return false;
  const r=Math.min(paper.width/2,paper.height/2,Math.max(0,Number(radius)||0));
  if(!r)return false;
  const corners=[
    {x:paper.x,y:paper.y,cx:paper.x+r,cy:paper.y+r,sx:-1,sy:-1},
    {x:right-r,y:paper.y,cx:right-r,cy:paper.y+r,sx:1,sy:-1},
    {x:right-r,y:bottom-r,cx:right-r,cy:bottom-r,sx:1,sy:1},
    {x:paper.x,y:bottom-r,cx:paper.x+r,cy:bottom-r,sx:-1,sy:1}
  ];
  return corners.some(c=>{
    const x0=Math.max(left,c.x),x1=Math.min(insideRight,c.x+r),y0=Math.max(top,c.y),y1=Math.min(insideBottom,c.y+r);
    if(x1<=x0||y1<=y0)return false;
    const x=c.sx<0?x0:x1,y=c.sy<0?y0:y1;
    return (x-c.cx)**2+(y-c.cy)**2>r*r+epsilon;
  });
}
function snapVal(v) {
  return DesignGrid.snap(v, editorGrid.snap, editorGrid.step);
}
function snapEditorValue(value, axis) {
  const paper = designPaperBounds();
  const edges = axis === 'x' ? [paper.x, paper.x + paper.width] : [paper.y, paper.y + paper.height];
  for (const edge of edges) if (Math.abs(value - edge) <= 0.75) return edge;
  return snapVal(value);
}
window.snapEditorValue = snapEditorValue;

function gridSVG(W, H) {
  const paper=designPaperBounds(),x0=paper.x,y0=paper.y;
  // Dots must stay visible at any zoom: 0.8 screen pixels radius at least (at 77% zoom the plain 0.045 mm dot was 0.4 px).
  const pxPerMm=Math.max(.01,(editorGrid.show?Number(editorOverlayPixelsPerMm()):1)||1);
  return DesignGrid.render({show:editorGrid.show,width:W,height:H,x:x0,y:y0,pitch:editorGrid.step,shape:editing?.label_shape,radius:editing?.corner_radius_mm??2,minRadiusMm:.8/pxPerMm});
}

let paperCornerDragging = false;
function formatCornerRadiusDisplay(mm){
  return `${Number(mmToUnit(mm,measureUnit(),editing.dpi)).toFixed(2)} ${unitSuffix()}`;
}
function ensureCornerRadiusDesignReference(){
  if(!editing)return;
  if(Number.isFinite(Number(editing.corner_radius_design_mm)))return;
  editing.corner_radius_design_mm=editing.label_shape==='rounded'?Math.round(Math.max(0,Number(editing.corner_radius_mm??2))*10)/10:0;
}
function paperCornerDesignReferenceMm(maximum){
  ensureCornerRadiusDesignReference();
  if(editing?.label_shape!=='rounded')return 0;
  const design=Number(editing.corner_radius_design_mm);
  const mm=Number.isFinite(design)?design:Number(editing.corner_radius_mm??2);
  return Math.round(Math.max(0,Math.min(maximum,mm))*10)/10;
}
function cornerRadiusFromDrag(startRadiusMm,startClientX,pixelsPerMm,clientX,maximum,originMm){
  const origin=Math.round(Math.max(0,Math.min(maximum,originMm))*10)/10;
  const startMm=Math.round(Math.max(0,Math.min(maximum,startRadiusMm))*10)/10;
  let raw=startMm+(clientX-startClientX)/pixelsPerMm;
  const snapPx=8,snapMm=Math.max(.05,snapPx/Math.max(.01,pixelsPerMm));
  const refClientX=startClientX+(origin-startMm)*pixelsPerMm;
  const nearOrigin=Math.abs(clientX-refClientX)<=snapPx||Math.abs(raw-origin)<=snapMm;
  if(nearOrigin)raw=origin;
  return {next:Math.round(Math.max(0,Math.min(maximum,raw))*10)/10,nearOrigin,origin};
}
function paperCornerValueHtml(nextMm,{originMm=null,nearOrigin=false}={}){
  let html=`<span class="paper-corner-value">${formatCornerRadiusDisplay(nextMm)}</span>`;
  if(originMm!=null&&Math.abs(nextMm-originMm)>.001&&!nearOrigin){
    const delta=nextMm-originMm;
    html+=`<span class="paper-corner-delta">${delta>0?'+':''}${formatCornerRadiusDisplay(delta)}</span>`;
  }
  if(nearOrigin&&Math.abs(nextMm-originMm)<=.001)html+=`<span class="paper-corner-original-tag">Original</span>`;
  return html;
}
function paperCornerControlHtml(nextMm,maximum,meta={}){
  return `${paperCornerIconSvg(nextMm,maximum)}<span class="paper-corner-value-wrap">${paperCornerValueHtml(nextMm,meta)}</span>`;
}
function beginPaperCornerDrag({button,startRadiusMm,maximum,pixelsPerMm,referenceRadiusMm,onPreview,onCommit}){
  return event=>{
    if(event.button!==0)return;
    event.preventDefault();event.stopPropagation();
    readEditorIntoDraft();pushSnapshot();
    const ppm=Math.max(.01,typeof pixelsPerMm==='function'?pixelsPerMm():pixelsPerMm);
    const startX=event.clientX;
    const startMm=Math.round(Math.max(0,Math.min(maximum,startRadiusMm))*10)/10;
    const originMm=Math.round(Math.max(0,Math.min(maximum,referenceRadiusMm??startRadiusMm))*10)/10;
    const guideX=startX+(originMm-startMm)*ppm;
    paperCornerDragging=true;button.classList.add('dragging');
    const guide=document.createElement('div');guide.className='paper-corner-drag-guide';guide.style.left=`${guideX}px`;
    const guideLabel=document.createElement('span');guideLabel.className='paper-corner-drag-guide-label';guideLabel.textContent=`Original ${formatCornerRadiusDisplay(originMm)} — drag back here`;
    guide.append(guideLabel);document.body.append(guide);
    const syncGuide=()=>{if(!button.isConnected)return;const rect=button.getBoundingClientRect();guideLabel.style.left=`${guideX}px`;guideLabel.style.top=`${Math.max(8,rect.top-28)}px`;};
    syncGuide();
    const move=pointer=>{const {next,nearOrigin}=cornerRadiusFromDrag(startMm,startX,ppm,pointer.clientX,maximum,originMm);guide.classList.toggle('is-snap',nearOrigin);onPreview(next,{originMm,nearOrigin});syncGuide();};
    const finish=pointerEvent=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',finish);window.removeEventListener('pointercancel',finish);paperCornerDragging=false;button.classList.remove('dragging');guide.remove();const {next}=cornerRadiusFromDrag(startMm,startX,ppm,pointerEvent?.clientX??startX,maximum,originMm);onCommit(next);touchEditor();};
    window.addEventListener('pointermove',move);window.addEventListener('pointerup',finish);window.addEventListener('pointercancel',finish);
  };
}
function paperCornerIconSvg(radiusMm,maximum){
  const iconRadius=maximum>0?Math.max(0,Math.min(8,radiusMm/maximum*8)):0,tangent=iconRadius*.55228475,curvePath=iconRadius>.05?`M4 15V${4+iconRadius} C4 ${4+iconRadius-tangent} ${4+iconRadius-tangent} 4 ${4+iconRadius} 4 H15`:'M4 15V4H15',marker=4+iconRadius;
  return `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${curvePath}"/><circle cx="${marker}" cy="${marker}" r="2" fill="currentColor" stroke="none"/></svg>`;
}
function paintLivePaperCornerRadius(canvasSvg,radiusMm){
  if(!canvasSvg||!editing)return;
  const corner=Math.max(0,Number(radiusMm)||0),rounded=corner>0;
  editing.label_shape=rounded?'rounded':'rectangle';
  editing.corner_radius_mm=Math.round(corner*10)/10;
  const clipRect=canvasSvg.querySelector('#editor-paper-background-clip rect');
  if(clipRect){
    if(rounded){clipRect.setAttribute('rx',String(corner));clipRect.setAttribute('ry',String(corner));}
    else{clipRect.removeAttribute('rx');clipRect.removeAttribute('ry');}
  }
  for(const rect of canvasSvg.querySelectorAll('rect[data-design-paper="true"]')){
    if(rounded){rect.setAttribute('rx',String(corner));rect.setAttribute('ry',String(corner));}
    else{rect.removeAttribute('rx');rect.removeAttribute('ry');}
  }
}
function renderPaperCornerControl(wrap, svg) {
  wrap?.querySelectorAll('.paper-corner-control,.paper-corner-hit').forEach(node=>node.remove());
  return; // The corner-rounding tool was removed.
  if (!editing || !svg) return;
  const paperCornerControlCss='.paper-corner-control{position:absolute;top:-24px;z-index:24;width:26px;height:26px;padding:4px;transform:translate(-50%,-50%);border:0;border-radius:50%;background:#fff;color:#16a34a;box-shadow:0 1px 5px #0003;cursor:ew-resize;touch-action:none;opacity:1;outline:none}.paper-corner-control:hover,.paper-corner-control:focus-visible,.paper-corner-control.dragging,.paper-corner-hit:hover .paper-corner-control,.paper-corner-hit:focus-within .paper-corner-control,.paper-corner-hit.is-active .paper-corner-control,.paper-corner-hit:has(.paper-corner-control.dragging) .paper-corner-control{outline:2px solid #16a34a;outline-offset:2px}.paper-corner-control>svg{width:18px!important;height:18px!important;display:block}.paper-corner-value{display:none}.paper-corner-control:hover .paper-corner-value,.paper-corner-control:focus-visible .paper-corner-value,.paper-corner-control.dragging .paper-corner-value,.paper-corner-hit:hover .paper-corner-control .paper-corner-value,.paper-corner-hit:focus-within .paper-corner-control .paper-corner-value,.paper-corner-hit.is-active .paper-corner-control .paper-corner-value,.paper-corner-hit:has(.paper-corner-control.dragging) .paper-corner-control .paper-corner-value{display:inline}.paper-corner-control .paper-corner-value,.paper-corner-control .paper-corner-delta,.paper-corner-control .paper-corner-original-tag{display:none;vertical-align:baseline}.paper-corner-control:hover .paper-corner-value,.paper-corner-control:focus-visible .paper-corner-value,.paper-corner-control.dragging .paper-corner-value,.paper-corner-hit:hover .paper-corner-control .paper-corner-value,.paper-corner-hit:focus-within .paper-corner-control .paper-corner-value,.paper-corner-hit.is-active .paper-corner-control .paper-corner-value,.paper-corner-hit:has(.paper-corner-control.dragging) .paper-corner-control .paper-corner-value{display:inline}.paper-corner-control.dragging .paper-corner-delta,.paper-corner-control.dragging .paper-corner-original-tag{display:inline}.paper-corner-control .paper-corner-value-wrap{position:absolute;left:calc(100% + 10px);bottom:calc(50% - 2px);padding:5px 9px;border-radius:7px;background:#fff;color:#344054;box-shadow:0 1px 5px #0003;font:12px Segoe UI,sans-serif;white-space:nowrap;pointer-events:none;display:none}.paper-corner-control:hover .paper-corner-value-wrap,.paper-corner-control:focus-visible .paper-corner-value-wrap,.paper-corner-control.dragging .paper-corner-value-wrap,.paper-corner-hit:hover .paper-corner-control .paper-corner-value-wrap,.paper-corner-hit:focus-within .paper-corner-control .paper-corner-value-wrap,.paper-corner-hit.is-active .paper-corner-control .paper-corner-value-wrap,.paper-corner-hit:has(.paper-corner-control.dragging) .paper-corner-control .paper-corner-value-wrap{display:block}.paper-corner-delta{margin-left:6px;color:#64748b;font-weight:500}.paper-corner-original-tag{margin-left:6px;color:#15803d;font-weight:700}.paper-corner-drag-guide{position:fixed;z-index:2147483000;top:0;bottom:0;width:0;border-left:2px dashed #16a34a;opacity:.65;pointer-events:none;transition:opacity .12s,border-color .12s}.paper-corner-drag-guide.is-snap{border-left-color:#15803d;border-left-width:3px;opacity:1}.paper-corner-drag-guide-label{position:fixed;transform:translate(-50%,-100%);padding:4px 8px;border-radius:6px;background:#15803d;color:#fff;font:11px/1.2 Segoe UI,sans-serif;white-space:nowrap;box-shadow:0 1px 6px #163b242e;pointer-events:none}.paper-corner-drag-guide.is-snap .paper-corner-drag-guide-label{background:#16a34a}.paper-corner-hit{position:absolute;z-index:23;width:220px;height:220px;transform:translate(-100%,-100%);pointer-events:auto}.paper-corner-hit::before{content:"";position:absolute;left:-120px;top:-180px;width:calc(100% + 200px);height:180px;pointer-events:auto}.paper-corner-hit::after{content:"";position:absolute;left:-180px;top:-120px;width:180px;height:calc(100% + 160px);pointer-events:auto}.paper-corner-hit .paper-corner-control{right:4px;bottom:4px;left:auto;top:auto;transform:none;opacity:1;pointer-events:auto;transition:none}';
  let paperCornerStyle=document.getElementById('paperCornerControlStyle');
  if(!paperCornerStyle){paperCornerStyle=document.createElement('style');paperCornerStyle.id='paperCornerControlStyle';document.head.append(paperCornerStyle);}
  paperCornerStyle.textContent=paperCornerControlCss;
  const selectedImage=editorSelection.size===1?[...editorSelection][0]:editorSelection.size===0?editorSel:-1;
  const image=editing.elements?.[selectedImage];
  // Object corner rounding (pictures, rectangles, barcodes) was removed; only the paper corner control remains.
  if(image&&(window.isReplaceablePicture?.(image)||image.type==='box'||window.isBarcodeElement?.(image)))return;
  if(window.isReplaceablePicture?.(image)){
    const selection=svg.querySelector(`[data-editor-overlay="${selectedImage}"] .sel`),screen=selection?.getBoundingClientRect(),wrapRect=wrap.getBoundingClientRect();
    if(!screen||!wrapRect.width)return;
    const view=svg.viewBox.baseVal,width=Number(image.width_mm)||view.width,height=Number(image.height_mm)||view.height;
    const maximum=Math.min(width,height)/2,radius=Math.max(0,Math.min(maximum,Number(image.corner_radius_mm)||0));
    const button=document.createElement('button'),cornerControlGap=24;button.type='button';button.className='paper-corner-control'+(paperCornerDragging?' dragging':'');button.style.left=`${screen.left-wrapRect.left-cornerControlGap}px`;button.style.top=`${screen.top-wrapRect.top-cornerControlGap}px`;button.title='Drag left or right to adjust image corner radius · Use arrow keys';button.setAttribute('aria-label','Adjust image corner radius');
    button.innerHTML=paperCornerControlHtml(radius,maximum);wrap.append(button);
    const followImageCorner=()=>{
      if(!button.isConnected)return;
      if(activeObjectGesture){requestAnimationFrame(followImageCorner);return;}
      const target=editing?.elements?.[selectedImage],matrix=svg.getScreenCTM();
      if(target&&matrix){const scale=Math.max(.01,Math.hypot(matrix.a,matrix.b)),angle=Number(target.rotation_deg)||0,radians=angle*Math.PI/180,x=(Number(target.x_mm)||0)+(Number(editing.margin_mm?.left)||0),y=(Number(target.y_mm)||0)+(Number(editing.margin_mm?.top)||0),w=Number(target.width_mm)||width,h=Number(target.height_mm)||height,cx=x+w/2,cy=y+h/2,dx=x-cornerControlGap/scale-cx,dy=y-cornerControlGap/scale-cy,point=new DOMPoint(cx+dx*Math.cos(radians)-dy*Math.sin(radians),cy+dx*Math.sin(radians)+dy*Math.cos(radians)).matrixTransform(matrix),bounds=wrap.getBoundingClientRect();button.style.left=(point.x-bounds.left)+'px';button.style.top=(point.y-bounds.top)+'px';button.style.transform=`translate(-50%,-50%) rotate(${angle}deg)`;}
      requestAnimationFrame(followImageCorner);
    };followImageCorner();
    const paintButton=(value,meta={})=>{const next=Math.round(Math.max(0,Math.min(maximum,value))*10)/10;button.innerHTML=paperCornerControlHtml(next,maximum,meta);};
    const apply=(value,commit,meta={})=>{const target=editing.elements?.[selectedImage];if(!target)return;const next=Math.round(Math.max(0,Math.min(maximum,value))*10)/10;target.corner_radius_mm=next;paintButton(next,meta);if(commit)drawEditorCanvas();};
    button.addEventListener('pointerdown',beginPaperCornerDrag({button,startRadiusMm:radius,maximum,pixelsPerMm:()=>svg.getBoundingClientRect().width/view.width,onPreview:(next,meta)=>apply(next,false,meta),onCommit:next=>apply(next,true)}));
    button.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();event.stopPropagation();readEditorIntoDraft();pushSnapshot();apply(event.key==='Home'?0:event.key==='End'?maximum:radius+(event.key==='ArrowRight'?.5:-.5));touchEditor();wrap.querySelector('[aria-label="Adjust image corner radius"]')?.focus();});
    return;
  }
  if((image?.type==='box'||window.isBarcodeElement?.(image))&&!image.locked){
    const selectedIndex=selectedImage,element=image,isBarcode=window.isBarcodeElement?.(element),width=Number(element.width_mm)||1,height=Number(element.height_mm)||1,maximum=Math.min(width,height)/2,radius=Math.max(0,Math.min(maximum,Number(element.corner_radius_mm)||0)),gap=24;
    const button=document.createElement('button');button.type='button';button.className='paper-corner-control'+(paperCornerDragging?' dragging':'');button.title=isBarcode?'Drag to round the barcode · Use arrow keys':'Drag to round the corners · Use arrow keys';button.setAttribute('aria-label',isBarcode?'Adjust barcode corner radius':'Adjust rectangle corner radius');
    const setIcon=(value,meta={})=>{button.innerHTML=paperCornerControlHtml(Math.round(Math.max(0,Math.min(maximum,value))*10)/10,maximum,meta);};
    setIcon(radius);wrap.append(button);
    const followBoxCorner=()=>{
      if(!button.isConnected)return;
      if(activeObjectGesture){requestAnimationFrame(followBoxCorner);return;}
      const matrix=svg.getScreenCTM(),target=editing?.elements?.[selectedIndex];
      if(target&&matrix){const scale=Math.max(.01,Math.hypot(matrix.a,matrix.b)),x=(Number(target.x_mm)||0)+(Number(editing.margin_mm?.left)||0),y=(Number(target.y_mm)||0)+(Number(editing.margin_mm?.top)||0),w=Number(target.width_mm)||width,h=Number(target.height_mm)||height,cx=x+w/2,cy=y+h/2,angle=(Number(target.rotation_deg)||0)*Math.PI/180,dx=x-gap/scale-cx,dy=y-gap/scale-cy,point=new DOMPoint(cx+dx*Math.cos(angle)-dy*Math.sin(angle),cy+dx*Math.sin(angle)+dy*Math.cos(angle)).matrixTransform(matrix),bounds=wrap.getBoundingClientRect();button.style.left=(point.x-bounds.left)+'px';button.style.top=(point.y-bounds.top)+'px';button.style.transform=`translate(-50%,-50%) rotate(${angle*180/Math.PI}deg)`;}
      requestAnimationFrame(followBoxCorner);
    };followBoxCorner();
    const apply=(value,livePreview,meta={})=>{const target=editing?.elements?.[selectedIndex];if(!target)return;const next=Math.round(Math.max(0,Math.min(maximum,value))*10)/10;target.corner_radius_mm=next;if(target.type==='box'){const rect=svg.querySelector(`[data-label-element="${selectedIndex}"] rect`);if(rect){if(next){rect.setAttribute('rx',next);rect.setAttribute('ry',next);}else{rect.removeAttribute('rx');rect.removeAttribute('ry');}}}setIcon(next,meta);if(livePreview)drawEditorCanvas();};
    button.addEventListener('pointerdown',beginPaperCornerDrag({button,startRadiusMm:radius,maximum,pixelsPerMm:()=>Math.max(.01,Math.hypot(svg.getScreenCTM()?.a||1,svg.getScreenCTM()?.b||0)),onPreview:(next,meta)=>apply(next,false,meta),onCommit:next=>apply(next,true)}));
    button.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();event.stopPropagation();readEditorIntoDraft();pushSnapshot();apply(event.key==='Home'?0:event.key==='End'?maximum:radius+(event.key==='ArrowRight'?.5:-.5));drawEditorCanvas();touchEditor();});
    return;
  }
  if(editing.label_shape==='ellipse'||editing.label_shape==='circle')return;
  const view = svg.viewBox.baseVal;
  const radius = editing.label_shape === 'rounded' ? Number(editing.corner_radius_mm ?? 2) : 0;
  const maximum = Math.min(view.width, view.height, Number(editing.width_mm), Number(editing.height_mm)) / 2;
  const hit = document.createElement('div');
  hit.className = 'paper-corner-hit';
  hit.setAttribute('aria-hidden', 'true');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'paper-corner-control' + (paperCornerDragging ? ' dragging' : '');
  button.title = 'Drag left or right to adjust corner radius · Use arrow keys';
  button.setAttribute('aria-label', 'Adjust paper corner radius');
  button.dataset.paperCorner = 'true';
  button.innerHTML = paperCornerControlHtml(radius,maximum);
  hit.append(button);
  wrap.append(hit);
  if(!wrap.dataset.paperCornerHoverBound){
    wrap.dataset.paperCornerHoverBound='true';
    const hoverPad={left:300,top:320,right:56,bottom:72};
    const syncPaperCornerHover=event=>{
      if(!hit.isConnected||paperCornerDragging||activeObjectGesture||event.buttons)return;
      const matrix=svg.getScreenCTM();
      if(!matrix)return;
      const corner=new DOMPoint(0,0).matrixTransform(matrix);
      const dx=event.clientX-corner.x,dy=event.clientY-corner.y;
      hit.classList.toggle('is-active',dx>=-hoverPad.left&&dx<=hoverPad.right&&dy>=-hoverPad.top&&dy<=hoverPad.bottom);
    };
    wrap.addEventListener('pointermove',syncPaperCornerHover,{passive:true});
    wrap.addEventListener('pointerleave',()=>hit.classList.remove('is-active'));
  }
  const followPaperCorner = () => {
    if (!hit.isConnected) return;
    if(activeObjectGesture){requestAnimationFrame(followPaperCorner);return;}
    const matrix = svg.getScreenCTM();
    const bounds = wrap.getBoundingClientRect();
    if (matrix) {
      const point = new DOMPoint(0, 0).matrixTransform(matrix);
      hit.style.left = `${point.x - bounds.left}px`;
      hit.style.top = `${point.y - bounds.top}px`;
    }
    requestAnimationFrame(followPaperCorner);
  };
  followPaperCorner();
  const paintButton=(value,meta={})=>{const next=Math.round(Math.max(0,Math.min(maximum,value))*10)/10;button.innerHTML=paperCornerControlHtml(next,maximum,meta);};
  const apply=(value,commit,meta={})=>{
    const next=Math.round(Math.max(0,Math.min(maximum,value))*10)/10;
    editing.corner_radius_mm=next;
    editing.label_shape=next>0?'rounded':'rectangle';
    paintButton(next,meta);
    paintLivePaperCornerRadius(svg,next);
    if(commit)drawEditorCanvas();
  };
  button.addEventListener('pointerdown',beginPaperCornerDrag({button,startRadiusMm:radius,maximum,pixelsPerMm:()=>svg.getBoundingClientRect().width/view.width,referenceRadiusMm:paperCornerDesignReferenceMm(maximum),onPreview:(next,meta)=>apply(next,false,meta),onCommit:next=>apply(next,true)}));
  button.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    pushSnapshot();
    apply(event.key === 'Home' ? 0 : event.key === 'End' ? maximum : radius + (event.key === 'ArrowRight' ? .5 : -.5), true);
    touchEditor();
    wrap.querySelector('.paper-corner-control[data-paper-corner="true"]')?.focus();
  });
}

let previewRulerObserver = null;
let rulerPointer=null,rulerPointerFrame=null,lastGestureRulerUpdate=-Infinity,previewPaperRectCache=null,previewPaperRectKey='';
function inlineCanvasEditorActive(){
  return !!document.getElementById('canvasTextEditor')?.isConnected||!!document.getElementById('canvasBarcodeEditor')?.isConnected;
}
function canvasTextEntryActive(){
  if(inlineCanvasEditorActive())return true;
  const frame=el('previewFrame');
  return !!(frame?.classList.contains('is-canvas-text-editing')||frame?.classList.contains('is-data-edit-text-editing'));
}
function snapPreviewCssPx(value,dpr=window.devicePixelRatio||1){
  return Math.round(Number(value)*dpr)/dpr;
}
function previewLabelFaceUserRect(svg){
  const vb=svg?.viewBox?.baseVal;
  if(!vb)return {x:0,y:0,w:50,h:25};
  const labelW=Number(editing?.width_mm)||vb.width,labelH=Number(editing?.height_mm)||vb.height;
  const gapPage=window.PageGap?.layout?.(editing);
  const showPageGap=editorGapVisible&&!!window.PageGap?.hasGap?.(gapPage);
  if(showPageGap||editing?.page?.enabled&&!showPageGap)return {x:0,y:0,w:labelW,h:labelH};
  return {x:vb.x,y:vb.y,w:vb.width,h:vb.height};
}
function previewContentViewport(frame){
  if(!frame)return {left:18,top:18,right:18,bottom:18,width:1,height:1};
  const pad=window.RulerLabels?.THICKNESS??19.5;
  const w=frame.clientWidth,h=frame.clientHeight;
  const fr=frame.getBoundingClientRect();
  const sidebarRect=el('insertSidebar')?.getBoundingClientRect();
  const rulerInset=sidebarRect?Math.max(0,Math.min(w,sidebarRect.right-fr.left)):0;
  const nav=document.querySelector('.edbar');
  const navRect=nav?.getBoundingClientRect();
  const navStyle=nav?getComputedStyle(nav):null;
  const navVisible=!!navRect&&navStyle?.visibility!=='hidden'&&Number(navStyle?.opacity||0)>0;
  const navCoversFrame=!!navRect&&navVisible&&navRect.bottom>fr.top;
  const rulerTop=navCoversFrame?Math.max(0,Math.min(h,navRect.bottom-fr.top)):0;
  const horizontalPad=rulerTop+pad;
  const scrollbarGutter=frame.dataset.customScrollbars==='true'?17:0;
  const left=rulerInset+pad;
  const top=horizontalPad;
  const right=Math.max(left+1,w-scrollbarGutter);
  const bottom=Math.max(top+1,h-scrollbarGutter);
  return {left,top,right,bottom,width:right-left,height:bottom-top};
}
function previewPaperFrameRect(frame,svg){
  const screen=previewPaperScreenRect(frame,svg);
  const fr=frame.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
  return {
    left:snapPreviewCssPx(screen.left-fr.left-frame.clientLeft,dpr),
    top:snapPreviewCssPx(screen.top-fr.top-frame.clientTop,dpr),
    width:snapPreviewCssPx(screen.left+screen.width-fr.left-frame.clientLeft,dpr)-snapPreviewCssPx(screen.left-fr.left-frame.clientLeft,dpr),
    height:snapPreviewCssPx(screen.top+screen.height-fr.top-frame.clientTop,dpr)-snapPreviewCssPx(screen.top-fr.top-frame.clientTop,dpr),
  };
}
function previewPaperScreenRect(frame,svg){
  if(!frame||!svg)return {left:0,top:0,width:0,height:0};
  const wrap=frame.querySelector('.canvaswrap');
  const key=[wrap?.style.transform||'',wrap?.style.width||'',previewZoom,editing?.width_mm,editing?.height_mm,editorGapVisible,editing?.page?.enabled].join('|');
  if(previewPaperRectCache&&previewPaperRectKey===key)return previewPaperRectCache;
  const face=previewLabelFaceUserRect(svg),pt=svg.createSVGPoint(),ctm=svg.getScreenCTM();
  let rect;
  if(ctm){
    pt.x=face.x;pt.y=face.y;
    const topLeft=pt.matrixTransform(ctm);
    pt.x=face.x+face.w;pt.y=face.y+face.h;
    const bottomRight=pt.matrixTransform(ctm);
    rect={left:Math.min(topLeft.x,bottomRight.x),top:Math.min(topLeft.y,bottomRight.y),width:Math.abs(bottomRight.x-topLeft.x),height:Math.abs(bottomRight.y-topLeft.y)};
  }else{
    const bounds=svg.getBoundingClientRect();
    rect={left:bounds.left,top:bounds.top,width:bounds.width,height:bounds.height};
  }
  previewPaperRectCache=rect;previewPaperRectKey=key;
  return rect;
}
function updateRulerPointerMarkers(){
  const frame=el('previewFrame'),ruler=frame?.querySelector('#previewRuler'),svg=frame?.querySelector('.canvaswrap > svg');if(!frame||!ruler||!svg)return;
  let marker=document.getElementById('rulerPointerMarkers');
  if(!marker){marker=document.createElement('div');marker.id='rulerPointerMarkers';marker.setAttribute('aria-hidden','true');marker.style.cssText='position:fixed;inset:0;z-index:31;pointer-events:none;';marker.innerHTML='<span data-axis="x"></span><span data-axis="y"></span><span data-value="x"></span><span data-value="y"></span>';document.body.append(marker);for(const n of marker.querySelectorAll('[data-axis]'))n.style.cssText='position:absolute;background:#dc2626;pointer-events:none;';for(const n of marker.querySelectorAll('[data-value]'))n.style.cssText='position:absolute;z-index:1;padding:0 3px;border:1px solid rgba(252,165,165,.82);border-radius:2px;background:rgba(255,255,255,.58);backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px);color:#dc2626;font:600 15px/21px Segoe UI,sans-serif;white-space:nowrap;pointer-events:none;';}
  const rect=frame.getBoundingClientRect(),top=Number(ruler.dataset.pointerTop)||0,pad=window.RulerLabels.THICKNESS,leftPad=Number(ruler.dataset.pointerLeft)||pad;
  const x=rulerPointer?rulerPointer.x-rect.left-frame.clientLeft:-1,y=rulerPointer?rulerPointer.y-rect.top-frame.clientTop:-1;
  marker.hidden=!rulerPointer||ruler.style.display==='none'||canvasTextEntryActive()||x<leftPad||x>frame.clientWidth||y<top+pad||y>frame.clientHeight;
  if(marker.hidden)return;
  const mx=marker.querySelector('[data-axis=x]'),my=marker.querySelector('[data-axis=y]'),xValue=marker.querySelector('[data-value=x]'),yValue=marker.querySelector('[data-value=y]');
  const showCoordinates=!document.body.classList.contains('ruler-coordinates-hidden');xValue.hidden=yValue.hidden=!showCoordinates;
  const blur=activeObjectGesture?'none':'blur(5px)';
  if(xValue.style.backdropFilter!==blur){xValue.style.backdropFilter=blur;yValue.style.backdropFilter=blur;}
  const paper=previewPaperScreenRect(frame,svg),face=previewLabelFaceUserRect(svg),view={width:face.w,height:face.h},unit=measureUnit(),decimals=2;
  const xCoordinate=Number(mmToUnit((rulerPointer.x-paper.left)/(paper.width/view.width),unit,measureDpi())),yCoordinate=Number(mmToUnit((rulerPointer.y-paper.top)/(paper.height/view.height),unit,measureDpi()));
  const format=value=>`${window.RulerLabels.formatCoordinate(value,decimals)} ${unitSuffix(unit)}`;
  const markerX=window.RulerLabels.coordinatePosition(rulerPointer.x,paper.left,xCoordinate,decimals),markerY=window.RulerLabels.coordinatePosition(rulerPointer.y,paper.top,yCoordinate,decimals);
  mx.style.left=(markerX-.5)+'px';mx.style.top=(rect.top+frame.clientTop+top)+'px';mx.style.width='1px';mx.style.height=pad+'px';
  my.style.left=(rect.left+frame.clientLeft+leftPad-pad)+'px';my.style.top=(markerY-.5)+'px';my.style.width=pad+'px';my.style.height='1px';
  xValue.textContent=format(xCoordinate);yValue.textContent=format(yCoordinate);
  xValue.style.left=markerX+'px';xValue.style.top=(rect.top+frame.clientTop+top+pad+1)+'px';xValue.style.transform='translateX(-50%)';
  yValue.style.left=(rect.left+frame.clientLeft+leftPad+3)+'px';yValue.style.top=markerY+'px';yValue.style.transform='translateY(-50%)';
}
document.addEventListener('pointermove',event=>{
  const frame=el('previewFrame'),target=event.target,id=target?.id;
  const inlineEdit=id==='canvasTextEditor'||id==='canvasBarcodeEditor';
  rulerPointer=frame&&!canvasTextEntryActive()&&frame.contains(target)&&!inlineEdit?{x:event.clientX,y:event.clientY}:null;
  if(rulerPointerFrame===null)rulerPointerFrame=requestAnimationFrame(time=>{
    rulerPointerFrame=null;
    // The rulers show coordinates during a drag without competing for every paint.
    if(activeObjectGesture&&time-lastGestureRulerUpdate<33)return;
    lastGestureRulerUpdate=time;
    updateRulerPointerMarkers();
  });
},{passive:true});

let previewZoom = .77,previewLayoutZoom=.77;
let previewZoomTarget=.77,previewZoomAnimation=null,previewZoomAnchor=null,previewZoomTime=null,previewZoomMapping=null,previewZoomLayout=null;
function setPreviewNavigating(active){document.body?.classList.toggle('preview-navigating',!!active);}
let previewPan = { x: 0, y: 0 };
const previewMiddlePan=window.PreviewNavigation.createMiddlePanState();
let previewWheelBound = false;
function syncPreviewZoomControl(){
  const slider=el('previewZoomSlider'),value=el('previewZoomValue');
  if(slider)slider.value=String(Math.round(previewZoom*100));
  if(value)value.textContent=Math.round(previewZoom*100)+'%';
}
function isFileZoomLocked(){return document.documentElement.classList.contains('qlabel-open-document')||document.documentElement.classList.contains('qlabel-editor-from-file');}
let previewNavigationCommit=null;
function schedulePreviewNavigationCommit(){
  if(previewNavigationCommit!==null)clearTimeout(previewNavigationCommit);
    previewNavigationCommit=setTimeout(()=>{
    previewNavigationCommit=null;
    if(previewZoomAnimation!==null||previewPanAnimation!==null){schedulePreviewNavigationCommit();return;}
    const anchor=previewZoomAnchor;
    const bakingZoom=previewZoomLayout!=null;
    previewZoomLayout=null;
    setPreviewNavigating(false);
    if(bakingZoom)applyPreviewZoom(anchor?.x,anchor?.y);
    else{
      const frame=el('previewFrame'),wrap=frame?.querySelector('.canvaswrap'),svg=wrap?.querySelector('svg');
      if(frame&&wrap&&svg){sizePreviewCanvas(frame,wrap,svg);writePreviewTransform(wrap);}
    }
    previewZoomMapping=null;
    updatePreviewRuler();
    syncEditorOverlayToPreviewZoom();
  },160);
}
function setPreviewZoom(value,anchorX,anchorY){
  stopPreviewPan();
  previewZoomTarget=Math.max(.1,Math.min(5,Number(value)||1));
  const frame=el('previewFrame');
  const point={x:anchorX==null?(frame?.clientWidth||0)/2:anchorX,y:anchorY==null?(frame?.clientHeight||0)/2:anchorY};
  if(previewZoomAnimation!==null&&previewZoomLayout){
    previewZoomMapping=window.PreviewNavigation.retargetZoom(previewZoomLayout,previewPan,previewZoom,point);
    previewZoomAnchor=point;
    if(previewNavigationCommit!==null){clearTimeout(previewNavigationCommit);previewNavigationCommit=null;}
    return;
  }
  const svg=frame?.querySelector('.canvaswrap > svg');
  if(frame&&svg){const frameRect=frame.getBoundingClientRect(),paperRect=svg.getBoundingClientRect();previewZoomMapping=window.PreviewNavigation.captureZoomAnchor(paperRect,frameRect,point);}
  previewZoomAnchor=point;
  if(previewZoomAnimation!==null)return;
  const zoomWrap=frame?.querySelector('.canvaswrap');
  if(zoomWrap){
    const width=parseFloat(zoomWrap.style.width),height=parseFloat(zoomWrap.style.height);
    previewZoomLayout={zoom:previewLayoutZoom,width:Number.isFinite(width)&&width>0?width:zoomWrap.getBoundingClientRect().width,height:Number.isFinite(height)&&height>0?height:zoomWrap.getBoundingClientRect().height,marginLeft:parseFloat(zoomWrap.style.marginLeft)||0,marginTop:parseFloat(zoomWrap.style.marginTop)||0};
  }
  setPreviewNavigating(true);
  if(previewNavigationCommit!==null){clearTimeout(previewNavigationCommit);previewNavigationCommit=null;}
  previewZoomTime=null;
  const animate=time=>{
    const elapsed=previewZoomTime===null?16:Math.min(64,time-previewZoomTime);previewZoomTime=time;
    const remaining=Math.log(previewZoomTarget/previewZoom);
    const done=Math.abs(remaining)<.0002||window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    previewZoom=done?previewZoomTarget:previewZoom*Math.exp(remaining*(1-Math.exp(-elapsed/45)));
    applyPreviewZoom(previewZoomAnchor.x,previewZoomAnchor.y);syncPreviewZoomControl();
    previewZoomAnimation=done?null:requestAnimationFrame(animate);
    if(done)schedulePreviewNavigationCommit();
  };
  previewZoomAnimation=requestAnimationFrame(animate);
}
function stopPreviewZoom(){const wasAnimating=previewZoomAnimation!==null;if(wasAnimating)cancelAnimationFrame(previewZoomAnimation);previewZoomAnimation=null;previewZoom=previewZoomTarget;if(wasAnimating)schedulePreviewNavigationCommit();else if(previewPanAnimation===null)setPreviewNavigating(false);}
function previewFitZoom(frame, svg){
  if(!frame||!svg)return 1;
  const vp=previewContentViewport(frame);
  const face=previewLabelFaceUserRect(svg);
  const vb=svg.viewBox.baseVal;
  const aspect=(Number(face.w)||vb.width||1)/(Number(face.h)||vb.height||1);
  const inset=12;
  const availableW=Math.max(1,vp.width-inset*2);
  const availableH=Math.max(1,vp.height-inset*2);
  const baseWidth=Math.min(Math.max(1,vp.width-inset),Math.max(1,vp.height-inset)*aspect);
  const fitWidth=Math.min(availableW,availableH*aspect);
  // Fit Page returns to the same comfortable view shown in the workspace
  // reference. Smaller windows reduce the zoom only as much as needed to fit.
  return Math.max(.1,Math.min(.85,fitWidth/baseWidth));
}
function fitPreviewPage(){
  if(isFileZoomLocked())return;
  stopPreviewPan();
  stopPreviewZoom();
  const frame=el('previewFrame'),svg=frame?.querySelector('.canvaswrap > svg'),wrap=frame?.querySelector('.canvaswrap');
  if(!frame||!svg||!wrap)return;
  previewZoom=previewZoomTarget=previewFitZoom(frame,svg);
  previewPan={x:0,y:0};
  frame.scrollLeft=0;frame.scrollTop=0;
  sizePreviewCanvas(frame,wrap,svg);
  const fr=frame.getBoundingClientRect(),vp=previewContentViewport(frame),paper=previewPaperScreenRect(frame,svg);
  const targetX=fr.left+vp.left+vp.width/2;
  const targetY=fr.top+vp.top+vp.height/2;
  previewPan={
    x:previewPan.x+(targetX-(paper.left+paper.width/2)),
    y:previewPan.y+(targetY-(paper.top+paper.height/2)),
  };
  sizePreviewCanvas(frame,wrap,svg);
  syncPreviewZoomControl();
  drawEditorCanvas();
  updatePreviewRuler();
}
el('previewFitPage')?.addEventListener('click',fitPreviewPage);
el('previewZoomOut')?.addEventListener('click',()=>setPreviewZoom((Math.round(previewZoomTarget*100)-1)/100));
el('previewZoomIn')?.addEventListener('click',()=>setPreviewZoom((Math.round(previewZoomTarget*100)+1)/100));
el('previewZoomSlider')?.addEventListener('input',event=>setPreviewZoom(Number(event.currentTarget.value)/100));
syncPreviewZoomControl();
function sizePreviewCanvas(frame, wrap, svg, vp = previewContentViewport(frame)) {
  const dpr=window.devicePixelRatio||1;
  const availableW=Math.max(1,vp.width),availableH=Math.max(1,vp.height);
  const aspect=svg.viewBox.baseVal.width/svg.viewBox.baseVal.height;
  let width=snapPreviewCssPx(Math.min(availableW,availableH*aspect)*previewZoom,dpr);
  let height=snapPreviewCssPx(width/aspect,dpr);
  let marginLeft=snapPreviewCssPx(vp.left+Math.max(0,(vp.width-width)/2),dpr);
  let marginTop=snapPreviewCssPx(vp.top+Math.max(0,(vp.height-height)/2),dpr);
  const panX=snapPreviewCssPx(previewPan.x,dpr),panY=snapPreviewCssPx(previewPan.y,dpr);
  wrap.style.width=width+'px';wrap.style.height=height+'px';wrap.style.flex='none';wrap.style.maxWidth='none';
  wrap.style.marginLeft=marginLeft+'px';wrap.style.marginTop=marginTop+'px';
  wrap.style.transformOrigin='0 0';
  wrap.style.transform=`translate3d(${panX}px, ${panY}px, 0)`;
  svg.style.width=width+'px';svg.style.height=height+'px';svg.style.maxWidth='none';svg.style.maxHeight='none';
  previewPan.x=panX;previewPan.y=panY;
  previewLayoutZoom=previewZoom;
  previewPaperRectCache=null;previewPaperRectKey='';
  return {width,height,marginLeft,marginTop};
}
function clampPreviewPan(frame, size) {
  // The workspace can pan beyond the paper, including negative ruler coordinates.
  if (!Number.isFinite(previewPan.x)) previewPan.x=0;
  if (!Number.isFinite(previewPan.y)) previewPan.y=0;
}
let previewPanAnimation=null,previewPanTarget=null;
function stopPreviewPan(){
  const was=previewPanAnimation!==null;
  if(was)cancelAnimationFrame(previewPanAnimation);
  previewPanAnimation=null;previewPanTarget=null;
  if(was&&previewZoomAnimation===null)setPreviewNavigating(false);
}
function assignCanvasPixels(canvas,cssWidth,cssHeight,dpr){
  const width=Math.max(1,Math.round(cssWidth*dpr)),height=Math.max(1,Math.round(cssHeight*dpr));
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
}
function previewPixelsPerMm(frame,axis){
  const svg=frame.querySelector('.canvaswrap > svg'),rect=svg?.getBoundingClientRect(),vb=svg?.viewBox.baseVal;
  return axis==='horizontal'?(rect?.width/ vb?.width||1):(rect?.height/vb?.height||1);
}
function smoothPreviewPan(frame,x,y){
  previewPanTarget={x,y};if(previewPanAnimation!==null)return;
  const wrap=frame.querySelector('.canvaswrap');
  const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last=null;
  const animate=time=>{
    const dt=last===null?16:Math.min(64,time-last);last=time;
    const fraction=reducedMotion?1:1-Math.exp(-dt/24);
    previewPan.x+=(previewPanTarget.x-previewPan.x)*fraction;previewPan.y+=(previewPanTarget.y-previewPan.y)*fraction;
    const done=Math.hypot(previewPanTarget.x-previewPan.x,previewPanTarget.y-previewPan.y)<.02;
    if(done)previewPan={...previewPanTarget};
    writePreviewTransform(wrap);
    if(done){previewPanAnimation=null;previewPanTarget=null;schedulePreviewNavigationCommit();}else previewPanAnimation=requestAnimationFrame(animate);
  };
  setPreviewNavigating(true);
  previewPanAnimation=requestAnimationFrame(animate);
}
function ensurePreviewScrollbars(frame) {
  if(!frame.dataset.scrollbarLayoutBound){
    frame.dataset.scrollbarLayoutBound='true';
    const sidebar=document.getElementById('insertSidebar');
    const refresh=()=>{frame._layoutVersion=(frame._layoutVersion||0)+1;updatePreviewRuler();};
    // ResizeObserver also reports the initial dimensions. Rebuilding the
    // bitmap on that first notification stalls the first keyboard move.
    const dimensions=()=>[frame.clientWidth,frame.clientHeight,sidebar?.clientWidth,sidebar?.clientHeight].join('/');
    let previousSize=dimensions();
    const observer=new ResizeObserver(()=>{
      const currentSize=dimensions();
      if(previousSize!==currentSize){previousSize=currentSize;refresh();}
      else updatePreviewRuler();
    });
    observer.observe(frame);if(sidebar)observer.observe(sidebar);
    if(sidebar){
      new MutationObserver(refresh).observe(sidebar,{attributes:true,attributeFilter:['class','style','hidden']});
      let transitionFrame=null;
      const followTransition=()=>{refresh();transitionFrame=requestAnimationFrame(followTransition);};
      sidebar.addEventListener('transitionrun',()=>{if(transitionFrame===null)followTransition();});
      const finishTransition=()=>{if(transitionFrame!==null)cancelAnimationFrame(transitionFrame);transitionFrame=null;refresh();};
      sidebar.addEventListener('transitionend',finishTransition);sidebar.addEventListener('transitioncancel',finishTransition);
    }
  }
  if (frame.querySelector('.preview-scrollbar.horizontal')) return;
  frame.querySelectorAll('.preview-scrollbar,.preview-scrollbar-corner').forEach(node=>node.remove());
  frame.dataset.customScrollbars = 'true';
  for (const axis of ['horizontal','vertical']) {
    const track=document.createElement('div'),thumb=document.createElement('div');
    track.className='preview-scrollbar '+axis;track.setAttribute('role','scrollbar');track.setAttribute('aria-label',axis==='horizontal'?'Horizontal preview scroll':'Vertical preview scroll');track.setAttribute('aria-orientation',axis);track.tabIndex=0;
    thumb.className='preview-scrollbar-thumb';track.append(thumb);frame.append(track);
    const read=()=>axis==='horizontal'?previewPan.x:previewPan.y;
    const write=value=>{const target=previewPanTarget||previewPan;smoothPreviewPan(frame,axis==='horizontal'?value:target.x,axis==='vertical'?value:target.y);};
    const sync=()=>{
      if(axis==='horizontal'){
        const sidebar=document.getElementById('insertSidebar'),rect=sidebar?.getBoundingClientRect(),viewport=frame.getBoundingClientRect(),style=sidebar?getComputedStyle(sidebar):null;
        const visible=rect&&rect.width>0&&style.display!=='none'&&style.visibility!=='hidden'&&Number(style.opacity)>0&&rect.bottom>viewport.top&&rect.top<viewport.bottom;
        const ruler=document.getElementById('previewLeftRuler'),rulerRect=ruler?.getBoundingClientRect(),rulerVisible=rulerRect&&getComputedStyle(ruler).display!=='none';
        const contentLeft=Math.max(visible?rect.right-viewport.left:0,rulerVisible?rulerRect.right-viewport.left:0);
        const inset=Math.max(0,Math.min(frame.clientWidth-17,contentLeft+2));
        track.style.left=inset+'px';
      }
      const extent=Math.max(1,axis==='horizontal'?frame.clientWidth:frame.clientHeight),trackExtent=axis==='horizontal'?track.clientWidth:track.clientHeight;
      const thumbExtent=Math.min(trackExtent,Math.max(24,trackExtent/2)),travel=Math.max(0,trackExtent-thumbExtent),value=Math.max(-extent,Math.min(extent,read()));
      track.style.overflow='hidden';
      thumb.style[axis==='horizontal'?'left':'top']='0px';
      thumb.style[axis==='horizontal'?'width':'height']=thumbExtent+'px';
      thumb.style.transform=axis==='horizontal'?'translateX('+((value/extent+1)/2*travel)+'px)':'translateY('+((value/extent+1)/2*travel)+'px)';
    };
    track._syncPreviewScrollbar=sync;
    track.addEventListener('pointerdown',event=>{if(event.button!==0)return;event.preventDefault();const isThumb=event.target===thumb,bounds=track.getBoundingClientRect(),start=axis==='horizontal'?event.clientX:event.clientY,startValue=read(),trackStart=axis==='horizontal'?bounds.left:bounds.top,trackExtent=axis==='horizontal'?track.clientWidth:track.clientHeight,thumbExtent=axis==='horizontal'?thumb.offsetWidth:thumb.offsetHeight,travel=Math.max(1,trackExtent-thumbExtent),extent=axis==='horizontal'?frame.clientWidth:frame.clientHeight,point=start-trackStart;if(!isThumb){const fraction=Math.max(0,Math.min(1,(point-thumbExtent/2)/travel));write((fraction*2-1)*extent);return;}const move=e=>{const current=axis==='horizontal'?e.clientX:e.clientY;write(Math.max(-extent,Math.min(extent,startValue+(current-start)*2*extent/travel)));};const end=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',end);window.removeEventListener('pointercancel',end);};window.addEventListener('pointermove',move);window.addEventListener('pointerup',end,{once:true});window.addEventListener('pointercancel',end,{once:true});});
    track.addEventListener('keydown',event=>{const extent=axis==='horizontal'?frame.clientWidth:frame.clientHeight,step=previewPixelsPerMm(frame,axis)*(event.shiftKey?.1:1);if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','PageUp','PageDown','Home','End'].includes(event.key)){event.preventDefault();let value=previewPanTarget?(axis==='horizontal'?previewPanTarget.x:previewPanTarget.y):read();if(event.key==='Home')value=-extent;else if(event.key==='End')value=extent;else value+=(event.key==='ArrowLeft'||event.key==='ArrowUp'||event.key==='PageUp'?-1:1)*(event.key.startsWith('Page')?extent*.8:step);write(Math.max(-extent,Math.min(extent,value)));}});
  }
  const corner=document.createElement('div');corner.className='preview-scrollbar-corner';frame.append(corner);
}
function writePreviewTransform(wrap){
  if(!wrap)return;
  const dpr=window.devicePixelRatio||1;
  const scale=previewZoomLayout&&previewZoomLayout.zoom?previewZoom/previewZoomLayout.zoom:1;
  const panX=snapPreviewCssPx(previewPan.x,dpr),panY=snapPreviewCssPx(previewPan.y,dpr);
  wrap.style.transformOrigin='0 0';
  wrap.style.transform=Math.abs(scale-1)<.0001?`translate3d(${panX}px, ${panY}px, 0)`:`translate3d(${panX}px, ${panY}px, 0) scale(${scale})`;
  previewPaperRectCache=null;previewPaperRectKey='';
  updatePreviewRuler();
  syncEditorOverlayToPreviewZoom();
}
function applyPreviewZoom(anchorX,anchorY) {
  const frame=el('previewFrame'),wrap=frame?.querySelector('.canvaswrap'),svg=wrap?.querySelector('svg');if(!frame||!wrap||!svg||!editing)return;
  const pointX=anchorX==null?frame.clientWidth/2:anchorX,pointY=anchorY==null?frame.clientHeight/2:anchorY;
  if(previewZoomLayout&&previewZoomMapping&&window.PreviewNavigation.visualZoomFrame){
    const visual=window.PreviewNavigation.visualZoomFrame(previewZoomLayout,previewZoom,previewZoomMapping);
    previewPan={x:visual.x,y:visual.y};
    clampPreviewPan(frame,{width:previewZoomLayout.width,height:previewZoomLayout.height});
    wrap.style.transformOrigin='0 0';
    wrap.style.transform=`translate3d(${previewPan.x}px, ${previewPan.y}px, 0) scale(${visual.scale})`;
    updatePreviewRuler();
    syncEditorOverlayToPreviewZoom();
    return;
  }
  const mapping=previewZoomMapping||window.PreviewNavigation.captureZoomAnchor(svg.getBoundingClientRect(),frame.getBoundingClientRect(),{x:pointX,y:pointY});
  const next=sizePreviewCanvas(frame,wrap,svg);
  previewPan=window.PreviewNavigation.mapZoomAnchor(mapping,next,{marginLeft:next.marginLeft,marginTop:next.marginTop},{x:frame.scrollLeft,y:frame.scrollTop});
  clampPreviewPan(frame,next);
  wrap.style.transformOrigin='0 0';
  wrap.style.transform=`translate3d(${previewPan.x}px, ${previewPan.y}px, 0)`;
  updatePreviewRuler();
  syncEditorOverlayToPreviewZoom();
}
function bindPreviewNavigation(){
  const frame=el('previewFrame');if(!frame||frame.dataset.navigationBound)return;frame.dataset.navigationBound='true';
  frame.addEventListener('pointerdown',event=>{
    if(event.button!==0||!editing||!(editorSelection.size||Number.isInteger(editorSel)&&editorSel>=0))return;
    window.CanvasSelectionDismiss?.dismissOnEmptyPreviewPointerDown(event,{
      hasSelection:true,
      clearSelection:()=>{cancelTextClick();selectElement(-1);},
    });
  },true);
  if(!document.body.dataset.rulerNavbarObserver){document.body.dataset.rulerNavbarObserver='true';new MutationObserver(()=>requestAnimationFrame(updatePreviewRuler)).observe(document.body,{attributes:true,attributeFilter:['class']});}
  document.querySelector('.edbar')?.addEventListener('transitionend',updatePreviewRuler);
  frame.addEventListener('pointerdown',()=>{stopPreviewZoom();stopPreviewPan();},{capture:true});
  frame.addEventListener('pointerdown',event=>{
    if(event.button!==1)return;
    previewMiddlePan.begin(event);
    event.preventDefault();try{frame.setPointerCapture(event.pointerId);}catch{}
    const start={x:event.clientX,y:event.clientY,panX:previewPan.x,panY:previewPan.y};
    frame.style.cursor='grabbing';
    setPreviewNavigating(true);
    const input=window.FrameInput.create(point=>{
      previewPan.x=start.panX+point.clientX-start.x;
      previewPan.y=start.panY+point.clientY-start.y;
      writePreviewTransform(frame.querySelector('.canvaswrap'));
    },requestAnimationFrame,cancelAnimationFrame);
    const move=e=>{if(e.pointerId===event.pointerId)input.push(e);};
    const end=e=>{
      if(!previewMiddlePan.end(e))return;
      input.flush(e.type==='pointerup'?e:undefined);
      frame.removeEventListener('pointermove',move);
      frame.removeEventListener('pointerup',end);
      frame.removeEventListener('pointercancel',end);
      frame.removeEventListener('lostpointercapture',end);
      window.removeEventListener('blur',end);
      frame.style.cursor='';
      schedulePreviewNavigationCommit();
    };
    frame.addEventListener('lostpointercapture',end);
    frame.addEventListener('pointermove',move);frame.addEventListener('pointerup',end);frame.addEventListener('pointercancel',end);
    window.addEventListener('blur',end,{once:true});
  });
  frame.addEventListener('wheel',event=>{
    if(!frame.querySelector('.canvaswrap'))return;
    if(PreviewNavigation.wheelAction(event,previewMiddlePan.active())==='ignore'){event.preventDefault();return;}
    const scale=event.deltaMode===1?16:event.deltaMode===2?frame.clientHeight:1;
    const dx=event.deltaX*scale,dy=event.deltaY*scale;
    let panX=dx,panY=dy;
    if(event.ctrlKey){
      event.preventDefault();
      stopPreviewPan();
      const rect=frame.getBoundingClientRect();
      setPreviewZoom(previewZoomTarget*Math.exp(-(dy||dx)*.0015),event.clientX-rect.left,event.clientY-rect.top);
      return;
    }
    else if(event.shiftKey){panX=dx||dy;panY=0;}
    // Match a document workspace: the wheel moves the page in the opposite
    // direction, while the page follows a middle-button drag.
    event.preventDefault();
    stopPreviewZoom();
    const target=previewPanTarget||previewPan;
    // Coarse mouse wheels move 2 mm per line / 6 mm per standard notch.
    // Pixel-mode trackpads retain their fractional movement.
    if(event.deltaMode===1||event.deltaMode===0&&Math.abs(dy)>=80&&!dx){
      const unit=event.deltaMode===1?2/16:6/100;
      panX*=unit*previewPixelsPerMm(frame,'horizontal');panY*=unit*previewPixelsPerMm(frame,'vertical');
    }else if(event.deltaMode===0){panX*=1.5;panY*=1.5;}
    smoothPreviewPan(frame,target.x-panX,target.y-panY);
  },{passive:false});
  frame.addEventListener('scroll',updatePreviewRuler,{passive:true});
  window.addEventListener('resize',()=>{const wrap=frame.querySelector('.canvaswrap'),svg=wrap?.querySelector('svg');if(wrap&&svg){const size=sizePreviewCanvas(frame,wrap,svg);clampPreviewPan(frame,size);wrap.style.transform=`translate(${previewPan.x}px, ${previewPan.y}px)`;updatePreviewRuler();syncEditorOverlayToPreviewZoom();}});
}

let previewRulerFrame=null;
function updatePreviewRuler(){if(previewRulerFrame!==null)return;previewRulerFrame=requestAnimationFrame(()=>{previewRulerFrame=null;drawPreviewRuler();});}
function syncVisibleNavbarHeight(){const nav=document.querySelector('.edbar');if(!nav)return;const height=Math.max(0,Math.ceil(nav.getBoundingClientRect().height));document.documentElement.style.setProperty('--visible-navbar-height',height+'px');}
const navbarHeightObserver=new ResizeObserver(syncVisibleNavbarHeight),navbarElement=document.querySelector('.edbar');if(navbarElement)navbarHeightObserver.observe(navbarElement);syncVisibleNavbarHeight();window.addEventListener('resize',syncVisibleNavbarHeight);
function drawPreviewRuler() {
  const frame=el('previewFrame'), svg=frame?.querySelector('.canvaswrap > svg');
  if(!frame||!svg)return;
  ensurePreviewScrollbars(frame);
  const nav=document.querySelector('.edbar');
  const navStyle=nav?getComputedStyle(nav):null,navRect=nav?.getBoundingClientRect();
  const navVisible=!!navRect&&navStyle?.visibility!=='hidden'&&Number(navStyle?.opacity||0)>0;
  const paperRect=previewPaperScreenRect(frame,svg),viewportRect=frame.getBoundingClientRect();
  const pageFits=frame.dataset.hasOffPageObjects!=='true'&&paperRect.left>=viewportRect.left-1&&paperRect.top>=viewportRect.top-1&&paperRect.left+paperRect.width<=viewportRect.left+frame.clientWidth-16&&paperRect.top+paperRect.height<=viewportRect.top+frame.clientHeight-16;
  frame.classList.toggle('preview-page-fits',pageFits);
  frame.querySelectorAll('.preview-scrollbar').forEach(track=>{track.hidden=false;track._syncPreviewScrollbar?.();});
  const rulerFixed=document.body.classList.contains('ruler-fixed');
  let ruler=frame.querySelector('#previewRuler');
  if(!ruler){ruler=document.createElement('canvas');ruler.id='previewRuler';ruler.setAttribute('aria-hidden','true');ruler.style.cssText='position:absolute;z-index:8;pointer-events:none;max-width:none;max-height:none;display:'+(rulerFixed?'block':'none')+';';frame.append(ruler);
    if(!previewRulerObserver){previewRulerObserver=new ResizeObserver(()=>{const wrap=frame.querySelector('.canvaswrap'),paper=wrap?.querySelector('svg');if(wrap&&paper)sizePreviewCanvas(frame,wrap,paper);updatePreviewRuler();});previewRulerObserver.observe(frame);}
  }
  ruler.style.display=rulerFixed?'block':'none';
  const leftRuler=document.getElementById('previewLeftRuler');if(leftRuler)leftRuler.style.display=ruler.style.display;
  if(ruler.style.display==='none'){updateRulerPointerMarkers();return;}
  const fr=frame.getBoundingClientRect();
  const paper=previewPaperFrameRect(frame,svg);
  if(!paper.width||!paper.height)return;
  const unit=measureUnit(),factor=unit==='in'?25.4:unit==='cm'?10:unit==='mil'?0.0254:unit==='dots'?25.4/(editing?.dpi||203):1;
  const {w:mmW,h:mmH}=previewLabelFaceUserRect(svg);
  // Keep the strip and its labels at the same 150% presentation scale.
  const dpr=window.devicePixelRatio||1,pad=window.RulerLabels.THICKNESS,w=frame.clientWidth,h=frame.clientHeight;
  const frameRect=fr;
  const sidebarRect=el('insertSidebar')?.getBoundingClientRect();
  const rulerInset=sidebarRect?Math.max(0,Math.min(w,sidebarRect.right-frameRect.left)):0;
  const navCoversFrame=!!navRect&&navVisible&&navRect.bottom>frameRect.top;
  const rulerTop=navCoversFrame?Math.max(0,Math.min(h,navRect.bottom-frameRect.top)):0;
  ruler.dataset.pointerTop=String(rulerTop);ruler.dataset.pointerLeft=String(rulerInset+pad);
  const horizontalPad=rulerTop+pad,leftPad=pad,verticalPad=horizontalPad;
  // Ruler ticks share the same snapped paper box as pointer readouts and zoom layout.
  const ox=paper.left,oy=paper.top,paperW=paper.width,paperH=paper.height;
  const paperRight=ox+paperW,paperBottom=oy+paperH;
  const scrollbarGutter=frame.dataset.customScrollbars==='true'?17:0;
  const frameRulerRight=Math.max(leftPad+pad,w-scrollbarGutter),frameRulerBottom=Math.max(verticalPad+pad,h-scrollbarGutter);
  ruler.style.left='0';ruler.style.top='0';ruler.style.width=w+'px';ruler.style.height=h+'px';
  ruler.style.clipPath=`inset(${rulerTop}px ${scrollbarGutter}px ${scrollbarGutter}px ${rulerInset}px)`;
  ruler.style.transform=`translate(${frame.scrollLeft}px,${frame.scrollTop}px)`;
  assignCanvasPixels(ruler,w,h,dpr);
  const c=ruler.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);
  const tickStroke=window.RulerLabels.TICK_STROKE;
  if(ox>rulerInset)window.RulerLabels.paintOffPaperStrip(c,'horizontal',w,pad,rulerTop,rulerInset,Math.min(frameRulerRight,ox));
  if(paperRight<frameRulerRight)window.RulerLabels.paintOffPaperStrip(c,'horizontal',w,pad,rulerTop,paperRight,frameRulerRight);
  if(oy>verticalPad)window.RulerLabels.paintOffPaperStrip(c,'vertical',h,pad,0,verticalPad,Math.min(frameRulerBottom,oy),0);
  if(paperBottom<frameRulerBottom)window.RulerLabels.paintOffPaperStrip(c,'vertical',h,pad,0,Math.max(verticalPad,paperBottom),frameRulerBottom,0);
  window.RulerLabels.paintPaperStrip(c,'horizontal',ox,paperW,w,pad,rulerTop,pad);
  window.RulerLabels.paintPaperStrip(c,'vertical',oy,paperH,h,leftPad,0,verticalPad);
  c.strokeStyle='#263445';c.fillStyle='#111827';c.lineWidth=0.8;c.font='600 15px Segoe UI, sans-serif';
  c.beginPath();c.moveTo(leftPad,horizontalPad);c.lineTo(frameRulerRight,horizontalPad);c.moveTo(leftPad,verticalPad);c.lineTo(leftPad,frameRulerBottom);c.stroke();
  const cornerSize=pad;
  function axis(length,origin,paperLength,labelMm,pxPerMm,vertical){
    let major=factor;const series=[1,2,5];let power=Math.pow(10,Math.floor(Math.log10(70/(pxPerMm*factor))));
    major=series.map(n=>n*power).find(n=>n*pxPerMm*factor>=55)||10*power;
    const step=major*factor/10;
    const axisStart=vertical?rulerTop:pad;
    const paperEnd=origin+paperLength,axisEnd=length;
    const start=window.RulerLabels.tickStartIndex(origin,axisStart,axisEnd,pxPerMm*step),end=Math.floor((axisEnd-origin)/pxPerMm/step);
    const labels=[],labelInterval=window.RulerLabels.labelInterval(pxPerMm*factor);
    for(let i=start;i<=end;i++){
      const value=i*step/factor,isIntegerTick=Math.abs(value-Math.round(value))<1e-6;
      // Draw half as many minor divisions while keeping every whole-unit tick.
      if(i%2!==0&&!isIntegerTick)continue;
      const pos=window.RulerLabels.tickPosition(i*step,origin,paperLength,labelMm,pxPerMm),full=i%10===0,len=full?9:i%5===0?6:3;
      if(!vertical&&pos<leftPad)continue;
      if(vertical&&pos<verticalPad)continue;
      const onPaper=pos>=origin-0.5&&pos<=origin+paperLength+0.5;
      c.strokeStyle=tickStroke;c.lineWidth=full?1.1:0.8;
      c.beginPath();if(vertical){const mid=leftPad/2;c.moveTo(mid-len/2,pos);c.lineTo(mid+len/2,pos);}else{const mid=rulerTop+pad/2;c.moveTo(pos,mid-len/2);c.lineTo(pos,mid+len/2);}c.stroke();
      if(window.RulerLabels.isLabelTick(value,labelInterval))labels.push({pos,label:String(Math.round(value)),onPaper,paperStart:origin,paperEnd:origin+paperLength});
    }
    if(vertical){for(const entry of labels){if(entry.pos<verticalPad)continue;c.save();c.fillStyle='#111827';c.textAlign='center';c.textBaseline='middle';c.translate(leftPad/2,entry.pos);c.rotate(-Math.PI/2);c.fillText(entry.label,0,0);c.restore();}}
    else{c.font='600 15px Segoe UI,sans-serif';for(const entry of labels)window.RulerLabels.horizontal(c,entry,rulerTop,pad);}
  }
  axis(frameRulerRight,ox,paperW,mmW,paperRect.width/mmW,false);axis(frameRulerBottom,oy,paperH,mmH,paperRect.height/mmH,true);
  window.RulerLabels.paintIntersectionCorner(c,rulerInset,rulerTop,cornerSize);
  if(scrollbarGutter>0){
    window.RulerLabels.paintIntersectionCorner(c,Math.max(rulerInset,frameRulerRight-cornerSize),rulerTop,cornerSize);
    window.RulerLabels.paintIntersectionCorner(c,rulerInset,Math.max(rulerTop+pad,frameRulerBottom-cornerSize),cornerSize);
  }
  // Keep the Y ruler outside the scrolling/clipping preview frame. Its fixed
  // position follows the frame edge, so a visible sidebar and frame scrollbars
  // cannot cover it or clip its ticks.
  let yRuler=document.getElementById('previewLeftRuler');
  if(!yRuler){yRuler=document.createElement('canvas');yRuler.id='previewLeftRuler';yRuler.setAttribute('aria-hidden','true');yRuler.style.cssText='position:fixed;z-index:30;width:13px;pointer-events:none;max-width:none;max-height:none;';document.body.append(yRuler);}
  else if(yRuler.parentElement!==document.body)document.body.append(yRuler);
  const yTop=frameRect.top+frame.clientTop,yTopPadding=Math.max(0,rulerTop-frame.clientTop);
  const yRulerHeight=Math.max(frameRulerBottom,window.RulerLabels.visibleHeight(h,paperBottom,frameRect.bottom,yTop));
  const yVisibleSpan=window.RulerLabels.visibleSpan(0,yRulerHeight,yRulerHeight,yTopPadding);
  yRuler.style.left=(frameRect.left+rulerInset+frame.clientLeft)+'px';yRuler.style.top=yTop+'px';yRuler.style.display=ruler.style.display;
  yRuler.style.clipPath=`inset(${yVisibleSpan.start}px 0 ${Math.max(0,yRulerHeight-yVisibleSpan.end)}px 0)`;yRuler.style.width=pad+'px';/* As high as its whole screen pixels, or the picture is squeezed and its edges are blurred. */yRuler.style.height=snapPreviewCssPx(yRulerHeight,dpr)+'px';assignCanvasPixels(yRuler,pad,yRulerHeight,dpr);
  // The strip is 19.5 px wide, the canvas has whole pixels: it is cleared and filled up to its last pixel, or its right edge keeps the former paper position.
  const yc=yRuler.getContext('2d');yc.setTransform(1,0,0,1,0,0);yc.clearRect(0,0,yRuler.width,yRuler.height);yc.setTransform(yRuler.width/pad,0,0,dpr,0,0);
  if(oy>yTopPadding)window.RulerLabels.paintOffPaperStrip(yc,'vertical',yRulerHeight,pad,0,yTopPadding,Math.min(yRulerHeight,oy));
  window.RulerLabels.paintPaperStrip(yc,'vertical',oy,paperH,yRulerHeight,pad,0,yTopPadding);
  if(oy+paperH<yRulerHeight)window.RulerLabels.paintOffPaperStrip(yc,'vertical',yRulerHeight,pad,0,Math.max(yTopPadding,oy+paperH),yRulerHeight);
  const yScale=paperRect.height/mmH,yFactor=factor,ySeries=[1,2,5];
  const yPower=Math.pow(10,Math.floor(Math.log10(70/(yScale*yFactor))));
  const yMajor=ySeries.map(n=>n*yPower).find(n=>n*yScale*yFactor>=55)||10*yPower,yStep=yMajor*yFactor/10;
  const yStart=window.RulerLabels.tickStartIndex(oy,yTopPadding,yRulerHeight,yScale*yStep),yEnd=Math.floor((yRulerHeight-oy)/yScale/yStep);
  const yLabels=[],yLabelInterval=window.RulerLabels.labelInterval(yScale*yFactor);
  for(let i=yStart;i<=yEnd;i++){
    const value=i*yStep/yFactor,isIntegerTick=Math.abs(value-Math.round(value))<1e-6;
    if(i%2!==0&&!isIntegerTick)continue;
    const pos=window.RulerLabels.tickPosition(i*yStep,oy,paperH,mmH,yScale),full=i%10===0,len=full?9:i%5===0?6:3,onPaper=pos>=oy-.5&&pos<=oy+paperH+.5;
    if(pos<yTopPadding+pad||pos>frameRulerBottom+.5)continue;
    yc.strokeStyle=tickStroke;yc.lineWidth=full?1.1:0.8;
    const mid=pad/2;yc.beginPath();yc.moveTo(mid-len/2,pos);yc.lineTo(mid+len/2,pos);yc.stroke();
    if(window.RulerLabels.isLabelTick(value,yLabelInterval))yLabels.push({pos,label:String(Math.round(value)),onPaper,paperStart:oy,paperEnd:oy+paperH});
  }
  // Clear the complete rotated-label band so no minor tick or ruler spine
  // shows through any digit. Keep each label centered on its major tick.
  yc.font='600 15px Segoe UI,sans-serif';
  for(const entry of yLabels){if(entry.pos<yTopPadding+pad)continue;window.RulerLabels.vertical(yc,entry,pad);}
  window.RulerLabels.paintIntersectionCorner(yc,0,yTopPadding,cornerSize);
  if(scrollbarGutter>0)window.RulerLabels.paintIntersectionCorner(yc,0,Math.max(0,yRulerHeight-scrollbarGutter),cornerSize);

  updateRulerPointerMarkers();

}

function svgTextAlphabeticBaseline(text) {
  const original=text.getBBox(),probe=text.cloneNode(true);
  probe.removeAttribute('id');probe.style.visibility='hidden';
  probe.style.setProperty('dominant-baseline','alphabetic','important');
  probe.style.setProperty('alignment-baseline','baseline','important');
  text.parentNode.append(probe);
  try{
    const alphabetic=probe.getBBox(),start=text.getNumberOfChars()>0?text.getStartPositionOfChar(0):{x:parseFloat(text.getAttribute('x'))||original.x};
    return {x:start.x,y:(parseFloat(text.getAttribute('y'))||0)+original.y-alphabetic.y};
  }finally{probe.remove();}
}

let textInkMeasureContext=null;
function textInkBounds(svg, indexOrHost, measuredText = null) {
  const index=Number.isInteger(indexOrHost)?indexOrHost:null;
  const element=index!=null?editing?.elements?.[index]:null;
  const host=index!=null?svg.querySelector(`g[data-label-element="${index}"]`):indexOrHost;
  const texts=[...host?.querySelectorAll('text')||[]];
  if(!texts.length)return null;
  const rotationTransform=host.querySelector('g[transform*="rotate("]')?.getAttribute('transform')||'';
  const rotationMatch=/rotate\(\s*(-?[\d.]+)(?:[\s,]+(-?[\d.]+)[\s,]+(-?[\d.]+))?\s*\)/.exec(rotationTransform);
  const translationMatch=/translate\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*\)/.exec(rotationTransform);
  const spin=rotationMatch?[rotationMatch[0],rotationMatch[1],rotationMatch[2]??translationMatch?.[1]??0,rotationMatch[3]??translationMatch?.[2]??0]:null;
  const points=[],contentPoints=[],glyphBoxPoints=[];let rootMatrix;
  try{
    rootMatrix=svg.getScreenCTM();if(!rootMatrix)return null;
    for(const text of texts){
      const bbox=text.getBBox();
      const screen=text.getScreenCTM();if(!screen)continue;
      const matrix=rootMatrix.inverse().multiply(screen);
      let ink=bbox;
      if(measuredText===null||String(measuredText)===text.textContent)for(const [bx,by] of [[bbox.x,bbox.y],[bbox.x+bbox.width,bbox.y],[bbox.x,bbox.y+bbox.height],[bbox.x+bbox.width,bbox.y+bbox.height]]){const point=svg.createSVGPoint();point.x=bx;point.y=by;glyphBoxPoints.push(point.matrixTransform(matrix));}
      {
        const style=getComputedStyle(text);if(!textInkMeasureContext)textInkMeasureContext=document.createElement('canvas').getContext('2d');const ctx=textInkMeasureContext;
        if(ctx){
          // SVG geometry uses the label's mm-based user units, while Canvas
          // font sizes and TextMetrics use CSS pixels (96 px per inch).
          // Convert both ways so the ink bounds do not gain side padding.
          const pxPerSvgUnit=96/25.4;
          const fontSize=(Number(text.getAttribute('font-size'))||parseFloat(style.fontSize)/pxPerSvgUnit||9)*pxPerSvgUnit;
          ctx.font=`${style.fontStyle||'normal'} ${style.fontWeight||'400'} ${fontSize}px ${style.fontFamily||'Arial,sans-serif'}`;
          const value=(measuredText!==null&&texts.length===1)?measuredText:text.textContent;
          const liveTextDiffers=measuredText!==null&&texts.length===1&&String(value)!==String(text.textContent);
          const baseline=text.getAttribute('dominant-baseline')||style.dominantBaseline||'alphabetic';
          ctx.textBaseline=({'text-before-edge':'top','text-after-edge':'bottom','central':'middle','mathematical':'alphabetic'})[baseline]||baseline;
          const anchor=text.getAttribute('text-anchor')||'start';ctx.textAlign=anchor==='middle'?'center':anchor==='end'?'right':'left';
          const metrics=ctx.measureText(value||' '),ascent=metrics.actualBoundingBoxAscent,descent=metrics.actualBoundingBoxDescent;
          const x=Number(text.getAttribute('x'))||0,y=Number(text.getAttribute('y'))||0;
          const left=metrics.actualBoundingBoxLeft,right=metrics.actualBoundingBoxRight;
          if(Number.isFinite(ascent)&&Number.isFinite(descent)&&Number.isFinite(left)&&Number.isFinite(right)&&ascent+descent>0&&left+right>0){
            const metricLeft=x-left/pxPerSvgUnit,metricRight=x+right/pxPerSvgUnit;
            // While editing, the hidden SVG still contains the previous text.
            // Do not cap the live bounds to that stale glyph box.
            const inkLeft=liveTextDiffers?metricLeft:Math.max(bbox.x,metricLeft);
            const inkRight=liveTextDiffers?x+right/pxPerSvgUnit:Math.min(bbox.x+bbox.width,metricRight);
            const inkWidth=inkRight>inkLeft?inkRight-inkLeft:(left+right)/pxPerSvgUnit;
            let inkY,inkHeight,contentTop,contentH;
            if(baseline==='hanging'){
              const fAsc=metrics.fontBoundingBoxAscent??fontSize*.8,fDesc=metrics.fontBoundingBoxDescent??fontSize*.2;
              const aAsc=metrics.actualBoundingBoxAscent??fAsc,aDesc=metrics.actualBoundingBoxDescent??fDesc;
              const fontBoxH=(fAsc+fDesc)/pxPerSvgUnit;
              // Canvas reports actual ascent relative to the selected hanging
              // baseline already; subtract it directly instead of adding a
              // second font-ascent offset to the visible glyph position.
              inkY=y-aAsc/pxPerSvgUnit;inkHeight=(aAsc+aDesc)/pxPerSvgUnit;
              const strokeHalf=Math.max(0,parseFloat(style.strokeWidth)||0)/pxPerSvgUnit;
              const fontMmLocal=fontSize/pxPerSvgUnit;
              const symBg=element&&textSelectionHugsInk(element)&&textBackgroundShowsFill(element);
              if(symBg){
                const chrome=textSelectionChromeOutsetMm(fontMmLocal);
                contentTop=inkY-chrome-strokeHalf;contentH=Math.max(.1,inkHeight+2*chrome);
              }else{
                const bodyBottom=Math.max(y+fontBoxH,bbox.y+bbox.height,inkY+inkHeight)+strokeHalf;
                const bottomInnerPad=Math.max(strokeHalf,bodyBottom-(inkY+inkHeight));
                const topExtra=Math.max(strokeHalf,bottomInnerPad+Math.max(0,inkY-y));
                const bodyTop=Math.min(y,bbox.y,inkY)-strokeHalf-topExtra;
                contentTop=bodyTop;contentH=Math.max(.1,bodyBottom-bodyTop);
              }
            }else{
              inkY=y-ascent/pxPerSvgUnit;inkHeight=(ascent+descent)/pxPerSvgUnit;
              contentTop=inkY;contentH=inkHeight;
            }
            ink={x:inkRight>inkLeft?inkLeft:metricLeft,y:inkY,width:inkWidth,height:inkHeight};
            contentTop=contentTop??ink.y;contentH=contentH??ink.height;
            for(const [cx,cy] of [[ink.x,contentTop],[ink.x+ink.width,contentTop],[ink.x,contentTop+contentH],[ink.x+ink.width,contentTop+contentH]]){const point=svg.createSVGPoint();point.x=cx;point.y=cy;contentPoints.push(point.matrixTransform(matrix));}
          }
        }
      }
      for(const [x,y] of [[ink.x,ink.y],[ink.x+ink.width,ink.y],[ink.x,ink.y+ink.height],[ink.x+ink.width,ink.y+ink.height]]){const point=svg.createSVGPoint();point.x=x;point.y=y;points.push(point.matrixTransform(matrix));}
    }
  }catch{return null;}
  if(!points.length)return null;
  if(spin){
    const angle=Number(spin[1])*Math.PI/180,cx=Number(spin[2]),cy=Number(spin[3]),cos=Math.cos(angle),sin=Math.sin(angle);
    for(const point of points){const dx=point.x-cx,dy=point.y-cy;point.x=cx+dx*cos+dy*sin;point.y=cy-dx*sin+dy*cos;}
    for(const point of contentPoints){const dx=point.x-cx,dy=point.y-cy;point.x=cx+dx*cos+dy*sin;point.y=cy-dx*sin+dy*cos;}
    for(const point of glyphBoxPoints){const dx=point.x-cx,dy=point.y-cy;point.x=cx+dx*cos+dy*sin;point.y=cy-dx*sin+dy*cos;}
  }
  const left=Math.min(...points.map(p=>p.x)),top=Math.min(...points.map(p=>p.y)),right=Math.max(...points.map(p=>p.x)),bottom=Math.max(...points.map(p=>p.y));
  const contentTop=contentPoints.length?Math.min(...contentPoints.map(p=>p.y)):top;
  const contentBottom=contentPoints.length?Math.max(...contentPoints.map(p=>p.y)):bottom;
  // Leave only half a screen pixel for the centered 1px outline stroke so its
  // visible edge meets the rendered glyph without a perceptible gap.
  const pad=.5/Math.max(.001,Math.hypot(rootMatrix.a,rootMatrix.b));
  return{x:left-pad,y:top-pad,w:Math.max(.1,right-left)+2*pad,h:Math.max(.1,bottom-top)+2*pad,contentY:contentTop,contentH:Math.max(.1,contentBottom-contentTop),glyphBoxY:glyphBoxPoints.length?Math.min(...glyphBoxPoints.map(p=>p.y)):top,glyphBoxBottom:glyphBoxPoints.length?Math.max(...glyphBoxPoints.map(p=>p.y)):bottom,rotationCenter:spin?{x:Number(spin[2]),y:Number(spin[3])}:null};
}

function fitBarcodeSelectionBounds(box, element, svg, trimBackground = true) {
  if(!barcodeHumanReadableEnabled(element))return box;
  const ink=textInkBounds(svg,box.index);
  if(!ink)return box;
  const barBottom=box.y+Math.max(.1,barcodeBarHeightMm(element,box));
  const inkBottom=ink.y+ink.h;
  const bottom=Math.max(barBottom,inkBottom);
  if(trimBackground)svg.querySelectorAll(`[data-label-element="${box.index}"] [data-barcode-background], [data-label-element="${box.index}"] [data-text-background]`).forEach(rect=>{
    const y=Number(rect.getAttribute('y'))||0;
    rect.setAttribute('height',Math.max(0,Math.min(Number(rect.getAttribute('height'))||0,bottom-y)));
  });
  return {...box,h:Math.max(.1,Math.max(barBottom,inkBottom)-box.y),rotationCenter:ink.rotationCenter};
}

function textUsesFormattedBox(element){
  return element?.type==='text'&&(element.font_family||element.text_wrap||element.text_markup||element.text_runs||element.text_effect||Number(element.text_box_width_mm)>0);
}
function textSelectionHugsInk(element){
  if(element?.type!=='text')return false;
  const align=String(element.text_align||'left').toLowerCase();
  if(element.text_fixed_width||['center','middle','right','end','justify','distributed'].includes(align))return false;
  return !window.LabelPreview?.hasScript?.(element)&&!element.text_wrap&&!element.text_auto_fit&&!element.text_effect&&!element.text_markup&&!element.text_runs&&!element.native_text_layout;
}
const TEXT_FRAME_MIN_HEIGHT_EM=1.28;
const TEXT_FRAME_VERTICAL_PAD_FONT_EM=.38;
const TEXT_FRAME_VERTICAL_PAD_INK_RATIO=.30;
const TEXT_SELECTION_CHROME_OUTSET_EM=.075;
function textSelectionChromeOutsetMm(fontSizeMm){return Math.max(.14,Math.max(.1,fontSizeMm)*TEXT_SELECTION_CHROME_OUTSET_EM);}
function textBackgroundShowsFill(element){
  return element?.type==='text'&&(element.text_inverse||String(element.text_background||'none')!=='none');
}
function textSelectionOuterFrame(inner,fontSizeMm,element){
  const hugInk=textSelectionHugsInk(element);
  const o=hugInk?0:textSelectionChromeOutsetMm(fontSizeMm);
  return {x:inner.x-o,y:inner.y,w:Math.max(.1,inner.w+2*o),h:Math.max(.1,inner.h),textBackgroundInner:inner};
}
// The default gap above the text is a fixed 8 CSS px, but for small type that gap is larger than the text itself and the
// frame stayed huge. Cap it relative to the font size so the frame shrinks with the text.
function textSelectionTopInsetMm(element){
  if(Number.isFinite(Number(element?.selection_top_inset_mm)))return Math.max(0,Number(element.selection_top_inset_mm));
  const fontMm=Math.max(.1,(Number(element?.font_size_pt)||9)*25.4/72);
  return Math.max(0,Math.min(8*25.4/96,fontMm*.55));
}
function textSelectionBottomInsetMm(element){return Math.max(0,Number.isFinite(Number(element?.selection_bottom_inset_mm))?Number(element.selection_bottom_inset_mm):0);}
function textFrameVerticalPadMm(fontSizeMm,inkHeightMm){
  const fs=Math.max(.1,fontSizeMm),ink=Math.max(.1,inkHeightMm??fs);
  // The 0.22 mm floor made tiny type sit in a frame several times its own size, so it may not exceed the font-relative pad.
  return Math.max(Math.min(.22,fs*TEXT_FRAME_VERTICAL_PAD_FONT_EM),fs*TEXT_FRAME_VERTICAL_PAD_FONT_EM,ink*TEXT_FRAME_VERTICAL_PAD_INK_RATIO);
}
function textSelectionFrameVerticalMm(fontSizeMm,contentY,contentH,symmetricPadMm){
  const fontMm=Math.max(.1,fontSizeMm),rawBody=Math.max(.1,contentH);
  if(symmetricPadMm!=null)return {y:contentY,h:rawBody};
  // Measured content carries fixed extras that dwarf small type (3.5 em at 1 pt, 1.8 em at normal sizes); keep it proportional.
  const body=Math.min(rawBody,fontMm*1.85);
  const vPad=textFrameVerticalPadMm(fontMm,body);
  const h=Math.max(body+2*vPad,fontMm*TEXT_FRAME_MIN_HEIGHT_EM);
  return {y:contentY+rawBody/2-h/2,h};
}
// Vertical frame for single-line text that hugs its ink: the rendered glyph box padded by the same amount above and
// below. The old measured-content frame carried a fixed extra gap on top, so the text looked pushed to the bottom.
function textGlyphFrameMm(element,ink,fontMm){
  if(!Number.isFinite(ink?.glyphBoxY)||!Number.isFinite(ink?.glyphBoxBottom)||ink.glyphBoxBottom<=ink.glyphBoxY)return null;
  // The glyph box already holds the descender space below the baseline, so the default bottom pad is smaller to keep the visible gaps equal.
  const topDefault=Math.max(.15,fontMm*.2),bottomDefault=Math.max(.05,topDefault-fontMm*.1),pick=(value,fallback)=>Number.isFinite(Number(value))?Math.max(0,Number(value)):fallback;
  const top=pick(element?.selection_top_inset_mm,topDefault),bottom=pick(element?.selection_bottom_inset_mm,bottomDefault);
  const inset=Math.max(top,ink.glyphBoxBottom-(ink.y+ink.h)+bottom,ink.y-ink.glyphBoxY+top);
  return {y:ink.y-inset,h:ink.h+2*inset};
}
function fitTextSelectionBounds(box, element, svg, data) {
  if(element?.type!=='text')return box;
  const ink=textInkBounds(svg,box.index,liveElementText(element,data)||' ');
  if(!ink)return box;
  if(element.text_box_reserved)return box;
  if(element.text_fixed_width||element.text_align==='distributed')return {...box,h:Math.max(box.h,ink.h)};
  const align=String(element.text_align||'left').toLowerCase();
  const alignedSingleLine=['center','middle','right','end'].includes(align)&&!element.text_wrap&&!element.text_auto_fit&&!element.text_effect&&!element.text_markup&&!element.text_runs&&!element.native_text_layout&&!Number(element.rotation_deg);
  if(!textBackgroundShowsFill(element)&&(alignedSingleLine||textSelectionHugsInk(element)&&((Number(element.text_scale_x)||1)!==1||(Number(element.text_scale_y)||1)!==1))){
    const scaledFontMm=Math.max(.1,(Number(element.font_size_pt)||9)*25.4/72),glyphFrame=textGlyphFrameMm(element,ink,scaledFontMm);
    const pad=Math.max(textSelectionTopInsetMm(element),textSelectionBottomInsetMm(element)),top=Math.min(ink.y,ink.glyphBoxY??ink.y),bottomEdge=Math.max(ink.y+ink.h,ink.glyphBoxBottom??ink.y+ink.h);
    return {...box,x:ink.x,y:glyphFrame?glyphFrame.y:top-pad,w:ink.w,h:glyphFrame?glyphFrame.h:bottomEdge-top+2*pad,rotationCenter:ink.rotationCenter||box.rotationCenter||{x:box.x+box.w/2,y:box.y+box.h/2}};
  }
  const fontMm=Math.max(.1,(Number(element.font_size_pt)||9)*25.4/72);
  const symPad=null;
  const frame=textSelectionFrameVerticalMm(fontMm,ink.contentY??ink.y,ink.contentH??ink.h,symPad);
  const frameY=frame.y,frameH=frame.h;
  const innerFromPreview=textBackgroundInnerFrameLabelMm(element,liveElementText(element,data)||' ');
  let inner=innerFromPreview||{x:ink.x,y:frameY,w:Math.max(.1,ink.w),h:frameH};
  if(textSelectionHugsInk(element)){
    if(!innerFromPreview?.slanted) inner={...inner,x:ink.x,w:Math.max(.1,ink.w)};
    if(!textBackgroundShowsFill(element)) inner={...inner,y:frameY,h:frameH};
  }
  const outer=textSelectionOuterFrame(inner,fontMm,element);
  const hasBackground=textBackgroundShowsFill(element);
  const glyphFrame=!hasBackground&&textSelectionHugsInk(element)?textGlyphFrameMm(element,ink,fontMm):null;
  if(glyphFrame){outer.y=glyphFrame.y;outer.h=Math.max(.1,glyphFrame.h);}
  else{
    const topInsetMm=hasBackground?0:textSelectionTopInsetMm(element);
    outer.y-=topInsetMm;
    outer.h=Math.max(.1,outer.h+topInsetMm+(hasBackground?0:textSelectionBottomInsetMm(element)));
  }
  const pivot=ink.rotationCenter||box.rotationCenter||{x:outer.x+outer.w/2,y:outer.y+outer.h/2};
  if(textUsesFormattedBox(element)){
    if(textSelectionHugsInk(element)){
      return {...box,x:outer.x,y:outer.y,w:outer.w,h:outer.h,textBackgroundInner:outer.textBackgroundInner,rotationCenter:pivot};
    }
    // Text that runs past its box (no wrapping) keeps the frame around the drawn letters.
    const overflowRight=!element.text_wrap&&Number.isFinite(ink.x+ink.w)?Math.max(0,ink.x+ink.w-(box.x+box.w)):0;
    return {...box,w:box.w+overflowRight,h:Math.max(box.h,ink.h),rotationCenter:ink.rotationCenter||box.rotationCenter||{x:box.x+box.w/2,y:box.y+box.h/2}};
  }
  return {...box,x:outer.x,y:outer.y,w:outer.w,h:outer.h,textBackgroundInner:outer.textBackgroundInner,rotationCenter:pivot};
}

function databaseFieldsUsedBy(element, template=editing){
  const fields=template?.database_connection?.fields||{},sources=template?.data_sources||{},found=new Set(),seen=new Set();
  // {{object.1}} stands for the object that its source holds; the place counts only for a label without such sources.
  const scan=item=>{if(!item||seen.has(item))return;seen.add(item);
    for(const id of item.dataSourceRefs||[]){
      const def=template?.sourceDefinitions?.[id];
      if(def?.kind==='database'&&def.config?.field)found.add(def.config.field);
    }
    const bound=window.SourceModel?.tokenObjects(template,item)||[];for(const match of String(item.barcode_spec?.text??item.text??'').matchAll(/\{\{\s*([\w.\-]+)\s*\}\}/g)){const tokens=bound.filter(token=>token.key===match[1]);if(tokens.length)for(const {id}of tokens)scan(window.SourceModel.elements(template).find(other=>other.id===id));else visit(match[1]);}};
  const visit=name=>{if(seen.has(name))return;seen.add(name);const source=sources[name];if(Object.hasOwn(fields,name)&&(!source||source.type==='table'&&source.row==='auto')){found.add(name);return;}if(source?.type==='object'||/^object\.\d+$/.test(name)){scan(template?.elements?.[source?.index??Number(name.split('.')[1])]);return;}if(source?.type==='table'&&source.row==='auto'&&source.category==='Database Fields')found.add(name);};
  scan(element);return [...found];
}

let activeObjectGesture = false,deferredGestureDraw=false,deferredDataEditCanvasDraw=false,pendingGestureRevision=null;
function isDataEditInlineTextEditing(){
  return !!document.getElementById('canvasTextEditor')?.isConnected&&!!window.DataEditTool?.isActive?.();
}
let layerOrderPreview=null;
window.clearLayerOrderPreview=()=>{
  if(!layerOrderPreview)return;
  const {original,preview}=layerOrderPreview;layerOrderPreview=null;
  if(preview.isConnected)preview.replaceWith(original);
};
window.previewLayerOrder=action=>{
  window.clearLayerOrderPreview();
  if(!editing||!window.LayerOrder||!window.LabelPreview)return;
  const indices=editorSelection.size?[...editorSelection]:[editorSel],result=window.LayerOrder.reorder(editing.elements,indices,action);
  const svg=liveOverlay(),original=svg?.querySelector(':scope > g');
  if(!result.changed||!original)return;
  const W=Number(editing.width_mm)||50,H=Number(editing.height_mm)||25,gapPage=window.PageGap?.layout(editing),showGap=editorGapVisible&&!!window.PageGap?.hasGap(gapPage);
  const elements=result.elements.map(element=>element.type==='text'&&!liveElementText(element).trim()?{...element,text:'Text'}:element);
  const draft={...editing,elements,...(showGap?{page:gapPage}:{})};
  const markup=window.LabelPreview.renderPreviewSVG(draft,sampleData(editing),editorVisibleIndices(elements),qrCache,{paperPage:showGap,designSheet:true,editorPlaceholders:true,underlay:window.PageGap?.backing({show:showGap,page:gapPage,templateWidth:W,templateHeight:H})||'',before:window.PageGap?.render({show:showGap,page:gapPage,templateWidth:W,templateHeight:H})||'',after:gridSVG(W,H)});
  const holder=document.createElement('template');holder.innerHTML=markup;const rendered=holder.content.querySelector('svg');if(!rendered)return;
  const preview=document.createElementNS('http://www.w3.org/2000/svg','g');preview.setAttribute('data-layer-preview','true');preview.setAttribute('pointer-events','none');
  while(rendered.firstChild)preview.append(rendered.firstChild);
  const fill=[...preview.children].find(node=>(node.localName==='rect'||node.localName==='ellipse')&&(node.getAttribute('fill')==='#fff'||node.getAttribute('data-design-paper')==='true'));if(fill)fill.setAttribute('clip-path','url(#editor-paper-background-clip)');
  original.replaceWith(preview);layerOrderPreview={original,preview};
};
function flushPendingGestureRevision(){
  if(!pendingGestureRevision)return;
  const snapshot=pendingGestureRevision;pendingGestureRevision=null;
  // After pointerup the scene may rebuild; keep revision work off that frame too.
  setTimeout(()=>recordEditRevision(snapshot,'Before edit',{reuseState:true}),0);
}
function editorVisibleIndices(elements=[]) {
  return elements.map((element,index)=>element.enabled!==false?index:null).filter(index=>index!==null);
}
function copyLabelState(doc){
  const storage=window.DatabaseImport?.connections?.storage;
  return storage?storage.clone(doc):JSON.parse(JSON.stringify(doc));
}
function labelForSave(doc){
  return window.DatabaseImport?.connections?.storage?.packProject(doc)??doc;
}
// Keep decoded, clipped pictures and the existing paper for a position-only
// edit. Anything dynamic, a transformed group or a viewport change falls back
// to the regular renderer. Never retain a reference to a discarded document.
function staticPictureLayout(frame) {
  if(!editing.elements?.length||editing.page?.enabled||editing.background||editing.design_guide_image||
     editing.database_connection||Object.keys(editing.data_sources||{}).length||Object.keys(editing.sourceDefinitions||{}).length||
     window.DataEditTool?.isActive?.()||paperCornerDragging||editorSelection.size>1)return null;
  for(const item of editing.elements){
    if(item.type!=='image'||item.enabled===false||item.placeholder||item.source_format==='svg'||
       item.rotation_deg||item.flip_x||item.flip_y||item.barcode_spec||item.table_model||
       item.shape_preset||item.border||item.corner_radius_mm||item.dataSourceRefs?.length||
       Object.values(item).some(v=>v&&typeof v==='object'))return null;
  }
  const {elements,template_pages,designs,sourceDefinitions,data_sources,...settings}=editing;
  // Page, stock, values and field_meta are ordinary editor settings. Include them in the layout key.
  return JSON.stringify([settings,editorGrid,previewZoom,previewPan,frame._layoutVersion,
    window.devicePixelRatio,editorSel,[...editorSelection],measureUnit(),editorGapVisible]);
}
// One CSS pixel per key. A fresh key or a change in layout invalidates the
// scale. During animated zoom the transform changes even within one step.
function keyboardMoveUnit(svg,frame,repeat){
  if(!svg)return .1;
  const prior=svg._arrowUnit,revision=frame?._layoutVersion,dpr=window.devicePixelRatio;
  if(repeat&&prior&&previewZoomAnimation===null&&prior.zoom===previewZoom&&
      prior.layout===previewLayoutZoom&&prior.revision===revision&&prior.dpr===dpr)return prior.unit;
  const scale=svg.getScreenCTM()?.a;
  const unit=scale>0?1/scale:.1;
  svg._arrowUnit=previewZoomAnimation===null&&scale>0?{unit,zoom:previewZoom,layout:previewLayoutZoom,revision,dpr}:null;
  return unit;
}

// Translate the handles together, relative to their initial position, so
// repeated fractional movements never accumulate transform strings.
function movePictureControls(group,visual){
  const outline=group.querySelector('.sel'),controls=group.querySelector('[data-picture-controls]');
  if(!outline||!controls)return false;
  outline.setAttribute('x',visual.x);
  outline.setAttribute('y',visual.y);
  controls.setAttribute('transform','translate('+(visual.x-Number(controls.dataset.baseX))+' '+(visual.y-Number(controls.dataset.baseY))+')');
  return true;
}
function picturePaperEdge(frame,outside){
  if(frame.dataset.hasOffPageObjects===String(outside))return;
  frame.dataset.hasOffPageObjects=String(outside);
  updatePreviewRuler();
}
function moveStaticPictures(frame,layout){
  const svg=liveOverlay(),saved=svg?._pictureLayout,boxes=svg?._editorBoxes;
  if(!layout||saved?.key!==layout||saved.items.length!==editing.elements.length||
     boxes?.length!==saved.items.length||svg.querySelector('.multi-selection-chrome'))return false;
  const changes=[];
  for(const [i,item] of editing.elements.entries()){
    const old=saved.items[i];
    if(Object.keys(old).length!==Object.keys(item).length||Object.keys(old).some(key=>
      key!=='x_mm'&&key!=='y_mm'&&(!Object.hasOwn(item,key)||item[key]!==old[key])))return false;
    const dx=Number(item.x_mm)-Number(old.x_mm),dy=Number(item.y_mm)-Number(old.y_mm);
    if(!Number.isFinite(dx)||!Number.isFinite(dy))return false;
    if(!dx&&!dy)continue;
    const art=svg.querySelector('[data-label-element="'+i+'"]'),group=svg.querySelector('[data-editor-overlay="'+i+'"]');
    const clip=art?.querySelector(':scope > svg:only-child'),img=clip?.querySelector(':scope > g:only-child > image:only-child');
    const hit=group?.querySelector('.hit'),hover=group?.querySelector('.hover-outline');
    if(!img||!hit||!hover||art.hasAttribute('transform')||group.hasAttribute('transform')||
       !svg.querySelector('[data-overflow-highlight="'+i+'"]')||boxes[i].index!==i)return false;
    changes.push({i,item,dx,dy,clip,img,hit,hover,group});
  }
  if(!changes.length)return true;
  const scale=saved.scale;
  for(const {i,item,dx,dy,clip,img,hit,hover,group} of changes){
    const x=Number(item.x_mm)+(Number(editing.margin_mm?.left)||0);
    const y=Number(item.y_mm)+(Number(editing.margin_mm?.top)||0);
    const position=(node,x,y)=>{node.setAttribute('x',x);node.setAttribute('y',y);};
    position(clip,x,y);position(img,x,y);
    img.parentNode.setAttribute('transform','translate('+(-x)+','+(-y)+')');
    const box=boxes[i];
    box.x+=dx;box.y+=dy;
    for(const key of ['rotationCenter','contentBounds'])if(box[key])box[key]={...box[key],x:box[key].x+dx,y:box[key].y+dy};
    const visual=selectionVisualBounds(box,item);
    position(hit,box.x,box.y);position(hover,visual.x,visual.y);
    // Overflow uses the whole image, even when the selection follows just the ink.
    const full=saved.fullBoxes.get(i);
    refreshOverflowHighlightFor(svg,i,full&&{...full,x,y});
    if((editorSelection.has(i)||editorSel===i)&&!movePictureControls(group,visual))
      paintEditorOverlayChrome(box,item,false,null,scale);
    saved.items[i]={...item};
  }
  const vb=svg.viewBox.baseVal;
  picturePaperEdge(frame,boxes.some(b=>b.x<vb.x-.001||b.y<vb.y-.001||b.x+b.w>vb.x+vb.width+.001||b.y+b.h>vb.y+vb.height+.001));
  // No selection change. The normal edit notification refreshes auxiliary panels.
  return true;
}
let nudgeFrame=0;
function paintKeyboardMove(repeat){
  // Keep the undo snapshot synchronous, but debounce a pending disk write
  // until the repeat burst stops. Explicit saves still flush immediately.
  if(repeat&&editHistoryPersistTimer!==null)persistEditHistory();
  if(nudgeFrame)return;
  if(!activeObjectGesture&&!window.pageSetupCanvasSnapshot&&!document.getElementById('canvasTextEditor')){
    const frame=el('previewFrame');
    if(frame&&moveStaticPictures(frame,staticPictureLayout(frame)))return;
  }
  // Coalesce full builds. A gesture or an inline editor owns its canvas.
  nudgeFrame=requestAnimationFrame(()=>{nudgeFrame=0;drawEditorCanvas();});
}
// The objects without a usable value, as the design view marks them. While values are read again the marks stay, or they would flicker with every letter that is typed.
let markedSourceProblems={problems:[]};
function markSourceProblems(svg,data){
  const pending=data['$qlabel.previewPending'];
  if(!pending||markedSourceProblems.document!==editing.sourceDocumentId)markedSourceProblems={document:editing.sourceDocumentId,problems:pending?[]:window.SourceProblems?.find(editing,data)||[]};
  for(const {objectId,message,drawn} of markedSourceProblems.problems){
    if(drawn)continue;
    const group=svg.querySelector(`[data-editor-overlay="${editing.elements.findIndex(element=>element.id===objectId)}"]`);
    if(group)window.SourceProblems.mark(group,message);
  }
}
function drawEditorCanvas() {
  if(nudgeFrame){cancelAnimationFrame(nudgeFrame);nudgeFrame=0;}
  if(window.pageSetupCanvasSnapshot){document.dispatchEvent(new Event('preview-updated'));return;}
  if (activeObjectGesture) {deferredGestureDraw=true;return;}
  if(isDataEditInlineTextEditing()){
    deferredDataEditCanvasDraw=true;
    document.dispatchEvent(new Event('preview-updated'));
    return;
  }
  deferredGestureDraw=false;
  editorSelectionChromeKey='';
  // Commit and remove the screen editor before replacing its SVG anchor.
  document.getElementById('canvasTextEditor')?.blur();
  if (!editing) return;
  const pictureFrame=el('previewFrame'),pictureLayout=staticPictureLayout(pictureFrame);
  if(moveStaticPictures(pictureFrame,pictureLayout))return;
  window.DatabaseRecordNavigator?.sync(editing);
  databasePreviewRecord=Number(window.databasePreviewRecord)||0;
  const data = sampleData(editing);
  for(const element of editing.elements||[])if(element.shape_preset&&window.ShapeTools)window.ShapeTools.bake(element,editing.dpi||203);
  for(const element of editing.elements||[]){if(!element.table_model||!window.TableTools)continue;const bw=Number(element.bitmap_width),bh=Number(element.bitmap_height),hex=String(element.bitmap_hex||''),expected=Number.isInteger(bw)&&bw>0&&Number.isInteger(bh)&&bh>0?Math.ceil(bw/8)*bh*2:0,valid=expected>0&&hex.length===expected&&!/[^0-9a-f]/i.test(hex);if(!valid||element.table_baked_size!==element.width_mm+','+element.height_mm)window.TableTools.bake(element,data);}
  const W = Number(editing.width_mm) || 50, H = Number(editing.height_mm) || 25;
  const allIdx = editorVisibleIndices(editing.elements);
  ensureQR(qrValuesOf(editing, data, true), drawEditorCanvas, dmValuesOf(editing, data, true));
  const frame = el('previewFrame');
  frame.tabIndex=0;
  // Keep empty text objects visible in the editor. The print renderer correctly
  // omits empty values, but hiding them here makes a selected/unselected text
  // object appear to disappear from the canvas.
  const editorPreview = {
    ...editing,
    elements: (editing.elements || []).map(element => {
      const text=element.type==='text'&&!liveElementText(element,data).trim()?{...element,text:'Text',text_background:'none',text_inverse:false}:element;
      return text.text_box_border?{...text,text_box_border:false}:text;
    }),
  };
  // Table layout can grow to fit wrapped cell text during SVG rendering.
  // Resolve that layout first so hover and selection bounds use the exact same
  // dimensions as the table drawn underneath them.
  for (const element of editing.elements || []) {
    if (element?.table_model && window.TableTools?.ensureContentFits?.(element)) {
      window.TableTools.bake?.(element, data);
    }
  }
  const boxes = window.LabelPreview.computeBoxes(editorPreview, data).filter(box=>editing.elements[box.index]?.enabled!==false);
  const fullPictureBoxes=pictureLayout?new Map(boxes.map(b=>[b.index,{...b}])):null;
  const imageInkBounds=new Map();
  for(const box of boxes){
    const element=editing.elements[box.index];
    // Imported SVGs are rasterized onto a white bitmap for printing. Their
    // viewBox often contains generous whitespace, so use the actual dark-pixel
    // bounds for their editor selection frame just like transparent artwork.
    if(element?.type!=='image'||(element.transparent_background!==true&&!element.table_model&&element.source_format!=='svg')||!Number(element.bitmap_width)||!Number(element.bitmap_height))continue;
    if(element.barcode_spec)continue; // Barcode selection uses the rendered bars and text below.
    const ink=window.LabelBitmap.inkBounds(element);
    if(ink)imageInkBounds.set(box.index,{
      x:box.x+box.w*ink.x/element.bitmap_width, y:box.y+box.h*ink.y/element.bitmap_height,
      w:box.w*ink.width/element.bitmap_width, h:box.h*ink.height/element.bitmap_height
    });
  }
  const gapPage=window.PageGap?.layout(editing);
  const showPageGap=editorGapVisible&&!!window.PageGap?.hasGap(gapPage);
  const previewTemplate=showPageGap?{...editorPreview,page:gapPage}:(()=>{const {page:_page,...labelOnly}=editorPreview;return labelOnly;})();
  const svg = window.LabelPreview.renderPreviewSVG(previewTemplate, data, allIdx, qrCache, {
    paperPage:showPageGap,
    designSheet:true,
    editorPlaceholders:true,
    underlay:window.PageGap?.backing({show:showPageGap,page:gapPage,templateWidth:W,templateHeight:H})||'',
    before:window.PageGap?.render({show:showPageGap,page:gapPage,templateWidth:W,templateHeight:H,unit:measureUnit()})||'',
    after: gridSVG(W, H),
  });
  syncLiveClockTicker();
  // Preserve the paper container across object edits. Recreating it on every
  // drag frame restarted its size transition from the default full-frame size.
  let paperWrap=frame.querySelector('.canvaswrap');
  if(!paperWrap){frame.replaceChildren();paperWrap=document.createElement('div');paperWrap.className='canvaswrap';frame.append(paperWrap);}
  // Measure the workspace once, before changing the SVG. The scrollbar gutter
  // must already be in place for the initial selection geometry too.
  ensurePreviewScrollbars(frame);
  const viewport = previewContentViewport(frame);
  paperWrap.innerHTML=svg;
  const corner=Math.max(0,Number(editing.corner_radius_mm??2));
  paperWrap.style.borderRadius='0';
  // Keep overflow visible so off-label objects stay editable; label artwork is
  // clipped to the label shape in preview SVG (see label-content-clip).
  paperWrap.style.overflow='visible';
  const placed = paperWrap.querySelector('svg');
  if(placed){
    placed.style.overflow='visible';
    // Clip the paper fill to the label shape. Label element artwork is clipped
    // in preview SVG; editor handles may still extend beyond the label bounds.
    placed.style.background='transparent';
    const vb=placed.viewBox.baseVal,ns='http://www.w3.org/2000/svg';
    const artwork=document.createElementNS(ns,'g');
    while(placed.firstChild)artwork.appendChild(placed.firstChild);
    const labelW=Number(editing.width_mm)||vb.width,labelH=Number(editing.height_mm)||vb.height;
    const paperClipUsesLabel=!!editing.page?.enabled;
    const clipX=paperClipUsesLabel?0:vb.x,clipY=paperClipUsesLabel?0:vb.y,clipW=paperClipUsesLabel?labelW:vb.width,clipH=paperClipUsesLabel?labelH:vb.height;
    const defs=document.createElementNS(ns,'defs'),clip=document.createElementNS(ns,'clipPath');
    clip.id='editor-paper-background-clip';clip.setAttribute('clipPathUnits','userSpaceOnUse');
    const shape=document.createElementNS(ns,editing.label_shape==='ellipse'?'ellipse':editing.label_shape==='circle'?'circle':'rect');
    if(editing.label_shape==='ellipse'){
      shape.setAttribute('cx',clipX+clipW/2);shape.setAttribute('cy',clipY+clipH/2);
      shape.setAttribute('rx',clipW/2);shape.setAttribute('ry',clipH/2);
    }else if(editing.label_shape==='circle'){
      shape.setAttribute('cx',clipX+clipW/2);shape.setAttribute('cy',clipY+clipH/2);shape.setAttribute('r',Math.min(clipW,clipH)/2);
    }else{
      shape.setAttribute('x',clipX);shape.setAttribute('y',clipY);shape.setAttribute('width',clipW);shape.setAttribute('height',clipH);
      if(editing.label_shape==='rounded'){shape.setAttribute('rx',corner);shape.setAttribute('ry',corner);}
    }
    clip.append(shape);defs.append(clip);
    const paperFill=[...artwork.children].find(node=>(node.localName==='rect'||node.localName==='ellipse')&&(node.getAttribute('fill')==='#fff'||node.getAttribute('data-design-paper')==='true'));
    if(paperFill)paperFill.setAttribute('clip-path','url(#editor-paper-background-clip)');
    placed.append(defs,artwork);
    frame.dataset.hasOffPageObjects=String(boxes.some(box=>box.x<vb.x-.001||box.y<vb.y-.001||box.x+box.w>vb.x+vb.width+.001||box.y+box.h>vb.y+vb.height+.001));
  }
  if(placed){
    const size=sizePreviewCanvas(frame,paperWrap,placed,viewport);
    clampPreviewPan(frame,size);
  }
  if (placed) boxes.forEach(box => {
    const imageInk=imageInkBounds.get(box.index);
    const element=editing.elements[box.index];
    const catalogBarcode=box.type==='image'&&element?.barcode_spec;
    if(imageInk&&!catalogBarcode){box.x=imageInk.x;box.y=imageInk.y;box.w=imageInk.w;box.h=imageInk.h;return;}
    if(['barcode128','code39','code93','ean13'].includes(box.type)||catalogBarcode){
      Object.assign(box,fitBarcodeSelectionBounds(box,element,placed,editorSelection.has(box.index)||box.index===editorSel));
      return;
    }
    if (box.type !== 'text') return;
    Object.assign(box,fitTextSelectionBounds(box,element,placed,data));
  });

  const selectedBoxes=boxes.filter(b=>editorSelection.has(b.index)||b.index===editorSel);
  const multiSelection=selectedBoxes.length>1;
  const groupSelectionName=multiSelection&&groupedSelectionLabel(selectedBoxes.map(b=>b.index));
  let interaction = '';
  if(placed){
    const vb=placed.viewBox.baseVal,labelFace=editing.page?.enabled&&!showPageGap?{x:0,y:0,width:Number(editing.width_mm)||vb.width,height:Number(editing.height_mm)||vb.height}:null;
    const paperShape=showPageGap?{x:0,y:0,width:W,height:H}:labelFace||{x:vb.x,y:vb.y,width:vb.width,height:vb.height},selectedForDrag=new Set([...editorSelection,editorSel]),getBounds=b=>window.ObjectDistanceGuides?.bounds({...b,rotation_deg:Number(editing.elements[b.index]?.rotation_deg)||0})||{left:b.x,top:b.y,right:b.x+b.w,bottom:b.y+b.h},overflowBox=b=>{const element=editing.elements[b.index];if(element?.type!=='text'||Number(element.rotation_deg))return b;const grown=textDrawnBounds(b,element,placed);return grown?{...b,x:grown.x,y:grown.y,w:grown.w,h:grown.h}:b;},highlightBoxes=boxes.filter(b=>selectedForDrag.has(b.index)||objectOverflowsPaperShape(getBounds(overflowBox(b)),paperShape));
    if(highlightBoxes.length){
      const left=Math.min(vb.x,...highlightBoxes.map(b=>b.x)),top=Math.min(vb.y,...highlightBoxes.map(b=>b.y)),right=Math.max(vb.x+vb.width,...highlightBoxes.map(b=>b.x+b.w)),bottom=Math.max(vb.y+vb.height,...highlightBoxes.map(b=>b.y+b.h)),pad=Math.max(1,right-left,bottom-top)*4;
      const mx=left-pad,my=top-pad,mw=right-left+2*pad,mh=bottom-top+2*pad;
      let hole;
      const face=labelFace||{x:vb.x,y:vb.y,width:vb.width,height:vb.height};
      if(editing.label_shape==='ellipse')hole=`M${face.x+face.width/2} ${face.y}a${face.width/2} ${face.height/2} 0 1 0 ${face.width} 0a${face.width/2} ${face.height/2} 0 1 0 ${-face.width} 0Z`;
      else if(editing.label_shape==='circle'){const radius=Math.min(face.width,face.height)/2;hole=`M${face.x+face.width/2+radius} ${face.y+face.height/2}a${radius} ${radius} 0 1 0 ${-radius*2} 0a${radius} ${radius} 0 1 0 ${radius*2} 0Z`;}
      else if(editing.label_shape==='rounded'){const r=Math.min(face.width/2,face.height/2,Math.max(0,Number(editing.corner_radius_mm??2)));hole=`M${face.x+r} ${face.y}H${face.x+face.width-r}A${r} ${r} 0 0 1 ${face.x+face.width} ${face.y+r}V${face.y+face.height-r}A${r} ${r} 0 0 1 ${face.x+face.width-r} ${face.y+face.height}H${face.x+r}A${r} ${r} 0 0 1 ${face.x} ${face.y+face.height-r}V${face.y+r}A${r} ${r} 0 0 1 ${face.x+r} ${face.y}Z`;}
      else hole=`M${face.x} ${face.y}h${face.width}v${face.height}h${-face.width}Z`;
      interaction+=`<defs><clipPath id="editor-offpage-mask" clipPathUnits="userSpaceOnUse"><path clip-rule="evenodd" d="M${mx} ${my}h${mw}v${mh}h${-mw}Z ${hole}"/></clipPath></defs>`;
      for(const b of highlightBoxes){const element=editing.elements[b.index],angle=Number(element?.rotation_deg)||0,outside=objectOverflowsPaperShape(getBounds(overflowBox(b)),paperShape);interaction+=`<g data-overflow-highlight="${b.index}"${outside?'':' display="none"'} pointer-events="none"><path data-overflow-highlight-shape="${b.index}" d="${window.SvgSelectionHandles.overflowHighlightPath(overflowBox(b),angle)}" fill="#ef4444" fill-opacity=".24" clip-path="url(#editor-offpage-mask)"/></g>`;}
    }
  }
  boxes.forEach((b) => {
    let hits = '', sel = '', handleHits = '';
    const w = b.type === 'text' ? Math.max(b.w, 0.3) : Math.max(b.w, 2), h = b.type === 'text' ? Math.max(b.h, 0.3) : Math.max(b.h, 2);
    const element = editing.elements[b.index];
    const angle=Number(element?.rotation_deg)||0;
    const pivot=b.rotationCenter||{x:b.x+w/2,y:b.y+h/2};
    const rotation=angle?` transform="rotate(${angle} ${pivot.x} ${pivot.y})"`:'';
    if (element?.type === 'line') {
      const [start,end]=lineWorldEndpoints(b,element),matrix=placed?.getScreenCTM(),scale=Math.hypot(matrix?.a||1,matrix?.b||0);
      const thickness=Math.max(Number(element.thickness_mm)||.3,10/scale);
      hits += `<line class="hit" data-hit="${b.index}" x1="${start.x}" y1="${start.y}" x2="${end.x}" y2="${end.y}" stroke="transparent" stroke-width="${thickness}" pointer-events="stroke"/>`;
    } else {
      hits += `<rect class="hit" data-hit="${b.index}" x="${b.x}" y="${b.y}" width="${w}" height="${h}"${rotation}/>`;
    }
    if (!window.DataEditTool?.isActive?.() && (editorSelection.has(b.index) || b.index === editorSel)) {
      const selected = element;
      const visual = selectionVisualBounds(b, selected);
      const visualPivot=b.rotationCenter||{x:visual.x+visual.w/2,y:visual.y+visual.h/2};
      const visualRotation=angle&&element.type!=='line'?` transform="rotate(${angle} ${visualPivot.x} ${visualPivot.y})"`:'';
      if(element.type!=='line')sel += `<rect class="sel" x="${visual.x}" y="${visual.y}" width="${visual.w}" height="${visual.h}"${visualRotation}/>`;
      if(multiSelection&&!groupSelectionName)sel += selectionNameSVG(visual,selected);
      if(!multiSelection){
        const handles=elementHandlesSVG(visual.x,visual.y,visual.w,visual.h,b.index,selected,visual);
        handleHits+=pictureLayout?'<g data-picture-controls="" data-base-x="'+visual.x+'" data-base-y="'+visual.y+'">'+handles+'</g>':handles;
      }
    }
    const hoverBounds=selectionVisualBounds(b,element);
    const hoverPivot=b.rotationCenter||{x:hoverBounds.x+hoverBounds.w/2,y:hoverBounds.y+hoverBounds.h/2};
    const hoverRotation=angle&&element.type!=='line'?` transform="rotate(${angle} ${hoverPivot.x} ${hoverPivot.y})"`:'';
    const hoverOutline=element.type==='line'?'':`<rect class="hover-outline" x="${hoverBounds.x}" y="${hoverBounds.y}" width="${Math.max(.1,hoverBounds.w)}" height="${Math.max(.1,hoverBounds.h)}"${hoverRotation}/>`;
    let hoverTableControls='';
    if(element?.table_model&&!handleHits&&window.TableCornerControls){
      const matrix=placed?.getScreenCTM(),scale=1/Math.max(.01,Math.hypot(matrix?.a||1,matrix?.b||0));
      const controls='';
      const columns=window.TableTools?.lengths(element.table_model.columns,Number(element.width_mm)||w)||[],rows=window.TableTools?.lengths(element.table_model.rows,Number(element.height_mm)||h)||[];
      let lines='',dx=0,dy=0;
      for(let i=0;i<=columns.length;i++){lines+=`<line class="table-divider-hit" data-table-index="${b.index}" data-table-axis="columns" data-table-divider="${i}" x1="${b.x+dx}" y1="${b.y}" x2="${b.x+dx}" y2="${b.y+h}"/>`;dx+=columns[i]||0;}
      for(let i=0;i<=rows.length;i++){lines+=`<line class="table-divider-hit" data-table-index="${b.index}" data-table-axis="rows" data-table-divider="${i}" x1="${b.x}" y1="${b.y+dy}" x2="${b.x+w}" y2="${b.y+dy}"/>`;dy+=rows[i]||0;}
      hoverTableControls=rotation?`<g${rotation}>${lines}${controls}</g>`:lines+controls;
    }
    interaction += `<g data-editor-overlay="${b.index}" class="${sel||handleHits?'is-selected':''}">${hoverOutline}${hits}${sel}${handleHits}${hoverTableControls}</g>`;
  });
  if(multiSelection&&placed){
    const matrix=placed.getScreenCTM(),scale=Math.max(.01,Math.hypot(matrix?.a||1,matrix?.b||0));
    interaction+=multiSelectionChromeMarkup(selectedBoxes,scale);
  }
  if(placed)placed._editorBoxes=boxes;
  if(placed&&pictureLayout)placed._pictureLayout={key:pictureLayout,fullBoxes:fullPictureBoxes,scale:editorOverlayPixelsPerMm(placed),items:editing.elements.map(item=>({...item}))};
  placed?.insertAdjacentHTML('beforeend', interaction);
  if(placed)for(const box of boxes){
    const fields=databaseFieldsUsedBy(editing.elements[box.index]);if(!fields.length)continue;
    const group=placed.querySelector(`[data-editor-overlay="${box.index}"]`);if(!group)continue;
    const x=box.x+box.w+.35,y=box.y-.2,ns='http://www.w3.org/2000/svg',badge=document.createElementNS(ns,'g');
    badge.setAttribute('class','source-origin-badge');badge.setAttribute('transform',`translate(${x} ${y})`);badge.setAttribute('aria-label','Database field: '+fields.join(', '));
    const title=document.createElementNS(ns,'title');title.textContent='Database: '+fields.join(', ');badge.append(title);
    const plate=document.createElementNS(ns,'rect');plate.setAttribute('x','0');plate.setAttribute('y','-1.25');plate.setAttribute('width','2.5');plate.setAttribute('height','2.5');plate.setAttribute('rx','.65');plate.setAttribute('fill','#fff');plate.setAttribute('stroke','#2563eb');plate.setAttribute('stroke-width','.12');badge.append(plate);
    const icon=document.createElementNS(ns,'path');icon.setAttribute('d','M.48-.72c0-.2.35-.34.78-.34s.78.14.78.34-.35.34-.78.34S.48-.52.48-.72Zm0 0v.92c0 .19.35.34.78.34s.78-.15.78-.34v-.92M.48-.25c0 .19.35.34.78.34s.78-.15.78-.34');icon.setAttribute('transform','translate(0 .26)');badge.append(icon);group.append(badge);
  }
  if(placed)markSourceProblems(placed,data);
  for(const b of boxes){const e=editing.elements[b.index];if(e.table_model?.overflow&&e.table_model.errors.warning){const n=document.createElementNS('http://www.w3.org/2000/svg','text');n.setAttribute('x',b.x);n.setAttribute('y',b.y-1);n.setAttribute('font-size','2');n.setAttribute('fill','#b42318');n.setAttribute('pointer-events','none');n.textContent='Content Does Not Fit';placed?.append(n);}}
  renderSidebarDataSources();
  syncPreviewZoomControl();
  el('previewNote').textContent = `${editing.dpi || 203} dpi (${t('prev.note.editor')})`;
  if(editing.page?.enabled){const p=editing.page,extentW=(Number(p.left_mm)||0)+(Number(p.right_mm)||0)+(Number(p.columns)||1)*editing.width_mm+((Number(p.columns)||1)-1)*(Number(p.gap_x_mm)||0),extentH=(Number(p.top_mm)||0)+(Number(p.bottom_mm)||0)+(Number(p.rows)||1)*editing.height_mm+((Number(p.rows)||1)-1)*(Number(p.gap_y_mm)||0);if(extentW>Number(p.width_mm)+.01||extentH>Number(p.height_mm)+.01)el('previewNote').textContent+=' · Template layout exceeds paper size. Adjust template size or margins in Layout.';}
  const designName={front:'Front / item template',back:'Back / item template',page:'Page template'}[editing.design_active||'front']||'Front / item template';
  el('previewNote').textContent+=` · ${designName} · Separate front/back: ${editing.separate_sides?'On':'Off'} · Back rotation: ${editing.back_rotate_180?'180°':'Off'} · Page template: ${editing.page_template_enabled?'On':'Off'}`;
  refreshObjectTools();
  attachCanvasHandlers();
  bindOverlayHandlePointerDown(placed);
  bindPreviewNavigation();
  updatePreviewRuler();
  document.dispatchEvent(new Event('editor-selection-changed'));
  if(!paperCornerDragging)renderPaperCornerControl(paperWrap, placed);
}
window.setEditorGapVisible=visible=>{editorGapVisible=!!visible;drawEditorCanvas();};

function lineWorldEndpoints(box,element){return window.LineGeometry.endpoints(element,box);}
function selectionVisualBounds(box, element) {
  if (element?.type === 'line') {
    const [a,b]=lineWorldEndpoints(box,element),dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy),half=Math.max(.1,Number(element.thickness_mm)||.3)/2;
    const padX=length?half*Math.abs(dy)/length:half,padY=length?half*Math.abs(dx)/length:half;
    return {x:Math.min(a.x,b.x)-padX,y:Math.min(a.y,b.y)-padY,w:Math.abs(dx)+2*padX,h:Math.abs(dy)+2*padY,linePoints:[a,b]};
  }
  const x2 = box.x + box.w;
  const y2 = box.y + box.h;
  if (element?.type === 'box' || element?.type === 'ellipse') {
    const thickness = Math.max(0.1, Number(element.thickness_mm) || 0.3);
    return { x: box.x - thickness / 2, y: box.y - thickness / 2, w: box.w + thickness, h: box.h + thickness };
  }
  // Table grid strokes are centered on the table bounds. Keep the green
  // selection frame on the outside edge of those strokes so it does not leave
  // a visible gap, especially along the bottom row.
  if (element?.table_model) {
    const thickness = Math.max(0, Number(element.table_model.stroke) || 0);
    const inset = Math.min(thickness / 2, Math.max(0, Math.min(box.w, box.h) / 2));
    return { x: box.x - inset, y: box.y - inset, w: box.w + inset * 2, h: box.h + inset * 2, rotationCenter: box.rotationCenter };
  }
  if(element?.type==='image'&&element.transparent_background===true){const pad=Math.max(.12,Number(element.thickness_mm)||.12);return{x:box.x-pad,y:box.y-pad,w:box.w+pad*2,h:box.h+pad*2,rotationCenter:box.rotationCenter};}
  return { x: box.x, y: box.y, w: box.w, h: box.h, rotationCenter: box.rotationCenter };
}
function textDrawnBounds(box, element, svgOverride) {
  try {
    const svg = svgOverride || liveOverlay(), index = editing?.elements?.indexOf(element);
    const group = svg && Number.isInteger(index) && index >= 0 ? svg.querySelector('[data-label-element="' + index + '"]') : null;
    if (!group || typeof group.getBBox !== 'function') return null;
    const bb = group.getBBox();
    if (!bb || !(bb.width > 0 && bb.height > 0)) return null;
    const margin = editing.margin_mm || {}, ml = Number(margin.left) || 0, mt = Number(margin.top) || 0;
    const left = Math.min(box.x, bb.x - ml), top = Math.min(box.y, bb.y - mt);
    const right = Math.max(box.x + box.w, bb.x + bb.width - ml), bottom = Math.max(box.y + box.h, bb.y + bb.height - mt);
    if (left >= box.x - 1e-6 && top >= box.y - 1e-6 && right <= box.x + box.w + 1e-6 && bottom <= box.y + box.h + 1e-6) return null;
    return { x: left, y: top, w: right - left, h: bottom - top, rotationCenter: box.rotationCenter };
  } catch (error) { return null; }
}

function drawStockPreview() {
  const w = Math.max(1, Number(editing.width_mm) || 51);
  const h = Math.max(1, Number(editing.height_mm) || 25);
  const left = Math.max(0, Number(editing.stock?.liner_left_mm ?? el('stockLeft').value) || 0);
  const right = Math.max(0, Number(editing.stock?.liner_right_mm ?? el('stockRight').value) || 0);
  const total = w + left + right;
  const gap = 2;
  const type = editing.stock?.type || el('stockType').value;
  const radius = type === 'die-cut' ? 0.8 : 0;
  el('stockPreview').innerHTML = `<svg viewBox="0 0 ${total} ${h + gap * 2}" style="width:100%;max-height:240px;" role="img" aria-label="Label and liner preview"><rect width="${total}" height="${h + gap * 2}" fill="#999" stroke="#555" stroke-width="0.2"/><rect x="${left}" y="${type === 'continuous' ? 0 : gap}" width="${w}" height="${type === 'continuous' ? h + gap * 2 : h}" rx="${radius}" fill="white" stroke="#555" stroke-width="0.2"/>${type === 'black-mark' ? `<rect x="0" y="0" width="${total}" height="1" fill="black"/>` : ''}</svg>`;
  el('stockSizeNote').textContent = `Label ${formatSize(w,h,measureUnit(),editing.dpi)} · Total width with liner ${mmToUnit(total,measureUnit(),editing.dpi)} ${unitSuffix()}`;
}

function resizeCursor(anchor, rotation){
  const local={e:0,se:45,s:90,sw:135,w:180,nw:225,n:270,ne:315}[anchor];
  if(local==null)return 'default';
  const angle=((local+(Number(rotation)||0))%180+180)%180;
  return ['ew-resize','nwse-resize','ns-resize','nesw-resize'][Math.round(angle/45)%4];
}
function selectionNameSVG(box,element,scale=editorOverlayPixelsPerMm()){
  return window.EditorSelectionRender?.renderObjectName(element,box,scale,elementTypeLabel(element))||'';
}
function positionSelectionName(group,box,element){
  const name=group?.querySelector('.selection-object-name');if(!name)return;
  name.querySelector('.selection-object-name-anchor')?.setAttribute('transform',`translate(${box.x} ${box.y})`);
  const angle=element?.type==='line'?0:Number(element?.rotation_deg)||0,pivot=box.rotationCenter||{x:box.x+box.w/2,y:box.y+box.h/2};
  if(angle)name.setAttribute('transform',`rotate(${angle} ${pivot.x} ${pivot.y})`);else name.removeAttribute('transform');
}
function barcodeHumanReadableEnabled(element){
  if(!element)return false;
  if(element.barcode_spec)return element.barcode_spec.show_text!==false;
  return ['barcode128','code39','code93','ean13'].includes(element.type)&&element.show_text!==false;
}
function barcodeBarHeightMm(element,box){
  const width=Number(box?.w)||Number(element?.width_mm)||10;
  if(element?.barcode_spec&&window.catalogBarHeightMm)return window.catalogBarHeightMm(element,width);
  return Number(element?.bar_height_mm)||10;
}
function elementHandlesSVG(x, y, w, h, index, element, box, pxPerMm) {
  let objectName=selectionNameSVG({...box,x,y,w,h},element,pxPerMm);
  if(element?.type==='line'){
    const points=box?.linePoints||lineWorldEndpoints(box||{x,y,w,h},element),matrix=liveOverlay()?.getScreenCTM();
    return objectName+window.LineControls.render(points,index,Math.hypot(matrix?.a||1,matrix?.b||0),!!element.locked,{showReset:window.TransformHistory?.has(element,index)});
  }
  const controlSvg=pxPerMm?null:el('previewFrame')?.querySelector('.canvaswrap > svg'),controlRect=controlSvg?.getBoundingClientRect(),controlView=controlSvg?.viewBox?.baseVal,controlPixelsPerMm=Math.max(.01,Math.min((controlRect?.width||1)/(controlView?.width||1),(controlRect?.height||1)/(controlView?.height||1))),controlScale=1/(pxPerMm||controlPixelsPerMm);
  const pts = [
    ['nw', x, y], ['n', x + w / 2, y], ['ne', x + w, y],
    ['e', x + w, y + h / 2], ['se', x + w, y + h],
    ['s', x + w / 2, y + h], ['sw', x, y + h], ['w', x, y + h / 2],
  ];
  const barcode=['barcode128','code39','code93','ean13'].includes(element?.type)||!!element?.barcode_spec;
  if(barcode&&window.ObjectPosition&&window.LabelPreview?.positionBounds){try{
    const data=sampleData(editing),raw=window.LabelPreview.computeBoxes(editing,data).find(b=>b.index===index),bounds=window.LabelPreview.positionBounds(element,raw,editing.dpi,data),v=window.ObjectPosition.positionToDisplay(element,bounds,editing);
    const ax=v.x+(Number(editing.width_mm)||0)*({left:0,center:.5,right:1}[v.originX])+(Number(editing.margin_mm?.left)||0),ay=v.y+(Number(editing.height_mm)||0)*({top:0,center:.5,bottom:1}[v.originY])+(Number(editing.margin_mm?.top)||0),r=4*controlScale;
    objectName+='<g data-position-anchor-marker="'+v.anchor+'" transform="translate('+ax+' '+ay+')" pointer-events="none"><title>Anchor: '+v.anchor+'</title><circle r="'+r+'" fill="#fff" stroke="#2563eb" stroke-width="'+controlScale+'"/><path d="M'+(-r*1.5)+' 0H'+(r*1.5)+'M0 '+(-r*1.5)+'V'+(r*1.5)+'" stroke="#2563eb" stroke-width="'+controlScale+'"/></g>';
  }catch(_){} }
  const angle=Number(element?.rotation_deg)||0;
  const dots=pts.map(([a,cx,cy])=>{
    const corner=['nw','ne','se','sw'].includes(a);
    const r=5*controlScale,hit=10*controlScale;
    const marker=corner?`<circle class="handle-dot" data-anchor="${a}" cx="${cx}" cy="${cy}" r="${r}" style="fill:#fff;stroke:#16a34a;stroke-width:${controlScale};visibility:${window.SvgSelectionHandles?.cornerVisibility(element,a)||'hidden'}"/>`: `<rect class="handle-dot" data-anchor="${a}" x="${cx-(a==='n'||a==='s'?7:3)*controlScale}" y="${cy-(a==='n'||a==='s'?3:7)*controlScale}" width="${(a==='n'||a==='s'?14:6)*controlScale}" height="${(a==='n'||a==='s'?6:14)*controlScale}" rx="${3*controlScale}" style="fill:#fff;stroke:#16a34a;stroke-width:${controlScale}"/>`;
    if(element.table_model&&!corner)return '';
    return element.locked?'':marker+`<circle class="handle-hit handle-${a}" data-handle="${index}" data-anchor="${a}" cx="${cx}" cy="${cy}" r="${hit}" style="cursor:${resizeCursor(a,angle)}">${element.type==="text"&&["w","e"].includes(a)?"<title>Drag to resize text box · Shift + drag to stretch text</title>":""}</circle>`;
  }).join('');
  const rotationCenter=box?.rotationCenter||{x:x+w/2,y:y+h/2};
  const tableCornerControls='';
  const canAdjustStroke=!element?.locked&&(!element?.table_model||!element.table_model.locked)&&(element?.type==='box'||!!element?.table_model),strokeWidthControl=canAdjustStroke?`<g class="stroke-width-control" transform="translate(${x+w+18*controlScale} ${y+h+18*controlScale}) scale(${controlScale})"><title>Click to increase line thickness; drag left or right to adjust</title><circle class="stroke-width-hit" data-handle="${index}" cx="0" cy="0" r="18" fill="transparent" style="pointer-events:all;cursor:ew-resize"/><circle cx="0" cy="0" r="13" fill="#fff" stroke="#b7dfc4" stroke-width="1.2" pointer-events="none"/>${window.StrokeWidthControl?.renderHoverRing()||''}<path d="M-6-6h12m-3-3 3 3-3 3m-6-6-3 3 3 3M-7 5h14" fill="none" stroke="#166534" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/><path d="M-5 2h10" fill="none" stroke="#166534" stroke-width="3.2" stroke-linecap="round" pointer-events="none"/></g>`:'';
  const strokeWidthEdgeGuide=canAdjustStroke&&window.StrokeWidthControl?window.StrokeWidthControl.renderEdgeGuide({x,y,w,h,scale:controlScale,index}):'';
  const frameContent=dots+tableCornerControls+strokeWidthEdgeGuide+strokeWidthControl;
  const frame=angle?`<g transform="rotate(${angle} ${rotationCenter.x} ${rotationCenter.y})">${frameContent}</g>`:frameContent;
  const radians=angle*Math.PI/180,points=[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}].map(point=>{const dx=point.x-rotationCenter.x,dy=point.y-rotationCenter.y;return{x:rotationCenter.x+dx*Math.cos(radians)-dy*Math.sin(radians),y:rotationCenter.y+dx*Math.sin(radians)+dy*Math.cos(radians)};});
  const bounds=[{x:Math.min(...points.map(p=>p.x)),y:Math.min(...points.map(p=>p.y))},{x:Math.max(...points.map(p=>p.x)),y:Math.max(...points.map(p=>p.y))}];
  const floatingContent=window.LineControls.render([{x,y},{x:x+w,y:y+h}],index,1/controlScale,!!element.locked,{showEndpoints:false,kind:elementTypeLabel(element).toLowerCase(),showReset:window.TransformHistory?.has(element,index)});
  const floating=angle?`<g transform="rotate(${angle} ${rotationCenter.x} ${rotationCenter.y})">${floatingContent}</g>`:floatingContent;
  let tableDividers='';
  if(element?.table_model&&!element.table_model.locked&&window.TableTools){
    const model=element.table_model,columnSizes=window.TableTools.lengths(model.columns||[],Number(element.width_mm)||w),rowSizes=window.TableTools.lengths(model.rows||[],Number(element.height_mm)||h),dpi=(editing?.dpi||203)/25.4,pixelWidth=Math.max(1,Math.ceil((Number(element.width_mm)||w)*dpi)),pixelHeight=Math.max(1,Math.ceil((Number(element.height_mm)||h)*dpi)),columnEdges=window.TableTools.rasterEdges(columnSizes,Number(element.width_mm)||w,pixelWidth),rowEdges=window.TableTools.rasterEdges(rowSizes,Number(element.height_mm)||h,pixelHeight),markers=[];
    for(let i=0;i<columnEdges.length;i++){const offset=x+columnEdges[i];markers.push(`<line class="table-divider-hit" data-table-index="${index}" data-table-axis="columns" data-table-divider="${i}" x1="${offset}" y1="${y}" x2="${offset}" y2="${y+h}"/>`);}
    for(let i=0;i<rowEdges.length;i++){const offset=y+rowEdges[i];markers.push(`<line class="table-divider-hit" data-table-index="${index}" data-table-axis="rows" data-table-divider="${i}" x1="${x}" y1="${offset}" x2="${x+w}" y2="${offset}"/>`);}
    if(markers.length)tableDividers=`<g${angle?` transform="rotate(${angle} ${rotationCenter.x} ${rotationCenter.y})"`:''}>${markers.join('')}</g>`;
  }
  if(!barcode||!barcodeHumanReadableEnabled(element))return `${objectName}${tableDividers}${frame}${floating}`;
  const hriGap=Math.max(0,Number.isFinite(Number(element.hri_gap_mm))?Number(element.hri_gap_mm):0.6),barHeight=barcodeBarHeightMm(element,box),offset=Math.max(-hriGap,Number(element.hri_offset_mm)||0),align=element.hri_align||'center';
  const hriPoint=window.BarcodeHriResize?.handlePoint?.({x,y:box?.y||0,w,barHeight,gap:hriGap,offset,align})||{x:x+w*(align==='left'?0:align==='right'?1:.5),y:(box?.y||0)+barHeight+hriGap+offset};
  const hx=hriPoint.x,hy=hriPoint.y;
  const hriHandle=`<circle class="hri-handle-dot" cx="${hx}" cy="${hy}" r="${5*controlScale}"/><circle class="hri-handle-hit" data-handle="${index}" cx="${hx}" cy="${hy}" r="${4*controlScale}"/>`;
  return `${objectName}${tableDividers}${frame}${floating}${angle?`<g transform="rotate(${angle} ${rotationCenter.x} ${rotationCenter.y})">${hriHandle}</g>`:hriHandle}`;
}

function elementTypeLabel(element) {
  if (element?.table_model) return 'Table';
  if (element?.symbol_font) return 'Symbol';
  if (element?.shape_preset) return element.label||'Shape';
  if (element?.source_format==='svg') return 'SVG';
  const labels={text:'Text',barcode128:'Barcode',code39:'Barcode',code93:'Barcode',ean13:'Barcode',qrcode:'QR Code',datamatrix:'Data Matrix',image:'Picture',line:'Line',box:'Rectangle',ellipse:'Ellipse',inverse:'Inverse'};
  return labels[element?.type]||'Object';
}

function liveElementText(elem, data) {
  return window.ObjectData.resolve(elem||{},data||sampleData(editing));
}

function barcodeModuleCount(elem) {
  const text = liveElementText(elem) || (elem.type === 'ean13' ? '000000000000' : '000');
  const B = window.Barcode;
  if (!B) return Math.max(20, (text.length || 6) * 11);
  if (elem.type === 'ean13') {
    // Data that is not an EAN-13 is shown as an error frame of the usual EAN-13 size (95 modules).
    const enc = B.encodeEAN13(text);
    return enc && enc.bits ? enc.bits.length : 95;
  }
  const widths = elem.type === 'code39' ? B.encode39(text)
    : elem.type === 'code93' ? B.encode93(text)
    : B.encode128B(text);
  return (widths || []).reduce((a, n) => a + n, 0) || 40;
}

function boxFromAnchor(orig, pt, anchor, aspectRatio) {
  if(aspectRatio&&Number.isFinite(aspectRatio)&&aspectRatio>0&&['nw','ne','sw','se'].includes(anchor)){
    const right=anchor.includes('e'),bottom=anchor.includes('s');
    const fixedX=right?orig.x:orig.x+orig.w,fixedY=bottom?orig.y:orig.y+orig.h;
    const wantedW=Math.abs(pt.x-fixedX),wantedH=Math.abs(pt.y-fixedY);
    const scale=Math.max(0.01,wantedW/orig.w,wantedH/orig.h);
    const w=Math.round(orig.w*scale*1000)/1000,h=Math.round(orig.h*scale*1000)/1000;
    return {x:right?fixedX:fixedX-w,y:bottom?fixedY:fixedY-h,w,h};
  }
  if(aspectRatio&&Number.isFinite(aspectRatio)&&aspectRatio>0&&['n','s','e','w'].includes(anchor)){
    const horizontal=anchor==='e'||anchor==='w';
    const scale=horizontal?Math.abs(pt.x-(anchor==='e'?orig.x:orig.x+orig.w))/orig.w:Math.abs(pt.y-(anchor==='s'?orig.y:orig.y+orig.h))/orig.h;
    const w=Math.max(0.01,orig.w*scale),h=Math.max(0.01,orig.h*scale);
    return {x:anchor==='w'?orig.x+orig.w-w:horizontal?orig.x:orig.x+(orig.w-w)/2,y:anchor==='n'?orig.y+orig.h-h:horizontal?orig.y+(orig.h-h)/2:orig.y,w,h};
  }
  let x1 = orig.x, y1 = orig.y, x2 = orig.x + orig.w, y2 = orig.y + orig.h;
  if (anchor.indexOf('w') !== -1) x1 = pt.x;
  if (anchor.indexOf('e') !== -1) x2 = pt.x;
  if (anchor.indexOf('n') !== -1) y1 = pt.y;
  if (anchor.indexOf('s') !== -1) y2 = pt.y;
  const x = Math.min(x1, x2), y = Math.min(y1, y2);
  const right = snapEditorValue(Math.max(x1, x2), 'x'), bottom = snapEditorValue(Math.max(y1, y2), 'y');
  const left = snapEditorValue(x, 'x'), top = snapEditorValue(y, 'y');
  return { x: left, y: top, w: Math.max(1, right - left), h: Math.max(1, bottom - top) };
}

function applyElementBox(elem, box, origBox, {sizeSingleLineText=false}={}) {
  const dpi = (editing && editing.dpi) || 203;
  elem.x_mm = Math.max(designPaperBounds().minX, box.x - (editing.margin_mm?.left || 0));
  elem.y_mm = Math.max(designPaperBounds().minY, box.y - (editing.margin_mm?.top || 0));
  const dw = Math.abs(box.w - origBox.w) > 0.15;
  const dh = Math.abs(box.h - origBox.h) > 0.15;
  const barcodes = ['barcode128', 'code39', 'code93', 'ean13'];
  if (elem.type === 'text') {
    const formattedBox=elem.font_family||elem.text_wrap||elem.text_effect||elem.text_markup||elem.text_runs||Number(elem.text_box_width_mm)>0||elem.text_align&&elem.text_align!=='left';
    if(formattedBox&&!sizeSingleLineText){if(dw)elem.text_box_width_mm=Math.max(1,box.w);if(dh)elem.text_box_height_mm=Math.max(1,box.h);elem.text_scale_x=1;elem.text_scale_y=1;}
    else {if(dw)elem.text_scale_x=Math.max(.05,Math.min(20,(Number(elem.text_scale_x)||1)*box.w/Math.max(.1,origBox.w)));if(dh)elem.text_scale_y=Math.max(.05,Math.min(20,(Number(elem.text_scale_y)||1)*box.h/Math.max(.1,origBox.h)));}
  } else if (barcodes.includes(elem.type)) {
    // A drag calls this for every mouse move, so each move starts from the size at pointerdown. Measured from the bars of the
    // move before, the part under them would be taken off again and again until the bars collapse (or overshoot while growing).
    if (origBox.barcodeSize) Object.assign(elem, origBox.barcodeSize);
    if (dh) {
      // HRI height depends on the symbology and font. Measure its actual
      // fixed contribution from the unscaled box instead of subtracting an
      // arbitrary constant that can make the final barcode shorter.
      const extra = elem.show_text === false ? 0 : Math.max(0, Number(origBox.h) - (Number(elem.bar_height_mm) || 0));
      elem.bar_height_mm = Math.max(2, Math.ceil((box.h - extra) * 10) / 10);
    }
    if (dw) {
      const mods = barcodeModuleCount(elem);
      const moduleMm = box.w / Math.max(1, mods);
      // Never round a drawn barcode down: doing so makes the printed artwork
      // smaller than the rectangle the user just dragged.
      elem.module_width = Math.max(0.2, Math.ceil((moduleMm * dpi / 25.4) * 10) / 10);
    }
  } else if (elem.type === 'qrcode') {
    // A QR symbol must remain square to scan, but a wide/tall drag should
    // enlarge it from its longest side instead of shrinking to the shortest.
    elem.width_mm = Math.max(1, Math.max(box.w, box.h));
  } else if (elem.type === 'datamatrix') {
    elem.magnification = Math.min(20, Math.max(1, Math.ceil(Math.max(box.w, box.h) / 4)));
  } else if (elem.table_model && tableResizeBases.has(elem) && window.TableTools?.lengths) {
    const base=tableResizeBases.get(elem),round=value=>Math.round(value*10000)/10000;
    if(dw){const sizes=base.widths??=window.TableTools.lengths(base.columns, base.width);const scale=box.w/Math.max(.1,base.width);elem.table_model.columns.forEach((column,i)=>{column.mode='Fixed';column.size=round(Math.max(Number(column.min)||.1,(sizes[i]||0)*scale));});elem.table_model.autoWidth=false;elem.width_mm=Math.max(.3,box.w);}
    if(dh){const sizes=base.heights??=window.TableTools.lengths(base.rows, base.height);const scale=box.h/Math.max(.1,base.height);elem.table_model.rows.forEach((row,i)=>{row.mode='Fixed';row.size=round(Math.max(Number(row.min)||.1,(sizes[i]||0)*scale));});elem.table_model.autoHeight=false;elem.height_mm=Math.max(.3,box.h);}
  } else {
    if (dw) elem.width_mm = Math.max(0.3, box.w);
    if (dh) elem.height_mm = Math.max(0, box.h);
  }
}

// Restituisce l'SVG overlay attualmente nel DOM (viene ricreato ad ogni ridisegno).
function liveOverlay() { return el('previewFrame')?.querySelector('.canvaswrap > svg') || null; }
const tableResizeBases=new WeakMap();

function clientToMm(evt, svg) {
  if (!svg) return null;
  const m = svg.getScreenCTM();
  if (!m) return null;
  const pt = svg.createSVGPoint(); pt.x = evt.clientX; pt.y = evt.clientY;
  const p = pt.matrixTransform(m.inverse());
  return { x: p.x, y: p.y };
}

function pastePointFromEvent(event){
  const svg=liveOverlay(),point=clientToMm(event,svg),paper=designPaperBounds();
  if(!point||point.x<paper.x||point.x>paper.x+paper.width||point.y<paper.y||point.y>paper.y+paper.height)return null;
  lastPastePointMm=point;
  return {...point};
}
function placementPointFromEvent(event){
  const svg=liveOverlay(),point=clientToMm(event,svg);
  if(!point||!editing)return null;
  const paper=designPaperBounds();
  const clamped={x:Math.max(paper.minX,Math.min(paper.maxX,point.x)),y:Math.max(paper.minY,Math.min(paper.maxY,point.y))};
  lastPastePointMm=clamped;
  return {...clamped};
}
window.captureEditorPastePoint=pastePointFromEvent;
window.captureEditorPlacementPoint=placementPointFromEvent;
document.addEventListener('pointermove',event=>{
  if(activeObjectGesture)return;
  if(!editing||!el('previewFrame')?.contains(event.target)){lastPastePointMm=null;return;}
  pastePointFromEvent(event);
});

function bindLineSelectionControls(svg){
  if(!svg)return;
  if(!svg._dividerAddBound){
    svg._dividerAddBound=true;let timer=null,current=null,button=null;
    const clear=()=>{clearTimeout(timer);timer=null;button?.remove();button=null;current=null;};
    svg.addEventListener('pointerover',event=>{
      if(event.target.closest?.('.table-divider-add')){clearTimeout(timer);timer=null;return;}
      if(button?.isConnected){const bounds=button.getBoundingClientRect(),padding=24;if(event.clientX>=bounds.left-padding&&event.clientX<=bounds.right+padding&&event.clientY>=bounds.top-padding&&event.clientY<=bounds.bottom+padding){clearTimeout(timer);timer=null;return;}}
      const line=event.target.closest?.('.table-divider-hit');if(!line)return;clearTimeout(timer);if(current===line&&button?.isConnected)return;clear();current=line;
      const matrix=svg.getScreenCTM(),scale=1/Math.max(.01,Math.hypot(matrix?.a||1,matrix?.b||0)),rows=line.dataset.tableAxis==='rows',x=Number(line.getAttribute('x1'))-(rows?18*scale:0),y=Number(line.getAttribute('y1'))-(rows?0:18*scale);
      button=document.createElementNS('http://www.w3.org/2000/svg','g');button.classList.add('table-divider-add');button.setAttribute('transform',`translate(${x} ${y}) scale(${scale})`);button.setAttribute('role','button');button.setAttribute('tabindex','0');button.setAttribute('aria-label',rows?'Insert row here':'Insert column here');button.style.cursor='pointer';button.innerHTML='<circle r="13" fill="white" stroke="#d7dee8"/><path d="M-5 0H5M0-5V5" stroke="#334155" stroke-width="1.5"/>';
      const bridge=document.createElementNS('http://www.w3.org/2000/svg','rect');bridge.setAttribute('x',rows?0:-12);bridge.setAttribute('y',rows?-12:0);bridge.setAttribute('width',rows?20:24);bridge.setAttribute('height',rows?24:20);bridge.setAttribute('fill','transparent');bridge.setAttribute('pointer-events','all');button.prepend(bridge);
      button.addEventListener('pointerenter',()=>clearTimeout(timer));button.addEventListener('pointermove',()=>clearTimeout(timer));
      const insert=event=>{event.preventDefault();event.stopImmediatePropagation();window.TableTools?.insertAxisFromCanvas(Number(line.dataset.tableIndex),line.dataset.tableAxis,Number(line.dataset.tableDivider));clear();};
      button.addEventListener('pointerdown',insert);button.addEventListener('click',event=>{event.preventDefault();event.stopImmediatePropagation();});button.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' ')insert(event);});line.parentNode.append(button);
    });
    const trackDividerPointer=event=>{
      if(!svg.isConnected){clear();document.removeEventListener('pointermove',trackDividerPointer);return;}
      if(!current||!button?.isConnected)return;
      if(event.target.closest?.('.table-divider-add')||event.target===current){clearTimeout(timer);timer=null;return;}
      const lineBounds=current.getBoundingClientRect(),buttonBounds=button.getBoundingClientRect(),padding=24;
      const inside=event.clientX>=Math.min(lineBounds.left,buttonBounds.left)-padding&&event.clientX<=Math.max(lineBounds.right,buttonBounds.right)+padding&&event.clientY>=Math.min(lineBounds.top,buttonBounds.top)-padding&&event.clientY<=Math.max(lineBounds.bottom,buttonBounds.bottom)+padding;
      if(inside){clearTimeout(timer);timer=null;}else if(timer===null)timer=setTimeout(()=>{timer=null;if(button?.matches(':hover')||current?.matches(':hover'))return;clear();},350);
    };
    document.addEventListener('pointermove',trackDividerPointer,{passive:true});
  }
    if(window.StrokeWidthControl)window.StrokeWidthControl.bindHover(svg);
    if(window.LineControls)window.LineControls.bindToolHover(svg);
    if(!document.getElementById('lineSelectionStyle')){const style=document.createElement('style');style.id='lineSelectionStyle';style.textContent='.line-endpoint rect.line-endpoint-marker{fill:#fff;stroke:#16a34a;stroke-width:3}.line-endpoint circle.line-endpoint-marker{fill:#fff;stroke:#a5b4fc;stroke-width:1}.line-controls [data-line-action]:focus-visible{outline:none}'+(window.LineControls?.hoverStyle||'')+'.stroke-width-edge-guide{opacity:0;transition:opacity .12s ease}.is-stroke-width-hover .stroke-width-edge-guide{opacity:1}';document.head.append(style);}
  for(const handle of svg.querySelectorAll('.line-move-hit:not([data-line-bound])')){handle.dataset.lineBound='true';handle.addEventListener('pointerdown',event=>{if(event.button!==0)return;event.preventDefault();event.stopPropagation();startDrag(event,Number(handle.dataset.lineMove),'move');});}
  for(const button of svg.querySelectorAll('[data-line-action]:not([data-line-bound])')){button.dataset.lineBound='true';
    const run=event=>{event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();const index=Number(button.dataset.lineAction),element=editing?.elements[index];if(!element)return;
      if(button.dataset.command==='reset'){const entries=window.TransformHistory?.take(element,index)||[];if(!entries.length)return;pushSnapshot();for(const entry of entries){const found=editing.elements.indexOf(entry.element);const at=found>=0?found:Number.isInteger(entry.index)&&editing.elements[entry.index]?entry.index:-1;if(at>=0)editing.elements[at]=structuredClone(entry.before);}if(!editorSelection.has(index)){editorSelection=new Set([index]);editorSel=index;}renderEditorElements();drawEditorCanvas();touchEditor();updateUndoButtons();return;}
      if(!editorSelection.has(index))selectElement(index);
      if(button.dataset.command==='duplicate')duplicateSelectedElement();
      else if(button.dataset.command==='delete')deleteSelectedElement();
      else if(button.dataset.command==='lock'){pushSnapshot();const indices=editorSelection.size>1?[...editorSelection]:[index],locked=!indices.every(i=>editing.elements[i]?.locked);indices.forEach(i=>{if(editing.elements[i])editing.elements[i].locked=locked;});renderEditorElements();drawEditorCanvas();touchEditor();}
    };button.addEventListener('pointerdown',event=>{if(event.button!==0)return;run(event);});button.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();});button.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' ')run(event);});
  }
}
// The first click of a double click selects the object and the canvas is redrawn (live data sources reload), so the browser can lose the
// dblclick event. Two presses on the same object within 450 ms count as a double click on their own.
let lastObjectPress=null;
function trackObjectPressForDoubleClick(event){
  if(event.button!==0)return;
  const blocked=event.target.closest?.('.handle-hit,.handle,.hri-handle-hit,.stroke-width-hit,.rotation-hit,.line-controls,[data-line-action],.table-divider-hit,.line-move-hit,.reset-hit,.table-corner-add');
  const stack=document.elementsFromPoint?.(event.clientX,event.clientY)||[];
  const hit=blocked?null:(event.target.closest?.('.hit[data-hit]')||stack.find(node=>node.matches?.('.hit[data-hit]')));
  if(!hit){lastObjectPress=null;return;}
  // event.timeStamp is when the press happened, so a slow redraw between the two presses does not make them look far apart.
  const now=event.timeStamp,index=hit.dataset.hit;
  if(lastObjectPress&&lastObjectPress.index===index&&now-lastObjectPress.t<450&&Math.hypot(event.clientX-lastObjectPress.x,event.clientY-lastObjectPress.y)<6){
    lastObjectPress=null;
    openObjectFromCanvasDoubleClick({button:0,target:event.target,clientX:event.clientX,clientY:event.clientY,preventDefault(){},stopPropagation(){}});
    return;
  }
  lastObjectPress={t:now,x:event.clientX,y:event.clientY,index};
}
function openObjectFromCanvasDoubleClick(event){
  if(event.button!==0)return;
  if(Date.now()-(window.__objDblAt||0)<700)return;
  const blocked=event.target.closest?.('.handle-hit,.handle,.hri-handle-hit,.stroke-width-hit,.rotation-hit,.line-controls,[data-line-action],.table-divider-hit,.line-move-hit,.reset-hit,.table-corner-add');
  if(blocked)return;
  // A single click on the glyphs opens the inline editor over the text, so the second click of a double click lands on
  // that editor and not on the object: treat it as a double click on the text object itself.
  const editorTarget=event.target.closest?.('#canvasTextEditor');
  // The first click of the double click selects the object and redraws the canvas, so the event target can already be a parent of the
  // objects: find what is under the pointer instead (object hit area, then the green frame).
  const stack=editorTarget?[]:(document.elementsFromPoint?.(event.clientX,event.clientY)||[]);
  const hit=editorTarget?null:(event.target.closest?.('.hit[data-hit]')||stack.find(node=>node.matches?.('.hit[data-hit]'))||null);
  // The green frame (rect.sel) of an object is part of that object too: a double click inside it, off the glyphs, opens its properties.
  const frameNode=!hit&&!editorTarget?(event.target.closest?.('rect.sel')||stack.find(node=>node.matches?.('rect.sel'))):null;
  const frameOverlay=frameNode?frameNode.closest('[data-editor-overlay]'):null;
  if(!hit&&!editorTarget&&!frameOverlay)return;
  const index=editorTarget?Number(editorTarget.dataset.elementIndex):hit?Number(hit.dataset.hit):Number(frameOverlay.dataset.editorOverlay);
  const element=editing?.elements?.[index];
  if(!element||element.locked||element.table_model)return;
  // Effect text being edited: a double click selects a word (handled by the editor), it does not open Properties.
  if(element.type==='text'&&element.text_effect&&document.getElementById('canvasTextEditor')?.isConnected)return;
  if(editorTarget){cancelTextClick();editorTarget.blur();}
  event.preventDefault();event.stopPropagation();window.__objDblAt=Date.now();
  cancelBarcodeHriEditTimer();barcodeClickPulse.delete(index);
  if(window.isBarcodeElement?.(element))openBarcodeOnDoubleClick(index);
  else window.openObjectProperties?.(index);
}
function attachCanvasHandlers() {
  const svg = liveOverlay();
  if (!svg) return;
  const frame=el('previewFrame');
  if(frame&&!frame._qlabelObjectDblClickBound){frame._qlabelObjectDblClickBound=true;frame.addEventListener('dblclick',openObjectFromCanvasDoubleClick,true);frame.addEventListener('pointerdown',trackObjectPressForDoubleClick,true);}
  if(!document._qlabelEditorDblClickBound){document._qlabelEditorDblClickBound=true;document.addEventListener('dblclick',event=>{if(event.target.closest?.('#canvasTextEditor')&&!el('previewFrame')?.contains(event.target))openObjectFromCanvasDoubleClick(event);},true);}
  // The SVG covers only the paper; a drag that starts on the grey workspace around it also draws a selection rectangle.
  if(frame&&!frame._qlabelOutsideMarqueeBound){frame._qlabelOutsideMarqueeBound=true;frame.addEventListener('pointerdown',event=>{
    if(event.button!==0||!editing)return;
    const live=liveOverlay();
    if(!live||live.contains(event.target)||event.target.closest?.('#previewZoomControl, .preview-scrollbar, #objectTools, #canvasTextEditor, button, input, textarea, select, a, [role="dialog"], .object-context-menu'))return;
    startMarqueeSelection(event,live);
  });}
  if(!svg._tableCornerControlsBound&&window.TableCornerControls)svg._tableCornerControlsBound=window.TableCornerControls.bind(svg,(tableIndex,axis)=>window.TableTools?.addAxisFromCanvas?.(tableIndex,axis));
  const resetTextCursor=()=>svg.querySelectorAll('.hit[data-hit]').forEach(hit=>{hit.style.cursor='';});
  let hoverHit=null,hoverEvent=null,hoverRaster=null,hoverRasterIndex=-1,hoverSequence=0;
  const isSelectTextInk=(index,event)=>!editing?.elements?.[index]?.locked
    &&textClickTargetsGlyph(svg,index,event.clientX,event.clientY)
    &&rasterPointInInkRows(hoverRasterIndex===index?hoverRaster:null,svg,event.clientX,event.clientY);
  const updateInkCursor=(hit,event,_canvas,index)=>{
    if(!hit||!event||!svg.isConnected)return;
    const onGlyph=window.DataEditTool?.isActive?.()&&editing?.elements?.[index]?.type==='text'
      ?rasterSampleIsInk(_canvas,svg,event.clientX,event.clientY)
      :isSelectTextInk(index,event);
    if(hoverHit===hit)hit.style.cursor=onGlyph?'text':(window.DataEditTool?.isActive?.()?'':'move');
  };
  svg.addEventListener('pointermove',event=>{
    if(activeObjectGesture)return;
    if(event.buttons || svg.classList.contains('is-object-moving'))return;
    const hit=event.target.closest?.('.hit[data-hit]');
    const hoveredIndex=hit?.dataset.hit;
    svg.querySelectorAll('.is-source-hover').forEach(group=>{if(group.dataset.editorOverlay!==hoveredIndex)group.classList.remove('is-source-hover');});
    if(hoveredIndex!==undefined)svg.querySelector(`[data-editor-overlay="${hoveredIndex}"]`)?.classList.add('is-source-hover');
    if(!hit){hoverHit=null;hoverEvent=null;resetTextCursor();
      // The green frame of the selected object (rect.sel) is inside the object: the pointer there is a move pointer, not an arrow.
      const onFrame=selectedFrameAt(svg,event)!==null;svg.style.cursor=onFrame?'move':'';return;}
    const index=Number(hit.dataset.hit);
    if(window.DataEditTool?.isActive?.()&&window.DataEditTool?.isEditableElement?.(editing?.elements?.[index])&&editing?.elements?.[index]?.type!=='text'){hoverHit=hit;hoverEvent=event;hit.style.cursor='';return;}
    if(barcodeHumanReadableAt(svg,index,event.clientX,event.clientY)){hoverHit=hit;hoverEvent=event;hit.style.cursor='text';return;}
    if(editing?.elements?.[index]?.type!=='text'||(editing.elements.length||0)>12){hoverHit=hit;hoverEvent=event;hit.style.cursor='';return;}
    hoverHit=hit;hoverEvent={clientX:event.clientX,clientY:event.clientY};const sampleEvent=hoverEvent;
    if(hoverRasterIndex!==index){hoverRaster=null;hoverRasterIndex=index;const token=++hoverSequence;void window.LabelPreview.rasterizeDesignSheetCanvas(editorHitRasterTemplate({...editing,background:null,print_border:false}),sampleData(editing),[index],qrCache,{paperPage:false,designSheet:true}).then(canvas=>{if(token!==hoverSequence||hoverHit!==hit)return;hoverRaster=canvas;updateInkCursor(hit,hoverEvent,canvas,index);}).catch(()=>{if(hoverHit===hit)updateInkCursor(hit,hoverEvent,null,index);});}
    updateInkCursor(hit,sampleEvent,hoverRaster,index);
  },{passive:true});
  svg.addEventListener('pointerleave',()=>{hoverHit=null;hoverEvent=null;hoverSequence++;hoverRaster=null;hoverRasterIndex=-1;resetTextCursor();},{passive:true});
  svg.querySelectorAll('.hit').forEach((rect) => {
    rect.addEventListener('pointerdown', (e) => {
      if(e.button!==0)return;
      const focusCanvas=()=>{const frame=el('previewFrame');if(frame){frame.tabIndex=0;frame.focus({preventScroll:true});}};
      const index = Number(rect.dataset.hit);
      if(!e.altKey&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey&&window.DataEditTool?.isActive?.()&&window.DataEditTool?.openAt?.(index,e.clientX,e.clientY)){
        e.preventDefault();e.stopPropagation();cancelTextClick();
        queueMicrotask(()=>{
          const textEditor=document.getElementById('canvasTextEditor');
          if(textEditor?.isConnected){textEditor.focus({preventScroll:true});window.CanvasTextEditor?.refresh?.();return;}
          const barcodeEditor=document.getElementById('canvasBarcodeEditor');
          if(barcodeEditor?.isConnected){barcodeEditor.focus({preventScroll:true});return;}
          focusCanvas();
        });
        return;
      }
      if(e.altKey){startAltDuplicateDrag(e,index);queueMicrotask(focusCanvas);return;}
      // The I-beam hover indicates the actual rendered glyph. Turn that click
      // Open the inline editor for a plain glyph click. Modifier clicks select objects.
      if(!e.ctrlKey&&!e.shiftKey&&!e.metaKey&&editing?.elements?.[index]?.type==='text'&&isSelectTextInk(index,e)){
        const char=textCharIndexAtPoint(svg,index,e.clientX,e.clientY);
        e.preventDefault();e.stopPropagation();cancelTextClick();
        if(!editorSelection.has(index)||editorSelection.size!==1)selectElement(index);
        focusTextProperty(index,false,null,char+1,e.clientX,e.clientY);
        return;
      }
      if (e.shiftKey || e.ctrlKey || e.metaKey) {
        e.preventDefault(); e.stopPropagation();
        const originX=e.clientX, originY=e.clientY;
        let started=false;
        const move=ev=>{
          if(started||Math.hypot(ev.clientX-originX,ev.clientY-originY)<=4)return;
          started=true;
          window.removeEventListener('pointermove',move);
          window.removeEventListener('pointerup',up);
          if(!editorSelection.has(index))selectElement(index);
          startDrag(e,index,'move');
        };
        const up=()=>{
          window.removeEventListener('pointermove',move);
          window.removeEventListener('pointerup',up);
          if(!started)toggleEditorSelection(index);
          queueMicrotask(focusCanvas);
        };
        window.addEventListener('pointermove',move);
        window.addEventListener('pointerup',up);
        return;
      }
      if(editing?.elements?.[index]?.type==='text'){
        e.preventDefault();e.stopPropagation();cancelTextClick();
        const x=e.clientX,y=e.clientY,onGlyph=isSelectTextInk(index,e);
        const propertiesClick=!onGlyph&&selectedFrameAt(svg,e)===index;
        const target=editing.elements[index];
        const cleanup=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',cleanup);};
        const move=event=>{if(Math.hypot(event.clientX-x,event.clientY-y)<=4)return;cleanup();if(!editorSelection.has(index))selectElement(index);startDrag(e,index,'move');};
        const up=event=>{
          cleanup();
          if(editing?.elements?.[index]!==target)return;
          if(!editorSelection.has(index)||editorSelection.size!==1)selectElement(index);
          focusCanvas();cancelTextClick();
          if(onGlyph)void editTextAtInk(index,x,y,textClickGeneration);
          else if(propertiesClick&&Math.hypot(event.clientX-x,event.clientY-y)<=4)window.openObjectProperties?.(index);
        };
        window.addEventListener('pointermove',move);window.addEventListener('pointerup',up,{once:true});window.addEventListener('pointercancel',cleanup,{once:true});
        return;
      }
      if(isReplaceablePicture(editing?.elements?.[index])){
        e.preventDefault();e.stopPropagation();cancelTextClick();
        const x=e.clientX,y=e.clientY;
        const alreadySelected=editorSelection.has(index)&&editorSelection.size===1;
        const cleanup=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',cleanup);};
        const move=event=>{if(Math.hypot(event.clientX-x,event.clientY-y)<=4)return;cleanup();if(!editorSelection.has(index))selectElement(index);startDrag(e,index,'move');};
        const up=()=>{cleanup();if(!alreadySelected){if(!editorSelection.has(index)||editorSelection.size!==1)selectElement(index);focusCanvas();return;}importPictureForElement(index);focusCanvas();};
        window.addEventListener('pointermove',move);window.addEventListener('pointerup',up,{once:true});window.addEventListener('pointercancel',cleanup,{once:true});
        return;
      }
      if(window.isBarcodeElement?.(editing?.elements?.[index])){
        e.stopPropagation();cancelTextClick();
        const x=e.clientX,y=e.clientY,onHri=!!barcodeHumanReadableAt(svg,index,x,y);
        const cleanup=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',cleanup);};
        const move=event=>{if(Math.hypot(event.clientX-x,event.clientY-y)<=4)return;cleanup();cancelBarcodeHriEditTimer();barcodeClickPulse.delete(index);if(!editorSelection.has(index))selectElement(index);startDrag(e,index,'move');};
        const up=()=>{cleanup();if(!editorSelection.has(index)||editorSelection.size!==1)selectElement(index);if(noteBarcodeClickPulse(index,x,y))openBarcodeOnDoubleClick(index);else if(onHri)scheduleBarcodeHriEdit(index,x);queueMicrotask(focusCanvas);};
        window.addEventListener('pointermove',move);window.addEventListener('pointerup',up,{once:true});window.addEventListener('pointercancel',cleanup,{once:true});
        return;
      }
      if (!editorSelection.has(index)) selectElement(index);
      cancelTextClick();
      startDrag(e, index, 'move');
      queueMicrotask(focusCanvas);
    });
    rect.addEventListener('dblclick',(e)=>{
      if(e.button!==0)return;
      const index=Number(rect.dataset.hit);
      const element=editing?.elements?.[index];
      if(!element||element.locked||element.table_model)return;
      if(element.type==='text'&&textClickTargetsGlyph(svg,index,e.clientX,e.clientY))return;
      e.preventDefault();e.stopPropagation();
      cancelTextClick();
      document.getElementById('canvasTextEditor')?.blur();
      barcodeClickPulse.delete(index);
      if(window.isBarcodeElement?.(element))openBarcodeOnDoubleClick(index);
      else window.openObjectProperties?.(index);
    });
  });
  svg.querySelectorAll('.handle-hit, .handle').forEach((rect) => {
    rect.addEventListener('pointerdown', (e) => {
      if(e.button!==0)return;
      e.stopPropagation();
      startDrag(e, Number(rect.dataset.handle), 'resize', rect.dataset.anchor);
    });
  });
  svg.querySelectorAll('.stroke-width-hit').forEach(handle=>handle.addEventListener('pointerdown',event=>{
    if(event.button!==0)return;
    event.preventDefault();event.stopPropagation();
    startDrag(event,Number(handle.dataset.handle),'stroke-width','stroke-width');
  }));
  svg.querySelectorAll('.table-divider-hit').forEach(handle=>handle.addEventListener('pointerdown',e=>{if(e.button!==0)return;startTableDividerDrag(e,Number(handle.dataset.tableIndex),handle.dataset.tableAxis,Number(handle.dataset.tableDivider));}));
  svg.querySelectorAll('.hri-handle-hit').forEach((handle) => handle.addEventListener('pointerdown', (e) => {
    if(e.button!==0)return;
    e.preventDefault();e.stopPropagation();
    try{handle.setPointerCapture(e.pointerId);}catch{}
    startDrag(e,Number(handle.dataset.handle),'hri','hri');
  }));
  svg.querySelectorAll('.rotation-hit').forEach(handle=>handle.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    startDrag(e,Number(handle.dataset.rotate),'rotate','rotate');
  }));
  bindLineSelectionControls(svg);
  bindOverlayHandlePointerDown(svg);
  svg.addEventListener('pointerdown', (e) => {
    if(e.button!==0)return;
    if (e.target.closest('.hit, .handle-hit, .hri-handle-hit, .handle, .stroke-width-hit, .table-corner-add, .line-controls, [data-line-action], .rotation-hit, .line-move-hit, .reset-hit, .table-divider-hit')) return;
    startMarqueeSelection(e, svg);
  });
}

function toggleEditorSelection(index) {
  const next = new Set(editorSelection);
  const groupId=editing?.elements?.[index]?.group_id,members=groupId?editing.elements.flatMap((element,i)=>element.group_id===groupId?[i]:[]):[index];
  if (members.every(i=>next.has(i))) members.forEach(i=>next.delete(i));
  else members.forEach(i=>next.add(i));
  editorSelection = next;
  editorSel = next.has(index) ? index : (next.size ? [...next].at(-1) : -1);
  refreshEditorSelectionPresentation();
}

function tableLineMode(event){if((event.ctrlKey||event.metaKey)&&event.shiftKey)return 'proportional';if(event.ctrlKey||event.metaKey)return 'equal';if(event.shiftKey)return 'pair';return 'table';}
function applyTableLineResize(element,axis,items,result,original,options={}){
  const geometry=window.TableDividerLive?.applyTableLineGeometry||((el,ax,list,res,orig)=>{const horizontal=ax==='columns',model=el.table_model;if(horizontal)model.autoWidth=false;else model.autoHeight=false;const total=Math.max(1,list.reduce((sum,item)=>sum+Number(item.size),0));if(horizontal){el.width_mm=Math.max(total,orig.width+Number(res.tableDelta||0));el.x_mm=res.edge==='start'?orig.x+(orig.width-el.width_mm):orig.x;el.height_mm=orig.height;el.y_mm=orig.y;}else{el.height_mm=Math.max(total,orig.height+Number(res.tableDelta||0));el.y_mm=res.edge==='start'?orig.y+(orig.height-el.height_mm):orig.y;el.width_mm=orig.width;el.x_mm=orig.x;}return{horizontal};});
  const {horizontal}=geometry(element,axis,items,result,original);
  if(options.live)return;
  if(horizontal)window.TableTools?.fitRowsToContent?.(element);else window.TableTools?.ensureContentFits?.(element);
}
function restoreTableLine(element,items,snapshot,original){items.forEach((item,index)=>Object.assign(item,snapshot[index]));original.rows?.forEach((row,index)=>Object.assign(element.table_model.rows[index],row));element.width_mm=original.width;element.height_mm=original.height;element.x_mm=original.x;element.y_mm=original.y;element.table_model.autoWidth=original.autoWidth;element.table_model.autoHeight=original.autoHeight;}
function tableLineMeasure(element,axis,items,divider){const cell=divider<=0?0:Math.min(items.length-1,divider-1),value=Number(items[cell]?.size)||0,unit=measureUnit();return `${Number(mmToUnit(value,unit,measureDpi())).toFixed(2)} ${unitSuffix(unit)}`;}
const gestureMeasure=window.GestureMeasure.create(document);
function showTableLineMeasure(text){gestureMeasure.show(text);}
function hideTableLineMeasure(){gestureMeasure.hide();}
function paintTableDividerLive(index,element,gestureData){
  const svg=liveOverlay();if(!svg||!element?.table_model)return false;
  const marginX=Number(editing?.margin_mm?.left)||0,marginY=Number(editing?.margin_mm?.top)||0;
  const tableElement={...element,x_mm:(Number(element.x_mm)||0)+marginX,y_mm:(Number(element.y_mm)||0)+marginY};
  const art=svg.querySelector(`[data-label-element="${index}"]`),controls=svg.querySelector(`[data-editor-overlay="${index}"]`);
  const angle=Number(element.rotation_deg)||0,cx=tableElement.x_mm+Number(element.width_mm)/2,cy=tableElement.y_mm+Number(element.height_mm)/2;
  if(art){
    if(!window.LabelPreview.updateTableSVG(art,tableElement,gestureData)){
      const markup=window.LabelPreview.renderElement(tableElement,editing.dpi||203,gestureData,qrCache,{interactive:true});
      art.innerHTML=angle?`<g transform="rotate(${angle} ${cx} ${cy})">${markup}</g>`:markup;art._tableLiveNodes=null;
    }
  }
  const box={index,type:'image',x:tableElement.x_mm,y:tableElement.y_mm,w:Number(element.width_mm)||1,h:Number(element.height_mm)||1,rotationCenter:{x:cx,y:cy}};
  if(Array.isArray(svg._editorBoxes)){const existing=svg._editorBoxes.find(item=>item.index===index);if(existing)Object.assign(existing,box);else svg._editorBoxes.push(box);}
  if(controls){
    const visual=selectionVisualBounds(box,element),sel=controls.querySelector('rect.sel');
    positionSelectionName(controls,visual,element);
    if(sel){
      sel.setAttribute('x',visual.x);sel.setAttribute('y',visual.y);sel.setAttribute('width',visual.w);sel.setAttribute('height',visual.h);
      if(angle)sel.setAttribute('transform',`rotate(${angle} ${cx} ${cy})`);else sel.removeAttribute('transform');
    }
    const model=element.table_model,columnSizes=window.TableTools.lengths(model.columns||[],box.w),rowSizes=window.TableTools.lengths(model.rows||[],box.h);
    const dpi=(editing?.dpi||203)/25.4,pixelWidth=Math.max(1,Math.ceil(box.w*dpi)),pixelHeight=Math.max(1,Math.ceil(box.h*dpi));
    const columnEdges=window.TableTools.rasterEdges(columnSizes,box.w,pixelWidth),rowEdges=window.TableTools.rasterEdges(rowSizes,box.h,pixelHeight);
    controls.querySelectorAll('.table-divider-hit').forEach(line=>{
      const divider=Number(line.dataset.tableDivider),axisName=line.dataset.tableAxis;
      if(axisName==='columns'){const offset=box.x+(columnEdges[divider]??0);line.setAttribute('x1',offset);line.setAttribute('x2',offset);line.setAttribute('y1',box.y);line.setAttribute('y2',box.y+box.h);}
      else{const offset=box.y+(rowEdges[divider]??0);line.setAttribute('y1',offset);line.setAttribute('y2',offset);line.setAttribute('x1',box.x);line.setAttribute('x2',box.x+box.w);}
    });
    const corners=[['nw',visual.x,visual.y],['ne',visual.x+visual.w,visual.y],['se',visual.x+visual.w,visual.y+visual.h],['sw',visual.x,visual.y+visual.h]];
    const dots=[...controls.querySelectorAll('circle.handle-dot')];
    corners.forEach(([anchor,hx,hy],i)=>{
      const hit=controls.querySelector(`.handle-${anchor}`);if(hit){hit.setAttribute('cx',hx);hit.setAttribute('cy',hy);}
      if(dots[i]){dots[i].setAttribute('cx',hx);dots[i].setAttribute('cy',hy);}
    });
  }
  return true;
}
function autofitTableLine(index,axis,divider){const element=editing?.elements?.[index],model=element?.table_model,api=window.TableDesign,tools=window.TableTools;if(!model||model.locked||!api?.autofitLine||!tools?.bake)return;tools.ensureContentFits?.(element);const horizontal=axis==='columns',items=horizontal?model.columns:model.rows,total=horizontal?Number(element.width_mm):Number(element.height_mm),sizes=tools.lengths(items,total);if(divider<0||divider>items.length)return;const cell=divider<=0?0:divider-1,original={x:Number(element.x_mm)||0,y:Number(element.y_mm)||0,width:Number(element.width_mm)||0,height:Number(element.height_mm)||0,autoWidth:!!model.autoWidth,autoHeight:!!model.autoHeight,rows:model.rows.map(row=>({...row}))},snapshot=items.map(item=>({...item}));pushSnapshot();const result=api.autofitLine(items,divider,sizes,api.contentExtent(model,axis,cell));applyTableLineResize(element,axis,items,result,original);try{tools.bake(element);}catch{restoreTableLine(element,items,snapshot,original);}drawEditorCanvas();touchEditor();}
function startTableDividerDrag(event,index,axis,divider){
  const element=editing?.elements?.[index],model=element?.table_model,api=window.TableDesign,tools=window.TableTools;
  if(!model||model.locked||!api?.resizeWordLine||!tools?.lengths)return;
  event.preventDefault();event.stopPropagation();
  if(event.detail>=2){autofitTableLine(index,axis,divider);return;}
  if(!editorSelection.has(index)||editorSelection.size!==1){
    editorSel=index;editorSelection=new Set([index]);renderEditorElements();
    if(!updateCanvasSelection())deferredGestureDraw=true;
    else{refreshObjectTools();document.dispatchEvent(new Event('editor-selection-changed'));}
  }
  const svg=liveOverlay(),start=clientToMm(event,svg);if(!start)return;
  const isColumn=axis==='columns';
  // Refresh content floors once before the gesture; never bake/redraw every frame.
  if(tools.ensureContentFits?.(element)){try{tools.bake(element);}catch{}drawEditorCanvas();window.TableCellSelection?.paint?.();}
  const items=isColumn?model.columns:model.rows,total=isColumn?Number(element.width_mm):Number(element.height_mm),sizes=tools.lengths(items,total);
  if(divider<0||divider>items.length)return;
  const angle=Number(element.rotation_deg)||0,center={x:(Number(element.x_mm)||0)+(editing.margin_mm?.left||0)+Number(element.width_mm)/2,y:(Number(element.y_mm)||0)+(editing.margin_mm?.top||0)+Number(element.height_mm)/2};
  const local=point=>{if(!angle)return point;const r=-angle*Math.PI/180,dx=point.x-center.x,dy=point.y-center.y;return{x:center.x+dx*Math.cos(r)-dy*Math.sin(r),y:center.y+dx*Math.sin(r)+dy*Math.cos(r)};};
  const startAt=local(start),startCoord=isColumn?startAt.x:startAt.y,original={x:Number(element.x_mm)||0,y:Number(element.y_mm)||0,width:Number(element.width_mm)||0,height:Number(element.height_mm)||0,autoWidth:!!model.autoWidth,autoHeight:!!model.autoHeight,rows:model.rows.map(row=>({...row}))},snapshot=items.map(item=>({...item}));
  gestureMeasure.begin(event);
  const beforeGestureSnapshot=window.EditHistory.cloneForGestureUndo(editing,[index]),gestureData=sampleData(editing);
  let changed=false,snapshotTaken=false,raf=null,pending=null,pendingMode=null;
  activeObjectGesture=true;
  svg.classList.add('is-object-moving');
  const paint=(ev,modeEvent=ev)=>{
    const point=clientToMm(ev,liveOverlay());if(!point)return;
    const at=local(point),desired=(isColumn?at.x:at.y)-startCoord;
    if(!changed&&Math.abs(desired)<.05)return;
    restoreTableLine(element,items,snapshot,original);
    const result=api.resizeWordLine(items,divider,desired,sizes,tableLineMode(modeEvent));
    if(Math.abs(result.applied)<1e-9){if(changed){paintTableDividerLive(index,element,gestureData);window.TableCellSelection?.paint?.();}return;}
    if(!snapshotTaken){
      undoStack=undoStack.concat([beforeGestureSnapshot]);
      if(undoStack.length>50)undoStack.shift();
      redoStack=[];snapshotTaken=true;pendingGestureRevision=beforeGestureSnapshot;updateUndoButtons();
    }
    changed=true;
    const liveFrame=window.TableDividerLive?.paintDividerLiveFrame;
    if(liveFrame)liveFrame({paintLive:()=>paintTableDividerLive(index,element,gestureData),paintSelection:()=>window.TableCellSelection?.paint?.()},{element,axis,items,result,original});
    else{applyTableLineResize(element,axis,items,result,original,{live:true});paintTableDividerLive(index,element,gestureData);window.TableCellSelection?.paint?.();}
    showTableLineMeasure(tableLineMeasure(element,axis,items,divider));
  };
  const schedule=()=>{if(raf!==null)return;raf=requestAnimationFrame(()=>{raf=null;const latest=pending,mode=pendingMode||latest;pending=null;pendingMode=null;if(latest)paint(latest,mode);});};
  const move=ev=>{pending=ev;schedule();};
  const cleanup=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',cancel);window.removeEventListener('keydown',key);window.removeEventListener('keyup',key);if(raf!==null){cancelAnimationFrame(raf);raf=null;}pending=null;pendingMode=null;hideTableLineMeasure();activeObjectGesture=false;svg.classList.remove('is-object-moving');};
  const up=ev=>{
    if(raf!==null){cancelAnimationFrame(raf);raf=null;}pending=null;pendingMode=null;paint(ev);cleanup();
    if(changed){
      // Content fit + bake once after the gesture — never on every RAF frame.
      if(isColumn)window.TableTools?.fitRowsToContent?.(element);else window.TableTools?.ensureContentFits?.(element);
      try{tools.bake(element);}catch{}
      drawEditorCanvas();window.TableCellSelection?.paint?.();touchEditor();flushPendingGestureRevision();
    }else if(deferredGestureDraw){drawEditorCanvas();window.TableCellSelection?.paint?.();}
  };
  const cancel=()=>{cleanup();if(changed){restoreTableLine(element,items,snapshot,original);pendingGestureRevision=null;try{tools.bake(element);}catch{}drawEditorCanvas();window.TableCellSelection?.paint?.();}else pendingGestureRevision=null;};
  const key=ev=>{if(!['Shift','Control','Meta'].includes(ev.key)||!pending)return;pendingMode=ev;schedule();};
  window.addEventListener('pointermove',move);window.addEventListener('pointerup',up,{once:true});window.addEventListener('pointercancel',cancel,{once:true});window.addEventListener('keydown',key);window.addEventListener('keyup',key);
}

// The selected object whose green frame is under the pointer. The frame itself takes no pointer events, so it is hit-tested here.
function selectedFrameAt(svg,event){
  if(window.DataEditTool?.isActive?.())return null;
  for(const frame of [...svg?.querySelectorAll('[data-editor-overlay] rect.sel')||[]].reverse()){
    const matrix=frame.getScreenCTM?.();if(!matrix)continue;
    const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse()),box=frame.getBBox();
    if(point.x<box.x||point.x>box.x+box.width||point.y<box.y||point.y>box.y+box.height)continue;
    const index=Number(frame.closest('[data-editor-overlay]').dataset.editorOverlay),element=editing?.elements?.[index];
    if(element&&!element.locked)return index;
  }
  return null;
}

// Drag from the blank part of the frame to move. Click the blank part of a text frame for its properties.
function startFrameDrag(e,svg){
  if(e.shiftKey||e.ctrlKey||e.metaKey||e.altKey)return false;
  const index=selectedFrameAt(svg,e);if(index===null)return false;
  e.preventDefault();cancelTextClick();
  const x=e.clientX,y=e.clientY;
  const target=editing.elements[index];
  const cleanup=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',cleanup);};
  const move=event=>{if(Math.hypot(event.clientX-x,event.clientY-y)<=4)return;cleanup();startDrag(e,index,'move');};
  const up=event=>{
    cleanup();
    if(target.type==='text'&&editing?.elements?.[index]===target&&Math.hypot(event.clientX-x,event.clientY-y)<=4)window.openObjectProperties?.(index);
  };
  window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',cleanup);
  return true;
}

function startMarqueeSelection(e, svg) {
  if(startFrameDrag(e,svg))return;
  e.preventDefault();
  const start = clientToMm(e, svg);
  if (!start) return;
  const additive = e.shiftKey || e.ctrlKey || e.metaKey;
  const base = additive ? new Set(editorSelection) : new Set();
  // The rubber band is a screen-space box so it can be dragged past the paper edge (the SVG only covers the paper).
  const marquee = document.createElement('div');
  marquee.className = 'marquee-box';
  marquee.style.cssText = 'position:fixed;z-index:30;pointer-events:none;box-sizing:border-box;border:1px dashed var(--accent,#16a34a);background:rgba(22,163,74,.08);left:0;top:0;width:0;height:0';
  document.body.appendChild(marquee);
  const startClient = { x: e.clientX, y: e.clientY };
  let last = start;
  const update = (point, ev) => {
    last = point;
    const x = Math.min(startClient.x, ev.clientX), y = Math.min(startClient.y, ev.clientY);
    marquee.style.left = x + 'px'; marquee.style.top = y + 'px';
    marquee.style.width = Math.abs(ev.clientX - startClient.x) + 'px';
    marquee.style.height = Math.abs(ev.clientY - startClient.y) + 'px';
  };
  const move = (ev) => {
    const pt = clientToMm(ev, svg);
    if (pt) update(pt, ev);
  };
  const up = (ev) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    const end = clientToMm(ev, svg) || last;
    const left = Math.min(start.x, end.x), top = Math.min(start.y, end.y);
    const right = Math.max(start.x, end.x), bottom = Math.max(start.y, end.y);
    const dragged = Math.abs(end.x - start.x) > 0.8 || Math.abs(end.y - start.y) > 0.8;
    let next = base;
    if (dragged) {
      const boxes = window.LabelPreview.computeBoxes(editing, sampleData(editing));
      for (const b of boxes) {
        const w = Math.max(b.w, b.type === 'text' ? 6 : 2);
        const h = Math.max(b.h, b.type === 'text' ? 4 : 2);
        if (b.x <= right && b.x + w >= left && b.y <= bottom && b.y + h >= top) next.add(b.index);
      }
      const groupIds=new Set([...next].map(i=>editing.elements[i]?.group_id).filter(Boolean));
      editing.elements.forEach((element,i)=>{if(groupIds.has(element.group_id))next.add(i);});
    }
    marquee.remove();
    editorSelection = next;
    editorSel = next.size ? [...next].at(-1) : -1;
    refreshEditorSelectionPresentation();
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
}

function startAltDuplicateDrag(event,index){
  event.preventDefault();event.stopPropagation();
  if(!editorSelection.has(index))selectElement(index);
  const originX=event.clientX,originY=event.clientY;let started=false;
  const cleanup=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',up);};
  const move=ev=>{
    if(started||Math.hypot(ev.clientX-originX,ev.clientY-originY)<=4)return;
    started=true;cleanup();readEditorIntoDraft();
    const indices=[...editorSelection].filter(i=>Number.isInteger(i)&&editing.elements?.[i]).sort((a,b)=>a-b);
    if(!indices.length||!indices.includes(index))return;
    pushSnapshot();
    const copies=freshGroupIds(indices.map(i=>JSON.parse(JSON.stringify(editing.elements[i])))),first=editing.elements.length;
    window.ObjectNames?.assignMany(copies,editing.elements);
    editing.elements.push(...copies);editorSelection=new Set(copies.map((_,offset)=>first+offset));editorSel=first+copies.length-1;
    renderEditorElements();drawEditorCanvas();
    startDrag(event,first+indices.indexOf(index),'move',null,ev,true);
  };
  const up=()=>cleanup();
  window.addEventListener('pointermove',move);window.addEventListener('pointerup',up,{once:true});window.addEventListener('pointercancel',up,{once:true});
}

// The rotate button under a multi-selection turns all its unlocked objects together around the middle of the group.
let groupRotating=false;
function startGroupRotate(e){
  if(groupRotating||!editing)return;
  const svg=liveOverlay(),start=svg&&clientToMm(e,svg);if(!start)return;
  const boxes=(svg._editorBoxes||window.LabelPreview.computeBoxes(editing,sampleData(editing))).filter(box=>editorSelection.has(box.index));
  const bounds=multiSelectionBounds(boxes),center={x:bounds.left+bounds.width/2,y:bounds.top+bounds.height/2};
  const turn=(point,pivot,degrees)=>{const r=degrees*Math.PI/180,dx=point.x-pivot.x,dy=point.y-pivot.y;return{x:pivot.x+dx*Math.cos(r)-dy*Math.sin(r),y:pivot.y+dx*Math.sin(r)+dy*Math.cos(r)};};
  const margin=editing.margin_mm||{left:0,top:0};
  const items=boxes.flatMap(box=>{
    const element=editing.elements[box.index];if(!element||element.locked)return [];
    const x=Number(element.x_mm)||0,y=Number(element.y_mm)||0,angle=Number(element.rotation_deg)||0;
    if(element.type==='line')return [{element,line:{points:window.LineGeometry.endpoints(element,box).map(point=>({...point})),world:lineWorldEndpoints(box,element),offsetX:box.x-x,offsetY:box.y-y}}];
    const local={x:box.x+box.w/2,y:box.y+box.h/2},own=box.rotationCenter||local;
    // Where the object's middle is drawn now, and the pivot a rotated text must keep so it turns about that middle.
    const middle=turn(local,own,angle),text=element.type==='text';
    return [{element,angle,x:text?x+middle.x-local.x:x,y:text?y+middle.y-local.y:y,middle,pivot:text?{x:local.x-x-(Number(margin.left)||0),y:local.y-y-(Number(margin.top)||0)}:null}];
  });
  if(!items.length)return;
  e.preventDefault?.();e.stopPropagation?.();
  groupRotating=true;
  const startAngle=Math.atan2(start.y-center.y,start.x-center.x)*180/Math.PI,inverse=svg.getScreenCTM().inverse();
  let delta=0,changed=false,frame=null;
  const apply=()=>{
    frame=null;
    for(const item of items){
      const element=item.element;
      if(item.line){
        const points=item.line.world.map(point=>turn(point,center,delta)),model=window.LineGeometry.fromEndpoints(points[0],points[1],element.thickness_mm);
        model.x_mm-=item.line.offsetX;model.y_mm-=item.line.offsetY;Object.assign(element,model);continue;
      }
      const next=turn(item.middle,center,delta);
      element.rotation_deg=((item.angle+delta)%360+360)%360;
      element.x_mm=item.x+next.x-item.middle.x;element.y_mm=item.y+next.y-item.middle.y;
      if(item.pivot){element.rotation_pivot_x_mm=item.pivot.x;element.rotation_pivot_y_mm=item.pivot.y;}
    }
    drawEditorCanvas();
  };
  const move=event=>{
    const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(inverse);
    let next=Math.atan2(point.y-center.y,point.x-center.x)*180/Math.PI-startAngle;
    next=((next+540)%360)-180;
    const step=Math.round(next/15)*15;
    if(event.shiftKey||!event.altKey&&Math.abs(next-step)<=2.5)next=step;
    if(!changed&&Math.abs(next)<.5)return;
    if(!changed){pushSnapshot();changed=true;}
    delta=next;
    if(frame===null)frame=requestAnimationFrame(apply);
  };
  const end=()=>{
    window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',end);window.removeEventListener('pointercancel',end);
    groupRotating=false;
    if(frame!==null){cancelAnimationFrame(frame);apply();}
    if(changed){refreshEditorUI();touchEditor();updateUndoButtons();}
  };
  window.addEventListener('pointermove',move);window.addEventListener('pointerup',end);window.addEventListener('pointercancel',end);
}

function startDrag(e, index, mode, anchor, initialMove=null, hasSnapshot=false) {
  if(mode==='rotate'&&editorSelection.size>1){startGroupRotate(e);return;}
  e.preventDefault(); e.stopPropagation();
  const gestureFrame=el('previewFrame'),rotationViewport=mode==='rotate'?{left:gestureFrame.scrollLeft,top:gestureFrame.scrollTop,panX:previewPan.x,panY:previewPan.y}:null;
  // Avoid selectElement()'s full canvas rebuild + smooth scroll on pointerdown.
  if (!editorSelection.has(index)) {
    editorSel=index;
    const groupId=editing?.elements?.[index]?.group_id;
    editorSelection=new Set(groupId?editing.elements.flatMap((element,i)=>element.group_id===groupId?[i]:[]):[index]);
    syncEditorSelectionRows();
    if(!updateCanvasSelection())deferredGestureDraw=true;
    else{refreshObjectTools();document.dispatchEvent(new Event('editor-selection-changed'));}
  }
  const indices = mode === 'move' ? [...editorSelection].filter(i=>!editing.elements[i]?.locked) : [index];
  const elems = indices.map((i) => editing.elements[i]).filter(Boolean);
  const elem = editing.elements[index];
  const caretEditable=elem?.type==='text'||!!elem?.barcode_spec||['barcode128','code39','code93','ean13'].includes(elem?.type);
  const restoreCanvasCaret=mode==='resize'&&caretEditable&&pendingCanvasResizeCaret?.index===index?pendingCanvasResizeCaret:null;
  if(restoreCanvasCaret)pendingCanvasResizeCaret=null;
  if(elem?.locked)return;
  const transformBefore=new Map(indices.map(i=>[i,window.EditHistory.cloneForUndo(editing.elements[i])]));
  // Gesture undo clones only mutable elements and shares database rows/sources.
  const beforeGestureSnapshot=hasSnapshot?null:window.EditHistory.cloneForGestureUndo(editing,indices);
  const start = clientToMm(e, liveOverlay());
  if (!start || !elem) return;
  if(mode==='stroke-width')gestureMeasure.begin(e);
  let snapshotTaken=hasSnapshot,changed=false;
  const currentSvg=liveOverlay();
  const boxes = currentSvg?._editorBoxes || window.LabelPreview.computeBoxes(editing, sampleData(editing));
  if(currentSvg&&!currentSvg._editorBoxes)for(const box of boxes){
    const element=editing.elements[box.index];
    Object.assign(box,['barcode128','code39','code93','ean13'].includes(element?.type)?fitBarcodeSelectionBounds(box,element,currentSvg):fitTextSelectionBounds(box,element,currentSvg));
  }
  const b = boxes.find((box) => box.index === index);
  const orig = {
    x: b ? b.x : (Number(elem.x_mm) || 0),
    y: b ? b.y : (Number(elem.y_mm) || 0),
    w: Math.max(b ? b.w : 2, 2),
    h: Math.max(b ? b.h : 2, 2),
    elX: Number(elem.x_mm) || 0,
    elY: Number(elem.y_mm) || 0,
    thickness: Math.max(0.1, Number(elem.table_model?.stroke??elem.thickness_mm) || 0.3),
    lineCenterY: (b ? b.y : (Number(elem.y_mm) || 0)) + (Number(elem.height_mm) || 0) / 2,
    rotation: Number(elem.rotation_deg)||0,
    hriOffset: Number(elem.hri_offset_mm)||0,
    hriAlign: elem.hri_align||'center',
    formatFontSize: Number(elem.font_size_pt)||9,
    formatBoxWidth: Number(elem.text_box_width_mm)||0,
    formatBoxHeight: Number(elem.text_box_height_mm)||0,
    textScaleX: Math.max(.05,Number(elem.text_scale_x)||1),
    textScaleY: Math.max(.05,Number(elem.text_scale_y)||1),
    textWidth: Number(elem.width_mm)||3,
    textHeight: Number(elem.height_mm)||3,
    barcodeSize: {bar_height_mm:elem.bar_height_mm,module_width:elem.module_width},
  };
  if(mode==='resize'&&elem.table_model&&typeof tableResizeBases!=='undefined')tableResizeBases.set(elem,{columns:structuredClone(elem.table_model.columns),rows:structuredClone(elem.table_model.rows),width:Number(elem.width_mm)||orig.w,height:Number(elem.height_mm)||orig.h,contentMetrics:{columns:[],rows:new Map()},previewCells:[]});
  const textSide=mode==='resize'&&elem.type==='text'&&['e','w'].includes(anchor);
  const originalFrame=textSide?{width:elem.text_box_width_mm,fixed:elem.text_fixed_width}:null;
  let frameOnly=false;
  const resizeCursorName=mode==='resize'&&typeof resizeCursor==='function'?resizeCursor(anchor,elem.rotation_deg):'';
  if(resizeCursorName)document.body.classList.add('resize-'+resizeCursorName.replace('-resize',''));
  const linePoints=elem.type==='line'&&b?lineWorldEndpoints(b,elem):null;
  const center=linePoints?{x:(linePoints[0].x+linePoints[1].x)/2,y:(linePoints[0].y+linePoints[1].y)/2}:b?.rotationCenter||{x:orig.x+orig.w/2,y:orig.y+orig.h/2};
  let textRotationOrigin=null;
  if(mode==='rotate'&&elem.type==='text'&&b){
    const localX=b.x+b.w/2,localY=b.y+b.h/2,radians=orig.rotation*Math.PI/180,dx=localX-center.x,dy=localY-center.y;
    const worldX=center.x+dx*Math.cos(radians)-dy*Math.sin(radians),worldY=center.y+dx*Math.sin(radians)+dy*Math.cos(radians);
    textRotationOrigin={x:orig.elX+worldX-localX,y:orig.elY+worldY-localY,pivotX:localX-orig.elX-(Number(editing.margin_mm?.left)||0),pivotY:localY-orig.elY-(Number(editing.margin_mm?.top)||0)};
    center.x=worldX;center.y=worldY;
  }
  const lineBaseAngle=linePoints?Math.atan2(linePoints[1].y-linePoints[0].y,linePoints[1].x-linePoints[0].x)*180/Math.PI:orig.rotation;
  const lineResize=elem.type==='line'&&b?{bounds:selectionVisualBounds(b,elem),points:lineWorldEndpoints(b,elem),offsetX:b.x-orig.elX,offsetY:b.y-orig.elY}:null;
  const rotationStart=Math.atan2(start.y-center.y,start.x-center.x)*180/Math.PI;
  const lockAspect=window.TableDesign?.lockAspectForResize?.(elem,anchor)??(elem.type==='image'&&!elem.table_model||(elem.type!=='line'&&elem.type!=='text'&&elem.type!=='image'&&['nw','ne','sw','se'].includes(anchor)));
  let shiftPressed=!!e.shiftKey,lastPointer={x:e.clientX,y:e.clientY};
  let moveAxis=null;
  const objectPoint=point=>{
    if(!['resize','hri','stroke-width'].includes(mode)||!orig.rotation||elem.type==='line')return point;
    const r=-orig.rotation*Math.PI/180,dx=point.x-center.x,dy=point.y-center.y;
    return {x:center.x+dx*Math.cos(r)-dy*Math.sin(r),y:center.y+dx*Math.sin(r)+dy*Math.cos(r)};
  };
  const groupOrig = new Map(indices.map((i) => {
    const item = editing.elements[i];
    return [i, { x: Number(item.x_mm) || 0, y: Number(item.y_mm) || 0 }];
  }));
  const lineMoveOrig=new Map(indices.filter(i=>editing.elements[i]?.type==='line').map(i=>[i,window.LineGeometry.endpoints(editing.elements[i])]));
  const movingBoxes=boxes.filter(box=>indices.includes(box.index));
  const movingBounds=movingBoxes.length?{
    left:Math.min(...movingBoxes.map(box=>box.x)),top:Math.min(...movingBoxes.map(box=>box.y)),
    right:Math.max(...movingBoxes.map(box=>box.x+box.w)),bottom:Math.max(...movingBoxes.map(box=>box.y+box.h)),
  }:null;
  const guides=document.createElementNS('http://www.w3.org/2000/svg','g');
  guides.setAttribute('class','alignment-guides');guides.setAttribute('pointer-events','none');
  const distanceGuides=document.createElementNS('http://www.w3.org/2000/svg','g');
  distanceGuides.setAttribute('class','object-distance-guides');distanceGuides.setAttribute('pointer-events','none');
  let distanceAxis='x',previousDistancePointer=start;
  const dragPaper=designPaperBounds(),staticBoxes=boxes.filter(box=>!indices.includes(box.index));
  const snapXTargets=[{x:dragPaper.x,type:'edge',page:true},{x:dragPaper.x+dragPaper.width/2,type:'center',page:true},{x:dragPaper.x+dragPaper.width,type:'edge',page:true}];
  const snapYTargets=[{y:dragPaper.y,type:'edge',page:true},{y:dragPaper.y+dragPaper.height/2,type:'center',page:true},{y:dragPaper.y+dragPaper.height,type:'edge',page:true}];
  for(const box of staticBoxes){snapXTargets.push({x:box.x,type:'edge'},{x:box.x+box.w/2,type:'center'},{x:box.x+box.w,type:'edge'});snapYTargets.push({y:box.y,type:'edge'},{y:box.y+box.h/2,type:'center'},{y:box.y+box.h,type:'edge'});}
  const staticDistanceBounds=staticBoxes.map(box=>window.ObjectDistanceGuides?.bounds({...box,rotation_deg:Number(editing.elements[box.index]?.rotation_deg)||0}));
  let lastDistanceUpdate=-Infinity;
  const snapGuideNodes=new Map();
  const updateSnapGuide=(axis,match)=>{
    let node=snapGuideNodes.get(axis);
    if(!match){if(node&&!node.hasAttribute('display'))node.setAttribute('display','none');return;}
    const vertical=axis==='vertical',target=match.target;
    if(!node){node=document.createElementNS('http://www.w3.org/2000/svg','line');snapGuideNodes.set(axis,node);guides.append(node);}
    if(node.hasAttribute('display'))node.removeAttribute('display');
    if(node._target===target)return;
    node._target=target;
    const coords=vertical?[target.x,dragPaper.y,target.x,dragPaper.y+dragPaper.height]:[dragPaper.x,target.y,dragPaper.x+dragPaper.width,target.y];
    for(const [i,name] of ['x1','y1','x2','y2'].entries())node.setAttribute(name,coords[i]);
    node.setAttribute('class',`alignment-guide ${axis} ${target.type==='center'?'center':''}`);
  };
  const snapMove=(dx,dy)=>{
    if(!movingBounds)return {dx,dy};
    if(Math.hypot(dx,dy)<1e-4){for(const node of guides.children)node.setAttribute('display','none');return {dx:0,dy:0};}
    const tolerance=5/Math.max(.01,dragScale);
    const xTargets=snapXTargets,yTargets=snapYTargets;
    const movingX=[movingBounds.left+dx,(movingBounds.left+movingBounds.right)/2+dx,movingBounds.right+dx];
    const movingY=[movingBounds.top+dy,(movingBounds.top+movingBounds.bottom)/2+dy,movingBounds.bottom+dy];
    let bestX=null,bestY=null;
    for(const value of movingX)for(const target of xTargets){const delta=target.x-value;if(Math.abs(delta)<=tolerance&&(!bestX||Math.abs(delta)<Math.abs(bestX.delta)))bestX={delta,target};}
    for(const value of movingY)for(const target of yTargets){const delta=target.y-value;if(Math.abs(delta)<=tolerance&&(!bestY||Math.abs(delta)<Math.abs(bestY.delta)))bestY={delta,target};}
    let snappedX=dx+(bestX?.delta||0),snappedY=dy+(bestY?.delta||0);
    if(editorGrid.snap){
      const alignedX=snappedX,alignedY=snappedY;
      snappedX=DesignGrid.snapDelta(movingBounds.left,alignedX,true,editorGrid.step,dragPaper.x);
      snappedY=DesignGrid.snapDelta(movingBounds.top,alignedY,true,editorGrid.step,dragPaper.y);
      if(bestX&&Math.abs(snappedX-alignedX)>1e-7)bestX=null;
      if(bestY&&Math.abs(snappedY-alignedY)>1e-7)bestY=null;
    }
    const svg=dragSvg;
    updateSnapGuide('vertical',bestX);
    updateSnapGuide('horizontal',bestY);
    if(guides.parentNode!==svg)svg?.append(guides);
    return {dx:snappedX,dy:snappedY,pinX:!!(bestX&&bestX.target.page&&bestX.target.type==='edge'),pinY:!!(bestY&&bestY.target.page&&bestY.target.type==='edge')};
  };

  let rotationSnap=null,previewBox=null;
  const dragSvg=liveOverlay(),dragInverse=dragSvg?.getScreenCTM()?.inverse();
  const dragMatrix=dragSvg?.getScreenCTM(),dragScale=Math.hypot(dragMatrix?.a||1,dragMatrix?.b||0);
  const dragNodes=new Map(indices.map(i=>{const cellSelection=i===editorSel?dragSvg?.querySelector('.table-cell-selection'):null;return[i,{art:dragSvg?.querySelector(`[data-label-element="${i}"]`),controls:dragSvg?.querySelector(`[data-editor-overlay="${i}"]`),spill:dragSvg?.querySelector(`[data-overflow-highlight="${i}"]`),spillShape:dragSvg?.querySelector(`[data-overflow-highlight-shape="${i}"]`),cellSelection,cellSelectionTransform:cellSelection?.getAttribute('transform')||''}]}));
  const multiDragNodes=editorSelection.size>1?[...dragSvg.querySelectorAll(':scope > .multi-selection-chrome')]:[];
  const gestureData=sampleData(editing),marginX=Number(editing.margin_mm?.left)||0,marginY=Number(editing.margin_mm?.top)||0;
  const gestureNodes=dragNodes.get(index);
  activeObjectGesture=true;
  for(const i of indices){
    const nodes=dragNodes.get(i);
    nodes?.art?.style.setProperty('will-change','transform');
    nodes?.controls?.style.setProperty('will-change','transform');
  }
  dragSvg.classList.add('is-object-moving');
  if(mode==='hri')dragSvg.classList.add('is-hri-moving');
  if(!document.getElementById('drag-performance-style')){const style=document.createElement('style');style.id='drag-performance-style';style.textContent='.is-object-moving .line-controls rect{filter:none!important}.is-object-moving .hover-outline,.canvaswrap:has(>svg.is-object-moving) .paper-corner-control{visibility:hidden}';document.head.append(style);}
  const paintTransform=()=>{
    const nodes=gestureNodes;if(!nodes)return;
    if(mode==='stroke-width'){
      if(elem.table_model){const tableElement={...elem,x_mm:(Number(elem.x_mm)||0)+marginX,y_mm:(Number(elem.y_mm)||0)+marginY};window.LabelPreview.updateTableSVG(nodes.art,tableElement,gestureData);}
      else nodes.art?.querySelector('rect')?.setAttribute('stroke-width',Math.max(.1,Number(elem.thickness_mm)||.3));
      return;
    }
    if(mode==='rotate'&&elem.type!=='line'){
      const delta=(Number(elem.rotation_deg)||0)-orig.rotation;
      const transform=`rotate(${delta} ${center.x} ${center.y})`;
      nodes.art?.setAttribute('transform',transform);nodes.controls?.setAttribute('transform',transform);
      if(nodes.spill&&b)window.SvgSelectionHandles?.updateOverflowHighlight(nodes.spill,nodes.spillShape,b,Number(elem.rotation_deg)||0,dragPaper,window.ObjectDistanceGuides?.bounds,objectOverflowsPaperShape);
      return;
    }
    if(mode==='resize'&&(['barcode128','code39','code93','ean13'].includes(elem.type)||(elem.type==='image'&&elem.barcode_spec))){
      const box=window.BarcodeHriResize?.renderLive(nodes.art,elem,editing,gestureData,qrCache,window.LabelPreview);
      if(box){
        box.index=index;
        const fitted=fitBarcodeSelectionBounds(box,elem,dragSvg),visual=selectionVisualBounds(fitted,elem),pivot=visual.rotationCenter||{x:visual.x+visual.w/2,y:visual.y+visual.h/2};
        if(nodes.controls){nodes.controls.removeAttribute('transform');nodes.controls.innerHTML=`<rect class="sel" x="${visual.x}" y="${visual.y}" width="${visual.w}" height="${visual.h}"${orig.rotation?` transform="rotate(${orig.rotation} ${pivot.x} ${pivot.y})"`:''}/>`+elementHandlesSVG(visual.x,visual.y,visual.w,visual.h,index,elem,visual);}
        if(nodes.spill)window.SvgSelectionHandles?.updateOverflowHighlight(nodes.spill,nodes.spillShape,fitted,orig.rotation,dragPaper,window.ObjectDistanceGuides?.bounds,objectOverflowsPaperShape);
        return;
      }
    }
    if(elem.type==='line'||mode==='hri'){
      // Tiny vector objects can be updated directly without touching the scene.
      const box=window.LabelPreview.computeBoxes({...editing,elements:[elem]},gestureData)[0];box.index=index;
      nodes.art.innerHTML=window.LabelPreview.renderElement({...elem,x_mm:box.x,y_mm:box.y},editing.dpi||203,gestureData,qrCache,{interactive:true});
      const fitted=mode==='hri'?fitBarcodeSelectionBounds(box,elem,dragSvg):box;
      const visual=selectionVisualBounds(fitted,elem);
      const handles=elementHandlesSVG(visual.x,visual.y,visual.w,visual.h,index,elem,visual);
      if(mode==='hri'&&window.SvgSelectionHandles?.updateHriControls)window.SvgSelectionHandles.updateHriControls(nodes.controls,handles,visual,orig.rotation,b?.rotationCenter);
      else nodes.controls.innerHTML=handles;
      return;
    }
    let target=previewBox||{x:orig.x,y:orig.y,w:orig.w,h:orig.h};
    if(elem.type==='text'&&!frameOnly)target={...target,w:orig.w*elem.text_scale_x/orig.textScaleX,h:orig.h*elem.text_scale_y/orig.textScaleY};
    else if(elem.type==='qrcode')target={...target,w:elem.width_mm,h:elem.width_mm};
    else if(elem.type==='datamatrix')target={...target,w:elem.magnification*4,h:elem.magnification*4};
    else if(['box','ellipse','inverse','image'].includes(elem.type)&&!elem.table_model)target={...target,w:Math.max(.001,Number(elem.width_mm)||0),h:Math.max(.001,Number(elem.height_mm)||0)};
    if(elem.table_model){
      window.TableTools?.ensureContentFits?.(elem,tableResizeBases.get(elem)?.contentMetrics);
      target={x:Number(elem.x_mm)+marginX,y:Number(elem.y_mm)+marginY,w:Number(elem.width_mm),h:Number(elem.height_mm)};
      const angle=Number(elem.rotation_deg)||0,cx=target.x+target.w/2,cy=target.y+target.h/2;
      const tableElement={...elem,x_mm:target.x,y_mm:target.y};
      if(!window.LabelPreview.updateTableSVG(nodes.art,tableElement,gestureData,tableResizeBases.get(elem)?.previewCells)){
        const markup=window.LabelPreview.renderElement(tableElement,editing.dpi||203,gestureData,qrCache,{interactive:true});
        nodes.art.innerHTML=angle?`<g transform="rotate(${angle} ${cx} ${cy})">${markup}</g>`:markup;nodes.art._tableLiveNodes=null;
      }
    }
    const geometry=window.GestureGeometry.resizeMatrix(orig,target,orig.rotation,center),transform=geometry.transform,cx=geometry.rotationCenter.x,cy=geometry.rotationCenter.y;
    // Keep vector shapes on a matrix transform during the gesture. Rebuilding
    // their SVG markup every pointer frame was hitching resize/move.
    if(frameOnly){
      const anchorRatio=elem.text_align==='right'?1:elem.text_align==='center' ? .5 : 0;
      const dx=target.x-orig.x+(target.w-orig.w)*anchorRatio;
      nodes.art?.setAttribute('transform','translate('+dx+' 0)');
    }else if(!elem.table_model)nodes.art?.setAttribute('transform',transform);
    if(mode==='resize'&&!elem.table_model)window.SvgSelectionHandles?.preserveResizeStrokes(nodes.art,dragScale,node=>window.getComputedStyle(node));
    if((['barcode128','code39','code93','ean13'].includes(elem.type)||(elem.type==='image'&&elem.barcode_spec))&&nodes.art){
      // Live resize applies a non-uniform matrix to the whole barcode art.
      // Counter both axes on the HRI group so digits under the bars do not stretch.
      const hriScaleX=Math.max(.001,target.w/orig.w),hriScaleY=Math.max(.001,target.h/orig.h);
      const hri=nodes.art.querySelector('[data-barcode-hri="true"]');
      window.BarcodeHriResize?.preserveSize(hri,hriScaleX,hriScaleY);
    }
    if(nodes.controls){
      const controls=nodes.controls;
      // Keep resize controls anchored to the object while canceling the
      // preview's non-uniform scale from their screen-space shapes.
      const scaleX=Math.max(.01,target.w/orig.w),scaleY=Math.max(.01,target.h/orig.h);
      const inverseScaleX=1/scaleX,inverseScaleY=1/scaleY;
      window.SvgSelectionHandles?.counterScaleResizeControls(controls,transform,scaleX,scaleY);
      const nameContent=controls.querySelector('.selection-object-name-content');
      if(nameContent)nameContent.setAttribute('transform',`${nameContent.getAttribute('data-base-transform')} scale(${inverseScaleX} ${inverseScaleY})`);
    }
    if(nodes.spill&&b){
      const next={...b,...target,rotationCenter:{x:cx,y:cy}};
      window.SvgSelectionHandles?.updateOverflowHighlight(nodes.spill,nodes.spillShape,next,orig.rotation,dragPaper,window.ObjectDistanceGuides?.bounds,objectOverflowsPaperShape);
    }
    if(nodes.cellSelection)nodes.cellSelection.setAttribute('visibility','hidden');
  };
  const applyPointer = (ev) => {
    lastPointer={x:ev.clientX,y:ev.clientY};
    shiftPressed=!!ev.shiftKey;
    if(!changed&&Math.hypot(ev.clientX-e.clientX,ev.clientY-e.clientY)<=1)return;
    if(!snapshotTaken&&beforeGestureSnapshot){
      undoStack=undoStack.concat([beforeGestureSnapshot]);
      if(undoStack.length>50)undoStack.shift();
      redoStack=[];
      snapshotTaken=true;
      pendingGestureRevision=beforeGestureSnapshot;
      updateUndoButtons();
    }
    changed=true;
    let pointer = dragInverse?new DOMPoint(ev.clientX,ev.clientY).matrixTransform(dragInverse):clientToMm(ev, dragSvg);
    if (!pointer) return;
    if(mode==='resize'&&editorGrid.snap)pointer=DesignGrid.snapPoint(pointer,true,editorGrid.step,dragPaper.x,dragPaper.y);
    const pt=objectPoint(pointer);
    if (mode === 'rotate') {
      const angle=Math.atan2(pointer.y-center.y,pointer.x-center.x)*180/Math.PI;
      const normalize=value=>((value%360)+360)%360;
      const desired=normalize(lineBaseAngle+angle-rotationStart),targets=[];
      for(let value=0;value<360;value+=15)targets.push({angle:value,kind:'step'});
      const addEquivalentTargets=(angle,kind)=>{
        const normalized=normalize(angle);
        for(const existing of targets){const delta=((existing.angle-normalized+540)%360)-180;if(Math.abs(delta)<0.01)return;}
        targets.push({angle:normalized,kind});
      };
      (editing.elements||[]).forEach((other,otherIndex)=>{
        if(otherIndex===index)return;
        if(Number.isFinite(Number(other.rotation_deg)))addEquivalentTargets(Number(other.rotation_deg),'object');
        if(other.type==='line')addEquivalentTargets(Math.atan2(Number(other.height_mm)||0,Number(other.width_mm)||0)*180/Math.PI,'object');
      });
      let nearest=null;
      for(const target of targets){const delta=((target.angle-desired+540)%360)-180;if(!nearest||Math.abs(delta)<Math.abs(nearest.delta))nearest={...target,delta};}
      rotationSnap=!ev.altKey&&nearest&&Math.abs(nearest.delta)<=2.5?nearest:null;
      const nextAngle=ev.shiftKey?Math.round(desired/15)*15:rotationSnap?rotationSnap.angle:desired;
      if(lineResize){const points=window.LineGeometry.rotate(lineResize.points,nextAngle-lineBaseAngle),model=window.LineGeometry.fromEndpoints(points[0],points[1],elem.thickness_mm);model.x_mm-=lineResize.offsetX;model.y_mm-=lineResize.offsetY;Object.assign(elem,model);}else{elem.rotation_deg=normalize(nextAngle);elem.x_mm=textRotationOrigin?.x??orig.elX;elem.y_mm=textRotationOrigin?.y??orig.elY;if(textRotationOrigin){elem.rotation_pivot_x_mm=textRotationOrigin.pivotX;elem.rotation_pivot_y_mm=textRotationOrigin.pivotY;}}
    } else if (mode === 'stroke-width') {
      const delta=(pt.x-objectPoint(start).x)*.08,next=Math.max(.1,Math.min(5,Math.round((orig.thickness+delta)*100)/100));
      if(elem.table_model)elem.table_model.stroke=next;else elem.thickness_mm=next;
      showTableLineMeasure(`${Number(mmToUnit(next,measureUnit(),editing?.dpi)).toFixed(2)} ${unitSuffix()}`);
    } else if (mode === 'move') {
      const stepX=pt.x-previousDistancePointer.x,stepY=pt.y-previousDistancePointer.y;
      if(Math.hypot(stepX,stepY)>.01)distanceAxis=Math.abs(stepX)>=Math.abs(stepY)?'x':'y';
      previousDistancePointer=pt;
      let dx = pt.x - start.x, dy = pt.y - start.y, pinX=false, pinY=false;
      if(ev.shiftKey){
        if(!moveAxis&&Math.hypot(dx,dy)>.05)moveAxis=Math.abs(dx)>=Math.abs(dy)?'x':'y';
        if(moveAxis==='x')dy=0;else if(moveAxis==='y')dx=0;
      }else moveAxis=null;
      ({dx,dy,pinX,pinY}=snapMove(dx,dy));
      if(moveAxis==='x'){dy=0;pinY=false;updateSnapGuide('horizontal',null);}
      if(moveAxis==='y'){dx=0;pinX=false;updateSnapGuide('vertical',null);}
      for (const i of indices) {
        const item = editing.elements[i], initial = groupOrig.get(i);
        if (!item || !initial) continue;
        if(item.type==='line'){
          const points=window.LineGeometry.translate(lineMoveOrig.get(i),dx,dy),moved=window.LineGeometry.fromEndpoints(points[0],points[1],item.thickness_mm);
          Object.assign(item,moved);
        }else{
          item.x_mm = moveAxis==='y'?initial.x:initial.x+dx;
          item.y_mm = moveAxis==='x'?initial.y:initial.y+dy;
        }
      }
      // Move just the selected SVG groups during the gesture. Rebuilding the
      // whole preview on every frame re-encodes barcodes and makes dragging lag.
      {
        const overlay=dragSvg;
        for(const i of indices){
          const item=editing.elements[i],initial=groupOrig.get(i);
          if(!item||!initial)continue;
          const tx=(Number(item.x_mm)||0)-initial.x,ty=(Number(item.y_mm)||0)-initial.y;
          const nodes=dragNodes.get(i);
          const transform=`translate(${tx} ${ty})`;
          if(nodes?.art?.getAttribute('transform')!==transform)nodes?.art?.setAttribute('transform',transform);
          if(nodes?.controls?.getAttribute('transform')!==transform)nodes?.controls?.setAttribute('transform',transform);
          const cellSelection=dragNodes.get(i)?.cellSelection,cellSelectionTransform=dragNodes.get(i)?.cellSelectionTransform;
          if(cellSelection)cellSelection.setAttribute('transform',`translate(${tx} ${ty})${cellSelectionTransform?' '+cellSelectionTransform:''}`);
          const spill=dragNodes.get(i)?.spill;
          if(spill){
            const originalBox=movingBoxes.find(box=>box.index===i),moved=originalBox&&window.ObjectDistanceGuides?.bounds({...originalBox,x:originalBox.x+tx,y:originalBox.y+ty,rotation_deg:Number(item.rotation_deg)||0,rotationCenter:originalBox.rotationCenter?{x:originalBox.rotationCenter.x+tx,y:originalBox.rotationCenter.y+ty}:undefined});
            const x=moved?.left??originalBox?.x+tx,y=moved?.top??originalBox?.y+ty,right=moved?.right??x+(originalBox?.w||0),bottom=moved?.bottom??y+(originalBox?.h||0),paper=designPaperBounds();
            const outside=objectOverflowsPaperShape({left:x,top:y,right,bottom},paper);
            if(originalBox)window.SvgSelectionHandles?.updateOverflowHighlight(spill,dragNodes.get(i)?.spillShape,originalBox,Number(item.rotation_deg)||0,dragPaper,window.ObjectDistanceGuides?.bounds,objectOverflowsPaperShape,tx,ty);
            if(outside)spill.removeAttribute('display');else spill.setAttribute('display','none');
          }
          if(i===indices[0])for(const node of multiDragNodes)node.setAttribute('transform',`translate(${tx} ${ty})`);
        }
        if(indices.length===1&&elem.type==='inverse'){const liveBox=movingBoxes.find(box=>box.index===indices[0]);if(liveBox)updateLiveInversePreview(overlay,elem,liveBox);}
        const geometry=window.ObjectDistanceGuides;
        const distanceInterval=staticBoxes.length>24?1000/15:1000/30;
        if(overlay&&geometry&&movingBoxes.length&&performance.now()-lastDistanceUpdate>=distanceInterval){
          lastDistanceUpdate=performance.now();
          const moved=movingBoxes.map(box=>{const item=editing.elements[box.index],initial=groupOrig.get(box.index);return geometry.bounds({...box,rotation_deg:Number(item.rotation_deg)||0,x:box.x+item.x_mm-initial.x,y:box.y+item.y_mm-initial.y,rotationCenter:box.rotationCenter?{x:box.rotationCenter.x+item.x_mm-initial.x,y:box.rotationCenter.y+item.y_mm-initial.y}:undefined});});
          const bounds={left:Math.min(...moved.map(b=>b.left)),right:Math.max(...moved.map(b=>b.right)),top:Math.min(...moved.map(b=>b.top)),bottom:Math.max(...moved.map(b=>b.bottom))};
          geometry.draw(distanceGuides,geometry.nearest(bounds,staticDistanceBounds,distanceAxis),dragScale,value=>`${Number(mmToUnit(value,measureUnit(),measureDpi())).toFixed(2)} ${unitSuffix()}`,[...guides.querySelectorAll('.alignment-guide:not([display="none"])')]);
          overlay.append(distanceGuides);
        }
      }
      return;
    } else if (mode === 'hri') {
      const hriGap=Math.max(0,Number.isFinite(Number(elem.hri_gap_mm))?Number(elem.hri_gap_mm):0.6);
      const localStart=objectPoint(start);
      const position=window.GestureGeometry.hriPosition({width:orig.w,alignment:orig.hriAlign,offset:orig.hriOffset,dx:pt.x-localStart.x,dy:pt.y-localStart.y,gap:hriGap,maxOffset:designPaperBounds().height});
      elem.hri_align=position.alignment;
      elem.hri_offset_mm=position.offset;
    } else if (elem.type === 'line' && mode === 'resize' && !(anchor||'').startsWith('line-') && (anchor || '').match(/[ns]/) && Math.abs(pt.y - start.y) >= Math.abs(pt.x - start.x)) {
      // Top/bottom handles edit stroke width. Cap it so a small drag cannot
      // turn a line into a large filled-looking slab.
      const dy = pt.y - start.y;
      const isTopSide = start.y <= orig.lineCenterY;
      const thicknessDelta = isTopSide ? -dy * 2 : dy * 2;
      elem.thickness_mm = Math.max(0.1, Math.min(5, Math.round((orig.thickness + thicknessDelta) * 100) / 100));
    } else if(elem.type==='line'&&mode==='resize'){
      if(lineResize){
        const points=window.LineGeometry.dragEndpoint(lineResize.points,anchor==='line-start'?0:1,pt,{snap:shiftPressed}),model=window.LineGeometry.fromEndpoints(points[0],points[1],elem.thickness_mm);
        model.x_mm-=lineResize.offsetX;model.y_mm-=lineResize.offsetY;Object.assign(elem,model);
      }
    } else if(elem.type==='text'&&mode==='resize'){
      const a=anchor||'se',ratio=shiftPressed&&['nw','ne','sw','se'].includes(a)?orig.w/orig.h:null,box=boxFromAnchor(orig,pt,a,ratio);
      previewBox=box;
      frameOnly=textSide&&!shiftPressed;
      if(frameOnly){
        elem.text_fixed_width=true;
        elem.text_box_width_mm=Math.max(1,box.w/orig.textScaleX);
        elem.text_scale_x=orig.textScaleX;
        elem.text_scale_y=orig.textScaleY;
        elem.x_mm=box.x-(Number(editing.margin_mm?.left)||0);
      }else{
      if(textSide){
        if(originalFrame.width===undefined)delete elem.text_box_width_mm;else elem.text_box_width_mm=originalFrame.width;
        if(originalFrame.fixed===undefined)delete elem.text_fixed_width;else elem.text_fixed_width=originalFrame.fixed;
      }
      elem.text_scale_x=Math.max(.05,Math.min(20,orig.textScaleX*box.w/orig.w));
      elem.text_scale_y=Math.max(.05,Math.min(20,orig.textScaleY*box.h/orig.h));
      const align=String(elem.text_align||'left').toLowerCase(),tightAligned=!elem.text_fixed_width&&['center','middle','right','end'].includes(align)&&!elem.text_wrap&&!elem.text_auto_fit&&!elem.text_effect&&!elem.text_markup&&!elem.text_runs&&!elem.native_text_layout&&!textBackgroundShowsFill(elem)&&!orig.rotation;
      if(tightAligned){const offset=(orig.x-orig.elX-(Number(editing.margin_mm?.left)||0))/orig.textScaleX;elem.x_mm=orig.elX+box.x-orig.x-offset*(elem.text_scale_x-orig.textScaleX);}
      else elem.x_mm=Math.max(designPaperBounds().minX,orig.elX+box.x-orig.x);
      elem.y_mm=Math.max(designPaperBounds().minY,orig.elY+box.y-orig.y);
      }
    } else {
      const ratio=elem.type==='qrcode'||lockAspect&&(elem.type==='image'||shiftPressed)?orig.w/orig.h:null;
      previewBox=boxFromAnchor(orig, pt, anchor || 'se',ratio);
      applyElementBox(elem, previewBox, orig);
    }
    if (mode !== 'move') {
      paintTransform();
      if(mode==='rotate'){
        const svg=liveOverlay();if(!svg)return;
        guides.replaceChildren();guides.setAttribute('class','alignment-guides rotation-snap-guides');
        if(rotationSnap){
          const paper=designPaperBounds(),half=Math.hypot(paper.width,paper.height),radians=rotationSnap.angle*Math.PI/180;
          const dx=Math.cos(radians)*half,dy=Math.sin(radians)*half;
          const line=document.createElementNS('http://www.w3.org/2000/svg','line');
          line.setAttribute('x1',center.x-dx);line.setAttribute('y1',center.y-dy);line.setAttribute('x2',center.x+dx);line.setAttribute('y2',center.y+dy);line.setAttribute('class','rotation-snap-guide');guides.append(line);
        }
        let labelCenter=center;
        const visibleNodes=elem.type==='text'?[...(gestureNodes?.art?.querySelectorAll('text')||[])]:gestureNodes?.art?[gestureNodes.art]:[];
        const visibleBounds=visibleNodes.map(node=>node.getBoundingClientRect()).filter(rect=>rect.width>0&&rect.height>0),screenMatrix=svg.getScreenCTM();
        if(visibleBounds.length&&screenMatrix){const left=Math.min(...visibleBounds.map(rect=>rect.left)),right=Math.max(...visibleBounds.map(rect=>rect.right)),top=Math.min(...visibleBounds.map(rect=>rect.top)),bottom=Math.max(...visibleBounds.map(rect=>rect.bottom));labelCenter=new DOMPoint((left+right)/2,(top+bottom)/2).matrixTransform(screenMatrix.inverse());}
        window.SvgSelectionHandles?.updateRotationAngleLabel(guides,elem.rotation_deg,labelCenter);
        svg.append(guides);
      }
    }
  };
  const frameInput=window.FrameInput.create(applyPointer);
  // A release that never arrives (remote session, mouse let go outside the window, window loses focus) must end the drag; otherwise the object keeps following the pointer.
  const move = ev => { if(ev?.type==='pointermove'&&ev.isTrusted&&!(ev.buttons&1)){up(ev);return;} frameInput.push(ev); };
  const up = (ev) => {
    if(ev?.type==='pointerup'&&ev.button!==0)return;
    window.removeEventListener('blur',up);
    if(window.pauseEditorTransform===pauseTransform)window.pauseEditorTransform=null;
    frameInput.flush(ev?.type==='pointercancel'?undefined:ev);
    activeObjectGesture=false;
    for(const i of indices){
      const nodes=dragNodes.get(i);
      nodes?.art?.style.removeProperty('will-change');
      nodes?.controls?.style.removeProperty('will-change');
    }
    dragSvg.classList.remove('is-object-moving','is-hri-moving');
    window.SvgSelectionHandles?.restoreResizeControlTransforms(gestureNodes?.controls);
    window.SvgSelectionHandles?.restoreResizeStrokes(gestureNodes?.art);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('keydown',shiftKeyChange,true);
    window.removeEventListener('pointercancel',up);
    window.removeEventListener('keyup',shiftKeyChange,true);
    guides.remove();
    distanceGuides.remove();
    rotationSnap=null;
    if(mode==='stroke-width')hideTableLineMeasure();
    if(typeof tableResizeBases!=='undefined')tableResizeBases.delete(elem);
    document.body.classList.remove('resize-ew','resize-ns','resize-nwse','resize-nesw');
    if(changed){
      if(!hasSnapshot&&['resize','rotate'].includes(mode)){
        const entries=indices.map(i=>({element:editing.elements[i],index:i,before:transformBefore.get(i)}));
        if(entries.length)window.TransformHistory?.remember(entries);
      }
      // A moved or resized Inverse goes under the objects it now covers, or to the bottom when it covers nothing, like a newly placed one.
      if((mode==='move'||mode==='resize')&&elem.type==='inverse')placeInverseBelowCovered(elem);
      renderEditorElements();drawEditorCanvas();
      // Text is stretched with a live matrix, but the redrawn text has its own padding: pull the redrawn selection back onto the box the user dragged so release does not change the size.
      if(mode==='resize'&&elem.type==='text'&&previewBox&&!frameOnly&&!orig.rotation&&!elem.text_wrap&&!elem.text_auto_fit){
        for(let pass=0;pass<3;pass++){
          const box=liveOverlay()?._editorBoxes?.find(item=>item.index===index);if(!box||!(box.w>0)||!(box.h>0))break;
          const dw=previewBox.w-box.w,dh=previewBox.h-box.h,dx=previewBox.x-box.x,dy=previewBox.y-box.y;
          if(Math.abs(dw)<.05&&Math.abs(dh)<.05&&Math.abs(dx)<.05&&Math.abs(dy)<.05)break;
          const preserveAspect=shiftPressed&&['nw','ne','sw','se'].includes(anchor||'se');
          const correctionX=previewBox.w/box.w;
          const correctionY=preserveAspect?correctionX:previewBox.h/box.h;
          elem.text_scale_x=Math.max(.05,Math.min(20,(Number(elem.text_scale_x)||1)*correctionX));
          elem.text_scale_y=Math.max(.05,Math.min(20,(Number(elem.text_scale_y)||1)*correctionY));
          elem.x_mm=(Number(elem.x_mm)||0)+dx;elem.y_mm=(Number(elem.y_mm)||0)+dy;
          renderEditorElements();drawEditorCanvas();
        }
      }
      window.TableCellSelection?.paint();touchEditor();
      if(rotationViewport){previewPan.x=rotationViewport.panX;previewPan.y=rotationViewport.panY;gestureFrame.scrollLeft=rotationViewport.left;gestureFrame.scrollTop=rotationViewport.top;const wrap=gestureFrame.querySelector('.canvaswrap');if(wrap)wrap.style.transform=`translate(${previewPan.x}px, ${previewPan.y}px)`;updatePreviewRuler();}
      flushPendingGestureRevision();
    }else{
      if(mode==='stroke-width'&&ev?.type==='pointerup'){
        const next=Math.min(5,Math.round((orig.thickness+.1)*100)/100);
        if(next>orig.thickness){pushSnapshot();if(elem.table_model)elem.table_model.stroke=next;else elem.thickness_mm=next;renderEditorElements();drawEditorCanvas();window.TableCellSelection?.paint();touchEditor();}
      }
      pendingGestureRevision=null;
      // The Inverse clip rectangle lives in <defs>, which a live resize does not rebuild; redraw once so the inverted text follows the new size.
      if(editing?.elements?.[index]?.type==='inverse')deferredGestureDraw=true;
      if(deferredGestureDraw)drawEditorCanvas();
    }
    if(restoreCanvasCaret&&['pointerup','pointercancel'].includes(ev?.type))requestAnimationFrame(()=>{const element=editing?.elements?.[index];if(!element||!editorSelection.has(index)||document.getElementById('canvasTextEditor')||document.getElementById('canvasBarcodeEditor'))return;if(element.type==='text')focusTextProperty(index,false,null,restoreCanvasCaret.caret);else focusBarcodeData(index,undefined,restoreCanvasCaret.caret);const editor=document.getElementById(element.type==='text'?'canvasTextEditor':'canvasBarcodeEditor');if(editor){editor.focus({preventScroll:true});editor.setSelectionRange(restoreCanvasCaret.caret,restoreCanvasCaret.caret);}});
  };
  const shiftKeyChange=ev=>{
    if((!textSide&&!lockAspect&&mode!=='move'&&elem.type!=='line')||ev.key!=='Shift')return;
    shiftPressed=ev.type==='keydown';
    move({clientX:lastPointer.x,clientY:lastPointer.y,shiftKey:shiftPressed});
  };
  const pauseTransform=()=>{
    up();
    return ()=>{
      if(!editing)return;
      pushSnapshot();
      for(const [i,before] of transformBefore)if(editing.elements[i]){window.TransformHistory?.clear(editing.elements[i],i);editing.elements[i]=structuredClone(before);}
      editorSelection=new Set(indices);editorSel=index;
      renderEditorElements();drawEditorCanvas();touchEditor();updateUndoButtons();
    };
  };
  window.pauseEditorTransform=pauseTransform;
  if(textSide||lockAspect||mode==='move'||elem.type==='line'){window.addEventListener('keydown',shiftKeyChange,true);window.addEventListener('keyup',shiftKeyChange,true);}
  window.addEventListener('pointercancel',up);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('blur',up);
  if(initialMove)move(initialMove);
}

let documentSaveHint = '';
function isDocumentSaveStatusMessage(msg) {
  return typeof msg === 'string' && /^Saved successfully/i.test(msg.trim());
}
function syncEdTitleText() {
  const titleEl = el('edTitle');
  if (!titleEl) return;
  const namePart = el('edName')?.value;
  const base = (current || editing)
    ? t('dyn.editTitle', { n: (current?.name || namePart || editing?.name || '—') })
    : t('dyn.newTitle');
  titleEl.textContent = documentSaveHint ? `${base} • ${documentSaveHint}` : base;
}
function clearDocumentSaveHint() {
  if (!documentSaveHint) return;
  documentSaveHint = '';
  syncEdTitleText();
}
function showDocumentSavedInTitle() {
  documentSaveHint = t('dyn.savedToThisPc');
  syncEdTitleText();
  const announcer = el('editorStatus');
  if (!announcer) return;
  if (announcer.parentElement !== document.body) document.body.append(announcer);
  clearTimeout(statusBadgeTimer);
  announcer.replaceChildren();
  announcer.className = 'toolbar-status';
  announcer.hidden = false;
  announcer.removeAttribute('style');
  announcer.textContent = documentSaveHint;
  announcer.setAttribute('role', 'status');
  announcer.setAttribute('aria-live', 'polite');
}
let statusBadgeTimer;
function setEditorStatus(kind, msg) {
  if (kind === 'ok' && isDocumentSaveStatusMessage(msg)) {
    showDocumentSavedInTitle();
    return;
  }
  if(kind==='err'&&window.SourceProblems)msg=window.SourceProblems.plain(msg,editing||rawTemplate);
  const s=el('editorStatus');if(s.parentElement!==document.body)document.body.append(s);clearTimeout(statusBadgeTimer);s.replaceChildren();
  s.className=kind;s.hidden=!msg;s.setAttribute('role','status');s.setAttribute('aria-live','polite');
  s.style.cssText='position:fixed;top:64px;right:16px;bottom:auto;left:auto;z-index:10000;display:'+(msg?'flex':'none')+';align-items:flex-start;gap:12px;width:max-content;max-width:min(460px,calc(100vw - 32px));box-sizing:border-box;padding:10px 14px;margin:0;border-radius:8px;font-size:13px;font-weight:500;box-shadow:0 4px 16px #0002;overflow-wrap:anywhere;'+
    (kind==='ok'?'background:#e8f8ec;color:#15803d;border:1px solid #a5b4fc;':kind==='err'?'background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5;':'background:#eff6ff;color:#1d4ed8;border:1px solid #93c5fd;');
  if(!msg)return;
  const text=document.createElement('span');text.textContent=msg;const close=document.createElement('button');close.type='button';close.setAttribute('aria-label','Dismiss notification');close.style.cssText='border:0;background:transparent;color:inherit;padding:0;cursor:pointer;flex-shrink:0;line-height:1';close.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 6 12 12M18 6 6 18"/></svg>';const dismiss=()=>{clearTimeout(statusBadgeTimer);s.hidden=true;s.style.display='none';};close.onclick=dismiss;s.append(text,close);statusBadgeTimer=setTimeout(dismiss,kind==='err'?10000:5000);
}

async function saveEditor(asNew) {
  if(asNew||!current?.file||current.editable===false)return window.saveLabelAs();
  readEditorIntoDraft();
  if(window.ObjectOverflowWarning&&!(await window.ObjectOverflowWarning.confirmObjectsPastPaper('Save')))return;
  autoSavePolicy.cancel();
  let name = el('edName').value.trim();
  if (!name) { setEditorStatus('err', t('dyn.nameNeeded')); return; }
  editing.name = name.replace(/\.json$/, '');
  if (asNew && current && (name + '.json') === current.file) name = name + '-copy';
  const firstSave=!current?.file;
  const res = firstSave ? await window.zebra.createTemplate(labelForSave({...editing,name})) : await window.zebra.saveTemplate(current?.editable&&current?.file?current.file:name, labelForSave(editing));
  if (res && res.ok) {
    if(firstSave&&res.name){editing.name=res.name;el('edName').value=res.name;}
    autoSavePolicy.cancel();editorDirty=false;
    factoryEdited = false;
    await reloadTemplates();
    if(asNew){await selectTemplate(res.file);editHistoryFile=res.file;recordEditRevision(editing,'Saved');persistEditHistory();}
    else{
      current=templates.find(template=>template.file===res.file)||{...current,file:res.file,name:editing.name,editable:true};
      rawTemplate=(editing.database_connection||editing.data_sources)?copyLabelState(editing):structuredClone(editing);
      if(editHistoryFile!==res.file){editHistoryFile=res.file;editRevisions=[];undoStack=[];redoStack=[];}
      recordEditRevision(editing,'Saved');persistEditHistory();
      if(settings){settings.lastTemplate=res.file;await window.zebra.saveSettings({lastTemplate:res.file});}
    }
    if(firstSave)await window.rememberProjectPrinter?.(el('printerSelect')?.value,res.file);
    rememberRecentTemplate(res.file);
    setEditorStatus('ok', 'Saved successfully.');
  } else setEditorStatus('err', t('dyn.printErr', { e: res?.error || '?' }));
}

async function deleteEditor() {
  if (!current) return;
  if (!await window.confirmAction({title:'Delete template?',message:`Delete template “${current.name}”?`,confirmLabel:'Delete'})) return;
  autoSavePolicy.cancel();
  editorDirty = false;
  factoryEdited = false;
  const res = await window.zebra.deleteTemplate(current.file);
  if (res && res.ok) {
    if (settings.pages) { delete settings.pages[current.file]; window.zebra.saveSettings({ pages: settings.pages }); }
    current = null; rawTemplate = null; editing = null;
    settings.lastTemplate = null;
    await reloadTemplates();
    if (templates[0]) await selectTemplate(templates[0].file);
    else { current = null; rawTemplate = null; editing = null; openEditor(blankTemplate()); }
    window.zebra.saveSettings({ lastTemplate: current?.file || null });
    setMode('print');
  }
  else setEditorStatus('err', res?.error || 'Cannot delete.');
}

/* ============================ MODO / INIT ============================ */

function hydrateWorkspaceSettings(nextSettings) {
  if (nextSettings && typeof nextSettings === 'object') {
    settings = nextSettings;
    globalThis.settings = settings;
  }
  window.dispatchEvent(new CustomEvent('qlabel-workspace-settings-hydrated', { detail: { settings } }));
  window.WorkspaceLayoutPersistence?.restoreWorkspaceLayout?.(settings);
}

function applyStartupWorkspaceChrome(deferNonCritical = false) {
  const run = () => {
    hydrateWorkspaceSettings(settings);
    if (settings.workspaceToolTab === 'Home' || settings.workspaceToolTab === 'Insert') {
      window.workspaceToolTab = settings.workspaceToolTab;
      [...document.querySelectorAll('.ribbon-tab')].find(button => window.ribbonTabName?.(button) === settings.workspaceToolTab)?.click();
    }
    renderRecentToolButtons();
    initializeInsertSidebarResizer();
    settings.uiLang = 'en';
    window.I18N.setLang('en');
    document.documentElement.lang = 'en';
    window.I18N.applyStatic();
    updateMeasureLabels();
    const sel = el('printerSelect');
    sel.replaceChildren();
    if (settings.printer) window.WindowsPrinterList?.fillPrinterSelect?.(sel, [], settings.printer);
    if (settings.connType) el('connType').value = settings.connType;
    if (settings.ip) el('ipInput').value = settings.ip;
    if (settings.usb) el('usbInput').value = settings.usb;
    applySettings(settings);
    if (!deferNonCritical) {
      window.zebra.saveSettings({ uiLang: 'en' }).catch(error => console.warn('Could not save startup language setting:', error));
    }
  };
  if (deferNonCritical) queueMicrotask(() => requestAnimationFrame(run));
  else run();
}

function setMode() {
  el('editorView').style.display = 'block';
  el('previewControls').style.display = 'flex';
  el('previewHint').style.display = 'block';
  if (!editing) openEditor(rawTemplate || blankTemplate());
  else updateEditorPreview();
}

function onConnTypeChange(markChanged = true) {
  const type = el('connType').value;
  el('wrapPrinter').style.display = type === 'printer' ? 'block' : 'none';
  el('wrapIp').style.display = type === 'ip' ? 'block' : 'none';
  el('wrapUsb').style.display = type === 'usb' ? 'block' : 'none';
  window.zebra.saveSettings({ connType: type });
  updateConnSummary();
  if (editing && markChanged !== false) { readEditorIntoDraft(); refreshEditorUI(); touchEditor(); }
}

// Riepilogo compatto della connessione mostrato nella barra laterale.
function updateConnSummary() {
  const box = el('connSummary'); if (!box) return;
  const type = el('connType').value;
  if (type === 'printer') box.textContent = '🖨️ ' + (el('printerSelect').value || t('dyn.noPrinter'));
  else if (type === 'ip') box.textContent = '🌐 ' + (el('ipInput').value || t('dyn.noIp')) + ':9100';
  else box.textContent = '🔌 USB ' + (el('usbInput').value || '(porta?)');
}

async function reloadTemplates(startup = false, preloaded = null) {
  templates = startup?await (preloaded || startupRequest('label list',()=>window.zebra.listTemplates(),[])):await window.zebra.listTemplates();
  const hiddenRecent=new Set(settings.hiddenRecentTemplates||[]);
  if (!isOpeningDocumentFromFile()) {
    window.renderStartupHomeSkeleton?.(templates.filter(template=>!hiddenRecent.has(template.file)));
  }
  renderTemplateList();
  if (!isOpeningDocumentFromFile()) window.refreshProjectHome?.();
}

function prepareDocumentFileLaunchPresentation() {
  document.documentElement.classList.add('qlabel-open-document');
  stopPreviewZoom();
  previewZoom=previewZoomTarget=.77;
  previewPan={x:0,y:0};
  syncPreviewZoomControl();
  dismissNewLabelWizard();
  finishStartupPresentation();
  window.hideProjectHome?.();
  const frame = el('previewFrame');
  if (frame) {
    frame.classList.remove('preview-loading');
    frame.removeAttribute('aria-busy');
  }
  el('editorView').style.display = 'block';
  el('previewControls').style.display = 'flex';
  el('previewHint').style.display = 'block';
  const home = document.getElementById('projectHome');
  if (home) home.hidden = true;
}

let documentLaunchCorePromise = null;
async function runDocumentLaunchCore() {
  if (documentLaunchCorePromise) return documentLaunchCorePromise;
  if (!labelDocumentLaunchActive) return null;
  documentLaunchCorePromise = (async () => {
    let bootstrapReleased = false;
    const releaseWorkspaceBootstrap = () => {
      if (bootstrapReleased) return;
      bootstrapReleased = true;
      resolveWorkspaceBootstrap?.();
      resolveWorkspaceBootstrap = null;
    };
    const startupRequests = window.__QLABEL_STARTUP_REQUESTS__ || startStartupData();
    settings = await startupRequests.settings || {}; globalThis.settings = settings;
    autoSaveEnabled = autoSavePolicy.configure(settings.autoSaveEnabled);
    finishStartupPresentation();
    releaseWorkspaceBootstrap();
    void reloadTemplates(true, startupRequests.templates);
    const preloadedDocument = await (ensurePreloadedDocumentLoading() || Promise.resolve(null));
    if (preloadedDocument?.json) {
      await openLabelDocumentFromPath(preloadedDocument.path, preloadedDocument.json);
    } else if (preloadedDocument?.path) {
      await openLabelDocumentFromPath(preloadedDocument.path);
    } else {
      clearDocumentFileLaunchPresentation();
      current = null;
      rawTemplate = null;
      editing = null;
    }
    applyStartupWorkspaceChrome(true);
    window.zebra.saveSettings({ uiLang: 'en' }).catch(error => console.warn('Could not save startup language setting:', error));
  })();
  return documentLaunchCorePromise;
}
window.__qlabelRunDocumentLaunchCore = runDocumentLaunchCore;
// The document loader starts this after the critical geometry and ribbon providers.

async function init() {
  let bootstrapReleased = false;
  const releaseWorkspaceBootstrap = () => {
    if (bootstrapReleased) return;
    bootstrapReleased = true;
    resolveWorkspaceBootstrap?.();
    resolveWorkspaceBootstrap = null;
  };
  const openingDocument = !!documentLaunchCorePromise || labelDocumentLaunchActive;
  try {
  if (openingDocument && documentLaunchCorePromise) {
    await documentLaunchCorePromise;
  } else {
  const startupRequests=window.__QLABEL_STARTUP_REQUESTS__ || startStartupData();
  settings = await startupRequests.settings || {}; globalThis.settings = settings;
  autoSaveEnabled=autoSavePolicy.configure(settings.autoSaveEnabled);if(autoSaveEnabled&&editorDirty)autoSavePolicy.scheduleNow();

  const templateListReady = reloadTemplates(true, startupRequests.templates);
  if (openingDocument) {
    releaseWorkspaceBootstrap();
    finishStartupPresentation();
    applyStartupWorkspaceChrome(true);
    void templateListReady;
    const preloadedDocument = await (ensurePreloadedDocumentLoading() || Promise.resolve(null));
    const openDocument = preloadedDocument?.json
      ? openLabelDocumentFromPath(preloadedDocument.path, preloadedDocument.json)
      : preloadedDocument?.path
        ? openLabelDocumentFromPath(preloadedDocument.path)
        : Promise.resolve();
    await openDocument;
    if (!preloadedDocument?.path && !editing) await restoreAfterHotReload();
    // A project the user already opened while startup was still running must not be thrown away.
    if (!preloadedDocument?.path && !editing) {
      clearDocumentFileLaunchPresentation();
      current = null;
      rawTemplate = null;
      editing = null;
      window.showProjectHome?.();
    }
    window.zebra.saveSettings({ uiLang: 'en' }).catch(error => console.warn('Could not save startup language setting:', error));
  } else {
    applyStartupWorkspaceChrome(false);
    void templateListReady;
    releaseWorkspaceBootstrap();
    finishStartupPresentation();
    current = null;
    rawTemplate = null;
    editing = null;
    syncWindowDocumentTitle();
  }
  }
  window.projectHomeData = () => {
    const seenRecent = new Set();
    const recentFiles = [];
    for (const entry of settings.recentTemplateFiles || []) {
      const file = typeof entry === 'string' ? entry : entry?.file;
      const template = findTemplateByFile(file);
      if (!template) continue;
      const key = recentProjectKey(template.file);
      if (seenRecent.has(key)) continue;
      seenRecent.add(key);
      recentFiles.push({ ...template, accessedAt: typeof entry === 'string' ? '' : entry.accessedAt });
    }
    return { templates, lastTemplate: settings.lastTemplate, printer: el('printerSelect').value, pinnedTemplates: settings.pinnedTemplates || [], hiddenRecentTemplates: settings.hiddenRecentTemplates || [], recentFiles };
  };
  window.deleteProjectTemplate = async (template) => {
    if (!template?.file) return { ok: false, error: 'Project file is missing.' };
    const result = await window.zebra.deleteTemplate(template.file);
    if (!result?.ok) return result;
    purgeRecentProjectReference(template.file);
    if (settings.lastTemplate === template.file) {
      settings.lastTemplate = null;
    }
    if (settings.pages?.[template.file]) {
      delete settings.pages[template.file];
    }
    await window.zebra.saveSettings({
      lastTemplate: settings.lastTemplate,
      pages: settings.pages || {},
      hiddenRecentTemplates: settings.hiddenRecentTemplates,
      recentTemplateFiles: settings.recentTemplateFiles,
    });
    await reloadTemplates();
    return { ok: true };
  };
  window.renameProjectTemplate = async (template, newName) => {
    const result = await window.zebra.renameTemplate(template.file, newName);
    if (!result?.ok) return result;
    if (current?.file === result.oldFile) { current.file = result.file; current.name = result.name; }
    if (editing && editing.name === template.name) editing.name = result.name;
    if (rawTemplate && rawTemplate.name === template.name) rawTemplate.name = result.name;
    if (settings.lastTemplate === result.oldFile) settings.lastTemplate = result.file;
    if (settings.pages?.[result.oldFile]) { settings.pages[result.file] = settings.pages[result.oldFile]; delete settings.pages[result.oldFile]; }
    settings.pinnedTemplates = (settings.pinnedTemplates || []).map(file => file === result.oldFile ? result.file : file);
    settings.hiddenRecentTemplates = (settings.hiddenRecentTemplates || []).map(file => file === result.oldFile ? result.file : file);
    settings.recentTemplateFiles = (settings.recentTemplateFiles || []).map(entry => {
      if (typeof entry === 'string') return entry === result.oldFile ? result.file : entry;
      if (!entry || entry.file !== result.oldFile) return entry;
      return { ...entry, file: result.file, name: result.name ?? entry.name, ...(result.path ? { path: result.path } : {}) };
    });
    await window.zebra.saveSettings({ lastTemplate: settings.lastTemplate, pages: settings.pages || {}, pinnedTemplates: settings.pinnedTemplates, hiddenRecentTemplates: settings.hiddenRecentTemplates, recentTemplateFiles:settings.recentTemplateFiles });
    await reloadTemplates(); window.refreshProjectHome?.(); syncWindowDocumentTitle(); return result;
  };
  window.duplicateProjectTemplate = async (template, name) => { const result = await window.zebra.duplicateTemplate(template.file, name); if(result?.ok){await reloadTemplates();window.refreshProjectHome?.();} return result; };
  window.revealProjectTemplate = file => window.zebra.revealTemplate(file);
  window.copyProjectPath = file => window.zebra.copyTemplatePath(file);
  window.toggleProjectPin = async file => { const pinned=new Set(settings.pinnedTemplates||[]);if(pinned.has(file))pinned.delete(file);else pinned.add(file);settings.pinnedTemplates=[...pinned];await window.zebra.saveSettings({pinnedTemplates:settings.pinnedTemplates});window.refreshProjectHome?.();return {ok:true}; };
  window.removeProjectFromRecent = async file => {purgeRecentProjectReference(file);await window.zebra.saveSettings({hiddenRecentTemplates:settings.hiddenRecentTemplates,recentTemplateFiles:settings.recentTemplateFiles});window.refreshProjectHome?.();return {ok:true};};
  window.selectProjectTemplate = selectTemplate;
  if (!openingDocument && !labelDocumentLaunchActive) { window.dismissNewLabelWizard?.(); window.__QLABEL_STARTUP_SETTLED__ = true; if (!editing && !(await restoreAfterHotReload())) window.showProjectHome?.(); }
  window.formatProjectSize = (tpl) => formatSize(tpl.width_mm, tpl.height_mm, measureUnit(), tpl.dpi);
  if (typeof window.showProjectHome === 'function') {
    const showProjectHomeNative = window.showProjectHome;
    window.showProjectHome = async (...args) => {
      void refreshInstalledPrinterList();
      const ok = await showProjectHomeNative(...args);
      if (ok !== false) clearDocumentFileLaunchPresentation();
      return ok;
    };
  }

  // Eventi
  el('connType').addEventListener('change', onConnTypeChange);
  el('printerSelect').addEventListener('change', async () => { settings.printer = el('printerSelect').value; const projectPrinters=window.ProjectPrinterSelection.rememberProjectPrinter(settings,current?.file,settings.printer); await window.zebra.saveSettings({ printer: settings.printer, projectPrinters }); updateConnSummary(); if (editing) { readEditorIntoDraft(); refreshEditorUI(); touchEditor(); } });
  el('ipInput').addEventListener('change', () => { window.zebra.saveSettings({ ip: el('ipInput').value.trim() }); updateConnSummary(); });
  el('usbInput').addEventListener('change', () => { window.zebra.saveSettings({ usb: el('usbInput').value.trim() }); updateConnSummary(); });
  void refreshInstalledPrinterList().then(() => startInstalledPrinterWatch()).catch(error => console.warn('Printer list unavailable during startup:', error));

  el('newTemplateBtn').addEventListener('click', () => window.openNewLabelWizard());

  el('duplicateTplBtn').addEventListener('click', () => saveEditor(true));
  el('edPrintBtn').addEventListener('click', () => window.openPrintDialog());
  el('deleteTplBtn').addEventListener('click', deleteEditor);
  el('exportTplBtn').addEventListener('click', exportTemplate);
  el('shareExportBtn').addEventListener('click', () => el('shareExportDialog').showModal());
  el('shareExportCancel').addEventListener('click', () => el('shareExportDialog').close());
  el('shareExportDialog').addEventListener('click', (event) => {
    if (event.target === el('shareExportDialog')) el('shareExportDialog').close();
  });
  el('shareExportDialog').querySelectorAll('[data-share-format]').forEach((button) => {
    button.addEventListener('click', () => { void shareExport(button.dataset.shareFormat); });
  });
  el('exportPngBtn').addEventListener('click', exportPrintImage);
  el('importTplBtn').addEventListener('click', importTemplate);
  el('testConnBtn').addEventListener('click', testConnection);
  el('diagBtn').addEventListener('click', runDiagnostics);
  el('undoBtn').addEventListener('click', undo);
  el('redoBtn').addEventListener('click', redo);

  // Ricerca template
  el('tplSearch').addEventListener('input', () => { tplFilter = el('tplSearch').value; renderTemplateList(); });

  // Tema chiaro/scuro (toggle rapido)
  el('themeBtn').addEventListener('click', () => {
    const nt = document.body.classList.contains('dark') ? 'light' : 'dark';
    applyTheme(nt); window.zebra.saveSettings({ theme: nt });
  });

  // Pannello Impostazioni
  const showSettings = (v) => { if (v) fillSettingsModal(); el('settingsModal').style.display = v ? 'flex' : 'none'; const panel=el('settingsModal').firstElementChild; if(v)window.ModalWindowStack?.openCustom(panel,()=>showSettings(false));else window.ModalWindowStack?.closeCustom(panel); };
  el('settingsBtn').addEventListener('click', () => showSettings(true));
  el('openSettingsBtn').addEventListener('click', () => showSettings(true));
  el('settingsClose').addEventListener('click', () => showSettings(false));
  el('settingsModal').addEventListener('click', (e) => { if (e.target === el('settingsModal')) showSettings(false); });
  ['setTheme', 'setCopies', 'setDarkness', 'setSpeed', 'setVerticalOffset', 'setHorizontalOffset', 'setGrid', 'setSnap', 'setStep', 'setUnit']
    .forEach((id) => { if (el(id)) el(id).addEventListener('change', commitSettings); });
  autoSavePolicy.bindCheckbox(el('setAutoSave'),()=>editorDirty,error=>setEditorStatus('err',`Could not save Auto Save setting: ${error.message||error}`),(enabled)=>window.setAutoSaveEnabled(enabled));

  // Generale: apri cartella, ripristina, versione
  el('openFolderBtn').addEventListener('click', () => window.zebra.openTemplatesFolder());
  el('resetSettingsBtn').addEventListener('click', async () => {
    if (!await window.confirmAction({title:'Reset settings?',message:t('dyn.confirmReset'),confirmLabel:'Reset'})) return;
    await window.zebra.resetSettings();
    location.reload();
  });
  const applyDisplayVersion=v=>{if(!v)return;window.VersionDisplay?.apply(v,window,document);syncWindowDocumentTitle();};
  window.zebra.appVersion().then(v=>{
    // Show the IPC version immediately; refresh it from package metadata when available.
    applyDisplayVersion(v);
    window.refreshProjectHome?.();
    fetch(new URL('../package.json',location.href),{cache:'no-store'}).then(response=>response.ok?response.json():null).then(metadata=>{if(metadata?.displayVersion)applyDisplayVersion(metadata.displayVersion);}).catch(()=>{});
  }).catch(()=>{
    fetch(new URL('../package.json',location.href),{cache:'no-store'}).then(response=>response.ok?response.json():null).then(metadata=>{if(metadata?.displayVersion)applyDisplayVersion(metadata.displayVersion);}).catch(()=>{});
  });

  const shortcutKey=event=>window.KeyboardPhysicalKey?.shortcutKey?.(event)??(()=>{const code=String(event.code||'');return /^Key[A-Z]$/.test(code)?code.slice(3).toLowerCase():String(event.key||'').toLowerCase();})();

  // Esc chiude le finestre
  document.addEventListener('keydown', (e) => {
    if(window.ModalWindowStack?.blocksEditorInput(e))return;
    if (e.key === 'F5' || ((e.ctrlKey || e.metaKey) && shortcutKey(e) === 'r')) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (e.key === 'Escape') {
      const modalWasOpen=[el('settingsModal'),el('helpModal')].some(node=>node&&getComputedStyle(node).display!=='none');
      el('settingsModal').style.display = 'none'; el('helpModal').style.display = 'none';
      if(modalWasOpen||e.defaultPrevented||document.querySelector('dialog[open],.tis-picker-backdrop'))return;
      if(e.target?.closest?.('input,textarea,select,[contenteditable="true"],[role="textbox"]')){if(e.target.matches?.('textarea')&&editing&&(editorSelection.size||Number.isInteger(editorSel)&&editorSel>=0)){e.preventDefault();editorSel=null;editorSelection.clear();renderEditorElements();drawEditorCanvas();}return;}
      if(editing&&(editorSelection.size||Number.isInteger(editorSel)&&editorSel>=0)){
        e.preventDefault();
        editorSel=null;
        editorSelection.clear();
        renderEditorElements();
        drawEditorCanvas();
      }
    }
  });

  // Legenda scorciatoie
  const showHelp = (v) => { el('helpModal').style.display = v ? 'flex' : 'none'; const panel=el('helpModal').firstElementChild; if(v)window.ModalWindowStack?.openCustom(panel,()=>showHelp(false));else window.ModalWindowStack?.closeCustom(panel); };
  el('helpBtn').addEventListener('click', () => showHelp(true));
  el('helpClose').addEventListener('click', () => showHelp(false));
  el('helpModal').addEventListener('click', (e) => { if (e.target === el('helpModal')) showHelp(false); });

  // Storico stampe
  history = Array.isArray(settings.history) ? settings.history : [];
  renderHistory();

  // App and editor shortcuts. Native text editing shortcuts (Ctrl/Cmd+A/C/X/V)
  // are left to Chromium whenever a text field is focused.
  // Keep editor shortcuts on the capture phase so canvas/SVG controls and
  // ribbon buttons cannot swallow them. Text fields retain their native
  // Ctrl/Cmd+Z and Ctrl/Cmd+X editing behavior.
  const requestNewDocument=()=>{
    if(window.shouldSuppressNewLabelWizard?.())return;
    const target=document.activeElement;
    if(window.ModalWindowStack?.top?.()||window.ModalWindowStack?.blocksEditorInput({target}))return;
    if(target?.closest?.('.object-source-editor, .ose-source-tree, .ose-modal'))return;
    el('newTemplateBtn').click();
  };
  document.addEventListener('keydown', (e) => {
    const mod=e.ctrlKey||e.metaKey, key=shortcutKey(e);
    if(mod&&!e.altKey&&!e.shiftKey&&key==='n'){
      e.preventDefault();e.stopImmediatePropagation();
      if(!e.repeat)requestNewDocument();
      return;
    }
    if(window.ModalWindowStack?.blocksEditorInput(e))return;
    if(e.target?.closest?.('.object-source-editor, .ose-source-tree, .ose-modal'))return;
    const inEditor=!!editing;
    const editable=!!e.target?.closest?.('input, textarea, select, [contenteditable="true"], [role="textbox"]');
    if(mod&&e.shiftKey&&key==='s'&&inEditor){e.preventDefault();e.stopImmediatePropagation();if(e.repeat)return;Promise.resolve(window.saveLabelAs()).catch(error=>window.alert(error.message||String(error)));return;}
    if(mod&&!e.altKey&&!e.shiftKey&&key==='s'&&inEditor){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)Promise.resolve(window.saveLabelNow()).catch(error=>setEditorStatus('err',error.message||String(error)));return;}
    const labelFind=window.EditorWordHotkeys?.labelFindReplaceActive?.(e,inEditor);
    const canvasEditorActive=!!e.target?.closest?.('#canvasTextEditor,#canvasBarcodeEditor,.table-cell-editor');
    if(e.key==='F4'&&mod&&!e.altKey&&!e.shiftKey&&inEditor){e.preventDefault();e.stopImmediatePropagation();void(async()=>{if(await window.prepareEditorNavigation?.())window.showProjectHome?.();})();return;}
    if(mod&&!e.altKey&&key==='o'){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)el('importTplBtn').click();return;}
    if(mod&&!e.altKey&&key==='p'){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)window.openPrintDialog();return;}
    if(mod&&!e.altKey&&!e.shiftKey&&key==='f'){
      e.preventDefault();e.stopImmediatePropagation();
      if(labelFind)void replaceTemplateText({ focusReplace: false });
      else{el('tplSearch').focus();el('tplSearch').select();}
      return;
    }
    if(mod&&!e.altKey&&!e.shiftKey&&key==='h'&&labelFind){e.preventDefault();e.stopImmediatePropagation();void replaceTemplateText({ focusReplace: true });return;}
    if(mod&&!e.altKey&&key==='w'){e.preventDefault();e.stopImmediatePropagation();void(async()=>{if(inEditor&&!(await window.prepareEditorNavigation?.()))return;approveAppWindowClose();})();return;}
    // A number or list field of the formatting toolbar (for example Line thickness) holds a value that is already applied to the object, so Ctrl+Z
    // must undo the object change. The browser's own undo only restored the typed text and left the object changed (a cleared Line field made the frame vanish).
    if(mod&&!e.altKey&&inEditor&&(key==='z'||key==='y')&&e.target?.closest?.('[data-app-undo="true"]')){e.preventDefault();e.stopImmediatePropagation();document.activeElement?.blur?.();if(key==='y'||e.shiftKey)redo();else undo();return;}
    if(mod&&!e.altKey&&e.shiftKey&&key==='z'&&inEditor&&(!editable||canvasEditorActive)){e.preventDefault();e.stopImmediatePropagation();redo();return;}
    if(mod&&!e.altKey&&['a','x','c','v'].includes(key)&&e.target?.closest?.('.table-cell-editor')){if(key==='a'){e.preventDefault();e.stopImmediatePropagation();e.target.select();}return;}
    if(!mod||!inEditor||editable&&!canvasEditorActive)return;
    // A held or stuck key repeats keydown; one press must paste, cut or duplicate once, not once per repeat.
    if(e.repeat&&['x','v','d','g'].includes(key)){e.preventDefault();e.stopImmediatePropagation();return;}
    if(key==='z'){e.preventDefault();e.stopImmediatePropagation();if(e.shiftKey)redo();else undo();}
    else if(key==='y'){e.preventDefault();e.stopImmediatePropagation();redo();}
    else if(key==='x'&&!e.shiftKey&&!e.altKey){e.preventDefault();e.stopImmediatePropagation();copySelectedElement(true);}
    else if(key==='c'){if(copySelectedElement(false)){e.preventDefault();e.stopImmediatePropagation();}}
    else if(key==='g'&&editorSelection.size>1){e.preventDefault();e.stopImmediatePropagation();groupSelectedElements();}
    else if(key==='v'&&(elementClipboard||window.zebra?.readCopiedObjects?.())){e.preventDefault();e.stopImmediatePropagation();pasteElement();}
    else if(key==='a'){
      e.preventDefault();e.stopImmediatePropagation();
      if(selectAllCanvasTextEditor())return;
      const textIndex=resolveCtrlATextEditIndex();
      if(textIndex>=0&&!editing.elements[textIndex].locked)focusTextProperty(textIndex,true);
      else selectAllEditorElements();
    }
    else if(key==='d'&&e.shiftKey){e.preventDefault();e.stopImmediatePropagation();duplicateSelectedElement();}
  }, true);
  // Holding Enter on a focused ribbon button (Duplicate, Paste, Cut...) repeated the click; one press is one command.
  document.addEventListener('keydown',e=>{if(e.repeat&&e.key==='Enter'&&e.target?.closest?.('button')){e.preventDefault();e.stopPropagation();}},true);
  document.addEventListener('keydown', async (e) => {
    if(window.ModalWindowStack?.blocksEditorInput(e))return;
    if(e.target?.closest?.('.object-source-editor, .ose-source-tree, .ose-modal'))return;
    const mod = e.ctrlKey || e.metaKey;
    const inEditor = !!editing;
    const textEntry = !!(e.target && e.target.closest && e.target.closest('input, textarea, [contenteditable="true"]'));
    const canvasWordHotkey=!!e.target?.closest?.('#canvasTextEditor,#canvasBarcodeEditor,.table-cell-editor');

    if(!mod&&!e.altKey&&inEditor&&!textEntry&&editorSelection.size===1&&editing.elements[editorSel]?.type==='text'&&(e.key==='Backspace'||e.key.length===1)){
      e.preventDefault();
      if(e.key==='Backspace'){
        focusTextProperty(editorSel,false);
        const input=document.getElementById('canvasTextEditor');
        if(input&&input.value){
          const end=input.value.length;
          const segments=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(input.value)]:null;
          const start=segments?.at(-1)?.index??(end-(Array.from(input.value).at(-1)?.length||1));
          input.setRangeText('',start,end,'end');input.dispatchEvent(new Event('input',{bubbles:true}));
        }
      }else focusTextProperty(editorSel,true,e.key);
      return;
    }
    if (!mod && inEditor && !textEntry && (editorSelection.size || editorSel >= 0) && (e.key === 'Delete' || e.key === 'Backspace')) {
      e.preventDefault(); deleteSelectedElement(); return;
    }
    // Arrow keys nudge the selected objects by one screen pixel (Shift: ten pixels).
    if (!mod && !e.altKey && inEditor && !textEntry && editorSelection.size && ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)
      && !e.target?.closest?.('button, select, [role="slider"], [role="menu"], dialog:not(.modal-window-hidden)')) {
      const indices = [...editorSelection].filter(i => editing.elements[i] && !editing.elements[i].locked);
      const unit = keyboardMoveUnit(liveOverlay(),el('previewFrame'),e.repeat);
      const step = unit * (e.shiftKey ? 10 : 1);
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
      const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
      e.preventDefault();
      if (!indices.length) return;
      if (!e.repeat) pushSnapshot();
      for (const i of indices) {
        const item = editing.elements[i];
        if (item.type === 'line') Object.assign(item, window.LineGeometry.fromEndpoints(...window.LineGeometry.translate(window.LineGeometry.endpoints(item), dx, dy), item.thickness_mm));
        else { item.x_mm = (Number(item.x_mm) || 0) + dx; item.y_mm = (Number(item.y_mm) || 0) + dy; }
      }
      // Keep the open property row in sync before save, print or duplication can read it.
      const row=document.querySelector('#edElements .elrow.open'), item=editing.elements[editorSel];
      if(row&&item&&Number(row.dataset.index)===editorSel&&indices.includes(editorSel)){
        row._boundObject=item;
        for(const prop of ['x_mm','y_mm']){
          const input=row.querySelector('[data-prop="'+prop+'"]');
          if(input)input.value=mmToUnit(item[prop],editing.unit||measureUnit(),editing.dpi);
        }
      }
      paintKeyboardMove(e.repeat);
      touchEditor(false,'nudge');
      return;
    }
    if (e.key === 'F12') {
      e.preventDefault(); if (inEditor) await saveEditor(true); return;
    }
    if (!mod) return;
    if (inEditor && (!textEntry || canvasWordHotkey)) return;
  });
  window.zebra.onNewShortcut?.(requestNewDocument);
  // Ctrl+N opened this window: start the new-label wizard once the startup has settled.
  if (window.__QLABEL_LAUNCH__?.newDocument) (async () => { for (let i = 0; i < 300 && !window.__QLABEL_STARTUP_SETTLED__; i++) await new Promise((resolve) => setTimeout(resolve, 50)); await new Promise((resolve) => setTimeout(resolve, 150)); window.openNewLabelWizard?.(); })();
  window.zebra.onPrintShortcut?.(() => {
    // The Home screen has no active document; Ctrl+P is only for an open label.
    if(!editing||document.getElementById('projectHome')?.hidden===false||document.getElementById('printDialog')?.open)return;
    window.openPrintDialog?.();
  });
  window.zebra.onPrintPreviewShortcut?.(() => {
    if(!editing||document.getElementById('projectHome')?.hidden===false||document.getElementById('printDialog')?.open||document.getElementById('printPreviewDialog')?.open)return;
    window.openPrintPreview?.();
  });
  el('addFieldMetaBtn').addEventListener('click', () => addFieldMetaRow('', { type: 'select', options: [] }));

  // Controlli griglia / snap dell'anteprima interattiva
  el('chkGrid').addEventListener('change', () => { editorGrid.show = el('chkGrid').checked; settings.gridShow=editorGrid.show; window.zebra.saveSettings({ gridShow: editorGrid.show }); drawEditorCanvas(); });
  el('chkSnap').addEventListener('change', () => { editorGrid.snap = el('chkSnap').checked; window.zebra.saveSettings({ gridSnap: editorGrid.snap }); drawEditorCanvas(); });
  el('gridStep').addEventListener('change', () => { editorGrid.step = Number(el('gridStep').value)||.5; window.zebra.saveSettings({ gridStep: editorGrid.step }); drawEditorCanvas(); });

  // Proprietà editor → anteprima live
  el('edName').addEventListener('input', () => { syncEdTitleText(); syncWindowDocumentTitle(); });
  ['edName', 'edDesc', 'edW', 'edH', 'edDpi', 'edTear', 'stockName', 'stockType', 'stockLeft', 'stockRight'].forEach((id) =>
    el(id).addEventListener('input', debounce(() => { if(!editing)return;restartLayoutEdit(id);const snapshot=layoutState(); templateSizeEditing = id === 'edW' || id === 'edH'; templateSizeProblem = ''; try { readEditorIntoDraft(); } finally { templateSizeEditing = false; } if((id==='edW'||id==='edH')){const problem=templateSizeProblem||pageLayoutProblem();templateSizeProblem='';if(problem){rejectLayoutEdit(snapshot,problem);touchEditor();updateEditorPreview();return;}} touchEditor(); updateEditorPreview(); })));
  ['pageEnabled', 'pageW', 'pageH', 'pageRows', 'pageCols', 'pageTop', 'pageBottom', 'pageLeft', 'pageRight', 'pageGapX', 'pageGapY', 'pageTemplateManual']
    .forEach((id) => el(id).addEventListener('input', () => {if(!editing)return;if(['pageTop','pageBottom','pageLeft','pageRight'].includes(id))limitPageMarginInput(el(id));if(el(id).type==='number'&&(el(id).value===''||!el(id).checkValidity()))return;restartLayoutEdit(id);if((id==='pageRows'||id==='pageCols')&&Number(el(id).value)>1)el('pageEnabled').checked=true;const countEdited=pageCountEdited(id),snapshot=layoutState(),marginEdit=['pageTop','pageBottom','pageLeft','pageRight','pageGapX','pageGapY'].includes(id);if(id==='pageGapX'||id==='pageGapY')calculatedGapKey=null;if(readPageSetup({paperEdited:id==='pageW'||id==='pageH'?id:null})===false){if(marginEdit){const draft=el(id).value;rejectLayoutEdit(snapshot,'Margins and gaps are larger than the paper and leave no printable label area. Reduce the margin or gap without changing the paper size.');if(id==='pageGapX'||id==='pageGapY')el(id).value=draft;touchEditor();updateEditorPreview();return;}if((id==='pageRows'||id==='pageCols')&&commitLayoutCountsWithUsableGaps()){if(countEdited)tickPageGapManual();touchEditor();updateEditorPreview();}return;}if(marginEdit){const problem=pageLayoutProblem();if(problem){rejectLayoutEdit(snapshot,problem);touchEditor();updateEditorPreview();return;}}if(countEdited)tickPageGapManual();touchEditor();updateEditorPreview();}));
  // The first digit is noted before the handlers above use it. An arrow key ends its edit at once, so every step counts by itself.
  for(const id of ['edW','edH','pageW','pageH','pageRows','pageCols','pageTop','pageBottom','pageLeft','pageRight','pageGapX','pageGapY']){
    el(id).addEventListener('input',()=>beginLayoutEdit(id),true);for(const type of ['change','blur'])el(id).addEventListener(type,()=>{if(layoutEdit?.id===id)layoutEdit.ended=true;});
  }
  el('copies').addEventListener('input', rememberPrintPageSoon);

  async function insertPictureFromDecodedImage(image,{label='Picture',isSvgFile=false,svgText=''}={}){
    if(!editing)throw new Error('Open a label before inserting a picture.');
    const scale=isSvgFile?1024/Math.max(image.naturalWidth,image.naturalHeight):Math.min(1,1024/Math.max(image.naturalWidth,image.naturalHeight));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    const ctx=canvas.getContext('2d');
    const colorCanvas=document.createElement('canvas');colorCanvas.width=canvas.width;colorCanvas.height=canvas.height;
    colorCanvas.getContext('2d').drawImage(image,0,0,colorCanvas.width,colorCanvas.height);
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
    const stride=Math.ceil(canvas.width/8),bytes=new Uint8Array(stride*canvas.height);
    for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
      const p=(y*canvas.width+x)*4;
      const black=pixels.data[p]*.299+pixels.data[p+1]*.587+pixels.data[p+2]*.114<128;
      if(black)bytes[y*stride+(x>>3)]|=128>>(x&7);
    }
    readEditorIntoDraft();pushSnapshot();
    const width=Math.min(30,editing.width_mm),height=Math.min(editing.height_mm,width*canvas.height/canvas.width);
    const svgSize=isSvgFile?window.SvgImportSize?.(image.naturalWidth,image.naturalHeight,editing.width_mm,editing.height_mm):null;
    const imageElement={type:'image',label,transparent_background:true,text_background:'none',...(isSvgFile?{source_format:'svg',svg_data:svgText}:{}),x_mm:0,y_mm:0,
      width_mm:svgSize?.width_mm??height*canvas.width/canvas.height,height_mm:svgSize?.height_mm??height,
      bitmap_width:canvas.width,bitmap_height:canvas.height,
      bitmap_hex:Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('').toUpperCase()};
    if(!isSvgFile)window.PictureColor?.capture(imageElement,colorCanvas);
    const replaceIndex=pendingImageReplaceIndex,replaceTarget=isReplaceablePicture(editing.elements?.[replaceIndex])?editing.elements[replaceIndex]:null;
    pendingImageReplaceIndex=null;
    if(replaceTarget){
      if(replaceTarget.source_picture)window.SourceModel.replacePictureSourceInPlace(editing,replaceTarget.id,colorCanvas.toDataURL('image/png'));
      const oldW=Number(replaceTarget.width_mm)||imageElement.width_mm,oldH=Number(replaceTarget.height_mm)||imageElement.height_mm,oldRatio=oldW/oldH,nextRatio=imageElement.width_mm/imageElement.height_mm;
      let nextW=oldW,nextH=oldH;
      if(Number.isFinite(oldRatio)&&oldRatio>0&&Number.isFinite(nextRatio)&&nextRatio>0){if(nextRatio>oldRatio)nextH=nextW/nextRatio;else nextW=nextH*nextRatio;}
      Object.assign(replaceTarget,{transparent_background:true,text_background:'none',width_mm:nextW,height_mm:nextH,bitmap_width:imageElement.bitmap_width,bitmap_height:imageElement.bitmap_height,bitmap_hex:imageElement.bitmap_hex,...(imageElement.color_image_data?{color_image_data:imageElement.color_image_data}:{})});
      delete replaceTarget.placeholder;
      if(isSvgFile){replaceTarget.source_format='svg';replaceTarget.svg_data=svgText;delete replaceTarget.color_image_data;}else{delete replaceTarget.source_format;delete replaceTarget.svg_data;delete replaceTarget.color_image_data;}
      if(replaceTarget.source_picture)window.SourceModel.syncCaches(editing);
      noteRecentObjectUsage(replaceTarget);
      editorSel=replaceIndex;editorSelection=new Set([replaceIndex]);
    }else{
      if(pendingImageDropMm){const margin=editing.margin_mm||{};imageElement.x_mm=snapVal(pendingImageDropMm.x-(Number(margin.left)||0)-imageElement.width_mm/2);imageElement.y_mm=snapVal(pendingImageDropMm.y-(Number(margin.top)||0)-imageElement.height_mm/2);pendingImageDropMm=null;}
      else placeNewElementAtBottom(imageElement);
      window.ObjectNames?.assign(imageElement,editing.elements);
      editing.elements.push(imageElement);noteRecentObjectUsage(imageElement);
      editorSel=editing.elements.length-1;editorSelection=new Set([editorSel]);
    }
    renderEditorElements();updateEditorPreview();touchEditor();
  }
  window.insertPictureFromDecodedImage=insertPictureFromDecodedImage;

  if(el('addImageBtn'))el('addImageBtn').onclick = () => { pendingImageDropMm=null;pendingImageFormat='image';el('imageFile').accept='image/png,image/jpeg,image/svg+xml,.svg';el('imageFile').click(); };
  el('imageFile').onchange = async () => {
    const file = el('imageFile').files[0];
    if (!file || !editing) return;
    try {
      const isSvgFile=pendingImageFormat==='svg'||file.type==='image/svg+xml'||/\.svg$/i.test(file.name||'');
      const svgText=isSvgFile?await file.text():'';
      const url = URL.createObjectURL(file);
      const image = new Image();
      try { image.src = url; await image.decode(); } finally { URL.revokeObjectURL(url); }
      await insertPictureFromDecodedImage(image,{label:file.name,isSvgFile,svgText});
    } catch (error) { setEditorStatus('err', 'Cannot import image: ' + error.message); }
    finally { el('imageFile').value = '';pendingImageFormat='image';pendingImageReplaceIndex=null;el('imageFile').accept='image/png,image/jpeg,image/svg+xml,.svg'; }
  };
  el('backgroundBtn').onclick = () => el('backgroundFile').click();
  el('clearBackgroundBtn').onclick = () => { if (editing) { pushSnapshot();delete editing.background; editing.print_background = false;refreshEditorUI();drawEditorCanvas();touchEditor(); } };
  el('printBackground').onchange = () => { readEditorIntoDraft(); touchEditor(); drawEditorCanvas(); };
  el('backgroundOpacity').oninput = () => { if (editing?.background) { editing.background.opacity = Number(el('backgroundOpacity').value) / 100; drawEditorCanvas(); touchEditor(); } };
  el('backgroundFile').onchange = async () => {
    const file = el('backgroundFile').files[0]; if (!file || !editing) return;
    try {
      const url = URL.createObjectURL(file), image = new Image();
      try { image.src = url; await image.decode(); } finally { URL.revokeObjectURL(url); }
      const scale = Math.min(1, 1024 / Math.max(image.naturalWidth, image.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(image.naturalWidth * scale)); c.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const colorCanvas=document.createElement('canvas');colorCanvas.width=c.width;colorCanvas.height=c.height;colorCanvas.getContext('2d').drawImage(image,0,0,c.width,c.height);
      const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0,0,c.width,c.height); ctx.drawImage(image,0,0,c.width,c.height);
      const pixels=ctx.getImageData(0,0,c.width,c.height), stride=Math.ceil(c.width/8), bytes=new Uint8Array(stride*c.height);
      for(let y=0;y<c.height;y++) for(let x=0;x<c.width;x++){const p=(y*c.width+x)*4;if(pixels.data[p]*.299+pixels.data[p+1]*.587+pixels.data[p+2]*.114<128)bytes[y*stride+(x>>3)]|=128>>(x&7);}
      pushSnapshot(); editing.background={bitmap_width:c.width,bitmap_height:c.height,bitmap_hex:Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('').toUpperCase(),opacity:Number(el('backgroundOpacity').value)/100};const colorBackground={...editing.background,type:'image'};window.PictureColor?.capture(colorBackground,colorCanvas);if(colorBackground.color_image_data)editing.background.color_image_data=colorBackground.color_image_data;
      refreshEditorUI(); drawEditorCanvas(); touchEditor();
    } catch(error){setEditorStatus('err','Cannot import background: '+error.message);} finally {el('backgroundFile').value='';}
  };
  document.querySelectorAll('[data-add]').forEach(btn=>{if(!btn.closest('#recentObjectTools'))btn.addEventListener('click',()=>{noteRecentObjectTool(btn.dataset.add);insertEditorElement(btn.dataset.add);});});
  const insertPane=el('insertSidebar'),frame=el('previewFrame');
  insertPane.addEventListener('click',event=>{const source=event.target.closest('#recentObjectTools [data-add]');if(!source)return;event.preventDefault();window.useObjectTool(source.dataset.add);});
  document.addEventListener('dragstart',event=>{
    const catalogPayload=event.dataTransfer.getData('application/x-bratender-insert');
    if(catalogPayload){try{const payload=JSON.parse(catalogPayload);if(payload.kind==='catalog-barcode'||payload.kind==='recent-object'){activeInsertPayload=payload;return;}}catch{}}
    const source=event.target.closest('[data-insert-tool],.tis-symbol-card,.shape-preset-choice,#insertSidebar [data-add],#insertSidebar #addImageBtn,#sidebarDataFields .source-item,#sidebarDataFields .source-group-header.source-category-draggable');if(!source)return;
    if(source.matches('.source-group-header')&&event.target.closest('.source-group-chevron')){event.preventDefault();return;}
    let payload;
    if(source.matches('.tis-symbol-card'))payload={kind:'tis-symbol',value:Number(source.dataset.tisSymbolIndex)};
    else if(source.matches('.shape-preset-choice'))payload={kind:'shape-preset',value:source.dataset.shapePreset};
    else if(source.matches('.source-group-header.source-category-draggable'))payload={kind:'source-category',value:source.dataset.sourceCategory};
    else if(source.matches('.source-item')){if(source.dataset.jobFieldKey)payload={kind:'job-field',value:source.dataset.jobFieldKey};else if(source.dataset.sourceLibrary)payload={kind:'source-library',value:source.dataset.sourceLibrary};else if(source.dataset.sourceGlobal)payload={kind:'source-global',value:source.dataset.sourceGlobal};else if(source.dataset.sourceField)payload={kind:'field',value:source.dataset.sourceField};else payload={kind:'object-value',value:source.dataset.sourceText||''};}
    else {payload=window.ToolPlacement.payload(source);}
    armInsertDrag(event,payload);
    if(payload.kind==='tool'&&payload.value==='image')event.dataTransfer.setData('text/plain','image');
  });
  document.addEventListener('dragover',event=>{if(isTemporalDragPayload(activeInsertPayload))moveTemporalDragGhost(event.clientX,event.clientY);},true);
  document.addEventListener('dragend',event=>{if(event.target.closest?.('.tool-menu'))window.LineMenus?.close();clearTemporalDragGhost();activeInsertPayload=null;document.body.classList.remove('is-insert-dragging');frame.classList.remove('insert-drop-active');});
  frame.addEventListener('dragover',event=>{if(!activeInsertPayload)return;event.preventDefault();event.dataTransfer.dropEffect='copy';frame.classList.add('insert-drop-active');if(isTemporalDragPayload(activeInsertPayload))moveTemporalDragGhost(event.clientX,event.clientY);});
  frame.addEventListener('dragleave',event=>{if(!frame.contains(event.relatedTarget))frame.classList.remove('insert-drop-active');});
  frame.addEventListener('drop',event=>{
    document.body.classList.remove('is-insert-dragging');
    if(!activeInsertPayload)return;event.preventDefault();frame.classList.remove('insert-drop-active');
    let payload=activeInsertPayload;try{payload=JSON.parse(event.dataTransfer.getData('application/x-bratender-insert'))||payload;}catch{}
    activeInsertPayload=null;clearTemporalDragGhost();
    const hitTarget=event.target.closest?.('.hit[data-hit]')||document.elementFromPoint?.(event.clientX,event.clientY)?.closest?.('.hit[data-hit]');
    const hitIndex=Number(event.inverseTargetIndex),objectUnderDrop=Number.isInteger(hitIndex)&&hitIndex>=0?hitIndex:Number(hitTarget?.dataset.hit);
    if(payload.kind==='field'&&window.TableTools?.dropFieldAt?.(event,payload))return;
    const svg=frame.querySelector('.canvaswrap > svg'),rect=svg?.getBoundingClientRect();
    if(!rect||event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)return;
    const point=clientToMm(event,liveOverlay());if(!point)return;
    if(payload.kind==='recent-object'){readEditorIntoDraft();pushSnapshot();const item=JSON.parse(JSON.stringify(payload.value)),box=window.LabelPreview.computeBoxes({...editing,elements:[item]},sampleData(editing))[0],margin=editing.margin_mm||{};item.x_mm=snapVal(point.x-(Number(margin.left)||0)-(Number(box?.w)||Number(item.width_mm)||0)/2);item.y_mm=snapVal(point.y-(Number(margin.top)||0)-(Number(box?.h)||Number(item.height_mm)||0)/2);window.ObjectNames?.assign(item,editing.elements);editing.elements.push(item);if(item.type==='inverse'&&Number.isInteger(objectUnderDrop))alignInverseToTargetBottom(item,objectUnderDrop);editorSel=editing.elements.length-1;editorSelection=new Set([editorSel]);if(item.type==='inverse')placeInverseBelowCovered(item);noteRecentObjectUsage(item);renderEditorElements();drawEditorCanvas();touchEditor();return;}
    if(payload.kind==='catalog-barcode'){void window.insertCatalogBarcodeAt?.(payload,point);return;}
    if(payload.kind==='shape-preset'){window.insertShapeAt?.(payload.value,point);return;}
    if(payload.kind==='tool')noteRecentObjectTool(payload.value);
    if(payload.kind==='tool'&&payload.value==='image'){insertPicturePlaceholderAt(point);return;}
    if(payload.kind==='tool'&&payload.value==='svg'){pendingImageDropMm=point;pendingImageFormat=payload.value;el('imageFile').accept='image/svg+xml,.svg';el('imageFile').click();return;}
    if(payload.kind==='tis-symbol'){window.insertTisSymbolAt?.(payload.value,point);return;}
    if(payload.kind==='source-category'&&window.DataSourcesUI?.isTemporalCategory?.(payload.value)){
      window.DataTypeCategoryDialog?.open({category:payload.value,onConfirm:config=>{
        const sourceText=window.DataSourcesUI.materializeTemporalCategory(payload.value,config);
        if(sourceText)insertEditorElement('text',point,sourceText);
      }});
      return;
    }
    let sourceText=payload.kind==='field'?`{{${payload.value}}}`:payload.kind==='object-value'?payload.value:null;
    if(sourceText===null&&['job-field','source-library','source-global','source-category'].includes(payload.kind))sourceText=window.DataSourcesUI?.materializeInsertPayload?.(payload);
    const hit=event.target.closest('.hit[data-hit]'),targetIndex=hit?Number(hit.dataset.hit):-1,target=editing?.elements?.[targetIndex];
    // {{object.2}} takes the value of an object, so it gets no value of its own.
    const boundFieldName=sourceText?.match(/^\{\{\s*([\w.\-]+)\s*\}\}$/)?.[1],isValueName=boundFieldName&&!/^object\.\d+$/.test(boundFieldName);
    if(sourceText!==null&&sourceText!==''&&canHoldField(target)){
      try{const changed={...target};putFieldIn(changed,sourceText);const candidate={...editing,elements:editing.elements.map((element,index)=>index===targetIndex?changed:element)};window.DataSourceEngine?.resolve(candidate,{}, {globals:settings.dataSourceGlobals});}catch(error){setEditorStatus('err',error.message);return;}
      readEditorIntoDraft();pushSnapshot();putFieldIn(editing.elements[targetIndex],sourceText);
      // {{object.1}} dropped where {{object.1}} stands already means the object that has this number now, not the one of the text before.
      delete editing.elements[targetIndex].sourceTextSnapshot;
      if(isValueName){editing.values=editing.values||{};editing.values[boundFieldName]??='';}
      editorSel=targetIndex;editorSelection=new Set([targetIndex]);touchEditor();renderEditorElements();renderEditorValues();updateEditorPreview();return;
    }
    if(payload.kind==='object-value'&&sourceText){insertEditorElement('text',point,sourceText);return;}
    if(payload.kind==='data-edit-place'){
      const item=insertEditorElement('text',point,'',{skipTextFocus:true});
      if(item){
        const index=editing.elements.length-1;
        editorSel=index;editorSelection=new Set([index]);
        renderEditorElements();updateEditorPreview();touchEditor();
        requestAnimationFrame(()=>focusTextProperty(index,false,'',0));
      }
      return;
    }
    if(sourceText!==null&&sourceText!==''){
      if(isValueName){editing.values=editing.values||{};editing.values[boundFieldName]??='';}
      insertEditorElement('text',point,sourceText);return;
    }
    if(payload.kind==='tool'){activeInsertPayload=payload;const item=insertEditorElement(payload.value,point);activeInsertPayload=null;if(item?.type==='text'&&payload.textStyle){Object.assign(item,payload.textStyle);renderEditorElements();drawEditorCanvas();touchEditor();}else if(item?.type==='text'&&payload.textWrapped){item.text_wrap=true;item.text_box_width_mm=Math.max(10,Number(item.text_box_width_mm)||30);renderEditorElements();drawEditorCanvas();touchEditor();}if(item?.type==='inverse'){if(Number.isInteger(objectUnderDrop))alignInverseToTargetBottom(item,objectUnderDrop);if(placeInverseBelowCovered(item)){renderEditorElements();drawEditorCanvas();touchEditor();}renderEditorElements();drawEditorCanvas();touchEditor();}}
  });

  onConnTypeChange(false);
  updateConnSummary();
  } finally {
    releaseWorkspaceBootstrap();
  }
}

function dismissStartupPresentation() {
  if (isOpeningDocumentFromFile() || isLabelDocumentLaunchPresentation()) document.getElementById('startupHomeSkeleton')?.remove();
  if (appInitializing) appInitializing = false;
  if (isLabelDocumentLaunchPresentation()) ensureEditorPreviewVisible();
  else setPreviewLoading(false);
}
function finishStartupPresentation(){
  dismissStartupPresentation();
}
if (isOpeningDocumentFromFile()) {
  document.documentElement.classList.add('qlabel-open-document');
  el('previewFrame')?.classList.remove('preview-loading');
  dismissStartupPresentation();
} else {
  document.documentElement.classList.add('qlabel-startup-home');
  el('previewFrame')?.classList.remove('preview-loading');
  el('previewFrame')?.removeAttribute('aria-busy');
}
let applicationInitPromise = null;
function initializeApplication(){
  if (applicationInitPromise) return applicationInitPromise;
  const watchdog=setTimeout(()=>{
    if(!appInitializing)return;
    finishStartupPresentation();
    resolveWorkspaceBootstrap?.();
    resolveWorkspaceBootstrap = null;
    if(!editing)window.showProjectHome?.();
    const error=new Error('Startup took too long. The workspace opened in safe mode — reload if anything looks wrong.');
    console.error(error);
    window.StartupErrorUI?.show(error,document);
    window.dispatchEvent(new Event('application-ready'));
  },8000);
  applicationInitPromise = init().then(()=>{
    finishStartupPresentation();
    dismissNewLabelWizard();
    window.dispatchEvent(new Event('application-ready'));
  }).catch(error=>{
    finishStartupPresentation();
    console.error('Application startup failed:',error);
    window.StartupErrorUI?.show(error,document);
  }).finally(()=>clearTimeout(watchdog));
  return applicationInitPromise;
}
// Init runs from index.html after every workspace script (including new-label-wizard.js).
window.initializeQlabelApplication = initializeApplication;
startStartupData();


window.confirmAction=({title='Confirm',message='',confirmLabel='OK',cancelLabel='Cancel',showCancel=true}={})=>new Promise(resolve=>{
 const previousFocus=document.activeElement,dialog=document.createElement('dialog');dialog.className='modern-confirm-dialog';dialog.style.cssText='width:min(480px,calc(100vw - 36px));box-sizing:border-box;padding:0;border:1px solid var(--border,#d6dbe2);border-radius:12px;background:var(--card,#fff);color:var(--text,#344054);font:13px Segoe UI,sans-serif;box-shadow:0 16px 48px #0f172a33';
 dialog.innerHTML='<div style="display:flex;gap:15px;padding:24px 24px 20px"><span aria-hidden="true" style="display:grid;place-items:center;flex:0 0 40px;width:40px;height:40px;border-radius:50%;background:#fff7e6;color:#d97706;font-size:24px;font-weight:700">!</span><div><h2 style="margin:0 0 8px;font-size:18px"></h2><p style="margin:0;line-height:1.5;overflow-wrap:anywhere"></p></div></div><footer style="display:flex;justify-content:flex-end;gap:9px;padding:14px 20px;border-top:1px solid var(--border,#e4e7ec)"><button type="button" data-cancel style="padding:8px 14px;border:1px solid var(--border,#cbd5e1);border-radius:7px;background:var(--card,#fff);color:inherit;cursor:pointer">Cancel</button><button type="button" data-confirm style="padding:8px 14px;border:1px solid var(--accent,#16a34a);border-radius:7px;background:var(--accent,#16a34a);color:#fff;font-weight:600;cursor:pointer"></button></footer>';
 dialog.querySelector('[data-cancel]').hidden=!showCancel;dialog.querySelector('[data-cancel]').textContent=cancelLabel;dialog.querySelector('p').style.whiteSpace='pre-line';
 dialog.querySelector('h2').textContent=title;dialog.querySelector('p').textContent=message;const confirmButton=dialog.querySelector('[data-confirm]');confirmButton.textContent=confirmLabel;confirmButton.style.display='inline-flex';confirmButton.style.alignItems='center';confirmButton.style.justifyContent='center';confirmButton.style.gap='7px';const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');icon.setAttribute('width','16');icon.setAttribute('height','16');icon.style.cssText='display:block;flex:0 0 16px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round';const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',/delete|remove/i.test(confirmLabel)?'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5':/save/i.test(confirmLabel)?'M4 3h14l3 3v15H4zM8 3v6h9V3M8 21v-8h9v8':'M5 12l4 4L19 6');icon.append(path);confirmButton.prepend(icon);const finish=value=>{dialog.close();dialog.remove();previousFocus?.focus?.({preventScroll:true});resolve(value);};dialog.querySelector('[data-cancel]').onclick=()=>finish(false);const opened=performance.now();dialog.querySelector('[data-confirm]').onclick=event=>{/* The second click of a double click on what opened this question is not an answer. */if(event.detail<2||!showCancel||performance.now()-opened>1000)finish(true);};dialog.addEventListener('cancel',event=>{event.preventDefault();finish(false);});document.body.append(dialog);dialog.showModal();dialog.querySelector('[data-cancel]').focus();
 if(!showCancel)confirmButton.focus();
});
let pendingModernAlert=Promise.resolve();
window.alertAction=({title='Notice',message=''}={})=>{
 const show=()=>window.confirmAction({title,message:String(message),confirmLabel:'OK',showCancel:false});
 const next=pendingModernAlert.then(show,show);pendingModernAlert=next.catch(error=>console.error('Could not show alert:',error));return next;
};
window.alert=message=>{void window.alertAction({message}).catch(()=>{});};
