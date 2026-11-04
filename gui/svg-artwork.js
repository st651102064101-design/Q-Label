'use strict';
(function(root){
  function sanitizeSvgRoot(svg){
    if(!svg||svg.localName!=='svg')return null;
    svg.querySelectorAll('script,foreignObject,iframe,object,embed,audio,video,animate,animateMotion,animateTransform,set').forEach(node=>node.remove());
    for(const el of svg.querySelectorAll('*')){
      for(const attr of [...el.attributes]){
        const name=attr.name,value=String(attr.value||'');
        if(/^on/i.test(name)||/^\s*javascript:/i.test(value))el.removeAttribute(name);
      }
    }
    return svg;
  }
  function viewBoxFromRoot(svg){
    const parts=String(svg.getAttribute('viewBox')||'').trim().split(/[\s,]+/).map(Number);
    if(parts.length===4&&parts.every(n=>Number.isFinite(n))&&parts[2]>0&&parts[3]>0)return parts;
    const width=Number(String(svg.getAttribute('width')||'').replace(/[^\d.]/g,''));
    const height=Number(String(svg.getAttribute('height')||'').replace(/[^\d.]/g,''));
    if(Number.isFinite(width)&&Number.isFinite(height)&&width>0&&height>0)return [0,0,width,height];
    return [0,0,100,100];
  }
  function serializeChildren(svg){
    if(typeof XMLSerializer==='undefined')return '';
    const serializer=new XMLSerializer(),parts=[];
    for(const child of svg.childNodes){
      if(child.nodeType===1)parts.push(serializer.serializeToString(child));
    }
    return parts.join('');
  }
  function prepareSvgDocument(raw){
    const text=String(raw||'').trim();
    if(!text||typeof DOMParser==='undefined')return null;
    const parsed=new DOMParser().parseFromString(text,'image/svg+xml');
    let svg=parsed.documentElement?.localName==='svg'?parsed.documentElement:parsed.querySelector('svg');
    svg=sanitizeSvgRoot(svg);
    if(!svg)return null;
    return svg;
  }
  function svgDataUrl(svg){
    if(typeof XMLSerializer==='undefined')return '';
    const markup=new XMLSerializer().serializeToString(svg);
    return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(markup);
  }
  function renderMarkup(element,x,y,wMm,hMm){
    const svg=prepareSvgDocument(element?.svg_data);
    if(!svg)return '';
    const width=Math.max(.001,Number(wMm)||1),height=Math.max(.001,Number(hMm)||1);
    const inner=serializeChildren(svg);
    const href=svgDataUrl(svg);
    if(inner.trim()){
      const vb=viewBoxFromRoot(svg);
      return `<g data-svg-artwork="true" transform="translate(${x} ${y})"><svg width="${width}" height="${height}" viewBox="${vb.join(' ')}" preserveAspectRatio="xMidYMid meet" shape-rendering="geometricPrecision" text-rendering="geometricPrecision" overflow="hidden">${inner}</svg></g>`;
    }
    if(!href)return '';
    return `<image data-svg-artwork="true" x="${x}" y="${y}" width="${width}" height="${height}" href="${href}" preserveAspectRatio="xMidYMid meet" style="image-rendering:auto"/>`;
  }
  const api={renderMarkup,sanitizeSvgRoot,viewBoxFromRoot,prepareSvgDocument,svgDataUrl};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.SvgArtwork=api;
})(typeof window!=='undefined'?window:globalThis);
