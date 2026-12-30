(function(root){
  'use strict';
  const clone=value=>JSON.parse(JSON.stringify(value));
  const keys=['elements','width_mm','height_mm','page','margin_mm','background','print_background','print_border','label_shape','corner_radius_mm'];
  function capture(t){const result={};for(const key of keys)if(t[key]!==undefined)result[key]=clone(t[key]);return result;}
  function switchDesign(t,target){
    const active=t.design_active||'front';if(active===target)return;
    t.designs=t.designs||{};t.designs[active]=capture(t);
    const front=t.designs.front||capture(t),paper=front.page?.enabled?front.page:null;
    if(!t.designs[target])t.designs[target]=target==='page'?{elements:[],width_mm:paper?.width_mm||front.width_mm,height_mm:paper?.height_mm||front.height_mm,page:{enabled:false},margin_mm:{left:0,top:0,right:0,bottom:0},print_background:false,print_border:false,label_shape:'rectangle'}:{...clone(front),elements:[],print_background:false};
    for(const key of keys)delete t[key];Object.assign(t,clone(t.designs[target]));t.design_active=target;
    if(target!=='page')t.design_side=target;
  }
  function forPrint(source){
    const t=(root.DatabaseImport?.connections?.storage?.clone||clone)(source),active=t.design_active||'front',side=active==='page'?(t.design_side||'front'):active;
    const item=active==='page'?t.designs?.[side]:capture(t);
    if(item)for(const key of keys){delete t[key];if(item[key]!==undefined)t[key]=clone(item[key]);}
    if(side==='back'&&t.back_rotate_180)t.print_orientation=t.print_orientation==='inverted'?'normal':'inverted';
    const pageDesign=active==='page'?capture(source):t.designs?.page;
    if(t.page_template_enabled&&pageDesign){
      const p=t.page?.enabled?t.page:null,w=p?.width_mm||t.width_mm,h=p?.height_mm||t.height_mm;
      const items=[];for(let r=0;r<(p?.rows||1);r++)for(let c=0;c<(p?.columns||1);c++){
        const ox=(p?.left_mm||0)+c*(t.width_mm+(p?.gap_x_mm||0))+(t.margin_mm?.left||0),oy=(p?.top_mm||0)+r*(t.height_mm+(p?.gap_y_mm||0))+(t.margin_mm?.top||0);
        if(t.print_background&&t.background)items.push({...t.background,type:'image',x_mm:ox,y_mm:oy,width_mm:t.width_mm,height_mm:t.height_mm});
        for(const e of t.elements||[])items.push({...e,x_mm:(Number(e.x_mm)||0)+ox,y_mm:(Number(e.y_mm)||0)+oy});
        if(t.print_border){const circle=t.label_shape==='circle',diameter=Math.min(Number(t.width_mm)||0,Number(t.height_mm)||0);items.push({type:t.label_shape==='ellipse'||circle?'ellipse':'box',x_mm:ox+(circle?((Number(t.width_mm)||0)-diameter)/2:0),y_mm:oy+(circle?((Number(t.height_mm)||0)-diameter)/2:0),width_mm:circle?diameter:t.width_mm,height_mm:circle?diameter:t.height_mm,thickness_mm:t.border_width_mm||.3});}
      }
      const pageBackground=pageDesign.print_background&&pageDesign.background?[{...pageDesign.background,type:'image',x_mm:0,y_mm:0,width_mm:w,height_mm:h}]:[];
      t.elements=[...pageBackground,...(pageDesign.elements||[]),...items];t.width_mm=w;t.height_mm=h;t.page={enabled:false};t.margin_mm={left:0,top:0};t.print_border=false;t.print_background=false;
    }
    return t;
  }
  function rotateTemplateLayout(template,clockwise){
    const oldWidth=Number(template.width_mm)||0,oldHeight=Number(template.height_mm)||0;
    for(const element of template.elements||[]){
      const x=Number(element.x_mm)||0,y=Number(element.y_mm)||0,w=Number(element.width_mm)||0,h=Number(element.height_mm)||0;
      if(element.type==='line'){
        element.x_mm=clockwise?oldHeight-y:y;
        element.y_mm=clockwise?x:oldWidth-x;
        element.width_mm=clockwise?-h:h;
        element.height_mm=(clockwise?w:-w)||0;
        continue;
      }
      const angleBefore=(Number(element.rotation_deg)||0)*Math.PI/180;
      const visualWidth=Math.abs(w*Math.cos(angleBefore))+Math.abs(h*Math.sin(angleBefore));
      const visualHeight=Math.abs(w*Math.sin(angleBefore))+Math.abs(h*Math.cos(angleBefore));
      const visualX=x+(w-visualWidth)/2,visualY=y+(h-visualHeight)/2;
      const nextX=clockwise?oldHeight-visualY-visualHeight:visualY;
      const nextY=clockwise?visualX:oldWidth-visualX-visualWidth;
      const nextWidth=visualHeight,nextHeight=visualWidth;
      element.x_mm=nextX+(nextWidth-w)/2;
      element.y_mm=nextY+(nextHeight-h)/2;
      const angle=((Number(element.rotation_deg)||0)+(clockwise?90:-90))%360;
      element.rotation_deg=(angle+360)%360;
    }
    [template.width_mm,template.height_mm]=[oldHeight,oldWidth];
    return template;
  }
  const api={switchDesign,forPrint,rotateTemplateLayout};if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.PageDesignOptions=api;if(!root.document)return;
  const doc=root.document,$=id=>doc.getElementById(id),section=$('setupPage');
  const effects=doc.createElement('div');effects.className='page-effects-example';
  const effectControls=doc.createElement('div');effectControls.className='page-effects-controls';
  const mirrorControl=$('setupMirror').closest('label'),negativeControl=$('setupNegative').closest('label');
  mirrorControl.before(effects);effectControls.append(mirrorControl,negativeControl);
  const effectImage=doc.createElementNS('http://www.w3.org/2000/svg','svg');
  effectImage.id='setupEffectsImage';
  effectImage.setAttribute('viewBox','0 0 198 204');
  effectImage.setAttribute('role','img');
  // Cut the preprinted paper out of the printer artwork before drawing the
  // changing label. Otherwise the original ABC and paper edge show underneath.
  effectImage.innerHTML='<defs><clipPath id="effectsPrinterBody"><path clip-rule="evenodd" d="M0 0H198V204H0Z M99 118H168V200H99Z"/></clipPath></defs><image href="assets/branding/wizard-zebra-printer.png" width="198" height="204" clip-path="url(#effectsPrinterBody)"/><rect x="99" y="118" width="69" height="82" fill="#262626"/><rect data-effect-backing x="103" y="118" width="61" height="82" fill="#fff"/><g data-effect-paper><rect x="-30.5" y="-37.5" width="61" height="75" rx="2" stroke="#777"/><g data-effect-ink><text x="0" y="-8" text-anchor="middle" font-size="16" font-weight="bold">ABC</text><path d="M-22 0v20m4-20v20m4-20v20m5-20v20m3-20v20m6-20v20m4-20v20m5-20v20m3-20v20m5-20v20m4-20v20" stroke-width="2"/></g></g>';
  const effectPaper=effectImage.querySelector('[data-effect-paper]'),effectInk=effectImage.querySelector('[data-effect-ink]');
  effects.append(effectControls,effectImage);
  const effectStyle=doc.createElement('style');effectStyle.textContent=':focus-visible{outline-color:var(--accent,#16a34a)!important;border-color:var(--accent,#16a34a)!important}button:focus:not([role=tab]){outline:2px solid var(--accent,#16a34a)!important;outline-offset:1px;border-color:var(--accent,#16a34a)!important}#pageSetupDialog .orientation-trigger:focus{outline:2px solid var(--accent,#16a34a)!important;outline-offset:1px;border-color:var(--accent,#16a34a)!important}#pageSetupDialog .checkbox input[type=checkbox]{accent-color:#16a34a;cursor:pointer;flex:0 0 15px;width:15px;height:15px}#pageSetupDialog .page-effects-example{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin:0;max-width:none}#pageSetupDialog .page-effects-controls{flex:1;min-width:0;display:grid;gap:4px}#pageSetupDialog #setupEffectsImage{display:block;width:92px;height:92px;object-fit:contain;flex:0 0 auto;background:transparent}@media(max-width:550px){#pageSetupDialog #setupEffectsImage{width:72px;height:72px}}';doc.head.append(effectStyle);
  const syncEffectsImage=()=>{
    const mirror=!!editing?.mirror,negative=!!editing?.negative;
    const orientation=editing?.page_orientation||'normal';
    const rotation=({landscape:90,inverted:180,'landscape-inverted':270})[orientation]||0;
    // A sideways label must remain inside the fixed 61-unit backing paper.
    // Its 75-unit long edge becomes horizontal, so scale it with its ink.
    const scale=rotation%180===0?1:0.76;
    effectPaper.setAttribute('transform','translate(133.5 156.5) rotate('+rotation+') scale('+scale+')');
    effectPaper.querySelector('rect').setAttribute('fill',negative?'#111':'#fff');
    effectInk.setAttribute('transform',mirror?'scale(-1 1)':'');
    effectInk.setAttribute('fill',negative?'#fff':'#111');
    effectInk.querySelector('path').setAttribute('stroke',negative?'#fff':'#111');
    effectImage.dataset.orientation=orientation;
    effectImage.dataset.effect=mirror?(negative?'mirror-negative':'mirror'):(negative?'negative':'normal');
    effectImage.setAttribute('aria-label','Printer example: '+orientation+(mirror?', mirrored':'')+(negative?', negative':''));
  };
  $('setupMirror').addEventListener('change',syncEffectsImage);$('setupNegative').addEventListener('change',syncEffectsImage);
  $('pageSetupOpen').addEventListener('click',syncEffectsImage);doc.addEventListener('preview-updated',syncEffectsImage);syncEffectsImage();
  section.insertAdjacentHTML('afterbegin','<h3>Page size</h3><label for="setupPaperSize">Paper size</label><select id="setupPaperSize"><option value="custom">User Defined Size</option><option value="50.8,101.6">2 x 4</option><option value="101.6,101.6">4 x 4</option><option value="101.6,152.4">4 x 6</option></select>');
  const orientation=$('setupOrientation');orientation.innerHTML='<option value="normal">Portrait</option><option value="landscape">Landscape</option><option value="inverted">Portrait 180°</option><option value="landscape-inverted">Landscape 180°</option>';
  const orientationLabels={normal:'Portrait',landscape:'Landscape',inverted:'Portrait 180',"landscape-inverted":'Landscape 180'};
  orientation.insertAdjacentHTML('afterend','<div class="orientation-radio-group" role="radiogroup" aria-label="Print orientation"><div class="orientation-radios">'+Object.entries(orientationLabels).map(([value,text])=>`<label class="orientation-option"><input type="radio" name="setupOrientationRadio" value="${value}"><span>${text}</span></label>`).join('')+'</div></div><style>.orientation-radio-group{display:flex;align-items:center;gap:22px;margin:6px 0}.orientation-radios{display:flex;flex-direction:column;gap:10px}.orientation-option{display:flex;align-items:center;gap:8px;font:13px Segoe UI,sans-serif;color:var(--text,#1f2937);cursor:pointer}.orientation-option input{margin:0;accent-color:#16a34a}</style>');
  const orientationRadios=[...doc.querySelectorAll('input[name="setupOrientationRadio"]')];
  const syncOrientationPicker=()=>{const value=orientation.value||'normal';for(const radio of orientationRadios)radio.checked=radio.value===value;};
  orientation.hidden=true;orientation.setAttribute('aria-hidden','true');
  for(const radio of orientationRadios)radio.addEventListener('change',()=>{if(!radio.checked)return;orientation.value=radio.value;orientation.dispatchEvent(new Event('change',{bubbles:true}));});
  orientation.addEventListener('change',syncOrientationPicker);syncOrientationPicker();
  const orientHeading=[...section.querySelectorAll('h3')].find(h=>h.textContent.trim()==='Orientation and effects');
  const orientRow=orientHeading?.nextElementSibling?.classList?.contains('row')?orientHeading.nextElementSibling:null;
  if(orientHeading&&orientRow&&!section.querySelector('.setup-page-orient-grid')){
    const grid=doc.createElement('div');grid.className='setup-page-orient-grid';
    orientRow.after(grid);grid.append(orientRow,effects);
  }
  orientation.addEventListener('change',event=>{
    event.stopImmediatePropagation();if(!editing)return;readEditorIntoDraft();const wasLandscape=String(editing.page_orientation||'normal').startsWith('landscape');pushSnapshot();const selected=orientation.value,landscape=selected.startsWith('landscape'),p=editing.page;
    if(landscape!==wasLandscape){
      PageDesignOptions.rotateTemplateLayout(editing,!landscape);
      const page=editing.page;if(page?.enabled){[page.width_mm,page.height_mm]=[page.height_mm,page.width_mm];[page.rows,page.columns]=[page.columns,page.rows];[page.left_mm,page.top_mm]=[page.top_mm,page.left_mm];[page.right_mm,page.bottom_mm]=[page.bottom_mm,page.right_mm];const calculated=pageGapKey(page)===calculatedGapKey;[page.gap_x_mm,page.gap_y_mm]=[page.gap_y_mm,page.gap_x_mm];if(calculated)calculatedGapKey=pageGapKey(page);}
    }
    editing.page_orientation=selected;editing.print_orientation=selected.includes('inverted')?'inverted':'normal';refreshEditorUI();orientation.value=selected;drawEditorCanvas();touchEditor();
    // This handler stops the event before the dialog's own preview listener runs, so redraw the paper preview explicitly.
    queueMicrotask(()=>doc.dispatchEvent(new Event('preview-updated')));
  },true);
  $('setupPaperSize').onchange=()=>{const value=$('setupPaperSize').value;if(value==='custom'||!editing)return;readEditorIntoDraft();pushSnapshot();const [w,h]=value.split(',').map(Number);editing.page={...editing.page,enabled:true,width_mm:w,height_mm:h};window.applySingleSheetTemplate?.(editing.page);refreshEditorUI();drawEditorCanvas();touchEditor();};
  section.insertAdjacentHTML('beforeend','<h3>Template design options</h3><label class="checkbox"><input id="setupSeparateSides" type="checkbox"> Separate designs for front and back</label><label class="checkbox"><input id="setupBackRotate" type="checkbox"> Rotate back side 180°</label><label class="checkbox"><input id="setupPageTemplate" type="checkbox"> Enable page template</label><label for="setupDesignScope">Edit design</label><select id="setupDesignScope"><option value="front">Front / item template</option><option value="back">Back / item template</option><option value="page">Page template</option></select><p class="mini">Choose a design to edit on the canvas. Front and back are printed as separate jobs. Page objects print once across the whole sheet, including its margins.</p>');
  const designScope=$('setupDesignScope');
  const refresh=()=>{if(!editing)return;$('setupSeparateSides').checked=!!editing.separate_sides;$('setupBackRotate').checked=!!editing.back_rotate_180;$('setupBackRotate').disabled=!editing.separate_sides;$('setupPageTemplate').checked=!!editing.page_template_enabled;designScope.disabled=false;for(const option of designScope.options)option.disabled=false;designScope.value=editing.design_active||'front';{const stored=editing.page_orientation||(editing.print_orientation==='inverted'?'inverted':'normal');orientation.value=stored;}syncOrientationPicker();};
  function changeScope(target){readEditorIntoDraft();pushSnapshot();if(target==='back')editing.separate_sides=true;if(target==='page')editing.page_template_enabled=true;switchDesign(editing,target);editorSel=null;if(typeof editorSelection!=='undefined')editorSelection.clear();refreshEditorUI();renderEditorElements();drawEditorCanvas();touchEditor();refresh();}
  $('setupSeparateSides').onchange=()=>{readEditorIntoDraft();pushSnapshot();editing.separate_sides=$('setupSeparateSides').checked;if(!editing.separate_sides&&editing.design_active==='back')changeScope('front');refresh();drawEditorCanvas();touchEditor();};
  $('setupBackRotate').onchange=()=>{pushSnapshot();editing.back_rotate_180=$('setupBackRotate').checked;drawEditorCanvas();touchEditor();};
  $('setupPageTemplate').onchange=()=>{readEditorIntoDraft();pushSnapshot();editing.page_template_enabled=$('setupPageTemplate').checked;if(!editing.page_template_enabled&&editing.design_active==='page')changeScope(editing.design_side||'front');refresh();drawEditorCanvas();touchEditor();};
  // This select has its own design-switch transaction. Stop the generic modal
  // change handler from rereading stale Page Setup fields after the switch.
  designScope.addEventListener('change',event=>{event.stopPropagation();changeScope(designScope.value);});
  $('setupHelp').onclick=()=>root.alert('Page Setup: select a paper size or enter custom dimensions, choose one of four page orientations, and apply Mirror or Negative. Enable separate front/back designs and use Edit design to select the side. Each side is a separate print job. Rotate back side applies an additional 180° rotation when printing. Enable Page template and select it in Edit design to create page objects; they print once alongside all item labels. OK saves; Cancel restores the settings from when this window opened.');
  $('pageSetupOpen').addEventListener('click',()=>{window.reparentPageSetupControls?.();refresh();});doc.addEventListener('preview-updated',refresh);refresh();
  window.reparentPageSetupControls?.();
})(typeof window==='undefined'?globalThis:window);
