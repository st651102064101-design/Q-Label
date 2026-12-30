const test=require('node:test'),assert=require('node:assert/strict');
const {preparePrintJob}=require('../lib/print-job');
test('recordTemplates preflight uses authored barcodes and record values',()=>{
 const t={width_mm:100,height_mm:50,dpi:254,elements:[{type:'barcode128',label:'Lot',text:'{{id}}',module_width:2,x_mm:0,y_mm:4,bar_height_mm:5,show_text:false}]};
 const rows=[{id:'A'},{id:'B'}], image={...t,elements:[{type:'image',x_mm:0,y_mm:0,width_mm:100,height_mm:50,bitmap_width:8,bitmap_height:1,bitmap_hex:'00'}]};
 const result=preparePrintJob({template:t,rows,recordTemplates:rows.map(data=>({data,template:image}))});
 assert.match(result.preflight.join('\n'),/Record 1.*Lot.*quiet zone/);
 assert.match(result.preflight.join('\n'),/Record 2.*Lot.*quiet zone/);
});
