'use strict';
// Data a linear barcode cannot encode is refused with a reason. It is never changed into another symbology (EAN-13 used to
// print a Code 128) or cleaned up (Code 39/93/128 used to drop Thai letters, "*" and lower case), so the bars always say
// what the human-readable text says.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const Barcode=require('../gui/barcode');
const {buildZpl}=require('../lib/zpl');
const label=(element)=>({width_mm:60,height_mm:30,dpi:203,elements:[{x_mm:2,y_mm:2,bar_height_mm:10,module_width:2,...element}]});
const zpl=(element)=>String(buildZpl(label(element),[{}]));

test('EAN-13 takes 12 digits (check digit added) or 13 digits with the right check digit',()=>{
 assert.equal(Barcode.encodeEAN13('590123412345').digits,'5901234123457','12 digits get the check digit');
 assert.equal(Barcode.encodeEAN13('5901234123457').digits,'5901234123457');
 assert.equal(Barcode.encodeEAN13(' 5901234123457 ').digits,'5901234123457','spaces around the digits are ignored');
 assert.equal(Barcode.dataProblem('ean13','5901234123457'),'');
 assert.equal(Barcode.encodeEAN13('5901234123450'),null,'a wrong check digit is not printed');
 assert.equal(Barcode.dataProblem('ean13','5901234123450'),'The EAN-13 check digit is wrong: 590123412345 ends in 7, not 0.');
 for(const text of ['ABC','5901234123457x','590-1234-12345','59012341234','59012341234570']){
  assert.equal(Barcode.encodeEAN13(text),null,text+' is not cleaned up into digits');
  assert.ok(Barcode.dataProblem('ean13',text),text+' has a reason');
 }
 assert.match(Barcode.dataProblem('ean13','ABC'),/^EAN-13 takes digits only, not "A", "B", "C"\.$/);
 assert.match(Barcode.dataProblem('ean13','123'),/12 digits .* or 13 digits, not 3\./);
 assert.equal(Barcode.dataProblem('ean13',''),'','empty data is skipped by the callers, not refused');
 assert.equal(Barcode.dataProblem('ean13','   '),'');
});

test('Code 39, Code 93 and Code 128 refuse characters they cannot encode instead of dropping them',()=>{
 assert.match(Barcode.dataProblem('code39','A*B'),/^Code 39 cannot encode "\*"\. Use capital letters A-Z/);
 assert.match(Barcode.dataProblem('code39','abc'),/cannot encode "a", "b", "c"\./,'lower case is not turned into other letters');
 assert.match(Barcode.dataProblem('code93','ทดสอบ'),/^Code 93 cannot encode "ท", "ด", "ส", "อ", "บ"\./);
 assert.match(Barcode.dataProblem('barcode128','ทดสอบ 1'),/^Code 128 cannot encode "ท", "ด", "ส", "อ", "บ"\. Use English letters/);
 assert.match(Barcode.dataProblem('barcode128','A\tB'),/cannot encode U\+0009\./,'control characters are named by code');
 assert.match(Barcode.dataProblem('barcode128','กขคฆงจฉ'),/"ก", "ข", "ค", "ฆ", "ง", …\./,'a long list is shortened');
 assert.equal(Barcode.dataProblem('code39','ABC-123 $/+%.'),'');
 assert.equal(Barcode.dataProblem('code93','ABC-123 $/+%.'),'');
 assert.equal(Barcode.dataProblem('barcode128','Hello, World! ~{}|'),'');
 assert.equal(Barcode.objectDataProblem({type:'code39',label:'Barcode 3'},'a'),'Barcode 3: Code 39 cannot encode "a". Use capital letters A-Z, digits 0-9, space and - . $ / + %.');
 assert.equal(Barcode.objectDataProblem({type:'code39'},'A'),'');
});

