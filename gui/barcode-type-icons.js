(function(root){
  'use strict';
  const PATHS={
    code128:'M2 3h2v18H2zM5 3h1v18H5zM8 3h3v18H8zM12 3h1v18h-1zM15 3h2v18h-2zM19 3h1v18h-1zM22 3h1v18h-1z',
    code39:'M2 3h3v18H2zM6 3h1v18H6zM9 3h3v18H9zM14 3h1v18h-1zM17 3h3v18h-3zM22 3h1v18h-1z',
    code93:'M2 3h1v18H2zM4 3h2v18H4zM8 3h1v18H8zM10 3h3v18h-3zM15 3h1v18h-1zM18 3h2v18h-2zM22 3h1v18h-1z',
    ean13:'M2 3h1v19H2zM4 3h1v19H4zM7 3h2v16H7zM10 3h1v16h-1zM12 3h1v19h-1zM14 3h1v19h-1zM17 3h3v16h-3zM22 3h1v19h-1z',
    ean8:'M2 3h1v19H2zM5 3h2v16H5zM9 3h1v19H9zM12 3h2v16h-2zM16 3h1v19h-1zM19 3h2v16h-2zM22 3h1v19h-1z',
    upca:'M2 3h1v19H2zM4 3h1v19H4zM7 3h2v16H7zM11 3h1v19h-1zM13 3h1v19h-1zM16 3h3v16h-3zM21 3h1v19h-1z',
    upce:'M2 3h1v19H2zM5 3h2v16H5zM9 3h1v19H9zM12 3h1v19h-1zM15 3h2v16h-2zM19 3h1v19h-1zM22 3h1v19h-1z',
    qrcode:'M2 2h8v8H2zM4 4v4h4V4zM14 2h8v8h-8zM16 4v4h4V4zM2 14h8v8H2zM4 16v4h4v-4zM13 12h3v3h-3zM19 12h3v2h-3zM16 15h3v4h-3zM12 18h2v4h-2zM19 20h3v2h-3z',
    datamatrix:'M2 2h2v18h18v2H2zM6 2h2v2H6zM10 2h2v2h-2zM14 2h2v2h-2zM18 2h4v2h-4zM20 6h2v2h-2zM20 10h2v2h-2zM20 14h2v2h-2zM6 6h4v4H6zM12 6h2v2h-2zM16 6h2v4h-2zM6 12h2v6H6zM10 10h4v4h-4zM16 12h2v6h-2zM10 16h4v2h-4z',
    pdf417:'M2 3h1v18H2zM4 3h2v18H4zM7 3h1v18H7zM9 3h3v18H9zM13 3h1v18h-1zM15 3h2v18h-2zM18 3h1v18h-1zM20 3h3v18h-3z',
    azteccode:'M12 2h2v2h-2zM8 4h2v2H8zM14 4h2v2h-2zM4 8h2v2H4zM18 8h2v2h-2zM2 12h2v2H2zM20 12h2v2h-2zM6 14h2v2H6zM16 14h2v2h-2zM10 18h4v2h-4zM12 6h2v8h-2z',
    linear:'M2 3h2v18H2zM6 3h1v18H6zM9 3h2v18H9zM13 3h1v18h-1zM16 3h3v18h-3zM21 3h1v18h-1z',
    matrix:'M3 3h7v7H3zM5 5v3h3V5zM14 3h7v7h-7zM16 5v3h3V5zM3 14h7v7H3zM5 16v3h3v-3zM14 14h3v3h-3zM18 14h3v3h-3zM14 18h3v3h-3zM18 18h3v3h-3z'
  };
  const INSERT={
    barcode128:'code128',code39:'code39',code93:'code93',ean13:'ean13',qrcode:'qrcode',datamatrix:'datamatrix'
  };
  function pathForBcid(bcid){
    const key=String(bcid||'').toLowerCase();
    if(PATHS[key])return PATHS[key];
    if(key==='gs1-128'||key==='gs1-128-cc'||key.startsWith('gs1-128'))return PATHS.code128;
    if(key.includes('qrcode')||key.includes('qr')||key.includes('aztec')||key.includes('maxicode'))return PATHS.qrcode;
    if(key.includes('matrix')||key.includes('pdf417')||key.includes('micropdf')||key.includes('dotcode'))return PATHS.datamatrix;
    if(key.includes('ean')||key.includes('upc')||key.includes('isbn')||key.includes('itf')||key.includes('code')||key.includes('hibc'))return PATHS.linear;
    return PATHS.linear;
  }
  function pathForInsertType(type){
    return pathForBcid(INSERT[type]||type);
  }
  function createSvg(path){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('class','barcode-type-icon');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('fill','currentColor');
    svg.setAttribute('aria-hidden','true');
    svg.setAttribute('focusable','false');
    const node=document.createElementNS('http://www.w3.org/2000/svg','path');
    node.setAttribute('fill-rule','evenodd');
    node.setAttribute('d',path);
    svg.append(node);
    return svg;
  }
  function append(button,bcidOrInsertType){
    button.querySelector('.barcode-type-icon')?.remove();
    const path=INSERT[bcidOrInsertType]?pathForInsertType(bcidOrInsertType):pathForBcid(bcidOrInsertType);
    button.prepend(createSvg(path));
    button.dataset.qActionStyled='true';
  }
  const api={pathForBcid,pathForInsertType,append,createSvg,PATHS,INSERT};
  if(typeof module!=='undefined')module.exports=api;
  root.BarcodeTypeIcons=api;
})(typeof window!=='undefined'?window:globalThis);
