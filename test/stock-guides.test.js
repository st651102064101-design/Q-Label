'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const guides=require('../gui/stock-guides');
test('antenna catalogue ships only independently authored Q-Label schematic',()=>{
 const fs=require('node:fs'),path=require('node:path');
 assert.equal(guides.catalog.length,1);const item=guides.catalog[0];assert.equal(item.guide_only,true);assert.equal(item.id,'generic');assert.equal(item.source_path,undefined);
 const bytes=fs.readFileSync(path.join(__dirname,'../gui',item.src),'utf8');assert.match(bytes,/<svg/);assert.match(bytes,/Q-Label/);assert.doesNotMatch(bytes,/Seagull|BarTender/i);
 assert.deepEqual(JSON.parse(fs.readFileSync(path.join(__dirname,'../gui/assets/rfid/catalog.json'),'utf8')),guides.catalog);
 assert.equal(fs.readdirSync(path.join(__dirname,'../gui/assets/rfid')).filter(x=>/\.png$/i.test(x)).length,0);
});
test('legacy antenna selection falls back to generic guide without losing settings',()=>{
 const stock={rfid_antenna:{enabled:true,image_id:'ad-210',method:'manual',width_mm:20,height_mm:10}};const before=JSON.stringify(stock);
 assert.match(guides.render({stock},100,60),/qlabel-guide\.svg/);assert.equal(JSON.stringify(stock),before);
});
test('nine anchors and independent origin offsets position antenna without mutating settings',()=>{
 for(const [anchor,ax,ay] of [['top-left',0,0],['top-center',.5,0],['top-right',1,0],['center-left',0,.5],['center',.5,.5],['center-right',1,.5],['bottom-left',0,1],['bottom-center',.5,1],['bottom-right',1,1]]){
  const s={method:'manual',width_mm:20,height_mm:10,anchor,origin_x:'right',origin_y:'bottom',x_mm:-2,y_mm:-3};const before=JSON.stringify(s),b=guides.antennaBox(s,100,60);
  assert.equal(b.x,98-20*ax);assert.equal(b.y,57-10*ay);assert.equal(JSON.stringify(s),before);
 }
 const fit=guides.antennaBox({method:'fit',angle:90},100,60);assert.equal(fit.width,100);assert.equal(fit.height,60);
});
test('RFID guides hide, rotate, mirror-independent artwork and reject unsafe custom images',()=>{
 assert.equal(guides.render({stock:{}},100,60), '');
 const stock={rfid_antenna:{enabled:true,image_id:'generic',method:'manual',width_mm:20,height_mm:10,angle:90}};
 assert.match(guides.render({stock},100,60),/data-rfid-antenna/);assert.match(guides.render({stock},100,60),/rotate\(90/);
 assert.throws(()=>guides.addImage([], {name:'bad',src:'javascript:alert(1)',width_mm:10,height_mm:10}),/image/i);
 const added=guides.addImage([],{name:'Custom',src:'data:image/png;base64,aGVsbG8=',width_mm:10,height_mm:4});assert.equal(added.length,1);assert.equal(guides.removeImage(added,added[0].id).length,0);
 assert.throws(()=>guides.removeImage(guides.catalog,'generic'),/built-in/i);
});
test('magnetic guides respect side, edge, offset, thickness and print-preview inclusion',()=>{
 const t={stock:{magnetic_stripe:{display:'front',color:'#112233',edge:'right',offset_mm:2,thickness_mm:8,show_print_preview:false}}};
 assert.match(guides.render(t,100,60),/x="90"/);assert.match(guides.render(t,100,60),/#112233/);
 assert.equal(guides.render(t,100,60,{context:'print-preview'}),'');
 t.stock.magnetic_stripe.show_print_preview=true;assert.match(guides.render(t,100,60,{context:'print-preview'}),/data-magnetic-stripe/);
 assert.equal(guides.render(t,100,60,{side:'back'}),'');t.stock.magnetic_stripe.display='none';assert.equal(guides.render(t,100,60),'');
});
test('sheet print-preview guides repeat in real margin and gap positions without encoding or artwork',()=>{
 const t={width_mm:40,height_mm:30,elements:[],stock:{magnetic_stripe:{display:'front',edge:'top',thickness_mm:4,show_print_preview:true}},page:{enabled:true,rows:2,columns:2,left_mm:3,top_mm:5,gap_x_mm:2,gap_y_mm:1}};
 const markup=guides.printPreview(t);assert.equal((markup.match(/data-magnetic-stripe/g)||[]).length,4);assert.match(markup,/x="45" y="36"/);assert.doesNotMatch(markup,/data-rfid-antenna/);
 const clone=JSON.stringify(t);guides.printPreview(t);assert.equal(JSON.stringify(t),clone);t.stock.magnetic_stripe.show_print_preview=false;assert.equal(guides.printPreview(t),'');
});
test('stock guide metadata never becomes physical label ink or encoder commands',()=>{
 const {buildZpl}=require('../lib/zpl'),base={width_mm:40,height_mm:30,dpi:203,elements:[]};
 const decorated={...base,stock:{rfid_antenna:{enabled:true,image_id:'generic'},magnetic_stripe:{display:'front',thickness_mm:4,show_print_preview:true}}};assert.deepEqual(buildZpl(decorated,[{}]),buildZpl(base,[{}]));
});
