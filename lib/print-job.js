'use strict';
const crypto = require('crypto');
const { calibrateZpl, normalizeCalibration } = require('./print-calibration');
const { buildLabel } = require('./render');
const { printableElement } = require('./zpl');
const ObjectPropertyValues=require('../gui/object-property-values');
const SourceModel=require('../gui/source-model');
const {mergeValues}=require('../gui/source-types');
const {resolve:resolveDataSources}=require('../gui/data-source-engine');
const { normalizeTemplate, fitToPrinterPrintableArea, printerLabelTopDots } = require('../gui/print-geometry');

function integer(value, fallback, min, max, name) {
  const n = value == null || value === '' ? fallback : Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw new Error(`${name} must be a whole number from ${min} to ${max}.`);
  return n;
}
// ~SD (darkness) takes 0 to 30 and ^PR (speed) 1 to 14: anything else would be sent to the printer as a command it cannot read.
function printerLevel(value, min, max, whole, name) {
  if (value === undefined || value === null || value === '') return undefined;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max || (whole && !Number.isInteger(n))) throw new Error(`${name} must be ${whole ? 'a whole number' : 'a number'} from ${min} to ${max}.`);
  return n;
}
const maxCount=Number.MAX_SAFE_INTEGER;
// One logical sequence for preview, output and reservation. Jump directly to a
// page without enumerating earlier records, including within a quantity group.
function printPlan(payload){
  const copies=integer(payload.copies,1,1,maxCount,'Copies');
  const records=Array.isArray(payload.rows)?payload.rows:[payload.data||{}];
  const serialCount=payload.serialization?.enabled?integer(payload.serialization.count,1,1,maxCount,'Serialized labels'):1;
  const items=payload.multiField&&Array.isArray(payload.multiItems)?payload.multiItems:null;
  let units=items?0:serialCount;
  const ends=items?.map(item=>(units+=integer(item.qty,0,0,maxCount,'Quantity')));
  const perRecord=units*copies,total=records.length*perRecord;
  if(!Number.isSafeInteger(total))throw Error('The number of pages exceeds the safe integer range.');
  if(!total)throw Error('There are no selected records to print.');
  return {copies,records,serialCount,items,ends,perRecord,total};
}
function pageData(payload,plan,sourceSerial,range){
  const {copies,records,serialCount,items,ends,perRecord,total}=plan;
  const start=range?.start??0,length=range?.length??total;
  if(!Number.isSafeInteger(start)||start<0||start>=total||!Number.isSafeInteger(length)||length<=0)throw Error('Invalid print page range.');
  if(Math.min(length,total-start)>0xffffffff)throw Error('This job is too large to materialize in a single array. Use the print spool.');
  const dataList=[],dataContexts=[],serial=payload.serialization;
  const stop=start+Math.min(length,total-start);
  for(let page=start;page<stop;page++){
    const recordIndex=Math.floor(page/perRecord),copyIndex=page%copies;
    const unit=Math.floor((page%perRecord)/copies);
    let data=mergeValues(payload.data,records[recordIndex]);
    if(items){
      const item=items[ends.findIndex(end=>unit<end)];
      data=mergeValues(data,{[payload.multiField]:item.value});
    }else if(serial?.enabled&&!sourceSerial){
      const value=Number(serial.start)+unit*Number(serial.step),text=String(serial.start).trim();
      data=mergeValues(data,{[serial.field]:/^0\d+$/.test(text)&&value>=0&&Number.isInteger(value)?String(value).padStart(text.length,'0'):String(value)});
    }
    dataList.push(data);
    dataContexts.push({recordIndex,copyIndex,...(sourceSerial&&!items?{serialIndex:recordIndex*serialCount+unit}:{})});
  }
  return {start,dataList,dataContexts};
}
function preparePrintJob(payload, settings = {}, preparation = {}) {
  printerLevel(payload.darkness, 0, 30, false, 'Darkness'); printerLevel(payload.speed, 1, 14, true, 'Speed');
  printerLevel(payload.template?.darkness, 0, 30, false, 'Darkness'); printerLevel(payload.template?.speed, 1, 14, true, 'Speed');
  if (!payload.template || !Array.isArray(payload.template.elements)) throw new Error('Select or create a label before printing.');
  const connection = payload.connection || {};
  const profileKey=require('./printer-media-profile').connectionKey(connection),profile=settings.printerProfiles?.[profileKey];
  const automatic=profile&&settings.printerMediaModes?.[profileKey]!=='manual';
  const printConnection=automatic?{...connection,resolution_dpi:Math.round(require('./printer-media-profile').trueDotsPerMm(profile.dots_per_mm)*25.4*1000)/1000}:connection;
  const normalized = normalizeTemplate(require('../gui/font-policy').sanitize(payload.template), printConnection);
  const dpi = normalized.dpi || 203;
  // A sticker ruler measures the raw printer geometry: no stored calibration, no photo alignment, no fit.
  const actualSize=payload.template.print_actual_size===true;
  const calibration = actualSize ? normalizeCalibration() : normalizeCalibration(settings.printCalibration);
  let offsetX = Number(payload.offsetX || 0) + calibration.offsetX + require('../gui/print-geometry').printerHorizontalMm(connection, settings), offsetY = Number(payload.offsetY || 0) + calibration.offsetY;
  if (!Number.isFinite(offsetX) || !Number.isFinite(offsetY)) throw new Error('Enter valid print offsets.');
  let labelTop = printerLabelTopDots(connection, dpi, settings);
  if(Math.abs(labelTop)>120)throw Error('Printer feed offset exceeds ±120 steps. Adjust the printer feed setting.');
  const paperHeight=normalized.page?.enabled?normalized.page.height_mm:normalized.height_mm;
  if(Math.abs(offsetY)>=paperHeight)throw Error(`Vertical offset ${offsetY} mm exceeds the ${paperHeight} mm label height. Enter a smaller offset in mm (for example 0.85 for 0.85 mm).`);
  let actualOffsetYmm=offsetY+labelTop*25.4/dpi*(dpi>=600?2:1);
  const fitForJob=source=>{
    let media=require('./measured-media').correctMedia(source.print_media||settings.printerMedia?.[profileKey],connection.printer);
    // The sticker is the paper (Page width), not the design area inside its
    // side margins. A 70 mm page with 2 mm margins has a 66 mm template, but
    // its raster is the whole 70 mm page, so the measured width must be 70 mm
    // or the artwork is squeezed 6% and shifted left.
    const paperWidth=source.page?.enabled&&Number(source.page.width_mm)>0?Number(source.page.width_mm):source.width_mm;
    if(profile&&settings.printerMediaModes?.[profileKey]!=='manual'){
      media=require('./printer-media-profile').profileMedia(profile,media||{width_mm:paperWidth,gap_y_mm:source.stock?.gap_mm||0});
      // The Page Setup paper is what the user measured. A printer that was calibrated on other stock reports another label length
      // (49.0 mm for a 53.1 mm cell): the label is then NOT squeezed into the printer's number; the job states the measured length
      // (^LL) so the printer works with it.
      // Only a paper size the user entered in Page Setup counts (a bare template height may be stale), and a ruler job measures the raw printer.
      const paperHeightMm=source.page?.enabled&&Number(source.page.height_mm)>0?Number(source.page.height_mm):0;
      if(!actualSize&&paperHeightMm>0&&Math.abs(media.height_mm-paperHeightMm)/paperHeightMm>0.02)
        media={...media,printer_label_mm:media.height_mm,height_mm:paperHeightMm,pitch_height_mm:paperHeightMm+(Number(media.gap_y_mm)||0),override_label_length:true};
    }
    if(actualSize&&media)media={...media,fit:'none'};
    const result=normalizeTemplate({...source,print_media:media},printConnection);
    if(automatic)result.media_tracking=profile.tracking==='mark'?'M':'Y';
    return result;
  };
  const template = fitForJob(payload.template);
  // The page of Page Setup is what the user measured, so the artwork is sent 1:1. A printer calibrated on other stock reports another label
  // length (and the stored width is not a printer measurement); squeezing the page into those numbers shrank the whole label (1.3% in height,
  // 1.6 mm at the bottom of a 129 mm page). The job states the measured length (^LL) and width (^PW), and the Print dialog warns when the printer
  // was calibrated for a different length.
  const mediaMode=template.print_mode||'T';
  const modeCapability=require('../gui/page-setup-capabilities').resolveMediaModes(connection,settings.printerProfiles||{})[mediaMode];
  if(modeCapability?.state!=='supported')template.print_mode='T';
  // A remembered photo alignment belongs to what the printer measured; the measured paper stated in Page Setup does not change it.
  const signatureMedia=template.print_media?.override_label_length?{...template.print_media,height_mm:template.print_media.printer_label_mm}:template.print_media;
  const registrationKey=require('../gui/photo-registration').mediaSignature(signatureMedia||{width_mm:template.width_mm,height_mm:template.height_mm},automatic?profile:{});
  const registration=actualSize?null:require('../gui/photo-registration').findRegistration(settings.printRegistrations?.[profileKey],registrationKey);
  if(automatic&&!actualSize&&!registration&&Object.values(settings.printRegistrations?.[profileKey]||{}).some(r=>r.enabled!==false))throw Error('The detected label size has changed. Remember a photo alignment for this stock, or switch to Manual size mode.');
  const alignment=registration?.enabled!==false&&registration?normalizeCalibration(registration):normalizeCalibration();
  // Photo alignment reverses the measured printer-to-sticker mapping. Preview
  // shows expected physical output, so it retains the authored geometry.
  if(registration&&registration.enabled!==false){
    if(template.print_orientation==='inverted'||template.mirror)throw Error('Photo alignment currently requires normal orientation without mirroring.');
    if(alignment.offsetX<0)throw Error('The sticker extends past the printhead origin. Reposition the media before applying photo alignment.');
    // A refinement from an actual printed design keeps its observed feed
    // setting fixed. Apply its residual shift in native raster coordinates.
    const feed=registration.label_top_dots;
    if(feed!=null&&(!Number.isInteger(feed)||Math.abs(feed)>120))throw Error('Invalid saved alignment label-top setting.');
    labelTop+=feed!=null?feed:Math.round(alignment.offsetY*dpi/25.4/(dpi>=600?2:1));
    if(Math.abs(labelTop)>120)throw Error('Photo alignment exceeds the printer label-top range.');
    const registeredHeight=Number(template.print_media?.height_mm||template.height_mm);
    if(registeredHeight*alignment.scaleY/100>registeredHeight+.05)throw Error('Photo alignment would exceed the calibrated feed length. Recalibrate the printer before using this photo.');
  }
  const wireCalibration={...calibration,scaleX:calibration.scaleX*alignment.scaleX/100,scaleY:calibration.scaleY*alignment.scaleY/100};
  const plan=printPlan(payload),{copies,records,serialCount,total}=plan;
  const serial=payload.serialization;
  const sourceSerial=serial?.enabled&&!serial.field&&require('../gui/data-source-engine').hasSerialization(ObjectPropertyValues.withConditionSources(template,payload.enabledIndices));
  if(serial?.enabled&&!sourceSerial&&(!serial.field||!Number.isFinite(Number(serial.start))||!Number.isFinite(Number(serial.step))))throw Error('Select a serial field and enter a valid start and increment.');
  const {start,dataList,dataContexts}=pageData(payload,plan,sourceSerial,preparation.range);
  const timestamp=Number(payload.now??Date.now());
  if(!Number.isFinite(timestamp))throw new Error('Print job time must be a valid timestamp.');
  if(preparation.planOnly)return {template,dataList,dataContexts,timestamp,copies,records:records.length,start,total,serialTotal:sourceSerial&&!plan.items?records.length*serialCount:total};
  if(preparation.resolved)dataList.splice(0,dataList.length,...preparation.resolved);
  else dataList.forEach((data,index)=>{dataList[index]=resolveDataSources(template,data,{mode:'print',enabledIndices:payload.enabledIndices,index:start+index,serialIndex:dataContexts[index].serialIndex,...(template.dataSourceSchemaVersion===1?{...dataContexts[index],legacyRecordIndex:start+index}:{}),total,copies,now:timestamp,printer:connection.printer||connection.host||'',file:payload.file||'',globals:settings.dataSourceGlobals,preparedSources:payload.sourceInputs,preparedTransforms:payload.sourceTransformInputs,libraries:settings.dataSourceLibraries,...payload.sourceSnapshots?.[index]});});
  // A full-page picture takes Horizontal by moving its own dots (below), so ^LS stays at 0 for it.
  const fullGraphic=Array.isArray(payload.recordTemplates)||template.elements.length===1&&template.elements[0].type==='image'&&template.elements[0].bitmap_hex;
  const horizontalDots=Math.round(offsetX*alignment.scaleX/100*dpi/25.4);
  const preflight=[];
  const inspect=require('./zebra-preflight').inspectRecord;
  if(!payload.recordTemplates){
    for(let i=0;i<dataList.length;i++){
      const warnings=inspect(template,dataList[i],{record:dataContexts[i].recordIndex+1,enabledIndices:payload.enabledIndices,
        offsetX,offsetY:actualOffsetYmm,scaleX:calibration.scaleX,scaleY:calibration.scaleY});
      for(const warning of warnings){
        if(preflight.length<8&&!preflight.includes(warning))preflight.push(warning);
      }
    }
  }
  const opts = { backfeed:start===0&&profile?.capabilities?.backfeed!==false&&connection.capabilities?.backfeed!==false,enabledIndices: payload.enabledIndices, darkness: payload.darkness, speed: payload.speed,
    preserveRasterEdges: !!(fullGraphic && registration && registration.enabled !== false),
    labelTopDots: labelTop, labelShiftDots: fullGraphic?0:horizontalDots, optimizeCopies: payload.performance?.variableData !== false };
  const signature=data=>JSON.stringify(Object.keys(data).sort().map(k=>[k,data[k]]));
  if (Array.isArray(payload.recordTemplates)) {
    // Rasterization already applied the design selection. The picture starts at 0,
    // followed only by selected RFID encoders, irrespective of their original indices.
    if(payload.recordTemplates.every(({template:t})=>t?.elements?.[0]?.type==='image'&&t.elements.slice(1).every(e=>e.type==='rfid')))delete opts.enabledIndices;
    const graphics = new Map(payload.recordTemplates.map(item => [signature(item.data), fitForJob(item.template)]));
    opts.templateForData=data=>{const graphic=graphics.get(signature(data));if(!graphic)throw Error('Print image does not match the current record. Prepare the print preview again.');return graphic;};
  }
  // A label with a border is drawn as one picture, for which every 2D code is encoded (object-raster.js), and one that this record does not print has no data.
  const hiddenCode=(e,i,data)=>['qrcode','datamatrix'].includes(e.type)&&(e.print_when||e.preprinted)&&(Array.isArray(opts.enabledIndices)?opts.enabledIndices.includes(i):e.enabled!==false)&&!ObjectPropertyValues.shouldPrintObject(e,{mode:'print',values:data});
  if(!opts.templateForData&&template.elements.some(e=>['qrcode','datamatrix'].includes(e.type)&&(e.print_when||e.preprinted)))opts.templateForData=data=>({...template,elements:template.elements.map((e,i)=>hiddenCode(e,i,data)?{type:'text',text:'',print_when:{mode:'never'}}:e)});
  const rasterShift=registration?.enabled!==false&&registration?Number(registration.raster_offset_y_mm||0):0;
  if(!Number.isFinite(rasterShift)||rasterShift<0)throw Error('Invalid saved alignment raster offset.');
  let zpl = preparation.previewOnly ? null : calibrateZpl(buildLabel(template, dataList, opts), wireCalibration, Math.round((offsetY*alignment.scaleY/100+rasterShift)*dpi/25.4)+0,Math.round(alignment.offsetX*dpi/25.4),opts.preserveRasterEdges?Math.round(template.width_mm*dpi/25.4):0);
  // Validate before shifting. Clipped pixels are impossible to detect afterwards.
  if(zpl&&registration&&registration.enabled!==false&&fullGraphic)require('./print-calibration').validateRegisteredRaster(zpl,registration,{dotsPerMm:dpi/25.4,labelTopMm:labelTop*25.4/dpi*(dpi>=600?2:1),shiftXMm:horizontalDots*25.4/dpi,widthMm:Number(template.print_media?.width_mm||template.width_mm),heightMm:Number(template.print_media?.height_mm||template.height_mm)});
  if(zpl&&fullGraphic&&horizontalDots)zpl=require('./print-calibration').shiftGraphicX(zpl,horizontalDots);
  // Negative ZPL field origins are invalid; firmware can reuse/default an
  // origin and stack unrelated objects. Never send a silently corrupt layout.
  // Clamp such origins to 0 (the printable edge) so the label still prints
  // instead of failing; ZPL cannot express a position left of/above the paper.
  const zplText = zpl?.toString('ascii') || '';
  if (/\^(?:FO|FT)(?:-\d+,|\d+,-\d+)/.test(zplText)) {
    zpl = Buffer.from(zplText.replace(/\^(FO|FT)(-?\d+),(-?\d+)/g, (_, cmd, x, y) => `^${cmd}${Math.max(0, Number(x))},${Math.max(0, Number(y))}`), 'ascii');
  }
  const previewTemplates = [];
  const previewIndexes = [], seen = new Map();
  for (const data of dataList) {
    const sig=signature(data);let index=seen.get(sig);
    if(index==null){const t=opts.templateForData?opts.templateForData(data):template;const preview={...t,elements:t.elements.map((e,i)=>e.enabled===false||Array.isArray(opts.enabledIndices)&&!opts.enabledIndices.includes(i)?e:!ObjectPropertyValues.shouldPrintObject(e,{mode:'print',values:data})?{...e,enabled:false}:printableElement(e,t,data,0,0))};index=previewTemplates.length;previewTemplates.push(preview);seen.set(sig,index);}
    previewIndexes.push(index);
  }
  return { preflight, calibration, registration:registration&&registration.enabled!==false?registration:null, registrationKey, template, dataList, previewTemplates, previewIndexes, zpl, totalPages:total, pageStart:start, count: dataList.length, labels: dataList.length * (template.page?.enabled ? template.page.rows * template.page.columns : 1), offsetX, offsetY:actualOffsetYmm };
}

