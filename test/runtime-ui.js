'use strict';
const {app}=require('electron');
const {renderLabelBody}=require('../lib/zpl');
const fs=require('fs'),os=require('os'),path=require('path');
const testData=fs.mkdtempSync(path.join(os.tmpdir(),'zebrabar-ui-'));
app.setPath('appData',testData);
const testProfile=path.join(testData,'Bratender');
fs.mkdirSync(path.join(testProfile,'templates'),{recursive:true});
fs.writeFileSync(path.join(testProfile,'templates','ui-check.json'),JSON.stringify({name:'UI check',width_mm:51,height_mm:25,dpi:300,elements:[],values:{},template_pages:[{name:'Preview 1',design:{elements:[{type:'box',x_mm:1,y_mm:1,width_mm:15,height_mm:10,fill_color:'#ff0000',stroke_color:'#ff0000'}]}},{name:'Preview 2',design:{elements:[{type:'box',x_mm:1,y_mm:1,width_mm:8,height_mm:10,fill_color:'#0000ff',stroke_color:'#0000ff'}]}}],stock:{name:'USER',type:'die-cut',liner_left_mm:1.27,liner_right_mm:1.27}}));
fs.writeFileSync(path.join(testProfile,'settings.json'),JSON.stringify({lastTemplate:'ui-check.json',connType:'ip',navbarMode:'auto-hide'}));
let failed=false;
app.on('browser-window-created',(_event,win)=>{
  win.on('show',()=>win.hide());win.webContents.setBackgroundThrottling(false);
  win.webContents.on('console-message',(_event,level,message)=>{if(level>=3){failed=true;console.error('RENDERER:',message);}});
  win.webContents.once('did-finish-load',async()=>{
    const run=code=>win.webContents.executeJavaScript(code);
    // Hidden windows do not receive compositor frames; drive animation logic deterministically.
    await run("window.requestAnimationFrame=callback=>setTimeout(()=>callback(performance.now()),16);window.cancelAnimationFrame=id=>clearTimeout(id);void 0;");
    const check=async(label,code)=>{if(!await run(code))throw Error(label);console.log('PASS '+label);};
    try{
      for(let i=0;i<100;i++){if(await run('!appInitializing'))break;await new Promise(r=>setTimeout(r,100));}
      console.log(await run("JSON.stringify({initializing:appInitializing,editing:!!editing,homeHidden:document.getElementById('projectHome').hidden,message:document.getElementById('previewFrame').innerText})"));
      await check('startup opens Project Home without building the editor canvas',"!appInitializing && !editing && !document.getElementById('projectHome').hidden");
      await run("(()=>{const saved=editing,damaged={type:'image',label:'Broken bitmap fixture',x_mm:3,y_mm:4,width_mm:10,height_mm:7,bitmap_width:8,bitmap_height:2,bitmap_hex:'ff'};try{editing={...saved,elements:[damaged,{type:'box',x_mm:20,y_mm:5,width_mm:8,height_mm:4}]};drawEditorCanvas();const svg=document.querySelector('#previewFrame .canvaswrap>svg');window.__bitmapRecovery={placeholder:!!svg?.querySelector('[data-invalid-bitmap=\"true\"]'),otherArtwork:!!svg?.querySelector('[data-label-element=\"1\"]'),startupError:!!document.querySelector('.workspace-startup-error'),original:damaged.bitmap_hex};}finally{editing=saved;drawEditorCanvas();}})()");
      await check('a corrupt saved image is represented in the editor without blocking other artwork or workspace startup',"window.__bitmapRecovery?.placeholder&&window.__bitmapRecovery.otherArtwork&&!window.__bitmapRecovery.startupError&&window.__bitmapRecovery.original==='ff'");
      await run("(()=>{const frame=document.getElementById('previewFrame'),svg=frame.querySelector('.canvaswrap>svg'),before={zoom:previewZoom,target:previewZoomTarget,pan:{...previewPan},width:svg.style.width,height:svg.style.height,aspect:svg.viewBox.baseVal.width/svg.viewBox.baseVal.height};frame.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,button:1,pointerId:71,clientX:200,clientY:200}));const ordinaryWheel=new WheelEvent('wheel',{bubbles:true,cancelable:true,deltaY:120}),zoomWheel=new WheelEvent('wheel',{bubbles:true,cancelable:true,ctrlKey:true,deltaY:-120});frame.dispatchEvent(ordinaryWheel);frame.dispatchEvent(zoomWheel);window.__middleWheel={before,ordinaryPrevented:ordinaryWheel.defaultPrevented,zoomPrevented:zoomWheel.defaultPrevented,after:{zoom:previewZoom,target:previewZoomTarget,pan:{...previewPan},width:svg.style.width,height:svg.style.height,aspect:svg.viewBox.baseVal.width/svg.viewBox.baseVal.height}};frame.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,cancelable:true,button:1,pointerId:71,clientX:200,clientY:200}));})()");
      await check('middle-button hold ignores wheel pan and zoom and preserves preview paper dimensions',"(()=>{const {before,after,ordinaryPrevented,zoomPrevented}=window.__middleWheel;return ordinaryPrevented&&zoomPrevented&&after.zoom===before.zoom&&after.target===before.target&&after.pan.x===before.pan.x&&after.pan.y===before.pan.y&&after.width===before.width&&after.height===before.height&&Math.abs(after.aspect-before.aspect)<1e-10&&!previewMiddlePan.active();})()");
      // Home keeps the first page static. Both source colours print black, so
      // check distinct artwork dimensions and retain the SVG identity too.
      await run(`(async()=>{
        const timeout=performance.now()+5000;
        const selector='#phRecent .ph-project[data-template-file="ui-check.json"] .ph-thumb svg';
        while(!document.querySelector(selector)&&performance.now()<timeout)await new Promise(r=>setTimeout(r,30));
        window.__homeThumb=document.querySelector(selector);
        window.__firstPage=()=>{const svg=document.querySelector(selector),rect=svg?.querySelector('[data-label-element="0"] rect');
          return !!rect&&svg===window.__homeThumb&&rect.getAttribute('width')==='15'&&rect.getAttribute('height')==='10'&&rect.getAttribute('fill')==='#000000';};
      })()`);
      await check('Project Home multi-page card starts with the first page artwork','window.__firstPage()');
      await new Promise(r=>setTimeout(r,3100));
      await check('Home retains the same first-page SVG after three seconds','window.__firstPage()');
      await check('Print dialog does not open by itself at startup',"(()=>{const d=document.getElementById('printDialog');return !d.open&&getComputedStyle(d).display==='none'&&d.getClientRects().length===0;})()");
      await run("(async()=>{await window.selectProjectTemplate('ui-check.json');window.hideProjectHome();})()");
      await run("document.getElementById('pageSetupOpen').click(); document.getElementById('tabPage').click();");
      await check('Page Setup measurement suffix exposes a unit selector',"!!document.querySelector('#pageW + .unit-suffix select')");
      await run("(()=>{window.__unitBefore=editing.page?.width_mm;const s=document.querySelector('#pageW + .unit-suffix select');s.value='in';s.dispatchEvent(new Event('change',{bubbles:true}));})()");
      await check('unit selector changes global preference without changing physical page size',"settings.unit==='in'&&editing.page?.width_mm===window.__unitBefore&&document.querySelector('#pageW + .unit-suffix select').value==='in'");
      await run("document.getElementById('setupCancel').click();");
      win.webContents.sendInputEvent({type:'keyDown',keyCode:'P',modifiers:['control']});
      await new Promise(r=>setTimeout(r,150));
      await check('fresh Ctrl+P opens Print once',"document.getElementById('printDialog').open");
      await run("document.getElementById('pdCancel').click();");
      win.webContents.sendInputEvent({type:'keyDown',keyCode:'P',modifiers:['control','isAutoRepeat']});
      await new Promise(r=>setTimeout(r,150));
      await check('held Ctrl+P does not reopen Print after Cancel',"(()=>{const d=document.getElementById('printDialog');return !d.open&&getComputedStyle(d).display==='none'&&d.getClientRects().length===0;})()");
      win.webContents.sendInputEvent({type:'keyUp',keyCode:'P',modifiers:['control']});
      await run("window.openPrintDialog();");
      await check('Print opens visibly above the navbar',"(()=>{const d=document.getElementById('printDialog'),r=d.getBoundingClientRect(),cancel=document.getElementById('pdCancel'),b=cancel.getBoundingClientRect();return d.open&&getComputedStyle(d).display==='flex'&&r.height>0&&cancel.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));})()");
      await run("document.querySelector('#printDialog .modal-window-controls button:last-child').click();");
      await new Promise(r=>setTimeout(r,100));
      await check('titlebar Close removes Print from the screen',"(()=>{const d=document.getElementById('printDialog');return !d.open&&getComputedStyle(d).display==='none'&&d.getClientRects().length===0;})()");
      await check('Return to Home handles the unsaved test document',`(async()=>{
        const go=window.showProjectHome();
        const discard=document.querySelector('dialog[open] [data-close-discard]');
        if(discard){
          if(editing?.name!=='UI check')throw Error('Unexpected test document');
          discard.click();
        }
        return await go && !document.getElementById('projectHome').hidden;
      })()`);
      await run("document.getElementById('phNew').click();");
      await check('Project Home Create a New Label opens a visible wizard layer',"(()=>{const home=document.getElementById('projectHome'),dialog=document.getElementById('newLabelWizard');const visible=dialog.open&&Number(getComputedStyle(dialog).zIndex)>Number(getComputedStyle(home).zIndex);dialog.close();return visible&&!home.hidden;})()");
      await run("window.openNewLabelWizard();");
      await check('All four wizard controls keep their icons and text inside a narrow footer',`(()=>{
        const dialog=document.getElementById('newLabelWizard'),footer=dialog.querySelector('footer');
        dialog.style.setProperty('width','440px','important');
        const fr=footer.getBoundingClientRect(),buttons=[...footer.querySelectorAll('button')];
        const ok=buttons.map(b=>b.textContent.trim()).join(',')==='Back,Next,Cancel,Finish' && buttons.every(b=>{
          const br=b.getBoundingClientRect(),icon=b.querySelector('svg')?.getBoundingClientRect();
          const text=[...b.childNodes].find(n=>n.nodeType===3&&n.textContent.trim())||b.querySelector('span');
          if(!text||!icon)return false;
          const range=document.createRange();range.selectNodeContents(text);
          const label=range.getBoundingClientRect();
          return icon.width>=14&&label.width>0&&br.left>=fr.left-1&&br.right<=fr.right+1&&br.top>=fr.top-1&&br.bottom<=fr.bottom+1
            &&[icon,label].every(box=>box.left>=br.left-1&&box.right<=br.right+1&&box.top>=br.top-1&&box.bottom<=br.bottom+1);
        });
        dialog.style.removeProperty('width');dialog.close();
        return ok;
      })()`);
      await run("window.hideProjectHome()");
      await check('Preview Settings shows the Page Setup sheet and applies the configured Snap step',`(async()=>{
        const dialog=document.querySelector('.preview-settings-dialog'),snap=document.getElementById('chkSnap'),step=document.getElementById('gridStep');
        dialog.showModal();
        try {
          step.value='0.5';
          const sample=async enabled=>{
            snap.checked=enabled;snap.dispatchEvent(new Event('change',{bubbles:true}));
            await new Promise(r=>setTimeout(r,60));
            const svg=dialog.querySelector('.modal-paper-preview[data-paper-look="page-setup"] svg');
            if(!svg?.querySelector('rect,path')||svg.querySelector('[data-pointer-preview]'))throw Error('Missing Page Setup preview');
            return PreviewSnap.coordinates(3.21,5.82,snap.checked,Number(step.value));
          };
          const free=await sample(false),locked=await sample(true);
          return free.xMm===3.2&&free.yMm===5.8&&locked.xMm===3&&locked.yMm===6;
        }finally{dialog.close();}
      })()`);
      await new Promise(r=>setTimeout(r,150));
      await check('Ribbon and sidebar match IPC while the title identifies the document',`(async()=>{
        const version='v'+await window.zebra.appVersion();
        return version===window.appDisplayVersion && document.getElementById('ribbonVersion').textContent===version
          && document.getElementById('sidebarVersion').textContent===version && document.getElementById('appVersion').textContent==='Q-Label'
          && document.title==='UI check - Q-Label';
      })()`);
      await run("(()=>{const dialog=document.getElementById('printDialog');dialog.showModal();const footer=dialog.querySelector('footer');window.__printFooterBottomGap=Math.abs(dialog.getBoundingClientRect().bottom-footer.getBoundingClientRect().bottom);window.__printFooterBodyOverflow=getComputedStyle(dialog.querySelector('.pd-body')).overflowY;dialog.close();})()");
      await check('Print dialog action footer is flush with the modal bottom while settings scroll inside',"window.__printFooterBottomGap<=1&&window.__printFooterBodyOverflow==='auto'");
      await run("(async()=>{const t=structuredClone(editing);t.width_mm=25;t.height_mm=20;t.margin_mm={left:0,right:0,top:0,bottom:0};t.page={enabled:true,width_mm:55,height_mm:20,rows:1,columns:2,left_mm:2.5,right_mm:2.5,top_mm:0,bottom_mm:0,gap_x_mm:0,gap_y_mm:0};t.print_media={width_mm:25,height_mm:20};t.elements=[];window.__multiColumnMediaFitResult=await window.rasterizePrintGraphic(t,{}, {text:'graphic'},[]).then(result=>({columns:result.page?.columns,width:result.width_mm,paperWidth:result.page?.width_mm})).catch(error=>({error:error.message}));})()");
      await check('measured-media Print artwork preparation keeps a two-column page layout',"window.__multiColumnMediaFitResult?.columns===2&&window.__multiColumnMediaFitResult?.width===25&&window.__multiColumnMediaFitResult?.paperWidth===55&&!window.__multiColumnMediaFitResult?.error");
      await check('Print has a printer icon, Enter hint, a single Cancel, Preview and Test Print in More',`(()=>{
        const footer=document.querySelector('#printDialog footer');
        return !!footer.querySelector('#pdPrint>svg path[d*="M17 11"]') && !!footer.querySelector('#pdPrint .pd-enter-key svg')
          && footer.querySelectorAll('#pdCancel').length===1 && footer.querySelector('#pdCancel').textContent.trim()==='Cancel'
          && footer.querySelector('#pdPreview').textContent.trim()==='Preview' && footer.querySelector('#pdTest').textContent.trim()==='Test Print'
          && !!footer.querySelector('#pdOverflow') && !document.querySelector('#pdClose');
      })()`);
      await run("document.getElementById('printDialog').showModal();document.querySelector('#printDialog .modal-window-controls [aria-label=\"Close window\"]')?.click();");
      await new Promise(r=>setTimeout(r,40));
      await check('Print dialog titlebar Close control closes the modal',"(()=>{const d=document.getElementById('printDialog');return !d.open&&getComputedStyle(d).display==='none'&&d.getClientRects().length===0;})()");
      await run("document.getElementById('printDialog').showModal();document.getElementById('pdCancel').click();");
      await check('Print dialog Cancel closes the modal',"(()=>{const d=document.getElementById('printDialog');return !d.open&&getComputedStyle(d).display==='none'&&d.getClientRects().length===0;})()");
      await run("(()=>{const saved={editing,editorSel,editorSelection:new Set(editorSelection)},original=drawEditorCanvas;editing={name:'Selection check',width_mm:60,height_mm:35,dpi:203,unit:'mm',margin_mm:{left:0,top:0},values:{},elements:[{type:'text',text:'Text selection',font_family:'Arial',font_size_pt:14,x_mm:8,y_mm:9}]};editorSelection.clear();editorSel=-1;drawEditorCanvas();const svg=liveOverlay();let redraws=0;drawEditorCanvas=(...args)=>{redraws++;return original(...args);};for(let i=0;i<3;i++){selectElement(0);selectElement(-1);}drawEditorCanvas=original;window.__textSelectionPerf={redraws,svgPreserved:liveOverlay()===svg,selected:editorSelection.size};editing=saved.editing;editorSel=saved.editorSel;editorSelection=saved.editorSelection;renderEditorElements();drawEditorCanvas();})()");
      await check('repeated Text select/deselect preserves the canvas SVG without a full redraw',"window.__textSelectionPerf.redraws===0&&window.__textSelectionPerf.svgPreserved&&window.__textSelectionPerf.selected===0");
      await check('Help actions use keyboard and information SVG icons',"(()=>{const keyboard=document.querySelector('[aria-label=\"Keyboard shortcuts\"] svg[data-icon=\"keyboard-shortcuts\"]'),about=document.querySelector('[aria-label=\"About Q-Label\"] svg[data-icon=\"about\"]');return !!keyboard?.querySelector('rect')&&!!keyboard?.querySelector('path')?.getAttribute('d').includes('M8 16.5h8')&&about?.querySelector('circle')?.getAttribute('r')==='9'&&about.querySelector('path')?.getAttribute('d')==='M12 11v5'&&!!about.querySelector('circle[cy=\"8\"]');})()");
      await check('Recently Used Objects and Data Sources each have a half-height internal scroll area',"(()=>{const sidebar=document.getElementById('insertSidebar'),regions=[sidebar.querySelector('.insert-recent-objects'),sidebar.querySelector('.insert-data-sources')],half=sidebar.clientHeight/2;return !sidebar.clientHeight||regions.every(region=>region&&getComputedStyle(region).overflowY==='auto'&&(getComputedStyle(region).maxHeight==='50%'||region.clientHeight<=half+1));})()");
      await check('Seagull font and proprietary symbol family are not loaded',"!window.SeagullSymbols&&![...document.fonts].some(font=>font.family.includes('Seagull'))&&![...document.querySelector('.format-font').options].some(option=>option.value.includes('Seagull'))");
      await check('Monochrome formatting excludes the retired colour and No Fill pickers',"!document.querySelector('.text-format-row .format-no-fill, #ribbon-home input[type=color]')");
      await new Promise(r=>setTimeout(r,300));
      await run("openEditor({name:'UI tools',width_mm:51,height_mm:25,dpi:300,elements:[],values:{}});window.hideProjectHome();window.useObjectTool('qrcode');");
      await check('QR tool creates object and recent entry',"editing.elements.at(-1).type==='qrcode' && document.querySelector('#recentObjectTools [data-add=qrcode]')");
      await run("document.activeElement.blur(); document.getElementById('previewFrame').focus();");
      win.webContents.sendInputEvent({type:'keyDown',keyCode:'Z',modifiers:['control']});win.webContents.sendInputEvent({type:'keyUp',keyCode:'Z',modifiers:['control']});
      await new Promise(r=>setTimeout(r,100));
      await check('Ctrl+Z undoes insertion',"editing.elements.length===0");
      win.webContents.sendInputEvent({type:'keyDown',keyCode:'Z',modifiers:['control','shift']});win.webContents.sendInputEvent({type:'keyUp',keyCode:'Z',modifiers:['control','shift']});
      await new Promise(r=>setTimeout(r,100));
      await check('Ctrl+Shift+Z redoes insertion',"editing.elements.length===1 && redoStack.length===0");
      win.webContents.sendInputEvent({type:'keyDown',keyCode:'Z',modifiers:['control']});win.webContents.sendInputEvent({type:'keyUp',keyCode:'Z',modifiers:['control']});
      await new Promise(r=>setTimeout(r,100));
      await check('Ctrl+Z still undoes after Ctrl+Shift+Z',"editing.elements.length===0 && undoStack.length===0 && redoStack.length===1");
      await run("(()=>{document.querySelector('.shape-insert-command').click();const choice=document.querySelector('.shape-preset-choice[data-shape-preset=cube]'),transfer=new DataTransfer();window.__shapePreset=choice.dataset.shapePreset;choice.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:transfer}));window.__shapeTransfer=transfer;})()");
      await new Promise(r=>setTimeout(r,80));
      await run("(()=>{const frame=document.getElementById('previewFrame'),svg=frame.querySelector('.canvaswrap > svg'),r=svg.getBoundingClientRect();frame.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:window.__shapeTransfer,clientX:r.left+r.width*.42,clientY:r.top+r.height*.38}));})()");
      await check('dragging a preset from Shapes places it at the canvas drop point and identifies its shape',"editing.elements.length===1&&editing.elements[0].shape_preset===window.__shapePreset&&editing.elements[0].type==='image'&&editorSelection.has(0)&&!document.querySelector('.shape-picker').open&&elementTypeLabel(editing.elements[0])===editing.elements[0].label&&[...document.querySelectorAll('#recentObjectTools .insert-tool')].some(button=>button.title==='Add '+editing.elements[0].label&&button.querySelector('svg svg path')?.getAttribute('d')===window.ShapeTools.paths(window.__shapePreset)[0].d)");
      await run("(()=>{const original=JSON.parse(JSON.stringify(editing.elements[0])),variant=JSON.parse(JSON.stringify(original));variant.shape_baked='legacy-different-cache';settings.recentObjectEntries=[{key:'old-cube-a',name:'Cube',element:original},{key:'old-cube-b',name:'Cube',element:variant}];renderRecentToolButtons();})()");
      await check('legacy duplicate Cube entries collapse into one Recent Object',"settings.recentObjectEntries.length===1&&[...document.querySelectorAll('#recentObjectTools .insert-tool')].filter(button=>button.title==='Add '+editing.elements[0].label).length===1");
      await run("(()=>{const width=80,height=40,bytes=new Uint8Array(Math.ceil(width/8)*height);for(let y=2;y<38;y++){for(let x=4;x<16;x++)bytes[y*10+(x>>3)]|=128>>(x&7);for(let x=24;x<36;x++)bytes[y*10+(x>>3)]|=128>>(x&7);for(let x=48;x<60;x++)bytes[y*10+(x>>3)]|=128>>(x&7);for(let x=68;x<76;x++)bytes[y*10+(x>>3)]|=128>>(x&7);}const element={type:'image',label:'Electrical v1.0 · U+F065',transparent_background:true,bitmap_width:width,bitmap_height:height,bitmap_hex:Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('')};settings.recentObjectEntries=[{key:'ce-bitmap',name:element.label,element}];renderRecentToolButtons();window.__ceThumbSvg=document.querySelector('#recentObjectTools .insert-tool svg');window.__ceRecentThumbnail=window.__ceThumbSvg?.querySelector('svg path')?.getAttribute('d')||'';})()");
      await check('bitmap symbol thumbnail preserves CE strokes and source aspect ratio',"(()=>{const d=window.__ceRecentThumbnail,art=window.__ceThumbSvg;return d.includes('M1 1h3v1h-3z')&&d.includes('M6 1h3v1h-3z')&&d.includes('M12 1h3v1h-3z')&&d.includes('M17 1h2v1h-2z')&&art.querySelector('path')?.getAttribute('transform')==='translate(2 7) scale(1 0.5)'&&art.querySelector('path')?.getAttribute('shape-rendering')==='crispEdges';})()");
      await run("noteRecentObjectUsage(editing.elements[0])");
      await run("window.openObjectProperties(0)");
      await check('shape presets open Shape Properties instead of Picture Properties',"document.querySelector('#objectProperties header strong').textContent===editing.elements[0].label+' Properties'&&[...document.querySelectorAll('#objectProperties nav button')].some(button=>button.textContent==='Shape')");
      await run(`(async()=>{
        const dialog=document.getElementById('objectProperties');
        const closed=new Promise(done=>dialog.addEventListener('close',done,{once:true}));
        dialog.querySelector('header button[aria-label=Close]').click();
        await closed;
      })()`);
      await run("(()=>{const item=editing.elements[0],button=[...document.querySelectorAll('#recentObjectTools .insert-tool')].find(node=>node.title==='Add '+item.label),transfer=new DataTransfer(),svg=document.querySelector('#previewFrame .canvaswrap > svg'),r=svg.getBoundingClientRect(),x=r.left+r.width*.7,y=r.top+r.height*.62;window.__recentDropPoint=clientToMm({clientX:x,clientY:y},liveOverlay());window.__recentDropBox=window.LabelPreview.computeBoxes({...editing,elements:[item]},sampleData(editing))[0];button.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:transfer}));window.__recentObjectTransfer=transfer;document.getElementById('previewFrame').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transfer,clientX:x,clientY:y}));})()");
      await check('dragging a recent shape object places its center at the drop point',"(()=>{const item=editing.elements.at(-1),margin=editing.margin_mm||{},box=window.__recentDropBox,p=window.__recentDropPoint;return editing.elements.length===2&&item.shape_preset===editing.elements[0].shape_preset&&Math.abs(item.x_mm-snapVal(p.x-(Number(margin.left)||0)-box.w/2))<.01&&Math.abs(item.y_mm-snapVal(p.y-(Number(margin.top)||0)-box.h/2))<.01;})()");
      await run("editing.elements=[];editorSel=null;editorSelection.clear();undoStack=[];redoStack=[];updateUndoButtons();drawEditorCanvas();");
      await check('SVG and Shape objects use their own selection names',"elementTypeLabel({type:'image',label:'mark.svg',source_format:'svg'})==='SVG'&&elementTypeLabel({type:'image',label:'Cube',shape_preset:'cube'})==='Cube'");
      await run("(()=>{const file=new File(['<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"20\" height=\"10\"><rect width=\"20\" height=\"10\" fill=\"black\"/></svg>'],'runtime-test.svg',{type:'image/svg+xml'}),transfer=new DataTransfer();transfer.items.add(file);const input=document.getElementById('imageFile');input.files=transfer.files;input.dispatchEvent(new Event('change'));})()");
      await new Promise(r=>setTimeout(r,250));
      await check('SVG file imports retain SVG identity and selection name',"editing.elements.at(-1)?.source_format==='svg'&&elementTypeLabel(editing.elements.at(-1))==='SVG'");
      await run("editing.elements=[];editorSel=null;editorSelection.clear();undoStack=[];redoStack=[];updateUndoButtons();drawEditorCanvas();");
      await run("(()=>{editing.elements=[{type:'image',label:'Picture',placeholder:true,x_mm:3,y_mm:3,width_mm:20,height_mm:15}];editorSel=null;editorSelection.clear();drawEditorCanvas();const input=document.getElementById('imageFile');window.__imageClicks=0;const orig=input.click.bind(input);input.click=()=>{window.__imageClicks++;};const clickHit=()=>{const hit=document.querySelector('#previewFrame .hit[data-hit=\"0\"]'),r=hit.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;hit.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,clientX:x,clientY:y}));window.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,button:0,clientX:x,clientY:y}));};clickHit();window.__afterFirstSelect={selected:editorSelection.has(0)&&editorSelection.size===1,clicks:window.__imageClicks};clickHit();window.__afterSecondImport={selected:editorSelection.has(0),clicks:window.__imageClicks};input.click=orig;})()");
      await check('first picture click selects without importing',"window.__afterFirstSelect.selected && window.__afterFirstSelect.clicks===0");
      await check('second picture click imports a file into the selected frame',"window.__afterSecondImport.clicks===1");
      await run("document.getElementById('objectProperties').close();openEditor({name:'Context menu',width_mm:51,height_mm:25,dpi:300,elements:[],values:{}});window.clearEditorObjectSelection();window.DataEditTool.setActive(false);document.querySelector('[aria-controls=ribbon-insert]').click();");
      await new Promise(r=>setTimeout(r,80));
      await run("(()=>{const frame=document.getElementById('previewFrame'),menu=document.querySelector('.object-context-menu');frame.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:80,clientY:80}));[...menu.querySelectorAll('.ocm-tabs button')].find(b=>b.textContent==='Home')?.click();const format=menu.querySelector('.ocm-home-format'),lines=[...format.querySelectorAll('.text-format-line')];window.__homeMenuX={rows:lines.length,direction:getComputedStyle(format).flexDirection,scroll:getComputedStyle(format.querySelector('.ocm-home-format-scroll')).overflowX,tabNames:[...menu.querySelectorAll('.ocm-tabs button')].map(b=>b.textContent),menuOverflow:getComputedStyle(menu).overflowX};menu.hidden=true;})()");
      await check('Home menu packs the available controls into the compact format row',"window.__homeMenuX.rows===1 && window.__homeMenuX.direction==='column' && window.__homeMenuX.scroll==='visible' && window.__homeMenuX.menuOverflow==='hidden'");
      await run("(()=>{const frame=document.getElementById('previewFrame'),menu=document.querySelector('.object-context-menu');const open=()=>frame.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:90,clientY:90}));open();[...menu.querySelectorAll('.ocm-tabs button')].find(b=>b.textContent==='Home').click();menu.hidden=true;open();window.__rememberedHome=menu.querySelector('.ocm-tabs button')?.getAttribute('aria-selected')==='true'&&!menu.querySelector('.ocm-home-format')?.closest('.ocm-pane')?.hidden;menu.hidden=true;open();[...menu.querySelectorAll('.ocm-tabs button')].find(b=>b.textContent==='Insert').click();menu.hidden=true;open();window.__rememberedInsert=menu.querySelectorAll('.ocm-tabs button')[1]?.getAttribute('aria-selected')==='true'&&!menu.querySelector('[aria-label=\"Insert tools\"]')?.closest('.ocm-pane')?.hidden;menu.hidden=true;})()");
      await check('context menu remembers the last Home or Insert tab',"window.__rememberedHome && window.__rememberedInsert");
      await run("editing.elements=[];editorSel=null;editorSelection.clear();undoStack=[];redoStack=[];updateUndoButtons();drawEditorCanvas();");
      await run("window.useObjectTool('text');");
      await new Promise(r=>setTimeout(r,100));
      await run("document.querySelector('#canvasTextEditor')?.blur();window.DataEditTool.setActive(false);window.clearEditorObjectSelection();");
      await new Promise(r=>setTimeout(r,80));
      // A normal click on a glyph starts typing. Ctrl+click selects the text object.
      const selectTextObject=()=>run(`(()=>{
        const hit=document.querySelector('#previewFrame .hit[data-hit="0"]'),r=hit.getBoundingClientRect();
        const p={bubbles:true,button:0,ctrlKey:true,clientX:r.left+r.width/2,clientY:r.top+r.height/2};
        hit.dispatchEvent(new PointerEvent('pointerdown',{...p,buttons:1}));
        window.dispatchEvent(new PointerEvent('pointerup',{...p,buttons:0}));
      })()`);
      await selectTextObject();
      await new Promise(r=>setTimeout(r,80));
      await check('clicking a canvas object selects it without adding a no-op undo step',"editorSelection.has(0) && ['previewFrame','canvasTextEditor'].includes(document.activeElement.id) && undoStack.length===1");
      await run("document.getElementById('canvasTextEditor')?.blur();drawEditorCanvas();");
      await check('text selection outline matches the letters',"(()=>{const svg=liveOverlay(),text=svg.querySelector('g[data-label-element=\"0\"] text'),sel=svg.querySelector('.sel');if(!text||!sel)return false;const ink=text.getBBox(),sx=Number((text.parentElement.getAttribute('transform').match(/scale\\(([-\\d.]+)/)||[])[1]||1),width=Number(sel.getAttribute('width'));return Math.abs(width-ink.width*sx)<0.35 && width>0;})()");
      await new Promise(r=>setTimeout(r,550));
      await run("(()=>{document.querySelector('#canvasTextEditor')?.blur();window.__undoTestPosition={x:editing.elements[0].x_mm,y:editing.elements[0].y_mm};const hit=document.querySelector('#previewFrame .line-move-hit'),r=hit.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;hit.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,buttons:1,clientX:x,clientY:y}));document.getElementById('previewFrame').dispatchEvent(new PointerEvent('pointermove',{bubbles:true,button:0,buttons:1,clientX:x+30,clientY:y+20}));window.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,button:0,buttons:0,clientX:x+30,clientY:y+20}));})()");
      await new Promise(r=>setTimeout(r,120));
      await check('dragging a selected object records one undoable change',"undoStack.length===2 && (editing.elements[0].x_mm!==window.__undoTestPosition.x || editing.elements[0].y_mm!==window.__undoTestPosition.y)");
      win.webContents.sendInputEvent({type:'keyDown',keyCode:'Z',modifiers:['control']});win.webContents.sendInputEvent({type:'keyUp',keyCode:'Z',modifiers:['control']});
      await new Promise(r=>setTimeout(r,100));
      await check('Ctrl+Z reverses the object movement',"undoStack.length===1 && editing.elements[0].x_mm===window.__undoTestPosition.x && editing.elements[0].y_mm===window.__undoTestPosition.y");
      await run("document.querySelector('#canvasTextEditor')?.blur();DataEditTool.setActive(false);window.clearEditorObjectSelection()");await selectTextObject();
      await new Promise(r=>setTimeout(r,80));
      await check('object can be selected again after undoing its move',"editorSelection.has(0) && ['previewFrame','canvasTextEditor'].includes(document.activeElement.id)");
      await run("document.querySelector('#canvasTextEditor')?.blur();DataEditTool.setActive(false);document.getElementById('previewFrame').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,clientX:60,clientY:210}));window.dispatchEvent(new PointerEvent('pointerup',{button:0,clientX:60,clientY:210}));");
      await check('clicking outside the white page clears the selected object',"editorSelection.size===0 && editorSel===-1 && !document.querySelector('#previewFrame .sel')");
      await run("(()=>{const frame=document.getElementById('previewFrame'),menu=document.querySelector('.object-context-menu');frame.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:40,clientY:40}));window.__objectMenuOpened=!!menu&&!menu.hidden;window.__objectMenuNoAutoCommandFocus=!menu.querySelector('button:focus');frame.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,button:0,clientX:70,clientY:70}));window.dispatchEvent(new PointerEvent('pointerup',{button:0,clientX:70,clientY:70}));window.__objectMenuClosedOnCanvasClick=menu.hidden;})()");
      await check('object context menu does not auto-focus a command button',"window.__objectMenuNoAutoCommandFocus");
      await check('object context menu closes when clicking elsewhere on the canvas',"window.__objectMenuOpened&&window.__objectMenuClosedOnCanvasClick");
      await run("document.querySelector('#canvasTextEditor')?.blur();DataEditTool.setActive(false);window.clearEditorObjectSelection()");await selectTextObject();
      await new Promise(r=>setTimeout(r,80));
      await check('canvas object can be selected again after clicking the workspace',"editorSelection.has(0)");
      await check('paragraph alignment stays enabled on selected text in Select mode',"['Align text left','Center text','Align text right'].every(label=>{const button=document.querySelector('#ribbon-home button[aria-label='+JSON.stringify(label)+']');return button&&!button.disabled;})&&!DataEditTool.isActive()");
      await run(`(()=>{
        const hit=document.querySelector('#previewFrame .hit[data-hit="0"]');
        const text=liveOverlay().querySelector('[data-label-element="0"] text');
        const r=text.getBoundingClientRect();
        hit.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2,clientX:r.left+r.width/2,clientY:r.top+r.height/2}));
        const command=[...document.querySelectorAll('.object-context-menu [role=menuitem]')].find(button=>button.querySelector('.ocm-label')?.textContent==='Edit');
        if(!command)throw Error('Missing Edit command');
        command.click();
      })()`);
      await check('context menu Edit opens inline text without switching tools',"document.activeElement.id==='canvasTextEditor' && !DataEditTool.isActive()");
      await run('window.__beforeAlign=structuredClone(editing.elements[0])');
      const alignPositions=await run(`(()=>{
        const positions=[];
        const origin=editing.elements[0].x_mm;
        editing.elements[0].text_box_width_mm=35;
        for(const [label,value] of [['Align text left','left'],['Center text','center'],['Align text right','right']]){
          const button=document.querySelector('#ribbon-home button[aria-label="'+label+'"]');
          if(!button||button.disabled)throw Error(label+' unavailable during editing');
          button.click();
          if(editing.elements[0].text_align!==value)throw Error(label+' did not apply');
          if(editing.elements[0].x_mm!==origin||editing.elements[0].text_box_width_mm!==35)throw Error(label+' changed the text box');
          positions.push(liveOverlay().querySelector('[data-label-element="0"] text').getBoundingClientRect().left);
        }return positions;
      })()`);
      if(!(alignPositions[0]<alignPositions[1]&&alignPositions[1]<alignPositions[2]))throw Error('Left, center and right did not move the text');
      console.log('PASS Left, center and right align text inside the fixed box');
      await run("window.CanvasTextEditor.commit();editing.elements[0]=window.__beforeAlign;delete window.__beforeAlign;renderEditorElements();drawEditorCanvas();document.getElementById('previewFrame').focus();");
      win.webContents.sendInputEvent({type:'keyDown',keyCode:'X',modifiers:['control']});win.webContents.sendInputEvent({type:'keyUp',keyCode:'X',modifiers:['control']});
      await new Promise(r=>setTimeout(r,100));
      await check('Ctrl+X cuts the object selected on canvas',"editing.elements.length===0 && !!elementClipboard?.length");
      win.webContents.sendInputEvent({type:'keyDown',keyCode:'Z',modifiers:['control']});win.webContents.sendInputEvent({type:'keyUp',keyCode:'Z',modifiers:['control']});
      await new Promise(r=>setTimeout(r,100));
      await check('Ctrl+Z restores the object after cutting it',"editing.elements.length===1 && editing.elements[0].type==='text'");
      win.webContents.sendInputEvent({type:'keyDown',keyCode:'C',modifiers:['control']});win.webContents.sendInputEvent({type:'keyUp',keyCode:'C',modifiers:['control']});
      await new Promise(r=>setTimeout(r,80));
      await check('Ctrl+C copies the selected canvas object',"elementClipboard?.length===1 && elementClipboard[0].type==='text' && editing.elements.length===1");
      await run("(()=>{const element=editing.elements[0];element.text='Resize me';element.text_scale_x=1;element.text_scale_y=1;selectElement(0);drawEditorCanvas();const handle=document.querySelector('#previewFrame .handle-hit[data-handle=\"0\"][data-anchor=\"se\"]'),r=handle.getBoundingClientRect();window.__textAspect={ratio:element.text_scale_x/element.text_scale_y};const x=r.left+r.width/2,y=r.top+r.height/2;handle.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,shiftKey:true,clientX:x,clientY:y}));window.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,button:0,buttons:1,shiftKey:true,clientX:x+30,clientY:y+16}));window.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,button:0,shiftKey:true,clientX:x+30,clientY:y+16}));})()");
      await new Promise(r=>setTimeout(r,100));
      await check('Shift+dragging a text corner preserves its aspect ratio',"Math.abs(editing.elements[0].text_scale_x/editing.elements[0].text_scale_y-window.__textAspect.ratio)<0.02 && (editing.elements[0].text_scale_x!==1 || editing.elements[0].text_scale_y!==1)");
      await run("(()=>{window.__shiftDrag={x:editing.elements[0].x_mm,y:editing.elements[0].y_mm};const hit=document.querySelector('#previewFrame .hit[data-hit=\\\"0\\\"]'),r=hit.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;hit.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,shiftKey:true,clientX:x,clientY:y}));window.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,button:0,shiftKey:true,buttons:1,clientX:x+12,clientY:y+8}));window.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,button:0,shiftKey:true,buttons:1,clientX:x+40,clientY:y+24}));window.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,button:0,shiftKey:true,clientX:x+40,clientY:y+24}));})()");
      await new Promise(r=>setTimeout(r,80));
      await check('Shift+drag moves the object instead of only toggling selection',"editorSelection.has(0) && (editing.elements[0].x_mm!==window.__shiftDrag.x || editing.elements[0].y_mm!==window.__shiftDrag.y)");
      await run("(()=>{selectElement(0);window.__altSingle={x:editing.elements[0].x_mm,y:editing.elements[0].y_mm,count:editing.elements.length,undo:undoStack.length};const hit=document.querySelector('#previewFrame .hit[data-hit=\"0\"]'),r=hit.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;hit.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,button:0,altKey:true,clientX:x,clientY:y}));window.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,cancelable:true,button:0,buttons:1,altKey:true,clientX:x+24,clientY:y+18}));window.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,cancelable:true,button:0,altKey:true,clientX:x+24,clientY:y+18}));})()");await new Promise(r=>setTimeout(r,90));
      await check('Alt+drag duplicates and moves a single object as one undo step',"editing.elements.length===window.__altSingle.count+1&&Math.abs(editing.elements[0].x_mm-window.__altSingle.x)<.001&&Math.abs(editing.elements[0].y_mm-window.__altSingle.y)<.001&&editorSelection.size===1&&editorSelection.has(1)&&(editing.elements[1].x_mm!==editing.elements[0].x_mm||editing.elements[1].y_mm!==editing.elements[0].y_mm)&&undoStack.length===window.__altSingle.undo+1");
      await run("undo()");await new Promise(r=>setTimeout(r,70));
      await check('Undo removes the single Alt+drag duplicate and restores the original',"editing.elements.length===1&&Math.abs(editing.elements[0].x_mm-window.__altSingle.x)<.001&&Math.abs(editing.elements[0].y_mm-window.__altSingle.y)<.001");
      await run("(()=>{editing.elements.push({type:'text',label:'Group member',text:'Group',font_family:'Arial',font_size_pt:12,x_mm:25,y_mm:14,width_mm:12,height_mm:5});renderEditorElements();editorSelection=new Set([0,1]);editorSel=1;drawEditorCanvas();window.__altGroup=editing.elements.slice(0,2).map(item=>({x:item.x_mm,y:item.y_mm}));const hit=document.querySelector('#previewFrame .hit[data-hit=\"0\"]'),r=hit.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;hit.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,button:0,altKey:true,clientX:x,clientY:y}));window.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,cancelable:true,button:0,buttons:1,altKey:true,clientX:x+28,clientY:y+20}));window.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,cancelable:true,button:0,altKey:true,clientX:x+28,clientY:y+20}));})()");await new Promise(r=>setTimeout(r,90));
      await check('Alt+drag duplicates and moves a multi-selection together',"editing.elements.length===4&&editorSelection.size===2&&editorSelection.has(2)&&editorSelection.has(3)&&Math.abs(editing.elements[0].x_mm-window.__altGroup[0].x)<.001&&Math.abs(editing.elements[1].x_mm-window.__altGroup[1].x)<.001&&Math.abs((editing.elements[2].x_mm-window.__altGroup[0].x)-(editing.elements[3].x_mm-window.__altGroup[1].x))<.02&&Math.abs((editing.elements[2].y_mm-window.__altGroup[0].y)-(editing.elements[3].y_mm-window.__altGroup[1].y))<.02");
      await run("undo()");await new Promise(r=>setTimeout(r,70));
      await check('Undo removes the Alt+drag multi-selection duplicate as one group',"editing.elements.length===2&&editorSelection.size===0");
      await run("editing.elements=[];editorSel=null;editorSelection.clear();renderEditorElements();drawEditorCanvas();");
      await run("document.querySelector('[aria-controls=ribbon-insert]').click();const dragTool=document.querySelector('#ribbon-insert [data-insert-tool=text]'),transfer=new DataTransfer();dragTool.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:transfer}));const bounds=document.querySelector('#previewFrame .canvaswrap > svg').getBoundingClientRect();document.getElementById('previewFrame').dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer:transfer,clientX:bounds.left+bounds.width*.25,clientY:bounds.top+bounds.height*.3}));");
      await check('dragging Insert tool places one object on paper aligned to grid',"editing.elements.length===1 && editing.elements[0].type==='text' && editing.elements[0].x_mm>5 && editing.elements[0].y_mm>2 && Number.isInteger(editing.elements[0].x_mm/editorGrid.step) && Number.isInteger(editing.elements[0].y_mm/editorGrid.step)");
      // Text placement opens an inline editor on the next animation frame.
      await run(`(async()=>{
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        window.CanvasTextEditor?.commit();
        window.DataEditTool.setActive(false);
        window.clearEditorObjectSelection();
      })()`);
      await run("document.querySelector('[aria-controls=ribbon-view]').click();const snapButton=[...document.querySelectorAll('#ribbon-view .ribbon-command')].find(button=>button.title.startsWith('Snap to grid'));const step=document.getElementById('gridStep');step.value='0.5';step.dispatchEvent(new Event('change'));document.getElementById('chkSnap').checked=true;document.getElementById('chkSnap').dispatchEvent(new Event('change'));snapButton.click();");
      await check('Free move keeps tenth-millimetre positioning and offers Snap to grid',"!editorGrid.snap && document.querySelector('#ribbon-view .snap-grid-toggle').getAttribute('aria-label')==='Snap to grid' && snapVal(1.24)===1.2");
      await run("document.querySelector('#ribbon-view .snap-grid-toggle').click()");
      await check('Snap to grid re-enables configured rounding and offers Free move',"editorGrid.snap && document.querySelector('#ribbon-view .snap-grid-toggle').getAttribute('aria-label')==='Free move' && snapVal(1.24)===1");
      await check('View zoom commands show their own SVG icons',"['zoom-in','zoom-out','fit-page'].every(icon=>document.querySelector('#ribbon-view [data-icon=\\\"'+icon+'\\\"]'))");
      await run("window.__zoomBefore=previewZoom;");
      await run("document.querySelector('#ribbon-view .ribbon-command[title=\\\"Zoom in\\\"]').click();");
      await new Promise(r=>setTimeout(r,450));
      await check('Zoom in updates canvas zoom controls',"Math.abs(previewZoom-(Math.round(window.__zoomBefore*100)+1)/100)<.001 && document.getElementById('previewZoomSlider').value===String(Math.round(previewZoom*100)) && document.getElementById('previewZoomValue').textContent===Math.round(previewZoom*100)+'%'");
      await run("document.querySelector('#ribbon-view .ribbon-command[title=\\\"Zoom out\\\"]').click();previewPan={x:24,y:-12};setPreviewZoom(2);");
      await run("document.querySelector('#ribbon-view .ribbon-command[title=\\\"Fit page\\\"]').click();");
      await check('Fit page restores 85% zoom, centers the page, clears X/Y scroll, and syncs controls',"(()=>{const frame=document.getElementById('previewFrame'),svg=frame.querySelector('.canvaswrap > svg'),r=svg.getBoundingClientRect(),f=frame.getBoundingClientRect();return Math.abs(previewZoom-.85)<.001&&previewPan.x===0&&previewPan.y===0&&frame.scrollLeft===0&&frame.scrollTop===0&&r.left>=f.left+15&&r.top>=f.top+15&&r.right<=f.left+frame.clientWidth-15&&r.bottom<=f.top+frame.clientHeight-15&&document.getElementById('previewZoomSlider').value===String(Math.round(previewZoom*100))&&document.getElementById('previewZoomValue').textContent==='85%';})()");
      await check('A fitting page keeps the right scrollbar without duplicating the filmstrip area',"['horizontal','vertical'].every(axis=>{const bar=document.querySelector('.preview-scrollbar.'+axis);return !!bar && !bar.hidden && (getComputedStyle(bar).display==='none')===(axis==='horizontal');})");
      await run("window.CanvasTextEditor?.commit();DataEditTool.setActive(false);current=null;openEditor({name:'Ruler UI',width_mm:51,height_mm:25,dpi:300,values:{},elements:[]});");
      await new Promise(r=>setTimeout(r,180));
      await run("window.CanvasTextEditor?.commit();DataEditTool.setActive(false);releaseCanvasDrawBlockers();");
      await run("(()=>{const frame=document.getElementById('previewFrame'),svg=frame.querySelector('.canvaswrap>svg');DataEditTool.setActive(false);RulerVisibility.applyRulerVisibility(true);window.__rulerUnit=settings.unit;window.__rulerFixed=document.body.classList.contains('ruler-fixed');settings.unit='cm';document.body.classList.add('ruler-fixed');drawPreviewRuler();const box=svg.getBoundingClientRect(),view=svg.viewBox.baseVal;rulerPointer={x:box.left+box.width*10/view.width,y:box.top+box.height*20/view.height};updateRulerPointerMarkers();})()");
      await check('ruler cursor shows red X and Y measurements in the active unit',"document.querySelector('#rulerPointerMarkers [data-value=x]')?.textContent==='1.00 cm'&&document.querySelector('#rulerPointerMarkers [data-value=y]')?.textContent==='2.00 cm'");
      await check('ruler coordinate label background is translucent and blurred',"(()=>{const style=getComputedStyle(document.querySelector('#rulerPointerMarkers [data-value=x]')),alpha=Number(style.backgroundColor.split(',').at(-1)?.replace(')',''));return alpha>0&&alpha<1&&(style.backdropFilter||style.webkitBackdropFilter).includes('blur');})()");
      await run("(()=>{const toggle=document.getElementById('showRulerCoordinates');toggle.checked=false;toggle.dispatchEvent(new Event('change',{bubbles:true}));})()");
      await check('Preview Settings checkbox hides only ruler coordinate numbers',"document.querySelector('#rulerPointerMarkers [data-value=x]').hidden&&document.querySelector('#rulerPointerMarkers [data-value=y]').hidden&&!document.querySelector('#rulerPointerMarkers [data-axis=x]').hidden&&document.body.classList.contains('ruler-coordinates-hidden')");
      await run("(()=>{const toggle=document.getElementById('showRulerCoordinates');toggle.checked=true;toggle.dispatchEvent(new Event('change',{bubbles:true}));})()");
      await check('ruler coordinate numbers can be turned back on',"!document.querySelector('#rulerPointerMarkers [data-value=x]').hidden&&!document.querySelector('#rulerPointerMarkers [data-value=y]').hidden&&!document.body.classList.contains('ruler-coordinates-hidden')");
      await run("settings.unit='in';const inchSvg=document.querySelector('#previewFrame .canvaswrap>svg'),inchBox=inchSvg.getBoundingClientRect();rulerPointer={x:inchBox.left,y:inchBox.top};updateRulerPointerMarkers();");
      await check('ruler cursor uses two decimal places for inches too',"document.querySelector('#rulerPointerMarkers [data-value=x]')?.textContent==='0.00 in'&&document.querySelector('#rulerPointerMarkers [data-value=y]')?.textContent==='0.00 in'");
      await run("settings.unit=window.__rulerUnit;if(!window.__rulerFixed)document.body.classList.remove('ruler-fixed');rulerPointer=null;updateRulerPointerMarkers();drawPreviewRuler();");
      await check('dragging near the paper bottom lands flush on the edge',"(()=>{editorGrid.snap=true;editorGrid.step=1;const paper=designPaperBounds();const edge=paper.y+paper.height;return Math.abs(snapEditorValue(edge-0.34,'y')-edge)<0.001 && Math.abs(snapEditorValue(edge-2,'y')-(Math.round((edge-2)/1)*1))<0.001;})()");
      await check('zoom control uses a frosted transparent background',`(()=>{
        const n=document.querySelector('.preview-zoom-control'),s=getComputedStyle(n),filter=s.backdropFilter||s.webkitBackdropFilter||'';
        const color=s.backgroundColor||'';
        const slash=color.match(/\\/\\s*([0-9.]+)\\s*\\)/);const rgba=color.match(/rgba?\\(([^)]+)\\)/);
        const alpha=slash?Number(slash[1]):rgba?Number(rgba[1].split(',')[3]??1):1;
        return filter.includes('blur')&&Math.abs(alpha-.78)<.01;
      })()`);
      await check('Layout command SVGs match their captions',"['page-setup','align-left','align-horizontal-center','align-right','align-top','align-vertical-center','align-bottom','distribute-horizontally','distribute-vertically','bring-to-front','send-to-back'].every(icon=>document.querySelector('#ribbon-layout [data-icon=\\\"'+icon+'\\\"]'))");
      await run("document.getElementById('insertBarcodeTool').click();");
      await check('More Barcodes menu entry has a discoverability SVG icon',"document.querySelector('.barcode-menu .more-barcodes svg.more-barcodes-arrow') && document.querySelector('.barcode-menu .more-barcodes span').textContent==='More Barcodes…'");
      await run("window.CanvasTextEditor?.commit();DataEditTool.setActive(false);current=null;openEditor(SourceModel.migrate({name:'QR input',width_mm:100,height_mm:70,dpi:203,elements:[],values:{}}));");
      await run("document.querySelector('.barcode-menu .more-barcodes').click();");
      await new Promise(r=>setTimeout(r,300));
      await check('barcode picker groups supported formats',"document.getElementById('advancedBarcodePicker').open && document.querySelectorAll('.bc-list button').length>6");
      await run("document.querySelector('#advancedBarcodePicker .bc-list img[data-bcid=qrcode]').closest('button').click();void 0;");
      await run(`(async()=>{
        const svg=liveOverlay(),rect=svg.getBoundingClientRect();
        const p={bubbles:true,cancelable:true,button:0,pointerId:20,clientX:rect.left+rect.width*.4,clientY:rect.top+rect.height*.45};
        if(document.getElementById('advancedBarcodePicker').open)throw Error('Picking QR should arm placement and close the catalog');
        svg.dispatchEvent(new PointerEvent('pointerdown',{...p,buttons:1}));
        window.dispatchEvent(new PointerEvent('pointerup',{...p,buttons:0}));
        const limit=performance.now()+6000;
        while(!editing.elements.length&&performance.now()<limit)await new Promise(r=>setTimeout(r,30));
      })()`);
      await check('barcode picker inserts selected QR',"editing.elements.length===1 && editing.elements[0].type==='image' && editing.elements[0].barcode_spec.bcid==='qrcode' && editing.elements[0].bitmap_hex.length>0");
      await run("document.getElementById('advancedBarcodePicker').close();");
      await run("window.DataSourcesUI.open('Serial Number');const sourceForm=document.querySelector('#dataSourceDialog form');sourceForm.elements.namedItem('name').value='batch_serial';sourceForm.elements.namedItem('start').value='100';sourceForm.elements.namedItem('step').value='2';sourceForm.elements.namedItem('digits').value='4';sourceForm.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));");
      await new Promise(r=>setTimeout(r,150));
      await check('data source editor saves serial field and renders all groups',"!document.getElementById('dataSourceDialog').open && editing.data_sources.batch_serial.start===100 && sampleData(editing).batch_serial==='0100' && document.querySelectorAll('#sidebarDataFields .source-group').length===15");
      await run("document.getElementById('insertSidebar').style.width='164px';window.DataSourcesUI.render();");
      await run("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))");
      await check('truncated data-source titles loop as a hover marquee',`(()=>{
        const groups=Object.fromEntries([...document.querySelectorAll('#sidebarDataFields .source-group')].map(n=>[n.dataset.group,n]));
        const script=groups['Script / Expressions']?.querySelector('.source-label');
        const printer=groups['Printer Code Template Fields']?.querySelector('.source-label');
        const hasKeyframes=[...document.styleSheets].some(sheet=>{try{return [...sheet.cssRules].some(rule=>rule.name==='sourceMarquee');}catch{return false;}});
        return script?.querySelector('.source-marquee-copy')?.textContent==='Script / Expressions' && printer?.classList.contains('is-overflow') && hasKeyframes && getComputedStyle(script).textOverflow==='ellipsis';
      })()`);
      await run("document.getElementById('insertSidebar').style.width='';");
      await run("window.DataSourcesUI.open('Embedded Data');const newFieldForm=document.querySelector('#dataSourceDialog form');newFieldForm.elements.namedItem('name').value='lot_code';newFieldForm.elements.namedItem('value').value='LOT-42';document.querySelector('#dataSourceDialog .insert-text').click();");
      await new Promise(r=>setTimeout(r,150));
      await check('Embedded Data editor saves value and inserts bound text',"!document.getElementById('dataSourceDialog').open && editing.data_sources.lot_code.value==='LOT-42' && editing.elements.at(-1).text==='{{lot_code}}' && sampleData(editing).lot_code==='LOT-42'");
      await run(`(()=>{
        window.CanvasTextEditor?.commit();DataEditTool.setActive(false);
        current=null;openEditor(SourceModel.migrate({name:'Barcode UI',width_mm:100,height_mm:70,dpi:203,elements:[{type:'barcode128',label:'Barcode 1',text:'12345678',x_mm:20,y_mm:20,width_mm:40,height_mm:20,bar_height_mm:15,show_text:true}],values:{}}));
        window.clearEditorObjectSelection();drawEditorCanvas();
        const hit=document.querySelector('#previewFrame .hit[data-hit="0"]'),rect=hit.getBoundingClientRect();
        hit.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true}));
      })()`);
      await check('double click opens properties of the clicked barcode',"document.getElementById('objectProperties').open && document.querySelector('#objectProperties header strong').textContent==='Barcode Properties'");
      await check('modal window controls sit closer to the right edge on every modal',"getComputedStyle(document.querySelector('#objectProperties .modal-window-controls')).marginRight==='0px' && document.querySelectorAll('.modal-window-controls').length>1");
      await check('modal window buttons do not show the global green focus border',"(()=>{const button=document.querySelector('#objectProperties .modal-window-controls button');button.focus();const style=getComputedStyle(button);return style.outlineStyle==='none'&&style.boxShadow==='none'&&style.borderColor!=='rgb(79, 70, 229)';})()");
      await run(`(async()=>{
        const dialog=document.getElementById('objectProperties');
        const command=(root,label)=>{const buttons=[...root.querySelectorAll('button')],button=buttons.find(b=>b.textContent.trim()===label);if(!button)throw Error('Missing '+label+' in '+buttons.map(b=>b.textContent.trim()).join('|'));button.click();};
        command(dialog.querySelector('nav'),'Data Sources');
        dialog.querySelector('nav [role=option]').click();
        command(dialog,'Transforms');
        dialog.querySelector('[aria-label="Enable Prefix and Suffix"]').click();
        dialog.querySelector('[data-transform-kind="prefix-suffix"] button').click();
        const transform=document.querySelector('.source-transform-dialog[open]');
        const prefix=transform.querySelector('[name="transform.prefix-suffix.prefix"]');
        prefix.value='LOT-';prefix.dispatchEvent(new Event('input',{bubbles:true}));
        command(transform,'OK');
        await new Promise(r=>setTimeout(r,200));
        if(transform.open)throw Error('Transform was not saved');
        const closed=new Promise(done=>dialog.addEventListener('close',done,{once:true}));
        dialog.querySelector('header button[aria-label=Close]').click();
        await closed;
      })()`);
      await check('Barcode property prefix persists and resolves on the label',"!document.getElementById('objectProperties').open && window.ObjectData.resolve(editing.elements[0],sampleData(editing))==='LOT-12345678'");
      await run("document.querySelector('[aria-controls=ribbon-insert]').click(); document.querySelector('[aria-controls=ribbon-file]').click();");
      await new Promise(r=>setTimeout(r,150));
      await check('File opens only its dropdown and keeps the previous ribbon panel visible',"!document.querySelector('.ribbon-file-menu').hidden && !document.querySelector('#ribbon-insert').hidden && document.querySelector('#ribbon-file').hidden && document.body.classList.contains('file-menu-open') && document.querySelector('.edbar').getBoundingClientRect().top===0");
      await run("document.querySelector('.ribbon-file-menu').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));");
      await check('closing File restores Insert without hiding the ribbon',"document.querySelector('[aria-controls=ribbon-insert]').getAttribute('aria-selected')==='true' && !document.querySelector('#ribbon-insert').hidden && document.querySelector('.ribbon-file-menu').hidden && !document.body.classList.contains('file-menu-open')");
      await run("document.getElementById('pageSetupOpen').click(); document.getElementById('stockCategory').value='standard'; document.getElementById('stockCategory').dispatchEvent(new Event('change')); document.getElementById('stockList').value='1'; document.getElementById('stockList').dispatchEvent(new Event('change'));");
      await check('Stock selection applies dimensions',"document.getElementById('pageSetupDialog').open && editing.width_mm===51 && editing.height_mm===25");
      await run("document.getElementById('pageSetupDialog').close();const pendingWizard=window.openNewLabelWizard();document.querySelector('dialog[open] [data-close-discard]')?.click();void 0;");
      await new Promise(r=>setTimeout(r,200));
      await check('New wizard opens',"document.getElementById('newLabelWizard').open");
      await check('New wizard starts with custom stock and keeps predefined inputs available but disabled',"!document.getElementById('nwStockPredefined').checked && document.getElementById('nwStockCustom').checked && document.getElementById('nwStockList').disabled && !document.getElementById('nwCustomStock').hidden && !document.getElementById('nwPredefinedStock').hidden");
      await run("document.getElementById('newLabelWizard').close();window.hideProjectHome();current=null;openEditor({name:'Print UI',width_mm:51,height_mm:25,dpi:203,elements:[],values:{}});window.openPrintDialog();");
      await check('Print dialog opens',"document.getElementById('printDialog').open");
      await run("document.getElementById('printDialog').close();");
      const graphic=await run(`(async()=>{
        const tpl={dpi:203,width_mm:50,height_mm:30,page:{enabled:true,width_mm:54,height_mm:34,left_mm:2,top_mm:2,right_mm:2,bottom_mm:2,rows:1,columns:1},elements:[
          {type:'text',x_mm:-2,y_mm:-2,height_mm:8,width_mm:4,text:'TEST'},
          {type:'text',x_mm:18,y_mm:12,height_mm:6,width_mm:3,text:'{{field}}'},
          {type:'box',x_mm:2,y_mm:20,width_mm:12,height_mm:8,thickness_mm:0.5}
        ]};
        const out=await window.rasterizePrintGraphic(tpl,{field:''},{text:'graphic',barcode:'graphic',box:'auto'},[0,1,2]);
        const img=out.elements[0];
        return {count:out.elements.length,type:img.type,x:img.x_mm,y:img.y_mm,w:img.width_mm,h:img.height_mm,bw:img.bitmap_width,bh:img.bitmap_height,black:(img.bitmap_hex.match(/[1-9a-f]/gi)||[]).length,border:out.print_border};
      })()`);
      if(!(graphic.count===1&&graphic.type==='image'&&graphic.x===-2&&graphic.y===-2&&Math.abs(graphic.w-54)<.01&&Math.abs(graphic.h-34)<.01&&graphic.bw>=400&&graphic.black>40&&graphic.border===false))throw Error('Full-page print graphic did not capture the design sheet: '+JSON.stringify(graphic));
      console.log('PASS full-page print graphic matches the design sheet');
      await run("document.getElementById('pageSetupOpen').click();document.getElementById('tabPage').click();settings.unit='in';refreshPageSetup();document.getElementById('pageEnabled').checked=true;document.getElementById('pageTemplateManual').checked=true;document.getElementById('pageW').value='2.953';document.getElementById('pageH').value='2.09';document.getElementById('pageH').dispatchEvent(new Event('input',{bubbles:true}));");
      await new Promise(r=>setTimeout(r,450));
      await check('Page Setup converts inches to millimetres without changing the canvas until close',`(()=>{
        const original=window.pageSetupCanvasSnapshot,view=liveOverlay().viewBox.baseVal;
        return Math.abs(editing.page.width_mm-75.0062)<.01 && Math.abs(editing.page.height_mm-53.086)<.01 &&
          Math.abs(view.width-original.width_mm)<.01 && Math.abs(view.height-original.height_mm)<.01;
      })()`);
      await check('Page Setup close control uses a centered X SVG',"!!document.querySelector('#pageSetupDialog #setupClose [data-icon=\\\"close\\\"]')");
      await run("document.getElementById('tabShape').click();const shapeType=document.getElementById('shapeType'),shapeBorder=document.getElementById('shapeBorder'),shapeThickness=document.getElementById('shapeThickness');shapeType.value='ellipse';shapeType.dispatchEvent(new Event('change',{bubbles:true}));shapeBorder.checked=true;shapeBorder.dispatchEvent(new Event('change',{bubbles:true}));shapeThickness.value='0.02';shapeThickness.dispatchEvent(new Event('change',{bubbles:true}));");
      await new Promise(r=>setTimeout(r,200));
      await check('Shape settings preview the ellipse and convert the border from inches',`editing.label_shape==='ellipse' && editing.print_border===true && Math.abs(editing.border_width_mm-.508)<.001 && !!document.querySelector('#pageSetupDialog .modal-paper-preview [data-label-shape="ellipse"]')`);
      const closePageSetup=()=>run(`(async()=>{
        const d=document.getElementById('pageSetupDialog');
        const done=new Promise(resolve=>d.addEventListener('close',()=>resolve(),{once:true}));
        d.close();await done;
      })()`);
      await closePageSetup();
      await new Promise(r=>setTimeout(r,200));
      await check('Editor draws the committed ellipse at the label aspect ratio inside the liner',`(()=>{
        const svg=liveOverlay(),view=svg.viewBox.baseVal,rect=svg.getBoundingClientRect();
        return !window.pageSetupCanvasSnapshot && Math.abs(view.width-editing.width_mm)<.01 && Math.abs(view.height-editing.height_mm)<.01 &&
          Math.abs(rect.width/rect.height-editing.width_mm/editing.height_mm)<.01 && !!svg.querySelector('[data-label-shape="ellipse"]');
      })()`);
      await run("document.getElementById('pageSetupOpen').click();document.getElementById('tabShape').click()");
      let shapeTemplate=JSON.parse(await run('JSON.stringify(editing)'));
      if(!renderLabelBody(shapeTemplate,{}).includes('^GE'))throw Error('Ellipse border was not written to print ZPL');
      console.log('PASS ellipse border is generated for printing');
      await run("document.getElementById('shapeType').value='rounded';document.getElementById('shapeType').dispatchEvent(new Event('change',{bubbles:true}));");
      await new Promise(r=>setTimeout(r,100));shapeTemplate=JSON.parse(await run('JSON.stringify(editing)'));
      if(!/\^GB\d+,\d+,\d+,B,8\^FS/.test(renderLabelBody(shapeTemplate,{})))throw Error('Rounded border was not written to print ZPL');
      console.log('PASS rounded border is generated for printing');
      await run("document.getElementById('shapeType').value='rectangle';document.getElementById('shapeType').dispatchEvent(new Event('change',{bubbles:true}));");
      await check('workspace paper preview hides label objects',"(()=>{const target=document.createElement('div');window.PaperPreview.render(target,editing,'in',false,true);return target.querySelectorAll('svg').length===1 && target.querySelector('[data-label-element], svg.visual')===null && target.querySelector('.margin-dimensions')!==null;})()");
      await closePageSetup();
      await run("(()=>{window.openTableDialog(3,2,[['Name','Qty','Price'],['Item','2','10']]);const frame=document.getElementById('previewFrame'),r=liveOverlay().getBoundingClientRect(),x=r.left+20,y=r.top+20;frame.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,clientX:x,clientY:y}));window.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,button:0,clientX:x+120,clientY:y+70}));})()");
      await check('table creates printable cells and supports properties',"editing.elements.some(e=>e.table_model?.rows.length===2 && e.table_model.columns.length===3 && e.table_model.values[0][0]==='Name' && e.bitmap_hex)");
      await run("window.openObjectProperties(editing.elements.findIndex(e=>e.table_model),'Font');");
      await check('table properties restores data',"document.getElementById('tableDialog').open && editing.elements.find(e=>e.table_model).table_model.values[0][0]==='Name'");
      await run("document.querySelector('#tableDialog [data-close]').click();");
      const tableTemplate=JSON.parse(await run('JSON.stringify(editing)'));if(!renderLabelBody(tableTemplate,{}).includes('^GFA')||tableTemplate.elements.find(e=>e.table_model).table_model.values[0][0]!=='Name')throw Error('Table raster or data missing from print output');
      await run(`(()=>{
        window.PrintHistory.set([{
          ts: Date.now(),
          templateName: 'nuovo-modello',
          count: 1,
          preview: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
          payload: { file: 'nuovo-modello.json', data: {}, template: JSON.parse(JSON.stringify(editing)) }
        }]);
      })()`);
      await run("document.querySelector('[data-history-view=grid]').click()");
      await check('print history shows a clickable label image',"!!document.querySelector('#historyList .hist-item.has-preview .hist-thumb img') && document.querySelector('#historyList .hist-actions button')?.textContent==='View'");
      await run("document.querySelector('#historyList .hist-thumb').click();");
      await new Promise(r=>setTimeout(r,50));
      await check('print history image opens a larger preview',"document.getElementById('historyPreviewDialog')?.open && document.querySelector('#historyPreviewDialog img')?.src.startsWith('data:image/')");
      await run("document.getElementById('historyPreviewDialog').close(); window.PrintHistory.set([]);");
      // Ctrl+E centres a selected text/table cell. Use a non-text shape for Export.
      await run(`(()=>{
        editing.elements.push({type:'box',x_mm:4,y_mm:4,width_mm:12,height_mm:7,thickness_mm:.3});
        drawEditorCanvas();selectElement(editing.elements.length-1);document.getElementById('previewFrame').focus();
      })()`);
      await check('Export target is the selected shape',"editorSelection.size===1 && editorSelection.has(editing.elements.length-1)");
      win.webContents.sendInputEvent({type:'keyDown',keyCode:'E',modifiers:['control']});
      win.webContents.sendInputEvent({type:'keyUp',keyCode:'E',modifiers:['control']});
      await new Promise(r=>setTimeout(r,200));
      await check('Ctrl+E opens Export Image with live selected-object state',"document.getElementById('imageExportDialog').open && document.querySelector('#imageExportDialog [value=selected]').disabled===(editorSelection.size===0)");
      await run("document.querySelector('#imageExportDialog [data-help]').click();");
      await check('Export Image Help shows option guidance',"!document.querySelector('#imageExportDialog .export-help').hidden");
      await run("document.querySelector('#imageExportDialog [data-cancel]').click();[...document.querySelectorAll('.ribbon-file-menu [role=menuitem]')].find(b=>b.textContent.includes('Export image')).click();");
      await check('File Export Image opens the same dialog with Ctrl+E hint',"document.getElementById('imageExportDialog').open && [...document.querySelectorAll('.ribbon-file-menu [role=menuitem]')].find(b=>b.textContent.includes('Export image')).textContent.includes('Ctrl+E')");
      await run("window.__offpageSaved=JSON.stringify(editing);editing.elements.push({type:'text',x_mm:-8,y_mm:3,width_mm:10,height_mm:5,text:'OUT',font_size_pt:12});drawEditorCanvas();drawPreviewRuler();");
      await check('Off-label artwork stays editable while exported artwork clips at the paper',`(()=>{
        const frame=document.getElementById('previewFrame'),svg=liveOverlay(),index=editing.elements.length-1;
        const selector='[data-label-element="'+index+'"]',art=svg.querySelector(selector);
        const output=LabelPreview.renderPreviewSVG(editing,sampleData(editing),null,{}, {designSheet:true,mode:'print'});
        const printed=new DOMParser().parseFromString(output,'image/svg+xml');
        return svg.style.overflow==='visible'&&frame.dataset.hasOffPageObjects==='true'&&!frame.classList.contains('preview-page-fits')
          && !!svg.querySelector('rect[clip-path="url(#editor-paper-background-clip)"]')&&!!art&&!art.closest('g[clip-path]')
          && !!svg.querySelector('.hit[data-hit="'+index+'"]') && !!printed.querySelector('#label-content-clip')
          && printed.querySelector(selector)?.closest('g[clip-path]')?.getAttribute('clip-path')==='url(#label-content-clip)';
      })()`);
      await run("editing=JSON.parse(window.__offpageSaved);delete window.__offpageSaved;drawEditorCanvas();");
      await run(`(async()=>{
        document.querySelector('#imageExportDialog [data-cancel]').click();
        const go=window.showProjectHome();
        document.querySelector('dialog[open] [data-close-discard]')?.click();
        await go;
      })()`);
      await check('return to home',"!document.getElementById('projectHome').hidden");
      if(failed)throw Error('Renderer logged an error');
      console.log('UI CHECKS PASSED (no print jobs sent)');app.exit(0);
    }catch(error){console.error(error.stack);app.exit(1);}
  });
});
require('../gui/main');
if(path.resolve(app.getPath('userData'))!==path.resolve(testProfile))throw new Error('runtime-ui fixture is not using its temporary profile');
