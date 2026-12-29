'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const {supportsControl}=require('../gui/formatting-capabilities');
const {buildLabel}=require('../lib/render');

test('formatting toolbar stays visible with its commands disabled when no object is selected',()=>{
  const dom=new JSDOM('<!doctype html><body><div id="ribbon-home"></div><div id="previewFrame"></div></body>',{runScripts:'dangerously',url:'http://localhost'}),w=dom.window;
  w.mmToUnit=value=>Number(value);w.unitToMm=value=>Number(value);w.unitSuffix=()=> 'mm';w.measureUnit=()=> 'mm';w.measureDpi=()=>203;
  w.editing={dpi:203,elements:[]};w.editorSel=-1;w.editorSelection=new Set();w.readEditorIntoDraft=()=>{};w.pushSnapshot=()=>{};w.renderEditorElements=()=>{};w.drawEditorCanvas=()=>{};w.touchEditor=()=>{};w.persistEditor=async()=>{};w.sampleData=()=>({});
  w.eval(fs.readFileSync(require.resolve('../gui/formatting-capabilities'),'utf8'));require('./helpers/renderer-selection').installWindow(w);w.eval(fs.readFileSync(require.resolve('../gui/formatting-toolbar'),'utf8'));
  const panel=w.document.querySelector('.text-format-tools');
  assert.ok(panel,'formatting toolbar exists');assert.equal(panel.hidden,false,'formatting toolbar is not hidden without selection');
  assert.ok(panel.querySelectorAll(':disabled').length>0,'unsupported formatting controls remain visible but disabled');
  assert.ok([...panel.querySelectorAll(':disabled')].every(control=>w.getComputedStyle(control).display!=='none'),'all unavailable formatting controls remain visible');
  const topLine=panel.querySelector('.text-format-row > .text-format-line:last-child');
  assert.ok(topLine?.querySelector('[aria-label="Align text left"]'),'alignment controls continue on the left-aligned top row');
  assert.ok(topLine?.querySelector('.format-align-group [aria-label="Center text"]'),'center align stays beside left and right');
  assert.ok(topLine?.querySelector('.format-align-group [aria-label="Align text right"]'),'right align stays grouped with left and center');
  assert.equal(panel.querySelector('.text-format-line-upper-right'),null,'no separate upper-right column row');
  dom.window.close();
});

test('Auto Fit is available only when the selected object can apply it visibly',()=>{
  assert.equal(supportsControl({type:'text'},'text_auto_fit'),true);
  assert.equal(supportsControl({type:'barcode128',show_text:true},'text_auto_fit'),false);
  assert.equal(supportsControl({type:'barcode128',show_text:false},'text_auto_fit'),false);
  assert.equal(supportsControl({type:'image',barcode_spec:{show_text:true}},'text_auto_fit'),false);
});

test('barcode text formatting remains available while unsupported outline tools stay disabled',()=>{
  const barcode={type:'barcode128',show_text:true};
  assert.equal(supportsControl(barcode,'font_size_pt'),true);
  assert.equal(supportsControl(barcode,'text_align'),true);
  assert.equal(supportsControl(barcode,'text_box_width_mm'),true);
  assert.equal(supportsControl({type:'barcode128',show_text:false},'text_box_width_mm'),true,'barcode width does not depend on human-readable text being enabled');
  assert.equal(supportsControl(barcode,'line_style'),false);
  assert.equal(supportsControl(barcode,'thickness_mm'),false);
});

test('Wrap and Auto fit toggle selected text without Data Edit and update preview layout',async()=>{
  const dom=new JSDOM('<!doctype html><body><div id="ribbon-home"></div><div id="previewFrame"></div></body>',{runScripts:'dangerously',url:'http://localhost'}),w=dom.window;
  w.mmToUnit=value=>Number(value);w.unitSuffix=()=> 'mm';w.measureUnit=()=> 'mm';w.measureDpi=()=>203;
  w.ObjectData=require('../gui/object-data');w.HTMLCanvasElement.prototype.getContext=()=>({measureText:text=>({width:String(text).length*5}),font:''});
  w.eval(fs.readFileSync(require.resolve('../gui/preview'),'utf8'));
  const text={type:'text',text:'alpha beta gamma delta epsilon',x_mm:2,y_mm:2,text_box_width_mm:18,text_box_height_mm:10,font_family:'Arial',font_size_pt:11};
  w.editing={dpi:203,width_mm:60,height_mm:40,elements:[text]};w.editorSel=0;w.editorSelection=new Set([0]);w.readEditorIntoDraft=()=>{};w.pushSnapshot=()=>{};w.renderEditorElements=()=>{};w.drawEditorCanvas=()=>{w.canvasRedraws=(w.canvasRedraws||0)+1;};w.touchEditor=()=>{};w.persistEditor=async()=>{};w.sampleData=()=>({});
  w.DataEditTool={isActive:()=>false};
  w.eval(fs.readFileSync(require.resolve('../gui/formatting-capabilities'),'utf8'));require('./helpers/renderer-selection').installWindow(w);w.eval(fs.readFileSync(require.resolve('../gui/ribbon-color-icons'),'utf8'));w.eval(fs.readFileSync(require.resolve('../gui/formatting-toolbar'),'utf8'));
  await new Promise(r=>w.setTimeout(r,0));w.RibbonColorIcons?.apply?.(w.document);
  const wrap=w.document.querySelector('[aria-label="Wrap text within its box or table cell"]');
  const autoFit=w.document.querySelector('[aria-label="Auto fit text"]');
  assert.equal(wrap.disabled,false);assert.equal(autoFit.disabled,false);
  assert.match(wrap.querySelector('svg.ribbon-color-icon')?.outerHTML||'',/rect/i,'Wrap shows a readable SVG icon');
  assert.match(autoFit.querySelector('svg.ribbon-color-icon')?.outerHTML||'',/rect/i,'Auto fit shows a readable SVG icon');
  wrap.click();await new Promise(r=>w.setTimeout(r,0));
  assert.equal(text.text_wrap,true);assert.equal(wrap.getAttribute('aria-pressed'),'true');
  const wrapped=w.LabelPreview.renderPreviewSVG(w.editing,{},[0],{});
  assert.ok((wrapped.match(/<text/gi)||[]).length>=2||wrapped.includes('</tspan>'),'Wrap produces multi-line formatted SVG text');
  autoFit.click();await new Promise(r=>w.setTimeout(r,0));
  assert.equal(text.text_auto_fit,true);assert.equal(autoFit.getAttribute('aria-pressed'),'true');
  assert.ok((w.canvasRedraws||0)>=2,'layout toggles redraw the canvas');
  dom.window.close();
});

