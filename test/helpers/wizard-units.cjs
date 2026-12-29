'use strict';
// A bare BrowserWindow does not load the renderer's global measurement helpers.
module.exports = async win => win.webContents.executeJavaScript(`
  window.measureUnit=()=>window.settings?.unit || 'in';
  window.setMeasurementUnit=unit=>{
    window.settings.unit=unit;
    document.dispatchEvent(new CustomEvent('measurement-unit-changed',{detail:{unit}}));
  };
  window.mmPerUnit=(unit,dpi)=>({mm:1,cm:10,in:25.4,mil:0.0254,pt:25.4/72,dots:25.4/(dpi||203)})[unit||measureUnit()];
  window.mmToUnit=(v,u,dpi)=>Number(v)/mmPerUnit(u,dpi);
  window.unitToMm=(v,u,dpi)=>Number(v)*mmPerUnit(u,dpi);
  window.zebra.listPrinters ??= async()=>['Zebra ZT411 (600 dpi)'];
  void 0;
`);
