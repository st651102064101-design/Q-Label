'use strict';

const assert=require('node:assert/strict');
const {launch}=require('./helpers/chrome-runtime');

(async()=>{
  const browser=await launch();
  try{
    await browser.loadQLabel();
    const result=await browser.evaluate(`(async()=>{
      hideProjectHome();autoSaveEnabled=false;
      const results=[];
      for(const type of ['barcode128','code39','code93','ean13','qrcode','datamatrix']){
        editing={name:type,width_mm:80,height_mm:50,dpi:203,margin_mm:{left:0,top:0},elements:[],values:{}};
        refreshEditorUI();drawEditorCanvas();
        const frame=document.getElementById('previewFrame'),svg=frame.querySelector('.canvaswrap > svg'),rect=svg.getBoundingClientRect(),view=svg.viewBox.baseVal;
        const client=(x,y)=>({x:rect.left+x/view.width*rect.width,y:rect.top+y/view.height*rect.height});
        armSidebarPlacement(document.body,{kind:'tool',value:type});
        const begin=client(8,8),end=client(42,28),target={w:34,h:20},down=new MouseEvent('pointerdown',{bubbles:true,cancelable:true,button:0,clientX:begin.x,clientY:begin.y});
        frame.dispatchEvent(down);
        window.dispatchEvent(new MouseEvent('pointermove',{bubbles:true,clientX:end.x,clientY:end.y}));
        await new Promise(resolve=>requestAnimationFrame(resolve));
        if(type==='datamatrix'){
          await new Promise(resolve=>setTimeout(resolve,80));
          await new Promise(resolve=>requestAnimationFrame(resolve));
        }
        const outline=svg.querySelector('rect[stroke="#16a34a"]'),preview=Array.from(svg.children).find(node=>node.localName==='svg'),previewBox={w:Number(outline?.getAttribute('width')),h:Number(outline?.getAttribute('height'))},previewRaster=preview?.querySelectorAll('image').length||0,previewHri=preview?.querySelector('[data-barcode-hri]')?.textContent||'';
        window.dispatchEvent(new MouseEvent('pointerup',{bubbles:true,clientX:end.x,clientY:end.y}));
        await new Promise(resolve=>setTimeout(resolve,20));
        const item=editing.elements[0],box=LabelPreview.computeBoxes(editing,sampleData(editing))[0];
        const final=liveOverlay()?.querySelector('[data-label-element="0"]'),finalRaster=final?.querySelectorAll('image').length||0,finalHri=final?.querySelector('[data-barcode-hri]')?.textContent||'';
        results.push({type,target,previewBox,previewRaster,finalRaster,previewHri,finalHri,box:{w:box.w,h:box.h},item:{bar_height_mm:item.bar_height_mm,hri_height_mm:item.hri_height_mm}});
      }
      return results;
    })()`);
    for(const item of result){
      assert.ok(Math.abs(item.previewBox.w-item.box.w)<.05,`${item.type} width differs: ${JSON.stringify(item)}`);
      assert.ok(Math.abs(item.previewBox.h-item.box.h)<.05,`${item.type} height differs: ${JSON.stringify(item)}`);
      assert.ok(item.box.w>=item.target.w-.05&&item.box.h>=item.target.h-.05,`${item.type} shrank below the user-dragged size: ${JSON.stringify(item)}`);
      assert.equal(item.previewRaster,item.finalRaster,`${item.type} artwork renderer differs while dragging: ${JSON.stringify(item)}`);
      assert.equal(item.previewHri,item.finalHri,`${item.type} human-readable text differs while dragging: ${JSON.stringify(item)}`);
    }
    console.log('PASS native barcode drag previews and committed boxes match in Chromium');
  }finally{await browser.close();}
})().catch(error=>{console.error(error.stack);process.exitCode=1;});