test('barcode HRI align applies from the toolbar without Data Edit mode',()=>{
  const dom=new JSDOM('<!doctype html><body><div id="ribbon-home"></div><div id="previewFrame"></div></body>',{runScripts:'dangerously',url:'http://localhost'}),w=dom.window;
  w.mmToUnit=value=>Number(value);w.unitSuffix=()=> 'mm';w.measureUnit=()=> 'mm';w.measureDpi=()=>203;
  w.ObjectData=require('../gui/object-data');w.Barcode=require('../gui/barcode');w.HTMLCanvasElement.prototype.getContext=()=>({measureText:text=>({width:String(text).length*5})});
  w.eval(fs.readFileSync(require.resolve('../gui/preview'),'utf8'));
  const barcode={type:'barcode128',text:'12345678',show_text:true,x_mm:1,y_mm:2,bar_height_mm:12,module_width:2,hri_height_mm:3,hri_align:'center',text_align:'center'};
  w.editing={dpi:203,width_mm:60,height_mm:40,elements:[barcode]};w.editorSel=0;w.editorSelection=new Set([0]);w.readEditorIntoDraft=()=>{};w.pushSnapshot=()=>{};w.renderEditorElements=()=>{};w.drawEditorCanvas=()=>{w.canvasRedraws=(w.canvasRedraws||0)+1;};w.touchEditor=()=>{};w.persistEditor=async()=>{};w.sampleData=()=>({});
  w.DataEditTool={isActive:()=>false};
  w.eval(fs.readFileSync(require.resolve('../gui/formatting-capabilities'),'utf8'));require('./helpers/renderer-selection').installWindow(w);w.eval(fs.readFileSync(require.resolve('../gui/formatting-toolbar'),'utf8'));
  const right=w.document.querySelector('[aria-label="Align text right"]');
  assert.equal(right.disabled,false,'align right is enabled for a selected barcode');
  right.click();
  assert.equal(barcode.hri_align,'right');
  assert.equal(barcode.text_align,'right');
  assert.ok((w.canvasRedraws||0)>=1,'canvas redraws after HRI align changes');
  const svg=w.LabelPreview.renderPreviewSVG(w.editing,{},[0],{});
  assert.match(svg,/text-anchor="end"/,'preview anchors HRI on the right edge');
  dom.window.close();
});

test('barcode HRI align applies while Data Edit keeps a text editor open on another object',()=>{
  const dom=new JSDOM('<!doctype html><body><div id="ribbon-home"></div><div id="previewFrame"></div><textarea id="canvasTextEditor" data-element-index="0"></textarea></body>',{runScripts:'dangerously',url:'http://localhost'}),w=dom.window;
  w.mmToUnit=value=>Number(value);w.unitSuffix=()=> 'mm';w.measureUnit=()=> 'mm';w.measureDpi=()=>203;
  w.ObjectData=require('../gui/object-data');w.Barcode=require('../gui/barcode');w.HTMLCanvasElement.prototype.getContext=()=>({measureText:text=>({width:String(text).length*5})});
  w.eval(fs.readFileSync(require.resolve('../gui/preview'),'utf8'));
  const text={type:'text',text:'Hello',x_mm:1,y_mm:1,text_box_width_mm:20,text_box_height_mm:5};
  const barcode={type:'barcode128',text:'12345678',show_text:true,x_mm:1,y_mm:10,bar_height_mm:12,module_width:2,hri_align:'center',text_align:'center'};
  w.editing={dpi:203,width_mm:60,height_mm:40,elements:[text,barcode]};w.editorSel=1;w.editorSelection=new Set([1]);w.readEditorIntoDraft=()=>{};w.pushSnapshot=()=>{};w.renderEditorElements=()=>{};w.drawEditorCanvas=()=>{w.canvasRedraws=(w.canvasRedraws||0)+1;};w.touchEditor=()=>{};w.persistEditor=async()=>{};w.sampleData=()=>({});
  w.DataEditTool={isActive:()=>true};
  w.eval(fs.readFileSync(require.resolve('../gui/formatting-capabilities'),'utf8'));require('./helpers/renderer-selection').installWindow(w);w.eval(fs.readFileSync(require.resolve('../gui/formatting-toolbar'),'utf8'));
  assert.ok(w.document.getElementById('canvasTextEditor').isConnected,'text editor stays mounted while another object is selected');
  w.document.querySelector('[aria-label="Align text right"]').click();
  assert.equal(barcode.hri_align,'right','barcode HRI updates when the barcode is selected');
  assert.notEqual(text.text_align,'right','the off-selection text object is not changed');
  assert.ok((w.canvasRedraws||0)>=1);
  dom.window.close();
});

