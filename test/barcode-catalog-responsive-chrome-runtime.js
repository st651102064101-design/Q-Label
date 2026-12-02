'use strict';

const assert=require('node:assert/strict');
const {launch}=require('./helpers/chrome-runtime');

(async()=>{
  const browser=await launch();
  try{
    await browser.loadQLabel();
    const result=await browser.evaluate(`(async()=>{
      const catalog=Array.from({length:12},(_,i)=>({bcid:i?'code39':'code128',desc:'Barcode '+i,text:'90200',category:'Core & Retail',folders:['Core & Retail']}));
      zebra.barcodeCatalog=async()=>catalog;
      zebra.barcodeEncode=async()=>({ok:true,src:'data:image/png;base64,AA==',bitmap_width:80,bitmap_height:40,bitmap_hex:'AA'});
      await openAdvancedBarcodePicker();
      const dialog=document.getElementById('advancedBarcodePicker'),workspace=dialog.querySelector('.bc-workspace'),list=dialog.querySelector('.bc-list'),columns=()=>getComputedStyle(list).gridTemplateColumns.trim().split(/\\s+/).filter(Boolean).length;
      const standardBox=dialog.getBoundingClientRect(),standard={width:standardBox.width,height:standardBox.height};
      dialog.style.width='760px';dialog.style.height='620px';await new Promise(resolve=>requestAnimationFrame(resolve));
      const medium={columns:columns(),workspace:getComputedStyle(workspace).gridTemplateColumns.trim().split(/\\s+/).filter(Boolean).length};
      dialog.style.width='560px';await new Promise(resolve=>requestAnimationFrame(resolve));
      const detailBox=dialog.querySelector('.bc-detail').getBoundingClientRect(),hit=document.elementFromPoint(detailBox.left+20,detailBox.top+20);
      const compact={columns:columns(),workspace:getComputedStyle(workspace).gridTemplateColumns.trim().split(/\\s+/).filter(Boolean).length,detailBorder:getComputedStyle(dialog.querySelector('.bc-detail')).borderTopWidth,listOverflow:getComputedStyle(list).overflowY,listScrolls:list.scrollHeight>list.clientHeight,previewCoveredByCard:!!hit?.closest('.bc-card')};
      dialog.close();return {standard,medium,compact};
    })()`);
    assert.ok(Math.abs(result.standard.width-780)<2,JSON.stringify(result));
    assert.ok(Math.abs(result.standard.height-606)<2,JSON.stringify(result));
    assert.equal(result.medium.columns,3,JSON.stringify(result));
    assert.equal(result.medium.workspace,2,JSON.stringify(result));
    assert.equal(result.compact.columns,3,JSON.stringify(result));
    assert.equal(result.compact.workspace,1,JSON.stringify(result));
    assert.notEqual(result.compact.detailBorder,'0px',JSON.stringify(result));
    assert.equal(result.compact.listOverflow,'auto',JSON.stringify(result));
    assert.equal(result.compact.listScrolls,true,JSON.stringify(result));
    assert.equal(result.compact.previewCoveredByCard,false,JSON.stringify(result));
    console.log('PASS barcode picker responds to its modal width in Chromium');
  }finally{await browser.close();}
})().catch(error=>{console.error(error.stack);process.exitCode=1;});
