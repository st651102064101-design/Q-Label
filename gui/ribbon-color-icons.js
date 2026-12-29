(function(root){
  'use strict';
  // Full-colour ribbon icons (24x24). One palette so every tab reads as a single set.
  const C={blue:'#2f6fd6',sky:'#cfe1fb',green:'#16a34a',mint:'#c9f0d8',orange:'#f59e0b',amber:'#fde7b0',red:'#dc2626',rose:'#fcd5d5',grey:'#64748b',mist:'#e2e8f0',paper:'#ffffff',ink:'#334155',purple:'#7c3aed',lilac:'#e4d9fc',teal:'#0d9488',aqua:'#c8f1ee',gold:'#facc15'};
  const S=(inner)=>'<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.4" aria-hidden="true" focusable="false">'+inner+'</svg>';
  const SPad=(inner,p=2.5,rev='')=>'<svg viewBox="'+(-p)+' '+(-p)+' '+(24+2*p)+' '+(24+2*p)+'" overflow="visible"'+(rev?' data-icon-rev="'+rev+'"':'')+' fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.4" aria-hidden="true" focusable="false">'+inner+'</svg>';
  const line=(d,color=C.ink,w=1.6)=>`<path d="${d}" stroke="${color}" stroke-width="${w}"/>`;
  const box=(x,y,w,h,fill,stroke=C.ink,r=1.5)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}"/>`;
  const page=(x=5,y=3,w=14,h=18)=>`<path d="M${x} ${y}h${w-4}l4 4v${h-4}a1 1 0 0 1-1 1H${x+1}a1 1 0 0 1-1-1z" fill="${C.paper}" stroke="${C.grey}"/>`;
  const picture=(x=3,y=5,w=18,h=14)=>box(x,y,w,h,C.sky,C.blue,2)+`<circle cx="${x+5}" cy="${y+4.5}" r="1.9" fill="${C.gold}" stroke="${C.orange}" stroke-width="1"/><path d="M${x+1} ${y+h-1.5}l5-5 3.5 3.5 2.5-2.5 5 4.5z" fill="${C.green}" stroke="${C.green}" stroke-width=".8"/>`;
  const arrowCurve=(flip)=>`<g transform="${flip?'translate(24 0) scale(-1 1)':''}"><path d="M9 7 4.5 11.5 9 16" stroke="${C.blue}" stroke-width="2"/><path d="M5 11.5h8.5a5 5 0 0 1 0 10" stroke="${C.blue}" stroke-width="2" transform="translate(0 -4.5)"/></g>`;
  const align=(bars,axis,fill)=>{const items=bars.map(([a,b,c])=>axis==='v'?box(a,b,c,3,fill,C.blue,.8):box(b,a,3,c,fill,C.blue,.8)).join('');return items;};
  const guideLine=(d)=>`<path d="${d}" stroke="${C.red}" stroke-width="2.2" stroke-linecap="round"/>`;
  const guideCenter=(d)=>`<path d="${d}" stroke="${C.orange}" stroke-width="2" stroke-linecap="round" stroke-dasharray="2.4 2"/>`;
  const alignIcon=(guide,bars,center=false)=>S((center?guideCenter(guide):guideLine(guide))+bars);
  const bars=(kind)=>{
    const h=(y,w,x,fill=C.sky)=>box(x,y,w,4.2,fill,C.blue,.9);
    const v=(x,h2,y,fill=C.sky)=>box(x,y,4.2,h2,fill,C.blue,.9);
    return ({
      left:alignIcon('M3.5 3v18',h(5.5,12,6,C.sky)+h(14.5,8.5,6,C.amber)),
      hcenter:alignIcon('M12 3v18',h(6,13,5.5,C.sky)+h(14.5,9,7.5,C.amber),true),
      right:alignIcon('M20.5 3v18',h(5.5,12,6.5,C.sky)+h(14.5,8.5,11,C.amber)),
      top:alignIcon('M3 3.5h18',v(6,12,5.5,C.sky)+v(14,8.5,5.5,C.amber)),
      vcenter:alignIcon('M3 12h18',v(6,13,5.5,C.sky)+v(14,9,7.5,C.amber),true),
      bottom:alignIcon('M3 20.5h18',v(6,12,6.5,C.sky)+v(14,8.5,11,C.amber))
    })[kind];
  };
  const LABEL_ICONS={
    'Print':S(`<path d="M7 9V3.5h10V9" fill="${C.paper}" stroke="${C.grey}"/>${box(3,9,18,8,C.mist,C.grey,2)}<path d="M7 14h10v7H7z" fill="${C.paper}" stroke="${C.grey}"/><circle cx="17.5" cy="11.5" r="1" fill="${C.green}" stroke="none"/><path d="M9 17h6M9 19h4" stroke="${C.blue}"/>`),
    'Cut':S(`<path d="m8 5 8.5 10.5M16 5 7.5 15.5" stroke="${C.grey}" stroke-width="1.8"/><circle cx="7" cy="18" r="2.6" fill="${C.rose}" stroke="${C.red}" stroke-width="1.6"/><circle cx="17" cy="18" r="2.6" fill="${C.rose}" stroke="${C.red}" stroke-width="1.6"/>`),
    'Copy':S(box(8,8,12,13,C.sky,C.blue,2)+box(4,3,12,13,C.paper,C.blue,2)+line('M7 8h6M7 11h6',C.blue,1.2)),
    'Paste':S(box(4,5,16,16,C.amber,C.orange,2)+box(8,2.5,8,4,C.mist,C.grey,1.5)+box(8,10,11,10,C.paper,C.grey,1.5)+line('M10.5 13.5h6M10.5 16.5h4',C.blue,1.2)),
    'Duplicate':S(box(3,7,12,12,C.sky,C.blue,2)+box(9,3,12,12,C.paper,C.blue,2)+`<circle cx="17.5" cy="17.5" r="4.5" fill="${C.mint}" stroke="${C.green}"/>`+line('M17.5 15.2v4.6M15.2 17.5h4.6',C.green,1.8)),
    'Delete object':S(`<path d="M5 7h14M9 7V4.5h6V7" stroke="${C.red}" stroke-width="1.8"/><path d="M6.5 7l1 13h9l1-13z" fill="${C.rose}" stroke="${C.red}"/><path d="M10 10.5v6M14 10.5v6" stroke="${C.red}"/>`),
    'Delete picture':S(picture(2,4,16,13)+`<circle cx="17.5" cy="17.5" r="5" fill="${C.rose}" stroke="${C.red}"/>`+line('m15.3 15.3 4.4 4.4m0-4.4-4.4 4.4',C.red,1.8)),
    'Undo':S(`<path d="M9 6 4 10.5 9 15" stroke="${C.blue}" stroke-width="2.2"/><path d="M4.5 10.5h9.5a5.5 5.5 0 0 1 0 11H10" stroke="${C.blue}" stroke-width="2"/>`),
    'Redo':S(`<path d="m15 6 5 4.5-5 4.5" stroke="${C.blue}" stroke-width="2.2"/><path d="M19.5 10.5H10a5.5 5.5 0 0 0 0 11h4" stroke="${C.blue}" stroke-width="2"/>`),
    'SVG':S(box(3,3,18,18,C.lilac,C.purple,3)+`<path d="M6.5 16.5c2.5-9 8-9 11-9" stroke="${C.purple}" stroke-width="1.8"/><circle cx="6.5" cy="16.5" r="1.6" fill="${C.paper}" stroke="${C.purple}"/><circle cx="17.5" cy="7.5" r="1.6" fill="${C.paper}" stroke="${C.purple}"/>`),
    'Text':S(box(3,3,18,18,C.sky,C.blue,3)+line('M7 8V6.5h10V8M12 6.5v11M10 17.5h4',C.blue,2)),
    'Rectangle':S(box(3.5,6,17,12,C.amber,C.orange,2)),
    'Ellipse':S(`<ellipse cx="12" cy="12" rx="9" ry="6.5" fill="${C.aqua}" stroke="${C.teal}"/>`),
    'Line':S(line('M4.5 19.5 19.5 4.5',C.ink,2)+`<circle cx="4.5" cy="19.5" r="2" fill="${C.sky}" stroke="${C.blue}"/><circle cx="19.5" cy="4.5" r="2" fill="${C.sky}" stroke="${C.blue}"/>`),
    'Inverse':S(box(3,5,18,14,C.ink,C.ink,2)+`<path d="M8 15v-6l4 6v-6M15 9v6" stroke="${C.paper}" stroke-width="1.6"/>`),
    'Picture':S(picture()),
    'Insert Barcode':S(box(3,4,18,16,C.paper,C.grey,2)+`<path d="M6 7.5v7M8 7.5v7M11 7.5v7M13 7.5v7M15 7.5v7M18 7.5v7" stroke="${C.ink}" stroke-width="1.3"/><path d="M6 17.5h12" stroke="${C.blue}" stroke-width="1.6"/>`),
    'Insert Symbols':S(`<path d="m12 3 2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.8 6.6 19.8l1.1-6.1L3.2 9.4l6.1-.8z" fill="${C.gold}" stroke="${C.orange}"/>`),
    'Insert Table':S(box(3,4,18,16,C.paper,C.blue,2)+`<path d="M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3H3z" fill="${C.sky}" stroke="${C.blue}"/>`+line('M3 14.5h18M9.5 9v11M15.5 9v11',C.blue,1.2)),
    'Insert Shapes':S(`<path d="M7 3.5 12.5 12H1.5z" transform="translate(1.5 0)" fill="${C.amber}" stroke="${C.orange}"/><circle cx="16.5" cy="8" r="4" fill="${C.mint}" stroke="${C.green}"/>`+box(5,13.5,9,7,C.sky,C.blue,1.5)+`<path d="m17.5 14 3 3-3 3-3-3z" fill="${C.lilac}" stroke="${C.purple}"/>`),
    'Page Setup':S(page(5,2.5,13,19)+`<path d="M8 8h7M8 11h7" stroke="${C.blue}"/><circle cx="17" cy="17" r="4.2" fill="${C.amber}" stroke="${C.orange}"/><circle cx="17" cy="17" r="1.3" fill="${C.paper}" stroke="${C.orange}" stroke-width="1"/>`),
    'Label Properties':S(`<path d="M3.5 6.5a2 2 0 0 1 2-2h8.4l6.6 7.5-6.6 7.5H5.5a2 2 0 0 1-2-2z" fill="${C.mint}" stroke="${C.green}"/><circle cx="8" cy="9" r="1.5" fill="${C.paper}" stroke="${C.green}" stroke-width="1"/>`+line('M8 13h6M8 16h4',C.green,1.3)),
    'Align left':bars('left'),'Align horizontal center':bars('hcenter'),'Align right':bars('right'),'Align top':bars('top'),'Align vertical center':bars('vcenter'),'Align bottom':bars('bottom'),
    'Align center':bars('hcenter'),'Align middle':bars('vcenter'),
    'Distribute horizontally':S(guideLine('M4 3v18')+guideLine('M20 3v18')+box(5.5,7,3.2,10,C.sky,C.blue,.9)+box(10.4,8.5,3.2,7,C.mint,C.green,.9)+box(15.3,7,3.2,10,C.amber,C.orange,.9)+`<path d="M8.8 20.5h2.2M13 20.5h2.2" stroke="${C.purple}" stroke-width="1.5" stroke-linecap="round"/><path d="M9.4 19.7v1.6M8.8 20.5l.6-.8.6.8M13.6 19.7v1.6M13 20.5l.6-.8.6.8" stroke="${C.purple}" stroke-width="1.2" fill="none"/>`),
    'Distribute vertically':S(guideLine('M3 4h18')+guideLine('M3 20h18')+box(7,5.5,10,3.2,C.sky,C.blue,.9)+box(8.5,10.4,7,3.2,C.mint,C.green,.9)+box(7,15.3,10,3.2,C.amber,C.orange,.9)+`<path d="M20.5 8.8v2.2M20.5 13v2.2" stroke="${C.purple}" stroke-width="1.5" stroke-linecap="round"/><path d="M19.7 9.4h1.6M20.5 8.8l-.8.6.8.6M19.7 13.6h1.6M20.5 13l-.8.6.8.6" stroke="${C.purple}" stroke-width="1.2" fill="none"/>`),
    'Bring to front':S(box(3,3,12,12,C.sky,C.blue,2)+box(9,9,12,12,C.amber,C.orange,2)+line('M15 12.5V17m-2-2 2-2 2 2',C.orange,1.4)),
    'Send to back':S(box(9,9,12,12,C.sky,C.blue,2)+box(3,3,12,12,C.amber,C.orange,2)+line('M9 11.5V7m-2 2 2 2 2-2',C.orange,1.4)),
    'Lock picture':S(picture(2,8,17,12)+`<rect x="13" y="2.5" width="9" height="7" rx="1.5" fill="${C.gold}" stroke="${C.orange}"/><path d="M15 2.5v-1a2.5 2.5 0 0 1 5 0v1" transform="translate(0 0)" stroke="${C.orange}"/>`),
    'Replace picture':S(picture(2,8,14,11)+`<path d="M13 4h7l-2.2-2.2M20 4l-2.2 2.2M20 8h-7l2.2 2.2M13 8l2.2-2.2" transform="translate(0 0)" stroke="${C.green}" stroke-width="1.6"/>`),
    'Remove background':S(picture(2,5,14,11)+`<path d="m13 21 8-8 2 2-5 6z" fill="${C.rose}" stroke="${C.red}"/><path d="M13 21h5" stroke="${C.red}"/>`),
    'Transparent background':S(box(3,3,18,18,C.paper,C.grey,2)+`<path d="M3 3h6v6H3zM15 3h6v6h-6zM9 9h6v6H9zM3 15h6v6H3zM15 15h6v6h-6z" fill="${C.mist}" stroke="none"/>`+box(3,3,18,18,'none',C.grey,2)),
    'Rotate left':S(`<path d="M5 12a7 7 0 1 0 2.2-5.1" stroke="${C.blue}" stroke-width="2"/><path d="M4 4v5h5" stroke="${C.orange}" stroke-width="2.2"/>`),
    'Rotate right':S(`<path d="M19 12a7 7 0 1 1-2.2-5.1" stroke="${C.blue}" stroke-width="2"/><path d="M20 4v5h-5" stroke="${C.orange}" stroke-width="2.2"/>`),
    'Flip horizontal':S(line('M12 2.5v19',C.red,1.6)+`<path d="M10 6 3 18h7z" fill="${C.sky}" stroke="${C.blue}"/><path d="M14 6l7 12h-7z" fill="${C.amber}" stroke="${C.orange}"/>`),
    'Flip vertical':S(line('M2.5 12h19',C.red,1.6)+`<path d="M6 10 18 10 12 3z" fill="${C.sky}" stroke="${C.blue}"/><path d="M6 14h12l-6 7z" fill="${C.amber}" stroke="${C.orange}"/>`),
    'Connect database':S(`<ellipse cx="12" cy="6" rx="7.5" ry="3" fill="${C.sky}" stroke="${C.blue}"/><path d="M4.5 6v12c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V6" fill="${C.sky}" stroke="${C.blue}"/><path d="M4.5 12c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3" stroke="${C.blue}"/>`),
    'Values to Print':S(box(3,3,18,18,C.paper,C.grey,2)+line('M6.5 8.5l1.5 1.5 2.5-3M13 8.5h5M6.5 14.5l1.5 1.5 2.5-3M13 14.5h5',C.green,1.6)),
    'List Fields':S(box(3,3,18,18,C.paper,C.blue,2)+`<circle cx="7.5" cy="8" r="1.2" fill="${C.blue}" stroke="none"/><circle cx="7.5" cy="12" r="1.2" fill="${C.orange}" stroke="none"/><circle cx="7.5" cy="16" r="1.2" fill="${C.green}" stroke="none"/>`+line('M11 8h7M11 12h7M11 16h7',C.grey,1.4)),
    'Zoom in':S(`<circle cx="10.5" cy="10.5" r="6.5" fill="${C.sky}" stroke="${C.blue}" stroke-width="1.8"/><path d="m15.5 15.5 5.5 5.5" stroke="${C.ink}" stroke-width="2.2"/>`+line('M10.5 7.5v6M7.5 10.5h6',C.green,1.8)),
    'Zoom out':S(`<circle cx="10.5" cy="10.5" r="6.5" fill="${C.sky}" stroke="${C.blue}" stroke-width="1.8"/><path d="m15.5 15.5 5.5 5.5" stroke="${C.ink}" stroke-width="2.2"/>`+line('M7.5 10.5h6',C.red,1.8)),
    'Fit page':S(box(7,6,10,12,C.paper,C.grey,1)+line('M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5',C.blue,2)),
    'Preview Settings':S(`<path d="M2 12s3.7-6 10-6 10 6 10 6-3.7 6-10 6S2 12 2 12z" fill="${C.sky}" stroke="${C.blue}"/><circle cx="12" cy="12" r="3.2" fill="${C.paper}" stroke="${C.blue}"/><circle cx="12" cy="12" r="1.3" fill="${C.ink}" stroke="none"/>`),
    'Show grid':S(box(3,3,18,18,C.paper,C.blue,2)+line('M9 3v18M15 3v18M3 9h18M3 15h18',C.blue,1.1)+`<circle cx="9" cy="9" r="1.2" fill="${C.orange}" stroke="none"/><circle cx="15" cy="15" r="1.2" fill="${C.orange}" stroke="none"/>`),
    'Show gap':S(`<rect x="2.5" y="1.5" width="19" height="21" rx="2" fill="${C.mist}" stroke="${C.grey}"/><rect data-gap-label="true" x="4.5" y="3" width="15" height="7" rx="1.4" fill="${C.paper}" stroke="${C.green}"/><rect data-gap-label="true" x="4.5" y="14" width="15" height="7" rx="1.4" fill="${C.paper}" stroke="${C.green}"/><path data-gap-marker="true" data-y="12" d="M12 10.7v2.6M10.8 11.5 12 10.4l1.2 1.1M10.8 12.5 12 13.6l1.2-1.1" stroke="${C.orange}" stroke-width="1.2"/>`),
    'Snap to grid':S(`<path d="M5 3v8a7 7 0 0 0 14 0V3h-4v8a3 3 0 0 1-6 0V3z" fill="${C.rose}" stroke="${C.red}"/><path d="M5 3h4M15 3h4" stroke="${C.grey}" stroke-width="2.2"/><path d="M3 20h18M7 17v3M12 17v3M17 17v3" stroke="${C.blue}" stroke-width="1.2"/>`),
    'Print calibration':S(box(3,9,18,8,C.mist,C.grey,2)+`<path d="M7 9V4h10v5" fill="${C.paper}" stroke="${C.grey}"/>`+box(6,14,12,6,C.paper,C.blue,1)+line('M8 14v2M10 14v3M12 14v2M14 14v3M16 14v2',C.blue,1.1)),
    'Settings':SPad(`<rect x="3.5" y="4" width="17" height="16" rx="3.5" fill="${C.mist}" stroke="${C.grey}" stroke-width="1.2"/><path d="M7 8.5h10M7 12h10M7 15.5h10" stroke="${C.grey}" stroke-width="1.35" stroke-linecap="round"/><circle cx="9.5" cy="8.5" r="2.35" fill="${C.sky}" stroke="${C.blue}" stroke-width="1.15"/><circle cx="14.5" cy="12" r="2.35" fill="${C.mint}" stroke="${C.green}" stroke-width="1.15"/><circle cx="11" cy="15.5" r="2.35" fill="${C.amber}" stroke="${C.orange}" stroke-width="1.15"/>`,2.5,'1710'),
    'Printer connection':S(box(2.5,10,12,8,C.mist,C.grey,2)+`<path d="M5 10V5.5h7V10" fill="${C.paper}" stroke="${C.grey}"/>`+`<path d="M15 14h2.5a2.5 2.5 0 0 0 0-5H15M20 14.5h1.5" stroke="${C.green}" stroke-width="1.8"/><circle cx="9" cy="14" r="1" fill="${C.green}" stroke="none"/>`),
    'Export label image…':S(box(2,3,15,17,C.paper,C.grey,1.5)+`<circle cx="6.5" cy="7" r="1.6" fill="${C.gold}" stroke="${C.orange}"/><path d="M3 16l4-4 3 3 2-2 4 4z" fill="${C.green}" stroke="${C.green}"/>`+line('M13 12h9M16 9l3 3-3 3',C.blue,1.6)),
    'Export Image…':S(box(4,15,16,5,C.mist,C.grey,1)+line('M12 3v12M8 11l4 4 4-4',C.blue,1.8)),
    'Properties…':S(`<path d="M4 5h16M4 12h16M4 19h16" stroke="${C.grey}"/>`+box(7,3,4,4,C.sky,C.blue,1)+box(14,10,4,4,C.amber,C.orange,1)+box(6,17,4,4,C.mint,C.green,1)),
    'Symbols':S(`<path d="m12 3 2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.8 6.6 19.8l1.1-6.1L3.2 9.4l6.1-.8z" fill="${C.gold}" stroke="${C.orange}"/>`),
    'Clear All Formatting':S(`<path d="M4 18.5 9.5 4.5 15 18.5z" fill="${C.amber}" stroke="${C.orange}"/>`+line('M6.2 13.5h5.6',C.orange,1.4)+`<path d="m14.5 19.5-3.2-3.2 6.2-6.2 4.2 4.2-5 5z" fill="${C.lilac}" stroke="${C.purple}"/>`+line('M14.8 14.8 19 19',C.purple,1.6)),
    'Wrap text within its box or table cell':S(box(3.5,5.5,17,13,C.paper,C.blue,2)+line('M7 9.5h10M7 12.5h10M7 15.5h6.5',C.blue,1.35)+`<path d="M6.2 6.2v3.2l2-2-2-1.2z" fill="${C.green}" stroke="${C.green}"/>`),
    'Auto fit text':S(box(4,6,16,12,C.paper,C.blue,2)+line('M8 14.5h8',C.ink,1.25)+`<path d="M6.8 10.8 8.2 9.2h2.8M17.2 10.8 15.8 9.2h-2.8M12 8.5v3.8" stroke="${C.green}" stroke-width="1.45" stroke-linecap="round"/>`),
    'Data Edit':SPad(`<rect x="4" y="4" width="16" height="16" rx="3" fill="${C.paper}" stroke="${C.blue}" stroke-width="1.35"/><text x="12" y="17.1" text-anchor="middle" fill="${C.blue}" font-family="Segoe UI,Arial,sans-serif" font-size="14.5" font-weight="700">T</text>`,2,'canvas-data-edit-v4'),
    'Select (mouse)':SPad(`<path d="M5 4.2 10.8 19.8 12.6 12.4 19.8 9.2z" fill="${C.sky}" stroke="${C.blue}" stroke-width="1.65" stroke-linejoin="round"/>`,2,'canvas-select-v3'),
    Select:SPad(`<path d="M5 4.2 10.8 19.8 12.6 12.4 19.8 9.2z" fill="${C.sky}" stroke="${C.blue}" stroke-width="1.65" stroke-linejoin="round"/>`,2,'canvas-select-v3')
  };
  const RIBBON_TAB_INNER={
    Home:'<path fill="#16a34a" d="M12 4.2 4.5 11.2V20h5.2v-5.4h4.6V20H19.5v-8.8z"/><path fill="#dbeafe" stroke="#2563eb" stroke-width=".9" d="M9.2 14.6h5.6v5.4H9.2z"/>',
    Insert:'<path fill="#fff" stroke="#2563eb" stroke-width="1.2" d="M6.2 3h8.2L18 6.8V21H6.2z"/><path fill="#dbeafe" d="M14.1 3.1 18 7V3.1z"/><path fill="none" stroke="#16a34a" stroke-width="1.8" stroke-linecap="round" d="M12 10.2v5.2M9.4 12.8h5.2"/>',
    Layout:'<path fill="#fff" stroke="#2563eb" stroke-width="1.1" d="M6.2 3h11.6v18H6.2z"/><path fill="none" stroke="#94a3b8" stroke-width="1.1" stroke-linecap="round" d="M9 8h6M9 12h6M9 16h3.2"/><path fill="#f59e0b" d="M2.6 6.6h2.4v1.7H2.6zM2.6 14.8h2.4V16.5H2.6zM19 6.6h2.4v1.7H19zM19 14.8h2.4V16.5H19z"/>',
    Picture:'<rect fill="#0284c7" x="3" y="5" width="18" height="14" rx="2"/><circle fill="#fde047" cx="8" cy="9.2" r="1.6"/><path fill="#22c55e" d="m3.4 16.2 4.4-4 3.1 2.8 2.2-2 6.5 4.6H3.4z"/>',
    Data:'<ellipse fill="#93c5fd" stroke="#2563eb" stroke-width="1.1" cx="12" cy="6.2" rx="7.4" ry="3"/><path fill="#dbeafe" stroke="#2563eb" stroke-width="1.1" d="M4.6 6.2v11.6c0 1.7 3.3 3 7.4 3s7.4-1.3 7.4-3V6.2"/><path fill="none" stroke="#1d4ed8" stroke-width="1.1" d="M4.6 12c0 1.7 3.3 3 7.4 3s7.4-1.3 7.4-3"/>',
    View:'<path fill="#dbeafe" stroke="#2563eb" stroke-width="1.2" d="M2 12s3.7-6 10-6 10 6 10 6-3.7 6-10 6-10-6-10-6z"/><circle fill="#fff" stroke="#16a34a" stroke-width="1.2" cx="12" cy="12" r="3.2"/><circle fill="#334155" cx="12" cy="12" r="1.2"/>',
    Tools:'<path fill="#e2e8f0" stroke="#64748b" stroke-width="1.1" d="M10.2 3h3.6l.5 2.4 1.9.8 2.3-.8 2.5 4.3-1.8 1.6v1.8l1.8 1.6-2.5 4.3-2.3-.8-1.9.8-.5 2.4h-3.6l-.5-2.4-1.9-.8-2.3.8-2.5-4.3 1.8-1.6v-1.8L4.9 9.8l2.5-4.3 2.3.8 1.9-.8z"/><circle fill="#93c5fd" stroke="#2563eb" stroke-width="1.1" cx="12" cy="12" r="3.3"/>',
    Help:'<circle fill="#16a34a" cx="12" cy="12" r="8.2"/><circle fill="#15803d" cx="12" cy="12" r="6.4"/><path fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" d="M9.6 9.1a2.6 2.6 0 0 1 4.8 1.2c0 1.7-2.4 2-2.4 3.8"/><circle fill="#ffffff" cx="12" cy="17.2" r="1.1"/>',
    Table:'<path fill="#fff" stroke="#2563eb" stroke-width="1.1" d="M4 4h16v16H4z"/><path fill="#dbeafe" d="M4 4h16v5H4z"/><path fill="none" stroke="#2563eb" stroke-width="1.1" d="M4 14.5h16M9.5 9v11M15.5 9v11"/>'
  };
  const FILE_MENU_INNER={
    'New':'<path fill="#fff" stroke="#2563eb" stroke-width="1.3" d="M6 2.5h8.2L19.5 8v13.5H6z"/><path fill="#dbeafe" d="M14.1 2.6 19.4 8H14.1z"/><path fill="none" stroke="#16a34a" stroke-width="1.7" stroke-linecap="round" d="M10 13.4h5.2M12.6 10.8v5.2"/>',
    'Open…':'<path fill="#e8b323" d="M2.4 8.4h7.1l1.7 1.8h10.4V20H2.4z"/><path fill="#f6d56b" d="M2.4 6h7.5l1.5 2H2.4z"/>',
    'Recent Files…':'<circle fill="#2563eb" cx="12" cy="12.4" r="7.4"/><path fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" d="M12 8.8v3.8l2.5 1.6"/>',
    'Import JSON…':'<path fill="#475569" d="M4 14.2h16v6.2H4z"/><path fill="none" stroke="#16a34a" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M12 3.2v8.6M8.2 8.4 12 12.2l3.8-3.8"/>',
    'Close label':'<path fill="#fff" stroke="#64748b" stroke-width="1.2" d="M6 3h8l4 4v14H6z"/><path fill="none" stroke="#dc2626" stroke-width="1.8" stroke-linecap="round" d="M9.2 10.4 14.8 16M14.8 10.4 9.2 16"/>',
    'Save':'<path fill="#2563eb" d="M4 3h12.2L20 6.8V21H4z"/><path fill="#fff" d="M7.6 3.4h7v5h-7z"/><path fill="#1d4ed8" d="M9.2 3.4h3.6v3.2H9.2z"/><path fill="#dbeafe" d="M7.4 13h9.2V21H7.4z"/>',
    'Save As…':'<path fill="#2563eb" d="M3.2 3h10.4L17 6.4V18.2H3.2z"/><path fill="#fff" d="M6.2 3.4h5.6v4.2H6.2z"/><path fill="#1d4ed8" d="M7.4 3.4h2.8v2.6H7.4z"/><path fill="#dbeafe" d="M6 11.4h7.6V18H6z"/><circle fill="#16a34a" cx="17.4" cy="16.6" r="4.3"/><path fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" d="M17.4 14.5v4M15.6 16.7l1.8 1.8 1.8-1.8"/>',
    'Edit History…':'<path fill="#e0e7ff" stroke="#15803d" stroke-width="1.1" d="M3.5 3.5h11v17h-11z"/><path fill="none" stroke="#15803d" stroke-width="1.3" stroke-linecap="round" d="M6 8h6M6 11.5h6M6 15h4"/><circle fill="#2563eb" cx="17.2" cy="16.2" r="4.6"/><path fill="none" stroke="#fff" stroke-width="1.3" stroke-linecap="round" d="M17.2 13.8v2.5l1.7 1.1"/>',
    'Page Setup…':'<path fill="#fff" stroke="#2563eb" stroke-width="1.2" d="M6.2 3h11.6v18H6.2z"/><path fill="none" stroke="#94a3b8" stroke-width="1.2" stroke-linecap="round" d="M9 8h6M9 12h6M9 16h3.2"/><path fill="#f59e0b" d="M2.6 6.6h2.4v1.7H2.6zM2.6 14.8h2.4V16.5H2.6zM19 6.6h2.4v1.7H19zM19 14.8h2.4V16.5H19z"/>',
    'Print Preview':`<path fill="${C.sky}" d="M1.8 12.2S5.4 6.2 12 6.2s10.2 6 10.2 6-3.6 6-10.2 6-10.2-6-10.2-6z"/><circle fill="${C.blue}" cx="12" cy="12.2" r="3.1"/><circle fill="${C.paper}" cx="12" cy="12.2" r="1.2"/>`,
    'Print…':'<path fill="#93c5fd" d="M7 3.2h10v6.2H7z"/><path fill="#2563eb" d="M4 9.2h16a2 2 0 0 1 2 2v4.6h-3.2v-1.8H5.2v1.8H2V11.2a2 2 0 0 1 2-2z"/><path fill="#fff" stroke="#1d4ed8" stroke-width="1" d="M6.4 13.6h11.2V21H6.4z"/><circle fill="#fff" cx="17.2" cy="11.4" r=".7"/>',
    'Print History':`<circle fill="${C.teal}" cx="12" cy="12" r="8"/><path fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" d="M12 8.2v4.2l2.8 1.8"/>`,
    'Export template…':'<path fill="#fff" stroke="#2563eb" stroke-width="1.2" d="M6 7.5h8l3.5 3.5V21H6z"/><path fill="none" stroke="#2563eb" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="M12 3v8.2M8.6 7.4 12 4l3.4 3.4"/>',
    'Export':'<path fill="#475569" d="M4 13.4h16v7H4z"/><path fill="none" stroke="#2563eb" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M12 15.6V3.4M8.2 7.2 12 3.4l3.8 3.8"/>',
    'Export PDF…':'<path fill="#dc2626" d="M6 2.6h8.2L19 7.4V21.4H6z"/><path fill="#fff" d="M8.1 12.4h1.7c.9 0 1.5.5 1.5 1.3s-.6 1.3-1.5 1.3H9.2v2.2H8.1zm1.1 1v1.2h.5c.4 0 .6-.2.6-.6s-.2-.6-.6-.6zM12.4 12.4h2.3v1.1h-1.2v.6h1.1v1h-1.1v1.5h1.3v1.1h-2.4zm3.3 0H18v1.1h-1.2v.7H18v1h-1.2v1.4h-1.1z"/>',
    'Export image…':'<rect fill="#0284c7" x="3" y="5" width="18" height="14" rx="2"/><circle fill="#fde047" cx="8" cy="9.2" r="1.6"/><path fill="#22c55e" d="m3.4 16.2 4.4-4 3.1 2.8 2.2-2 6.5 4.6H3.4z"/>',
    'Exit':'<path fill="#64748b" d="M3.5 4h8v16h-8z"/><path fill="#fff" d="M5.2 6.2h4.6v2.2H5.2z"/><path fill="none" stroke="#ea580c" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M11.2 12h8.2M16.2 8.6 19.6 12l-3.4 3.4"/>'
  };
  const PAGE_SETUP_TAB_ICONS={
    Stock:S(`<rect x="2.5" y="7" width="19" height="11" rx="2" fill="${C.mist}" stroke="${C.grey}"/><rect x="4.5" y="9" width="15" height="7" rx="1" fill="${C.paper}" stroke="${C.green}"/><path d="M4.5 12.5h15" stroke="${C.green}" stroke-width=".8" opacity=".55"/>`),
    Page:S(page(6,2.5,12,19)+`<path d="M9 8h6M9 11.5h6" stroke="${C.blue}" stroke-width="1.1"/>`),
    Layout:S(box(3,3,18,18,C.paper,C.blue,2)+line('M9 3v18M15 3v18M3 9h18M3 15h18',C.blue,1)),
    Shape:S(box(4,6,16,12,C.paper,C.green,5)),
    'Media Handling':S(`<path d="M7 9V3.5h10V9" fill="${C.paper}" stroke="${C.grey}"/>${box(3,9,18,8,C.mist,C.grey,2)}<path d="M7 14h10v7H7z" fill="${C.paper}" stroke="${C.blue}"/><circle cx="17.5" cy="11.5" r="1" fill="${C.green}" stroke="none"/>`),
    'Printing Order':S(box(3,4,18,16,C.paper,C.grey,2)+`<text x="7.5" y="15.5" fill="${C.blue}" font-family="Segoe UI,sans-serif" font-size="8.5" font-weight="700">1</text><text x="12" y="15.5" fill="${C.orange}" font-family="Segoe UI,sans-serif" font-size="8.5" font-weight="700">2</text><text x="16.5" y="15.5" fill="${C.green}" font-family="Segoe UI,sans-serif" font-size="8.5" font-weight="700">3</text>`),
    Templates:S(box(5,4,14,16,C.sky,C.blue,1.5)+box(7,6,14,16,C.paper,C.blue,1.5)+box(9,8,14,16,C.amber,C.orange,1.5)),
    Background:S(picture(3,5,18,14))
  };
  const STOCK_SUB_TAB_ICONS={
    'Predefined Stocks':S(box(2.5,4.5,19,15,C.paper,C.grey,2)+`<path d="M2.5 7.5h19" stroke="${C.green}" stroke-width="1.1"/>`+box(4.5,9.5,4.5,3.2,C.mint,C.green,.7)+box(10,9.5,4.5,3.2,C.sky,C.blue,.7)+box(15.5,9.5,4.5,3.2,C.amber,C.orange,.7)+box(4.5,14.2,4.5,3.2,C.lilac,C.purple,.7)+box(10,14.2,4.5,3.2,C.aqua,C.teal,.7)+box(15.5,14.2,4.5,3.2,C.rose,C.red,.7)),
    'RFID Antenna':S(box(8,9,8,8,C.amber,C.orange,1.2)+`<path d="M12 11.5v3M10.8 12.7h2.4" stroke="${C.orange}" stroke-width="1.1"/>`+`<path d="M4.5 12a7.5 7.5 0 0 1 7.5-7.5M19.5 12a7.5 7.5 0 0 0-7.5-7.5M2.5 12a9.5 9.5 0 0 1 9.5-9.5M21.5 12a9.5 9.5 0 0 0-9.5-9.5" stroke="${C.purple}" stroke-width="1.35" fill="none"/>`+`<circle cx="12" cy="13" r="2.2" fill="${C.lilac}" stroke="${C.purple}" stroke-width="1.1"/><circle cx="12" cy="13" r=".9" fill="${C.purple}"/>`),
    'Magnetic Stripe':S(box(3.5,5.5,17,13,C.paper,C.blue,2)+`<rect x="3.5" y="10" width="17" height="4" fill="${C.ink}"/>`+`<path d="M5.5 11.1h.9v1.8h-.9M7.6 10.8v2.4M9.3 11.3v1.4M11 10.8v2.4M12.7 11.2v1.6M14.4 10.8v2.4M16.1 11.4v1.2M17.8 10.8v2.4" stroke="${C.gold}" stroke-width=".65"/>`+box(6,7,6,1.6,C.sky,C.blue,.4))
  };
  const cleanKey=text=>String(text||'').trim();
  const FORMAT_ICON_ALIASES={'Align text left':'Align left','Center text':'Align horizontal center','Align text right':'Align right'};
  function ribbonTabName(button){return cleanKey(button?.dataset?.ribbonTab||button?.querySelector('.ribbon-tab-label')?.textContent||button?.textContent);}
  function ribbonTabSvg(name){const inner=RIBBON_TAB_INNER[cleanKey(name)];return inner?`<svg class="ribbon-tab-colored" viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`:'';}
  function paintColorIcon(button,svgString,{className='ribbon-color-icon',skipIfColored=true}={}){
    if(!svgString||!button)return false;
    const existing=button.querySelector('svg');
    if(skipIfColored&&existing&&new Set(existing.outerHTML.match(/#[0-9a-f]{3,6}/gi)||[]).size>=3)return false;
    const dataIcon=existing?.dataset?.icon;
    const doc=button.ownerDocument||(typeof document!=='undefined'?document:null);if(!doc)return false;
    const holder=doc.createElement('div');holder.innerHTML=svgString;const next=holder.firstElementChild;
    if(existing?.classList.contains(className)){
      const nextRev=next.getAttribute('data-icon-rev')||'';
      const oldRev=existing.getAttribute('data-icon-rev')||'';
      if(nextRev===oldRev||(!nextRev&&!oldRev))return false;
    }
    if(dataIcon)next.dataset.icon=dataIcon;
    next.classList.add(className);
    if(existing)existing.replaceWith(next);else button.prepend(next);
    return true;
  }
  function apply(host){
    const scope=host||document;
    let n=0;
    for(const button of scope.querySelectorAll('.ribbon-command')){
      const label=cleanKey(button.getAttribute('aria-label')||button.title||'');
      if(paintColorIcon(button,LABEL_ICONS[label]))n++;
    }
    for(const button of scope.querySelectorAll('.text-format-row button[aria-label]')){
      if(button.classList.contains('canvas-home-tool-toggle')||button.closest('.format-align-group'))continue;
      const label=cleanKey(button.getAttribute('aria-label'));
      if(['Bold','Italic','Underline','White text on black','No fill / transparent'].includes(label))continue;
      const svg=LABEL_ICONS[FORMAT_ICON_ALIASES[label]||label];
      if(paintColorIcon(button,svg))n++;
    }
    for(const button of scope.querySelectorAll('#objectTools [data-object-action]')){
      const label=cleanKey(button.getAttribute('aria-label')||button.title||'');
      if(paintColorIcon(button,LABEL_ICONS[label]))n++;
    }
    return n;
  }
  const css='.ribbon-command svg.ribbon-color-icon{stroke:none;overflow:visible}.edbar .ribbon-command svg.ribbon-color-icon{overflow:visible}.ribbon-command:disabled svg.ribbon-color-icon,.ribbon-command.unavailable-tool svg.ribbon-color-icon{filter:grayscale(1);opacity:.45}#objectTools button svg.ribbon-color-icon{display:block;width:22px;height:22px;stroke:none}#objectTools button:disabled svg.ribbon-color-icon{filter:grayscale(1);opacity:.42}.ribbon-file-menu button .fm-icon svg.fm-colored,.ribbon-file-menu button .fm-icon svg.setup-tab-colored{stroke:none;overflow:visible}.ribbon-file-menu button:hover .fm-icon svg.fm-colored,.ribbon-file-menu button:focus-visible .fm-icon svg.fm-colored{filter:none;opacity:1}.text-format-row button svg.ribbon-color-icon{display:block;width:20px;height:20px;stroke:none}#pageSetupDialog .setup-tab-icon svg.setup-tab-colored{display:block;width:15px;height:15px;stroke:none}#pageSetupDialog .setup-stock-tab-icon svg.setup-stock-tab-colored{display:block;width:15px;height:15px;stroke:none}#pageSetupDialog .setup-stock-tabs button:disabled .setup-stock-tab-icon svg.setup-stock-tab-colored{filter:grayscale(1);opacity:.55}';
  const CONTEXT_ICON_ALIASES={'Delete':'Delete object','Insert Symbols':'Symbols','Reset to previous':'Undo','Remove background':'Remove background'};
  function iconForLabel(label){const key=CONTEXT_ICON_ALIASES[cleanKey(label)]||cleanKey(label);return LABEL_ICONS[key]||'';}
  function fileMenuSvg(label){return FILE_MENU_INNER[cleanKey(label)]||'<path fill="#64748b" d="M4 6h16v1.6H4zM4 11.2h16v1.6H4zM4 16.4h16V18H4z"/>';}
  function pageSetupTabSvg(name){return PAGE_SETUP_TAB_ICONS[cleanKey(name)]||'';}
  function stockSubTabSvg(name){return STOCK_SUB_TAB_ICONS[cleanKey(name)]||'';}
  const api={LABEL_ICONS,FILE_MENU_INNER,RIBBON_TAB_INNER,PAGE_SETUP_TAB_ICONS,STOCK_SUB_TAB_ICONS,PALETTE:C,CONTEXT_ICON_ALIASES,FORMAT_ICON_ALIASES,iconForLabel,ribbonTabName,ribbonTabSvg,fileMenuSvg,pageSetupTabSvg,stockSubTabSvg,apply};
  if(typeof document!=='undefined'){
    const style=document.createElement('style');style.textContent=css;document.head.append(style);
    const run=()=>apply(document);
    run();
    // Canvas redraws replace hundreds of SVG nodes while dragging; they never contain ribbon icons, so skip them.
    new MutationObserver(records=>{if(records.some(record=>!record.target.closest?.('#previewFrame')))run();}).observe(document.body||document.documentElement,{childList:true,subtree:true});
    root.RibbonColorIcons=api;
  }
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