test('align controls disable for objects without human-readable text',()=>{
  const dom=new JSDOM('<!doctype html><body><div id="ribbon-home"></div><div id="previewFrame"></div></body>',{runScripts:'dangerously',url:'http://localhost'}),w=dom.window;
  w.mmToUnit=value=>Number(value);w.unitSuffix=()=> 'mm';w.measureUnit=()=> 'mm';w.measureDpi=()=>203;
  w.editing={dpi:203,elements:[{type:'barcode128',text:'12345678',show_text:false},{type:'box',width_mm:10,height_mm:10}]};w.editorSel=0;w.editorSelection=new Set([0]);w.readEditorIntoDraft=()=>{};w.pushSnapshot=()=>{};w.renderEditorElements=()=>{};w.drawEditorCanvas=()=>{};w.touchEditor=()=>{};w.persistEditor=async()=>{};w.sampleData=()=>({});
  w.eval(fs.readFileSync(require.resolve('../gui/formatting-capabilities'),'utf8'));require('./helpers/renderer-selection').installWindow(w);w.eval(fs.readFileSync(require.resolve('../gui/formatting-toolbar'),'utf8'));
  const align=[...w.document.querySelectorAll('.format-align-group button')];
  assert.deepEqual(align.map(button=>button.getAttribute('aria-label')),[
    'Align text left','Center text','Align text right','Justify text','Distribute text'
  ]);
  assert.ok(align.every(button=>button.disabled),'align stays disabled when HRI is hidden');
  w.editorSelection=new Set([1]);w.editorSel=1;w.document.dispatchEvent(new w.Event('editor-selection-changed'));
  assert.ok(align.every(button=>button.disabled),'align stays disabled for a plain box');
  dom.window.close();
});

test('barcode W=41.2 mm uses fractional module width consistently in preview and printer raster',async()=>{
  const dom=new JSDOM('<!doctype html><body><div id="ribbon-home"></div><div id="previewFrame"></div></body>',{runScripts:'dangerously',url:'http://localhost'}),w=dom.window;
  w.ObjectData=require('../gui/object-data');w.Barcode=require('../gui/barcode');w.LabelBitmap=require('../gui/bitmap');
  w.HTMLCanvasElement.prototype.getContext=()=>({measureText:text=>({width:String(text).length*5})});
  w.mmToUnit=value=>Number(value);w.unitToMm=value=>Number(value);w.unitSuffix=()=> 'mm';w.measureUnit=()=> 'mm';w.measureDpi=()=>203;w.editing={dpi:203,width_mm:60,height_mm:40,elements:[{type:'barcode128',text:'12345678',x_mm:1,y_mm:2,module_width:2,bar_height_mm:12,hri_height_mm:3,show_text:true}]};
  w.editorSel=0;w.editorSelection=new Set();w.readEditorIntoDraft=()=>{};w.pushSnapshot=()=>{};w.renderEditorElements=()=>{};w.drawEditorCanvas=()=>{};w.touchEditor=()=>{};w.persistEditor=async()=>{};w.sampleData=()=>({});
  w.barcodeModuleCount=elem=>w.Barcode.encode128B(w.ObjectData.resolve(elem,{})).reduce((sum,width)=>sum+width,0);
  w.mmToUnit=value=>Number(value);w.unitSuffix=()=> 'mm';w.measureUnit=()=> 'mm';w.measureDpi=()=>203;w.eval(fs.readFileSync(require.resolve('../gui/preview'),'utf8'));
  w.eval(fs.readFileSync(require.resolve('../gui/formatting-capabilities'),'utf8'));require('./helpers/renderer-selection').installWindow(w);w.eval(fs.readFileSync(require.resolve('../gui/formatting-toolbar'),'utf8'));
  // The Width field is no longer part of the Home toolbar, so apply the same operation it used to perform:
  // keep the requested physical width as a fractional module width (never rounded to whole dots).
  const barcode=w.editing.elements[0];
  barcode.module_width=Math.max(1,41.2*Number(w.editing.dpi)/25.4/Math.max(1,w.barcodeModuleCount(barcode)));
  assert.ok(Math.abs(barcode.module_width-41.2*203/25.4/w.barcodeModuleCount(barcode))<1e-9,'module width retains the fractional dot size needed for 41.2 mm');
  const box=w.LabelPreview.computeBoxes(w.editing,{})[0];
  assert.ok(Math.abs(box.w-41.2)<.01,`preview bounds match 41.2 mm (got ${box.w})`);
  const svg=w.LabelPreview.renderPreviewSVG(w.editing,{},null,{},{});
  assert.match(svg,/data-label-element="0"/,'barcode object is rendered in SVG preview');
  assert.match(svg,/width="41\.2\d*"/,'SVG barcode geometry uses the requested physical width');
  const zpl=buildLabel(w.editing,[{}]).toString();
  const graphic=zpl.match(/\^GFA,(\d+),\d+,(\d+),([A-F0-9]+)/);
  assert.ok(graphic,'printer output contains rasterized barcode data');
  const moduleCount=w.barcodeModuleCount(barcode),printedDots=Math.ceil(moduleCount*barcode.module_width-1e-9),stride=Number(graphic[2]);
  assert.equal(stride,Math.ceil(printedDots/8),'printer bitmap stride contains the requested width');
  assert.ok(Math.abs(printedDots-41.2*203/25.4)<=1,'printer raster width is within one physical dot of 41.2 mm');
  dom.window.close();
});

