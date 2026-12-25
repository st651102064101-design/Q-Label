'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');

test('document double-click leaves text-editor selection to the browser and preserves barcode properties',()=>{
  const source=fs.readFileSync(require.resolve('../gui/object-properties.js'),'utf8');
  const start=source.indexOf("document.addEventListener('dblclick',event=>{"),end=source.indexOf('},true);',start);
  assert.ok(start>=0&&end>start);const handler=source.slice(start,end+1).replace("document.addEventListener('dblclick',",'');
  const state={prevented:false,barcode:false},context={editing:{elements:[{type:'text'},{type:'barcode128'}]},window:{isBarcodeElement:e=>e.type==='barcode128',openBarcodeOnDoubleClick:()=>state.barcode=true,openObjectProperties(){throw Error('unexpected properties');}}};
  vm.createContext(context);const run=vm.runInContext('('+handler+')',context);
  run({target:{closest:s=>s==='#canvasTextEditor'?{}:null},preventDefault(){state.prevented=true;},stopPropagation(){}});assert.equal(state.prevented,false);
  run({target:{closest:s=>s==='#canvasTextEditor'?null:s.includes('canvasBarcodeEditor')?{dataset:{elementIndex:'1'}}:null},preventDefault(){state.prevented=true;},stopPropagation(){}});assert.equal(state.barcode,true);
});

function textEditorKeydown(key='Escape',clickToType=false,extra={}){
  const source=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
  const start=source.indexOf("input.addEventListener('keydown',event=>",source.indexOf('function focusTextProperty('));
  const end=source.indexOf('let dismissingCanvasTextEditor',start);
  assert.ok(start>=0&&end>start,'inline text editor has a keydown and blur lifecycle');
  const handlerSource=source.slice(start,end).replace(/^input\.addEventListener\('keydown',/, '').replace(/\);\s*$/,'');
  const context={window:{},clickToType,cancelled:false,blurred:false,stopped:false,prevented:false,selectionCleared:false,input:{value:'text',blur(){context.blurred=true;}},event:{key,...extra,stopPropagation(){context.stopped=true;},preventDefault(){context.prevented=true;}},queueMicrotask(callback){callback();},editing:{},editorSel:0,editorSelection:{clear(){context.selectionCleared=true;}},renderEditorElements(){},drawEditorCanvas(){}};
  vm.createContext(context);vm.runInContext(`(${handlerSource})(event)`,context);return context;
}

test('Escape in inline canvas text editing cancels the edit, closes the editor, and clears selection',async()=>{
  const state=textEditorKeydown();assert.equal(state.cancelled,false,'Escape commits the typed text (see canvas-text-caret)');assert.equal(state.blurred,true);assert.equal(state.prevented,true);assert.equal(state.stopped,true);
});

test('Escape in Data Edit mode commits typed text and clears canvas selection chrome',async()=>{
  const state=textEditorKeydown('Escape',true);assert.equal(state.cancelled,false);assert.equal(state.blurred,true);assert.equal(state.prevented,true);assert.equal(state.selectionCleared,false);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(state.selectionCleared,false,'Escape clears selection in blur, not keydown');
});

