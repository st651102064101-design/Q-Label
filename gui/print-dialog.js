'use strict';
(() => {
  function printFieldNames(template){
    const names=new Set(placeholderNames(template));
    for(const field of template.data_entry_form?.fields||[]){if(field.source)names.add(field.source);}
    for(const id of window.ObjectPropertyValues?.conditionSources?.(template)||[]){
      const config=template.sourceDefinitions?.[id]?.config;
      if(config?.source?.type==='entry'&&config.legacyName)names.add(config.legacyName);
    }
    return [...names];
  }
  const d=document.createElement('dialog');d.id='printDialog';
  d.innerHTML=`<header><strong id="pdTitle">Print</strong><button type="button" id="pdX" aria-label="Close">×</button></header><form id="pdForm"><nav class="pd-tabs" aria-label="Print settings"><button type="button" data-tab="Print">Print</button><button type="button" data-tab="Method">Object Print Method</button><button type="button" data-tab="Performance">Performance</button><button type="button" data-tab="Cache">Printer’s Cache</button></nav><div class="pd-body">
  <section data-panel="Print"><fieldset><legend>Printer</legend><label>Name<select id="pdPrinter"></select><button type="button" id="pdRefresh" title="Refresh printers">↻</button></label><div class="pd-printer-info"><dl><dt>Status:</dt><dd id="pdStatus">—</dd><dt>Driver:</dt><dd id="pdDriver">—</dd><dt>Port:</dt><dd id="pdPort">—</dd><dt>Location:</dt><dd id="pdLocation">—</dd><dt>Comment:</dt><dd id="pdComment">—</dd></dl><div><button type="button" id="pdDocument">Document Properties…</button><button type="button" id="pdProperties">Printer Properties…</button><label><input id="pdFile" type="checkbox">Print to file</label></div></div></fieldset>
  <nav class="pd-tabs pd-subtabs"><button type="button" data-sub="Quantity">Quantity</button><button type="button" data-sub="Options">Options</button><button type="button" data-sub="Offset">Print Offset</button></nav>
  <section data-subpanel="Quantity"><label>Copies:<input id="pdCopies" type="number" min="1" step="1" value="1" required></label><fieldset id="pdCounters"><legend>Remembered counters</legend><p class="pd-hint">After printing, serial numbers continue from the last printed value. The design view always shows the start values.</p><button type="button" id="pdResetCounters">Reset serial counters</button></fieldset><fieldset><legend>Serialization</legend><label><input id="pdSerialEnabled" type="checkbox">Serialized labels</label><div id="pdSerialFields" hidden><label>Field<select id="pdSerialField"></select></label><label>Number of serialized labels<input id="pdSerialCount" type="number" value="1" min="1" step="1"></label><label>Start<input id="pdSerialStart" type="number" value="1"></label><label>Increment<input id="pdSerialStep" type="number" value="1"></label></div></fieldset><fieldset><legend>Record Selection</legend><label><input id="pdUseRecords" type="checkbox">Use connected database records</label><button type="button" id="pdDatabase">Database Connection Setup…</button><p id="pdRecordInfo">No database records loaded.</p><label id="pdRangeLabel" hidden>Records<input id="pdRange" placeholder="All, or 1-5,8"></label></fieldset><fieldset id="pdValues"><legend>Data Entry</legend><div id="pdData"></div></fieldset></section>
  <section data-subpanel="Options" hidden><label><input id="pdRepeat" type="checkbox">Repeat data entry until cancelled</label><label><input id="pdCancelJobs" type="checkbox">Cancel any jobs previously queued to this printer</label><label><input id="pdDataEntry" type="checkbox" checked>Enable data entry</label><label><input id="pdSave" type="checkbox" checked>Save document after print job (if modified)</label></section>
  <section data-subpanel="Offset" hidden><label>Horizontal:<input id="pdOffsetX" type="number" step="0.01" value="0"><span class="pd-unit">mm</span></label><label>Vertical:<input id="pdOffsetY" type="number" step="0.01" value="0"><span class="pd-unit">mm</span></label><button type="button" id="pdCalibration">Print calibration…</button><p class="pd-hint">Positive values move the printed design right/down. These offsets affect printing and preview.</p></section></section>
  <section data-panel="Method" hidden><fieldset><legend>Settings</legend><label><input type="radio" name="pdScope" value="all" checked>Use settings for all documents</label><label><input type="radio" name="pdScope" value="document">Use settings for this document only</label></fieldset><fieldset><legend>Objects</legend><label>TrueType text:<select id="pdText"><option value="auto">Text Output (printer font)</option><option value="graphic">Graphic Output</option></select></label><label>1D barcodes:<select id="pdBarcode"><option value="auto">Auto</option><option value="graphic">Graphic Output</option></select></label><label>2D barcodes:<select id="pdMatrix"><option value="auto">Auto</option><option value="graphic">Graphic Output</option></select></label><label>Lines:<select id="pdLines"><option value="auto">Auto</option><option value="graphic">Graphic Output</option></select></label><label>Boxes:<select id="pdBoxes"><option value="auto">Auto</option><option value="graphic">Graphic Output</option></select></label></fieldset><p class="pd-hint">Graphic Output prints the Design canvas at printer resolution as one image, matching the screen. Auto uses Zebra commands.</p></section>
  <section data-panel="Performance" hidden><fieldset><legend>Printer Optimizations</legend><label><input id="pdStaticGraphics" type="checkbox">Allow static graphics</label><label><input id="pdStaticObjects" type="checkbox">Allow static objects</label><label><input id="pdAllowSerial" type="checkbox" checked>Allow serialization</label><label><input id="pdVariableData" type="checkbox" checked>Allow variable data optimization</label><label><input id="pdGraphicCache" type="checkbox">Allow graphic caching (see Cache tab for details)</label><label><input id="pdTemplateCache" type="checkbox">Allow template caching (see Cache tab for details)</label></fieldset><fieldset><legend>Print-Time Error Handling</legend><label><input id="pdWarnFonts" type="checkbox">Warn when text needs Graphic Output</label></fieldset><p class="pd-hint">Static objects and graphics are reused within a job. Variable data optimization combines identical consecutive pages into printer copies. Caching reuses ZebraBar assets between jobs on the selected printer.</p></section>
  <section data-panel="Cache" hidden><fieldset><legend>Understanding the Printer’s Cache</legend><p>Graphics and formats can be stored in printer RAM to reduce data sent by later jobs. After restarting or replacing the printer, flush the cache before printing again.</p><p>Only ZebraBar files in the ZB namespace are managed here.</p></fieldset><fieldset><legend>Automatic Cache Flushing</legend><label><input type="radio" name="pdFlush" value="session" checked>Per Q-Label session</label><label><input type="radio" name="pdFlush" value="daily">Daily</label><label><input type="radio" name="pdFlush" value="weekly">Weekly</label><label><input type="radio" name="pdFlush" value="monthly">Monthly</label><label><input type="radio" name="pdFlush" value="never">Never during this session</label></fieldset><div class="pd-cache-buttons"><button type="button" id="pdFlushNow">Flush Cache Now</button><button type="button" id="pdManage">Manage Cache…</button></div></section>
  </div><button type="button" id="pdStop" hidden>Stop preparing</button><p id="pdMessage" role="status" aria-live="polite"></p><footer><button type="button" id="pdTest">Test Print</button><button type="submit" id="pdPrint">Print ZPL</button><button type="button" id="pdDriverPrint">Print via Driver</button><button type="button" id="pdPreview">Preview</button><button type="button" id="pdPdf" title="Save the print job as a PDF file instead of sending it to a printer">Save as PDF…</button><button type="button" id="pdCancel">Cancel</button><button type="button" id="pdHelp">Help</button></footer></form>`;
  document.body.append(d);
  const aux=document.createElement('dialog');aux.id='printAux';document.body.append(aux);
  const preview=document.createElement('dialog');preview.id='printPreviewDialog';preview.innerHTML='<header><strong>Print Preview</strong><button id="ppClose">Close</button></header><nav class="pp-bar"><div id="ppPages" class="pp-group" role="group" aria-label="Pages"><button type="button" id="ppFirst" hidden>|◀</button><button type="button" id="ppPrev" title="Previous page">◀ Previous</button><span class="pp-page">Page <input id="ppPage" type="number" min="1" value="1" aria-label="Page number"><span id="ppCount"></span></span><button type="button" id="ppNext" title="Next page">Next ▶</button><button type="button" id="ppLast" hidden>▶|</button></div><div class="pp-group" role="group" aria-label="Zoom"><button type="button" id="ppOut" title="Zoom out" aria-label="Zoom out">−</button><span id="ppZoom" class="pp-zoom">100%</span><button type="button" id="ppIn" title="Zoom in" aria-label="Zoom in">+</button><button type="button" id="ppFit" title="Show the whole label">Fit to window</button></div><button type="button" id="ppPrint" class="pp-print">Print…</button></nav><div id="ppSheet"></div><footer id="ppInfo"></footer>';for(const button of preview.querySelectorAll('nav button'))button.dataset.qActionStyled='true';document.body.append(preview);
  const style=document.createElement('style');style.textContent=`#printPreviewDialog .pp-bar{gap:14px;flex-wrap:wrap;justify-content:space-between;background:var(--card,#fff)}#printPreviewDialog .pp-group{display:flex;align-items:center;gap:8px}#printPreviewDialog .pp-group[hidden]{display:none}#printPreviewDialog .pp-page{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}#printPreviewDialog .pp-page input{width:56px;text-align:center}#printPreviewDialog .pp-zoom{min-width:48px;text-align:center;font-variant-numeric:tabular-nums}#printPreviewDialog .pp-bar button{min-height:36px;padding:0 14px;font-size:14px;cursor:pointer}#printPreviewDialog .pp-bar button:disabled{opacity:.4;cursor:default}#printPreviewDialog .pp-print{background:#16a34a;border-color:#16a34a;color:#fff;font-weight:600;margin-left:auto}#printPreviewDialog .pp-print:hover{background:#15803d}#printDialog,#printAux,#printPreviewDialog{color:var(--text);background:var(--card);border:1px solid var(--border);padding:0;border-radius:7px;font:12px 'Segoe UI',sans-serif}#printDialog{box-sizing:border-box;width:min(460px,94vw);height:min(700px,88vh);max-height:92vh;flex-direction:column;overflow:hidden}#printDialog:not([open]){display:none!important}#printDialog[open]{display:flex}#printDialog::backdrop,#printAux::backdrop,#printPreviewDialog::backdrop{background:#0006}#printDialog header,#printAux header,#printPreviewDialog header{display:flex;justify-content:space-between;align-items:center;padding:7px 13px;border-bottom:1px solid var(--border)}#printDialog header button{border:0;background:none;font-size:19px}#printDialog button,#printAux button,#printPreviewDialog button{background:var(--card);color:var(--text);border:1px solid var(--border);border-radius:3px;padding:5px 9px;font:inherit;cursor:pointer}#printDialog button:disabled{opacity:.45;cursor:default}#printDialog .pd-tabs{display:flex;padding:4px 10px 0;gap:2px}#printDialog .pd-tabs button{border-bottom:0;border-radius:3px 3px 0 0;padding:5px 8px}#printDialog .pd-tabs button[aria-selected=true]{background:#dceafa;color:#174466;border-color:#9db7cd}#printDialog #pdForm{display:flex;flex:1 1 auto;flex-direction:column;min-height:0;margin:0}#printDialog .pd-body{box-sizing:border-box;flex:1 1 0%;min-height:0;width:100%;padding:0 10px;max-height:none;overflow-x:hidden;overflow-y:auto;scrollbar-gutter:auto;scrollbar-width:thin}#printDialog .pd-body::-webkit-scrollbar{width:8px}#printDialog .pd-body::-webkit-scrollbar-thumb{background:#94a3b8;border-radius:999px;border:2px solid transparent;background-clip:padding-box}#printDialog.modal-footer-pinned .pd-body.modal-footer-content{overflow-x:hidden!important;overflow-y:auto!important;scrollbar-gutter:auto!important}#printDialog [hidden],#printAux [hidden]{display:none!important}#printDialog fieldset,#printAux fieldset{border:1px solid var(--border);padding:9px;margin:9px 0}#printDialog legend,#printAux legend{padding:0 4px}#printDialog label,#printAux label{display:flex;align-items:center;gap:7px;margin:6px 0}#printDialog input,#printDialog select,#printAux input,#printAux select{font:inherit;padding:4px 6px;border:1px solid var(--border);border-radius:2px;background:var(--card);color:var(--text);min-width:0}#printDialog label>select,#printDialog label>input:not([type=checkbox]):not([type=radio]){margin-left:auto;width:60%}#printDialog input[type=checkbox],#printDialog input[type=radio]{margin:0;accent-color:#157baf}#printDialog .pd-printer-info{display:grid;grid-template-columns:1fr 145px;gap:8px}#printDialog dl{display:grid;grid-template-columns:58px 1fr;gap:5px;margin:0}#printDialog dd{margin:0;overflow-wrap:anywhere}#printDialog .pd-printer-info button{display:block;width:100%;margin-bottom:7px}#printDialog .pd-printer-info label{font-size:11px}#printDialog p{line-height:1.5;margin:6px 0}#printDialog .pd-hint{font-size:11px;color:var(--muted)}#printDialog #pdPrinterReport{margin:7px 0;font-size:11px}#printDialog #pdPrinterReport summary{cursor:pointer;color:var(--muted)}#printDialog #pdPrinterReportText{max-height:220px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;background:var(--card);border:1px solid var(--border);padding:7px}#printDialog footer{box-sizing:border-box;display:flex;flex:0 0 auto;flex-wrap:wrap;justify-content:flex-start;gap:5px;padding:10px;border-top:1px solid var(--border)}#printDialog footer button{flex:0 0 auto}#printDialog #pdPrint{background:#e1edf9;border-color:#73a3c9;color:#183b5c}#printDialog .pd-cache-buttons{display:flex;justify-content:space-between}#printDialog #pdMessage{flex:0 0 auto;margin:0;padding:0 10px;max-height:9em;overflow:auto;font-size:12px;line-height:1.45}#printDialog #pdMessage:empty{display:none}#printDialog #pdMessage:not(:empty){padding:8px 10px;border-top:1px solid var(--border)}#printDialog #pdMessage[data-error=true]{color:#991b1b;background:#fef2f2;border-top:2px solid #dc2626;font-weight:600}#printDialog #pdMessage[data-error=true]::before{content:"\\26A0\\FE0E  ";color:#dc2626}#printAux{width:min(580px,94vw);max-height:88vh}#printAux main{padding:12px;overflow:auto;max-height:65vh}#printAux footer{padding:10px;text-align:right;border-top:1px solid var(--border)}#printAux table{width:100%;border-collapse:collapse}#printAux td,#printAux th{padding:7px;border-bottom:1px solid var(--border);text-align:left}#printPreviewDialog{width:94vw;height:90vh;max-width:none;max-height:none}#printPreviewDialog nav{display:flex;align-items:center;gap:7px;padding:10px;border-bottom:1px solid var(--border)}#ppPage{width:65px}#ppSheet{height:calc(100% - 128px);overflow:auto;background:#4b5563;display:flex;align-items:flex-start;justify-content:center;padding:22px}#ppSheet>svg{background:white;box-shadow:0 3px 12px #0006;flex-shrink:0}#printPreviewDialog footer{padding:7px 12px;font-size:11px}body.dark #printDialog .pd-tabs button[aria-selected=true]{background:#264768;color:#e5effa}`;document.head.append(style);
  const cleanStyle=document.createElement('style');cleanStyle.textContent=`#printDialog .pd-tabs{display:none!important}#printDialog{height:fit-content!important;min-height:0}#printDialog #pdForm,#printDialog .pd-body{flex:0 1 auto!important}#printDialog #pdMessage{flex:0 0 auto!important}#printDialog #pdMain{display:flex;flex-direction:column;gap:12px;padding:14px 2px}#printDialog #pdMain>label{display:flex;align-items:center;gap:8px;margin:0}#printDialog #pdMain>label>select,#printDialog #pdMain>label>input:not([type=checkbox]){margin-left:0;flex:1;width:auto;min-height:34px;font-size:14px}#printDialog #pdMain>label>button{min-height:34px}#printDialog #pdStatusLine{margin:0;color:var(--muted);font-size:12px}#printDialog #pdStatusLine:empty{display:none}#printDialog #pdStatusLine::before{content:'';display:inline-block;width:8px;height:8px;border-radius:50%;background:#94a3b8;margin-right:6px}#printDialog #pdStatusLine[data-state=ok]::before{background:#16a34a}#printDialog #pdStatusLine[data-state=bad]::before{background:#dc2626}#printDialog #pdWarnLine{margin:0;padding:8px 10px;border-radius:6px;background:#fffbeb;border:1px solid #f59e0b;color:#92400e;line-height:1.4}#printDialog .pd-more,#printDialog .pd-overflow{position:relative}#printDialog .pd-more{align-self:flex-start}#printDialog .pd-overflow{margin-left:auto}#printDialog #pdMoreMenu,#printDialog #pdOverflowMenu{position:absolute;z-index:5;min-width:230px;display:flex;flex-direction:column;padding:4px;background:var(--card);border:1px solid var(--border);border-radius:8px;box-shadow:0 8px 24px #0003}#printDialog #pdMoreMenu{position:static;min-width:0;width:100%;margin-top:6px;box-shadow:none;box-sizing:border-box}#printDialog .pd-more{align-self:stretch}#printDialog .pd-more>#pdMore{align-self:flex-start}#printDialog #pdOverflowMenu{bottom:100%;right:0;margin-bottom:6px}#printDialog #pdMoreMenu button,#printDialog #pdOverflowMenu button{text-align:left;border:0;background:transparent;padding:9px 10px;border-radius:6px}#printDialog #pdMoreMenu button:hover,#printDialog #pdOverflowMenu button:hover{background:#eef2f7}#printDialog #pdViewBar{display:flex;align-items:center;gap:10px;padding:10px 0;position:sticky;top:0;background:var(--card);z-index:2;border-bottom:1px solid var(--border)}#printDialog footer{align-items:center}#printDialog #pdPrint{background:#16a34a;border-color:#16a34a;color:#fff;font-weight:600;min-height:36px;padding:0 20px}#printDialog #pdPreview,#printDialog #pdCancel,#printDialog #pdDriverPrint{min-height:36px;padding:0 14px}#printDialog #pdDriverPrint{border-color:#2563eb;color:#1d4ed8;font-weight:600}#printDialog #pdOverflow{min-height:36px;padding:0 12px;font-size:16px}#printDialog #pdWarnLine button{margin-left:4px;padding:2px 8px}`;document.head.append(cleanStyle);
  const q=id=>document.getElementById('pd'+id),p=id=>document.getElementById('pp'+id);
  let printerLoading=false,printerReady=false,printerListCache=null,printerRefreshing=false,mediaReading=false,mediaGeneration=0;
  const printerInfoCache=new Map();
  let prefetchPromise=null;
  window.prefetchPrintPrinterInfo=async function(force=false){
    if(prefetchPromise)return prefetchPromise;
    if(!window.zebra?.listPrinters||!window.zebra?.printerInfo)return;
    prefetchPromise=(async()=>{
      const names=await window.zebra.listPrinters();printerListCache=Array.isArray(names)?names.slice():[];
      if(d.open)await printers(false);
      await Promise.all(printerListCache.map(async name=>{
        if(!force&&printerInfoCache.has(name))return;
        try{const info=await window.zebra.printerInfo(name);if(info?.ok)printerInfoCache.set(name,info);}catch(error){console.warn('Printer info unavailable:',error);}
      }));
      if(d.open)await printerInfo(false);
    })().catch(error=>console.warn('Printer prefetch unavailable:',error)).finally(()=>{prefetchPromise=null;});
    return prefetchPromise;
  };
  window.addEventListener('load',()=>{void window.prefetchPrintPrinterInfo();},{once:true});
  function printerControls(){for(const id of ['Print','Test'])q(id).disabled=busy||printerLoading||mediaReading||!printerReady;
    syncPrintMethods();
    // The preview draws the designed sheet; it does not wait for the printer to answer.
    q('Preview').disabled=busy;q('Pdf').disabled=busy;q('Printer').disabled=busy||printerLoading;q('Refresh').disabled=busy||printerLoading||printerRefreshing;for(const id of ['MediaMode','ReadMedia','LearnMedia'])if(q(id))q(id).disabled=busy||mediaReading||printerLoading;}
  // Two separate ways to print: ZPL commands (IP address or RAW queue), or pages drawn by the Windows printer driver.
  function syncPrintMethods(){
    const zplButton=q('Print'),driverButton=q('DriverPrint');if(!zplButton||!driverButton)return;
    const c=q('Printer').value?connection():{type:''};
    // The button shows the Enter key it answers to: Enter prints from anywhere in this dialog.
    const printLabel=c.type==='ip'?'Print ZPL (LAN)':'Print ZPL';
    if(zplButton.dataset.enterLabel!==printLabel){
      zplButton.dataset.enterLabel=printLabel;
      const text=document.createElement('span');text.textContent=printLabel;
      const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');icon.setAttribute('focusable','false');
      const iconPath=document.createElementNS('http://www.w3.org/2000/svg','path');iconPath.setAttribute('d','M6 9V3h12v6M6 18H3v-7h18v7h-3M6 14h12v7H6zM17 11h.01');icon.append(iconPath);
      const key=document.createElement('kbd');key.className='pd-enter-key';key.setAttribute('aria-hidden','true');
      key.innerHTML='<svg viewBox="0 0 24 24" focusable="false"><path d="M19 5v7a2 2 0 0 1-2 2H6m0 0 4-4m-4 4 4 4"/></svg>';
      zplButton.replaceChildren(icon,text,key);
      zplButton.setAttribute('aria-keyshortcuts','Enter');
    }
    zplButton.title=(c.type==='ip'?'Send ZPL directly to '+c.ip+' port '+(c.port||9100):'Send ZPL to the selected printer')+' (Enter)';
    const driverQueue=resolvedDriverQueue();
    const canPickDriver=driverPrintingAvailable();
    driverButton.disabled=busy||printerLoading||!printerReady||!canPickDriver;
    driverButton.title=canPickDriver
      ?(usesExplicitWindowsQueueForDriver()
        ?`Print through the Windows driver of ${driverQueue}`
        :(c.type==='ip'||isIpSelected()
          ?'Choose a Windows printer queue (ZPL still uses '+((connectionIp(c)||'the IP address'))+')'
          :`Print through the Windows driver of ${driverQueue||'the selected queue'}`))
      :'Install a Windows printer queue, or pick one in the Name box';
  }
  const mediaSection=document.createElement('fieldset');
  mediaSection.innerHTML='<legend>Remembered Printer Media</legend><label>Size mode<select id="pdMediaMode"><option value="automatic">Automatic — use printer memory</option><option value="manual">Manual — use stock settings</option></select></label><button type="button" id="pdReadMedia">Read from Printer</button> <button type="button" id="pdLearnMedia">Calibrate & Remember</button><p id="pdMediaInfo" aria-live="polite"></p><details id="pdPrinterReport" hidden><summary id="pdPrinterReportSummary">All printer-reported settings</summary><pre id="pdPrinterReportText"></pre></details><p class="pd-hint">Calibration feeds blank labels. Length and resolution come from the printer; width and gap come from the selected stock.</p>';
  d.querySelector('[data-panel="Print"] fieldset').after(mediaSection);
  const mediaKey=()=>{const c=connection();return c.type==='printer'?c.printer:`${c.type}:${c.ip||c.usb||''}:${c.port||9100}`;};
  function mediaInfo(profile,note=''){
    q('MediaInfo').textContent=profile?`${profile.length_dots} dots · ${profile.dots_per_mm} dots/mm · ${Number(profile.length_dots/(window.PrintGeometry?.trueDotsPerMm?.(profile.dots_per_mm)??profile.dots_per_mm)).toFixed(2)} mm label height · ${profile.reported_values_count||0} printer settings read · Read ${new Date(profile.read_at).toLocaleString()}. ${note}`:note||'No remembered printer measurement yet.';
    const report=q('PrinterReport'),text=q('PrinterReportText'),summary=q('PrinterReportSummary');
    if(report&&text&&summary){report.hidden=!profile?.reported_values_text;text.textContent=profile?.reported_values_text||'';summary.textContent=`All printer-reported settings (${profile?.reported_values_count||0})`;}
    if(profile&&window.PhotoRegistration){const key=mediaKey(),base=source?.print_media||settings.printerMedia?.[key]||{width_mm:source?.width_mm},signature=window.PhotoRegistration.mediaSignature({...base,height_mm:profile.label_height_mm??profile.length_dots/profile.dots_per_mm},profile),alignment=settings.printRegistrations?.[key]?.[signature];if(alignment?.enabled!==false&&alignment)q('MediaInfo').textContent+=` Photo alignment active (estimate ±${alignment.uncertainty_mm.toFixed(2)} mm).`;}
    // A sheet taller than the label the printer calibrated runs past the label, so its bottom edge (and any border there) is lost.
    if(profile&&source){const labelHeight=Number(profile.length_dots/(window.PrintGeometry?.trueDotsPerMm?.(profile.dots_per_mm)??profile.dots_per_mm)),paperHeight=Number(source.page?.enabled?source.page.height_mm:source.height_mm);if(labelHeight>0&&paperHeight>labelHeight+.5)q('MediaInfo').textContent+=` Warning: the design is ${paperHeight.toFixed(1)} mm tall but the printer's label is ${labelHeight.toFixed(1)} mm, so the bottom ${(paperHeight-labelHeight).toFixed(1)} mm will not print. Set Page Setup to the real label size (not the label plus gap).`;}
  }
  async function readMedia(calibrate=false){
    if(!window.zebra.printerMediaProfile||mediaReading)return;
    const key=mediaKey(),c=connection(),generation=++mediaGeneration;mediaReading=true;printerControls();
    q('MediaInfo').textContent=calibrate?'Calibrating and remembering media… Blank labels will feed.':'Reading printer media…';
    try{
      const result=await window.zebra.printerMediaProfile({connection:c,calibrate,template:source});
      if(generation!==mediaGeneration||key!==mediaKey())return;
      if(result.ok){settings.printerProfiles={...settings.printerProfiles,[key]:result.profile};mediaInfo(result.profile,'Saved for this printer.');}
      else mediaInfo(result.profile||settings.printerProfiles?.[key],result.profile?'Printer unavailable; using remembered measurement. '+result.error:result.error);
    }catch(error){if(generation===mediaGeneration&&key===mediaKey())mediaInfo(settings.printerProfiles?.[key],error.message);}
    finally{if(generation===mediaGeneration){mediaReading=false;printerControls();}}
  }
  function selectedMedia(){const key=mediaKey();q('MediaMode').value=settings.printerMediaModes?.[key]||'automatic';mediaInfo(settings.printerProfiles?.[key],q('MediaMode').value==='automatic'?'Using remembered media when available. Select Read from Printer to refresh.':'Manual stock settings are active.');}
  q('ReadMedia').onclick=()=>readMedia();q('LearnMedia').onclick=()=>readMedia(true);
  q('MediaMode').onchange=async()=>{const key=mediaKey();settings.printerMediaModes={...settings.printerMediaModes,[key]:q('MediaMode').value};const saved=await window.zebra.saveSettings({printerMediaModes:settings.printerMediaModes});if(saved?.error){message(saved.error,true);return;}if(q('MediaMode').value==='automatic')await readMedia();else mediaInfo(settings.printerProfiles?.[key],'Manual stock settings are active.');};
  let jobDarkness='',jobSpeed='',source=null,fields=[],csvRows=[],mappings={},entered={},busy=false,infoGeneration=0,previewJob=null,pageIndex=0,zoom=1,unit='mm';
  const perfIds={staticGraphics:'StaticGraphics',staticObjects:'StaticObjects',allowSerialization:'AllowSerial',variableData:'VariableData',graphicCache:'GraphicCache',templateCache:'TemplateCache',warnFonts:'WarnFonts'};
  window.printPreviewSource=()=>({...source,values:{...source?.values,...Object.fromEntries(Array.from(q('Data').querySelectorAll('[data-print-field]'),input=>[input.dataset.printField,input.value]))}});
  const methodIds={text:'Text',barcode:'Barcode',matrix:'Matrix',line:'Lines',box:'Boxes'};
  const message=(text,error=false)=>{q('Message').textContent=error?window.SourceProblems?.plain(text,source)??text:text;q('Message').dataset.error=String(error);};
  // Clean layout: the dialog opens on the printer and the number of copies only. Everything else is one step away in the "More settings" menu.
  const viewTitles={main:'Print',records:'Serialization and records',options:'Options',offset:'Print offset',printer:'Printer details and media',Method:'Object print method',Performance:'Performance',Cache:"Printer's cache"};
  const printPanel=d.querySelector('[data-panel="Print"]'),printerFs=printPanel.querySelector('fieldset'),printerInfoBox=printerFs.querySelector('.pd-printer-info');
  const viewBar=document.createElement('div');viewBar.id='pdViewBar';viewBar.hidden=true;viewBar.innerHTML='<button type="button" id="pdBack">&#9664; Back</button><strong id="pdViewTitle"></strong>';
  d.querySelector('.pd-body').prepend(viewBar);
  const mainView=document.createElement('div');mainView.id='pdMain';
  const statusLine=document.createElement('p');statusLine.id='pdStatusLine';
  const ipRow=document.createElement('label');ipRow.id='pdIpRow';ipRow.hidden=true;ipRow.innerHTML='Printer IP<input id="pdIp" type="text" placeholder="192.168.1.100" list="pdIpList" autocomplete="off"><datalist id="pdIpList"></datalist>';
  const warnLine=document.createElement('p');warnLine.id='pdWarnLine';warnLine.hidden=true;
  const moreWrap=document.createElement('div');moreWrap.className='pd-more';moreWrap.innerHTML='<button type="button" id="pdMore" aria-haspopup="true" aria-expanded="false">More settings &#9662;</button><div id="pdMoreMenu" role="menu" hidden></div>';
  mainView.append(printerFs.querySelector('label'),ipRow,statusLine,warnLine,q('Copies').closest('label'),moreWrap);
  printPanel.prepend(mainView);
  const printerView=document.createElement('div');printerView.dataset.viewId='printer';printerView.hidden=true;printerView.append(printerInfoBox,mediaSection);printPanel.append(printerView);
  const liveLabel=document.createElement('label');
  liveLabel.innerHTML='<input type="checkbox" id="pdLiveStatus"> Live Zebra status (LAN)';
  printerInfoBox.after(liveLabel);
  liveLabel.hidden=!window.zebra?.printerHostStatus;
  const liveStatus=q('LiveStatus');
  let statusTimer=null;
  function stopStatus(){
    clearTimeout(statusTimer);
    if(liveStatus.checked){
      liveStatus.checked=false;
      ++infoGeneration;
    }
  }
  async function pollStatus(){
    const generation=++infoGeneration;
    const current=()=>d.open&&liveStatus.checked&&generation===infoGeneration;
    try{
      const result=await window.zebra.printerHostStatus(connection());
      if(!current())return;
      q('Status').textContent=result.message;
      if(result.state==='unsupported'){stopStatus();return;}
    }catch{
      if(current())q('Status').textContent='Status unavailable';
    }
    if(current())statusTimer=setTimeout(pollStatus,3000);
  }
  liveStatus.onchange=()=>{
    clearTimeout(statusTimer);
    if(!liveStatus.checked){void printerInfo(false);return;}
    q('Status').textContent='Checking…';
    void pollStatus();
  };
  d.addEventListener('close',stopStatus);
  for(const [sub,id] of [['Quantity','records'],['Options','options'],['Offset','offset']]){const element=printPanel.querySelector('[data-subpanel="'+sub+'"]');element.dataset.viewId=id;element.removeAttribute('data-subpanel');}
  printerFs.remove();printPanel.querySelector('.pd-subtabs')?.remove();
  const menuItems=[['records','Serialization and records'],['options','Options'],['offset','Print offset'],['printer','Printer details and media'],['Method','Object print method'],['Performance','Performance'],['Cache',"Printer's cache"]];
  const moreMenu=moreWrap.querySelector('#pdMoreMenu');
  for(const [view,label] of menuItems){const item=document.createElement('button');item.type='button';item.setAttribute('role','menuitem');item.textContent=label;item.onclick=()=>showView(view);moreMenu.append(item);}
  moreWrap.querySelector('#pdMore').onclick=()=>{const open=moreMenu.hidden;moreMenu.hidden=!open;moreWrap.querySelector('#pdMore').setAttribute('aria-expanded',String(open));};
  const footer=d.querySelector('footer'),overflow=document.createElement('div');overflow.className='pd-overflow';overflow.innerHTML='<button type="button" id="pdOverflow" aria-haspopup="true" aria-expanded="false" title="More actions">&#8943;</button><div id="pdOverflowMenu" role="menu" hidden></div>';
  const overflowMenu=overflow.querySelector('#pdOverflowMenu');for(const id of ['Test','Pdf','Help']){const button=q(id);button.setAttribute('role','menuitem');overflowMenu.append(button);}
  overflow.querySelector('#pdOverflow').onclick=()=>{const open=overflowMenu.hidden;overflowMenu.hidden=!open;overflow.querySelector('#pdOverflow').setAttribute('aria-expanded',String(open));};
  footer.append(overflow);
  d.addEventListener('click',event=>{if(!event.target.closest('.pd-more')){moreMenu.hidden=true;d.querySelector('#pdMore').setAttribute('aria-expanded','false');}if(!event.target.closest('.pd-overflow')){overflowMenu.hidden=true;d.querySelector('#pdOverflow').setAttribute('aria-expanded','false');}});
  for(const button of d.querySelectorAll('button'))button.dataset.qActionStyled='true';
  function showView(name){
    const inPrint=['main','records','options','offset','printer'].includes(name);
    if(name!=='printer'&&liveStatus.checked){
      stopStatus();
      void printerInfo(false);
    }
    d.dataset.view=name;
    for(const panel of d.querySelectorAll('[data-panel]'))panel.hidden=!(inPrint?panel.dataset.panel==='Print':panel.dataset.panel===name);
    mainView.hidden=name!=='main';
    for(const view of printPanel.querySelectorAll('[data-view-id]'))view.hidden=view.dataset.viewId!==name;
    viewBar.hidden=name==='main';viewBar.querySelector('#pdViewTitle').textContent=viewTitles[name]||name;
    moreMenu.hidden=true;overflowMenu.hidden=true;
  }
  viewBar.querySelector('#pdBack').onclick=()=>showView('main');
  const syncStatus=()=>{const text=q('Status').textContent||'';statusLine.textContent=text&&text!=='—'?text:'';statusLine.dataset.state=/^(?:normal|ready|idle)(?: ·|$)/i.test(text)?'ok':/^(?:Direct connection|Checking…|Not checked|—)$/.test(text)?'':text?'bad':'';};
  new MutationObserver(syncStatus).observe(q('Status'),{childList:true,characterData:true,subtree:true});syncStatus();
  const syncWarning=()=>{const found=(q('MediaInfo').textContent||'').match(/Warning: .*$/);warnLine.replaceChildren();if(!found){warnLine.hidden=true;return;}warnLine.append(found[0].replace(/^Warning: /,''),' ');const link=document.createElement('button');link.type='button';link.textContent='Printer settings';link.dataset.qActionStyled='true';link.onclick=()=>showView('printer');warnLine.append(link);warnLine.hidden=false;};
  new MutationObserver(syncWarning).observe(q('MediaInfo'),{childList:true,characterData:true,subtree:true});syncWarning();
  const tab=value=>showView(value==='Print'?'main':value);
  const subtab=()=>{};
  showView('main');
  q('ResetCounters').onclick=async()=>{
    const documentId=source?.sourceDocumentId||current?.file||source?.name;
    if(!documentId||!window.zebra.resetSourceSerialization){message('Serial counters are not available for this label.',true);return;}
    if(!window.confirm('Reset the serial counters of this label to their start values?'))return;
    const result=await window.zebra.resetSourceSerialization({documentId});
    if(!result?.ok){message(result?.error||'Could not reset the serial counters.',true);return;}
    window.SourcePreview?.invalidate();document.dispatchEvent(new Event('source-inputs-ready'));
    message(result.reset?'Serial counters were reset to their start values.':'This label has no remembered serial counters.');
  };
  function prefs(){return{darkness:jobDarkness,speed:jobSpeed,printOptions:{thermal_method:source.thermal_method,snap_printer_dots:source.snap_printer_dots,print_mode:source.print_mode,media_tracking:source.media_tracking,print_orientation:source.print_orientation,mirror:source.mirror,negative:source.negative},copies:Number(q('Copies').value),offsetX:unitToMm(q('OffsetX').value,unit,source.dpi),offsetY:unitToMm(q('OffsetY').value,unit,source.dpi),repeat:q('Repeat').checked,dataEntry:q('DataEntry').checked,save:q('Save').checked,methods:Object.fromEntries(Object.entries(methodIds).map(([k,v])=>[k,q(v).value])),performance:{...Object.fromEntries(Object.entries(perfIds).map(([k,v])=>[k,q(v).checked])),flushPolicy:d.querySelector('[name=pdFlush]:checked').value}};}
  function applyPrefs(saved={}){jobDarkness=saved.darkness??printDarkness;jobSpeed=saved.speed??printSpeed;Object.assign(source,saved.printOptions||{});q('Copies').value=saved.copies||el('copies').value||1;q('OffsetX').value=mmToUnit(saved.offsetX||0,unit,source.dpi);q('OffsetY').value=mmToUnit(saved.offsetY||0,unit,source.dpi);q('Repeat').checked=!!saved.repeat;q('DataEntry').checked=saved.dataEntry!==false;q('Save').checked=saved.save!==false;for(const[k,id]of Object.entries(methodIds))q(id).value=saved.methods?.[k]||(['text','barcode'].includes(k)?'graphic':'auto');for(const[k,id]of Object.entries(perfIds))q(id).checked=saved.performance?.[k]??['allowSerialization','variableData'].includes(k);const f=d.querySelector(`[name=pdFlush][value="${saved.performance?.flushPolicy||'session'}"]`);if(f)f.checked=true;updateInputs();}
  async function savePrefs(){const v=prefs();if(d.querySelector('[name=pdScope]:checked').value==='document'){if(editing){editing.print_settings=v;touchEditor();}}else{settings.printDialogDefaults=v;await window.zebra.saveSettings({printDialogDefaults:v});}el('copies').value=q('Copies').value;}
  function isIpSelected(){const v=q('Printer').value;return v==='__ip'||(v==='__current'&&getConnection().type==='ip');}
  function connectionIp(c=connection()){
    if(c.type==='ip')return String(c.ip||'').trim();
    if(isIpSelected())return String(q('Ip').value.trim()||settings.ip||'').trim();
    return '';
  }
  function portMatchesIp(port,ip){
    const target=String(ip||'').trim().toLowerCase();
    if(!target)return false;
    const raw=String(port||'').trim().toLowerCase();
    if(!raw)return false;
    const underscored=target.replace(/\./g,'_');
    if(raw===target||raw===underscored||raw.endsWith(target)||raw.includes(target)||raw.includes(underscored)||raw.includes(`ip_${underscored}`))return true;
    const dotted=raw.match(/(\d{1,3}(?:\.\d{1,3}){3})/);
    return !!(dotted&&dotted[1]===target);
  }
  function resolveQueueName(displayName){
    return window.WindowsPrinterList?.resolveWindowsPrinterQueueName?.(displayName)||String(displayName||'').trim();
  }
  function installedPrinterNames(){
    const cached=(printerListCache||[]).map(name=>String(name||'').trim()).filter(Boolean);
    if(cached.length)return cached;
    return Array.from(el('printerSelect')?.options||[],option=>String(option.value||'').trim()).filter(Boolean);
  }
  function queueInInstalledList(queue){
    const target=resolveQueueName(queue);
    if(!target)return '';
    const list=installedPrinterNames();
    if(list.includes(target))return target;
    for(const entry of list){
      if(resolveQueueName(entry)===target)return resolveQueueName(entry);
    }
    return '';
  }
  function rememberedWindowsPrinter(){
    const candidates=[settings.printer,el('printerSelect')?.value].map(value=>String(value||'').trim()).filter(Boolean);
    for(const name of candidates){const queue=queueInInstalledList(name);if(queue)return queue;}
    return '';
  }
  function rememberedDriverPrinter(){return queueInInstalledList(settings.driverPrinter)||'';}
  async function rememberDriverPrinterQueue(queue){
    const name=queueInInstalledList(queue);
    if(!name)return;
    settings.driverPrinter=name;
    settings.printer=name;
    if(el('printerSelect')){
      const outer=el('printerSelect');
      if(![...outer.options].some(option=>option.value===name)){const option=document.createElement('option');option.value=option.textContent=name;outer.append(option);}
      outer.value=name;
      updateConnSummary?.();
    }
    try{const saved=await window.zebra.saveSettings({driverPrinter:name,printer:name});if(saved?.error)console.warn('Could not save driver printer:',saved.error);}catch(error){console.warn('Could not save driver printer:',error);}
  }
  function driverQueueMatchingIp(c=connection()){
    const ip=connectionIp(c);
    if(!ip)return '';
    for(const name of installedPrinterNames()){
      const info=printerInfoCache.get(name);
      if(info?.ok&&portMatchesIp(info.port,ip))return resolveQueueName(name);
    }
    return '';
  }
  function usesExplicitWindowsQueueForDriver(){
    const v=q('Printer').value;
    return !!(v&&v!=='__current'&&v!=='__ip'&&queueInInstalledList(v));
  }
  function suggestedDriverQueue(){
    const c=connection();
    if(c.type==='printer'){
      const queue=queueInInstalledList(c.printer);
      return queue||'';
    }
    const ip=connectionIp(c);
    if(!ip)return '';
    const portMatch=driverQueueMatchingIp(c);
    if(portMatch)return portMatch;
    const lastDriver=rememberedDriverPrinter();
    if(lastDriver)return lastDriver;
    const remembered=rememberedWindowsPrinter();
    if(remembered)return remembered;
    const hinted=installedPrinterNames().filter(name=>!/^(microsoft|onenote|fax|pdf|xps)/i.test(resolveQueueName(name)));
    const zebra=hinted.filter(name=>/zdesigner|zebra|zpl/i.test(name));
    if(zebra.length===1)return resolveQueueName(zebra[0]);
    return '';
  }
  function driverPrinterForConnection(){return suggestedDriverQueue();}
  function resolvedDriverQueue(explicit){
    if(explicit)return queueInInstalledList(explicit)||'';
    if(usesExplicitWindowsQueueForDriver())return queueInInstalledList(q('Printer').value);
    return suggestedDriverQueue();
  }
  function driverPrintingAvailable(){
    if(usesExplicitWindowsQueueForDriver())return true;
    return installedPrinterNames().length>0;
  }
  function defaultDriverPickValue(){
    const lastDriver=rememberedDriverPrinter();
    if(lastDriver)return lastDriver;
    const portMatch=driverQueueMatchingIp();
    if(portMatch)return portMatch;
    const remembered=rememberedWindowsPrinter();
    if(remembered)return remembered;
    const hinted=installedPrinterNames().filter(name=>!/^(microsoft|onenote|fax|pdf|xps)/i.test(resolveQueueName(name)));
    const zebra=hinted.filter(name=>/zdesigner|zebra|zpl/i.test(name));
    if(zebra.length===1)return resolveQueueName(zebra[0]);
    return resolveQueueName(installedPrinterNames()[0]||'')||'';
  }
  function promptDriverPrinter(){
    const names=installedPrinterNames();
    if(!names.length)return Promise.reject(Error('No Windows printers are installed.'));
    const initial=defaultDriverPickValue();
    return new Promise((resolve,reject)=>{
      aux.innerHTML='<header><strong></strong><button type="button" id="paX" aria-label="Close">×</button></header><main><p class="pd-hint">ZPL (LAN) still uses the IP address above. Driver printing draws the label through the Windows queue you choose.</p><label>Name<select id="paDriverPick"></select></label></main><footer><button type="button" id="paDriverCancel">Cancel</button><button type="button" id="paDriverConfirm">Print</button></footer>';
      aux.querySelector('strong').textContent='Print through Windows driver';
      const select=aux.querySelector('#paDriverPick');
      select.replaceChildren(...names.map(name=>{const option=document.createElement('option');const queue=resolveQueueName(name);option.value=queue;option.textContent=queue;return option;}));
      select.value=initial;
      const close=canceled=>{
        aux.close();
        if(canceled)reject({canceled:true});
        else{
          const picked=queueInInstalledList(select.value);
          if(!picked)reject(Error('Select a Windows printer.'));
          else{void rememberDriverPrinterQueue(picked);resolve(picked);}
        }
      };
      aux.querySelector('#paX').onclick=()=>close(true);
      aux.querySelector('#paDriverCancel').onclick=()=>close(true);
      aux.querySelector('#paDriverConfirm').onclick=()=>close(false);
      aux.addEventListener('cancel',event=>{event.preventDefault();close(true);},{once:true});
      aux.showModal();
      select.focus();
    });
  }
  let driverResolveGeneration=0;
  async function resolveDriverPrinterForIp(){
    const gen=++driverResolveGeneration;
    const ip=connectionIp();
    if(!ip)return;
    if(driverPrinterForConnection()){printerControls();return;}
    if(!window.zebra?.printerInfo){printerControls();return;}
    for(const name of installedPrinterNames()){
      if(gen!==driverResolveGeneration)return;
      const cached=printerInfoCache.get(name);
      if(!cached?.ok){
        try{
          const info=await window.zebra.printerInfo(resolveQueueName(name)||name);
          if(gen!==driverResolveGeneration)return;
          if(info?.ok)printerInfoCache.set(name,info);
        }catch(_error){}
      }
      if(driverPrinterForConnection()){printerControls();return;}
    }
    if(gen===driverResolveGeneration)printerControls();
  }
  function syncIpRow(){
    const ipMode=isIpSelected();
    q('IpRow').hidden=!ipMode;
    if(ipMode&&!q('Ip').value.trim())q('Ip').value=(el('ipInput')?.value||settings.ip||'').trim();
    const list=q('IpList');
    if(list){
      const seen=new Set(),ips=[];
      for(const entry of [...(settings.printerAddresses||[]),...(settings.ip?[{ip:settings.ip}]:[])]){
        const addr=String(typeof entry==='string'?entry:entry?.ip||'').trim();
        if(addr&&!seen.has(addr)){seen.add(addr);ips.push({ip:addr,name:typeof entry==='object'?entry?.name||'':''});}
      }
      list.replaceChildren(...ips.map(({ip,name})=>{const o=document.createElement('option');o.value=ip;if(name)o.label=name;return o;}));
    }
  }
  function connection(){const v=q('Printer').value;if(v==='__ip')return{type:'ip',ip:q('Ip').value.trim(),port:9100};if(v==='__current'){const c=getConnection();return c.type==='ip'?{...c,ip:q('Ip').value.trim()}:c;}return{type:'printer',printer:v};}
  async function printerInfo(force=false){if(liveStatus.checked)return;const generation=++infoGeneration,c=connection();q('Properties').disabled=c.type!=='printer';q('Document').disabled=false;if(c.type!=='printer'){q('Status').textContent='Direct connection';q('Port').textContent=c.ip||c.usb||'—';for(const id of ['Driver','Location','Comment'])q(id).textContent='—';return;}const cached=printerInfoCache.get(c.printer);if(!force&&cached){showPrinterInfo(cached);return;}if(!window.zebra.printerInfo){q('Status').textContent='Not checked';return;}q('Status').textContent='Checking…';if(!cached)for(const id of ['Driver','Port','Location','Comment'])q(id).textContent='—';try{const r=await window.zebra.printerInfo(c.printer);if(r.ok)printerInfoCache.set(c.printer,r);if(generation!==infoGeneration)return;showPrinterInfo(r);}catch(error){if(generation===infoGeneration)showPrinterInfo({ok:false,error:error.message});}}
  function showPrinterInfo(r){q('Status').textContent=r.ok?`${r.status} · ${r.jobs} queued`:r.error;for(const id of ['Driver','Port','Location','Comment'])q(id).textContent=r[id.toLowerCase()]||'—';}
  async function printers(force=false){
    if(busy||printerRefreshing)return;
    const c=getConnection();let selected=q('Printer').value||(c.type==='printer'?(c.printer||settings.printer||''):'__current');
    if(c.type==='printer'&&!selected&&window.zebra.getSettings){try{const saved=await window.zebra.getSettings();selected=saved?.printer||'';if(selected)settings.printer=selected;}catch(error){console.warn('Could not restore remembered printer:',error);}}
    const outer=el('printerSelect');
    let names=printerListCache||Array.from(outer?.options||[],option=>option.value).filter(Boolean);
    const populate=()=>{if(c.type==='printer'){if(!selected)selected=names[0]||'';if(selected&&!names.includes(selected))names=[selected,...names];}printerListCache=names.slice();q('Printer').replaceChildren(...names.map(name=>{const option=document.createElement('option');option.textContent=option.value=name;return option;}));if(c.type!=='printer'){const option=document.createElement('option');option.value='__current';option.textContent=c.type.toUpperCase()+': '+(c.ip||c.usb||'');q('Printer').prepend(option);}else{const option=document.createElement('option');option.value='__ip';option.textContent='ZPL over LAN (IP)'+(settings.ip?': '+settings.ip:'');q('Printer').append(option);}q('Printer').value=selected;syncIpRow();printerReady=isIpSelected()?!!q('Ip').value.trim():!!q('Printer').value;printerLoading=false;printerControls();};
    populate();selectedMedia();void printerInfo(false);message(printerReady?'':'Select a printer before printing.',!printerReady);
    if(getConnection().type==='ip'||isIpSelected())await resolveDriverPrinterForIp();
    else printerControls();
    if(!force&&names.length)return;
    printerRefreshing=true;q('Refresh').disabled=true;
    try{const discovered=await window.zebra.listPrinters();selected=q('Printer').value||selected;names=discovered||[];printerListCache=names.slice();populate();selectedMedia();if(!printerReady)message('Selected printer is unavailable. Select a printer.',true);else if(window.zebra.printerInfo)void printerInfo(true);if(getConnection().type==='ip'||isIpSelected())await resolveDriverPrinterForIp();else printerControls();}
    catch(error){message(error.message||String(error),true);}
    finally{printerRefreshing=false;printerControls();}
  }
  function dataInputs(){entered={};q('Data').replaceChildren();q('SerialField').replaceChildren();let initial={...(source.values||{})};try{initial=window.DataSourceEngine.resolve(source,initial,{recordIndex:0,index:0});}catch(_){}for(const name of fields){const label=document.createElement('label');label.textContent=source.data_entry_form?.fields?.find(field=>field.source===name)?.prompt||source.field_meta?.[name]?.label||name.replace(/[_\-.]+/g,' ').trim().replace(/\b\w/g,c=>c.toUpperCase())||'Field';const input=document.createElement('input');input.dataset.printField=name;input.value=initial[name]??'';entered[name]={text:input.value,stored:initial['$qlabel.stored']?.[name]};label.append(input);q('Data').append(label);const option=document.createElement('option');option.value=option.textContent=name;q('SerialField').append(option);}if(!fields.length)q('Data').textContent='This label has no variable data fields.';}
  // A record or a serial number can decide what is printed (Print when) without being printed itself.
  function usesRecords(){const printed=window.PageDesignOptions?.forPrint(source)||source;return window.DataSourceEngine.usesDatabaseRecords(window.ObjectPropertyValues?.withConditionSources(printed)||printed);}
  function hasSourceSerial(){return !!source&&window.DataSourceEngine.hasSerialization(window.ObjectPropertyValues?.withConditionSources(source)||source);}
  function updateInputs(){const sourceSerial=hasSourceSerial(),copiesLabel=q('Copies').closest('label'),serialBox=q('SerialFields').parentElement;copiesLabel.firstChild.textContent=sourceSerial?'Copies per serial number:':'Copies:';q('SerialCount').closest('label').firstChild.textContent=sourceSerial?'Serial numbers:':'Number of serialized labels';q('SerialEnabled').closest('label').hidden=sourceSerial;serialBox.querySelector('legend').hidden=sourceSerial;if(sourceSerial){q('SerialEnabled').checked=true;q('SerialFields').append(copiesLabel);}else if(copiesLabel.parentElement===q('SerialFields'))serialBox.parentElement.insertBefore(copiesLabel,serialBox);q('SerialEnabled').disabled=!q('AllowSerial').checked||(!fields.length&&!sourceSerial);for(const id of ['SerialField','SerialStart','SerialStep'])q(id).closest('label').hidden=sourceSerial;q('SerialFields').hidden=!sourceSerial&&(!q('SerialEnabled').checked||!q('AllowSerial').checked);q('Values').hidden=!q('DataEntry').checked;q('RangeLabel').hidden=!q('UseRecords').checked;q('RecordInfo').textContent=csvRows.length?`${csvRows.length} database records available.${usesRecords()?'':' No database fields are bound to this design. Printing records will repeat the same design.'}`:'No database records loaded.';}
  function rowsSelected(cooperative=false){if(!q('UseRecords').checked)return null;if(!csvRows.length)throw Error('Connect a data file before enabling database records.');const range=q('Range').value.trim()||'1';let indexes=[];if(/^all$/i.test(range))indexes=null;else{for(const piece of range.split(',')){const m=piece.trim().match(/^(\d+)(?:-(\d+))?$/);if(!m)throw Error('Use record numbers such as 1-5,8.');const first=Number(m[1]),last=Number(m[2]||m[1]);if(first<1||last<first||last>csvRows.length)throw Error('Record range is outside the database.');for(let i=first-1;i<last;i++)indexes.push(i);}indexes=[...new Set(indexes)];}const names=Object.keys(mappings),length=indexes?indexes.length:csvRows.length;
    function project(index){
      const i=indexes?indexes[index]:index,record=csvRows.read?csvRows.read(i):csvRows[i];
      const row={},stored={},forms=record['$qlabel.stored'];
      for(const name of names){
        row[name]=record[mappings[name]]??'';
        if(forms&&Object.hasOwn(forms,mappings[name]))stored[name]=forms[mappings[name]];
      }
      if(Object.keys(stored).length)row['$qlabel.stored']=stored;
      return row;
    }
    if(cooperative&&length>512)q('Stop').hidden=false;
    if(!cooperative||length<=512)return Array.from({length},(_,i)=>project(i));
    return (async()=>{
      const rows=[];
      let last=performance.now();
      for(let i=0;i<length;i++){
        rows.push(project(i));
        if(i%128===0&&performance.now()-last>8){
          await new Promise(resolve=>setTimeout(resolve,0));last=performance.now();
          if(stopRequested)throw Error('Cancelled before sending.');
        }
      }
      return rows;
    })();
  }
  function printPreviewElements(template,data){
    return (template.elements||[]).map(el=>el.type==='text'&&!window.ObjectData.resolve(el,data).trim()?{...el,text:'Text'}:el);
  }
  // The bitmap of a barcode that prints its own characters is made for the editor (3 pixels per point). At 600 dpi that
  // enlarges the characters into steps, so for the print the symbol is drawn again at the printer's resolution. Bars and
  // modules are the same; the result is used only when it has the size of the editor bitmap (within 2.5%).
  async function hiResBarcodes(template){
    const dpi=Number(template.dpi)||203;
    for(const el of template.elements||[]){
      const spec=el.barcode_spec;if(!spec||el.font_family||spec.show_text===false||Array.isArray(el.dataSourceRefs)||el.enabled===false)continue;
      const xMm=Number(spec.effective_x_mm)||Number(spec.x_mm);if(!(xMm>0))continue;
      const scale=Math.min(16,Math.ceil(dpi/25.4*xMm));if(scale<=3)continue;
      const mode=el.data_transform||'none',original=String(spec.text??''),value=(el.data_prefix||'')+(mode==='trim'?original.trim():mode==='upper'?original.toUpperCase():mode==='lower'?original.toLowerCase():original)+(el.data_suffix||'');
      try{
        const encoded=await window.zebra.barcodeEncode({...spec,text:String(value).trim()||String(el.sourceTextSnapshot||''),raster_scale:scale});
        if(!encoded?.ok)continue;
        const near=(a,b)=>Math.abs(a-b)<=Math.max(1,Math.abs(b)*.025);
        if(!near(encoded.physical_width_mm,Number(el.width_mm))||!near(encoded.physical_height_mm,Number(el.height_mm)))continue;
        Object.assign(el,{bitmap_width:encoded.bitmap_width,bitmap_height:encoded.bitmap_height,bitmap_hex:encoded.bitmap_hex});
      }catch(error){console.warn('Barcode kept at editor resolution:',error);}
    }
  }
  async function graphicTemplate(template,data,methods,enabledIndices){
    if(!Object.values(methods||{}).some(v=>v==='graphic'))return template;
    await hiResBarcodes(template);
    await ensureQR(qrValuesOf(template,data),null,dmValuesOf(template,data));
    const preview={...template,elements:printPreviewElements(template,data)};
    const layout=window.PrintGeometry.paperLayout(preview);
    const fullSheet=layout.cells<=1;
    // Objects that run past one label in a multi-column layout are clipped to that label when printed (the editor allows overflow), so this no longer blocks printing.
    // Rasterize the authored paper viewport at printer DPI without adding
    // margins or scaling. Explicit page margins are already in the artwork.
    const boxes=fullSheet&&window.LabelPreview.computeBoxes?window.LabelPreview.computeBoxes(preview,data):[];
    const printContentBounds=fullSheet?window.PrintGeometry.printContentBounds(preview,boxes,enabledIndices):null;
    const canvas=await window.LabelPreview.rasterizeDesignSheetCanvas(preview,data,enabledIndices,qrCache,{mode:'print',paperPage:fullSheet,designSheet:fullSheet,printContentBounds});
    const graphic=window.LabelPreview.canvasToGraphicBytes(canvas);
    const image=window.PrintGeometry.sheetImageElement(layout,graphic);
    const sheet=window.PrintGeometry.fitSheetToMeasuredMedia(template,image);
    // The label is sent as one picture, but RFID encoder objects have no artwork: keep them so the tag is still written.
    const enabledSet=Array.isArray(enabledIndices)?new Set(enabledIndices):null;
    const encoders=(template.elements||[]).filter((el,i)=>el.type==='rfid'&&(enabledSet?enabledSet.has(i):el.enabled!==false));
    return encoders.length?{...sheet,elements:[...(sheet.elements||[]),...encoders]}:sheet;
  }
  window.rasterizePrintGraphic=graphicTemplate;
  async function payload(test=false,{forPdf=false,forPreview=false}={}){
    if(!forPdf&&!forPreview&&(printerLoading||mediaReading||!printerReady||!q('Printer').value))throw Error('Wait for the saved printer to finish loading, or select a printer.');
    if(!q('Copies').checkValidity()||!Number.isSafeInteger(Number(q('Copies').value)))throw Error('Copies must be a positive whole number.');
    const options=prefs();if(source.elements.some(e=>e.font_family||e.stroke_color||e.fill_color)){options.methods.text='graphic';options.methods.line='graphic';options.methods.box='graphic';}for(const k of ['text','barcode'])if(options.methods[k]==='auto')options.methods[k]='graphic';const data={...source.values};if(q('DataEntry').checked)for(const input of q('Data').querySelectorAll('[data-print-field]')){const name=input.dataset.printField,cell=entered[name];data[name]=input.value;if(typeof cell?.stored==='string'&&cell.text===input.value)(data['$qlabel.stored']||={})[name]=cell.stored;}
    const rows=await rowsSelected(!test),template=window.DatabaseImport.printTemplate(window.PageDesignOptions?.forPrint(source)||window.DatabaseImport.connections?.storage?.clone(source)||JSON.parse(JSON.stringify(source)),!!rows);
    const job={file:current?.file||'',now:Date.now(),template,data,rows:test?(rows?.slice(0,1)||null):rows,copies:test?1:options.copies,connection:connection(),enabledIndices:template.elements.map((e,i)=>e.enabled===false?-1:i).filter(i=>i>=0),offsetX:options.offsetX,offsetY:options.offsetY,darkness:jobDarkness,speed:jobSpeed,performance:test?{...options.performance,variableData:false}:options.performance,cancelJobs:!test&&q('CancelJobs').checked,toFile:test?false:q('File').checked,serialization:{enabled:!test&&(hasSourceSerial()||q('SerialEnabled').checked&&q('AllowSerial').checked),field:hasSourceSerial()?'':q('SerialField').value,count:test?1:q('SerialCount').value,start:q('SerialStart').value,step:q('SerialStep').value}};
    if(stopRequested)throw Error('Cancelled before sending.');
    if(job.serialization.enabled&&(!Number.isSafeInteger(Number(job.serialization.count))||Number(job.serialization.count)<1))throw Error('Serial numbers must be a positive whole number.');
    if(!forPdf&&!forPreview&&large(job)&&window.zebra.onPrintPart){
      job.reportProgress=true;
      if(Object.values(options.methods).includes('graphic'))job.graphicMethods=options.methods;
      return job;
    }
    if(forPreview){job.previewMethods=options.methods;job.previewOnly=true;}
    if(!forPreview&&!(forPdf&&large(job)&&window.zebra.printPages)&&Object.values(options.methods).some(v=>v==='graphic')){
      const prepared=await window.zebra.preparePrintJob(job);if(!prepared.ok)throw Error(prepared.error);
      job.preflight=prepared.preflight;
      if(prepared.printerProfile){settings.printerProfiles={...settings.printerProfiles,[mediaKey()]:prepared.printerProfile};mediaInfo(prepared.printerProfile,'Updated from printer.');}
      const unique=new Map();for(const row of prepared.dataList)unique.set(JSON.stringify(Object.keys(row).sort().map(k=>[k,row[k]])),row);
      // Only the image and barcode elements may be edited during rasterization.
      // Keep the source rows read-only and let the dialog repaint between expensive records.
      job.recordTemplates=[];
      let lastYield=performance.now();
      for(const row of unique.values()){
        const design={...prepared.template,elements:JSON.parse(JSON.stringify(prepared.template.elements))};
        job.recordTemplates.push({data:row,template:await graphicTemplate(design,row,options.methods,job.enabledIndices)});
        if(performance.now()-lastYield>12){await new Promise(resolve=>setTimeout(resolve,0));lastYield=performance.now();}
      }
    }
    return job;
  }
  function large(job){
    return (job.rows?.length??1)*job.copies*(job.serialization?.enabled?Number(job.serialization.count):1)>256;
  }
  let stopRequested=false;
  q('Stop').onclick=()=>{stopRequested=true;q('Stop').disabled=true;message('Cancelling…');};
  window.zebra?.onPrintPart?.(async part=>{
    if(stopRequested&&busy)return {canceled:true};
    if(part.sending&&part.preflight?.length&&!(await confirmPreflight(part)))return {canceled:true};
    if(busy){
      q('Stop').hidden=!!part.sending;
      if(part.sending)message('Sending '+part.total+' page(s)…');
      else message('Preparing pages '+(part.start+1)+'–'+(part.start+part.count)+' of '+part.total+'…');
    }
    const output={ok:true};
    let last=performance.now();
    if(part.vector){
      output.svgPages=[];
      for(let i=0;i<part.count;i++){
        const page=await buildPreviewPage(part.job,i,(w,h)=>({width:w+'mm',height:h+'mm'}),false,part.driver);
        if(i&&(Math.abs(output.width_mm-page.w)>.01||Math.abs(output.height_mm-page.h)>.01))throw Error('Pages have different sizes.');
        output.width_mm=page.w;output.height_mm=page.h;output.svgPages.push(page.svg);
        if(performance.now()-last>8){await new Promise(resolve=>setTimeout(resolve,0));last=performance.now();}
        if(stopRequested&&busy)return {canceled:true};
      }
    }else if(part.methods){
      output.templates=[];
      const unique=new Map();
      for(const row of part.dataList)unique.set(JSON.stringify(Object.keys(row).sort().map(k=>[k,row[k]])),row);
      // Overlap SVG decoding for small pages, while retaining the exact order.
      const rows=[...unique.values()],t=part.template;
      const area=(t.page?.width_mm||t.width_mm)*(t.page?.height_mm||t.height_mm)*Math.pow((t.dpi||203)/25.4,2);
      const width=area<300000?4:area<900000?2:1;
      for(let i=0;i<rows.length;i+=width){
        const ready=await Promise.all(rows.slice(i,i+width).map(async row=>{
          const design={...t,elements:JSON.parse(JSON.stringify(t.elements))};
          return {data:row,template:await graphicTemplate(design,row,part.methods,part.enabledIndices)};
        }));
        output.templates.push(...ready);
        if(performance.now()-last>8){await new Promise(resolve=>setTimeout(resolve,0));last=performance.now();}
        if(stopRequested&&busy)return {canceled:true};
      }
    }
    return output;
  });
  function lock(value){busy=value;stopRequested=false;q('Stop').hidden=true;q('Stop').disabled=false;for(const b of d.querySelectorAll('footer button'))b.disabled=value;q('X').disabled=value;printerControls();}
  // A value of the database that nobody changed is not saved: as a text in the label it would stand in for the record in a later print.
  function savedValues(values,data){const result={...values,...data};for(const name of Object.keys(window.DatabaseImport.connections.printFields(source)))if(entered[name]&&entered[name].text===data[name])delete result[name];return result;}
  async function confirmPreflight(job,prepared){
    const issues=job.preflight?.length?job.preflight:prepared?.preflight;
    if(!issues?.length||!window.ObjectOverflowWarning)return true;
    const accepted=await window.ObjectOverflowWarning.confirmObjectsPastPaper('Print',window,issues);
    if(!accepted)message('Print cancelled.');
    return accepted;
  }
  async function print(test=false){if(busy)return;if(!test&&window.ObjectOverflowWarning&&!(await window.ObjectOverflowWarning.confirmObjectsPastPaper('Print')))return;lock(true);message(test?'Preparing test print…':'Preparing print…');try{const job=await payload(test);if(!job.reportProgress){const prepared=await window.zebra.preparePrintJob(job);if(!prepared.ok)throw Error(prepared.error);if(!await confirmPreflight(job,prepared))return;}if(q('WarnFonts').checked&&job.template.elements.some(e=>e.type==='text'&&/[^\x00-\x7f]/.test(fillPh(e.text,job.data))))throw Error('This text needs Graphic Output for characters outside the printer font. Select Graphic Output under Object Print Method.');if(!job.reportProgress)message('Sending to printer…');const result=await window.zebra.print(job);if(result.canceled){message(result.reason==='not-zpl'||result.reason==='stopped'?result.error:'File save cancelled.');return;}if(!result.ok)throw Error(result.error);window.SourcePreview?.invalidate();document.dispatchEvent(new Event('source-inputs-ready'));if(!test&&q('Save').checked&&editing){editing.values=savedValues(editing.values,job.data);delete editing.values['$qlabel.stored'];Object.assign(editing,prefs().printOptions);renderEditorValues();touchEditor();await persistEditor();}await savePrefs();if(job.connection.type==='printer'){el('printerSelect').value=job.connection.printer;settings.printer=job.connection.printer;await window.zebra.saveSettings({printer:job.connection.printer});updateConnSummary();}else if(job.connection.type==='ip'&&job.connection.ip){if(el('ipInput'))el('ipInput').value=job.connection.ip;if(el('connType'))el('connType').value='ip';settings.ip=job.connection.ip;settings.connType='ip';await window.zebra.saveSettings({ip:job.connection.ip,connType:'ip'});updateConnSummary?.();}await recordHistory(job,result.count);message(result.toFile?'Saved '+result.count+' page(s) to '+result.path:test?`Test print sent: ${result.count} page.`:`Sent ${result.count} page(s), ${result.labels} label(s) to the printer.`);if(!test&&!q('Repeat').checked)d.close();}catch(e){message(e.message||String(e),true);}finally{lock(false);}}
  function auxDialog(title,html){aux.innerHTML=`<header><strong></strong><button id="paX">×</button></header><main>${html}</main><footer><button id="paDone">Done</button></footer>`;aux.querySelector('strong').textContent=title;aux.querySelector('#paX').onclick=aux.querySelector('#paDone').onclick=()=>aux.close();if(title==='Document Properties'&&window.PaperPreview)window.PaperPreview.attach(aux,aux.querySelector('main'),()=>source,true);aux.showModal();}
  async function printThroughDriver(){
    if(busy)return;
    if(window.ObjectOverflowWarning&&!(await window.ObjectOverflowWarning.confirmObjectsPastPaper('Print')))return;
    let driverQueue;
    try{
      driverQueue=usesExplicitWindowsQueueForDriver()
        ?resolvedDriverQueue()
        :await promptDriverPrinter();
    }catch(error){
      if(error?.canceled){message('');return;}
      message(error.message||String(error),true);return;
    }
    if(!driverQueue){message('Select a Windows printer.',true);return;}
    lock(true);message('Preparing the driver print job…');
    try{
      const job=await payload(false,{forPdf:true});
      if(job.serialization.enabled)throw Error('Print serialized jobs with the ZPL button: driver printing does not record the last serial number');
      if(job.toFile)throw Error('Print to file works with the ZPL button only');
      let sent;
      if(large(job)&&window.zebra.printPages){
        sent=await window.zebra.printPages({job,deviceName:driverQueue,driver:true});
      }else{
      const result=await window.zebra.preparePrintJob(job);if(!result.ok)throw Error(result.error);
      if(!await confirmPreflight(job,result))return;
      const full={...result,enabledIndices:job.enabledIndices,offsetX:job.offsetX,offsetY:job.offsetY,calibration:null},svgPages=[];let size=null;
      for(let index=0;index<full.count;index++){
        const built=await buildPreviewPage(full,index,(w,h)=>({width:w+'mm',height:h+'mm'}),false,true);
        if(size&&(Math.abs(size.w-built.w)>.01||Math.abs(size.h-built.h)>.01))throw Error('Pages have different sizes; print them separately.');
        size={w:built.w,h:built.h};svgPages.push(built.svg);
      }
      sent=await window.zebra.printDriver({deviceName:driverQueue,svgPages,width_mm:size.w,height_mm:size.h});
      }
      if(!sent?.ok)throw Error(sent?.error||'The printer driver did not accept the job.');
      await savePrefs();
      if(job.connection.type==='printer')await rememberDriverPrinterQueue(job.connection.printer);
      else await rememberDriverPrinterQueue(driverQueue);
      await recordHistory(job,sent.count);message('Sent to the driver: '+sent.count+' page(s)');
      if(!q('Repeat').checked)d.close();
    }catch(e){message(e.message||String(e),true);}finally{lock(false);}
  }
  q('DriverPrint').onclick=printThroughDriver;
  q('Database').onclick=()=>window.DatabaseSetupUI.open({onComplete:()=>{source=window.DatabaseImport?.connections?.storage?.clone(editing)??JSON.parse(JSON.stringify(editing));fields=printFieldNames(source);csvRows=window.DatabaseImport.connections.effectiveRows(source,{lazy:true});mappings={...window.DatabaseImport.connections.printFields(source)};dataInputs();q('UseRecords').checked=false;q('Range').value='1';updateInputs();}});
  q('Properties').onclick=async()=>{const r=await window.zebra.printerProperties({name:connection().printer});if(!r.ok)message(r.error,true);};
  q('Document').onclick=()=>{auxDialog('Document Properties','<p id="paSize"></p><label>Darkness (0–30)<input id="paDark" type="number" min="0" max="30" placeholder="Printer default"></label><label>Speed (1–6 ips)<input id="paSpeed" type="number" min="1" max="6" placeholder="Printer default"></label><label>Media<select id="paMedia"><option value="Y">Gap / die-cut</option><option value="N">Continuous</option><option value="M">Black mark</option></select></label><label>Thermal print method (ZPL)<select id="paThermal"><option value="">Printer default</option><option value="D">Direct Thermal</option><option value="T">Thermal Transfer</option></select></label><label><input id="paDots" type="checkbox"> Snap to printer dots</label><label>Print mode<select id="paMode"><option value="T">Tear-off</option><option value="P">Peel-off</option><option value="C">Cutter</option></select></label><label><input id="paInvert" type="checkbox">Rotate 180°</label><label><input id="paMirror" type="checkbox">Mirror</label><label><input id="paNegative" type="checkbox">Negative</label><button id="paDriver">Windows driver preferences…</button>');const a=id=>aux.querySelector('#pa'+id);a('Size').textContent=`Label: ${source.width_mm} × ${source.height_mm} mm · ${source.dpi} dpi. Paper layout is configured in Page Setup.`;a('Dark').value=jobDarkness;a('Speed').value=jobSpeed;a('Media').value=source.media_tracking||'Y';a('Thermal').value=source.thermal_method||'';a('Dots').checked=source.snap_printer_dots===true;a('Mode').value=source.print_mode||'T';a('Invert').checked=source.print_orientation==='inverted';a('Mirror').checked=!!source.mirror;a('Negative').checked=!!source.negative;a('Driver').disabled=connection().type!=='printer';a('Driver').onclick=async()=>{const r=await window.zebra.printerProperties({name:connection().printer,preferences:true});if(!r.ok)message(r.error,true);};aux.querySelector('#paDone').onclick=()=>{if(!a('Dark').checkValidity()||!a('Speed').checkValidity()){a('Dark').reportValidity();a('Speed').reportValidity();return;}jobDarkness=a('Dark').value;jobSpeed=a('Speed').value;source.media_tracking=a('Media').value;source.thermal_method=a('Thermal').value;source.snap_printer_dots=a('Dots').checked;source.print_mode=a('Mode').value;source.print_orientation=a('Invert').checked?'inverted':'normal';source.mirror=a('Mirror').checked;source.negative=a('Negative').checked;aux.close();};};
  q('FlushNow').onclick=async()=>{message('Flushing ZebraBar printer cache…');const r=await window.zebra.printerCache({connection:connection(),action:'flush'});message(r.ok?'ZebraBar cache flushed.':r.error,!r.ok);};
  q('Manage').onclick=async()=>{const r=await window.zebra.printerCache({connection:connection(),action:'list'});if(!r.ok){message(r.error,true);return;}auxDialog('Manage Printer Cache','<table><thead><tr><th>Select</th><th>File</th><th>Type</th><th>Bytes</th></tr></thead><tbody></tbody></table><p id="paEmpty"></p><button id="paDelete">Delete selected</button>');aux.querySelector('#paDelete').onclick=async()=>{const names=Array.from(aux.querySelectorAll('tbody input:checked'),input=>input.value);if(!names.length)return;const result=await window.zebra.printerCache({connection:connection(),action:'delete',names});if(!result.ok){message(result.error,true);return;}aux.close();q('Manage').click();};const tbody=aux.querySelector('tbody');for(const entry of r.entries){const row=document.createElement('tr');const selectCell=document.createElement('td'),check=document.createElement('input');check.type='checkbox';check.value=entry.name;selectCell.append(check);row.append(selectCell);for(const key of ['name','type','bytes']){const cell=document.createElement('td');cell.textContent=entry[key];row.append(cell);}tbody.append(row);}aux.querySelector('#paEmpty').textContent=r.entries.length?'Assets tracked in this Q-Label session.':'No printer assets cached in this session.';};
  q('Calibration').onclick=()=>window.openPrintCalibration({connection:connection(),template:source});
  q('Help').onclick=()=>auxDialog('Print Help','<p><b>Print:</b> sends the selected records and copies. <b>Test Print:</b> sends one page using the first record. Each page includes the layout set in Page Setup.</p><p><b>Print to file:</b> saves complete ZPL without sending it to a printer.</p><p><b>Preview:</b> reviews paper size, layout, records, rotation and offsets before printing.</p><p><b>Repeat data entry:</b> keeps this dialog open for the next manually confirmed job.</p><p><b>Cancel queued jobs:</b> removes the selected Windows printer’s queued jobs and cancels its buffered ZPL jobs when Print is pressed.</p><p>Printer Properties opens the Windows driver dialog. Document Properties configures the RAW print job and also provides access to Windows driver preferences. Q-Label sends RAW ZPL; the document’s dimensions, media, speed and darkness control its print output.</p>');
  q('Printer').onchange=async()=>{
    stopStatus();
    const selected=q('Printer').value;
    ++mediaGeneration;mediaReading=false;syncIpRow();printerReady=isIpSelected()?!!q('Ip').value.trim():!!selected;printerLoading=false;
    selectedMedia();printerControls();void printerInfo(false);
    if(selected&&selected!=='__current'&&selected!=='__ip'){
      settings.printer=selected;
      if(el('printerSelect')){const outer=el('printerSelect');if(![...outer.options].some(option=>option.value===selected)){const option=document.createElement('option');option.value=option.textContent=selected;outer.append(option);}outer.value=selected;updateConnSummary?.();}
      try{const saved=await window.zebra.saveSettings({printer:selected});if(saved?.error&&q('Printer').value===selected)message(saved.error,true);}catch(error){if(q('Printer').value===selected)message(error.message,true);}
    }
    if(!selected||selected==='__current'||selected==='__ip')message(isIpSelected()&&!q('Ip').value.trim()?'Enter the printer IP address before printing.':'',isIpSelected()&&!q('Ip').value.trim());
  };
  q('Ip').oninput=()=>{
    stopStatus();
    if(!isIpSelected())return;
    const ip=q('Ip').value.trim();
    if(el('ipInput'))el('ipInput').value=ip;
    settings.ip=ip;
    const opt=q('Printer').selectedOptions[0];
    if(opt){if(opt.value==='__current')opt.textContent='IP: '+(ip||'—');else if(opt.value==='__ip')opt.textContent='ZPL over LAN (IP)'+(ip?': '+ip:'');}
    printerReady=!!ip;printerControls();void resolveDriverPrinterForIp();q('Port').textContent=ip||'—';updateConnSummary?.();
    message(ip?'':'Enter the printer IP address before printing.',!ip);
  };
  q('Ip').onchange=async()=>{
    if(!isIpSelected())return;
    const ip=q('Ip').value.trim();
    if(el('ipInput'))el('ipInput').value=ip;
    if(el('connType'))el('connType').value='ip';
    settings.ip=ip;settings.connType='ip';updateConnSummary?.();
    selectedMedia();void printerInfo(false);
    if(ip)try{await window.zebra.saveSettings({ip,connType:'ip'});}catch(error){message(error.message,true);}
  };q('Refresh').onclick=()=>printers(true);for(const id of ['SerialEnabled','AllowSerial','DataEntry','UseRecords'])q(id).onchange=updateInputs;
  d.querySelectorAll('[name=pdScope]').forEach(input=>input.onchange=()=>applyPrefs(input.value==='document'?source.print_settings:settings.printDialogDefaults));
  q('Test').onclick=()=>print(true);q('Form').onsubmit=e=>{e.preventDefault();print();};
  // Enter prints from any field in the dialog; another focused button (Cancel, Preview...) keeps its own Enter. A held Enter prints once.
  d.addEventListener('keydown',e=>{
    if(e.key!=='Enter'||e.isComposing||e.shiftKey||e.ctrlKey||e.altKey||e.metaKey)return;
    const target=e.target;
    if(target?.closest?.('button,textarea,summary,a')&&target.id!=='pdPrint')return;
    e.preventDefault();e.stopPropagation();
    if(e.repeat||!d.open||busy)return;
    if(!q('Print').disabled)q('Form').requestSubmit(q('Print'));
  });
  (()=>{const style=document.createElement('style');style.textContent='#printDialog #pdPrint{display:inline-flex;align-items:center;justify-content:center;gap:7px;white-space:nowrap}#printDialog #pdPrint>svg{flex:none;width:16px;height:16px;fill:none;stroke:#fff!important;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}#printDialog #pdPrint .pd-enter-key{flex:none;display:inline-grid;place-items:center;margin-left:6px;padding:2px 5px;border:1px solid rgba(255,255,255,.7);border-radius:5px;background:rgba(255,255,255,.18);line-height:0}#printDialog #pdPrint .pd-enter-key svg{width:14px;height:14px;fill:none;stroke:#fff;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}';document.head.append(style);})();q('X').onclick=async()=>{if(busy)return;try{await savePrefs();}catch(error){console.warn('Could not save Print dialog preferences while closing:',error);}finally{d.close();}};q('Cancel').onclick=()=>{if(!busy)d.close();};d.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  // The preview and the PDF show the sheet exactly as it is designed. Printer offsets and calibration move the ink on the
  // stock at print time (for example a 1.2 mm feed offset); drawing them here shifted the artwork and cut off its right and
  // bottom edges, so the page no longer matched the paper in the editor. Only an active photo alignment is drawn, and
  // only in the on-screen preview, because that preview is labelled as the expected output.
  // An object that Print when hides for a record is switched off in the template of that record, so it is not in the list of objects to draw either.
  async function buildPreviewPage(job,index,sizeFor,showStockGuides=false,applyPrinterAdjustments=false){
    if(job.pageJob){
      if(index<job.pageStart||index>=job.pageStart+job.dataList.length){
        const result=await window.zebra.preparePrintJob({...job.pageJob,pageRange:{start:Math.floor(index/32)*32,length:32}});
        if(!result.ok)throw Error(result.error);
        Object.assign(job,{preflight:result.preflight,dataList:result.dataList,previewTemplates:result.previewTemplates,previewIndexes:result.previewIndexes,pageStart:result.pageStart,pageGraphics:new Map()});
      }
      index-=job.pageStart;
    }
    let template=job.previewTemplates?.[job.previewIndexes?.[index]]||job.template;const data=job.dataList[index],shown=job.enabledIndices?.filter(i=>template.elements[i]?.enabled!==false);let sheetMode=false,indices=shown;if(job.previewMethods&&Object.values(job.previewMethods).some(v=>v==='graphic')){sheetMode=true;let pending=job.pageGraphics.get(index);if(!pending){pending=graphicTemplate({...template,elements:JSON.parse(JSON.stringify(template.elements))},data,job.previewMethods,shown);job.pageGraphics.set(index,pending);if(job.pageGraphics.size>10)job.pageGraphics.delete(job.pageGraphics.keys().next().value);}template=await pending;indices=job.enabledIndices;}const page=template.page?.enabled?template.page:null;await ensureQR(qrValuesOf(template,data),null,dmValuesOf(template,data));const w=page?.width_mm||template.width_mm,h=page?.height_mm||template.height_mm;let body='';const previewTemplate={...template,background:template.print_background?template.background:null};const cells=page?(page.rows||1)*(page.columns||1):1;if(cells<=1){body=window.LabelPreview.renderPreviewSVG(previewTemplate,data,indices,qrCache,{paperPage:true,designSheet:true,noLabelClip:!!(sheetMode&&showStockGuides)}).replace('<svg ',`<svg x="0" y="0" width="${w}" height="${h}" `);}else{for(let cell=0;cell<cells;cell++){let row=template.print_order==='columns'?cell%(page?.rows||1):Math.floor(cell/(page?.columns||1)),col=template.print_order==='columns'?Math.floor(cell/(page?.rows||1)):cell%(page?.columns||1);if(String(template.print_corner).startsWith('bottom'))row=(page?.rows||1)-1-row;if(String(template.print_corner).endsWith('right'))col=(page?.columns||1)-1-col;const x=(page?.left_mm||0)+col*(template.width_mm+(page?.gap_x_mm||0)),y=(page?.top_mm||0)+row*(template.height_mm+(page?.gap_y_mm||0));body+=window.LabelPreview.renderPreviewSVG(previewTemplate,data,job.enabledIndices,qrCache,{mode:'print'}).replace('<svg ',`<svg x="${x}" y="${y}" width="${template.width_mm}" height="${template.height_mm}" `);}}
    const rotation=template.print_orientation==='inverted'?`translate(${w},${h}) rotate(180)`:'',mirror=template.mirror?`translate(${w},0) scale(-1,1)`:'';const size=sizeFor(w,h);return {svg:`<svg viewBox="0 0 ${w} ${h}" width="${size.width}" height="${size.height}" xmlns="http://www.w3.org/2000/svg"><rect width="${w}" height="${h}" fill="${showStockGuides&&page&&template.stock?.type==='die-cut'?'#8b95a5':'white'}"/><g transform="${rotation} ${mirror}" style="${template.negative?'filter:invert(1)':''}"><g transform="translate(${applyPrinterAdjustments?job.offsetX||0:0} ${applyPrinterAdjustments?job.offsetY||0:0}) scale(${applyPrinterAdjustments?(job.calibration?.scaleX||100)/100:1} ${applyPrinterAdjustments?(job.calibration?.scaleY||100)/100:1})">${body}</g></g>${showStockGuides?(window.StockGuides?.printPreview(template)||''):''}</svg>`,w,h,template};
  }
  let previewRenderGeneration=0;async function renderPreview(){if(!previewJob)return;try{const generation=++previewRenderGeneration,job=previewJob,index=pageIndex;const {svg,w,h,template}=await buildPreviewPage(job,index,(w,h)=>{const width=Math.min(p('Sheet').clientWidth-50,(p('Sheet').clientHeight-45)*w/h)*zoom;return {width,height:width*h/w};},true,!!job.registration);if(generation!==previewRenderGeneration||job!==previewJob||!preview.open)return;p('Sheet').innerHTML=svg;p('Page').value=pageIndex+1;p('Count').textContent=' of '+previewJob.count;p('Pages').hidden=previewJob.count<2;p('Zoom').textContent=Math.round(zoom*100)+'%';p('Info').textContent=`${mmToUnit(w,unit,template.dpi)} × ${mmToUnit(h,unit,template.dpi)} ${unit} · ${template.dpi} dpi · ${previewJob.labels} labels`;p('First').disabled=p('Prev').disabled=pageIndex===0;p('Next').disabled=p('Last').disabled=pageIndex===previewJob.count-1;
    if(job.preflight?.length){
      p('Info').textContent+=' · '+job.preflight[0];
      p('Info').title=job.preflight.join('\n');
    }else p('Info').title='';
    if(previewJob.registration)p('Info').textContent+=` · Expected output with photo alignment (estimate ±${mmToUnit(previewJob.registration.uncertainty_mm,unit,template.dpi)} ${unit}; physical print not yet verified)`;
    }catch(error){p('Sheet').textContent=error.message;}
  }
  q('Preview').onclick=async()=>{try{lock(true);message('Preparing preview…');const job=await payload(false,{forPreview:true});
    const paged=large(job);
    const result=await window.zebra.preparePrintJob(paged?{...job,pageRange:{start:0,length:32}}:job);
    if(!result.ok)throw Error(result.error);
    q('Stop').hidden=true;previewJob={...result,...(paged?{pageJob:job,count:result.totalPages,labels:result.totalPages*(result.labels/result.count)}:{}),enabledIndices:job.enabledIndices,previewMethods:job.previewMethods,pageGraphics:new Map()};pageIndex=0;zoom=1;preview.showModal();await renderPreview();message('Preview ready.');}catch(e){message(e.message,true);}finally{lock(false);}};
  p('Close').onclick=()=>{previewRenderGeneration++;preview.close();};p('Print').onclick=()=>{preview.close();tab('Print');};p('First').onclick=()=>{pageIndex=0;renderPreview();};p('Prev').onclick=()=>{pageIndex=Math.max(0,pageIndex-1);renderPreview();};p('Next').onclick=()=>{pageIndex=Math.min(previewJob.count-1,pageIndex+1);renderPreview();};p('Last').onclick=()=>{pageIndex=previewJob.count-1;renderPreview();};p('Page').onchange=()=>{pageIndex=Math.max(0,Math.min(previewJob.count-1,Math.floor(Number(p('Page').value))-1||0));renderPreview();};p('In').onclick=()=>{zoom=Math.min(4,zoom*1.2);renderPreview();};p('Out').onclick=()=>{zoom=Math.max(.25,zoom/1.2);renderPreview();};p('Fit').onclick=()=>{zoom=1;renderPreview();};
  // Print to PDF: the same pages the preview shows, as vector pages sized like the label sheet.
  q('Pdf').onclick=async()=>{
    if(busy)return;
    try{
      lock(true);message('Preparing PDF…');
      const job=await payload(false,{forPdf:true});
      if(large(job)&&window.zebra.printPages){
        const saved=await window.zebra.printPages({job});
        if(saved.error)throw Error(saved.error);
        message(saved.canceled?'PDF export cancelled.':'PDF saved: '+saved.path);
        return;
      }
      const result=await window.zebra.preparePrintJob(job);if(!result.ok)throw Error(result.error);
      const full={...result,enabledIndices:job.enabledIndices},svgPages=[];let size=null;
      for(let index=0;index<full.count;index++){
        const built=await buildPreviewPage(full,index,(w,h)=>({width:w+'mm',height:h+'mm'}));
        if(size&&(Math.abs(size.w-built.w)>.01||Math.abs(size.h-built.h)>.01))throw Error('Pages have different sizes; export them separately.');
        size={w:built.w,h:built.h};svgPages.push(built.svg);
      }
      const name=(job.template?.name||'label')+'.pdf';
      const saved=await window.zebra.savePdf({defaultName:name,svgPages,width_mm:size.w,height_mm:size.h});
      if(saved?.error)throw Error(saved.error);
      message(saved?.canceled?'PDF export cancelled.':'PDF saved: '+saved.path);
    }catch(e){message(e.message,true);}finally{lock(false);}
  };
  window.openPrintPreview=async()=>{await window.openPrintDialog();if(d.open&&!q('Preview').disabled)await q('Preview').onclick();};
  window.openPrintDialog=async()=>{
    if(d.open)return;
    if(!editing)return;
    const saving=window.saveObjectProperties?.();if(saving){await saving;if(d.open||!editing)return;}
    ++mediaGeneration;mediaReading=false;++infoGeneration;q('Printer').replaceChildren();
    document.getElementById('projectHome')?.setAttribute('hidden','');
    readEditorIntoDraft();source=window.DatabaseImport?.connections?.storage?.clone(editing)??JSON.parse(JSON.stringify(editing));unit=measureUnit();fields=printFieldNames(source);try{csvRows=(source.database_connection?window.DatabaseImport.connections.effectiveRows(source,{lazy:true}):importedRows?.slice()||[]);}catch(error){window.alert(error.message);return;}mappings={...Object.fromEntries(fields.map(name=>[name,name])),...window.DatabaseImport.connections.printFields(source)};q('Title').textContent=`Print [${source.name||'Label'}]`;for(const e of d.querySelectorAll('.pd-unit'))e.textContent=unitSuffix(unit);q('Form').reset();dataInputs();q('UseRecords').checked=false;q('Range').value='1';const scoped=!!source.print_settings;d.querySelector(`[name=pdScope][value="${scoped?'document':'all'}"]`).checked=true;applyPrefs(source.print_settings||settings.printDialogDefaults);q('SerialEnabled').checked=hasSourceSerial();updateInputs();showView('main');message('');d.showModal();/* Enter prints: the dialog opens with focus in Copies, not on the first button (Cancel), so Enter does not close it. */q('Copies')?.focus({preventScroll:true});q('Copies')?.select();await printers();
  };
})();