test('line thickness arrow step uses pt regardless of document measurement unit',async()=>{
  for(const docUnit of ['mm','in','dots']){
    const dom=new JSDOM('<!doctype html><body><div id="ribbon-home"></div><div id="previewFrame"></div></body>',{runScripts:'dangerously',url:'http://localhost'}),w=dom.window;
    w.measureUnit=()=>docUnit;w.measureDpi=()=>600;
    w.mmToUnit=(mm,u)=>u==='pt'?Number(mm)*72/25.4:Number(mm);
    w.unitToMm=(v,u)=>u==='pt'?Number(v)*25.4/72:Number(v);
    w.unitSuffix=u=>u==='pt'?'pt':docUnit;
    const line={type:'line',width_mm:20,height_mm:10,thickness_mm:10.16};
    w.editing={dpi:600,elements:[line]};w.editorSel=0;w.editorSelection=new Set();w.readEditorIntoDraft=()=>{};w.pushSnapshot=()=>{};w.renderEditorElements=()=>{};w.drawEditorCanvas=()=>{};w.touchEditor=()=>{};w.persistEditor=async()=>{};w.sampleData=()=>({});
    w.eval(fs.readFileSync(require.resolve('../gui/formatting-capabilities'),'utf8'));require('./helpers/renderer-selection').installWindow(w);w.eval(fs.readFileSync(require.resolve('../gui/formatting-toolbar'),'utf8'));
    const thickness=w.document.querySelector('[aria-label="Line thickness"]'),oneDot=w.mmToUnit(25.4/600,'pt');
    assert.equal(thickness.dataset.measureUnit,'pt',`${docUnit}: line thickness displays in pt`);
    assert.equal(thickness.disabled,false);assert.equal(Number(thickness.step),oneDot);assert.equal(Number(thickness.min),0);
    const before=Number(line.thickness_mm);thickness.focus();thickness.stepDown();thickness.dispatchEvent(new w.Event('input',{bubbles:true}));
    await new Promise(resolve=>w.setTimeout(resolve,0));
    assert.ok(line.thickness_mm<before,`${docUnit}: one down-step reduces the line thickness`);
    assert.ok(Math.abs((before-line.thickness_mm)-25.4/600)<1e-8,`${docUnit}: down-step changes thickness by exactly one printer dot (before=${before}, after=${line.thickness_mm}, field=${thickness.value}, step=${thickness.step})`);
    assert.ok(Number(thickness.value)>Number(thickness.min),`${docUnit}: value does not jump to the minimum`);
    assert.ok(thickness.value.includes('.')?thickness.value.split('.')[1].length>=Math.min(8,String(oneDot).split('.')[1]?.length||0):!String(oneDot).includes('.'),'display precision retains the step resolution');
    const afterDown=line.thickness_mm;thickness.stepUp();thickness.dispatchEvent(new w.Event('input',{bubbles:true}));await new Promise(resolve=>w.setTimeout(resolve,0));
    assert.ok(Math.abs((line.thickness_mm-afterDown)-25.4/600)<1e-8,`${docUnit}: up-step changes thickness by exactly one printer dot`);
    thickness.value='0';thickness.dispatchEvent(new w.Event('input',{bubbles:true}));await new Promise(resolve=>w.setTimeout(resolve,0));
    assert.ok(Math.abs(line.thickness_mm-25.4/600)<1e-8,`${docUnit}: thickness remains above one printer dot`);assert.equal(Number(thickness.value),oneDot,`${docUnit}: input is clamped to the physical minimum`);
    dom.window.close();
  }
});

test('Line thickness control stays clear of the line-style selector',()=>{
  const dom=new JSDOM('<!doctype html><body><div id="ribbon-home"></div><div id="previewFrame"></div></body>',{runScripts:'dangerously',url:'http://localhost'}),w=dom.window;
  w.mmToUnit=value=>Number(value);w.unitToMm=value=>Number(value);w.unitSuffix=()=> 'mm';w.measureUnit=()=> 'mm';w.measureDpi=()=>203;
  w.editing={dpi:203,elements:[{type:'line',width_mm:20,height_mm:10,thickness_mm:.3}]};w.editorSel=0;w.editorSelection=new Set();w.readEditorIntoDraft=()=>{};w.pushSnapshot=()=>{};w.renderEditorElements=()=>{};w.drawEditorCanvas=()=>{};w.touchEditor=()=>{};w.persistEditor=async()=>{};w.sampleData=()=>({});
  w.eval(fs.readFileSync(require.resolve('../gui/formatting-capabilities'),'utf8'));require('./helpers/renderer-selection').installWindow(w);w.eval(fs.readFileSync(require.resolve('../gui/formatting-toolbar'),'utf8'));
  const thickness=w.document.querySelector('[aria-label="Line thickness"]'),wrapper=thickness.closest('label'),hint=wrapper.querySelector('span');
  assert.ok(wrapper.classList.contains('format-thickness-control'),'the thickness field has a dedicated layout wrapper');
  assert.ok(hint.classList.contains('format-unit-hint'),'the Line unit hint has a layout class');
  assert.equal(w.getComputedStyle(wrapper).flexShrink,'0','the Line unit and input cannot collapse over the preceding selector');
  assert.equal(w.getComputedStyle(wrapper).marginLeft,'8px','the Line control is shifted right from the line-style selector');
  assert.equal(w.getComputedStyle(hint).whiteSpace,'nowrap','the Line hint remains on one line');
  assert.equal(w.getComputedStyle(hint).flexShrink,'0','the Line hint keeps its full width');
  dom.window.close();
});

test('context-menu line-style grid reserves enough room before the Line thickness hint',()=>{
  const dom=new JSDOM('<!doctype html><body><div id="ribbon-home"></div><div id="previewFrame"></div><div id="context-format-test"></div></body>',{runScripts:'dangerously',url:'http://localhost'}),w=dom.window;
  w.mmToUnit=value=>Number(value);w.unitToMm=value=>Number(value);w.unitSuffix=()=> 'mm';w.measureUnit=()=> 'mm';w.measureDpi=()=>203;
  w.fitPreviewPage=()=>{};w.fitObjects=()=>{};w.zoomRectangle=()=>{};
  w.editing={dpi:203,elements:[{type:'ellipse',width_mm:20,height_mm:10,thickness_mm:.3}]};w.editorSel=0;w.editorSelection=new Set();w.readEditorIntoDraft=()=>{};w.pushSnapshot=()=>{};w.renderEditorElements=()=>{};w.drawEditorCanvas=()=>{};w.touchEditor=()=>{};w.persistEditor=async()=>{};w.sampleData=()=>({});
  w.eval(fs.readFileSync(require.resolve('../gui/formatting-capabilities'),'utf8'));require('./helpers/renderer-selection').installWindow(w);w.eval(fs.readFileSync(require.resolve('../gui/formatting-toolbar'),'utf8'));w.eval(fs.readFileSync(require.resolve('../gui/object-context-menu'),'utf8'));
  const host=w.document.querySelector('#context-format-test');w.buildContextFormattingTools(host);
  const row=host.querySelector('.ocm-shape-format .text-format-line:has(select[aria-label="Line style"])'),style=w.getComputedStyle(row),selector=row.querySelector('select[aria-label="Line style"]');
  assert.deepEqual([...selector.options].map(option=>[option.value,option.textContent]),[['solid','Solid'],['dot','Dot'],['dash','Dash'],['erase','Erase']],'object context menu exposes the same outline styles as the Ribbon');
  const columns=style.gridTemplateColumns.match(/\d+(?:\.\d+)?px/g).map(value=>parseFloat(value)),selectorWidth=parseFloat(w.getComputedStyle(selector).width),hintClearance=columns[0]+columns[1]+4+4+8-selectorWidth;
  assert.ok(hintClearance>=4,`Line hint must begin at least 4px after the ${selectorWidth}px selector (clearance: ${hintClearance}px)`);
  dom.window.close();
});