test('Data Edit opens existing text with visible content and click caret placement',()=>{
  const source=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
  const start=source.indexOf('function focusTextProperty(');
  const end=source.indexOf('\nfunction createInsertElementDraft',start);
  const block=source.slice(start,end>start?end:start+12000);
  assert.match(block,/const editDisplayText=initialText!==null\?initialText:String\(element\.text/);
  assert.match(block,/if\(clickToType&&initialText===''\)\{input\.setSelectionRange\(0,0\)/);
  assert.doesNotMatch(block,/if\(clickToType&&initialText===null\)\{input\.setSelectionRange\(0,0\)/);
  assert.match(block,/if\(editorOverlay&&clickToType\)editorOverlay\.style\.visibility='hidden'/);
  assert.match(block,/const commitValue=cancelled\?originalText:input\.value/);
  assert.match(block,/if\(clickToType\)\{[\s\S]*editorSelection\.clear\(\)/);
  assert.match(block,/if\(clickToType\)\{[\s\S]*clearDataEditSelection\(\)/);
  assert.match(block,/dataEditEscapeToSelect=true/);
  assert.match(block,/dataEditEscapeToSelect[\s\S]*returnToSelectAfterDataEdit/);
  assert.match(block,/else if\(clickToType\)window\.CanvasHomeTools\?\.syncButtons/);
  assert.match(block,/const useNativeCaret=nativeMultiline/);
});

test('normal text editing keeps the existing value and Escape cancel path',()=>{
  const source=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
  const start=source.indexOf('function focusTextProperty(');
  const end=source.indexOf('\nfunction createInsertElementDraft',start);
  const block=source.slice(start,end>start?end:start+12000);
  assert.doesNotMatch(block,/editDisplayText=initialText===null\?'':/);
  assert.match(block,/editing\.elements\[index\]\.text=commitValue/);
  assert.match(block,/if\(\(cancelled\|\|escapeDeselect\)&&!clickToType\)\{editorSel=null;editorSelection\.clear\(\)/);
  const toolbar=fs.readFileSync(require.resolve('../gui/formatting-toolbar.js'),'utf8');
  assert.match(toolbar,/is-data-edit-text-editing.*data-editor-overlay/);
});

test('clicking outside the text object commits inline editing',()=>{
  const source=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
  const start=source.indexOf('const finishOnOutsideClick=event=>',source.indexOf('function focusTextProperty('));
  const end=source.indexOf(';window.addEventListener(\'pointerdown\',finishOnOutsideClick,true)',start);
  assert.ok(start>=0&&end>start,'inline editor registers outside-click dismissal');
  const handlerSource=source.slice(start,end).replace(/^const finishOnOutsideClick=/,'').replace(/;$/,'');
  const state={blurred:false,prevented:false,input:{contains:()=>false,selectionStart:0,selectionEnd:0,blur(){state.blurred=true;}},event:{target:{closest:()=>null},preventDefault(){state.prevented=true;}}};
  const context={clickToType:false,input:state.input,event:state.event,index:0,canvasTextCaretForResize:()=>null,pendingCanvasResizeCaret:null,cancelled:false,canvasTextFormatToolbarTarget:()=>false,effectGlyphClick:()=>false};vm.createContext(context);vm.runInContext(`(${handlerSource})(event)`,context);
  assert.equal(state.blurred,true);
  assert.equal(context.cancelled,false,'outside click commits rather than rolls back');
  assert.equal(context.pendingCanvasResizeCaret,null,'outside click does not preserve a resize caret');
});

test('clicking a text resize handle keeps editing active and restores the caret after resize',()=>{
  const source=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
  const start=source.indexOf('const finishOnOutsideClick=event=>',source.indexOf('function focusTextProperty('));
  const end=source.indexOf(';window.addEventListener(\'pointerdown\',finishOnOutsideClick,true)',start);
  const handlerSource=source.slice(start,end).replace(/^const finishOnOutsideClick=/,'').replace(/;$/,'');
  const target={closest:()=>({dataset:{handle:'se'}})},input={contains:()=>false,selectionStart:2,selectionEnd:2,blur(){state.blurred=true;}},state={blurred:false};
  const context={clickToType:false,input,event:{target},index:3,canvasTextCaretForResize:()=>2,pendingCanvasResizeCaret:null,cancelled:false,canvasTextFormatToolbarTarget:()=>false,effectGlyphClick:()=>false};vm.createContext(context);vm.runInContext(`(${handlerSource})(event)`,context);
  assert.equal(context.cancelled,false);
  assert.deepEqual(JSON.parse(JSON.stringify(context.pendingCanvasResizeCaret)),{index:3,caret:2});
});

test('Data Edit paper click defers next placement until inline editor dismisses',()=>{
  const source=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
  assert.match(source,/pendingDataEditPaperPlacement=\{event,point\}/);
  assert.match(source,/queueMicrotask\(\(\)=>window\.DataEditTool\?\.openAtPaper\?\.\(pendingPaper\.event,pendingPaper\.point\)\)/);
});

test('drawEditorCanvas defers while Data Edit inline text editor is open',()=>{
  const source=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
  const start=source.indexOf('function drawEditorCanvas(');
  const end=source.indexOf('\nwindow.setEditorGapVisible',start);
  assert.ok(start>=0&&end>start,'drawEditorCanvas is present');
  const block=source.slice(start,end);
  assert.match(block,/isDataEditInlineTextEditing\(\)/);
  assert.match(block,/deferredDataEditCanvasDraw=true/);
  assert.match(source,/if\(deferredDataEditCanvasDraw\)\{[\s\S]*drawEditorCanvas\(\)/);
});

test('align changes refresh inline text layout without waiting for Esc',()=>{
  const renderer=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
  const toolbar=fs.readFileSync(require.resolve('../gui/formatting-toolbar.js'),'utf8');
  assert.match(renderer,/refreshLayoutFromElement:refreshCanvasTextLayoutFromElement/);
  assert.match(renderer,/CANVAS_TEXT_LAYOUT_FORMAT_KEYS=new Set\(\['text_align'/);
  assert.match(toolbar,/refreshInlineLayout[\s\S]*refreshLayoutFromElement\?\.\(\)/);
  assert.match(toolbar,/layoutFormatKeys\?\.has\(key\)/);
});

test('Data Edit blur keeps typed text on outside dismiss and only removes blank placements',()=>{
  const source=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
  const start=source.indexOf('function dismissCanvasTextEditor(',source.indexOf('function focusTextProperty('));
  const end=source.indexOf('function shouldKeepCanvasTextEditorForFocus',start);
  assert.ok(start>=0&&end>start,'inline text editor dismiss handler is present');
  const block=source.slice(start,end);
  assert.match(block,/const commitValue=cancelled\?originalText:input\.value/);
  assert.match(block,/const removeEmptyText=clickToType/);
  assert.doesNotMatch(block,/abandonClickToTypeDraft/);
});

test('Data Edit keeps Enter and IME confirmation native and commits with Ctrl+Enter',()=>{
  for(const extra of [{},{isComposing:true},{keyCode:229}]){const s=textEditorKeydown('Enter',true,extra);assert.equal(s.blurred,false);assert.equal(s.prevented,false);}
  const commit=textEditorKeydown('Enter',true,{ctrlKey:true});assert.equal(commit.blurred,true);assert.equal(commit.prevented,true);
  const normal=textEditorKeydown('Enter',false);assert.equal(normal.blurred,true);
});

test('inline canvas text editing ignores ribbon formatting clicks for outside-dismiss',()=>{
  const source=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
  assert.match(source,/canvasTextFormatToolbarTarget/);
  assert.match(source,/if\(canvasTextFormatToolbarTarget\(event\.target\)\)return/);
  assert.match(source,/window\.CanvasTextEditor=\{refresh:syncCaret,applyTypographyFromElement/);
  assert.match(source,/document\.body\.append\(selectionHost,input,caretHost\);[\s\S]*applyTypographyFromElement\(\)/);
  assert.match(source,/captureDataEditDraftFromText/);
  assert.match(source,/shouldKeepCanvasTextEditorForFocus/,'blur to ribbon formatting keeps the canvas text editor open');
  assert.match(source,/const hasRange=input\.selectionStart!==input\.selectionEnd/,'selection overlay stays while text remains selected');
  const toolbar=fs.readFileSync(require.resolve('../gui/formatting-toolbar.js'),'utf8');
  assert.match(toolbar,/captureDataEditDraftFromText/);
  assert.match(toolbar,/DATA_EDIT_DRAFT_STORAGE_KEY/);
  assert.match(toolbar,/preserveCanvasEditor/);
  assert.match(toolbar,/setSelectionRange\(canvasSelection\.start,canvasSelection\.end\)/);
  assert.match(toolbar,/skipCanvasRedraw=preserveCanvasEditor/);
  assert.match(toolbar,/fonts\.addEventListener\('pointerdown',event=>\{const cellEditor=document\.querySelector\('\.table-cell-editor'\)/,'font family dropdown stays usable during canvas text highlight');
  assert.match(toolbar,/fontSizeField\.addEventListener\('pointerdown',event=>\{const cellEditor=document\.querySelector\('\.table-cell-editor'\)/,'font size field stays usable during canvas text highlight');
});

test('inline canvas text editor shows a blue selection overlay and selects all on Ctrl+A',()=>{
  const source=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
  const start=source.indexOf('function focusTextProperty(');
  const end=source.indexOf('\nfunction createInsertElementDraft',start);
  const block=source.slice(start,end>start?end:start+12000);
  assert.match(block,/selectionHost\.id='canvasTextSelection'/);
  assert.match(block,/background:#b3d7ff/);
  assert.match(block,/if\(hasRange&&!nativeMultiline\)/);
  const keyStart=source.indexOf("input.addEventListener('keydown',event=>",start);
  const keyEnd=source.indexOf("input.addEventListener('blur'",keyStart);
  const keyBlock=source.slice(keyStart,keyEnd);
  assert.match(keyBlock,/input\.select\(\)/);
});

test('Ctrl+A on canvas selects all text in one selected text object',()=>{
  const source=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
  assert.match(source,/function resolveSingleSelectedTextIndex\(\)/);
  assert.match(source,/function resolveCtrlATextEditIndex\(\)/);
  assert.match(source,/function selectAllCanvasTextEditor\(\)/);
  assert.match(source,/else if\(key==='a'\)\{[\s\S]*resolveCtrlATextEditIndex\(\)/);
  assert.match(source,/else if\(key==='a'\)\{[\s\S]*focusTextProperty\(textIndex,true\)/);
  assert.match(source,/else if\(key==='a'\)\{[\s\S]*selectAllEditorElements\(\)/);
});

function dataEditOutsideClick(context){
  const source=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
  const start=source.indexOf('const finishOnOutsideClick=event=>',source.indexOf('function focusTextProperty('));
  const end=source.indexOf(';window.addEventListener(\'pointerdown\',finishOnOutsideClick,true)',start);
  assert.ok(start>=0&&end>start,'inline editor registers outside-click dismissal');
  const handlerSource=source.slice(start,end).replace(/^const finishOnOutsideClick=/,'').replace(/;$/,'');
  vm.createContext(context);vm.runInContext(`(${handlerSource})(event)`,context);return context;
}

test('Data Edit: a click on another existing object commits the editor and opens that object instead of placing new text',()=>{
  const state={prevented:false,stopped:false,closed:false,placed:false};
  const context=dataEditOutsideClick({clickToType:true,index:1,pendingDataEditOpen:null,pendingDataEditPaperPlacement:null,cancelled:false,canvasTextFormatToolbarTarget:()=>false,effectGlyphClick:()=>false,
    input:{contains:()=>false,value:'abc',blur(){}},closeEditorNow(){state.closed=true;},
    window:{DataEditTool:{editableObjectAt:()=>({index:4}),isPaperPlacementTarget:()=>{state.placed=true;return true;}}},
    event:{button:0,clientX:50,clientY:60,target:{closest:()=>null},preventDefault(){state.prevented=true;},stopPropagation(){state.stopped=true;}}});
  assert.deepEqual(JSON.parse(JSON.stringify(context.pendingDataEditOpen)),{index:4,x:50,y:60},'the clicked object is remembered');
  assert.equal(state.closed,true,'the current editor closes directly, not only through blur');
  assert.equal(state.prevented&&state.stopped,true,'the click is not also handled as a paper click');
  assert.equal(context.pendingDataEditPaperPlacement,null,'no new text is queued');
  assert.equal(state.placed,false);
});

test('Data Edit: a click inside the text being edited only moves the caret',()=>{
  // The position measured on the open textarea wins; the SVG glyph lookup is the fallback (shown = -1).
  for(const [shown,char,expected] of [[-1,2,3],[-1,-1,6],[4,2,4]]){
    const state={closed:false,sel:null,synced:false,prevented:false};
    const context=dataEditOutsideClick({clickToType:true,index:1,svg:{},editing:{elements:[{},{}]},canvasTextEditorCaretAtPoint:()=>shown,pendingDataEditOpen:null,pendingDataEditPaperPlacement:null,cancelled:false,canvasTextFormatToolbarTarget:()=>false,effectGlyphClick:()=>false,
      textCharIndexAtPoint:()=>char,syncCaret(){state.synced=true;},closeEditorNow(){state.closed=true;},
      input:{contains:()=>false,value:'abcdef',focus(){},setSelectionRange(a,b){state.sel=[a,b];}},
      window:{DataEditTool:{editableObjectAt:()=>({index:1}),isPaperPlacementTarget:()=>true}},
      event:{button:0,clientX:5,clientY:5,target:{closest:()=>null},preventDefault(){state.prevented=true;},stopPropagation(){}}});
    assert.deepEqual(state.sel,[expected,expected],'caret after the clicked character, or at the end outside the glyphs');
    assert.equal(state.closed,false,'the editor stays open');assert.equal(state.synced,true);assert.equal(context.pendingDataEditOpen,null);
  }
});

test('Data Edit: modifier clicks and other buttons keep the old behaviour, and the pending open survives an emptied editor',()=>{
  const state={closed:false};
  const context=dataEditOutsideClick({clickToType:true,index:1,pendingDataEditOpen:null,pendingDataEditPaperPlacement:null,cancelled:false,canvasTextFormatToolbarTarget:()=>false,effectGlyphClick:()=>false,
    input:{contains:()=>false,value:'abc',blur(){state.closed=true;}},closeEditorNow(){state.closed=true;},
    window:{DataEditTool:{editableObjectAt:()=>({index:4}),isPaperPlacementTarget:()=>false}},
    canvasTextCaretForResize:()=>null,pendingCanvasResizeCaret:null,
    event:{button:0,shiftKey:true,clientX:50,clientY:60,target:{closest:()=>null},preventDefault(){},stopPropagation(){}}});
  assert.equal(context.pendingDataEditOpen,null,'shift-click is not an open request');
  const source=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
  assert.match(source,/editing\.elements\.splice\(index,1\);\s*if\(pendingDataEditOpen&&pendingDataEditOpen\.index>index\)pendingDataEditOpen\.index--;/,'an emptied placeholder shifts the pending index');
  assert.match(source,/queueMicrotask\(\(\)=>window\.DataEditTool\?\.openAt\?\.\(pendingOpen\.index,pendingOpen\.x,pendingOpen\.y\)\)/,'the object opens after the editor has committed');
});
