(function(root){
  'use strict';

  const CSS_PX_TO_MM=25.4/96;
  const MAX_IMPORT_MM=30;

  function computeSvgImportSize(naturalWidth,naturalHeight,labelWidthMm,labelHeightMm){
    const widthPx=Number(naturalWidth),heightPx=Number(naturalHeight);
    const labelWidth=Number(labelWidthMm),labelHeight=Number(labelHeightMm);
    if(![widthPx,heightPx,labelWidth,labelHeight].every(Number.isFinite)||widthPx<=0||heightPx<=0||labelWidth<=0||labelHeight<=0)return null;

    const width=widthPx*CSS_PX_TO_MM,height=heightPx*CSS_PX_TO_MM;
    const scale=Math.min(1,MAX_IMPORT_MM/Math.max(width,height),labelWidth/width,labelHeight/height);
    const round=value=>Math.round(value*10000)/10000;
    return{width_mm:round(width*scale),height_mm:round(height*scale)};
  }

  root.SvgImportSize=computeSvgImportSize;
  if(typeof module==='object'&&module.exports)module.exports=computeSvgImportSize;
})(typeof window==='object'?window:globalThis);