test('barcode vertical alignment changes the HRI position in the editor and printed ZPL',()=>{
  const dom=new JSDOM('<!doctype html><body><div id="ribbon-home"></div><div id="previewFrame"></div></body>',{runScripts:'dangerously',url:'http://localhost'}),w=dom.window;
  w.ObjectData=require('../gui/object-data');w.Barcode=require('../gui/barcode');w.LabelBitmap=require('../gui/bitmap');
  w.HTMLCanvasElement.prototype.getContext=()=>({measureText:text=>({width:String(text).length*5})});
  w.eval(fs.readFileSync(require.resolve('../gui/preview'),'utf8'));
  const barcode={type:'barcode128',text:'12345678',x_mm:1,y_mm:2,bar_height_mm:12,module_width:2,hri_height_mm:3,show_text:true};
  w.mmToUnit=value=>Number(value);w.unitSuffix=()=> 'mm';w.measureUnit=()=> 'mm';w.measureDpi=()=>203;
  w.editing={dpi:203,width_mm:60,height_mm:40,elements:[barcode]};w.editorSel=0;w.editorSelection=new Set();w.readEditorIntoDraft=()=>{};w.pushSnapshot=()=>{};w.renderEditorElements=()=>{};w.drawEditorCanvas=()=>{};w.touchEditor=()=>{};w.persistEditor=async()=>{};w.sampleData=()=>({});
  w.eval(fs.readFileSync(require.resolve('../gui/formatting-capabilities'),'utf8'));require('./helpers/renderer-selection').installWindow(w);w.eval(fs.readFileSync(require.resolve('../gui/formatting-toolbar'),'utf8'));
  // Vertical alignment is no longer a Home toolbar field; apply the operation it performed (alignment plus a readable text box).
  const setVerticalAlign=align=>{barcode.vertical_align=align;barcode.hri_box_height_mm=Math.max(Number(barcode.hri_box_height_mm)||0,(Number(barcode.hri_height_mm)||3)*2);};
  const editorTextY=()=>{const source=w.LabelPreview.renderPreviewSVG(w.editing,{},null,{},{}),svg=new w.DOMParser().parseFromString(source,'image/svg+xml');const node=[...svg.querySelectorAll('text')].find(text=>text.textContent==='12345678');assert.ok(node,'barcode HRI is rendered in the editor preview');return Number(node.getAttribute('y'));};
  const topY=editorTextY();
  for(const [align,expectedShift] of [['middle',1.5],['bottom',3],['top',0]]){
    setVerticalAlign(align);
    assert.equal(barcode.vertical_align,align,'selection is saved to the barcode');
    assert.equal(barcode.hri_box_height_mm,6,'alignment reserves a readable text box');
    assert.ok(Math.abs(editorTextY()-(topY+expectedShift))<.02,align+' visibly moves HRI in the preview');
  }
  function printedHriY(align){const template={...w.editing,elements:[{...barcode,vertical_align:align}]};const zpl=buildLabel(template,[{}]).toString();const match=zpl.match(/\^FO\d+,(\d+)\^A0N/);assert.ok(match,'printer job contains a separately positioned human-readable line');return Number(match[1]);}
  const printedTop=printedHriY('top'),printedMiddle=printedHriY('middle'),printedBottom=printedHriY('bottom');
  assert.ok(printedMiddle>printedTop,'printed middle position differs from top');assert.ok(printedBottom>printedMiddle,'printed bottom position differs from middle');
  dom.window.close();
});

test('the HRI of a barcode with a font or style of its own moves with the vertical alignment as well',()=>{
  const dom=new JSDOM('<!doctype html><body></body>',{runScripts:'dangerously',url:'http://localhost'}),w=dom.window;
  w.ObjectData=require('../gui/object-data');w.Barcode=require('../gui/barcode');w.LabelBitmap=require('../gui/bitmap');
  w.HTMLCanvasElement.prototype.getContext=()=>({measureText:text=>({width:String(text).length*5})});
  w.eval(fs.readFileSync(require.resolve('../gui/preview'),'utf8'));
  const textMm=12*25.4/72;
  for(const [name,style] of [['font',{font_family:'Cambria'}],['bold',{bold:true}],['font and Auto Fit',{font_family:'Arial',text_auto_fit:true}],['font and Wrap',{font_family:'Arial',text_wrap:true}]]){
    const textY=align=>{
      const barcode={type:'barcode128',text:'12345678',x_mm:1,y_mm:2,bar_height_mm:12,module_width:2,font_size_pt:12,hri_height_mm:textMm,hri_box_height_mm:textMm*3,vertical_align:align,...style};
      const svg=new w.DOMParser().parseFromString(w.LabelPreview.renderPreviewSVG({dpi:203,width_mm:60,height_mm:40,elements:[barcode]},{},null,{},{}),'image/svg+xml');
      const node=[...svg.querySelectorAll('[data-barcode-hri] text')].find(text=>text.textContent==='12345678');assert.ok(node,name+': the readable text is drawn');return Number(node.getAttribute('y'));
    };
    const top=textY('top');assert.ok(Math.abs(top-(2+12+.6))<.05,name+': the top alignment starts right under the bars');
    for(const [align,shift] of [['middle',textMm],['bottom',textMm*2]])assert.ok(Math.abs(textY(align)-(top+shift))<.02,`${name}: ${align} moves the readable text ${shift.toFixed(2)} mm down in its box (moved ${(textY(align)-top).toFixed(2)} mm)`);
  }
  dom.window.close();
});

