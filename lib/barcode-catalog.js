'use strict';
const bwip=require('bwip-js');
const {PNG}=require('pngjs');
const {createHash}=require('node:crypto');
const {categoryFor}=require('../gui/barcode-categories');
const symbologyProfiles=require('../gui/symbology-profiles');
const hriOptions=require('../gui/hri-options');
// Components and color encodings cannot be printed as standalone monochrome labels.
// Each supported symbol gets one app-specific home category so overlapping
// keyword matches cannot repeat the same barcode in multiple folders.
const catalog=bwip.symbolList.filter(s=>!['raw','symbol','gs1-cc','ultracode'].includes(s.bcid)).map(s=>{
  const category=categoryFor(s.bcid);
  return {...s,category,folders:[category]};
});
const nativeFonts=new Set();
function nativeHriFont(hri){
  if(!hri)return null;
  if(!(Number.isFinite(hri.font_size_pt)&&hri.font_size_pt>0&&hri.font_size_pt<=1000))throw Error('Native HRI font size must be positive and bounded');
  const encoded=hri.font_data_base64;
  if(typeof encoded!=='string'||encoded.length>24*1024*1024||!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded))throw Error('Native HRI font data must be bounded Base64');
  const bytes=Buffer.from(encoded,'base64');
  if(bytes.toString('base64')!==encoded||!bytes.length||createHash('sha256').update(bytes).digest('hex')!==hri.font_sha256?.toLowerCase())throw Error('Native HRI font identity does not match its original SHA-256');
  const name='qlabel-native-'+hri.font_sha256.toLowerCase();
  if(!nativeFonts.has(name)){bwip.loadFont(name,100,bytes);nativeFonts.add(name);}
  return name;
}
function nativeUpcaPng(options,xMm){
  // BWIPP subtracts two module-space units for the two outside digits.
  // The native UPC driver uses three quarters of the selected point size.
  // Correct both measurement and drawing so the output bounds include it.
  return new Promise((resolve,reject)=>{
    const drawing=bwip.drawingZlibPng((error,png)=>error?reject(error):resolve(png)),measure=drawing.measure,drawText=drawing.text,init=drawing.init;
    const originalOutside=(options.textsize-2)*options.scale,actualOutside=options.textsize*.75*options.scale;
    const metrics=measure.call(drawing,'0123456789',options.textfont,options.textsize*options.scale,options.textsize*options.scale);
    // Native Bar alignment keeps the numeral ink below the bars as the font
    // grows. Its baseline is shared by central and outside digits; BWIPP's
    // fixed baseline otherwise lets a larger font join the data bars.
    const baseline=options.height*72/25.4*options.scale+3*(25.4/72)/xMm*options.scale+metrics.ascent;
    function outside(width,height){return Math.abs(width-originalOutside)<1e-6&&Math.abs(height-originalOutside)<1e-6;}
    drawing.measure=function(text,font,width,height){return measure.call(this,text,font,...(outside(width,height)?[actualOutside,actualOutside]:[width,height]));};
    drawing.init=function(width,height){return init.call(this,width,Math.max(height,Math.ceil(baseline+metrics.descent+1)));};
    drawing.text=function(x,y,text,rgb,font){return drawText.call(this,x,baseline,text,rgb,outside(font.width,font.height)?{...font,width:actualOutside,height:actualOutside}:font);};
    try{bwip.render(options,drawing);}catch(error){reject(error);}
  });
}
// Human Readable VB script: runs on Windows Script Host like the Data Source VBScript transform, so a BarTender script gives
// the same text. Elsewhere (or if Windows Script Host is missing) the built-in interpreter of gui/hri-vbscript.js is used.
async function hriScript(source,value){
  if(process.platform!=='win32')return null;
  const hasMain=/^\s*(?:Public\s+|Private\s+)?Function\s+Main\b/im.test(String(source));
  const code=String(source)+(hasMain?'\nValue = Main()':'');
  try{return (await require('./source-vbscript').executeScript({code,value:String(value)})).value;}
  catch(error){if(/Windows Script Host|ENOENT|cscript/i.test(error.message))return null;throw error;}
}
// Where a symbology puts its text differs (bearer bars, borders, its own default distance), so the text offset that
// leaves no gap is measured once per layout: render with the text 20 points away and see how far it really is.
// (BWIPP rejects an option that is present but undefined, so the text options are removed, not blanked.)
function withoutText(options){const {alttext,textyoffset,textxoffset,textxalign,textyalign,...rest}=options;return {...rest,includetext:false};}
const zeroOffsets=new Map();
async function hriZeroOffset(options,top){
  const {text,alttext,height,textyoffset,textxoffset,textxalign,...layout}=options;const key=JSON.stringify([layout,top]);
  if(zeroOffsets.has(key))return zeroOffsets.get(key);
  let zero=null;
  try{
    const probe={...options,scale:2,padding:0,backgroundcolor:'FFFFFF',textyoffset:top?20:-20};
    const withText=PNG.sync.read(await bwip.toBuffer(probe)),bare=PNG.sync.read(await bwip.toBuffer(withoutText(probe)));
    const inked=(png,y)=>{for(let x=0;x<png.width;x++){const p=(y*png.width+x)*4;if(png.data[p]*.299+png.data[p+1]*.587+png.data[p+2]*.114<200)return true;}return false;};
    let first=0,last=bare.height-1;while(first<bare.height&&!inked(bare,first))first++;while(last>=0&&!inked(bare,last))last--;
    let gap=null;
    if(top){const start=withText.height-bare.height+first;let y=start-1;while(y>=0&&!inked(withText,y))y--;if(y>=0)gap=(start-y-1)/2;}
    else{let y=last+1;while(y<withText.height&&!inked(withText,y))y++;if(y<withText.height)gap=(y-last-1)/2;}
    if(gap!=null)zero=top?20-gap:-20+gap;
  }catch{}
  if(zeroOffsets.size>200)zeroOffsets.clear();
  zeroOffsets.set(key,zero);return zero;
}
async function encode(spec){
  const sym=spec.sym&&typeof spec.sym==='object'?spec.sym:{};
  const item=catalog.find(s=>s.bcid===symbologyProfiles.effectiveBcid(spec.bcid,sym));if(!item)throw Error('Unsupported barcode symbology');
  if(spec.bytes!=null&&(!Array.isArray(spec.bytes)||spec.bytes.some(byte=>!Number.isInteger(byte)||byte<0||byte>255)))throw Error('Barcode data contains an invalid byte');
  let text=spec.bytes!=null?spec.bytes.map(byte=>String.fromCharCode(byte)).join(''):String(spec.text??'');if(!text.length||text.length>10000)throw Error('Enter barcode data (maximum 10,000 characters).');
  text=symbologyProfiles.transformText(spec.bcid,text,sym);
  if(spec.native_datamatrix)return require('./native-datamatrix-layout').encodeNativeDataMatrix(spec,text);
  let nativeSize=null;
  if(spec.native_upca){
    if(spec.bcid!=='upca')throw Error('Native UniGDI source profile requires UPC-A');
    if(spec.native_upca.profile!=='UniGDI-12.1'||spec.bytes!=null||spec.fit_width)throw Error('Unsupported native UPC profile configuration');
    const native=require('./btw-native-upca');text=native.nativeUpcaData(text);nativeSize=native.nativeUpcaSize(spec.native_upca);
  }
  // The editor works with 3 bitmap pixels per BWIPP point. The printer asks for more (raster_scale) so that the characters of a
  // Human Readable line are drawn at the printer's own resolution instead of being enlarged from the preview bitmap.
  const SCALE=spec.native_upca||spec.native_datamatrix?3:Math.max(1,Math.min(16,Math.round(Number(spec.raster_scale))||3));
  const options={bcid:item.bcid,text,scale:SCALE,padding:12,backgroundcolor:'FFFFFF',includetext:spec.show_text!==false};
  if(nativeSize)options.validatecheck=true;
  const nativeFont=nativeHriFont(spec.native_hri);
  // The example options of the BWIPP list switch an optional check digit on (Code 39, 2 of 5 ...), which changes the data;
  // BarTender leaves it off. Documents saved before Barcode Properties kept these choices (spec.sym missing) keep the old output.
  const optionalCheck=symbologyProfiles.profileFor(spec.bcid).controls.some(c=>c.key==='check'&&c.default!==true);
  for(const token of item.opts.split(/\s+/).filter(Boolean)){const [key,...value]=token.split('=');if(key==='includecheck'&&optionalCheck&&spec.sym!=null)continue;if(key==='showborder'&&spec.sym!=null&&['pharmacode','pharmacode2'].includes(item.bcid))continue;if(!['includetext','guardwhitespace'].includes(key))options[key]=value.length?value.join('='):true;}
  options.guardwhitespace=false;
  // Per-symbology choices from Barcode Properties (error correction, version, rows, check digit ...).
  Object.assign(options,symbologyProfiles.bwipOptions(spec.bcid,sym,spec.sym==null));
  if(spec.bcid==='maxicode'&&spec.sym!=null&&symbologyProfiles.isAuto(sym.mode))options.mode=symbologyProfiles.maxicodeAutoMode(text);
  if(spec.text_encoding==='ascii'&&/[^\x00-\x7f]/.test(text))throw Error('Data cannot be represented by 7-bit ASCII.');
  if(spec.text_encoding==='latin1'&&/[^\x00-\xff]/.test(text))throw Error('Data cannot be represented by ISO-8859-1.');
  if(spec.text_encoding==='utf8'){options.text=Buffer.from(text,'utf8').toString('latin1');options.binarytext=true;}
  const prefixed=symbologyProfiles.applyPrefix(spec.bcid,options.text,sym),eci=symbologyProfiles.eciOf(spec.bcid,sym);
  if(prefixed.text!==options.text){options.alttext=options.alttext??text;options.text=prefixed.text;}
  if(prefixed.parsefnc){if(eci!=null)throw Error('Reader Programming cannot be combined with ECI.');options.parsefnc=true;}
  if(eci!=null){options.alttext=options.alttext??text;options.text=symbologyProfiles.withEci(options.text,eci);options.parse=true;}
  if(spec.bcid==='code128'){
    if(spec.hibc&&spec.gs1)throw Error('HIBC and GS1 cannot be enabled together.');
    if(spec.hibc)options.bcid='hibccode128';
    else if(spec.gs1)options.bcid='gs1-128';
    else if(spec.code_set&&spec.code_set!=='Auto'){
      const set=spec.code_set,codes=[];
      if(!['A','B','C'].includes(set))throw Error('Invalid Code 128 code set.');
      codes.push({A:103,B:104,C:105}[set]);
      if(set==='C'){if(!/^(\d{2})+$/.test(text))throw Error('Code set C requires an even number of digits.');for(let i=0;i<text.length;i+=2)codes.push(Number(text.slice(i,i+2)));}
      else for(const char of options.text){const n=char.charCodeAt(0);if(set==='A'&&(n>95)||set==='B'&&(n<32||n>127))throw Error('Data is outside Code set '+set);codes.push(set==='A'?(n<32?n+64:n-32):n-32);}
      options.text=codes.map(n=>'^'+String(n).padStart(3,'0')).join('');options.raw=true;options.alttext=text;
    }  }
  let xMm=nativeSize?nativeSize.effective_x_mm:Number(spec.x_mm);
  if(xMm>0&&spec.fit_width){const raw=bwip.raw({...options,includetext:false})[0],modules=raw.sbs?.reduce((a,b)=>a+b,0);if(!modules)throw Error('Width fitting is only supported for linear symbols.');const min=Number(spec.min_x_mm)||.1,max=Number(spec.max_x_mm)||1;if(max<min)throw Error('Invalid X dimension range.');xMm=Math.max(min,Math.min(max,Number(spec.target_width_mm)/modules));}
  // `height` is the bar height of a linear symbol. On a matrix, stacked or composite symbol it stretched or squeezed the rows
  // (a QR code came out 2:1, Aztec 1.5:1, PDF417 and DataMatrix likewise), so only pure linear symbols get it.
  let moduleLayout=null;
  if(xMm>0){
    options.padding=0;
    let probe=null;try{probe=bwip.raw({...options,includetext:false});}catch{}
    const linear=!probe||(probe.length===1&&!!probe[0].sbs);
    // BWIPP places the add-on guard mark at the bar height in module units and rejects more than 150 of them
    // (EAN-2/EAN-5 failed to apply at small X dimensions), so those two keep their bars at most 140 modules tall.
    let barMm=['ean2','ean5'].includes(item.bcid)?Math.min(Number(spec.bar_height_mm)||10,140*xMm):(Number(spec.bar_height_mm)||10);
    const holdMm=symbologyProfiles.profileFor(spec.bcid).holdHeightMm;
    if(holdMm&&spec.hold!==false)barMm=holdMm;
    // BWIPP's two-track Pharmacode takes the height of one track; Height is the height of the whole symbol.
    if(linear)options.height=(item.bcid==='pharmacode2'&&spec.sym!=null?barMm/2:barMm)/xMm*25.4/72;
    else{
      const modules=Math.max(...probe.map(part=>Number(part.pixx)||(part.sbs?part.sbs.reduce((sum,width)=>sum+width,0):0)));
      if(modules>0)moduleLayout={modules};
    }
  }
  if(xMm>0&&(!(Number.isFinite(xMm))||!(Number(spec.bar_height_mm||10)>0)||(Number(spec.bar_height_mm)||10)/xMm*SCALE>8192))throw Error('Barcode dimensions exceed the bitmap limit.');
  if(spec.ratio&&spec.ratio!=='Auto'){try{Object.assign(options,symbologyProfiles.ratioOptions(spec.bcid,spec.ratio,bwip.raw({...options,includetext:false})[0].sbs||[]));}catch{}}
  // White on black needs a black quiet zone around the symbol, or the outer bars merge into the white label.
  if(sym.inverse)options.padding=Math.max(Number(options.padding)||0,10);
  if(Number(spec.bar_adjust))options.inkspread=-Number(spec.bar_adjust)/3;
  // (BWIPP prints alternate text whenever it is set, so it is only set when text is shown.)
  if(spec.hri_text!=null&&options.includetext)options.alttext=String(spec.hri_text);
  // Human Readable page: placement, alignment, offsets, symbology options and the text transforms.
  let hriShown=null;
  const hriConfig=hriOptions.get(spec);
  if(hriConfig){
    // Placement and offsets only matter when text is printed (a positive offset above the bars would still add height).
    const base=hriOptions.stripStartStop(spec,spec.hri_text!=null?String(spec.hri_text):text);
    const shown=await hriOptions.displayTextAsync(spec,base,hriScript);
    // Matrix and stacked symbols print no characters on their own: with Visibility Full the text is supplied here.
    if(shown!==text||spec.hri_text!=null||hriOptions.noNativeText(spec.bcid)){hriShown=shown;if(shown==='')options.includetext=false;else if(options.includetext)options.alttext=shown;}
  }else if(spec.hri_text!=null){hriShown=String(spec.hri_text);if(hriShown==='')options.includetext=false;}
  // One BWIPP point is one X dimension on a linear symbol; a matrix module is drawn several points wide, so measure it.
  let mmPerPoint=xMm>0?xMm:25.4/72;
  if(hriConfig&&options.includetext&&moduleLayout&&xMm>0){
    const bare=PNG.sync.read(await bwip.toBuffer(withoutText(options)));
    moduleLayout.pxPerModule=bare.width/moduleLayout.modules;mmPerPoint=xMm*SCALE/moduleLayout.pxPerModule;
  }
  let hriGapPoints=null;
  if(hriConfig&&options.includetext){const extra=hriOptions.bwipOptions(spec,mmPerPoint);hriGapPoints=extra.hriGapPoints??null;delete extra.hriGapPoints;Object.assign(options,extra);}
  if(spec.bytes!=null)options.binarytext=true;
  if(nativeFont){
    options.textfont=nativeFont;
    // BWIPP measures HRI in module-space when physical X dimensions are used.
    options.textsize=spec.native_hri.font_size_pt*(25.4/72)/(xMm>0?xMm:25.4/72);
  }
  // Raster HRI: BWIPP sizes the text in module units, so a 3.28 mil X dimension gave text under 1 mm tall (garbled blocks).
  // Size it physically (9 pt unless the spec says otherwise), like the native-font branch above.
  else if(xMm>0&&options.includetext){
    const pt=Number(spec.hri_font_pt)>0?Number(spec.hri_font_pt):9;
    options.textsize=Math.min(24.9,Math.max(4,pt*(25.4/72)/mmPerPoint));
  }
  if(hriGapPoints!=null&&options.includetext){
    const top=options.textyalign==='above',zero=await hriZeroOffset(options,top);
    if(zero!=null)options.textyoffset=top?zero+hriGapPoints:zero-hriGapPoints;
  }
  if(nativeSize)options.guarddescent=5*(25.4/72)/xMm;
  const hriSegments=nativeFont&&options.includetext?bwip.raw(options).flatMap(row=>(row.txt||[]).map(([text,x,y,font,size])=>({text,x,y,font,size}))):null;
  if(nativeSize&&hriSegments?.length===12){hriSegments[0].size=options.textsize*.75;hriSegments[11].size=options.textsize*.75;}
  let png=await (nativeSize&&nativeFont&&options.includetext?nativeUpcaPng(options,xMm):bwip.toBuffer(options));
  // MaxiCode's renderer prints no text: the characters are drawn around the finished symbol instead.
  if(hriConfig&&options.includetext&&hriOptions.unsupported(spec.bcid)&&hriShown){
    const px=moduleLayout&&moduleLayout.pxPerModule&&xMm>0?moduleLayout.pxPerModule/xMm:3/(xMm>0?xMm:25.4/72);
    png=await require('./hri-compose').composeText(png,hriShown,{placement:hriConfig.placement,align:hriConfig.align,gapMm:Number.isFinite(Number(hriConfig.gap_mm))?Number(hriConfig.gap_mm):hriOptions.DEFAULT_GAP_MM,hOffsetMm:Number(hriConfig.h_offset_mm)||0,fontPt:Number(spec.hri_font_pt)>0?Number(spec.hri_font_pt):9,pxPerMm:px});
  }
  const image=PNG.sync.read(png),stride=Math.ceil(image.width/8),bytes=Buffer.alloc(stride*image.height);
  let nativeArtworkBounds=null;
  if(nativeSize){
    // UPC guard bars begin at the top of the image. Their first/last runs
    // delimit the 95-module bar region, excluding the two outside HRI digits.
    let first=-1,last=-1;
    for(let x=0;x<image.width;x++){const p=x*4;if(image.data[p]*.299+image.data[p+1]*.587+image.data[p+2]*.114<200){if(first<0)first=x;last=x;}}
    if(first<0||last<first)throw Error('Native UPC raster is missing its bar region');
    nativeArtworkBounds={bar_origin_x_mm:first/SCALE*xMm,bar_origin_y_mm:0,bar_width_mm:nativeSize.bar_width_mm,bar_height_mm:Number(spec.bar_height_mm)||10,guard_descent_mm:5*25.4/72,bar_origin_x_px:first,bar_width_px:last-first+1};
  }
  const inverse=!!sym.inverse;
  for(let y=0;y<image.height;y++)for(let x=0;x<image.width;x++){const p=(y*image.width+x)*4;if((image.data[p]*.299+image.data[p+1]*.587+image.data[p+2]*.114<200)!==inverse)bytes[y*stride+(x>>3)]|=0x80>>(x&7);}
  return {src:'data:image/png;base64,'+png.toString('base64'),bitmap_width:image.width,bitmap_height:image.height,bitmap_hex:bytes.toString('hex'),...(hriShown!=null?{hri_display_text:hriShown}:{}),...(nativeFont?{hri_font_sha256:spec.native_hri.font_sha256,hri_segments:hriSegments||[]}:{}),...(nativeSize?{native_upca_size:nativeSize,native_artwork_bounds:nativeArtworkBounds,hri_display_text:hriSegments?.map(s=>s.text).join('')}:{}),...(xMm>0?(moduleLayout?{physical_width_mm:image.width/(moduleLayout.pxPerModule||image.width/moduleLayout.modules)*xMm,physical_height_mm:image.height/(moduleLayout.pxPerModule||image.width/moduleLayout.modules)*xMm,effective_x_mm:xMm}:{physical_width_mm:image.width/SCALE*xMm,physical_height_mm:image.height/SCALE*xMm,effective_x_mm:xMm}):{})};
}
module.exports={catalog,encode,categoryFor};
