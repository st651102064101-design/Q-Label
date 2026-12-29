(function(){
  'use strict';
  const host=document.getElementById('ribbon-home');if(!host)return;
  const panel=document.createElement('div');panel.className='ribbon-group text-format-tools';
  const row=document.createElement('div');row.className='text-format-row';panel.append(row);
  const caption=document.createElement('div');caption.className='ribbon-group-label';caption.textContent='Text and object formatting';panel.append(caption);host.append(panel);
  const clipboardGroup=host.querySelector('[data-ribbon-group="clipboard"]'),historyGroup=host.querySelector('#undoBtn')?.closest('.ribbon-group');if(clipboardGroup){host.append(clipboardGroup);if(historyGroup)host.append(historyGroup);}
  const controls=[];
  const targetIndices=()=>{
    let resolved=typeof window.resolveEditorObjectIndices==='function'?window.resolveEditorObjectIndices():[];
    // Data Edit with nothing selected formats the next text it creates. The "last used object" fallback must not
    // make the toolbar aim at an old object, which left every text tool disabled.
    if(resolved.length&&window.CanvasHomeTools?.isDataEditIdleForObjectTools?.()&&!(typeof editorSelection!=='undefined'&&editorSelection.size)&&!(typeof editorSel!=='undefined'&&Number.isInteger(editorSel)&&editorSel>=0))resolved=[];
    const textEditor=document.getElementById('canvasTextEditor'),textIndex=textEditor?Number(textEditor.dataset.elementIndex):NaN;
    if(Number.isInteger(textIndex)&&textIndex>=0&&editing?.elements?.[textIndex]?.type==='text'){
      if(!resolved.length||resolved.includes(textIndex))return [textIndex];
    }
    const barcodeEditor=document.getElementById('canvasBarcodeEditor'),barIndex=barcodeEditor?Number(barcodeEditor.dataset.elementIndex):NaN;
    if(window.DataEditTool?.isActive?.()&&Number.isInteger(barIndex)&&barIndex>=0&&resolved.includes(barIndex))return [barIndex];
    return resolved;
  };
  const editingTargets=()=>(typeof editing!=='undefined'&&editing?targetIndices().map(i=>editing.elements[i]).filter(Boolean):[]);
  const DATA_EDIT_DRAFT_STORAGE_KEY='qlabel.dataEditTextDefaults';
  const DATA_EDIT_DRAFT_KEYS=['font_family','font_size_pt','bold','italic','underline','strike','text_inverse','text_color','text_background','text_align','line_spacing','vertical_align','text_box_width_mm','text_box_height_mm'];
  function defaultDataEditDraft(){return{type:'text',font_family:'Arial',font_size_pt:11,bold:false,italic:false,underline:false,strike:false,text_inverse:false,text_wrap:false,text_color:'#000000',text_background:'none',text_align:'left',line_spacing:1.2,vertical_align:'top',text_box_width_mm:30,text_box_height_mm:10};}
  function loadStoredDataEditDraft(){try{const raw=localStorage.getItem(DATA_EDIT_DRAFT_STORAGE_KEY);if(!raw)return null;const parsed=JSON.parse(raw);return parsed&&typeof parsed==='object'?{...defaultDataEditDraft(),...parsed,text_align:'left',text_color:'#000000',text_background:'none',text_outline_color:'#000000'}:null;}catch{return null;}}
  function saveStoredDataEditDraft(draft){try{localStorage.setItem(DATA_EDIT_DRAFT_STORAGE_KEY,JSON.stringify(draft));}catch{}}
  function captureDataEditDraftFromText(element){if(!element||element.type!=='text')return;const draft=window.__dataEditDraftText||defaultDataEditDraft();for(const key of DATA_EDIT_DRAFT_KEYS){if(key==='bold'||key==='italic'||key==='underline'||key==='strike'||key==='text_inverse')draft[key]=!!element[key];else if(element[key]!==undefined&&element[key]!==null)draft[key]=element[key];}window.__dataEditDraftText=draft;saveStoredDataEditDraft(draft);}
  window.captureDataEditDraftFromText=captureDataEditDraftFromText;
  function getDataEditIdleDraft(){if(!window.CanvasHomeTools?.isDataEditIdleForObjectTools?.())return null;if(!window.__dataEditDraftText)window.__dataEditDraftText=loadStoredDataEditDraft()||defaultDataEditDraft();return window.__dataEditDraftText;}
  window.getDataEditIdleDraft=getDataEditIdleDraft;
  window.__dataEditDraftText=loadStoredDataEditDraft()||window.__dataEditDraftText;
  const targets=()=>{const fromEditing=typeof editing!=='undefined'&&editing?targetIndices().map(i=>editing.elements[i]).filter(Boolean):[];if(fromEditing.length)return fromEditing;const draft=getDataEditIdleDraft();return draft?[draft]:[];};
  function applyDraftFormatting(key,value){
    const draft=getDataEditIdleDraft();if(!draft)return;
    if(key==='text_align')window.__dataEditAlignChosen=true;
    if(['stroke_color','fill_color'].includes(key)){draft[key==='stroke_color'?'text_color':'text_background']=value;return;}
    if(key==='clear_fill'){draft.text_background='#ffffff';return;}
    draft[key]=value;
    saveStoredDataEditDraft(draft);
  }
  const hasText=e=>e.type==='text'||!!e.table_model||(!!e.barcode_spec&&e.barcode_spec.show_text!==false)||(['barcode128','code39','code93','ean13'].includes(e.type)&&e.show_text!==false);
  const linearBarcode=e=>['barcode128','code39','code93','ean13'].includes(e?.type);
  const usesTextColors=e=>e?.type==='text'||linearBarcode(e)||!!e?.barcode_spec;
  const supportsControl=window.FormattingCapabilities?.supportsControl||(()=>false);
  const dimensions=e=>{try{return window.LabelPreview?.computeBoxes({...editing,elements:[e]},sampleData(editing))[0]||null;}catch{return null;}};
  const textTargets=()=>targets().filter(hasText);
  const TEXT_FORMAT_KEYS=new Set(['font_family','font_size_pt','bold','italic','underline','strike','text_inverse','text_wrap','text_auto_fit','text_align','line_spacing','vertical_align','text_box_width_mm','text_box_height_mm']);
  function textFormattingActive(){return !!window.DataEditTool?.isActive?.()||!!document.getElementById('canvasTextEditor')?.isConnected;}
  function textRibbonTargets(){return textFormattingActive()?textTargets():[];}
  function formattingApplyTargets(key,textOnly){
    const pool=(textOnly?editingTargets().filter(hasText):editingTargets());
    if(textFormattingActive())return pool;
    return pool.filter(e=>!requiresTextFormatting({textOnly,key},e));
  }
  function controlAppliesTo(c,e){
    if(e?.text_inverse&&usesTextColors(e)&&(c.key==='stroke_color'||c.key==='fill_color'))return false;
    const capabilityKey=c.key;
    if(!e||!supportsControl(e,capabilityKey))return false;
    if(requiresTextFormatting(c,e)&&!textFormattingActive())return false;
    return true;
  }
  function ribbonControlElement(c){
    if(c.textOnly){
      if(textFormattingActive())return textRibbonTargets()[0]||editingTargets().filter(hasText)[0]||null;
      return editingTargets().filter(hasText).find(e=>controlAppliesTo(c,e))||null;
    }
    return editingTargets()[0]||null;
  }
  function controlApplicable(c,selected){
    const cellEditor=document.querySelector('.table-cell-editor');
    if(cellEditor&&cellEditor.selectionStart!==cellEditor.selectionEnd&&['font_family','font_size_pt','bold','italic','underline','strike','stroke_color','fill_color','text_inverse'].includes(c.key))return true;
    if(['line_style','thickness_mm','barcode_fill_scope'].includes(c.key)&&dataEditIdleForObjectTools())return false;
    if(dataEditIdleForObjectTools()&&!selected.length&&c.textOnly&&!['text_wrap','text_auto_fit'].includes(c.key))return true;
    // Select tool: text formatting only works on a text object that is actually selected (or being edited).
    if(c.textOnly&&!selected.length&&!dataEditIdleForObjectTools()&&!document.getElementById('canvasTextEditor')?.isConnected)return false;
    const cap=c.key;
    if(['text_wrap','text_auto_fit'].includes(c.key))return !!selected.length&&selected.every(item=>supportsControl(item,cap));
    return selected.some(e=>controlAppliesTo(c,e));
  }
  function requiresTextFormatting(c,e){
    if(e?.type==='text')return false;
    if(['bold','italic','underline','strike','text_inverse'].includes(c.key))return false;
    if(c.key==='text_wrap'||c.key==='text_auto_fit')return false;
    if(linearBarcode(e)||e?.barcode_spec)return false;
    if(c.textOnly)return e?.type==='text'||!!e?.table_model;
    if(TEXT_FORMAT_KEYS.has(c.key))return true;
    if((c.key==='stroke_color'||c.key==='fill_color')&&!!e&&usesTextColors(e))return true;
    return false;
  }
  function targetsNeedTextFormattingSession(key,textOnly){
    if(textFormattingActive())return false;
    const pool=(textOnly?editingTargets().filter(hasText):editingTargets());
    if(!pool.length)return false;
    return pool.every(e=>requiresTextFormatting({textOnly,key},e));
  }
  function syncFontFamilyTrigger(field,disabled){const trigger=field?.closest?.('.format-font-shell')?.querySelector('.format-font-trigger');if(!trigger)return;trigger.disabled=disabled;trigger.setAttribute('aria-disabled',String(disabled));trigger.classList.toggle('unavailable-tool',disabled);if(disabled)trigger.closest('.format-font-shell')?.querySelector('.format-font-menu')?.setAttribute('hidden','');}
  let liveNumericEdit=null,lastLiveNumericValue;
  const numericPrecision=value=>{const text=String(value);return Math.min(15,(text.split('.')[1]||'').length);};
  const trimTrailingZeros=text=>String(text).replace(/(?:\.0+|(\.\d*?[1-9])0+)$/,'$1');
  const formatDisplayNumber=(numeric,step='.1')=>trimTrailingZeros(Number(numeric).toFixed(numericPrecision(step)));
  const thicknessUnit='pt';
  const formatThickness=value=>formatDisplayNumber(Number(mmToUnit(value,thicknessUnit,editing?.dpi)),controls.find(control=>control.key==='thickness_mm')?.field.step||'.1');
  let colorPreviewFrame=null;
  const pendingTextColors=new Map();
  function textColorPreviewKeys(key){if(key==='text_inverse')return ['stroke_color','fill_color'];if(key==='stroke_color'||key==='fill_color')return [key];return [];}
  function refreshInlineTextAppearance(objects,keys){
    const canvasEditor=document.getElementById('canvasTextEditor');
    if(!canvasEditor?.isConnected||!window.CanvasTextEditor?.applyTypographyFromElement)return;
    window.CanvasTextEditor.applyTypographyFromElement();
    if(keys.includes('fill_color')||keys.includes('text_inverse'))window.CanvasTextEditor.scheduleBackgroundRefresh?.();
    window.CanvasTextEditor.refresh?.();
  }
  function queueTextColorPreview(objects,keyOrKeys){
    const keys=Array.isArray(keyOrKeys)?keyOrKeys:textColorPreviewKeys(keyOrKeys);
    if(!keys.length)return;
    for(const object of objects){
      const index=editing?.elements?.indexOf(object);
      if(index<0)continue;
      for(const property of keys)pendingTextColors.set(`${index}:${property}`,{index,object,property});
    }
    if(colorPreviewFrame!==null)return;
    colorPreviewFrame=requestAnimationFrame(()=>{
      colorPreviewFrame=null;
      const svg=document.querySelector('#previewFrame .canvaswrap > svg');
      let rebuildFullBarcodeFill=false,rebuildTextBackground=false;
      const touchedObjects=new Set();
      for(const {index,object,property} of pendingTextColors.values()){
        touchedObjects.add(object);
        const group=svg?.querySelector(`[data-label-element="${index}"]`);
        if(property==='stroke_color'&&usesTextColors(object)){const color=object.text_inverse?'#fff':object.text_color||'#111';group?.querySelectorAll('text').forEach(node=>node.setAttribute('fill',color));}
        else if((property==='stroke_color'||property==='fill_color')&&!usesTextColors(object)){
          const selector=object.type==='line'?'line':object.type==='box'?'rect':object.type==='ellipse'?'ellipse':null;
          const primitive=selector&&group?.querySelector(selector);
          if(primitive)primitive.setAttribute(property==='stroke_color'?'stroke':'fill',object[property]||(property==='stroke_color'?'#111':'none'));
        }
        else{
          const color=object.text_inverse?'#000':object.text_background||'none';
          group?.querySelectorAll('[data-text-background],[data-barcode-background]').forEach(node=>node.setAttribute('fill',color));
          const isBarcode=linearBarcode(object)||!!object.barcode_spec;
          if(isBarcode&&object.barcode_fill_scope!=='text'&&color!=='none'&&!group?.querySelector('[data-barcode-background][data-fill-scope="all"]'))rebuildFullBarcodeFill=true;
          if(object.type==='text'&&property==='fill_color'&&color!=='none'&&!group?.querySelector('[data-text-background]'))rebuildTextBackground=true;
        }
      }
      pendingTextColors.clear();touchEditor();
      const inlineTextEditor=!!document.getElementById('canvasTextEditor')?.isConnected;
      if(inlineTextEditor&&touchedObjects.size)refreshInlineTextAppearance([...touchedObjects],['stroke_color','fill_color']);
      else if(rebuildFullBarcodeFill||rebuildTextBackground)drawEditorCanvas();
    });
  }
  // Per-character formatting: with a range selected in the inline text editor, these keys apply to those characters only.
  const INLINE_RANGE_KEYS=['bold','italic','underline','strike','font_family','font_size_pt','text_inverse'];
  function inlineRangeTarget(){
    const editor=document.getElementById('canvasTextEditor');
    if(!editor?.isConnected||!window.TextRuns||typeof editing==='undefined'||!editing)return null;
    const range=window.CanvasTextEditor?.getSelectionRange?.()||{start:editor.selectionStart,end:editor.selectionEnd};
    const start=Math.min(range.start,range.end),end=Math.max(range.start,range.end);
    if(!(end>start))return null;
    const index=Number(editor.dataset.elementIndex),element=editing.elements?.[index];
    return element?.type==='text'?{editor,index,element,start,end}:null;
  }
  // A live change from a number box must not move focus away, or the next digit lands in the label text.
  function typingInToolbarNumber(){return !!document.activeElement?.matches?.('input[type="number"]');}
  function applyInlineRangeFormat(key,value,live=false){
    const target=inlineRangeTarget();if(!target||!INLINE_RANGE_KEYS.includes(key))return false;
    const token=`range:${key}:${target.index}:${target.start}:${target.end}`;
    if(live){if(liveNumericEdit!==token){pushSnapshot();liveNumericEdit=token;}}else{liveNumericEdit=null;pushSnapshot();}
    const element=editing.elements[target.index],length=String(element.text??'').length;
    element.font_family||='Arial';
    element.font_size_pt||=Math.max(1,(Number(element.height_mm)||3)*.9*72/25.4);
    // Rendering mixed styles wraps at the text box unless told otherwise; keep single-line text on one line.
    if(element.text_wrap===undefined)element.text_wrap=false;
    const next=window.TextRuns.BOOLEAN_KEYS.includes(key)?!window.TextRuns.allHave(element.text_runs,element,key,target.start,target.end):value;
    // A range covering the whole text is the object's own style: keep it on the element so its frame and the toolbar agree.
    const wholeText=window.TextRuns.BOOLEAN_KEYS.includes(key)&&target.start<=0&&target.end>=length;
    if(wholeText)element[key]=!!next;
    const runs=window.TextRuns.apply(element.text_runs||[],target.start,target.end,{[key]:wholeText?undefined:next},length);
    if(runs.length)element.text_runs=runs;else delete element.text_runs;
    window.CanvasTextEditor?.applyTypographyFromElement?.();
    window.CanvasTextEditor?.refreshLayoutFromElement?.();
    if(!(live&&typingInToolbarNumber())){target.editor.focus({preventScroll:true});target.editor.setSelectionRange(target.start,target.end);}
    touchEditor();sync();
    return true;
  }
  async function change(key,value,textOnly=true,live=false,formatTableCells=false){
    if(window.TextScriptTools?.format(key==='stroke_color'?'text_color':key==='fill_color'?'text_background':key,value))return;
    if(INLINE_RANGE_KEYS.includes(key)&&applyInlineRangeFormat(key,value,live))return;
    const cellEditor=document.querySelector('.table-cell-editor'),rangeKey=({bold:'bold',italic:'italic',underline:'underline',strike:'strike',font_family:'font_family',font_size_pt:'font_size_pt',stroke_color:'text_color',fill_color:'text_background',text_inverse:'text_inverse'})[key];
    if(cellEditor&&cellEditor.selectionStart!==cellEditor.selectionEnd&&rangeKey)return window.TableTools?.formatTextRange(rangeKey,value,false,!live)||false;
    if(!formattingApplyTargets(key,textOnly).length&&targetsNeedTextFormattingSession(key,textOnly))return;
    const draftIdle=!targetIndices().length&&getDataEditIdleDraft();
    if(draftIdle&&(textOnly||['stroke_color','fill_color','text_box_width_mm','text_box_height_mm','line_spacing','vertical_align','text_align'].includes(key))){
      if(key==='font_family'){applyDraftFormatting(key,value);document.fonts.load('12px '+JSON.stringify(value)).then(sync);return;}
      applyDraftFormatting(key,value);sync();return;
    }
    const retainedCellKeys=[...(window.TableCellSelection?.keys||[])];
    if(!formattingApplyTargets(key,textOnly).length&&!(textOnly?editingTargets().filter(hasText):editingTargets()).length)return;
    const canvasEditor=document.getElementById('canvasTextEditor');
    const preserveCanvasEditor=!!canvasEditor?.isConnected;
    const canvasSelection=preserveCanvasEditor?(window.CanvasTextEditor?.getSelectionRange?.()||{start:canvasEditor.selectionStart,end:canvasEditor.selectionEnd}):null;
    if(!preserveCanvasEditor)canvasEditor?.blur();
    document.querySelector('.table-cell-editor')?.blur();
    const barcodeImages=new Map();
    const colorOnly=live&&(key==='stroke_color'||key==='fill_color');
    for(const i of (editorSelection.size?[...editorSelection]:[editorSel])){const e=editing.elements[i];if(!colorOnly&&e?.barcode_spec&&e.barcode_spec.show_text!==false&&!e.barcode_bars){const r=await window.zebra.barcodeEncode({...e.barcode_spec,show_text:false});if(!r.ok){alert(r.error);return;}barcodeImages.set(i,r);}}
    const editToken=`${key}:${(editorSelection.size?[...editorSelection]:[editorSel]).join(',')}`;
    if(live){if(liveNumericEdit!==editToken){readEditorIntoDraft();pushSnapshot();liveNumericEdit=editToken;}lastLiveNumericValue=value;}
    else if(liveNumericEdit===editToken&&Object.is(lastLiveNumericValue,value)){liveNumericEdit=null;return;}
    else {liveNumericEdit=null;readEditorIntoDraft();pushSnapshot();}
    for(const [i,r] of barcodeImages)if(editing.elements[i]?.barcode_spec)editing.elements[i].barcode_bars={bitmap_width:r.bitmap_width,bitmap_height:r.bitmap_height,bitmap_hex:r.bitmap_hex};
    // Reading the editor replaces the template. Resolve objects afterwards.
    const objects=formattingApplyTargets(key,textOnly).filter(e=>!['text_wrap','text_auto_fit'].includes(key)||supportsControl(e,key));
    const tableCellKeys=objects.length===1&&objects[0].table_model&&editorSelection.size<=1?retainedCellKeys:[];
    const shortcutCellKeys=formatTableCells?tableCellKeys:[];
    for(const e of objects){
      const changingTextColor=(key==='stroke_color'||key==='fill_color')&&usesTextColors(e);
      if(hasText(e)&&!changingTextColor){e.font_family ||= 'Arial';e.font_size_pt ||= e.table_model?e.table_model.fontSize*72/25.4:e.type==='text'?Math.max(1,(Number(e.height_mm)||3)*.9*72/25.4):(Number(e.hri_height_mm)||3)*72/25.4;}
      if(e.type==='text'&&['text_wrap','text_auto_fit'].includes(key)){const box=dimensions(e);e.text_box_width_mm ||=Math.max(1,box?.w||30);if(key==='text_auto_fit')e.text_box_height_mm ||=Math.max(.1,box?.h||Number(e.height_mm)||3);}
      if(e.type==='text'&&key==='text_align'&&!(Number(e.text_box_width_mm)>0)){
        const scale=Math.max(.05,Math.min(20,Number(e.text_scale_x)||1));
        e.text_box_width_mm=Math.max(.1,(dimensions(e)?.w||30)/scale);
      }
      if(e.type==='text'&&key==='vertical_align')e.text_box_height_mm ||=10;
      if(e.type==='text'&&key==='line_style')e.thickness_mm ||= .3;
      if(usesTextColors(e)&&(key==='stroke_color'||key==='fill_color'))e[key==='stroke_color'?'text_color':'text_background']=value;
      else if(linearBarcode(e)){
        if(key==='text_box_width_mm'){
          // Keep the requested physical width. Rounding modules to whole dots
          // made W jump by an entire module (often several millimetres).
          // Raster output distributes fractional module widths across printer
          // dots, so the overall symbol can match the requested width.
          const modules=barcodeModuleCount(e),dpi=Number(editing.dpi)||203,dots=Math.max(1,value*dpi/25.4/Math.max(1,modules));
          e.module_width=dots;
        }else if(key==='text_box_height_mm'){
          const box=dimensions(e),oldBar=Math.max(2,Number(e.bar_height_mm)||10),reserved=Math.max(0,(box?.h||oldBar)-oldBar);
          e.bar_height_mm=Math.max(2,Math.round((value-reserved)*10)/10);
        }else if(key==='line_spacing')e.hri_gap_mm=value;
        else if(key==='vertical_align'){e.vertical_align=value;e.hri_box_height_mm=Math.max(Number(e.hri_box_height_mm)||0,(Number(e.hri_height_mm)||3)*2);}
        else e[key]=value;
      }else if(e.table_model&&['text_wrap','text_auto_fit'].includes(key)&&(tableCellKeys.length||formatTableCells)){
        const wholeTable=formatTableCells&&!tableCellKeys.length;
        const cells=window.TableDesign?.styleTargets(e.table_model,tableCellKeys,wholeTable)||[];
        if(cells.length)window.TableDesign?.applyCellStyle(e.table_model,cells,{[key]:value});
        e[key]=value;
      }else if(key==='dash_pattern'){Object.assign(e,window.LineDash.fieldsFor(value));if(e.table_model)e.table_model.lineStyle={solid:'Solid',dash:'Dashed',erase:'Erase'}[e.line_style];}else if(!(formatTableCells&&e.table_model&&['bold','italic','underline','strike'].includes(key)))e[key]=value;
      // A whole-object format wins over per-character overrides of the same style (W / Bold applied earlier to part of the text).
      if(e.type==='text'&&Array.isArray(e.text_runs)&&e.text_runs.length&&INLINE_RANGE_KEYS.includes(key)&&window.TextRuns){const length=String(e.text??'').length,cleared=window.TextRuns.apply(e.text_runs,0,length,{[key]:undefined},length);if(cleared.length)e.text_runs=cleared;else delete e.text_runs;}
      if(e.type==='text'&&(e.bold||e.italic||e.underline||e.strike||key==='font_family'||key==='font_size_pt'))e.font_family ||= 'Arial';
      if(e.table_model){
        if(formatTableCells&&['bold','italic','underline','strike'].includes(key)){
          const cells=window.TableDesign?.styleTargets(e.table_model,shortcutCellKeys,!shortcutCellKeys.length)||[];
          if(!shortcutCellKeys.length)e[key]=value;
          window.TableDesign?.applyCellStyle(e.table_model,cells,{[key]:value});
        }
        if(key==='font_size_pt')e.table_model.fontSize=value*25.4/72;
        if(key==='fill_color'||key==='text_background')e.table_model.fill=value==='none'?'#ffffff':value;
        if(key==='stroke_color')e.table_model.border=value;
        if(key==='line_style')e.table_model.lineStyle=({solid:'Solid',dash:'Dashed',dot:'Dotted',erase:'Erase'})[value]||value;
        if(key==='thickness_mm')e.table_model.stroke=value;
        window.TableTools?.bake(e);
      }
      if(['barcode128','code39','code93','ean13'].includes(e.type)){
        if(key==='font_size_pt')e.hri_height_mm=value*25.4/72;
        if(key==='text_align'){e.hri_align=value==='justify'?'left':value;e.text_align=value;}
      }else if(e.barcode_spec&&key==='text_align'){e.hri_align=value==='justify'?'left':value;e.text_align=value;}
    }
    const previewKeys=textColorPreviewKeys(key);
    const textColorTargets=objects.filter(object=>usesTextColors(object));
    if(colorOnly&&(key==='stroke_color'||key==='fill_color')&&objects.length&&objects.every(object=>usesTextColors(object)||['line','box','ellipse'].includes(object.type))){
      queueTextColorPreview(objects,key);
      if(preserveCanvasEditor&&canvasEditor?.isConnected)refreshInlineTextAppearance(textColorTargets.length?textColorTargets:objects,previewKeys);
      if(preserveCanvasEditor&&canvasEditor?.isConnected){canvasEditor.focus({preventScroll:true});if(canvasSelection)canvasEditor.setSelectionRange(canvasSelection.start,canvasSelection.end);}
      touchEditor();sync();return;
    }
    const skipCanvasRedraw=preserveCanvasEditor&&window.CanvasTextEditor?.inlineFormatKeys?.has(key)&&!previewKeys.length;
    // Size and family change the glyph box, so the inline editor must re-read the re-rendered text, not only its own style.
    const refreshInlineLayout=preserveCanvasEditor&&canvasEditor?.isConnected&&(window.CanvasTextEditor?.layoutFormatKeys?.has(key)||['font_size_pt','font_family'].includes(key));
    if(previewKeys.length&&textColorTargets.length){
      queueTextColorPreview(textColorTargets,previewKeys);
      if(preserveCanvasEditor&&canvasEditor?.isConnected)refreshInlineTextAppearance(textColorTargets,previewKeys);
    }
    renderEditorElements();
    if(refreshInlineLayout)window.CanvasTextEditor?.refreshLayoutFromElement?.();
    else if(!skipCanvasRedraw)drawEditorCanvas();
    if(preserveCanvasEditor&&canvasEditor?.isConnected&&window.DataEditTool?.isActive?.()&&objects.some(o=>o?.type==='text'&&(o.text_background&&o.text_background!=='none'||o.text_inverse)))queueMicrotask(()=>{window.CanvasTextEditor?.applyTypographyFromElement?.();window.CanvasTextEditor?.scheduleBackgroundRefresh?.();});
    touchEditor();void persistEditor();sync();
    const restoreCanvasTextSelection=()=>{
      if(!preserveCanvasEditor||!canvasEditor?.isConnected||!canvasSelection||canvasSelection.start===canvasSelection.end)return;
      window.CanvasTextEditor?.restoreSelectionRange?.(canvasSelection.start,canvasSelection.end)||canvasEditor.setSelectionRange(canvasSelection.start,canvasSelection.end);
      window.CanvasTextEditor?.refresh?.();
    };
    if(objects.length===1&&objects[0]?.type==='text'&&textFormattingActive())captureDataEditDraftFromText(objects[0]);
    if(preserveCanvasEditor&&canvasEditor?.isConnected){
      window.CanvasTextEditor?.applyTypographyFromElement?.();
      if(!(live&&typingInToolbarNumber())){canvasEditor.focus({preventScroll:true});restoreCanvasTextSelection();}
    }
    if(key==='font_family')document.fonts.load('12px '+JSON.stringify(value)).then(()=>{if(!skipCanvasRedraw)drawEditorCanvas();window.CanvasTextEditor?.applyTypographyFromElement?.();if(canvasEditor?.isConnected){canvasEditor.focus({preventScroll:true});restoreCanvasTextSelection();}sync();});
  }
  function toggleFormattingShortcut(key){
    if(INLINE_RANGE_KEYS.includes(key)&&inlineRangeTarget()&&applyInlineRangeFormat(key,undefined))return true;
    if(window.TextScriptTools?.format(key,undefined,true))return true;
    if(!targetIndices().length&&getDataEditIdleDraft()){const draft=getDataEditIdleDraft();applyDraftFormatting(key,!draft[key]);sync();return true;}
    const objects=textTargets();if(!objects.length)return false;
    const selectedCellKeys=objects.length===1&&editorSelection.size<=1?[...(window.TableCellSelection?.keys||[])]:[];
    const states=[];
    objects.forEach((object,index)=>{
      if(!object.table_model){states.push(!!object[key]);return;}
      const model=object.table_model,cells=window.TableDesign?.styleTargets(model,index===0?selectedCellKeys:[],!(index===0&&selectedCellKeys.length))||[];
      for(const id of cells){const [row,column]=id.split(',').map(Number),cell=window.TableTools?.cellTextAppearance?.(object,model,row,column)||window.TableDesign.cell(model,row,column),stored=model.cellStyles?.[id]||{};states.push(!!cell[key]);}
    });
    if(!states.length)return false;
    change(key,!states.every(Boolean),true,false,true);return true;
  }
  function input(key,label,type,values,textOnly=true){const wrapper=document.createElement('label');wrapper.title=label;if(key==='thickness_mm')wrapper.classList.add('format-thickness-control');const field=document.createElement(values?'select':'input');field.setAttribute('aria-label',label);field.title=label;if(values){for(const [value,name] of values){const option=document.createElement('option');option.value=value;option.textContent=name;field.append(option);}}else field.type=type;if(type==='number'||values)field.dataset.appUndo='true';if(type==='number'){field.min=key==='font_size_pt'?'1':'0';field.max=key==='font_size_pt'?'1000':'100';field.step='.1';}const measured=key.endsWith('_mm');if(key==='thickness_mm')field.dataset.measureUnit=thicknessUnit;else if(measured)field.dataset.measureUnit='system';let noColor=null;if(type==='color'&&key==='fill_color'){wrapper.classList.add('format-fill-color');noColor=document.createElement('span');noColor.className='format-no-color-indicator';noColor.setAttribute('aria-hidden','true');noColor.innerHTML='<svg viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="2.5" y="2.5" width="15" height="15" rx="2" fill="#fff" fill-opacity=".88" stroke="#475569" stroke-width="1.4"/><path d="M5 15 15 5" stroke="#dc2626" stroke-width="2.2" stroke-linecap="round"/></svg>';noColor.hidden=true;}const readValue=()=>{let value=field.value;if(type==='number'){if(String(value).trim()==='')return null;value=Number(value);if(!Number.isFinite(value)||field.validity.badInput||field.validity.rangeUnderflow||field.validity.rangeOverflow)return null;if(key==='thickness_mm'&&measured){const minimum=25.4/(Number(editing?.dpi)||203),minimumUnit=mmToUnit(minimum,thicknessUnit,editing?.dpi);if(value<minimumUnit){value=minimumUnit;field.value=String(minimumUnit);field.defaultValue=field.value;}}value=measured?unitToMm(value,key==='thickness_mm'?thicknessUnit:measureUnit(),editing?.dpi):Math.round(value*10)/10;}return value;};field.oninput=()=>{if(type==='color'){if(noColor)noColor.hidden=true;change(key,field.value,textOnly,true);return;}if(type!=='number')return;const value=readValue();if(value!==null){field.dataset.pendingValue=String(value);change(key,value,textOnly,true);}};field.onchange=()=>{const value=readValue();if(value===null){if(type==='number'&&!field.value.trim())sync();return;}if(type==='number')field.value=key==='thickness_mm'?formatThickness(value):measured?trimTrailingZeros(mmToUnit(value,measureUnit(),editing?.dpi)):formatDisplayNumber(value,field.step);const editToken=`${key}:${(editorSelection.size?[...editorSelection]:[editorSel]).join(',')}`;if(type==='color'&&liveNumericEdit===editToken){if(Object.is(lastLiveNumericValue,value)){liveNumericEdit=null;sync();}else change(key,value,textOnly,true);return;}if(type==='number'&&field.dataset.pendingValue===String(value)){delete field.dataset.pendingValue;change(key,value,textOnly,false);return;}change(key,value,textOnly);};field.onblur=()=>{delete field.dataset.pendingValue;if(type==='number'){const value=readValue();if(value!==null){field.value=key==='thickness_mm'?formatThickness(value):measured?trimTrailingZeros(mmToUnit(value,measureUnit(),editing?.dpi)):formatDisplayNumber(value,field.step);if(key==='thickness_mm')field.defaultValue=field.value;}}};if(['font_size_pt','text_box_width_mm','text_box_height_mm','line_spacing','thickness_mm'].includes(key)){const hint=document.createElement('span');if(key==='thickness_mm')hint.classList.add('format-unit-hint');hint.textContent={font_size_pt:'pt',text_box_width_mm:'W',text_box_height_mm:'H',line_spacing:'↕',thickness_mm:'Line'}[key];wrapper.append(hint);}wrapper.append(field);if(noColor)wrapper.append(noColor);row.append(wrapper);controls.push({field,key,textOnly,noColor});return field;}
  const families=['Arial','Arial Unicode MS','Cambria','Cambria Math','Segoe UI Symbol','Segoe UI Historic','Segoe UI Emoji','Symbol','Wingdings','Wingdings 2','Wingdings 3','Webdings'];
  const fonts=input('font_family','Font family','text',families.map(n=>[n,n]));fonts.className='format-font';fonts.parentElement?.classList.add('format-font-label');
  fonts.addEventListener('pointerdown',event=>{const cellEditor=document.querySelector('.table-cell-editor');if(cellEditor?.isConnected&&cellEditor.selectionStart!==cellEditor.selectionEnd)event.preventDefault();});
  fonts.addEventListener('focus',()=>window.CanvasTextEditor?.refresh?.());
  const fontSizeField=input('font_size_pt','Font size (pt)','number');fontSizeField.className='format-size';
  fontSizeField.parentElement?.classList.add('format-size-label');
  fontSizeField.addEventListener('pointerdown',event=>{const cellEditor=document.querySelector('.table-cell-editor');if(cellEditor?.isConnected&&cellEditor.selectionStart!==cellEditor.selectionEnd)event.preventDefault();});
  fontSizeField.addEventListener('focus',()=>window.CanvasTextEditor?.refresh?.());
  // Enter finishes the size and returns to the text being typed.
  fontSizeField.addEventListener('keydown',event=>{const editor=document.getElementById('canvasTextEditor');if(event.key!=='Enter'||!editor?.isConnected)return;event.preventDefault();event.stopPropagation();fontSizeField.dispatchEvent(new Event('change'));editor.focus({preventScroll:true});});
  const fontSizeStepSvg=direction=>{const up=direction==='up';const chevron=up?'M8.5 9.2 11.5 6.2 14.5 9.2':'M8.5 14.8 11.5 17.8 14.5 14.8';return `<svg viewBox="0 0 22 22" aria-hidden="true"><text x="1.5" y="18.5" font-family="Segoe UI,Arial,sans-serif" font-size="14" font-weight="600" fill="currentColor">A</text><path d="${chevron}" stroke="#38bdf8" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`;};
  const readFontSizePt=()=>{const range=inlineRangeTarget();if(range){const own=window.TextRuns.valueAt(range.element.text_runs,range.element,'font_size_pt',range.start);if(Number(own))return Number(own);}const target=textTargets()[0];if(!target){const draft=getDataEditIdleDraft();return Number(draft?.font_size_pt)||11;}if(target.table_model)return Number(target.table_model.fontSize)*72/25.4;return Number(target.font_size_pt)||11;};
  const stepFontSize=delta=>{if(fontSizeField.disabled)return;const next=Math.max(1,Math.min(1000,Math.round((readFontSizePt()+delta)*10)/10));change('font_size_pt',next,true);const canvasEditor=document.getElementById('canvasTextEditor');if(canvasEditor?.isConnected)canvasEditor.focus({preventScroll:true});else fontSizeField.focus({preventScroll:true});};
  const fontSizeSteps=document.createElement('span');fontSizeSteps.className='format-font-size-steps';fontSizeSteps.setAttribute('role','group');fontSizeSteps.setAttribute('aria-label','Font size steps');
  for(const [direction,label,shortcut,delta] of [['up','Increase font size','Ctrl+Shift+>',1],['down','Decrease font size','Ctrl+Shift+<',-1]]){
    const button=document.createElement('button');button.type='button';button.className='format-font-size-step';button.title=`${label} (${shortcut})`;button.setAttribute('aria-label',label);button.setAttribute('aria-keyshortcuts',shortcut.replace('Ctrl','Control'));button.innerHTML=fontSizeStepSvg(direction);
    button.onpointerdown=event=>{const cellEditor=document.querySelector('.table-cell-editor');if(cellEditor?.isConnected&&cellEditor.selectionStart!==cellEditor.selectionEnd)event.preventDefault();const canvasEditor=document.getElementById('canvasTextEditor');if(canvasEditor?.isConnected&&(document.activeElement===canvasEditor||canvasEditor.selectionStart!==canvasEditor.selectionEnd))event.preventDefault();};
    button.onclick=()=>stepFontSize(delta);
    fontSizeSteps.append(button);controls.push({field:button,key:'font_size_pt',textOnly:true});
  }
  fontSizeField.parentElement?.after(fontSizeSteps);
  function command(key,label,html,value){const button=document.createElement('button');button.type='button';const layoutHint={text_wrap:'Wrap long text onto multiple lines inside the text box.',text_auto_fit:'Shrink text to fit inside the box width and height.'};const shortcut=({bold:'Ctrl+B',italic:'Ctrl+I',underline:'Ctrl+U',strike:'Ctrl+Shift+X'})[key];button.title=layoutHint[key]||label;button.setAttribute('aria-label',label);if(shortcut)button.setAttribute('aria-keyshortcuts',shortcut.replace('Ctrl','Control'));button.innerHTML=html;if(['bold','italic','underline','strike'].includes(key))button.dataset.textFormat=key;button.onpointerdown=event=>{const editor=document.querySelector('.table-cell-editor');if(editor&&editor.selectionStart!==editor.selectionEnd)event.preventDefault();const canvasEditor=document.getElementById('canvasTextEditor');if(canvasEditor?.isConnected&&(document.activeElement===canvasEditor||canvasEditor.selectionStart!==canvasEditor.selectionEnd))event.preventDefault();};button.onclick=()=>{const editor=document.querySelector('.table-cell-editor');if(['bold','italic','underline','strike','text_inverse'].includes(key)&&editor&&editor.selectionStart!==editor.selectionEnd){window.TableTools?.formatTextRange(key,undefined,true);return;}const target=editingTargets().filter(hasText)[0]??textTargets()[0],cellKeys=target?.table_model&&editorSelection.size<=1?[...(window.TableCellSelection?.keys||[])]:[],isActive=()=>{if(!target)return false;if(target.table_model&&['text_wrap','text_auto_fit'].includes(key)){const fallback=key==='text_wrap';const states=cellKeys.length?cellKeys.map(id=>{const [r,c]=id.split(',').map(Number);return !!(window.TableDesign?.cell(target.table_model,r,c)?.[key]??target[key]??fallback);}):[!!(target[key]??fallback)];return states.length>0&&states.every(Boolean);}if(target.type==='text'&&target.text_runs?.length&&window.TextRuns?.BOOLEAN_KEYS.includes(key)){
        // With characters selected in the canvas editor the button describes (and toggles) that selection, not the whole text.
        const inline=document.getElementById('canvasTextEditor'),picked=inline?.isConnected?(window.CanvasTextEditor?.getSelectionRange?.()||{start:inline.selectionStart,end:inline.selectionEnd}):null,from=picked&&picked.end>picked.start?picked.start:0,to=picked&&picked.end>picked.start?picked.end:String(target.text??'').length;
        return window.TextRuns.allHave(target.text_runs,target,key,from,to);}return !!target[key];};if(target?.table_model&&['bold','italic','underline','strike','text_wrap','text_auto_fit'].includes(key))toggleFormattingShortcut(key);else change(key,value===undefined?!isActive():value);};row.append(button);controls.push({field:button,key,textOnly:true,value});return button;}
  command('bold','Bold','<b>B</b>');command('italic','Italic','<i>I</i>');command('underline','Underline','<u>U</u>');
  command('strike','Strikethrough','<s>S</s>').title='Strikethrough (Ctrl+Shift+X)';
  const scriptButtons=[];
  for(const [value,label,html]of [['sub','Subscript','x<sub>2</sub>'],['super','Superscript','x<sup>2</sup>']]){const button=document.createElement('button');button.type='button';button.dataset.textScript=value;button.dataset.textFormat='script';button.setAttribute('aria-label',label);button.title=label;button.innerHTML='<span style="font-family:Georgia,serif;font-size:20px;line-height:1">'+html+'</span>';button.onpointerdown=event=>event.preventDefault();button.onclick=()=>window.TextScriptTools?.toggle(value);row.append(button);scriptButtons.push(button);}
  // In the Select tool, text tools are hidden unless a text box is open for typing (same rule as controlApplicable).
  function textToolsHiddenByTool(){return !!window.CanvasHomeTools?.isSelectActive?.()&&!document.getElementById('canvasTextEditor')?.isConnected;}
  function markHidden(button,hidden){button.disabled=hidden;button.classList.toggle('unavailable-tool',hidden);}
  function syncScriptButtons(){const editor=document.getElementById('canvasTextEditor'),index=editor?Number(editor.dataset.elementIndex):null,objects=index!==null?[editing?.elements?.[index]]:editingTargets(),usable=objects.length>0&&objects.every(e=>window.TextScriptTools?.supported(e)),state=window.TextScriptTools?.currentState()||'none';for(const button of scriptButtons){markHidden(button,!usable||textToolsHiddenByTool());;button.setAttribute('aria-pressed',state==='mixed'?'mixed':String(state===button.dataset.textScript));button.classList.toggle('is-active',state===button.dataset.textScript);}}
  for(const name of ['editor-selection-changed','preview-updated','selectionchange'])document.addEventListener(name,syncScriptButtons);queueMicrotask(syncScriptButtons);
  command('text_inverse','White text on black','<b>W</b>');command('text_wrap','Wrap text within its box or table cell','<svg viewBox="0 0 24 24" aria-hidden="true"></svg>');command('text_auto_fit','Auto fit text','<svg viewBox="0 0 24 24" aria-hidden="true"></svg>');
  const clearFormatting=document.createElement('button');clearFormatting.type='button';clearFormatting.title='Clear All Formatting';clearFormatting.setAttribute('aria-label','Clear All Formatting');
  clearFormatting.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 16 5-12 5 12M5 11h6"/><path d="m14 20-3-3 6-6 4 4-5 5h-2Z" stroke="#a855b5"/><path d="m14 14 4 4" stroke="#a855b5"/></svg>';
  clearFormatting.onpointerdown=event=>{const editor=document.querySelector('.table-cell-editor');if(editor&&editor.selectionStart!==editor.selectionEnd)event.preventDefault();};
  clearFormatting.onclick=()=>{
    const cellEditor=document.querySelector('.table-cell-editor');if(cellEditor&&cellEditor.selectionStart!==cellEditor.selectionEnd){window.TableTools?.formatTextRange('clear');return;}
    if(!targetIndices().length&&getDataEditIdleDraft()){window.__dataEditDraftText=defaultDataEditDraft();saveStoredDataEditDraft(window.__dataEditDraftText);sync();return;}
    if(!textTargets().length)return;
    const clearCellKeys=[...(window.TableCellSelection?.keys||[])];cellEditor?.blur();
    if(colorPreviewFrame!==null){cancelAnimationFrame(colorPreviewFrame);colorPreviewFrame=null;}pendingTextColors.clear();liveNumericEdit=null;
    readEditorIntoDraft();pushSnapshot();
    for(const object of textTargets()){
      if(object.table_model){const model=object.table_model,keys=clearCellKeys.length?clearCellKeys:model.rows.flatMap((_,r)=>model.columns.map((_,c)=>r+','+c));for(const id of keys){model.cellStyles||={};model.cellStyles[id]={...(model.cellStyles[id]||{}),fontFamily:'Arial',fontSize:11*25.4/72,color:'#111111',bold:false,italic:false,underline:false,strike:false,text_inverse:false,letter_spacing_mm:0,text_opacity:1};if(model.cellTextStyles)delete model.cellTextStyles[id];}window.TableTools?.bake?.(object);continue;}
      for(const key of ['bold','italic','underline','strike','script','text_color','text_background','text_inverse','text_scale_x','text_scale_y','text_width_percent','letter_spacing_mm','line_spacing'])delete object[key];
      object.font_family='Arial';object.font_size_pt=11;
      if(object.table_model){object.table_model.fontSize=11*25.4/72;for(const key of ['bold','italic','underline','strike','text_color','text_background'])delete object.table_model[key];window.TableTools?.bake?.(object);}
    }
    renderEditorElements();drawEditorCanvas();touchEditor();void persistEditor();sync();
  };
  row.append(clearFormatting);
  const firstRowCount=row.childElementCount;
  const paragraphButtons=[
    ['left','Align text left','M3 4H21M3 8H15M3 12H21M3 16H17M3 20H12'],
    ['center','Center text','M3 4H21M6 8H18M3 12H21M5 16H19M7 20H17'],
    ['right','Align text right','M3 4H21M9 8H21M3 12H21M7 16H21M12 20H21'],
    ['justify','Justify text','M3 4H21M3 8H21M3 12H21M3 16H21M3 20H13'],
    ['distributed','Distribute text','M3 5H21M7 2L3 5L7 8M17 2L21 5L17 8M3 12H21M3 16H21M3 20H21']
  ];
  const paragraphGroup=document.createElement('span');
  paragraphGroup.className='format-align-group';
  paragraphGroup.setAttribute('role','group');
  paragraphGroup.setAttribute('aria-label','Paragraph alignment');
  row.append(paragraphGroup);
  for(const [value,label,path] of paragraphButtons){
    command('text_align',label,'<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="'+path+'"/></svg>',value);
    paragraphGroup.append(row.querySelector('button[aria-label="'+label+'"]'));
  }
  const lineStyleField=input('line_style','Line style','text',[['solid','Solid'],['dot','Dot'],['dash','Dash'],['erase','Erase']],false);const thicknessField=input('thickness_mm','Line thickness','number',null,false);
  // BarTender-style menus: dash swatches and pt presets. The hidden select stays as the legacy value holder.
  const lineMenusReady=!!(window.LineMenus&&window.LineDash);
  if(lineMenusReady)lineStyleField.hidden=true;
  const dashIndex=()=>{const e=targets()[0];if(!e)return 0;if(e.table_model)return ({Solid:0,Dashed:2,Dash:2,Dotted:7,Dot:7,Erase:-1})[e.table_model.lineStyle]??0;return window.LineDash.selectedIndex(e);};
  const dashUi=lineMenusReady?window.LineMenus.dashPicker(window.LineDash.DASHES,dashIndex,index=>change('dash_pattern',index,false)):null;
  if(dashUi)lineStyleField.closest('label').append(dashUi.button);
  const compoundUi=lineMenusReady&&window.LineCompound?window.LineMenus.compoundPicker(window.LineCompound.COMPOUNDS,()=>window.LineCompound.keyOf(targets()[0]),key=>change('compound',key,false)):null;
  if(compoundUi)lineStyleField.closest('label').append(compoundUi.button);
  const minLineMm=25.4/(Number(editing?.dpi)||203);
  const widthArrow=lineMenusReady?window.LineMenus.widthPicker(thicknessField,()=>{const e=targets()[0];return Number(e?.table_model?e.table_model.stroke:e?.thickness_mm)||.3;},mm=>change('thickness_mm',Math.max(mm,25.4/(Number(editing?.dpi)||203)),false),minLineMm):null;
  // The width presets arrow is gone: the value is typed, and its unit is shown after it.
  {const suffix=document.createElement('span');suffix.className='format-unit-suffix';suffix.textContent=thicknessUnit;suffix.setAttribute('aria-hidden','true');thicknessField.closest('label').append(suffix);const unitStyle=document.createElement('style');unitStyle.textContent='.format-unit-suffix{margin-left:3px;font-size:12px;color:var(--muted,#667085);user-select:none}';document.head.append(unitStyle);}
  const lines=[document.createElement('div'),document.createElement('div')];
  lines.forEach(line=>line.className='text-format-line');
  [...row.children].forEach((control,index)=>lines[index<firstRowCount?0:1].append(control));
  const controlLabel=node=>{
    if(!node)return '';
    if(node.getAttribute?.('aria-label'))return node.getAttribute('aria-label');
    const inner=node.querySelector?.('[aria-label]');
    return inner?.getAttribute('aria-label')||'';
  };
  // Balance the two ribbon rows: alignment, width and vertical alignment stay on the second row.
  const canvasHomeToolIcon=label=>{
    const raw=window.RibbonColorIcons?.iconForLabel?.(label)||'';
    return String(raw).replace('<svg ','<svg class="ribbon-color-icon" ');
  };
  const selectBtn=document.createElement('button');
  selectBtn.type='button';
  selectBtn.className='canvas-select-tool-toggle canvas-home-tool-toggle';
  selectBtn.title='Select (mouse) (A)';
  selectBtn.setAttribute('aria-label','Select (mouse)');
  selectBtn.setAttribute('aria-keyshortcuts','A');
  selectBtn.setAttribute('aria-pressed','true');
  selectBtn.innerHTML=canvasHomeToolIcon('Select (mouse)');
  selectBtn.oncontextmenu=event=>{event.preventDefault();event.stopPropagation();};
  selectBtn.onclick=event=>{window.CanvasHomeTools?.activateSelect?.();if(event.detail>0)selectBtn.blur();};
  const dataEditBtn=document.createElement('button');
  dataEditBtn.type='button';
  dataEditBtn.className='data-edit-tool-toggle canvas-home-tool-toggle';
  dataEditBtn.title='Data Edit (T)';
  dataEditBtn.setAttribute('aria-label','Data Edit');
  dataEditBtn.setAttribute('aria-keyshortcuts','T');
  dataEditBtn.setAttribute('aria-pressed','false');
  dataEditBtn.innerHTML=canvasHomeToolIcon('Data Edit');
  dataEditBtn.oncontextmenu=event=>{event.preventDefault();event.stopPropagation();};
  dataEditBtn.onclick=event=>{window.DataEditTool?.toggle();if(event.detail>0)dataEditBtn.blur();};
  lines[1].prepend(dataEditBtn);
  lines[1].prepend(selectBtn);
  row.replaceChildren(lines[0],lines[1]);
  function dataEditIdleForObjectTools(){return !!window.CanvasHomeTools?.isDataEditIdleForObjectTools?.();}
  function syncLineMenus(){if(!dashUi||!widthArrow)return;const idle=dataEditIdleForObjectTools();const selected=targets(),usable=!idle&&!!selected.length&&selected.every(item=>supportsControl(item,'line_style'));dashUi.button.disabled=!usable;widthArrow.disabled=!usable;if(usable)dashUi.refresh();if(compoundUi){const compoundable=usable&&selected.every(item=>!item.table_model&&!item.shape_preset&&['line','box','ellipse'].includes(item.type));compoundUi.button.disabled=!compoundable;if(compoundable)compoundUi.refresh();}}
  function disableControlField(field){field.disabled=true;field.classList.add('unavailable-tool');field.closest('label')?.classList.add('unavailable-tool');if(field.tagName==='BUTTON'){field.setAttribute('aria-pressed','false');field.classList.remove('is-active');}}
  function sync(){
    syncLineMenus();
    const dataEditToggle=document.querySelector('.data-edit-tool-toggle');
    if(dataEditToggle){
      const active=!!window.DataEditTool?.isActive?.();
      dataEditToggle.setAttribute('aria-pressed',String(active));
      dataEditToggle.classList.toggle('is-active',active);
    }
    const selectToggle=document.querySelector('.canvas-select-tool-toggle');
    if(selectToggle){
      const active=!!window.CanvasHomeTools?.isSelectActive?.();
      selectToggle.setAttribute('aria-pressed',String(active));
      selectToggle.classList.toggle('is-active',active);
    }
    const cellEditor=document.querySelector('.table-cell-editor'),hasCellTextSelection=!!(cellEditor&&cellEditor.selectionStart!==cellEditor.selectionEnd);
    markHidden(clearFormatting,!hasCellTextSelection&&((!textRibbonTargets().length&&!editingTargets().filter(hasText).length)||textToolsHiddenByTool()));
    const rangeSelection=inlineRangeTarget();
    for(const c of controls){
      const e=ribbonControlElement(c),selected=editingTargets();
      if(requiresTextFormatting(c,e)&&!textFormattingActive()&&!controlApplicable(c,selected)){disableControlField(c.field);if(c.key==='font_family')syncFontFamilyTrigger(c.field,true);continue;}
      c.field.disabled=!controlApplicable(c,selected);
      if(c.key==='font_family')syncFontFamilyTrigger(c.field,c.field.disabled);
      if(c.field.disabled&&c.field.tagName==='BUTTON'){c.field.setAttribute('aria-pressed','false');c.field.classList.remove('is-active');}
      c.field.classList.toggle('unavailable-tool',c.field.disabled);
      c.field.closest('label')?.classList.toggle('unavailable-tool',c.field.disabled);
      if(!e||c.field.disabled)continue;
      if(c.field.classList?.contains('format-font-size-step')){c.field.removeAttribute('aria-pressed');c.field.classList.remove('is-active');continue;}
      if(c.field.tagName==='BUTTON'){let pressed=c.value===undefined?!!e[c.key]:(c.key==='text_align'&&e.type==='text'?e.text_align||'left':e[c.key])===c.value;if(rangeSelection&&e===rangeSelection.element&&window.TextRuns.BOOLEAN_KEYS.includes(c.key))pressed=window.TextRuns.allHave(rangeSelection.element.text_runs,rangeSelection.element,c.key,rangeSelection.start,rangeSelection.end);else if(c.value===undefined&&e.type==='text'&&e.text_runs?.length&&window.TextRuns?.BOOLEAN_KEYS.includes(c.key))pressed=window.TextRuns.allHave(e.text_runs,e,c.key,0,String(e.text??'').length);if(c.key==='text_align'&&(e===window.__dataEditDraftText||e===window.__dataEditNewTextElement)&&c.value==='left'&&!window.__dataEditAlignChosen)pressed=false;if(c.key==='text_align'&&(linearBarcode(e)||e?.barcode_spec))pressed=(e.hri_align||e.text_align||'left')===c.value;if(e.table_model&&['text_wrap','text_auto_fit'].includes(c.key)){const keys=editorSelection.size<=1?[...(window.TableCellSelection?.keys||[])]:[],fallback=c.key==='text_wrap',states=keys.map(id=>{const [r,col]=id.split(',').map(Number);return !!(window.TableDesign?.cell(e.table_model,r,col)?.[c.key]??e[c.key]??fallback);});pressed=states.length?states.every(Boolean):!!(e[c.key]??fallback);}if(e.table_model&&['bold','italic','underline','strike'].includes(c.key)){const model=e.table_model,keys=[...(window.TableCellSelection?.keys||[])],ids=keys.length?keys:model.rows.flatMap((_,r)=>model.columns.map((_,col)=>r+','+col));pressed=ids.length>0&&ids.every(id=>{const [r,col]=id.split(',').map(Number);return !!window.TableTools?.cellTextAppearance?.(e,model,r,col)[c.key];});}c.field.setAttribute('aria-pressed',String(pressed));c.field.classList.toggle('is-active',pressed);continue;}
      if(document.activeElement===c.field||hasCellTextSelection&&['font_family','font_size_pt','bold','italic','underline','strike','stroke_color','fill_color','text_inverse'].includes(c.key))continue;
      let key=c.key;
      if(hasCellTextSelection&&(key==='stroke_color'||key==='fill_color')){key=key==='stroke_color'?'text_color':'text_background';const label=key==='text_color'?'Text color':'Text background';c.field.title=label;c.field.setAttribute('aria-label',label);const wrapper=c.field.closest('label');if(wrapper)wrapper.title=label;}
      else if((key==='stroke_color'||key==='fill_color')&&usesTextColors(e)){key=key==='stroke_color'?'text_color':'text_background';const label=key==='text_color'?'Text color':'Text background';c.field.title=label;c.field.setAttribute('aria-label',label);const wrapper=c.field.closest('label');if(wrapper)wrapper.title=label;}
      else if(key==='stroke_color'||key==='fill_color'){const label=key==='stroke_color'?'Outline / line color':'Object fill';c.field.title=label;c.field.setAttribute('aria-label',label);const wrapper=c.field.closest('label');if(wrapper)wrapper.title=label;}
      const defaults={font_family:'Arial',font_size_pt:(Number(e.height_mm)||3)*.9*72/25.4,text_color:'#111111',text_background:'#ffffff',text_box_width_mm:30,text_box_height_mm:10,line_spacing:1.2,vertical_align:'top',stroke_color:'#111111',fill_color:'#ffffff',barcode_fill_scope:'all',line_style:'solid',thickness_mm:.3};
      let value=e[key]??defaults[key]??'';
      if(rangeSelection&&e===rangeSelection.element&&(key==='font_size_pt'||key==='font_family')){const own=window.TextRuns.valueAt(rangeSelection.element.text_runs,rangeSelection.element,key,rangeSelection.start);if(own!==undefined&&own!=='')value=own;}
      if(e.table_model){if(c.key==='font_size_pt')value=Number(e.table_model.fontSize)*72/25.4;if(c.key==='fill_color')value=e.table_model.fill||'#ffffff';if(c.key==='stroke_color')value=e.table_model.border||'#000000';if(c.key==='line_style')value=({Solid:'solid',Dash:'dash',Dashed:'dash',Dot:'dot',Dotted:'dot',Erase:'erase'})[e.table_model.lineStyle]||'solid';if(c.key==='thickness_mm')value=e.table_model.stroke??.3;}
      if(linearBarcode(e)){if(c.key==='text_box_width_mm'||c.key==='text_box_height_mm')value=dimensions(e)?.[c.key==='text_box_width_mm'?'w':'h']??value;if(c.key==='line_spacing')value=e.hri_gap_mm??.6;}
      if(c.noColor)c.noColor.hidden=value!=='none';if(c.key==='thickness_mm')value=mmToUnit(value,thicknessUnit,editing?.dpi);else if(c.field.dataset.measureUnit==='system')value=mmToUnit(value,measureUnit(),editing?.dpi);if(c.key==='thickness_mm'){const step=String(mmToUnit(25.4/(Number(editing?.dpi)||203),thicknessUnit,editing?.dpi));c.field.min='0';c.field.step=step;c.field.max=String(mmToUnit(100,thicknessUnit,editing?.dpi));}
      const numeric=Number(value);c.field.value=c.field.type==='number'&&Number.isFinite(numeric)?formatDisplayNumber(numeric,c.field.step):value;if(c.key==='thickness_mm')c.field.defaultValue=c.field.value;
    }
  }
  window.__editorWordHotkeyContext=()=>({
    editing:typeof editing!=='undefined'?editing:null,
    textTargets,
    supportsControl,
    change,
    toggleFormattingShortcut,
    openFontDialog:index=>window.openObjectProperties?.(index,'Font'),
  });
  document.addEventListener('preview-updated',sync);document.addEventListener('selectionchange',()=>{if(document.activeElement?.id==='canvasTextEditor')requestAnimationFrame(sync);});document.addEventListener('editor-selection-changed',sync);document.addEventListener('data-edit-mode-changed',sync);document.addEventListener('canvas-home-tool-changed',sync);document.addEventListener('pointerup',()=>queueMicrotask(sync));sync();queueMicrotask(()=>{window.RibbonColorIcons?.apply?.(document);window.CanvasHomeTools?.syncButtons?.();});
  const style=document.createElement('style');style.textContent='.text-format-tools[hidden]{display:none!important}.text-format-tools{flex:0 0 auto;min-width:min-content;max-width:none;width:max-content}.text-format-row{display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:4px;min-height:68px;height:68px;width:100%;min-width:0;flex:1 1 auto}.text-format-line{display:flex;align-items:center;justify-content:flex-start;gap:3px;width:100%;min-width:0;min-height:32px;height:32px;white-space:nowrap;overflow:visible}.text-format-line:first-child{box-sizing:border-box;min-height:36px;height:36px;padding-top:2px;overflow-x:auto;overflow-y:visible;scrollbar-width:none;-ms-overflow-style:none}.text-format-line:first-child::-webkit-scrollbar{display:none}.text-format-line:last-child{flex-wrap:wrap;row-gap:3px;height:auto;min-height:32px;max-height:none;overflow:visible}#ribbon-home{display:flex;flex-wrap:nowrap;align-items:stretch;overflow-x:auto;overflow-y:visible;min-width:0;overscroll-behavior-x:contain;scrollbar-width:thin;padding:2px 0}#ribbon-home>.ribbon-group:not(.text-format-tools){flex:0 0 auto}#ribbon-home>.text-format-tools{border-right:1px solid var(--border,#d8dee6)}.text-format-row input,.text-format-row select,.text-format-row button{box-sizing:border-box}.text-format-row label{display:flex;align-items:center;gap:2px;font-size:11px}.text-format-row label.format-thickness-control{flex:0 0 auto;margin-left:8px;gap:4px}.text-format-row .format-unit-hint{flex:0 0 auto;white-space:nowrap}.text-format-row input,.text-format-row select{height:30px;padding:3px;border:1px solid var(--border,#cbd5e1);border-radius:3px;background:var(--card,#fff);color:var(--text,#1f2937);font:12px Segoe UI,sans-serif}.text-format-row input[type=number]{width:55px}.text-format-row input[aria-label="Line thickness"]{width:90px}.text-format-row input[type=color]{width:32px;padding:2px}.text-format-row label.format-fill-color{position:relative}.text-format-row .format-no-color-indicator{position:absolute;left:10px;top:8px;width:12px;height:12px;pointer-events:none}.text-format-row .format-no-color-indicator[hidden]{display:none}.text-format-row .format-no-color-indicator svg{display:block;width:100%;height:100%}.text-format-row label.format-font-label{flex:0 0 210px!important;width:210px!important;min-width:210px!important;max-width:min(210px,42vw)!important;box-sizing:border-box}.text-format-row label.format-font-label .format-font-shell{flex:1 1 auto;width:100%!important;min-width:0;max-width:none}.text-format-row label.format-font-label .format-font-trigger{width:100%!important;min-width:0;max-width:none;box-sizing:border-box}.text-format-row .format-font-native{width:0!important;height:0!important;position:absolute!important;pointer-events:none!important;opacity:0!important}.text-format-row select[aria-label="Barcode fill area"]{width:112px}.text-format-row button{height:30px;min-width:28px;padding:4px;border:1px solid transparent;background:transparent;color:var(--text,#1f2937);border-radius:3px;cursor:pointer}.text-format-row button svg{width:20px;height:20px;display:block}.text-format-row button:disabled,.text-format-row input:disabled,.text-format-row select:disabled,.text-format-row .format-font-trigger:disabled{opacity:.4;cursor:default}';
  style.textContent+='.text-format-row button.canvas-home-tool-toggle{box-sizing:border-box;height:30px;padding:4px;border-radius:3px}.text-format-row button.canvas-home-tool-toggle.canvas-home-tool-labeled{display:inline-flex;align-items:center;gap:4px;flex:0 0 auto;width:auto;min-width:0;max-width:none;padding:2px 7px 2px 4px}.text-format-row button.canvas-home-tool-labeled .canvas-home-tool-glyph{display:grid;place-items:center;flex:0 0 18px;width:18px;height:18px}.text-format-row button.canvas-home-tool-labeled .canvas-home-tool-glyph svg{display:block;width:18px;height:18px;margin:0}.text-format-row button.canvas-home-tool-labeled .canvas-home-tool-label{font:600 10px/1.1 "Segoe UI",sans-serif;letter-spacing:-.02em;color:var(--text,#1f2937);white-space:nowrap}';
  style.textContent+='.text-format-row button.format-no-fill{font:400 11px "Segoe UI",sans-serif;white-space:nowrap}';
  style.textContent+='.text-format-row label.format-size-label{gap:1px;align-items:center;height:30px;flex:0 0 auto;margin:0}.text-format-row label.format-size-label input.format-size{width:48px}.text-format-row .format-font-size-steps{display:inline-flex;align-items:center;align-self:center;flex:0 0 auto;gap:2px;height:30px;margin:0 0 0 1px;padding-left:2px;border-left:0}.text-format-row button.format-font-size-step{box-sizing:border-box!important;display:inline-grid!important;place-items:center!important;flex:0 0 30px!important;width:30px!important;min-width:30px!important;max-width:30px!important;height:30px!important;padding:4px!important;margin:0!important;border:1px solid transparent;border-radius:3px;background:transparent}.text-format-row button.format-font-size-step svg{display:block;width:20px;height:20px;margin:0!important}';
  style.textContent+='.text-format-line label:has(input[type=color]),.text-format-row label:has(input[type=color]),.text-format-row .format-no-fill,.text-format-line .format-no-fill,.text-format-row label:has([aria-label="Barcode fill area"]),.text-format-line label:has([aria-label="Barcode fill area"]){display:none!important}';
  style.textContent+='#ribbon-home.ribbon-panel{overflow-y:hidden!important;padding-top:6px!important;padding-bottom:4px!important;box-sizing:border-box!important}.text-format-tools .text-format-row,.text-format-tools .text-format-line{align-items:center!important}';
  style.textContent+='.text-format-row button:not(.format-font-trigger):not(.canvas-home-tool-toggle):not(.format-font-size-step):not(:disabled):not([aria-disabled="true"]):not(.is-active):not([aria-pressed="true"]):hover,.text-format-row button:not(.format-font-trigger):not(.canvas-home-tool-toggle):not(.format-font-size-step):not(:disabled):not([aria-disabled="true"]):not(.is-active):not([aria-pressed="true"]):focus-visible{border-color:transparent!important;color:var(--text,#1f2937)!important;background:transparent!important}.text-format-row button.is-active:not(:disabled):hover,.text-format-row button.is-active:not(:disabled):focus-visible,.text-format-row button[aria-pressed=true]:not(:disabled):hover,.text-format-row button[aria-pressed=true]:not(:disabled):focus-visible{background:#fef9c3!important;border:1px solid #ca8a04!important;color:#111827!important}';
  style.textContent+='.text-format-row button.format-font-trigger:hover,.text-format-row button.format-font-trigger:focus,.text-format-row button.format-font-trigger:focus-visible,.text-format-row button.format-font-trigger:active{border:1px solid var(--border,#cbd5e1)!important;background:var(--card,#fff)!important;color:var(--text,#1f2937)!important;box-shadow:none!important;outline:none!important}.text-format-row button.format-font-trigger[aria-expanded=true]{border-color:var(--accent,#16a34a)!important}';
  style.textContent+='.edbar #ribbon-home .text-format-row button:not(.format-font-trigger):not(.canvas-home-tool-toggle):not(.format-font-size-step):not(:disabled):not([aria-disabled="true"]):not(.is-active):not([aria-pressed="true"]):hover,.edbar #ribbon-home .text-format-row button:not(.format-font-trigger):not(.canvas-home-tool-toggle):not(.format-font-size-step):not(:disabled):not([aria-disabled="true"]):not(.is-active):not([aria-pressed="true"]):focus,.edbar #ribbon-home .text-format-row button:not(.format-font-trigger):not(.canvas-home-tool-toggle):not(.format-font-size-step):not(:disabled):not([aria-disabled="true"]):not(.is-active):not([aria-pressed="true"]):focus-visible,.edbar #ribbon-home .text-format-row button:not(.format-font-trigger):not(.canvas-home-tool-toggle):not(.format-font-size-step):not(:disabled):not([aria-disabled="true"]):not(.is-active):not([aria-pressed="true"]):active{border-color:transparent!important;color:var(--text,#1f2937)!important;background:transparent!important;box-shadow:none!important;outline:none!important}';
  style.textContent+='.edbar #ribbon-home .text-format-row button.format-font-trigger:hover,.edbar #ribbon-home .text-format-row button.format-font-trigger:focus,.edbar #ribbon-home .text-format-row button.format-font-trigger:focus-visible,.edbar #ribbon-home .text-format-row button.format-font-trigger:active{border:1px solid var(--border,#cbd5e1)!important;background:var(--card,#fff)!important;color:var(--text,#1f2937)!important;box-shadow:none!important;outline:none!important}';
  style.textContent+='.edbar #ribbon-home .text-format-row button.is-active,.edbar #ribbon-home .text-format-row button[aria-pressed=true],.edbar #ribbon-home .text-format-row button.is-active:not(:disabled):hover,.edbar #ribbon-home .text-format-row button[aria-pressed=true]:not(:disabled):hover,.edbar #ribbon-home .text-format-row button.is-active:focus-visible,.edbar #ribbon-home .text-format-row button[aria-pressed=true]:focus-visible{background:#fef9c3!important;border:1px solid #ca8a04!important;border-color:#ca8a04!important;color:#111827!important;box-shadow:none!important;outline:none!important}';
  style.textContent+='.format-align-group{display:inline-flex;align-items:center;gap:2px;flex:0 0 auto;padding:1px 2px;border:1px solid var(--border,#d8dee6);border-radius:4px;background:color-mix(in srgb,var(--card,#fff) 92%,#eef2f6)}.format-align-group>button{min-width:26px}';
  style.textContent+='#previewFrame.is-canvas-select-mode:not(.is-data-edit-mode) .canvaswrap,#previewFrame.is-canvas-select-mode:not(.is-data-edit-mode) .canvaswrap>svg{cursor:default}#previewFrame.is-data-edit-mode .canvaswrap > svg{cursor:text}#previewFrame.is-data-edit-mode .canvaswrap > svg.is-data-edit-mode .hit[data-hit]{cursor:text}';
  style.textContent+='#previewFrame.is-data-edit-mode .canvaswrap>svg [data-editor-overlay] .sel,#previewFrame.is-data-edit-mode .canvaswrap>svg [data-editor-overlay] .handle-dot,#previewFrame.is-data-edit-mode .canvaswrap>svg [data-editor-overlay] .handle-hit,#previewFrame.is-data-edit-mode .canvaswrap>svg [data-editor-overlay] .rotation-hit,#previewFrame.is-data-edit-mode .canvaswrap>svg [data-editor-overlay] .line-controls,#previewFrame.is-data-edit-text-editing .canvaswrap>svg [data-editor-overlay],#previewFrame.is-data-edit-mode:has(#canvasBarcodeEditor) .canvaswrap>svg [data-editor-overlay]{visibility:hidden!important;pointer-events:none!important}';
  style.textContent+='#previewFrame.is-canvas-text-editing #canvasTextEditor:not(.canvas-native-caret){caret-color:transparent!important}#canvasTextEditor::selection{background:rgba(59,130,246,.35)}';
  style.textContent+='.text-format-row button.is-active,.text-format-row button[aria-pressed=true]{position:relative;z-index:1;box-sizing:border-box!important;background:#fef9c3!important;border:1px solid #ca8a04!important;border-color:#ca8a04!important;border-radius:3px!important;color:#111827!important;outline:none!important;box-shadow:none!important}';
  style.textContent+='.text-format-row button:focus:not(:focus-visible):not([aria-pressed=true]):not(.is-active){outline:none;box-shadow:none;border-color:transparent}';
  style.textContent+='.text-format-row button.canvas-home-tool-toggle:focus,.text-format-row button.canvas-home-tool-toggle:focus-visible{outline:none;box-shadow:none}';
  style.textContent+='.text-format-row button[aria-pressed=true]:not(.canvas-home-tool-labeled){display:inline-grid!important;place-items:center!important;flex:0 0 30px!important;width:30px!important;min-width:30px!important;max-width:30px!important;height:30px!important;padding:4px!important}';
  style.textContent+='.text-format-row button[aria-label="White text on black"]{display:inline-grid!important;place-items:center!important;flex:0 0 30px!important;width:30px!important;min-width:30px!important;max-width:30px!important;height:30px!important;padding:4px!important}';
  style.textContent+='.text-format-row button[data-text-format],.text-format-row button:has(>svg){box-sizing:border-box!important;display:inline-grid!important;place-items:center!important;flex:0 0 30px!important;width:30px!important;min-width:30px!important;max-width:30px!important;height:30px!important;padding:4px!important}.text-format-row button[data-text-format]>*{margin:0!important}';
  style.textContent+='#previewFrame.is-data-edit-text-editing [data-overflow-highlight]{display:none!important}';
  style.textContent+='.preview-pane.is-data-edit-mode,#previewFrame.is-data-edit-mode,#previewFrame.is-data-edit-mode .canvaswrap{cursor:text}#previewFrame.is-data-edit-mode .canvaswrap>svg .hit[data-hit]{cursor:text!important}';
  document.head.append(style);
  document.addEventListener('pointerdown',event=>{
    const row=document.querySelector('#ribbon-home .text-format-row');
    if(!row)return;
    const active=document.activeElement;
    if(!active||active.tagName!=='BUTTON'||!row.contains(active))return;
    if(event.target.closest('#ribbon-home .text-format-row')||event.target.closest('.ocm-home-format'))return;
    active.blur();
  },true);
})();