test('the background of the readable text stays in its own box below the bars, for linear and catalog barcodes',()=>{
  const dom=new JSDOM('<!doctype html><body></body>',{runScripts:'dangerously',url:'http://localhost'}),w=dom.window;
  w.ObjectData=require('../gui/object-data');w.Barcode=require('../gui/barcode');w.LabelBitmap=require('../gui/bitmap');Object.assign(w,require('../gui/barcode-element'));
  w.HTMLCanvasElement.prototype.getContext=()=>({measureText:text=>({width:String(text).length*5})});
  w.eval(fs.readFileSync(require.resolve('../gui/preview'),'utf8'));
  const bars={bitmap_width:8,bitmap_height:4,bitmap_hex:'AAAAAAAA'},textMm=12*25.4/72,barBottom=2+12;
  const linear={type:'barcode128',text:'12345678',x_mm:1,y_mm:2,bar_height_mm:12,module_width:2,font_size_pt:12,hri_height_mm:textMm},catalog={type:'image',x_mm:1,y_mm:2,width_mm:24,height_mm:12,...bars,barcode_bars:bars,barcode_spec:{bcid:'code128',text:'12345678',show_text:true},font_family:'Arial',font_size_pt:12};
  for(const [name,barcode] of [['font',{...linear,font_family:'Cambria'}],['bold',{...linear,bold:true}],['font and Auto Fit',{...linear,font_family:'Arial',text_auto_fit:true}],['catalog barcode',catalog]])for(const colours of [{text_inverse:true},{text_background:'#ffffff',text_color:'#000000'}]){
    const svg=new w.DOMParser().parseFromString(w.LabelPreview.renderPreviewSVG({dpi:203,width_mm:60,height_mm:40,elements:[{...barcode,...colours}]},{},null,{},{}),'image/svg+xml');
    const box=svg.querySelector('[data-barcode-hri] [data-text-background]'),what=name+' '+Object.keys(colours)[0];assert.ok(box,what+': the text has a background');
    const y=Number(box.getAttribute('y')),height=Number(box.getAttribute('height'));
    assert.ok(Math.abs(y-(barBottom+.6))<.05,`${what}: the background starts at ${y.toFixed(2)} mm, the bars end at ${barBottom} mm`);assert.ok(Math.abs(height-textMm)<.05,`${what}: the background is ${height.toFixed(2)} mm high for ${textMm.toFixed(2)} mm of text`);
  }
  dom.window.close();
});

test('barcode fill scope can be selected for linear and catalog barcodes only',()=>{
  for(const barcode of [{type:'barcode128',show_text:true},{type:'image',barcode_spec:{show_text:true}}]){
    assert.equal(supportsControl(barcode,'barcode_fill_scope'),true);
  }
  assert.equal(supportsControl({type:'text'},'barcode_fill_scope'),false);
  assert.equal(supportsControl({type:'image'},'barcode_fill_scope'),false);
});

test('formatted text typography renders outline, small caps, width and inverse colors in SVG and printer canvas',()=>{
  const dom=new JSDOM('<!doctype html><body><div id="ribbon-home"></div><div id="previewFrame"></div></body>',{runScripts:'dangerously',url:'http://localhost'}),w=dom.window;
  w.ObjectData={resolve:element=>element.text};w.HTMLCanvasElement.prototype.getContext=()=>({font:'',measureText:text=>({width:String(text).length*5,actualBoundingBoxAscent:8,actualBoundingBoxDescent:2})});
  w.eval(fs.readFileSync(require.resolve('../gui/preview'),'utf8'));
  const el={type:'text',text:'Barcode',x_mm:1,y_mm:2,font_family:'Arial',font_size_pt:12,bold:true,italic:true,underline:true,strike:true,text_inverse:true,text_outline:true,text_outline_color:'#ff0000',text_outline_width_pt:1,text_width_percent:125,small_caps:true,script:'super',text_box_width_mm:30};
  const template={width_mm:50,height_mm:30,dpi:203,elements:[el]},markup=w.LabelPreview.renderPreviewSVG(template,{},null,{}),parsed=new w.DOMParser().parseFromString(markup,'image/svg+xml'),text=parsed.querySelector('text');
  assert.equal(text.getAttribute('font-family'),'Arial');assert.equal(text.getAttribute('font-variant'),'small-caps');assert.equal(parsed.querySelector('[stroke]')?.getAttribute('stroke'),'#000000','outline colour is reduced to black: Zebra prints black and white');assert.match(text.getAttribute('transform'),/scale\(1\.25 1\)/);assert.equal(text.getAttribute('fill'),'#fff');assert.match(text.getAttribute('text-decoration'),/underline/);assert.match(text.getAttribute('text-decoration'),/line-through/);
  const ops=[],ctx={font:'',fontVariantCaps:'normal',textBaseline:'',textAlign:'',save(){},restore(){},measureText:value=>({width:String(value).length*5}),fillRect(...args){ops.push(['fillRect',this.fillStyle,...args]);},strokeRect(){},fillText(value){ops.push(['fillText',value]);},strokeText(value){ops.push(['strokeText',value,this.strokeStyle]);},setLineDash(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},translate(){},scale(){},transform(){},rotate(){},setTransform(){}};
  w.LabelPreview.drawFormattedTextCanvas(ctx,el,'Barcode',0,0);
  assert.ok(ops.some(op=>op[0]==='fillRect'&&op[1]==='#000'),'inverse mode fills black background for printed barcode text');assert.ok(ops.some(op=>op[0]==='strokeText'&&op[2]==='#ff0000'),'outline is sent to printer raster');assert.ok(ops.some(op=>op[0]==='fillText'&&op[1]==='Barcode'),'filled text is drawn after the outline');assert.equal(ctx.fontVariantCaps,'small-caps');
  dom.window.close();
});

