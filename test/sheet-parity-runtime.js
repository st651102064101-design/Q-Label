'use strict';
// Electron runtime check (run: `npx electron test/sheet-parity-runtime.js`).
// One row and one column means the label is the whole sheet. The editor, the Print Preview / PDF pages and the printed
// graphic must then show the same label: same size, same position and the same artwork edges, even when the file was
// saved with a template that is smaller than its paper (it used to print in the top-left corner only).
const { app, ipcMain } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');

app.setPath('appData', fs.mkdtempSync(path.join(os.tmpdir(), 'qlabel-sheet-parity-')));
const timer = setTimeout(() => { console.error('Sheet parity runtime timed out'); app.exit(1); }, 150000);
let pdf = null;

// The legacy file: 33.3 x 22.7 mm template on a 75 x 53 mm sheet (one row, one column), artwork drawn to fill the old template.
const legacy = (page = {}) => ({
  name: 'sheet-parity', width_mm: 33.3, height_mm: 22.7, dpi: 203, margin_mm: { left: 0, right: 0, top: 0, bottom: 0 },
  page: { enabled: true, manual_template: true, manual_gap: true, width_mm: 75, height_mm: 53, rows: 1, columns: 1, left_mm: 0, right_mm: 0, top_mm: 0, bottom_mm: 0, gap_x_mm: 0, gap_y_mm: 0, ...page },
  elements: [
    { type: 'box', x_mm: 2, y_mm: 1, width_mm: 29, height_mm: 20, thickness_mm: 1 },
    { type: 'text', x_mm: 6, y_mm: 8, text: 'Fill', font_family: 'Arial', font_size_pt: 12, text_box_width_mm: 20, text_box_height_mm: 6 },
  ],
});

async function measure(win, template) {
  const json = JSON.stringify(template);
  return win.webContents.executeJavaScript(`(async()=>{
    const wait=ms=>new Promise(r=>setTimeout(r,ms));
    while(appInitializing)await wait(30);
    hideProjectHome();autoSaveEnabled=false;
    window.__legacy=${json};
    openEditor(JSON.parse(JSON.stringify(window.__legacy)),{markEncodedDirty:false});
    await wait(500);
    const sheet=liveOverlay().viewBox.baseVal;
    const box=editing.elements[0];
    return {editing:{w:editing.width_mm,h:editing.height_mm,box:{x:box.x_mm,y:box.y_mm,w:box.width_mm,h:box.height_mm,t:box.thickness_mm},text:editing.elements[1].font_size_pt},
      editor:{w:sheet.width,h:sheet.height}};
  })()`);
}

async function rasterInk(win) {
  // Bounding box of the box outline in the printed bitmap, in mm from the paper origin.
  return win.webContents.executeJavaScript(`(async()=>{
    const template=JSON.parse(JSON.stringify(editing));
    const printed=await window.rasterizePrintGraphic(template,{...(template.values||{})},{text:'graphic',box:'graphic',barcode:'graphic',line:'graphic'},template.elements.map((_,i)=>i));
    const image=printed.elements.find(e=>e.type==='image');
    const stride=Math.ceil(image.bitmap_width/8);let minX=1e9,minY=1e9,maxX=-1,maxY=-1;
    for(let y=0;y<image.bitmap_height;y++)for(let bx=0;bx<stride;bx++){const byte=parseInt(image.bitmap_hex.slice((y*stride+bx)*2,(y*stride+bx)*2+2),16);if(!byte)continue;for(let bit=0;bit<8;bit++){const x=bx*8+bit;if(x<image.bitmap_width&&(byte&(128>>bit))){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}}}
    const mmX=image.width_mm/image.bitmap_width,mmY=image.height_mm/image.bitmap_height;
    return {image:{x:image.x_mm,y:image.y_mm,w:image.width_mm,h:image.height_mm},ink:{left:minX*mmX,top:minY*mmY,right:(maxX+1)*mmX,bottom:(maxY+1)*mmY}};
  })()`);
}

async function exportedPage(win) {
  pdf = null;
  await win.webContents.executeJavaScript(`(async()=>{await window.openPrintDialog();setTimeout(()=>document.getElementById('pdPdf').click(),50);return true;})()`);
  for (let i = 0; i < 400 && !pdf; i++) await new Promise(r => setTimeout(r, 50));
  assert.ok(pdf, 'PDF export produced pages');
  await win.webContents.executeJavaScript(`(()=>{document.getElementById('pdX')?.click();return true;})()`);
  const page = await win.webContents.executeJavaScript(`(()=>{
    const host=document.createElement('div');host.style.cssText='position:fixed;left:-5000px;top:0;width:800px;height:600px';host.innerHTML=${JSON.stringify(pdf.svgPages[0])};document.body.append(host);
    const outer=host.querySelector('svg'),inner=outer.querySelector('svg');
    const clip=inner.querySelector('clipPath rect');
    const out={outer:outer.getAttribute('viewBox'),inner:inner.getAttribute('viewBox'),innerSize:[inner.getAttribute('width'),inner.getAttribute('height')],clip:clip?{x:+clip.getAttribute('x'),y:+clip.getAttribute('y'),w:+clip.getAttribute('width'),h:+clip.getAttribute('height')}:null};
    host.remove();return out;
  })()`);
  return { page, size: { w: pdf.width_mm, h: pdf.height_mm } };
}