// Downloads belong to ZebraBar's ZB namespace in volatile printer RAM.
// Preview/file export always retain inline graphics and complete formats.
function cachePrintJob(zpl, known = new Map(), options = {}) {
  const downloads = new Map(), used = new Map();
  const nameFor = (body, ext) => 'R:ZB' + crypto.createHash('sha256').update(body).digest('hex').slice(0, 6).toUpperCase() + '.' + ext;
  let text = zpl.toString('ascii');
  if (options.graphics || options.staticGraphics) {
    text = text.replace(/\^GFA,(\d+),(\d+),(\d+),([0-9A-F]+)\^FS/g, (match,total,usedBytes,stride,hex) => {
      const name=nameFor(stride+':'+hex,'GRF');
      const entry={name,type:'Graphic',bytes:Number(total),download:`~DG${name},${total},${stride},${hex}\n`};
      used.set(name,entry);if(!options.graphics||!known.has(name))downloads.set(name,entry);
      return `^XG${name},1,1^FS`;
    });
  }
  if (options.templates || options.staticObjects) {
    text=text.replace(/\^XA\s*([\s\S]*?)\^XZ/g,(match,body)=>{
      const quantity=(body.match(/\^PQ[^\r\n]+/)||['^PQ1'])[0];
      const format=body.replace(/\^PQ[^\r\n]+/g,'');
      const name=nameFor(format,'ZPL');const entry={name,type:'Format',bytes:Buffer.byteLength(format),download:`^XA\n^DF${name}^FS\n${format}\n^XZ\n`};
      used.set(name,entry);if(!options.templates||!known.has(name))downloads.set(name,entry);
      return `^XA\n^XF${name}^FS\n${quantity}\n^XZ`;
    });
  }
  const transient=[...used.values()].filter(e=>e.type==='Graphic'?!options.graphics:!options.templates);
  const cleanup=transient.length?`\n^XA${transient.map(e=>`^ID${e.name}^FS`).join('')}^XZ`:'';
  return { zpl:Buffer.from([...downloads.values()].map(e=>e.download).join('')+text+cleanup,'ascii'),entries:[...used.values()].filter(e=>e.type==='Graphic'?options.graphics:options.templates) };
}
async function preparePrintJobAsync(payload,settings={},options={}){
  // With recordTemplates the pictures of the records are already drawn and belong to the data of this template.
  if(!Array.isArray(payload.recordTemplates)&&SourceModel.needsSources(payload.template))payload={...payload,template:SourceModel.migrate(payload.template)};
  if(payload.template?.dataSourceSchemaVersion!==1)return preparePrintJob(payload,settings,{previewOnly:options.previewOnly===true,range:options.range});
  const plan=preparePrintJob(payload,settings,{planOnly:true,range:options.range}),fileCache=options.fileCache||new Map(),configs=require('./source-serialization').serialConfigs(ObjectPropertyValues.withConditionSources(plan.template,payload.enabledIndices),{total:plan.serialTotal,records:plan.records,copies:plan.copies}),documentId=plan.template.sourceDocumentId||payload.file||plan.template.name;
  let serialValues=options.serialValues||{},serialPositions=options.serialPositions||{},reservation;
  const sourceContext=index=>({mode:'print',enabledIndices:payload.enabledIndices,inputs:plan.dataList[index],index:plan.start+index,...plan.dataContexts[index],legacyRecordIndex:plan.start+index,copies:plan.copies,total:plan.total,now:plan.timestamp,printer:payload.connection?.printer||payload.connection?.host||'',file:payload.file||'',globals:settings.dataSourceGlobals,libraries:settings.dataSourceLibraries,pctFields:payload.pctFields,...(Array.isArray(payload.rows)?{totalRecords:plan.records}:{})});
  if(configs.some(config=>config.start==null)){
    const initial=await require('./source-adapters').collectInputs(plan.template,sourceContext(0),{fileCache,printers:options.printers});
    for(const config of configs)if(config.start==null){if(initial.serializationStarts[config.id]==null)throw Error(initial.sourceErrors[config.id]||'Unable to determine the initial serialization value');config.start=initial.serializationStarts[config.id];}
  }
  if(options.serialStore&&configs.length){const state=await options.serialStore.peekState(documentId,configs);serialValues=state.values;serialPositions=state.positions;}
  async function compile(){const sourceSnapshots=[];
    for(let index=0;index<plan.dataList.length;index++)sourceSnapshots.push(await require('./source-adapters').collectInputs(plan.template,sourceContext(index),{...options,fileCache,serialValues,serialPositions}));
    return preparePrintJob({...payload,now:plan.timestamp,sourceSnapshots},settings,{previewOnly:options.previewOnly===true,range:options.range});
  }
  let job=await compile();
  if(options.reserve&&options.serialStore&&configs.length){
    reservation=await options.serialStore.reserve(documentId,options.jobId||crypto.randomUUID(),configs);
    if(reservation.status!=='reserved')throw Error('This serialized print job has already been completed: '+reservation.jobId);
    if(JSON.stringify(reservation.values)!==JSON.stringify(serialValues)||JSON.stringify(reservation.positions)!==JSON.stringify(serialPositions)){serialValues=reservation.values;serialPositions=reservation.positions;try{job=await compile();}catch(error){await options.serialStore.markFailed(reservation.jobId,{definitelyNotSent:true});throw error;}}
    job.serialReservation=reservation;
  }
  return job;
}
module.exports={printPlan,preparePrintJob,preparePrintJobAsync,cachePrintJob};