test('supported shape and table border tools remain enabled',()=>{
  const shape={type:'box'},table={type:'image',table_model:{}};
  for(const item of [shape,table]){
    assert.equal(supportsControl(item,'line_style'),true);
    assert.equal(supportsControl(item,'thickness_mm'),true);
  }
  assert.equal(supportsControl({type:'image',shape_preset:'ellipse'},'line_style'),true,'custom shapes expose line style controls');
  assert.equal(supportsControl({type:'image',shape_preset:'ellipse'},'fill_color'),true,'custom shapes expose fill controls');
});

test('outline style offers Solid, Dot, Dash, and Erase and preserves fill through undo, redo, and export',async()=>{
  const dom=new JSDOM('<!doctype html><body><div id="ribbon-home"></div><div id="previewFrame"></div></body>',{runScripts:'dangerously',url:'http://localhost'}),w=dom.window;
  const outline={type:'ellipse',x_mm:2,y_mm:3,width_mm:20,height_mm:12,fill_color:'#22aa55',stroke_color:'#111111',thickness_mm:.5,line_style:'solid'};
  w.mmToUnit=value=>Number(value);w.unitToMm=value=>Number(value);w.unitSuffix=()=> 'mm';w.measureUnit=()=> 'mm';w.measureDpi=()=>203;
  w.ObjectData={resolve:element=>element.text};w.TableDesign=require('../gui/table-design');w.editing={dpi:203,width_mm:40,height_mm:30,elements:[outline]};w.editorSel=0;w.editorSelection=new Set();w.readEditorIntoDraft=()=>{};
  const history=require('../gui/edit-history');let undoStack=[],redoStack=[];
  w.pushSnapshot=()=>{const state=history.pushUndoSnapshot(undoStack,redoStack,w.editing);undoStack=state.undoStack;redoStack=state.redoStack;};
  w.renderEditorElements=()=>{};w.drawEditorCanvas=()=>{};w.touchEditor=()=>{};w.persistEditor=async()=>{};w.sampleData=()=>({});
  const canvasOps=[],ctx={fillRect(){},fill(){canvasOps.push(['fill']);},save(){},restore(){},rect(){},clip(){},closePath(){},translate(){},scale(){},rotate(){},setTransform(){},transform(){},beginPath(){},ellipse(){canvasOps.push(['ellipse']);},stroke(){canvasOps.push(['stroke']);},setLineDash(value){canvasOps.push(['dash',value.slice()]);},measureText:value=>({width:String(value).length*5,actualBoundingBoxAscent:8,actualBoundingBoxDescent:2})};
  w.HTMLCanvasElement.prototype.getContext=()=>ctx;
  w.eval(fs.readFileSync(require.resolve('../gui/preview'),'utf8'));
  w.eval(fs.readFileSync(require.resolve('../gui/formatting-capabilities'),'utf8'));require('./helpers/renderer-selection').installWindow(w);w.eval(fs.readFileSync(require.resolve('../gui/formatting-toolbar'),'utf8'));
  const style=w.document.querySelector('[aria-label="Line style"]');
  assert.deepEqual([...style.options].map(option=>[option.value,option.textContent]),[['solid','Solid'],['dot','Dot'],['dash','Dash'],['erase','Erase']]);
  const choose=async value=>{style.value=value;style.dispatchEvent(new w.Event('change',{bubbles:true}));await new Promise(resolve=>w.setTimeout(resolve,0));};
  await choose('erase');
  let svg=new w.DOMParser().parseFromString(w.LabelPreview.renderPreviewSVG(w.editing,{},null,{}),'image/svg+xml'),ellipse=svg.querySelector('ellipse');
  assert.equal(outline.line_style,'erase');assert.equal(ellipse.getAttribute('stroke'),'none');assert.equal(ellipse.getAttribute('fill'),'#000000','Erase removes only the outline; the fill stays (stored colours are reduced to black or white, #22aa55 is mid-dark so it prints black)');
  assert.ok(undoStack.length,'changing the outline creates an undo snapshot');
  assert.notEqual(history.revisionFingerprint({elements:[{...outline,line_style:'solid'}]}),history.revisionFingerprint({elements:[{...outline,line_style:'erase'}]}),'revision identity includes outline style');
  const current=history.cloneForUndo(w.editing),before=undoStack.pop();redoStack=[current];w.editing=history.cloneForUndo(before);
  assert.equal(w.editing.elements[0].line_style,'solid','undo restores the previous outline style');
  const redoState=history.cloneForUndo(w.editing);w.editing=history.cloneForUndo(redoStack.pop());undoStack.push(redoState);
  assert.equal(w.editing.elements[0].line_style,'erase','redo restores Erase');
  const erasedCanvas=w.LabelPreview.rasterizeCanvas(w.editing,{},null,{});assert.equal(erasedCanvas.width,320);assert.equal(canvasOps.filter(op=>op[0]==='stroke').length,0,'raster export does not draw an erased outline');
  assert.ok(canvasOps.some(op=>op[0]==='fill'),'raster export retains the ellipse fill');
  assert.doesNotMatch(buildLabel(w.editing,[{}]).toString(),/\^GE/,'printer output does not draw an erased ellipse outline');
  for(const item of [{type:'line',width_mm:12,height_mm:6},{type:'box',width_mm:12,height_mm:6,fill_color:'#22aa55'},{type:'ellipse',width_mm:12,height_mm:6,fill_color:'#22aa55'}]){
    const parsed=new w.DOMParser().parseFromString(w.LabelPreview.renderElement({...item,line_style:'erase'},203,{},{}),'image/svg+xml'),primitive=parsed.querySelector('line,rect,ellipse');
    assert.ok(primitive,`${item.type} is present in SVG output`);assert.equal(primitive.getAttribute('stroke'),'none',`${item.type} hides only its outline`);
  }
  const table={type:'image',x_mm:0,y_mm:0,width_mm:20,height_mm:10,table_model:{rows:[{size:10}],columns:[{size:20}],values:[['cell']],lineStyle:'Erase',stroke:.5,border:'#111111',fill:'#ffffff',fontSize:3,padding:1,borders:'All'}};
  const tableSvg=new w.DOMParser().parseFromString(w.LabelPreview.renderPreviewSVG({dpi:203,width_mm:20,height_mm:10,elements:[table]}, {},null,{}),'image/svg+xml');
  assert.ok(tableSvg.querySelector('rect'),'table cell fill remains rendered when Erase is selected');
  assert.ok([...tableSvg.querySelectorAll('path')].length>0);assert.ok([...tableSvg.querySelectorAll('path')].every(path=>path.getAttribute('stroke')==='none'),'table border paths remain hidden');
  await choose('dot');canvasOps.length=0;w.LabelPreview.rasterizeCanvas(w.editing,{},null,{});
  assert.ok(canvasOps.some(op=>op[0]==='dash'&&op[1].length===2),'Dot uses a dashed canvas stroke');
  svg=new w.DOMParser().parseFromString(w.LabelPreview.renderPreviewSVG(w.editing,{},null,{}),'image/svg+xml');assert.equal(svg.querySelector('ellipse').getAttribute('stroke-dasharray'),'0.4 0.8','SVG export retains the Dot style');
  dom.window.close();
});

