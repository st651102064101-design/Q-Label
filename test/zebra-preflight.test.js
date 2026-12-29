'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {preparePrintJob}=require('../lib/print-job');
const {buildZpl}=require('../lib/zpl');
const {inspectRecord}=require('../lib/zebra-preflight');
const label={width_mm:100,height_mm:50,dpi:254,elements:[]};
const code={type:'barcode128',label:'Lot',text:'AB',module_width:2,x_mm:2,y_mm:3,bar_height_mm:5,show_text:false};
function issues(element,others=[],props={}) {
  return inspectRecord({...label,...props,elements:[element,...others]}, {}, {record:2});
}
test('quiet zones detect intrusions, not touching edges, for Code128, EAN and QR',()=>{
  assert.deepEqual(issues(code),[]);
  assert.match(issues({...code,x_mm:1.9})[0],/Record 2.*Lot.*quiet zone/i);
  const other={type:'box',label:'Frame',width_mm:1,height_mm:1,x_mm:1,y_mm:5};
  assert.match(issues(code,[other])[0],/Frame/);
  assert.deepEqual(issues(code,[{...other,enabled:false}]),[]);
  const ean={...code,type:'ean13',text:'4006381333931',x_mm:2.2};
  assert.deepEqual(issues(ean,[],{width_mm:22.6}),[]);
  assert.match(issues(ean,[],{width_mm:22.5})[0],/quiet zone/);
  const qr={...code,type:'qrcode',width_mm:21,y_mm:4,x_mm:4};
  assert.deepEqual(issues(qr),[]);
  assert.match(issues({...qr,y_mm:3.9})[0],/quiet zone/);
});
test('snap rounds print copy origins at each resolution and preserves source',()=>{
  for(const dpi of [203,300,600]){
    const template={...label,dpi,snap_printer_dots:true,elements:[{...code,x_mm:3.14}]};
    const job=preparePrintJob({template});
    const dots=Math.round(3.14*dpi/25.4);
    assert.ok(Math.abs(job.previewTemplates[0].elements[0].x_mm-dots*25.4/dpi)<1e-8);
    assert.match(job.zpl.toString(),new RegExp('\\^FO'+dots+','));
    assert.equal(template.elements[0].x_mm,3.14);
    assert.equal(preparePrintJob({template:{...template,snap_printer_dots:false}}).template.elements[0].x_mm,3.14);
  }
});
test('record errors include name and record, respect print selection and page offsets',()=>{
  const template={...label,elements:[{...code,type:'ean13',text:'{{id}}'}]};
  const payload={template,rows:[{id:'4006381333931'},{id:'xyz'}]};
  assert.throws(()=>preparePrintJob(payload,{}, {previewOnly:true,range:{start:1,length:1}}),/Record 2.*Lot.*EAN/);
  assert.doesNotThrow(()=>preparePrintJob({...payload,enabledIndices:[]}));
  assert.throws(()=>issues({...code,module_width:0}),/Record 2.*Lot.*module/);
  assert.match(preparePrintJob({template:{...label,elements:[{...code,text:'{{id}}'}]},rows:[{id:'A'},{id:'B'.repeat(80)}]}).preflight[0],/Record 2.*Lot.*printable/);
});
test('thermal method respects default and rejects injected command text',()=>{
  const zpl=method=>buildZpl({...label,thermal_method:method},[{}]).toString();
  assert.doesNotMatch(zpl(undefined),/\^MT/);
  for(const m of ['D','T'])assert.ok(zpl(m).includes('^MT'+m+'\n'));
  assert.throws(()=>zpl('D^XZ'),/thermal/i);
});
test('single backfeed for tear-off, none for unsupported and accessory modes',()=>{
  for(const mode of ['T','C','P','R']){
    const z=buildZpl({...label,print_mode:mode},[{},{}],{copiesPerLabel:2}).toString();
    assert.equal(z.split('~JSB').length-1,mode==='T'?1:0);
  }
  assert.doesNotMatch(buildZpl({...label,capabilities:{backfeed:false}},[{}]).toString(),/~JSB/);
});
test('printable sides include rotated geometry and offsets at one dot',()=>{
  const template={...label,print_media:{inset_left_mm:1,inset_right_mm:1,inset_top_mm:1,inset_bottom_mm:1},elements:[{type:'box',label:'Frame',x_mm:26,y_mm:-24,width_mm:48,height_mm:98,rotation_deg:90}]};
  assert.deepEqual(inspectRecord(template,{}),[]);
  for(const key of ['offsetX','offsetY'])for(const sign of [-1,1]){
    assert.match(inspectRecord(template,{},{[key]:sign*.1})[0],/Frame.*printable/);
  }
});
test('an overflow on record 257 can cancel the whole spool before any dispatch',async()=>{
  const rows=Array.from({length:257},(_,i)=>({id:i===256?'B'.repeat(80):'A'}));
  const template={...label,elements:[{...code,text:'{{id}}'}]};
  let dispatched=false,issues;
  const result=await require('../lib/print-spool').spool({template,rows,reportProgress:true},{
    settings:{},
    render:async part=>{
      if(!part.sending)return {ok:true};
      issues=part.preflight;
      return {ok:false,canceled:true};
    },
    send:async()=>{dispatched=true;}
  });
  assert.equal(result.canceled,true);
  assert.equal(dispatched,false);
  assert.match(issues[0],/Record 257.*Lot.*printable/);
});
test('disabled and unbounded text do not trigger guessed text frame warnings',()=>{
  assert.deepEqual(issues(code,[{type:'text',text:'Text',x_mm:0,y_mm:4,width_mm:1,height_mm:4}]),[]);
  assert.deepEqual(issues({...code,enabled:false,x_mm:0}),[]);
});
test('disabled backfeed capability on a manual printer profile suppresses ~JSB',()=>{
  const payload={template:label,connection:{type:'printer',printer:'sim'}};
  const settings={printerProfiles:{sim:{capabilities:{backfeed:false}}},printerMediaModes:{sim:'manual'}};
  assert.doesNotMatch(preparePrintJob(payload,settings).zpl.toString(),/~JSB/);
});
