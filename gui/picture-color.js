'use strict';
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.PictureColor=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const PNG_DATA_URL=/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/;
  function dataUrl(canvas){
    if(!canvas||typeof canvas.toDataURL!=='function')throw new Error('Could not capture the original picture as PNG.');
    const value=canvas.toDataURL('image/png');
    if(!PNG_DATA_URL.test(value))throw new Error('Could not capture the original picture as PNG.');
    return value;
  }
  function capture(element,canvas){
    if(!element||typeof element!=='object'||element.type!=='image')throw new Error('Select a picture first.');
    element.color_image_data=dataUrl(canvas);
    return element;
  }
  function markup(element,x,y,width,height){
    const source=String(element?.color_image_data||'');
    const values=[x,y,width,height].map(Number);
    if(!PNG_DATA_URL.test(source)||values.some(value=>!Number.isFinite(value))||values[2]<=0||values[3]<=0)return '';
    return `<image data-color-picture="true" x="${values[0]}" y="${values[1]}" width="${values[2]}" height="${values[3]}" href="${source}" preserveAspectRatio="none" style="image-rendering:auto"/>`;
  }
  const inkCache=new Map();
  function inkMarkup(element,x,y,width,height){
    if(typeof document==='undefined')return '';
    const bw=Number(element?.bitmap_width),bh=Number(element?.bitmap_height),hex=element?.bitmap_hex;
    // Use the existing immutable string directly. Concatenating the dimensions
    // with it copied and rehashed megabytes on every canvas and filmstrip redraw.
    const cached=inkCache.get(hex);
    let source=cached&&cached.bw===bw&&cached.bh===bh?cached.source:null;
    if(!source){
      if(!globalThis.LabelBitmap?.isValidRaster(element))return '';
      const canvas=document.createElement('canvas');canvas.width=bw;canvas.height=bh;
      const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(bw,bh);
      const {bytes,stride}=globalThis.LabelBitmap.raster(element,bw,bh);
      for(let py=0;py<bh;py++)for(let px=0;px<bw;px++){
        if(bytes[py*stride+(px>>3)]&(128>>(px&7)))pixels.data[(py*bw+px)*4+3]=255;
      }
      ctx.putImageData(pixels,0,0);
      source=canvas.toDataURL('image/png');
      if(inkCache.size>=24)inkCache.delete(inkCache.keys().next().value);
      inkCache.set(hex,{bw,bh,source});
    }
    return markup({color_image_data:source},x,y,width,height);
  }
  return {dataUrl,capture,markup,inkMarkup};
});
