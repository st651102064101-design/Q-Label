(function(root){
  'use strict';
  const THICKNESS=19.5,BACKGROUND='#f3f4f6',STRIP_OUTSIDE='#d1d5db',TICK_STROKE='#64748b',FONT='600 15px Segoe UI,sans-serif';
  function paintOffPaperStrip(context,axis,viewLength,thickness,stripPosition,stripStart=0,stripEnd,axisSpanStart=0){
    const end=stripEnd??viewLength;
    if(end<=stripStart)return;
    context.fillStyle=STRIP_OUTSIDE;
    if(axis==='horizontal')context.fillRect(stripStart,stripPosition,end-stripStart,thickness);
    else if(axis==='vertical')context.fillRect(stripPosition,Math.max(axisSpanStart,stripStart),thickness,end-Math.max(axisSpanStart,stripStart));
    else throw new RangeError('Unknown ruler axis: '+axis);
  }
  function paintIntersectionCorner(context,x,y,size){
    if(!context||!(size>0))return;
    context.fillStyle=STRIP_OUTSIDE;
    context.fillRect(x,y,size,size);
  }
  function paintPaperStrip(context,axis,pageStart,pageLength,viewLength,thickness,stripPosition,axisMinimum=0){
    const start=Math.max(axisMinimum,pageStart),end=Math.min(viewLength,pageStart+pageLength);
    if(end>start){
      context.fillStyle=BACKGROUND;
      if(axis==='horizontal')context.fillRect(start,stripPosition,end-start,thickness);
      else if(axis==='vertical')context.fillRect(stripPosition,start,thickness,end-start);
      else throw new RangeError('Unknown ruler axis: '+axis);
    }
    return {start,end};
  }
  function paintLabelArea(context,entry,thickness){
    const span=context.measureText(entry.label).width+3;
    context.fillStyle=BACKGROUND;
    context.fillRect(0,entry.pos-span/2,thickness,span);
  }
  function clearOffPaperLabelArea(context,entry,thickness,axis,offset=0){
    const span=context.measureText(entry.label).width+3,start=entry.pos-span/2,end=entry.pos+span/2;
    const paperStart=Number(entry.paperStart),paperEnd=Number(entry.paperEnd);
    const ranges=Number.isFinite(paperStart)&&Number.isFinite(paperEnd)
      ?[[start,Math.min(end,paperStart)],[Math.max(start,paperEnd),end]]:[[start,end]];
    for(const [from,to] of ranges){
      if(to<=from)continue;
      if(axis==='horizontal')context.clearRect(from,offset,to-from,thickness);
      else context.clearRect(0,from,thickness,to-from);
    }
  }
  function horizontalLabelBandHeight(pad){
    return Math.min(16,Math.max(12,pad-4));
  }
  function horizontal(context,entry,top,pad){
    context.font=FONT;
    if(entry.onPaper===false)clearOffPaperLabelArea(context,entry,pad,'horizontal',top);
    else{
      const span=context.measureText(entry.label).width+3,band=horizontalLabelBandHeight(pad);
      context.fillStyle=BACKGROUND;
      context.fillRect(entry.pos-span/2,top+(pad-band)/2,span,band);
    }
    context.fillStyle='#16a34a';
    context.textAlign='center';
    context.textBaseline='middle';
    context.fillText(entry.label,entry.pos,top+pad/2);
  }
  function vertical(context,entry,pad){
    context.font=FONT;
    if(entry.onPaper!==false)paintLabelArea(context,entry,pad);
    else clearOffPaperLabelArea(context,entry,pad,'vertical');
    context.save();
    context.fillStyle='#16a34a';
    context.textAlign='center';
    context.textBaseline='middle';
    context.translate(pad/2,entry.pos);
    context.rotate(-Math.PI/2);
    context.fillText(entry.label,0,0);
    context.restore();
  }
  function verticalOrigin(paperTop,frameTop,frameClientTop){return paperTop-frameTop-frameClientTop;}
  function visibleSpan(origin,length,viewLength,minimum=0){
    const start=Math.max(0,minimum,Math.min(viewLength,origin));
    const end=Math.max(start,Math.min(viewLength,origin+length));
    return {start,end};
  }
  function tickStartIndex(origin,visibleStart,visibleEnd,spacing){
    const value=Math.ceil((visibleStart-origin)/spacing),first=value===0?0:value;
    return origin>=visibleStart&&origin<=visibleEnd?Math.min(first,0):first;
  }
  function visibleHeight(frameHeight,paperBottom,viewportHeight,top){
    const visibleBottom=Math.max(0,Math.min(frameHeight,viewportHeight-top));
    return Math.max(visibleBottom,paperBottom);
  }
  // Pick a scale-only cadence; viewport clipping must never choose its phase.
  function labelInterval(pixelsPerUnit,minPixels=64){
    if(!Number.isFinite(pixelsPerUnit)||pixelsPerUnit<=0||!Number.isFinite(minPixels)||minPixels<=0)throw new RangeError('Ruler scale and label spacing must be positive');
    const target=Math.max(1,minPixels/pixelsPerUnit),power=10**Math.floor(Math.log10(target));
    return [1,2,5,10].map(n=>n*power).find(n=>n>=target);
  }
  function isLabelTick(value,interval){
    if(!Number.isFinite(value)||!Number.isFinite(interval)||interval<=0)return false;
    const index=value/interval;return Math.abs(index-Math.round(index))<1e-7;
  }
  function formatCoordinate(value,decimals=2){const fixed=Number(value).toFixed(decimals);return Number(fixed)===0?(0).toFixed(decimals):fixed;}
  function coordinatePosition(pointer,origin,value,decimals=2){return Number(formatCoordinate(value,decimals))===0?origin:pointer;}
  const api={labelInterval,isLabelTick,horizontal,horizontalLabelBandHeight,vertical,verticalOrigin,visibleSpan,tickStartIndex,visibleHeight,formatCoordinate,coordinatePosition,paintOffPaperStrip,paintPaperStrip,paintIntersectionCorner,THICKNESS,BACKGROUND,STRIP_OUTSIDE,TICK_STROKE,FONT};
  if(typeof module!=='undefined')module.exports=api;
  root.RulerLabels=api;
})(typeof window!=='undefined'?window:globalThis);
