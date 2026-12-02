'use strict';

const assert=require('node:assert/strict');
const {launch}=require('./helpers/chrome-runtime');

(async()=>{
  const browser=await launch();
  try{
    await browser.loadQLabel();
    const result=await browser.evaluate(`(async()=>{
      hideProjectHome();autoSaveEnabled=false;
      editing={name:'Catalog drag',width_mm:80,height_mm:50,dpi:203,margin_mm:{left:0,top:0},elements:[],values:{}};
      refreshEditorUI();drawEditorCanvas();
      const spec={bcid:'code128',text:'90200',show_text:true};
      const payload={kind:'catalog-barcode',value:spec,preview:{bitmap_width:100,bitmap_height:50,bitmap_hex:'AABB'}};
      zebra.barcodeEncode=async()=>{throw Error('The drop must keep its supplied preview bitmap.');};
      const frame=document.getElementById('previewFrame'),svg=frame.querySelector('.canvaswrap > svg'),rect=svg.getBoundingClientRect();
      const event=new Event('drop',{bubbles:true,cancelable:true});
      Object.assign(event,{clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2,dataTransfer:{getData:()=>JSON.stringify(payload)}});
      activeInsertPayload=payload;frame.dispatchEvent(event);
      for(let i=0;i<20&&!editing.elements.length;i++)await new Promise(resolve=>setTimeout(resolve,10));
      const item=editing.elements[0],box=LabelPreview.computeBoxes(editing,sampleData(editing))[0];
      return {item,box};
    })()`);
    assert.equal(result.item.bitmap_hex,'AABB');
    assert.equal(result.item.bitmap_width,100);
    assert.equal(result.item.bitmap_height,50);
    assert.equal(result.item.barcode_spec.text,'90200');
    assert.ok(Math.abs(result.item.width_mm-100*25.4/203)<1e-9);
    assert.ok(Math.abs(result.item.height_mm-50*25.4/203)<1e-9);
    assert.ok(Math.abs(result.box.w-result.item.width_mm)<1e-9);
    assert.ok(Math.abs(result.box.h-result.item.height_mm)<1e-9);
    console.log('PASS catalog barcode drop retains preview bitmap and dimensions in Chromium');
  }finally{await browser.close();}
})().catch(error=>{console.error(error.stack);process.exitCode=1;});
