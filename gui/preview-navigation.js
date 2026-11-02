'use strict';

(function(root){
  function createMiddlePanState(){
    let pointerId=null;
    return {
      begin(event){if(event?.button!==1)return false;pointerId=event.pointerId??0;return true;},
      end(event){if(pointerId===null||event?.pointerId!=null&&event.pointerId!==pointerId)return false;pointerId=null;return true;},
      active(){return pointerId!==null;}
    };
  }
  function wheelAction(event,middlePanActive){
    if(middlePanActive)return 'ignore';
    return event?.ctrlKey?'zoom':'pan';
  }
  function captureZoomAnchor(paperRect,frameRect,point){
    const width=Math.max(1,Number(paperRect?.width)||0),height=Math.max(1,Number(paperRect?.height)||0);
    return {ratioX:(frameRect.left+point.x-paperRect.left)/width,ratioY:(frameRect.top+point.y-paperRect.top)/height,pointX:point.x,pointY:point.y};
  }
  function mapZoomAnchor(anchor,size,margin,scroll={x:0,y:0}){
    return {x:anchor.pointX+scroll.x-margin.marginLeft-anchor.ratioX*size.width,y:anchor.pointY+scroll.y-margin.marginTop-anchor.ratioY*size.height};
  }
  // Scale the existing paper instead of changing its layout size on every frame.
  function visualZoomFrame(layout,zoom,anchor){
    const scale=zoom/layout.zoom;
    return {scale,x:anchor.pointX-layout.marginLeft-anchor.ratioX*layout.width*scale,y:anchor.pointY-layout.marginTop-anchor.ratioY*layout.height*scale};
  }
  // The paper point under the cursor, using the frozen layout instead of reading the scaled SVG.
  function retargetZoom(layout,pan,zoom,point){
    const scale=zoom/layout.zoom,width=layout.width*scale,height=layout.height*scale;
    return {ratioX:width?(point.x-layout.marginLeft-pan.x)/width:0,ratioY:height?(point.y-layout.marginTop-pan.y)/height:0,pointX:point.x,pointY:point.y};
  }
  root.PreviewNavigation={createMiddlePanState,wheelAction,captureZoomAnchor,mapZoomAnchor,visualZoomFrame,retargetZoom};
})(window);