test('ZPL stops the print with the reason instead of printing other bars',()=>{
 assert.throws(()=>zpl({type:'ean13',text:'ABC'}),/EAN-13 takes digits only/);
 assert.throws(()=>zpl({type:'ean13',text:'TEST 123'}),/EAN-13 takes digits only/,'letters no longer print as a Code 128');
 assert.throws(()=>zpl({type:'ean13',text:'5901234123450'}),/check digit is wrong/);
 assert.throws(()=>zpl({type:'code39',text:'A*B',label:'Lot'}),/^Error: Lot: Code 39 cannot encode "\*"/);
 assert.throws(()=>zpl({type:'code93',text:'abc'}),/Code 93 cannot encode "a", "b", "c"/);
 assert.throws(()=>zpl({type:'barcode128',text:'ทดสอบ'}),/Code 128 cannot encode/);
 assert.match(zpl({type:'ean13',text:' 590123412345 '}),/\^GFA,/,'valid EAN-13 data still prints');
 assert.match(zpl({type:'barcode128',text:'Hello, World!'}),/\^GFA,/);
 for(const type of ['ean13','barcode128','code39','code93'])assert.doesNotMatch(zpl({type,text:'  '}),/\^GFA,/,type+' with empty data is still skipped');
});

test('the print raster (labels with borders) stops with the reason too',()=>{
 const Raster=require('../lib/object-raster');
 assert.throws(()=>Raster.compileTemplate({width_mm:40,height_mm:20,dpi:203,elements:[{type:'ean13',text:'ABC',x_mm:1,y_mm:1,bar_height_mm:8}]},{}),/EAN-13 takes digits only/);
 assert.throws(()=>Raster.compileTemplate({width_mm:40,height_mm:20,dpi:203,elements:[{type:'code39',text:'abc',x_mm:1,y_mm:1,bar_height_mm:8}]},{}),/Code 39 cannot encode/);
 assert.ok(Raster.compileTemplate({width_mm:40,height_mm:20,dpi:203,elements:[{type:'ean13',text:'590123412345',x_mm:1,y_mm:1,bar_height_mm:8}]},{}).elements[0].bitmap_hex);
});

test('the design area marks the barcode while printing, export and preview stop with the reason',()=>{
 const {JSDOM}=require('jsdom'),dom=new JSDOM('<body>',{runScripts:'outside-only'}),w=dom.window;
 w.HTMLCanvasElement.prototype.getContext=()=>({measureText:text=>({width:String(text).length*150})});w.ObjectData=require('../gui/object-data');w.Barcode=Barcode;w.eval(fs.readFileSync(require.resolve('../gui/preview'),'utf8'));
 const doc=label({type:'ean13',text:'ABC',label:'Barcode 1'});
 assert.throws(()=>w.LabelPreview.renderPreviewSVG(doc,{},null,null,{mode:'print'}),/^Error: Barcode 1: EAN-13 takes digits only/);
 assert.throws(()=>w.LabelPreview.renderPreviewSVG(doc,{}),/EAN-13 takes digits only/,'the print page preview and exports do not draw other bars');
 const svg=w.LabelPreview.renderPreviewSVG(doc,{},null,null,{editorPlaceholders:true});
 assert.match(svg,/data-barcode-error="true"/);assert.match(svg,/<title>Barcode 1: EAN-13 takes digits only, not &quot;A&quot;, &quot;B&quot;, &quot;C&quot;\.<\/title>/);
 assert.doesNotMatch(svg,/<rect[^>]*fill="#111"/,'no bars are drawn for data that cannot be encoded');
 assert.throws(()=>w.LabelPreview.renderPreviewSVG(doc,{},null,null,{editorPlaceholders:true,mode:'print'}),/EAN-13/,'editor placeholders are never printed');
 const moduleMm=2/(203/25.4);
 assert.ok(Math.abs(w.LabelPreview.computeBoxes(doc,{})[0].w-95*moduleMm)<.01,'the frame keeps the size of an EAN-13');
 const valid=w.LabelPreview.renderPreviewSVG(label({type:'ean13',text:'590123412345'}),{},null,null,{mode:'print'});
 assert.match(valid,/<rect[^>]*fill="#111"/);assert.doesNotMatch(valid,/data-barcode-error/);
 const svgOf=text=>w.LabelPreview.renderPreviewSVG(label({type:'ean13',text}),{}).replace(/ id="label-element-[^"]*"/g,'');
 assert.equal(svgOf('   '),svgOf(''),'spaces alone are shown like empty data, not as other bars');
 dom.window.close();
});
