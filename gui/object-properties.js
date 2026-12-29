'use strict';
(() => {
  const displayMeasurement=value=>{const n=Number(value);return Number.isFinite(n)?Number(n.toFixed(2)):value;};
  const dialog=document.createElement('dialog');dialog.id='objectProperties';
  dialog.innerHTML='<header><strong></strong><button type="button" aria-label="Close">×</button></header><div class="op-layout"><nav aria-label="Property pages"></nav><main><form></form><fieldset><legend>Preview</legend><div class="op-preview"></div></fieldset><p class="op-error" role="alert"></p></main></div><p class="op-source-problem" role="status"></p>';
  document.body.append(dialog);
  const style=document.createElement('style');style.textContent='#objectProperties.object-properties-compact{width:min(560px,92vw)!important;height:min(470px,calc(100dvh - 24px))!important;max-height:calc(100dvh - 24px)!important}#objectProperties{width:min(892px,95vw);padding:0;border:1px solid var(--border);border-radius:7px;background:var(--card);color:var(--text)}#objectProperties::backdrop{background:#0006}#objectProperties header{display:flex;align-items:center;gap:8px;padding:12px;border-bottom:1px solid var(--border)}#objectProperties header strong{flex:1}#objectProperties button{padding:6px 12px;border:1px solid var(--border);background:var(--card);color:var(--text);border-radius:3px;cursor:pointer}#objectProperties .op-layout{display:grid;grid-template-columns:256px 1fr;min-height:430px;max-height:72vh}#objectProperties nav{border-right:1px solid var(--border);padding:10px;overflow:auto}#objectProperties nav button{display:flex;align-items:center;gap:9px;width:100%;min-height:34px;box-sizing:border-box;text-align:left;margin-bottom:5px;padding:6px 9px;border-radius:6px;border-color:transparent;background:transparent;color:var(--text)}#objectProperties nav button:hover{background:#f2f7f4}#objectProperties nav button[aria-selected=true]{background:#e8f8ec;color:#166534;border-color:#b7e4c7}#objectProperties nav button svg{width:16px;height:16px;flex:0 0 16px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}#objectProperties nav button span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#objectProperties main{padding:15px;overflow:auto}#objectProperties label{display:grid;grid-template-columns:145px 1fr;align-items:center;gap:10px;margin:10px 0}#objectProperties input,#objectProperties select,#objectProperties textarea{width:100%;box-sizing:border-box;padding:6px;color:var(--text);background:var(--card);border:1px solid var(--border)}#objectProperties input[type=checkbox]{width:auto;justify-self:start}#objectProperties fieldset{border:1px solid var(--border);margin-top:18px}.op-preview{height:210px;display:flex;justify-content:center;align-items:center;background:white;overflow:hidden}.op-preview svg{max-width:100%;max-height:100%}.op-error{color:#c62828}.op-font-tabs{display:flex;gap:4px;border-bottom:1px solid var(--border);margin-bottom:14px}.op-font-tabs button[aria-pressed=true]{background:#e8f8ec;color:#166534;border-color:#16a34a}.op-font-lists{display:grid;grid-template-columns:minmax(160px,1fr) 110px 80px;gap:8px}.op-font-lists label{display:flex!important;flex-direction:column;align-items:stretch!important;gap:4px!important;margin:4px 0!important}.op-font-lists select{height:145px}.op-font-style-controls{display:grid;grid-template-columns:1fr 1fr;gap:0 12px}.op-font-style-controls label{grid-template-columns:145px 1fr!important}.op-font-summary{font-size:12px;color:#64748b;margin:10px 0}';document.head.append(style);
  const propertiesLayoutStyle=document.createElement('style');
  propertiesLayoutStyle.textContent='#objectProperties[open]{display:flex;flex-direction:column;box-sizing:border-box;height:min(720px,calc(100dvh - 24px));max-height:calc(100dvh - 24px);overflow:hidden}#objectProperties>header{flex-shrink:0;background:var(--card,#fff)}#objectProperties .op-layout{flex:1 1 auto;grid-template-columns:256px minmax(0,1fr);min-width:0;min-height:0;max-height:none;overflow:hidden}#objectProperties .op-layout>nav,#objectProperties .op-layout>main{min-width:0;min-height:0;overflow:auto;overscroll-behavior:contain}#objectProperties nav.op-object-tree{display:flex;flex-direction:column;overflow:hidden}#objectProperties nav.op-object-tree>.op-tree-scroll{flex:1 1 auto;min-height:0;overflow:auto}#objectProperties nav.op-object-tree>.ose-toolbar{flex:none;position:static;width:100%;margin:0;border-top:1px solid #e2e8f0;background:#f8fafc}#objectProperties main>fieldset{min-width:0}';
  propertiesLayoutStyle.textContent+='#objectProperties nav>.op-tree-view-toolbar{display:flex;gap:6px;box-sizing:border-box;flex:0 0 auto;padding:8px;border-bottom:1px solid var(--border,#d7dee8);margin-bottom:5px}#objectProperties nav .op-tree-view-toolbar button{width:28px;height:26px;min-height:26px;padding:4px;margin:0;justify-content:center;border:1px solid transparent;border-radius:4px}#objectProperties nav .op-tree-view-toolbar button:hover{background:#f0f8f3}#objectProperties nav .op-tree-view-toolbar button[aria-pressed=true]{background:#e8f8ec;color:#166534;border-color:#86d5a0}#objectProperties nav .op-tree-view-toolbar button:focus-visible{outline:2px solid #16a34a;outline-offset:1px}';
  propertiesLayoutStyle.textContent+='#objectProperties .op-source-problem{flex:none;margin:0;max-height:30%;overflow:auto;box-sizing:border-box;background:#fffbeb;color:#92400e;font:13px/1.4 "Segoe UI",system-ui,sans-serif;overflow-wrap:anywhere;white-space:pre-line}#objectProperties .op-source-problem:not(:empty){padding:8px 14px;border-top:1px solid #f59e0b}';
  document.head.append(propertiesLayoutStyle);
  let treeViewMode='single';
  window.resetObjectPropertiesView=()=>{treeViewMode='single';};
  let draft,index,page,generation=0,sourceSession=null,sourceEditor=null,sourceState={},documentDraft=null,sourceStates={},propertyPageEditor=null;
  document.addEventListener('measurement-unit-changed',()=>{if(dialog.open&&draft)render();});
  function sourceCandidate(){
    const document=sourceSession?sourceSession.draft:documentDraft?documentDraft.getDocument():(window.DatabaseImport?.connections?.storage?.clone||structuredClone)(editing);
    document.elements[index]=structuredClone(draft);window.SourceModel?.reconcileInPlace(document);return document;
  }
  function ensureSourceSession(){
    if(!sourceSession){sourceSession=window.SourceSession.createSession(sourceCandidate());draft=sourceSession.draft.elements[index];}
    else sourceSession.update(document=>{document.elements[index]=structuredClone(draft);});
    return sourceSession;
  }
  const note=dialog.querySelector('.op-source-problem');
  // Why the value of the object that is shown cannot be used. It stays there on every page until the value can be used.
  const showNote=text=>{if(note.textContent!==text)note.textContent=text;};
  const problemsOf=(document,data)=>window.SourceProblems?.find(document,data)||[],plain=message=>window.SourceProblems?.plain(message)??message;
  const linear=['barcode128','code39','code93','ean13'],barcodes=[...linear,'qrcode','datamatrix'];
  const form=dialog.querySelector('form'),nav=dialog.querySelector('nav'),error=dialog.querySelector('.op-error');
  const sectionIconPaths={"Object":"<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><path d=\"M3 9h18M9 9v12\"/>","Position":"<path d=\"M3 3v18h18M3 7h4M3 11h3M3 15h4M7 21v-4M11 21v-3M15 21v-4\"/><path d=\"M14 4v10M9 9h10\"/>","Symbology and Size":"<g fill=\"currentColor\" stroke=\"none\"><rect x=\"3\" y=\"4\" width=\"2\" height=\"16\"/><rect x=\"6\" y=\"4\" width=\"1\" height=\"16\"/><rect x=\"9\" y=\"4\" width=\"3\" height=\"16\"/><rect x=\"14\" y=\"4\" width=\"1\" height=\"16\"/><rect x=\"17\" y=\"4\" width=\"2\" height=\"16\"/><rect x=\"21\" y=\"4\" width=\"1\" height=\"16\"/></g>","Human Readable":"<path d=\"M3 3v9M6 3v9M10 3v9M12 3v9M17 3v9M21 3v9\"/><path data-icon-digits=\"123\" d=\"m3 17 2-2v7M3 22h4M10 16c0-2 5-2 5 0 0 2-5 3-5 6h5M18 15h4l-3 3c4-1 4 4 0 4h-1\"/>","Font":"<path d=\"M4 20 11 4h2l7 16M7 14h10M2 20h7M15 20h7M9 4h6\"/>","Auto Fit":"<rect x=\"6\" y=\"6\" width=\"12\" height=\"12\" rx=\"1\"/><path d=\"M9 15l3-6 3 6M10 13h4M2 8V2h6M16 2h6v6M22 16v6h-6M8 22H2v-6\"/>","Border":"<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"1\"/><rect x=\"7\" y=\"7\" width=\"10\" height=\"10\" stroke-dasharray=\"2 2\"/>","Data Sources":"<ellipse cx=\"12\" cy=\"5\" rx=\"8\" ry=\"3\"/><path d=\"M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0\"/>","Data Type":"<path d=\"m8 5-5 7 5 7M16 5l5 7-5 7M14 4l-4 16\"/>","Transforms":"<path d=\"M4 7h15l-3-3M20 17H5l3 3M6 7l3 3M18 17l-3-3\"/>","Text Format":"<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"1\"/><path d=\"M6 7h7M9.5 7v10M7 17h5M16 7h2M16 11h2M16 15h2\"/>","Size":"<path d=\"M4 20V4h16M8 16V8h8v8z\"/>","Line":"<path d=\"m5 19 14-14M5 19h4M19 5v4\"/>","Picture":"<rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"2\"/><circle cx=\"8\" cy=\"9\" r=\"1.5\"/><path d=\"m4 17 5-5 4 4 3-3 4 4\"/>"};
  const field=(key,label,kind='number',options)=>({key,label,kind,options});
  function barcodeSampleText(bcid){
    return window.ObjectPropertiesSymbology?.sampleTextForBcid?.(bcid)||({code128:'12345678',code39:'CODE39',code93:'CODE93',ean13:'5901234123457',qrcode:'QR Code',datamatrix:'DM123456',pdf417:'PDF417',azteccode:'AZTEC123'})[bcid]||'12345678';
  }
  async function encodeCatalogBarcode(target,data){
    if(!target.barcode_spec)return target;
    const original=String(target.barcode_spec.text??''),mode=target.data_transform||'none';
    let value='';
    if(Array.isArray(target.dataSourceRefs)){try{value=window.ObjectData.encodingText(target,data||{},true);}catch{value='';}}
    else value=(target.data_prefix||'')+(mode==='trim'?original.trim():mode==='upper'?original.toUpperCase():mode==='lower'?original.toLowerCase():original)+(target.data_suffix||'');
    value=String(value||'').trim()||String(target.sourceTextSnapshot||target.barcode_spec?.text||target.text||'').trim();
    const showText=!target.font_family&&target.barcode_spec.show_text!==false;
    const attempt=text=>window.zebra.barcodeEncode({...target.barcode_spec,text,show_text:showText});
    const candidates=[value,barcodeSampleText(target.barcode_spec.bcid),'12345678','12','1234567890128','SAMPLE'].map(item=>String(item||'').trim()).filter((item,index,list)=>item&&list.indexOf(item)===index);
    let encoded=null;
    for(const text of candidates){const next=await attempt(text);if(next?.ok){encoded=next;value=text;break;}}
    if(!encoded?.ok)throw Error(encoded?.error&&!/maximum 10,000 characters/i.test(String(encoded?.error||''))?encoded.error:'Could not encode this barcode data.');
    Object.assign(target,{bitmap_width:encoded.bitmap_width,bitmap_height:encoded.bitmap_height,bitmap_hex:encoded.bitmap_hex,barcode_display_text:encoded.hri_display_text??value});
    const xMm=Number(target.barcode_spec.x_mm)||Number(encoded.effective_x_mm)||0;
    if(xMm>0&&encoded.physical_width_mm&&encoded.physical_height_mm){
      target.width_mm=encoded.physical_width_mm;
      target.height_mm=encoded.physical_height_mm;
      target.barcode_spec.effective_x_mm=encoded.effective_x_mm??target.barcode_spec.effective_x_mm;
    }else if(encoded.bitmap_width>0&&encoded.bitmap_height>0){
      const width=Number(target.width_mm)>0?Number(target.width_mm):25;
      target.width_mm=width;
      target.height_mm=width*encoded.bitmap_height/encoded.bitmap_width;
    }
    if(target.font_family&&target.barcode_spec.show_text!==false){const bars=await window.zebra.barcodeEncode({...target.barcode_spec,text:value,show_text:false});if(!bars?.ok)throw Error(bars?.error||'Could not encode the barcode bars.');target.barcode_bars={bitmap_width:bars.bitmap_width,bitmap_height:bars.bitmap_height,bitmap_hex:bars.bitmap_hex};}else delete target.barcode_bars;
    if(target.auto_fit_width!==false&&!(xMm>0&&encoded.physical_width_mm))target.height_mm=Number(target.width_mm||20)*encoded.bitmap_height/encoded.bitmap_width;
    if(target.font_size_pt)target.hri_height_mm=Number(target.font_size_pt)*25.4/72;
    return target;
  }
  function pages(object=draft){
    const draft=object;
    if(window.isReplaceablePicture?.(draft)&&draft.transparent_background===undefined)draft.transparent_background=true;
    const common={Object:[field('label','Object name','text'),field('comments','Comments','textarea'),field('enabled','Print object','checkbox')],Position:[field('x_mm','X'),field('y_mm','Y'),field('rotation_deg','Rotation (degrees)')]};
    if(draft.shape_preset){
      common.Shape=[field('width_mm','Width'),field('height_mm','Height'),field('thickness_mm','Line width'),field('line_style','Line style','select',[['solid','Solid'],['dot','Dot'],['dash','Dash'],['erase','Erase']])];
    }else if(draft.symbol_font){
      common.Symbol=[field('font_family','Symbol font','text'),field('font_size_pt','Font size (pt)','number')];
    }else if(draft.barcode_spec){
      common['Symbology and Size']=[field('barcode_spec.bcid','Barcode type','select',['code128','code39','code93','ean13','ean8','upca','upce','qrcode','datamatrix','pdf417','azteccode']),field('width_mm','Width'),field('height_mm','Height')];
      common['Human Readable']=[field('barcode_spec.show_text','Show human readable','checkbox'),field('hri_align','Alignment','select',['left','center','right']),field('hri_offset_mm','Vertical offset'),field('barcode_spec.text','Barcode data','textarea')];
      common.Font=[];
      common.Border=[field('barcode_border','Show border','checkbox'),field('thickness_mm','Line width')];
      common['Text Format']=[field('data_transform','Transform','select',['none','trim','upper','lower']),field('data_prefix','Prefix','text'),field('data_suffix','Suffix','text')];
      common['Auto Fit']=[field('auto_fit_width','Fit barcode to width','checkbox')];
      common['Data Sources']=[field('barcode_spec.text','Data / {{field}}','textarea')];
    }else if(barcodes.includes(draft.type)){
      common['Symbology and Size']=[field('type','Symbology','select',barcodes),...(linear.includes(draft.type)?[field('bar_height_mm','Bar height'),field('module_width','Module width (dots)')]:draft.type==='qrcode'?[field('width_mm','Width')]:[field('magnification','Module size')])];
      common['Auto Fit']=[];
      if(linear.includes(draft.type)){common['Human Readable']=[field('show_text','Show human readable','checkbox'),field('hri_offset_mm','Vertical text offset'),field('hri_align','Alignment','select',['center','left','right'])];common.Font=[];}
      common['Data Sources']=[field('text','Embedded data / {{field}}','textarea')];
      if(!window.ObjectDataSourcesUI||!window.SourceSession)common['Data Type']=[field('data_type','Data type','select',['text','number'])];
      if(!window.ObjectDataSourcesUI||!window.SourceSession)common.Transforms=[field('data_transform','Transform','select',['none','trim','upper','lower']),field('data_prefix','Prefix','text'),field('data_suffix','Suffix','text')];
    }else if(draft.type==='rfid'){
      // RFID Encoder: RFID, Security and Error Handling are drawn by rfid-properties.js; Data Sources is the shared editor.
      common.RFID=[];common.Security=[];common['Error Handling']=[];
      common['Data Sources']=[field('text','Embedded data (hexadecimal) / {{field}}','textarea')];
    }else if(draft.type==='text'){
      if(draft.text_markup)common['Markup Language']=[];
      common.Object.push(field('text','Text','textarea'));
 common['Text Format']=[field('data_transform','Transform','select',['none','trim','upper','lower']),field('data_prefix','Prefix','text'),field('data_suffix','Suffix','text')];
      common['Text Format'].push(
        field('vertical_align','Vertical alignment','select',[['top','Top'],['middle','Middle'],['bottom','Bottom']]),
        field('text_box_height_mm','Frame height'),
        field('letter_spacing_mm','Character spacing'),
        field('line_spacing','Line spacing (×)'),
        field('text_width_percent','Character width (%)')
      );
      common['Auto Fit']=[];
      common['Error Handling']=[field('error_handling.action','When data is invalid','select',[['show','Show the object'],['hide','Hide the object'],['placeholder','Show placeholder text']]),field('error_handling.placeholder','Placeholder text','text')];
      common.Font=[field('font','Zebra printer font','select',['0','A','B','C','D','E','F','G','H']),field('height_mm','Character height'),field('width_mm','Character width')];
      common['Data Sources']=[field('text','Text / {{field}}','textarea')];
    }else{
      common.Size=[field('width_mm','Width'),field('height_mm','Height')];
      if(['box','ellipse','line'].includes(draft.type))common.Line=draft.type==='line'?[]:[field('thickness_mm','Thickness')];if(draft.type==='line')delete common.Size;
      if(draft.type==='image')common[draft.source_format==='svg'?'SVG':'Picture']=[field('transparent_background','Transparent background','checkbox')];
    }if(draft.type==='text'||draft.barcode_spec||barcodes.includes(draft.type))common.Border||=[];return common;
  }
  async function preview(){
    if(dialog.open&&canvasStructure()!==observedCanvasStructure){syncDeletedCanvasObjects();return;}
    requestLiveCommit();
    const token=++generation,target=dialog.querySelector('.op-preview');
    try{
      const candidate=sourceCandidate(),template={...candidate,margin_mm:{},background:null,page:{enabled:false},elements:[{...candidate.elements[index],x_mm:0,y_mm:0,enabled:true}]},data=sampleData(candidate);
      // Prepared source transforms resolve asynchronously. Keep the previous
      // preview while they are pending instead of showing a transient error.
      if(data['$qlabel.previewPending']){error.textContent=refused;return;}
      showNote(problemsOf(candidate,data).find(problem=>problem.index===index)?.message||'');
      template.elements[0]=await encodeCatalogBarcode(template.elements[0],data);if(token!==generation)return;
      await ensureQR(qrValuesOf(template,data),null,dmValuesOf(template,data));if(token!==generation)return;
      const box=window.LabelPreview.computeBoxes(template,data)[0];template.width_mm=Math.max(1,box?.w||draft.width_mm||20);template.height_mm=Math.max(1,box?.h||draft.height_mm||10);
      const transparent=draft.type==='image'&&(draft.transparent_background===true||draft.source_format==='svg'||(window.isReplaceablePicture?.(draft)&&draft.transparent_background!==false));
      target.style.background=transparent?'repeating-conic-gradient(#e5e7eb 0% 25%,#fff 0% 50%) 0 / 16px 16px':'white';
      target.innerHTML=window.LabelPreview.renderPreviewSVG(template,data,[0],qrCache,{transparentBackground:transparent,noLabelClip:true,editorPlaceholders:draft.type==='rfid'});
      const svg=target.querySelector('svg'),object=svg?.querySelector('[data-label-element="0"]');
      if(svg&&object){
        try{
          const ink=object.getBBox();
          if(ink.width>0&&ink.height>0){const padX=Math.max(.5,ink.width*.08),padY=Math.max(.5,ink.height*.12);svg.setAttribute('viewBox',[(ink.x-padX).toFixed(3),(ink.y-padY).toFixed(3),(ink.width+2*padX).toFixed(3),(ink.height+2*padY).toFixed(3)].join(' '));}
        }catch(_){}
        svg.setAttribute('width','100%');svg.setAttribute('height','100%');svg.setAttribute('preserveAspectRatio','xMidYMid meet');
      }
      error.textContent=refused;
    }catch(e){if(token===generation){target.replaceChildren();error.textContent=refused||(note.textContent?'':plain(e.message));}}
  }
  const showTitle=()=>{dialog.querySelector('header strong').textContent=`${draft.text_markup?'Markup Language Text':draft.shape_preset?draft.label||'Shape':draft.symbol_font?'Symbol':barcodes.includes(draft.type)||draft.barcode_spec?'Barcode':draft.type==='rfid'?'RFID Tags':draft.source_format==='svg'?'SVG':draft.type==='image'?'Picture':draft.type==='text'?'Text':draft.type==='line'?'Line':'Shape'} Properties`;};
  function switchObject(nextIndex,nextPage,sourceIndex=-1){
    propertyPageEditor?.dispose();propertyPageEditor=null;sourceEditor?.dispose();sourceEditor=null;showNote('');
    const candidate=sourceCandidate();if(documentDraft)documentDraft.replaceDocument(candidate);
    if(sourceSession)sourceSession.update(document=>{document.elements[index]=structuredClone(draft);});
    sourceStates[draft.id||index]=sourceState;index=nextIndex;draft=structuredClone(candidate.elements[index]);sourceState=sourceStates[draft.id||index]||{};if(nextPage==='Data Sources')sourceState.selected=sourceIndex;page=nextPage;showTitle();render();
    nav.querySelector(`[data-object-root="${index}"]`)?.scrollIntoView?.({block:'nearest'});
    if(typeof window.selectElement==='function'&&window.editorSel!==index)window.selectElement(index);
  }
  function sourceCaption(doc,id,fallback){const source=doc.sourceDefinitions?.[id];if(!source)return fallback||id;return source.name||String(source.config?.value??source.config?.source?.value??'')||fallback||source.kind||id;}
  function sourceSummary(objectIndex,object){const doc=sourceCandidate(),refs=Array.isArray(object.dataSourceRefs)?object.dataSourceRefs:[],labels=refs.length?refs.map(id=>sourceCaption(doc,id,object.text||object.barcode_spec?.text||'')):object.text||object.barcode_spec?.text?[String(object.text||object.barcode_spec.text)]:[];const list=document.createElement('div');list.className='op-source-summary';list.dataset.objectIndex=String(objectIndex);for(const [sourceIndex,caption] of labels.entries()){const button=document.createElement('button');button.type='button';button.className='op-source-summary-item';const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 16 16');icon.setAttribute('aria-hidden','true');const paths=window.ObjectDataSourcesUI?.sourceIconPaths,kind=doc.sourceDefinitions?.[refs[sourceIndex]]?.kind;icon.innerHTML='<path d="'+(paths?.[kind]||paths?.embedded||'M3 2h10v12H3zM5 5h6M5 8h6M5 11h4')+'"/>';const title=document.createElement('span');title.textContent=caption;button.append(icon,title);button.title=caption;button.onclick=()=>switchObject(objectIndex,'Data Sources',sourceIndex);list.append(button);}return list;}
  function render(){
    sourceEditor?.dispose();sourceEditor=null;
    const sections=pages();if(!sections[page])page='Object';nav.replaceChildren();nav.classList.add('op-object-tree');
    for(const [objectIndex,object] of sourceCandidate().elements.entries()){if(object.enabled===false)continue;if(treeViewMode==='single'&&objectIndex!==index)continue;const root=document.createElement('button');root.type='button';root.dataset.objectRoot=String(objectIndex);root.setAttribute('aria-selected',String(objectIndex===index&&page==='Object'));const rootIcon=document.createElementNS('http://www.w3.org/2000/svg','svg');rootIcon.setAttribute('viewBox','0 0 24 24');rootIcon.setAttribute('aria-hidden','true');rootIcon.innerHTML=object.type==='line'?sectionIconPaths.Line:object.type==='text'?sectionIconPaths.Font:sectionIconPaths['Symbology and Size'];const rootLabel=document.createElement('span');rootLabel.textContent=object.label||`${object.type==='text'?'Text':'Barcode'} ${objectIndex+1}`;root.append(rootIcon,rootLabel);root.onclick=()=>switchObject(objectIndex,'Object');nav.append(root);
    const propertyNames=Object.keys(pages(object)).filter(name=>name!=='Object').sort((a,b)=>{const order=object.type==='rfid'?['RFID','Security','Error Handling','Data Sources','Position']:['RFID','Security','Markup Language','Symbology and Size','Line','Human Readable','Font','Text Format','Auto Fit','Border','Position','Error Handling','Data Sources'];return (order.includes(a)?order.indexOf(a):99)-(order.includes(b)?order.indexOf(b):99);});for(const name of propertyNames){const b=document.createElement('button');b.dataset.treeLast=String(name===propertyNames.at(-1));b.dataset.objectIndex=String(objectIndex);b.dataset.propertyPage=name;b.type='button';b.setAttribute('aria-selected',String(objectIndex===index&&name===page));const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');icon.innerHTML=sectionIconPaths[name]||'<path d="M4 6h16M4 12h16M4 18h16"/>';const label=document.createElement('span');label.textContent=name;b.append(icon,label);b.onclick=()=>switchObject(objectIndex,name);nav.append(b);if(name==='Data Sources')nav.append(sourceSummary(objectIndex,object));}}
    const treeScroll=document.createElement('div');treeScroll.className='op-tree-scroll';while(nav.firstChild)treeScroll.append(nav.firstChild);nav.append(treeScroll);
    const viewToolbar=document.createElement('div');viewToolbar.className='op-tree-view-toolbar';viewToolbar.setAttribute('role','toolbar');viewToolbar.setAttribute('aria-label','Object tree view');
    const viewIcons={single:'<rect x="4" y="4" width="16" height="16" rx="1"/><path d="M2 7V2h5M17 2h5v5M22 17v5h-5M7 22H2v-5"/><circle cx="12" cy="12" r="2"/>',all:'<path d="M4 7V3h12v4M8 11V7h12v14H8zM8 17H4V7M11 11h6M11 15h6"/>'};
    for(const [mode,caption] of [['single','Show selected object'],['all','Show all objects']]){const button=document.createElement('button');button.type='button';button.dataset.treeView=mode;button.title=caption;button.setAttribute('aria-label',caption);button.setAttribute('aria-pressed',String(mode===treeViewMode));button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+viewIcons[mode]+'</svg>';button.onclick=()=>{if(treeViewMode===mode)return;treeViewMode=mode;render();};viewToolbar.append(button);}nav.prepend(viewToolbar);
    propertyPageEditor?.dispose();propertyPageEditor=null;form.replaceChildren();
    dialog.classList.toggle('op-native-barcode',page==='Symbology and Size'&&!!window.ObjectPropertiesSymbology);
    dialog.querySelector('.sym-page-footer')?.remove();
    if(page==='Symbology and Size'&&window.ObjectPropertiesSymbology){
      const previewGroup=dialog.querySelector('main > fieldset');if(previewGroup)previewGroup.hidden=true;
      let active=true;const editor=window.ObjectPropertiesSymbology.mount(form,{getObject:()=>structuredClone(draft),update:fn=>{const previous=draft.barcode_spec?.bcid;fn(draft);if(draft.barcode_spec&&draft.barcode_spec.bcid!==previous){const sample=barcodeSampleText(draft.barcode_spec.bcid);draft.barcode_spec.text=sample;draft.text=sample;draft.sourceTextSnapshot=sample;const doc=sourceCandidate();for(const [offset,id] of (draft.dataSourceRefs||[]).entries()){const source=doc.sourceDefinitions?.[id];if(source?.kind==='embedded')source.config={...(source.config||{}),value:offset?'' :sample};else if(source?.kind==='input'&&source.config?.key){(doc.values||={})[source.config.key]=offset?'':sample;}}if(sourceSession)sourceSession.update(document=>{document.sourceDefinitions=doc.sourceDefinitions;document.values=doc.values;document.elements[index]=structuredClone(draft);});else documentDraft?.replaceDocument(doc);}void (async()=>{try{await encodeCatalogBarcode(draft,sampleData(sourceCandidate()));editor.refresh?.();}catch(e){error.textContent=e.message;}void preview();requestLiveCommit();})();},dpi:Number(editing.dpi)||203,validateBarcode:spec=>window.zebra.barcodeEncode(spec),onDiagnostic:message=>{error.textContent=message;}});propertyPageEditor={help:editor.help,dispose(){active=false;editor.dispose();}};
      if(window.zebra?.barcodeCatalog)window.zebra.barcodeCatalog().then(catalog=>{if(active)editor.setCatalog(catalog);}).catch(e=>{if(active)error.textContent=e.message;});void preview();return;
    }
    if(page==='Human Readable'&&(draft.barcode_spec||linear.includes(draft.type))&&window.ObjectPropertiesHri&&window.HriOptions){
      const previewGroup=dialog.querySelector('main > fieldset');if(previewGroup)previewGroup.hidden=true;
      const sourceList=()=>{const doc=sourceCandidate();return (Array.isArray(draft.dataSourceRefs)?draft.dataSourceRefs:[]).map(id=>({id,name:sourceCaption(doc,id,draft.barcode_spec?.text||''),visible:doc.sourceDefinitions?.[id]?.hriVisible!==false}));};
      const legacySpec=()=>({bcid:draft.type==='barcode128'?'code128':draft.type,text:String(draft.text||''),show_text:draft.show_text!==false,x_mm:Math.max(.01,(Number(draft.module_width)||2)*25.4/(Number(editing.dpi)||203)),bar_height_mm:Number(draft.bar_height_mm)||Number(draft.height_mm)||10,sym:{}});
      const editor=window.ObjectPropertiesHri.mount(form,{getObject:()=>{const object=structuredClone(draft);object.barcode_spec||=legacySpec();return object;},update:fn=>{if(!draft.barcode_spec){draft.barcode_spec=legacySpec();draft.type='image';draft.transparent_background=true;}fn(draft);void (async()=>{try{error.textContent='';await encodeCatalogBarcode(draft,sampleData(sourceCandidate()));}catch(e){error.textContent=e.message;}editor.sync();void preview();requestLiveCommit();})();},
        units:{toDisplay:value=>displayMeasurement(typeof mmToUnit==='function'?mmToUnit(value,measureUnit(),editing.dpi):value/25.4),fromDisplay:value=>typeof unitToMm==='function'?unitToMm(value,measureUnit(),editing.dpi):Number(value)*25.4,suffix:typeof unitSuffix==='function'?unitSuffix():'in'},
        onDiagnostic:message=>{error.textContent=message;},dataSources:sourceList,
        setSourceVisible:(id,visible)=>{const doc=sourceCandidate();if(!doc.sourceDefinitions?.[id])return;if(visible)delete doc.sourceDefinitions[id].hriVisible;else doc.sourceDefinitions[id].hriVisible=false;if(sourceSession)sourceSession.update(document=>{document.sourceDefinitions=doc.sourceDefinitions;document.elements[index]=structuredClone(draft);});else documentDraft?.replaceDocument(doc);}});
      propertyPageEditor={help:null,dispose(){editor.dispose();}};void preview();return;
    }
    const previewGroup=dialog.querySelector('main > fieldset');if(previewGroup)previewGroup.hidden=page!=='Object';
    if((['Object','Position','Border'].includes(page)||page==='Line'&&draft.type==='line')&&window.ObjectPropertiesPages){propertyPageEditor=window.ObjectPropertiesPages.mountPage(form,{page,objectId:draft.id,template:sourceCandidate(),getBounds:()=>{try{const candidate=sourceCandidate(),data=sampleData(candidate),box=window.LabelPreview.computeBoxes(candidate,data).find(box=>box.index===index)||{w:Number(draft.width_mm)||0,h:Number(draft.height_mm)||0};return page==='Position'&&window.LabelPreview.positionBounds?window.LabelPreview.positionBounds(draft,box,candidate.dpi,data):box;}catch{return {w:Number(draft.width_mm)||0,h:Number(draft.height_mm)||0};}},units:{toDisplay:value=>displayMeasurement(typeof mmToUnit==='function'?mmToUnit(value,measureUnit(),editing.dpi):value),fromDisplay:value=>typeof unitToMm==='function'?unitToMm(value,measureUnit(),editing.dpi):Number(value),suffix:typeof unitSuffix==='function'?unitSuffix():'mm'},controller:{moveObject:(id,layer)=>{const candidate=sourceCandidate(),from=candidate.elements.findIndex(object=>object.id===id);if(from<0||!Number.isInteger(layer)||layer<0||layer>=candidate.elements.length)throw Error('Invalid layer.');const [moved]=candidate.elements.splice(from,1);candidate.elements.splice(layer,0,moved);documentDraft?.replaceDocument(candidate);if(sourceSession){sourceSession.cancel();sourceSession=window.SourceSession.createSession(candidate);}index=layer;draft=structuredClone(candidate.elements[index]);render();},getObject:()=>structuredClone(draft),updateObject:(_id,fn)=>{const next=structuredClone(draft);fn(next);draft=next;}},onChange:()=>{const root=nav.querySelector('[data-object-root="'+index+'"] span');if(root)root.textContent=draft.label||root.textContent;void preview();},onDiagnostic:message=>{error.textContent=message;}});void preview();return;}
    if(draft.type==='rfid'&&window.RfidProperties?.pages.includes(page)){window.RfidProperties.mount(form,{page,draft,onChange:()=>void preview()});void preview();return;}
    if(page==='Font'&&(draft.barcode_spec||linear.includes(draft.type))){
      if(draft.font_size_pt==null)draft.font_size_pt=12.5;
      const names=['Style','Underline','Strikethrough','Outline','Width','Advanced'];let tab='Style';
      const tabs=document.createElement('div');tabs.className='op-font-tabs';const body=document.createElement('div');
      const set=(key,value)=>{if(key==='font_family'&&window.FontPolicy&&!window.FontPolicy.allowed(value)){error.textContent='Choose a system font; BarTender and Seagull fonts are excluded.';return;}draft.font_family||='Arial';draft[key]=value;if(key==='font_size_pt')draft.hri_height_mm=Number(value)*25.4/72;void preview();};
      const control=(caption,key,kind='checkbox',options)=>{const label=document.createElement('label'),title=document.createElement('span');title.textContent=caption;let input;if(kind==='select'){input=document.createElement('select');for(const value of options){const option=document.createElement('option');option.value=value;option.textContent=value==='#000000'?'Black':value==='#ffffff'?'White':value==='none'?'None':value;input.append(option);}}else{input=document.createElement('input');input.type=kind;}input.name=key;if(key.endsWith('_pt'))input.dataset.measureUnit='pt';if(kind==='checkbox')input.checked=key==='text_background_enabled'?(draft.text_background!=null&&draft.text_background!=='none'):Boolean(draft[key]);else input.value=draft[key]??(key==='font_family'?'Arial':key==='font_size_pt'?12.5:key==='text_width_percent'?100:key==='text_outline_width_pt'?.5:key==='text_color'?'#000000':key==='text_outline_color'?'#111111':key==='text_background'?'none':'');if(kind==='number'){input.step=key==='text_width_percent'?'1':'0.1';input.min=key==='text_width_percent'?'10':'0.1';if(key==='text_width_percent')input.max='500';}input.oninput=()=>{if(key==='text_background_enabled'){draft.font_family||='Arial';draft.text_background=input.checked?(draft.text_background&&draft.text_background!=='none'?draft.text_background:'#ffffff'):'none';void preview();}else if(kind==='checkbox')set(key,input.checked);else if(kind==='number'){if(input.checkValidity())set(key,Number(input.value));}else set(key,input.value);};label.append(title,input);return label;};
      const lists=document.createElement('div');lists.className='op-font-lists';
 
        const makeList=(caption,key,values)=>{const label=document.createElement('label'),title=document.createElement('span'),select=document.createElement('select');title.textContent=caption;select.size=7;select.setAttribute('aria-label',caption);const currentStyle=draft.bold?(draft.italic?'Bold Italic':'Bold'):draft.italic?'Italic':'Regular',selected=key==='font_size_pt'?String(Number(Math.min(1000,Math.max(.1,Number(draft[key])||12.5)).toFixed(2))):String((key==='font_family'&&window.FontPolicy?window.FontPolicy.family(draft[key]||'Arial'):draft[key])??(key==='font_family'?'Arial':key==='font_style'?currentStyle:'12.5'));const options=[...values];if(!options.includes(selected))options.unshift(selected);for(const value of options){const option=document.createElement('option');option.value=value;option.textContent=value;option.selected=value===selected;select.append(option);}select.onchange=()=>{if(key==='font_family')set('font_family',select.value);else if(key==='font_size_pt')set(key,Number(select.value));else{set('font_style',select.value);draft.bold=['Bold','Bold Italic'].includes(select.value);draft.italic=['Italic','Bold Italic'].includes(select.value);void preview();}};const input=document.createElement('input');input.name=key;input.setAttribute('aria-label',caption+' value');input.value=selected;if(key==='font_size_pt'){input.type='number';input.min='0.1';input.max='1000';input.step='0.01';input.onblur=()=>{if(!input.value||!input.checkValidity())input.value=String(Number(Math.min(1000,Math.max(.1,Number(draft[key])||12.5)).toFixed(2)));input.scrollLeft=0;};}input.oninput=()=>{if(key==='font_size_pt'){if(!input.checkValidity()||!input.value)return;set(key,Number(input.value));}else if(key==='font_family'){if(!input.value.trim())return;set(key,input.value);}else{if(!values.includes(input.value))return;draft.bold=['Bold','Bold Italic'].includes(input.value);draft.italic=['Italic','Bold Italic'].includes(input.value);set(key,input.value);}select.value=input.value;};select.addEventListener('change',()=>{input.value=select.value;});for(const option of select.options)if(key==='font_family')option.style.fontFamily=option.value;label.append(title,input,select);lists.append(label);};
        makeList('Typeface','font_family',['Arial','Arial Black','Arial Narrow','Arial Rounded MT Bold','Bahnschrift','Calibri','Cambria','Consolas','Courier New','Georgia','Segoe UI','Tahoma','Times New Roman','Trebuchet MS','Verdana']);makeList('Font Style','font_style',['Regular','Italic','Bold','Bold Italic']);makeList('Point Size','font_size_pt',['8','9','10','11','12','12.5','14','16','18','20','22','24','28','36','48','72']);form.append(lists);
        const summary=document.createElement('p');summary.className='op-font-summary';summary.textContent='Font family, style and point size update the barcode text preview and printed raster.';summary.textContent=window.FontPolicy&&draft.font_family&&!window.FontPolicy.allowed(draft.font_family)?'This saved font is excluded. Arial is used for rendering; choose a system font to replace it.':'Changes apply to the barcode caption. Choose a font installed on this computer.';form.append(summary);
        if(window.zebra?.getInstalledFontFamilies)Promise.resolve(window.zebra.getInstalledFontFamilies()).then(values=>{if(!lists.isConnected||!Array.isArray(values))return;const select=lists.querySelector('select');const current=select.value;for(const value of values)if(typeof value==='string'&&(!window.FontPolicy||window.FontPolicy.allowed(value))&&![...select.options].some(o=>o.value===value)){const o=document.createElement('option');o.value=o.textContent=value;o.style.fontFamily=value;select.append(o);}select.value=current;}).catch(()=>{});
      
      const scriptControl=(caption,value)=>{const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.name='script.'+value;input.checked=draft.script===value;input.oninput=()=>{set('script',input.checked?value:'none');draw();};label.append(document.createTextNode(caption),input);return label;};
      const draw=()=>{body.replaceChildren();body.className=tab==='Style'?'op-font-style-controls':'';if(tab==='Style'){body.append(control('White on black','text_inverse'),scriptControl('Subscript','sub'),control('Foreground color','text_color','select',['#000000','#ffffff']),scriptControl('Superscript','super'),control('Background color','text_background','select',['none','#ffffff','#000000']),control('Small caps','small_caps'));}else if(tab==='Underline'||tab==='Strikethrough')body.append(control(tab,tab==='Underline'?'underline':'strike'));
      else if(tab==='Outline'){body.append(control('Outline','text_outline'),control('Outline width (pt)','text_outline_width_pt','number'));}
      else if(tab==='Width')body.append(control('Character width (%)','text_width_percent','number'));
      else {body.append(control('White on black','text_inverse'),control('Script','script','select',['none','sub','super']),control('Small caps','small_caps'));}
      };
      const fontIcons={Style:['#2563eb','M4 20 11 4h2l7 16M7 14h10'],Underline:['#0891b2','M6 3v8a6 6 0 0 0 12 0V3M4 21h16'],Strikethrough:['#d97706','M17 6c-2-4-11-3-11 2 0 5 12 3 12 8 0 5-10 6-13 1M3 12h18'],Outline:['#9333ea','M4 20 10 4h4l6 16h-4l-1-4H9l-1 4zM10 12h4l-2-5z'],Width:['#0284c7','M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4M3 4v3M21 4v3M3 17v3M21 17v3'],Advanced:['#16834b','M4 6h16M4 12h16M4 18h16M8 3v6M16 9v6M10 15v6']};
      for(const name of names){const button=document.createElement('button');button.type='button';button.dataset.qActionStyled='native';button.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="'+fontIcons[name][0]+'" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+fontIcons[name][1]+'"/></svg><span>'+name+'</span>';button.setAttribute('aria-pressed',String(name===tab));button.onclick=()=>{tab=name;for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.textContent===tab));draw();};tabs.append(button);}form.append(tabs,body,summary);draw();
    }
    if(page==='Data Sources'&&window.ObjectDataSourcesUI&&window.SourceSession){
      const session=ensureSourceSession();
      sourceEditor=window.ObjectDataSourcesUI.mount(form,{session,objectId:draft.id,state:sourceState,treeHost:nav,onSelectionChange:hasSelection=>{nav.querySelector(`[data-object-index="${index}"][data-property-page="Data Sources"]`)?.setAttribute('aria-selected',String(!hasSelection));},testTransform:window.zebra?.prepareSourceInputs?async(candidate,id)=>{const prepared=await window.zebra.prepareSourceInputs({template:candidate,context:{mode:'preview'}});if(!prepared.ok)throw Error(plain(prepared.error));const result=window.SourceResolver.evaluateDocument(candidate,prepared.inputs),own=result.diagnostics.filter(item=>!item.objectId||item.objectId===id);if(own.length)throw Error(own.map(item=>plain(item.message)).join('\n'));return result.objects[id]?.text??'';}:undefined,inspectLibrary:window.zebra?.inspectSourceLibrary?async file=>{const result=await window.zebra.inspectSourceLibrary(file);if(!result.ok)throw Error(result.error);return result;}:undefined,compileGs1:window.zebra?.compileSourceGs1?payload=>window.zebra.compileSourceGs1(payload):undefined,onChange:document=>{draft=document.elements[index];void preview();},onDiagnostic:message=>{error.textContent=message;},chooseDirectory:window.zebra?.chooseSourceDirectory?async()=>{const result=await window.zebra.chooseSourceDirectory();if(result.error)throw Error(result.error);return result.path;}:undefined,chooseFile:window.zebra?.chooseSourceFile?async()=>{const result=await window.zebra.chooseSourceFile();if(result.error)throw Error(result.error);return result.path;}:undefined});
      const sourceTree=nav.querySelector('.ose-source-tree'),selectedTool=nav.querySelector(`[data-object-index="${index}"][data-property-page="Data Sources"]`);if(sourceTree&&selectedTool){nav.querySelector(`.op-source-summary[data-object-index="${index}"]`)?.remove();selectedTool.after(sourceTree);}const sourceToolbar=sourceTree?.querySelector('.ose-toolbar');if(sourceToolbar)nav.append(sourceToolbar);
      void preview();return;
    }
    if(page==='Markup Language'&&draft.text_markup){
      const languages=[['rtf','Rich Text Format (RTF)'],['html','HyperText Markup Language (HTML)'],['xaml','Extensible Application Markup Language (XAML)']];
      const samples={rtf:'{\\rtf1 Sample \\b Text\\b0}',html:'Sample <b>Text</b>',xaml:'<TextBlock>Sample <Bold>Text</Bold></TextBlock>'};
      const group=(title)=>{const box=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent=title;box.append(legend);form.append(box);return box;};
      const languageBox=group('Markup Language');
      const languageLabel=document.createElement('label'),languageCaption=document.createElement('span');languageCaption.textContent='Markup language';const language=document.createElement('select');language.name='markup.language';language.setAttribute('aria-label','Markup language');
      for(const [value,text] of languages){const option=document.createElement('option');option.value=value;option.textContent=text;option.selected=value===draft.text_markup;language.append(option);}
      language.onchange=()=>{const next=language.value,previous=draft.text_markup;draft.text_markup=next;if(samples[previous]&&draft.text===samples[previous])draft.text=samples[next];void preview();};
      languageLabel.append(languageCaption,language);languageBox.append(languageLabel);
      const ignore=document.createElement('label'),ignoreInput=document.createElement('input');ignoreInput.type='checkbox';ignoreInput.name='markup.ignorePage';ignoreInput.checked=draft.markup_ignore_page===true;ignoreInput.onchange=()=>{draft.markup_ignore_page=ignoreInput.checked;void preview();};ignore.append(ignoreInput,document.createTextNode('Ignore page size and setup in markup language'));languageBox.append(ignore);
      const sizeBox=group('Size and Scaling');
      const modeLabel=document.createElement('label'),mode=document.createElement('select');mode.name='markup.heightMode';mode.setAttribute('aria-label','Size and scaling');
      for(const [value,text] of [['auto','Automatically adjust object height to hold contents'],['fixed','Fixed object height']]){const option=document.createElement('option');option.value=value;option.textContent=text;option.selected=(draft.markup_height_mode||'auto')===value;mode.append(option);}
      modeLabel.append(mode);sizeBox.append(modeLabel);
      const dimensions=document.createElement('div');dimensions.className='op-markup-dimensions';
      const measure=(caption,key)=>{const label=document.createElement('label'),title=document.createElement('span');title.textContent=`${caption} (${unitSuffix()})`;const input=document.createElement('input');input.type='number';input.step='any';input.min='0.01';input.name='markup.'+key;input.setAttribute('aria-label',caption);input.dataset.measureUnit='system';input.value=displayMeasurement(mmToUnit(Number(draft[key])||(key==='text_box_width_mm'?36:12),measureUnit(),editing.dpi));input.oninput=()=>{if(!input.checkValidity())return;draft[key]=unitToMm(input.value,measureUnit(),editing.dpi);void preview();};label.append(title,input);return {label,input};};
      const width=measure('Width','text_box_width_mm'),height=measure('Height','text_box_height_mm');
      const syncHeight=()=>{height.input.disabled=mode.value!=='fixed';};mode.onchange=()=>{draft.markup_height_mode=mode.value;syncHeight();void preview();};syncHeight();
      dimensions.append(width.label,height.label);sizeBox.append(dimensions);
      const scaleLabel=document.createElement('label'),scaleCaption=document.createElement('span');scaleCaption.textContent='Scale';const scale=document.createElement('select');scale.name='markup.scale';scale.setAttribute('aria-label','Content scaling');
      const current=String(Math.round((Number(draft.text_scale_x)||1)*100));
      for(const value of ['50','75','100','150','200','400']){const option=document.createElement('option');option.value=value;option.textContent=value+'%';if(value===current)option.selected=true;scale.append(option);}if(![...scale.options].some(option=>option.selected)){const option=document.createElement('option');option.value=current;option.textContent=current+'%';option.selected=true;scale.prepend(option);}
      scale.onchange=()=>{const factor=Number(scale.value)/100;draft.text_scale_x=factor;draft.text_scale_y=factor;void preview();};scaleLabel.append(scaleCaption,scale);sizeBox.append(scaleLabel);
      void preview();return;
    }
    for(const f of sections[page]){
      const label=document.createElement('label'),caption=document.createElement('span'),measured=f.key.endsWith('_mm');caption.textContent=measured?`${f.label} (${unitSuffix()})`:f.label;label.append(caption);
      const input=document.createElement(f.kind==='select'?'select':f.kind==='textarea'?'textarea':'input');
      if(f.options){const values=f.options.map(item=>Array.isArray(item)?item[0]:item);if(f.key==='barcode_spec.bcid'&&draft.barcode_spec?.bcid&&!values.includes(draft.barcode_spec.bcid)){f.options.unshift(draft.barcode_spec.bcid);values.unshift(draft.barcode_spec.bcid);}for(const [index,value] of values.entries()){const option=document.createElement('option');option.value=value;option.textContent=Array.isArray(f.options[index])?f.options[index][1]:value;input.append(option);}}
      if(input.tagName==='INPUT')input.type=f.kind;input.name=f.key;
      const nested=f.key.startsWith('barcode_spec.'),grouped=f.key.startsWith('error_handling.'),propertyKey=nested?f.key.slice('barcode_spec.'.length):grouped?f.key.slice('error_handling.'.length):f.key,current=nested?draft.barcode_spec?.[propertyKey]:grouped?draft.error_handling?.[propertyKey]:draft[f.key];
      if(measured)input.dataset.measureUnit='system';
      const fallback={vertical_align:'top',line_spacing:1.2,text_width_percent:100,letter_spacing_mm:0,text_box_height_mm:Number(draft.height_mm)||10,hri_height_mm:3,hri_align:'center',data_type:'text',data_transform:'none',font_size_pt:10,...(draft.type==='qrcode'?{width_mm:(Number(draft.magnification)||4)*5}:{})}[f.key]??(f.kind==='number'?0:'');
      if(f.kind==='checkbox')input.checked=current===undefined?['enabled','show_text','barcode_spec.show_text','auto_fit_width'].includes(f.key):current===true;else if(f.kind==='color')input.value=/^#[0-9a-f]{6}$/i.test(current||'')?current:'#111111';else {const value=current??fallback,shown=measured&&value!==''?mmToUnit(value,measureUnit(),editing.dpi):value;input.value=f.kind==='number'&&shown!==''?displayMeasurement(shown):shown;}
      if(f.kind==='number'){input.step='any';input.required=true;if(!['x_mm','y_mm','rotation_deg','hri_offset_mm'].includes(f.key))input.min=measured?String(mmToUnit(.01,measureUnit(),editing.dpi)):'0.01';}
      if(f.key==='letter_spacing_mm')input.min='0';
      if(f.key==='line_spacing')input.min='0.8';
      if(f.key==='text_width_percent'){input.min='10';input.max='500';}
      input.oninput=()=>{if(!input.checkValidity())return;
        if(draft.type==='text'&&['vertical_align','letter_spacing_mm','text_box_height_mm','line_spacing','text_width_percent'].includes(f.key)){
          draft.font_family||='Arial';
          if(f.key==='vertical_align'||f.key==='text_box_height_mm'){
            draft.text_box_reserved=true;
            draft.text_box_height_mm ||= Number(draft.height_mm)||10;
          }
        }
        const value=f.kind==='checkbox'?input.checked:f.kind==='number'?(measured?unitToMm(input.value,measureUnit(),editing.dpi):Number(input.value)):input.value;if(nested)draft.barcode_spec[propertyKey]=value;else if(grouped){(draft.error_handling||={})[propertyKey]=value;}else draft[f.key]=value;if(f.key==='label'){const root=nav.querySelector(`[data-object-root="${index}"] span`);if(root)root.textContent=value;}if(f.key==='type'){for(const [key,value] of Object.entries(insertElementDefaults[draft.type]||{}))if(draft[key]==null)draft[key]=value;render();}else void preview();};label.append(input);form.append(label);
    }
    if(page==='Symbol'){const info=document.createElement('p');info.textContent=`${draft.label||'Font symbol'} · U+${Number(draft.symbol_codepoint||0).toString(16).toUpperCase().padStart(4,'0')}`;form.append(info);}
    if(page==='Picture'||page==='SVG'){
      const remove=document.createElement('button');remove.type='button';remove.dataset.removeBackground='true';remove.textContent='Remove background';remove.disabled=!!draft.placeholder;
      remove.onclick=()=>{try{window.LabelBitmap.removeBackground(draft);render();}catch(e){error.textContent=e.message;}};form.append(remove);
      const info=document.createElement('p');info.textContent=draft.placeholder?'Empty picture frame · Choose a file below to replace it.':page==='SVG'?`SVG artwork · ${draft.bitmap_width} × ${draft.bitmap_height} rasterized for label output`:`Embedded monochrome image: ${draft.bitmap_width} × ${draft.bitmap_height} pixels`;form.append(info);
      const replace=document.createElement('input');replace.type='file';replace.accept='image/png,image/jpeg,image/bmp,image/webp,image/svg+xml,.svg';replace.setAttribute('aria-label',page==='SVG'?'Replace SVG':'Replace picture (including SVG)');
      replace.onchange=async()=>{const file=replace.files[0];if(!file)return;let image;try{const url=URL.createObjectURL(file);image=new Image();try{image.src=url;await image.decode();}finally{URL.revokeObjectURL(url);}const scale=Math.min(1,4096/image.naturalWidth,4096/image.naturalHeight,Math.sqrt(16000000/(image.naturalWidth*image.naturalHeight)));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.floor(image.naturalWidth*scale));canvas.height=Math.max(1,Math.floor(image.naturalHeight*scale));const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,canvas.width,canvas.height);if(draft.source_picture){const pictureDocument=sourceCandidate();window.SourceModel.replacePictureSourceInPlace(pictureDocument,draft.id,canvas.toDataURL('image/png'));if(sourceSession)sourceSession.update(document=>{document.sourceDefinitions=pictureDocument.sourceDefinitions;});else if(documentDraft)documentDraft.replaceDocument(pictureDocument);else throw Error('Picture source document is unavailable');}const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data,stride=Math.ceil(canvas.width/8),bytes=new Uint8Array(stride*canvas.height);for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){const n=(y*canvas.width+x)*4;if(pixels[n]*.299+pixels[n+1]*.587+pixels[n+2]*.114<128&&pixels[n+3]>127)bytes[y*stride+(x>>3)]|=128>>(x&7);}const oldRatio=(Number(draft.width_mm)||1)/(Number(draft.height_mm)||1),nextRatio=canvas.width/canvas.height,isSvg=file.type==='image/svg+xml'||file.name.toLowerCase().endsWith('.svg');if(isSvg)draft.label=file.name;if(isSvg)draft.source_format='svg';else delete draft.source_format;if(!Number.isFinite(oldRatio)||oldRatio<=0){draft.width_mm=nextRatio;draft.height_mm=1;}else if(nextRatio>oldRatio)draft.height_mm=draft.width_mm/nextRatio;else draft.width_mm=draft.height_mm*nextRatio;delete draft.placeholder;Object.assign(draft,{transparent_background:true,text_background:'none',bitmap_width:canvas.width,bitmap_height:canvas.height,bitmap_hex:Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')});window.PictureColor?.capture(draft,canvas);render();}catch(e){error.textContent=e.message;}finally{replace.value='';image?.close?.();}};form.append(replace);
    }
    if(page==='Auto Fit'){
      const label=document.createElement('label');label.textContent=`Maximum width (${unitSuffix()})`;const input=document.createElement('input');input.type='number';input.dataset.measureUnit='system';input.min=String(mmToUnit(.1,measureUnit(),editing.dpi));input.step='any';input.value=displayMeasurement(mmToUnit(editing.width_mm,measureUnit(),editing.dpi));label.append(input);form.append(label);const fit=document.createElement('button');fit.type='button';fit.textContent=draft.type==='text'?'Fit text width':'Fit barcode width';fit.onclick=()=>{try{const width=unitToMm(input.value,measureUnit(),editing.dpi);if(!(width>0))throw Error('Enter a positive width.');const candidate=sourceCandidate(),data=sampleData(candidate);if(draft.type==='text'){const box=window.LabelPreview.computeBoxes({...candidate,elements:[draft]},data)[0];if(!box?.w)throw Error('Enter text first.');const ratio=width/box.w;draft.width_mm=Math.max(.01,Number(draft.width_mm)*ratio);draft.height_mm=Math.max(.01,Number(draft.height_mm)*ratio);void preview();return;}
        if(draft.type==='image'&&draft.barcode_spec){draft.width_mm=width;void preview();return;}
        if(draft.type==='qrcode'){draft.width_mm=width;void preview();return;}
        const dimensionKey=draft.type==='datamatrix'?'magnification':linear.includes(draft.type)?'module_width':null;
        if(!dimensionKey)throw Error('Fit width is not supported for this object.');
        const probe={...candidate,elements:[{...draft,[dimensionKey]:1}]},box=window.LabelPreview.computeBoxes(probe,data)[0];
        if(!(Number(box?.w)>0))throw Error('Could not measure the barcode width.');
        const module=Math.floor(width/box.w);if(module<1)throw Error('Barcode cannot fit at the minimum module size. Increase width or shorten data.');draft[dimensionKey]=module;void preview();
      }catch(e){error.textContent=e.message;}};form.append(fit);
    }
    if(page==='Data Sources'){
      const label=document.createElement('label');label.textContent='Use named field';const select=document.createElement('select');select.setAttribute('aria-label','Use named field');select.add(new Option('Choose a data field…',''));for(const name of new Set([...Object.keys(editing.data_sources||{}),...placeholderNames(editing)]))select.add(new Option(name,name));select.onchange=()=>{if(!select.value)return;draft.text='{{'+select.value+'}}';render();};label.append(select);form.append(label);
      const configure=document.createElement('button');configure.type='button';configure.textContent='Manage data source…';configure.onclick=()=>{const match=String(draft.text||'').match(/^\{\{\s*([\w.\-]+)\s*\}\}$/);if(!match||!editing.data_sources?.[match[1]]){error.textContent='Choose a named source first. Add one from the Embedded Data group in Data Sources.';return;}window.DataSourcesUI.open(editing.data_sources[match[1]].category||'Embedded Data',match[1]);};form.append(configure);
    }void preview();
  }
  let liveRevision=0,lastCommitted='',liveQueued=false,liveAlerts=false;
  // refused: why the last change is not in the label. unread: the label as it was saved, with the objects that had no value yet (null: any).
  // step: the last undo step as long as its data source has no value. opened: the label before this window changed it, with the ids that this window gave an old label.
  let refused='',unread=null,step=null,opened=null,openedValues='',closing=null;const keepOpened=()=>{opened=documentDraft?documentDraft.getDocument():editing;openedValues=valuesOf(editing);};
  const textOf=value=>(window.DatabaseImport?.connections?.storage?.text||JSON.stringify)(value),lastUndo=()=>typeof undoStack==='undefined'?undefined:undoStack.at(-1);
  // The label without some of its data sources, and without what comes out of any data source: the text of an object, and the picture of a barcode.
  const apart=element=>{
    if(!element.dataSourceRefs)return element;const {text,sourceTextSnapshot,...rest}=element;if(!rest.barcode_spec)return rest;
    const {bitmap_width,bitmap_height,bitmap_hex,barcode_display_text,width_mm,height_mm,barcode_spec:{text:data,effective_x_mm,...bars},...object}=rest;return {...object,barcode_spec:bars};
  };
  const without=(document,ids)=>textOf({...document,elements:(document.elements||[]).map(apart),sourceDefinitions:Object.fromEntries(Object.entries(document.sourceDefinitions||{}).filter(([id])=>!ids.includes(id)))});
  function requestLiveCommit(alerts=false){
    if(!dialog.open)return;
    liveRevision++;liveAlerts=liveAlerts||alerts;
    if(liveQueued)return;liveQueued=true;
    queueMicrotask(()=>{liveQueued=false;const showAlerts=liveAlerts;liveAlerts=false;void apply(liveRevision,showAlerts);});
  }
  // A field with something that it does not accept: its name and what is wrong. Only when the user typed it, or when it keeps another change out of the label.
  const typed=new WeakSet();dialog.addEventListener('input',event=>typed.add(event.target),true);
  function notAccepted(){
    const wrong=[...form.querySelectorAll('input:invalid,select:invalid,textarea:invalid')];let field=wrong.find(input=>typed.has(input));
    try{if(!field&&textOf(sourceCandidate())!==lastCommitted)field=wrong[0];}catch(problem){return plain(problem.message);}if(!field)return '';
    return (field.getAttribute('aria-label')||[...(field.closest('label')?.childNodes||[])].map(node=>node.textContent.trim()).find(Boolean)||field.name)+': '+field.validationMessage;
  }
  // A data source is saved at once, also when its value is late or cannot be used: the object keeps the text it had until there is a value.
  async function apply(revision=++liveRevision,showAlerts=false){
    refused='';if(!dialog.open)return false;if(!form.reportValidity()){refused=notAccepted();return false;}
    if(canvasStructure()!==observedCanvasStructure){syncDeletedCanvasObjects();return false;}
    try{
      const at=index,structure=canvasStructure(),tpl=sourceCandidate(),changed=textOf(tpl)!==lastCommitted;if(!changed&&unread?.label!==textOf(editing))return true;
      // Two objects that had the same name before do not stop the other changes.
      const names=new Map(editing.elements.map((element,i)=>[element.id??i,element.label])),taken=window.ObjectNames&&tpl.elements.find((element,i)=>names.get(element.id??i)!==element.label&&!window.ObjectNames.validateName(element.label,tpl.elements,element).ok);
      if(taken){error.textContent=refused=window.ObjectNames.conflictMessage(taken.label);if(showAlerts)window.ObjectNames.showAlert(document,taken.label);return false;}
      // Typing the name of a file is one undo step, and so is a value that comes late: Undo leads back to the last value that could be used.
      const sameStep=!changed||!!step&&step.undo===lastUndo()&&step.rest===without(tpl,step.sources);
      // The value of a file, a script or a job field comes a moment later. Most are there before the label is drawn again.
      let data=sampleData(tpl);for(const until=Date.now()+250;data['$qlabel.previewPending']&&Date.now()<until;data=sampleData(tpl)){await new Promise(done=>setTimeout(done,30));if(revision!==liveRevision||!dialog.open)return false;}
      const pending=!!data['$qlabel.previewPending'],problems=problemsOf(tpl,data),object=tpl.elements[at];
      if(!changed&&(pending||unread.objects&&!unread.objects.some(id=>data['$qlabel.sources']?.objects[id])))return true;
      const bars=element=>textOf({...element.barcode_spec,text:''});
      for(const element of tpl.elements){
        const result=data['$qlabel.sources']?.objects?.[element.id];if(result){const raw=result.sourceText??result.text;if(raw){if(element.barcode_spec)element.barcode_spec.text=raw;else element.text=raw;element.sourceTextSnapshot=raw;}continue;}
        // Without a value the object keeps what the label shows, not what it had when this window was opened.
        const shown=element.dataSourceRefs&&editing.elements.find(old=>old.id===element.id);if(!shown||shown.sourceTextSnapshot===undefined)continue;
        element.sourceTextSnapshot=shown.sourceTextSnapshot;if(!element.barcode_spec!==!shown.barcode_spec)continue;
        if(!element.barcode_spec)element.text=shown.text;
        else{element.barcode_spec.text=shown.barcode_spec.text;if(pending&&bars(element)===bars(shown))for(const key of ['bitmap_width','bitmap_height','bitmap_hex','barcode_display_text'])if(shown[key]!==undefined)element[key]=shown[key];}
      }
      if(!pending)await encodeCatalogBarcode(object,data);
      if(revision!==liveRevision||!dialog.open||at!==index||structure!==canvasStructure())return false;
      if(!object.dataSourceRefs)window.ObjectData.resolve(object,data,true);window.LabelPreview.computeBoxes({...tpl,elements:[object]},data);
      if(changed||textOf(tpl)!==unread.label){
        const before=editing.sourceDefinitions;documentDraft?.replaceDocument(tpl);if(!sameStep)pushSnapshot();editing=tpl;observedCanvasStructure=canvasStructure();draft=structuredClone(object);
        refreshEditorUI();lastCommitted=textOf(sourceCandidate());touchEditor();updateUndoButtons();void persistEditor();
        const sources=problems.map(problem=>problem.definitionId).filter(id=>id&&textOf(before?.[id])!==textOf(tpl.sourceDefinitions[id]));
        if(changed)step=sources.length?{undo:lastUndo(),sources,rest:without(sourceCandidate(),sources)}:null;
      }
      // The answer came: a value that can be used ends the step.
      if(!changed&&!problems.some(problem=>step?.sources.includes(problem.definitionId)))step=null;
      unread=pending||problems.length?{label:textOf(editing),objects:pending?null:problems.map(problem=>problem.objectId)}:null;error.textContent='';return true;
    }catch(e){if(revision===liveRevision&&dialog.open)error.textContent=refused=plain(e.message);return false;}
  }
  // A change that was still being saved starts a newer save: wait for that one too.
  async function save(){for(let tries=0;tries<20;tries++){const revision=++liveRevision;if(await apply(revision)||revision===liveRevision||!dialog.open)return;}}
  // The values of a label when they are there, or what is there at that time.
  async function settled(template,until){
    const started=Date.now();let data=sampleData(template);
    for(;dialog.open&&data['$qlabel.previewPending']&&Date.now()<until;data=sampleData(template)){if(Date.now()-started>300)showNote('Reading the data source…');await new Promise(done=>setTimeout(done,30));}
    return data;
  }
  // Leads to the data source that has the problem. When it is open already, its page stays as it is.
  function showProblem({objectId,source,printWhen}){
    const objects=sourceCandidate().elements,at=objects.findIndex(object=>object.id===objectId);if(at<0)return;
    const next=!printWhen&&pages(objects[at])['Data Sources']?'Data Sources':'Object';
    if(at!==index||page!==next||next!=='Object'&&sourceState.selected!==source)switchObject(at,next,source);else if(form.contains(document.activeElement))return;
    (printWhen&&form.querySelector('[aria-label="Change Print When…"]')||form.querySelector('[name="source.path"]')||form.querySelector('.ose-fields :is(input,select,textarea):not(:disabled),input:not(:disabled)'))?.focus();
  }
  // What the values of a label depend on: its data sources, and its objects without their names, places, sizes and fonts. The text of an object with a data source comes from there.
  const valuesOf=document=>textOf([document?.sourceDefinitions,document?.sourceLibraries,document?.data_sources,document?.values||{},(document?.elements||[]).map(({label,locked,position,x_mm,y_mm,x2_mm,y2_mm,width_mm,height_mm,rotation_deg,thickness_mm,font,bold,italic,underline,align,text,sourceTextSnapshot,barcode_spec,...values})=>[values,values.dataSourceRefs?{...barcode_spec,text:''}:[text,barcode_spec]])]);
  // Everything is saved before the window closes. What could not be saved, and a new data source whose value cannot be used, is not passed over in silence.
  async function finish(){
    // A server that does not answer is not waited for longer than ten seconds. Another window can come over this one in that time, for example the question of the program: then this one stays as it is.
    const focused=document.activeElement,until=Date.now()+10000,free=()=>dialog.open&&(window.ModalWindowStack?.top?.()||dialog)===dialog;let problem=null;
    // The window can wait for a slow value. What is typed then could not be saved any more, so it takes nothing.
    form.inert=true;
    try{
      await save();const Problems=window.SourceProblems,lost=refused;
      if(Problems&&dialog.open){
        if(lost&&(!free()||!await Problems.ask(Problems.describeUnsaved(lost),document)))return;
        const values=valuesOf(editing);
        if(lost||values!==valuesOf(opened)&&values!==openedValues){
          const now=()=>lost?editing:sourceCandidate(),source=(label,id)=>textOf(label.sourceDefinitions?.[id]);
          let found=problemsOf(now(),await settled(now(),until));
          if(!lost)await save();
          if(found.length)found=Problems.fresh(found,problemsOf(opened,await settled(opened,until)),id=>source(opened,id)===source(now(),id));
          if(found.length&&free()&&!await Problems.ask(Problems.describe(found),document)){const own=found.filter(item=>!item.printWhen);problem=own.find(item=>item.objectId===draft.id)||own[0]||found[0];return;}
        }
      }
      if(free())dialog.close();
    }finally{
      form.inert=false;
      if(free()){if(problem)showProblem(problem);else if(form.reportValidity()&&!dialog.contains(document.activeElement))focused?.focus?.();}
    }
  }
  // Ctrl+P opens the print window over this one: the label must have the last change by then.
  window.saveObjectProperties=()=>dialog.open?save():undefined;
  const close=()=>closing||=finish().catch(error=>{console.error(error);dialog.close();}).finally(()=>{closing=null;});
  // Everything that belongs to one opening of the window.
  const startOver=()=>{refused='';unread=step=null;showNote('');};
  let syncingCanvasDeletion=false;
  const canvasStructure=()=>(window.DatabaseImport?.connections?.storage?.text||JSON.stringify)([editing?.sourceDocumentId||editing?.name,editing?.template_page_active,editing?.design_active,editing?.sourceDefinitions,(editing?.elements||[]).map(object=>[object.id,object.type,object.label,object.enabled,object.dataSourceRefs,object.text,object.barcode_spec])]);
  let observedCanvasStructure;
  function syncDeletedCanvasObjects(){
    if(!dialog.open||syncingCanvasDeletion||!editing)return;
    const structure=canvasStructure();if(structure===observedCanvasStructure)return;
    observedCanvasStructure=structure;liveRevision++;generation++;startOver();
    // The question was about the label that was here before.
    document.querySelector('dialog.source-problem-dialog')?.close();
    const selectedId=draft?.id,previousIndex=index,fresh=(window.DatabaseImport?.connections?.storage?.clone||structuredClone)(editing);
    propertyPageEditor?.dispose();propertyPageEditor=null;sourceEditor?.dispose();sourceEditor=null;sourceSession?.cancel();sourceSession=null;
    sourceStates={};sourceState={};
    if(!fresh.elements.some(object=>object.enabled!==false)){documentDraft?.cancel();documentDraft=null;dialog.close();return;}
    documentDraft=window.ObjectPropertiesDocument?window.ObjectPropertiesDocument.createDocumentDraft(fresh):null;
    index=selectedId?fresh.elements.findIndex(object=>object.id===selectedId):-1;if(index<0)keepOpened();
    if(index<0||fresh.elements[index]?.enabled===false)index=fresh.elements.findIndex(object=>object.enabled!==false);
    draft=documentDraft?documentDraft.getDocument().elements[index]:structuredClone(fresh.elements[index]);
    const names=Object.keys(pages(draft));if(!names.includes(page))page=names.includes('Object')?'Object':names[0];
    // Shapes (ellipse, box, inverse, shape presets) have few settings: their dialog is compact, like the BarTender shape dialog.
    dialog.classList.toggle('object-properties-compact',['ellipse','box','inverse','shape','polygon'].includes(draft.type)||!!draft.shape_preset);
    showTitle();
    syncingCanvasDeletion=true;try{render();lastCommitted=(window.DatabaseImport?.connections?.storage?.text||JSON.stringify)(sourceCandidate());}finally{syncingCanvasDeletion=false;}
  }
  dialog.querySelector('header button[aria-label="Close"]').onclick=close;dialog.dataset.asksToClose='';
  dialog.addEventListener('change',()=>requestLiveCommit(!closing));
  dialog.addEventListener('cancel',event=>{event.preventDefault();void close();});
  form.onsubmit=async event=>{event.preventDefault();await close();};
  let canvasSyncTimer=null;
  document.addEventListener('preview-updated',syncDeletedCanvasObjects);
  // The close event comes with the next drawn frame. When the window is already open again, it must not end the new edit.
  dialog.addEventListener('close',()=>{if(dialog.open)return;clearInterval(canvasSyncTimer);canvasSyncTimer=null;liveRevision++;generation++;propertyPageEditor?.dispose();propertyPageEditor=null;sourceEditor?.dispose();sourceEditor=null;sourceSession?.cancel();sourceSession=null;documentDraft?.cancel();documentDraft=null;});
  document.addEventListener('source-inputs-ready',()=>{if(dialog.open){syncDeletedCanvasObjects();if(dialog.open)void preview();}});
  document.addEventListener('dblclick',event=>{
    if(event.target.closest?.('#canvasTextEditor'))return;
    const hit=event.target.closest?.('#previewFrame .hit[data-hit]'),textEditor=event.target.closest?.('#canvasTextEditor,#canvasBarcodeEditor');
    const at=hit?Number(hit.dataset.hit):textEditor?Number(textEditor.dataset.elementIndex):NaN;
    if(!Number.isInteger(at)||!editing?.elements[at]||editing.elements[at].table_model)return;
    // Effect text being edited: the double click selects a word in the editor.
    if(hit&&editing.elements[at].type==='text'&&editing.elements[at].text_effect&&document.getElementById('canvasTextEditor')?.isConnected)return;
    event.preventDefault();event.stopPropagation();
    if(window.isBarcodeElement?.(editing.elements[at])){window.openBarcodeOnDoubleClick?.(at);return;}
    window.openObjectProperties(at);
  },true);
  document.addEventListener('keydown',event=>{if(event.altKey&&event.key==='Enter'&&!event.target.closest?.('dialog,input,textarea,select,[contenteditable=true]')&&Number.isInteger(editorSel)){event.preventDefault();window.openObjectProperties(editorSel);}});
  document.addEventListener('editor-selection-changed',()=>{if(!dialog.open)return;syncDeletedCanvasObjects();if(!dialog.open||!Number.isInteger(window.editorSel)||window.editorSel===index||!editing?.elements?.[window.editorSel])return;const names=Object.keys(pages(editing.elements[window.editorSel]));switchObject(window.editorSel,names.includes(page)?page:'Object');});
  window.openObjectProperties=(i,preferredPage)=>{cancelTextClick?.();window.cancelBarcodeHriEditTimer?.();document.getElementById('canvasTextEditor')?.blur();document.getElementById('canvasBarcodeEditor')?.blur();if(!editing?.elements[i])return;if(dialog.open&&closing){void closing.then(()=>{if(!dialog.open)window.openObjectProperties(i,preferredPage);});return;}if(dialog.open){syncDeletedCanvasObjects();if(dialog.open&&editing?.elements[i]){const names=Object.keys(pages(editing.elements[i]));switchObject(i,preferredPage&&names.includes(preferredPage)?preferredPage:names.includes(page)?page:'Object');}try{dialog.showModal();}catch(_){}return;}readEditorIntoDraft();startOver();void window.SourcePreview?.retry?.(true);observedCanvasStructure=canvasStructure();sourceSession?.cancel();sourceSession=null;sourceStates={};sourceState={};documentDraft=window.ObjectPropertiesDocument?window.ObjectPropertiesDocument.createDocumentDraft(editing):null;keepOpened();index=i;draft=documentDraft?documentDraft.getDocument().elements[i]:structuredClone(editing.elements[i]);page=draft.text_markup?'Markup Language':draft.shape_preset?'Shape':draft.symbol_font?'Symbol':barcodes.includes(draft.type)||draft.barcode_spec?'Symbology and Size':draft.type==='image'?draft.source_format==='svg'?'SVG':'Picture':'Object';const pageNames=Object.keys(pages(draft));if(preferredPage&&pageNames.includes(preferredPage))page=preferredPage;showTitle();render();lastCommitted=(window.DatabaseImport?.connections?.storage?.text||JSON.stringify)(sourceCandidate());dialog.showModal();clearInterval(canvasSyncTimer);canvasSyncTimer=setInterval(syncDeletedCanvasObjects,100);};
})();