app.on('browser-window-created', (_e, win) => {
  win.webContents.setBackgroundThrottling(false);
  win.webContents.once('did-finish-load', async () => {
    try {
      ipcMain.removeHandler('save-pdf');
      ipcMain.handle('save-pdf', (_event, payload) => { pdf = payload; return { path: 'captured.pdf' }; });
      win.setSize(1400, 900);

      // 1. A file saved with a small template on a bigger sheet is repaired when it is opened.
      const opened = await measure(win, legacy());
      assert.ok(Math.abs(opened.editing.w - 75) < 0.01 && Math.abs(opened.editing.h - 53) < 0.01, 'template fills the sheet: ' + JSON.stringify(opened.editing));
      assert.ok(Math.abs(opened.editor.w - 75) < 0.01 && Math.abs(opened.editor.h - 53) < 0.01, 'editor sheet is the paper: ' + JSON.stringify(opened.editor));
      const sx = 75 / 33.3, sy = 53 / 22.7;
      assert.ok(Math.abs(opened.editing.box.x - 2 * sx) < 0.01 && Math.abs(opened.editing.box.w - 29 * sx) < 0.01, 'artwork scaled with the label (x)');
      assert.ok(Math.abs(opened.editing.box.y - 1 * sy) < 0.01 && Math.abs(opened.editing.box.h - 20 * sy) < 0.01, 'artwork scaled with the label (y)');
      assert.ok(Math.abs(opened.editing.text - 12 * Math.min(sx, sy)) < 0.01, 'text scaled uniformly');

      // 2. Print Preview / PDF page: the sheet is the paper and nothing is clipped inside it.
      const exported = await exportedPage(win);
      assert.ok(Math.abs(exported.size.w - 75) < 0.01 && Math.abs(exported.size.h - 53) < 0.01, 'PDF page size is the paper: ' + JSON.stringify(exported.size));
      assert.equal(exported.page.outer, '0 0 75 53');
      assert.equal(exported.page.inner, '0 0 75 53');
      assert.ok(Math.abs(exported.page.clip.w - 75) < 0.01 && Math.abs(exported.page.clip.h - 53) < 0.01, 'label clip is the whole paper: ' + JSON.stringify(exported.page.clip));

      // 3. Printed graphic: the artwork edges sit where the editor shows them.
      const printed = await rasterInk(win);
      assert.ok(Math.abs(printed.image.w - 75) < 0.01 && Math.abs(printed.image.h - 53) < 0.01 && Math.abs(printed.image.x) < 0.01 && Math.abs(printed.image.y) < 0.01, 'graphic covers the paper: ' + JSON.stringify(printed.image));
      // The box outline is drawn centred on its edge, so the ink extends half the line width beyond x / y / x+w / y+h.
      const box = opened.editing.box, tol = 0.35, half = box.t / 2;
      assert.ok(Math.abs(printed.ink.left - (box.x - half)) < tol, `left edge ${printed.ink.left} vs ${box.x - half}`);
      assert.ok(Math.abs(printed.ink.top - (box.y - half)) < tol, `top edge ${printed.ink.top} vs ${box.y - half}`);
      assert.ok(Math.abs(printed.ink.right - (box.x + box.w + half)) < tol, `right edge ${printed.ink.right} vs ${box.x + box.w + half}`);
      assert.ok(Math.abs(printed.ink.bottom - (box.y + box.h + half)) < tol, `bottom edge ${printed.ink.bottom} vs ${box.y + box.h + half}`);

      // 4. Page margins: the label is the paper inside the margins and every view offsets it the same way.
      const margins = await measure(win, legacy({ left_mm: 1.27, right_mm: 1.27, top_mm: 2, bottom_mm: 2 }));
      assert.ok(Math.abs(margins.editing.w - (75 - 2.54)) < 0.01 && Math.abs(margins.editing.h - 49) < 0.01, 'label is the paper inside the margins: ' + JSON.stringify(margins.editing));
      const marginExport = await exportedPage(win);
      assert.equal(marginExport.page.inner, '-1.27 -2 75 53', 'sheet window starts at the margins');
      const marginPrinted = await rasterInk(win);
      const mb = margins.editing.box;
      assert.ok(Math.abs(marginPrinted.ink.left - (1.27 + mb.x - mb.t / 2)) < tol && Math.abs(marginPrinted.ink.top - (2 + mb.y - mb.t / 2)) < tol, 'printed artwork starts at margin + x/y: ' + JSON.stringify(marginPrinted.ink));

      console.log('Sheet parity runtime: PASS');
      clearTimeout(timer); app.exit(0);
    } catch (error) {
      console.error(error.stack || error); clearTimeout(timer); app.exit(1);
    }
  });
});
require('../gui/main');
