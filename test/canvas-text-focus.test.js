'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');

test('renderer exposes text focus fallback and relaxed placement points',()=>{
  const source=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
  assert.match(source,/function focusTextScreenBounds/);
  assert.match(source,/function placementPointFromEvent/);
  assert.match(source,/requestAnimationFrame\(\(\)=>focusTextProperty\(focusIndex,true,null,null,null,null,initialInsertionHistoryDepth\)\)/);
});

// The canvas click handler of the renderer with one text (its letters start at y 10, above them the frame is blank) and a box.
// What the click does is recorded; opening the text for typing runs the real start of focusTextProperty.
const vm=require('node:vm'),{JSDOM}=require('jsdom'),rendererSource=fs.readFileSync(require.resolve('../gui/renderer.js'),'utf8');
const part=(source,start,end)=>{const from=source.indexOf(start),to=source.indexOf(end,from+start.length);assert.ok(from>=0&&to>from,'the source still has '+start);return source.slice(from,to);};
function canvas(locked){
  const {window}=new JSDOM('<div id="previewFrame"><svg><rect class="hit" data-hit="0"/></svg></div>'),{document}=window,svg=document.querySelector('svg'),seen={opened:[],drags:[],toggled:[]},tool={dataEdit:false};
  window.DataEditTool={isActive:()=>tool.dataEdit,setActive:on=>{tool.dataEdit=on;},openAt:index=>{seen.opened.push(index);return true;}};
  const letters=(_svg,_index,_x,y)=>y>=10;
  const context=vm.createContext({window,document,Math,Number,Set,queueMicrotask,seen,editing:{elements:[{type:'text',text:'Name',locked},{type:'box'}]},editorSelection:new Set(),editorSel:-1,activeObjectGesture:null,textClickGeneration:0,
    el:id=>document.getElementById(id),liveOverlay:()=>svg,openObjectFromCanvasDoubleClick(){},trackObjectPressForDoubleClick(){},startMarqueeSelection(){},selectedFrameAt(){return null;},rasterPointInInkRows:()=>true,cancelTextClick(){},isReplaceablePicture:()=>false,refreshEditorSelectionPresentation(){},bindLineSelectionControls(){},bindOverlayHandlePointerDown(){},
    textClickTargetsGlyph:letters,textCharIndexAtPoint:(...at)=>letters(...at)?1:-1,toggleEditorSelection:index=>seen.toggled.push(index),startDrag:(event,index,mode)=>seen.drags.push(index+' '+mode),selectAllCanvasTextEditor:()=>false});
  vm.runInContext('function selectElement(index){editorSel=index;editorSelection=new Set([index]);}'
    +part(rendererSource,'function selectAllEditorElements(','\nfunction selectAllCanvasTextEditor(')+part(rendererSource,'async function editTextAtInk(','\nfunction editorTextSelectionFrame(')
    +part(rendererSource,'function focusTextProperty(','\n  const previewFrame=')+'\nseen.opened.push(index);}'+part(rendererSource,'function attachCanvasHandlers() {','\nfunction toggleEditorSelection(')
    +'\nfunction ctrlA(){const key="a",e={preventDefault(){},stopImmediatePropagation(){}};if(false);'+part(rendererSource,"else if(key==='a'){","\n    else if(key==='d'")+'}\nattachCanvasHandlers();',context);
  const fire=(target,type,y,more)=>target.dispatchEvent(new window.MouseEvent(type,{bubbles:true,cancelable:true,button:0,clientX:20,clientY:y,...more}));
  return {context,seen,text:context.editing.elements[0],dataEdit:()=>tool.dataEdit,selected:()=>vm.runInContext('[...editorSelection].join()',context),
    click:async(y,more)=>{fire(document.querySelector('.hit'),'pointerdown',y,more);fire(window,'pointerup',y,more);await null;},
    drag:async(from,to)=>{fire(document.querySelector('.hit'),'pointerdown',from);fire(window,'pointermove',to);fire(window,'pointerup',to);await null;}};
}

test('a click on the letters of a text opens it for typing and keeps Select',async()=>{
  const page=canvas(false);await page.click(20);
  assert.deepEqual(page.seen.opened,[0]);assert.equal(page.dataEdit(),false);assert.equal(page.selected(),'0');
});

test('a click on the letters of a locked text only selects it, as for every other locked object',async()=>{
  const page=canvas(true);await page.click(20);
  assert.deepEqual(page.seen.opened,[],'a locked text is not opened for typing');
  assert.equal(page.dataEdit(),false,'the tool stays on Select');
  assert.equal(page.selected(),'0','it is selected, so it can be unlocked');
  await page.click(20,{ctrlKey:true});assert.deepEqual(page.seen.toggled,[0],'Ctrl+click on its letters changes the selection');
});

test('a text that was clicked while it was locked moves after it is unlocked',async()=>{
  const page=canvas(true);await page.click(20);page.text.locked=false;await page.drag(5,60);
  assert.deepEqual(page.seen.opened,[]);assert.deepEqual(page.seen.drags,['0 move'],'the blank part of the frame drags the text');
});

test('typing and Ctrl+A do not open a locked text',()=>{
  const locked=canvas(true);locked.context.selectElement(0);
  locked.context.focusTextProperty(0,true,'x');assert.deepEqual(locked.seen.opened,[],'a letter typed on the selected text changes nothing');
  locked.context.ctrlA();assert.deepEqual(locked.seen.opened,[]);assert.equal(locked.selected(),'0,1','Ctrl+A selects all objects');
  const open=canvas(false);open.context.selectElement(0);open.context.ctrlA();assert.deepEqual(open.seen.opened,[0],'Ctrl+A on a text that is not locked opens it with all its letters selected');
});

test('the right-click menu offers Edit for one text that is not locked',()=>{
  const rule=fs.readFileSync(require.resolve('../gui/object-context-menu.js'),'utf8').match(/if\(item\[0\]==='Edit'\)return ([^;]+);/)?.[1];assert.ok(rule);
  const offered=(...elements)=>!!vm.runInNewContext(rule,{selected:elements.map((_,index)=>index),editing:{elements}});
  assert.equal(offered({type:'text'}),true);assert.equal(offered({type:'text',locked:true}),false);assert.equal(offered({type:'box'}),false);assert.equal(offered({type:'text'},{type:'text'}),false);
});
