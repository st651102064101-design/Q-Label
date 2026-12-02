'use strict';
const assert=require('node:assert/strict'),{launch}=require('./helpers/chrome-runtime');

(async()=>{const browser=await launch();try{
  await browser.loadQLabel();
  const result=await browser.evaluate(`(async()=>{
    hideProjectHome();autoSaveEnabled=false;
    editing={name:'HTML5 barcode drag',width_mm:100,height_mm:70,dpi:203,margin_mm:{left:0,top:0},elements:[],values:{}};
    refreshEditorUI();drawEditorCanvas();
    const source=document.createElement('button');source.className='insert-tool';source.dataset.add='barcode128';source.draggable=true;document.getElementById('insertSidebar').append(source);
    const frame=document.getElementById('previewFrame'),svg=frame.querySelector('.canvaswrap > svg'),rect=svg.getBoundingClientRect(),view=svg.viewBox.baseVal;
    const client={x:rect.left+view.width*.5/view.width*rect.width,y:rect.top+view.height*.5/view.height*rect.height};
    const transfer={effectAllowed:'copy',dropEffect:'copy',store:new Map(),setData(type,value){this.store.set(type,value);},getData(type){return this.store.get(type)||'';}};
    const fire=(node,type,props={})=>{const event=new Event(type,{bubbles:true,cancelable:true});Object.assign(event,{dataTransfer:transfer,clientX:client.x,clientY:client.y},props);node.dispatchEvent(event);};
    fire(source,'dragstart');fire(frame,'dragover');fire(frame,'drop');fire(source,'dragend');
    await new Promise(resolve=>setTimeout(resolve,50));
    const item=editing.elements[0],committedSvg=liveOverlay(),art=committedSvg.querySelector('[data-label-element="0"]'),box=LabelPreview.computeBoxes(editing,sampleData(editing))[0];
    return {item,art:!!art,box,html:committedSvg.innerHTML};
  })()`);
  assert.equal(result.item?.type,'barcode128');
  assert.ok(result.art,'HTML5 sidebar drop renders its barcode on the paper SVG');
  assert.ok(result.box?.w>0&&result.box?.h>0);
  console.log('PASS HTML5 sidebar barcode drag creates visible paper artwork');
}finally{await browser.close();}})().catch(error=>{console.error(error.stack);process.exitCode=1;});
