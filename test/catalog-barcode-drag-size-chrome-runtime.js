'use strict';

const assert=require('node:assert/strict');
const {launch}=require('./helpers/chrome-runtime');

(async()=>{
  const browser=await launch();
  try{
    await browser.loadQLabel();
    const result=await browser.evaluate(`(async()=>{
      hideProjectHome();autoSaveEnabled=false;
      editing={name:'Catalog barcode drag size',width_mm:80,height_mm:50,dpi:203,margin_mm:{left:0,top:0},elements:[],values:{}};
      refreshEditorUI();drawEditorCanvas();
      const payload={kind:'catalog-barcode',value:{bcid:'code128',text:'90200',show_text:true},preview:{bitmap_width:100,bitmap_height:50,bitmap_hex:'AABB'}};
      const frame=document.getElementById('previewFrame'),svg=liveOverlay(),rect=svg.getBoundingClientRect(),view=svg.viewBox.baseVal;
      const client=(x,y)=>({x:rect.left+x/view.width*rect.width,y:rect.top+y/view.height*rect.height});
      const begin=client(8,8),end=client(42,28);
      armSidebarPlacement(document.body,payload);
      frame.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true,cancelable:true,button:0,clientX:begin.x,clientY:begin.y}));
      window.dispatchEvent(new MouseEvent('pointermove',{bubbles:true,clientX:end.x,clientY:end.y}));
      await new Promise(resolve=>requestAnimationFrame(resolve));
      const outline=svg.querySelector('rect[stroke="#16a34a"]'),dragged={w:Number(outline?.getAttribute('width')),h:Number(outline?.getAttribute('height'))};
      window.dispatchEvent(new MouseEvent('pointerup',{bubbles:true,clientX:end.x,clientY:end.y}));
      for(let i=0;i<40&&!editing.elements.length;i++)await new Promise(resolve=>setTimeout(resolve,10));
      const box=LabelPreview.computeBoxes(editing,sampleData(editing))[0];
      return {dragged,box,item:editing.elements[0]};
    })()`);
    assert.ok(result.item,'the dragged catalog barcode is inserted');
    assert.ok(Math.abs(result.box.w-result.dragged.w)<.05,JSON.stringify(result));
    assert.ok(Math.abs(result.box.h-result.dragged.h)<.05,JSON.stringify(result));
    console.log('PASS catalog barcode keeps the user-dragged size in Chromium');
  }finally{await browser.close();}
})().catch(error=>{console.error(error.stack);process.exitCode=1;});