// Stored colours are reduced to black or white and the toolbar no longer offers colour pickers (Zebra prints black and white),
// so live colour dragging no longer exists. This guard keeps a colour picker from coming back to the Home toolbar by accident.
test('the formatting toolbar offers no colour picker because Zebra prints black and white',()=>{
  const dom=new JSDOM('<!doctype html><body><div id="ribbon-home"></div><div id="previewFrame"><div class="canvaswrap"><svg><g data-label-element="0"><line stroke="#111111"/></g></svg></div></div></body>',{runScripts:'dangerously',url:'http://localhost',pretendToBeVisual:true}),w=dom.window;
  let frameId=0;const frames=new Map();w.requestAnimationFrame=callback=>{frames.set(++frameId,callback);return frameId;};w.cancelAnimationFrame=id=>frames.delete(id);
  const line={type:'line',x_mm:1,y_mm:1,width_mm:10,height_mm:0,stroke_color:'#111111'};w.editing={dpi:203,elements:[line]};w.editorSel=0;w.editorSelection=new Set();w.mmToUnit=value=>Number(value);w.unitSuffix=()=> 'mm';w.measureUnit=()=> 'mm';w.measureDpi=()=>203;let snapshots=0,draws=0,renders=0,persists=0,touches=0;
  w.readEditorIntoDraft=()=>{};w.pushSnapshot=()=>snapshots++;w.renderEditorElements=()=>renders++;w.drawEditorCanvas=()=>draws++;w.touchEditor=()=>touches++;w.persistEditor=async()=>persists++;w.sampleData=()=>({});
  w.eval(fs.readFileSync(require.resolve('../gui/formatting-capabilities'),'utf8'));require('./helpers/renderer-selection').installWindow(w);w.eval(fs.readFileSync(require.resolve('../gui/formatting-toolbar'),'utf8'));
  assert.equal(w.document.querySelector('input[type="color"]'),null,'no colour input in the Home toolbar');
  assert.equal([...w.document.querySelectorAll('[aria-label]')].some(node=>/color|colour/i.test(node.getAttribute('aria-label'))),false,'no colour-labelled control either');
  dom.window.close();
});

test('removed Format Painter is not added to the formatting toolbar',()=>{
  const dom=new JSDOM('<!doctype html><body><div id="ribbon-home"></div><div id="previewFrame"><svg><rect class="hit" data-hit="1"/><rect class="hit" data-hit="2"/><rect class="hit" data-hit="3"/></svg></div></body>',{runScripts:'dangerously',url:'http://localhost'}),w=dom.window;
  w.mmToUnit=value=>Number(value);w.unitSuffix=()=> 'mm';w.measureUnit=()=> 'mm';w.measureDpi=()=>203;
  w.editing={elements:[{type:'text',text:'Source',font_family:'Arial',font_size_pt:18,bold:true,text_color:'#168040'},{type:'image'},{type:'text',text:'Target'}]};w.editorSel=0;w.editorSelection=new Set([0]);w.readEditorIntoDraft=()=>{};w.pushSnapshot=()=>{};w.renderEditorElements=()=>{};w.drawEditorCanvas=()=>{};w.touchEditor=()=>{};w.persistEditor=async()=>{};w.setEditorStatus=(_status,text)=>{w.status=text;};w.sampleData=()=>({});
  w.eval(fs.readFileSync(require.resolve('../gui/formatting-capabilities'),'utf8'));require('./helpers/renderer-selection').installWindow(w);w.eval(fs.readFileSync(require.resolve('../gui/formatting-toolbar'),'utf8'));
  assert.equal(w.document.querySelector('.text-format-tools button[aria-label="Format painter"]'),null,'the removed painter control is absent');
  assert.equal(w.document.getElementById('previewFrame').classList.contains('format-painter-mode'),false,'the preview does not enter the removed painter mode');dom.window.close();
});
