(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(typeof require==='function'?require:null);else root.HriOptions=factory(null);})(typeof globalThis!=='undefined'?globalThis:this,function(nodeRequire){
'use strict';
// Human Readable page of Barcode Properties: what is stored in barcode_spec.hri and how it reaches the encoder.
//   barcode_spec.hri = { placement, align, gap_mm, h_offset_mm, template:{enabled,pattern}, replace:{enabled,actions},
//                        vb:{enabled,source}, affix:{enabled,prefix,suffix}, opts:{...symbology specific} }
// Without barcode_spec.hri the barcode keeps the look it had before this page existed.
const lib=name=>nodeRequire?nodeRequire('./'+name):null;
const mod=(name,global)=>(typeof globalThis!=='undefined'&&globalThis[global])||lib(name);

const PLACEMENTS=[['bottom','Bottom'],['top','Top']];
const ALIGNMENTS=[['center','Centered'],['left','Left'],['right','Right'],['justify','Justified']];
const DEFAULT_GAP_MM=0.762; // BarTender's 0.03 in

const check=(key,label,def,extra={})=>({key,label,def,...extra});
// Symbology specific human readable options: only those the encoder can really apply.
const OPTIONS={
  code39:[check('startStop','Show Start/Stop Characters',true,{bwip:v=>v?{}:{hidestars:true}}),check('checkText','Show check digit in human readable',false,{needs:'check'})],
  code39ext:[check('startStop','Show Start/Stop Characters',true,{bwip:v=>v?{}:{hidestars:true}}),check('checkText','Show check digit in human readable',false,{needs:'check'})],
  rationalizedCodabar:[check('startStop','Show Start/Stop Characters',true,{codabar:true}),check('checkText','Show check digit in human readable',false,{needs:'check'})],
  code11:[check('checkText','Show check digit in human readable',false,{needs:'check'})],
  interleaved2of5:[check('checkText','Show check digit in human readable',false,{needs:'check'})],
  industrial2of5:[check('checkText','Show check digit in human readable',false,{needs:'check'})],
  matrix2of5:[check('checkText','Show check digit in human readable',false,{needs:'check'})],
  iata2of5:[check('checkText','Show check digit in human readable',false,{needs:'check'})],
  datalogic2of5:[check('checkText','Show check digit in human readable',false,{needs:'check'})],
  msi:[check('checkText','Show check digit in human readable',true,{needs:'checkSelect'})],
  ean13:[check('quiet','Quiet Zone Indicators',false,{bwip:v=>v?{guardwhitespace:true}:{}})],
  ean8:[check('quiet','Quiet Zone Indicators',false,{bwip:v=>v?{guardwhitespace:true}:{}})],
  upca:[check('quiet','Quiet Zone Indicators',false,{bwip:v=>v?{guardwhitespace:true}:{}})],
  upce:[check('quiet','Quiet Zone Indicators',false,{bwip:v=>v?{guardwhitespace:true}:{}})]
};
// Symbols the encoder prints without characters (matrix and stacked codes). BarTender starts them at Visibility: None;
// choosing Full prints the text under (or above) the symbol.
const NO_NATIVE_TEXT=new Set(["databarstacked","databarstackedomni","databarexpanded","databarexpandedstacked","codablockf","code16k","code49","daft","pdf417","pdf417compact","micropdf417","datamatrix","datamatrixrectangular","datamatrixrectangularextension","mailmark","qrcode","swissqrcode","microqrcode","rectangularmicroqrcode","maxicode","azteccode","azteccodecompact","aztecrune","codeone","hanxin","dotcode","databarstackedcomposite","databarstackedomnicomposite","databarexpandedcomposite","databarexpandedstackedcomposite","d3aqr","gs1datamatrix","gs1datamatrixrectangular","gs1qrcode","gs1dotcode","gs1dlqrcode","gs1dldatamatrix","hibcdatamatrix","hibcdatamatrixrectangular","hibcpdf417","hibcmicropdf417","hibcqrcode","hibccodablockf","hibcazteccode"]);
// Symbols whose standard fixes where each digit goes (digits between the guard bars, add-on text above its bars):
// Placement, Alignment and the offsets do not apply to them.
const FIXED_LAYOUT=new Set(['ean13','ean8','upca','upce','ean2','ean5','isbn','ismn','issn','ean13composite','ean8composite','upcacomposite','upcecomposite']);
// The encoder draws MaxiCode with its own renderer, which has no text: human readable characters cannot be printed.
// (the encoder draws the characters itself around the finished symbol, see lib/hri-compose.js)
const NO_TEXT_SUPPORT=new Set(['maxicode']);const unsupported=bcid=>NO_TEXT_SUPPORT.has(bcid);
const noNativeText=bcid=>NO_NATIVE_TEXT.has(bcid),fixedLayout=bcid=>FIXED_LAYOUT.has(bcid);
function optionsFor(bcid){return OPTIONS[bcid]||[];}
function optionValue(o,hri){const v=hri&&hri.opts&&Object.hasOwn(hri.opts,o.key)?hri.opts[o.key]:undefined;return v===undefined?o.def:!!v;}
/** The option applies only when the symbol really carries what it is about (a check digit that is switched on). */
function optionAvailable(o,spec){
  if(!o.needs)return true;
  const sym=spec&&spec.sym||{};
  if(o.needs==='check')return spec&&spec.sym==null?true:!!sym.check;
  if(o.needs==='checkSelect')return !sym.checktype||sym.checktype!=='none';
  return true;
}

function get(spec){return spec&&spec.hri&&typeof spec.hri==='object'?spec.hri:null;}
function visibility(spec){if(!spec)return 'full';if(spec.show_text===false)return 'none';if(noNativeText(spec.bcid)&&!get(spec))return 'none';return spec.hri_visibility==='data-source'?'data-source':'full';}
function hasTransforms(hri){return !!hri&&(hri.template?.enabled&&hri.template.pattern||hri.replace?.enabled&&(hri.replace.actions||[]).length||hri.vb?.enabled&&String(hri.vb.source||'').trim()||hri.affix?.enabled&&(hri.affix.prefix||hri.affix.suffix));}

/** Human readable transforms in BarTender's order: character template, search and replace, VB script, prefix and suffix. */
function displayText(spec,text){
  const hri=get(spec);let out=String(text??'');
  if(!hri)return out;
  const T=mod('source-transforms','SourceTransforms');
  if(hri.template?.enabled&&hri.template.pattern)out=T.characterTemplate(out,hri.template.pattern);
  if(hri.replace?.enabled&&(hri.replace.actions||[]).length)out=T.applyTransforms({kind:'text',value:out,text:out},[{kind:'search-replace',actions:hri.replace.actions}],{}).text;
  if(hri.vb?.enabled&&String(hri.vb.source||'').trim())out=mod('hri-vbscript','HriVbScript').execute(hri.vb.source,out);
  if(hri.affix?.enabled)out=String(hri.affix.prefix||'')+out+String(hri.affix.suffix||'');
  return out;
}

/** Same as displayText, but the VB script step may run on a real engine (Windows Script Host in the main process) so that
 *  any BarTender script behaves the same; runVb(source,value) returns the new text, or null to use the built-in interpreter. */
async function displayTextAsync(spec,text,runVb){
  const hri=get(spec);if(!hri||!(hri.vb?.enabled&&String(hri.vb.source||'').trim())||!runVb)return displayText(spec,text);
  const before=displayText({...spec,hri:{...hri,vb:{...hri.vb,enabled:false},affix:{...hri.affix,enabled:false}}},text);
  let out=await runVb(hri.vb.source,before);
  if(out==null)out=mod('hri-vbscript','HriVbScript').execute(hri.vb.source,before);
  if(hri.affix?.enabled)out=String(hri.affix.prefix||'')+out+String(hri.affix.suffix||'');
  return out;
}
const toPoints=(mm,xMm)=>xMm>0?mm/xMm:mm*72/25.4;
/** BWIPP options for the raster symbol (xMm: X dimension, the size of one BWIPP point). rasterGapMm: the gap BWIPP leaves on its own. */
function bwipOptions(spec,xMm){
  const hri=get(spec);if(!hri)return {};
  const out={};const positional=!fixedLayout(spec.bcid);
  if(positional)out.textyalign=hri.placement==='top'?'above':'below';
  if(positional)out.textxalign=hri.align==='left'||hri.align==='right'||hri.align==='justify'?hri.align:'center';
  const gap=Number.isFinite(Number(hri.gap_mm))?Math.max(0,Number(hri.gap_mm)):DEFAULT_GAP_MM;
  // BWIPP keeps one point between bars and text; 
  // Below the bars a positive textyoffset moves the text up into them; above the bars it moves the text up away from them.
  // textyoffset is filled in by the encoder, which measures where this symbology puts its text (borders, bearer bars).
  if(positional)out.hriGapPoints=toPoints(gap,xMm);
  const h=Number(hri.h_offset_mm)||0;if(h&&positional)out.textxoffset=toPoints(h,xMm);
  for(const o of optionsFor(spec.bcid)){
    if(!optionAvailable(o,spec))continue;
    const value=optionValue(o,hri);
    if(o.bwip)Object.assign(out,o.bwip(value));
    if(o.key==='checkText'&&spec.sym!=null)out.includecheckintext=!!value;
  }
  return out;
}
/** Codabar keeps its start/stop characters inside the data; hiding them is a text change. */
function stripStartStop(spec,text){
  const hri=get(spec);if(spec.bcid!=='rationalizedCodabar'||!hri)return text;
  const o=optionsFor(spec.bcid).find(o=>o.key==='startStop');
  return o&&!optionValue(o,hri)&&/^[A-D].*[A-D]$/i.test(text)&&text.length>2?text.slice(1,-1):text;
}
/** Offsets for text drawn by the application (the styled path with its own font): element fields the preview already reads. */
function elementFields(spec,gapDefaultMm=0.6){
  const hri=get(spec);if(!hri)return null;
  const gap=Number.isFinite(Number(hri.gap_mm))?Math.max(0,Number(hri.gap_mm)):DEFAULT_GAP_MM;
  return {hri_placement:hri.placement==='top'?'top':'bottom',hri_align:hri.align==='justify'?'center':(hri.align||'center'),hri_offset_mm:gap-gapDefaultMm,hri_h_offset_mm:Number(hri.h_offset_mm)||0};
}
function defaults(){return {placement:'bottom',align:'center',gap_mm:DEFAULT_GAP_MM,h_offset_mm:0,template:{enabled:false,pattern:''},replace:{enabled:false,actions:[]},vb:{enabled:false,source:''},affix:{enabled:false,prefix:'',suffix:''},opts:{}};}
return {unsupported,NO_NATIVE_TEXT,FIXED_LAYOUT,noNativeText,fixedLayout,PLACEMENTS,ALIGNMENTS,DEFAULT_GAP_MM,OPTIONS,optionsFor,optionValue,optionAvailable,get,visibility,hasTransforms,displayText,displayTextAsync,bwipOptions,stripStartStop,elementFields,defaults};
});
