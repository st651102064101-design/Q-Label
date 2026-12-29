'use strict';

// Anteprima dell'etichetta allineata al comportamento Zebra (^A0, ^BY, ^BC).
// Disegna in millimetri (SVG) e in punti reali (canvas/PNG) con le stesse metriche.
(function () {
  const legacyDash=el=>el.line_style==='dash'?[2,1]:el.line_style==='dot'?[.4,.8]:[];
  let LineArtwork=(typeof window!=='undefined'&&window.LineArtwork)||(typeof require==='function'?require('./line-artwork'):null);
  const LineCompound=(typeof window!=='undefined'&&window.LineCompound)||(typeof require==='function'?require('./line-compound'):null)||{isCompound:()=>false,stripes:()=>[]};
  const LineDash=(typeof window!=='undefined'&&window.LineDash)||(typeof require==='function'?require('./line-dash'):null)||{dashArray:legacyDash,svgAttr:el=>{const a=legacyDash(el);return a.length?` stroke-dasharray="${a.join(' ')}"`:'';}};
  const fallbackSegmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
  function fillPlaceholders(str, data) {
    if (typeof str !== 'string') return '';
    return str.replace(/\{\{\s*([\w.\-]+)\s*\}\}/g, (_, k) => {
      const v = (data || {})[k];
      return v === undefined || v === null || v === '' ? '' : String(v);
    });
  }

  function esc(s) {
    return String(s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  const TEXT_SLANT_SKEW_DEG = -14;
  function textUsesFormattedLayout(el) {
    return !!(el?.font_family || el?.text_wrap || el?.text_markup || el?.text_runs || el?.text_effect
      || el?.bold || el?.italic || el?.underline || el?.strike
      || Number(el?.text_box_width_mm) > 0
      || (el?.text_align && el.text_align !== 'left'));
  }
  function svgTextTransform(el, tx, widthScale) {
    const parts = [];
    if (widthScale !== 1) parts.push(`translate(${tx} 0) scale(${widthScale} 1) translate(${-tx} 0)`);
    if (el?.italic) parts.push(`skewX(${TEXT_SLANT_SKEW_DEG})`);
    return parts.join(' ');
  }
  function svgTextPresentationTransform(el, tx, widthScale) {
    const transform = svgTextTransform(el, tx, widthScale);
    return transform ? ` transform="${transform}"` : '';
  }
  function svgFontStyle(el, itemItalic) {
    const italic = itemItalic ?? !!el?.italic;
    return 'normal'; // slant comes from skewX(TEXT_SLANT_SKEW_DEG), matching the printed raster
  }

  function mmToDots(mm, dpi) {
    return Math.round((Number(mm) || 0) * ((dpi || 203) / 25.4));
  }

  // Keep fractional printer dots so preview, object bounds, and print output
  // agree on the requested physical barcode width.
  function zebraModuleDots(el) {
    const n = Number(el && el.module_width);
    return Number.isFinite(n) && n > 0 ? Math.max(1, n) : 2;
  }

  function barcodeText(el, data) {
    const t = ObjectData.resolve(el, data);
    // Spaces alone are no EAN-13 data: shown like empty data (printing skips both).
    if (t && (el.type !== 'ean13' || String(t).trim())) return t;
    return el.type === 'ean13' ? '000000000000' : '000';
  }

  function symbolSize(el, dpi, data) {
    const text = barcodeText(el, data);
    const barH = Number(el.bar_height_mm);
    const hMm = Number.isFinite(barH) && barH > 0 ? barH : (el.bar_height_dots ? (el.bar_height_dots / dpi) * 25.4 : 10);
    const moduleMm = zebraModuleDots(el) / ((dpi || 203) / 25.4);
    let w = Math.max(8, (text.length || 3) * moduleMm * 11);
    let label = text;
    const B = (typeof window !== 'undefined') ? window.Barcode : null;
    if (B) {
      let r = null;
      if (el.type === 'ean13') {
        r = B.ean13SVG(text, 0, 0, hMm, moduleMm);
        // Data that is not an EAN-13 keeps the size of one (95 modules); the barcode itself shows the problem.
        if (!r) r = { width: 95 * moduleMm };
      }
      else if (el.type === 'code93') r = B.code93SVG(text, 0, 0, hMm, moduleMm);
      else if (el.type === 'code39') r = B.code39SVG(text, 0, 0, hMm, moduleMm);
      else r = B.code128SVG(text, 0, 0, hMm, moduleMm);
      if (r && r.width) {
        w = r.width;
        if (r.digits) label = r.digits;
      }
    }
    let h = hMm;
    const hri = zebraHri(el, dpi);
    const hriOffset = Math.max(-hri.gapMm, Number(el.hri_offset_mm) || 0);
    const displayLabel=data?.['$qlabel.sources']?.objects?.[el.id]?.hriText??label;
    const hriBoxHeight=Math.max(hri.hMm,Number(el.hri_box_height_mm)||hri.hMm,el.text_wrap?formattedTextLayout({...el,font_family:el.font_family||'Arial Narrow',font_size_pt:el.font_size_pt||hri.hMm*72/25.4,text_box_width_mm:w},displayLabel).h:0);
    if (el.show_text !== false) h += hri.gapMm + hriOffset + hriBoxHeight;
    return { text, label, barH: hMm, moduleMm, w, h, hri, hriOffset, hriBoxHeight };
  }

  // A barcode's selection bounds can include its human-readable text. Round
  // the ink area itself and keep a separate rectangular region for that text.
  function cornerBarHeight(el,dpi,data,box){
    if(!window.isBarcodeElement?.(el))return box.h;
    const height=el.type==='image'?(window.catalogBarHeightMm?.(el,box.w)??box.h):symbolSize(el,dpi,data).barH;
    return Math.max(0,Math.min(box.h,Number(height)||box.h));
  }

  function hriOriginMm(el, barY, barH, textH) {
    const gap = window.catalogHriGapMm?.(el) ?? 0.6;
    const offset = window.catalogHriOffsetMm?.(el, gap) ?? Math.max(-gap, Number(el?.hri_offset_mm) || 0);
    return el?.hri_placement === 'top' ? barY - textH - gap + offset : barY + barH + gap + offset;
  }

  function zebraHri(el, dpi) {
    const dotsPerMm = (dpi || 203) / 25.4;
    return {
      hMm: Number(el.hri_height_mm)||3,
      gapMm: Math.max(0, Number.isFinite(Number(el.hri_gap_mm)) ? Number(el.hri_gap_mm) : 0.6),
      hDots: Math.round((Number(el.hri_height_mm)||3) * dotsPerMm),
      gapDots: Math.max(0, Math.round((Math.max(0, Number.isFinite(Number(el.hri_gap_mm)) ? Number(el.hri_gap_mm) : 0.6)) * dotsPerMm)),
      mod: zebraModuleDots(el),
    };
  }

  function zebraTextStyle(el, dpi, text='Text') {
    const hmm = el.height_mm || (el.height_dots ? (el.height_dots / dpi) * 25.4 : 3);
    const wmm = el.width_mm || (el.width_dots ? (el.width_dots / dpi) * 25.4 : hmm);
    const fontSize = hmm * 0.9;
    const value=String(text||' '),measure=document.createElement('canvas').getContext('2d');
    measure.font=`400 ${fontSize}px Arial, Helvetica, sans-serif`;
    const natural=measure.measureText(value).width||1;
    return { hmm, wmm, fontSize, scaleX:1, naturalWidth:natural };
  }

  function textScale(el){return {x:Math.max(.05,Math.min(20,Number(el.text_scale_x)||1)),y:Math.max(.05,Math.min(20,Number(el.text_scale_y)||1))};}

  function embeddedSourceParts(el){
    const nodes=el?.native_object?.properties?.DataSources?.EmbeddedDataSource;
    if(!nodes)return [];
    return [].concat(nodes).map(node=>{const raw=node?.Value,value=typeof raw==='string'?raw:String(raw?.['#text']??'');return {name:String(node?.['@_ShareName']||''),value};});
  }
  function editorSourceText(el,text){
    const parts=embeddedSourceParts(el),joined=parts.map(part=>part.value).join('');
    if(parts.some(part=>part.value.includes('\n'))&&joined.includes('\n')&&!String(text??'').includes('\n'))return joined;
    return text;
  }
  function textHasInk(text){return String(text??'').replace(/\s/g,'').length>0;}
  function textShowsBackground(text){return String(text??'').length>0;}
  const TEXT_FRAME_MIN_HEIGHT_EM=1.28;
  const TEXT_FRAME_VERTICAL_PAD_FONT_EM=.38;
  const TEXT_FRAME_VERTICAL_PAD_INK_RATIO=.30;
  const TEXT_SELECTION_CHROME_OUTSET_EM=.075;
  function textSelectionChromeOutsetMm(fontSizeMm){
    return Math.max(.14,Math.max(.1,fontSizeMm)*TEXT_SELECTION_CHROME_OUTSET_EM);
  }
  function textFrameVerticalPadMm(fontSizeMm,inkHeightMm){
    const fs=Math.max(.1,fontSizeMm),ink=Math.max(.1,inkHeightMm??fs);
    return Math.max(.22,fs*TEXT_FRAME_VERTICAL_PAD_FONT_EM,ink*TEXT_FRAME_VERTICAL_PAD_INK_RATIO);
  }
  function textPaintVerticalPadMm(style){
    if(!style?.text_outline)return 0;
    return Math.max(.05,Number(style.text_outline_width_pt||.5)*25.4/72);
  }
  function textVerticalContentBoxMm(style,fontSizeMm,family,text,symmetricPadMm){
    const ink=hangingInkBackgroundMm(style,fontSizeMm,family,text);
    const stroke=textPaintVerticalPadMm(style);
    if(symmetricPadMm!=null){
      const p=Math.max(stroke,symmetricPadMm);
      const bodyTop=ink.yAdj-p-stroke,bodyBottom=ink.yAdj+ink.h+p+stroke;
      return {yAdj:bodyTop,h:Math.max(.1,bodyBottom-bodyTop)};
    }
    const pxPerMm=96/25.4,fontPx=Math.max(.1,fontSizeMm*pxPerMm);
    const ctx=window.TextMeasure?.context()||document.createElement('canvas').getContext('2d');
    ctx.font=`${style?.italic?'italic ':''}${style?.bold?'700':'400'} ${fontPx}px "${String(family||'Arial').replace(/"/g,'')}"`;
    ctx.textBaseline='hanging';
    const metrics=ctx.measureText(String(text??'')||' ');
    const fAsc=metrics.fontBoundingBoxAscent??fontPx*.8,fDesc=metrics.fontBoundingBoxDescent??fontPx*.2;
    const fontH=Math.max(.1,(fAsc+fDesc)/pxPerMm);
    const inkBottom=ink.yAdj+ink.h;
    const bodyBottom=Math.max(fontH,inkBottom)+stroke;
    const bottomInnerPad=Math.max(stroke,bodyBottom-inkBottom);
    const topExtra=Math.max(stroke,bottomInnerPad+Math.max(0,ink.yAdj));
    const bodyTop=-stroke-topExtra;
    return {yAdj:bodyTop,h:Math.max(.1,bodyBottom-bodyTop)};
  }
  function textSelectionFrameVerticalBox(fontSizeMm,contentYAdj,contentH,layoutOffset,symmetricPadMm){
    const body=Math.max(.1,contentH),fontMm=Math.max(.1,fontSizeMm);
    if(symmetricPadMm!=null)return {yAdj:(layoutOffset??0)+(contentYAdj??0),h:body};
    const vPad=textFrameVerticalPadMm(fontMm,body);
    const h=Math.max(body+2*vPad,fontMm*TEXT_FRAME_MIN_HEIGHT_EM);
    const yAdj=(layoutOffset??0)+(contentYAdj??0)+body/2-h/2;
    return {yAdj,h};
  }
  function hangingInkBackgroundMm(style,fontSizeMm,family,text){
    const pxPerMm=96/25.4,fontPx=Math.max(.1,fontSizeMm*pxPerMm);
    const ctx=window.TextMeasure?.context()||document.createElement('canvas').getContext('2d');
    ctx.font=`${style?.italic?'italic ':''}${style?.bold?'700':'400'} ${fontPx}px "${String(family||'Arial').replace(/"/g,'')}"`;
    ctx.textBaseline='hanging';
    const metrics=ctx.measureText(String(text??'')||' '),fAsc=metrics.fontBoundingBoxAscent??fontPx*.8,fDesc=metrics.fontBoundingBoxDescent??fontPx*.2;
    const aAsc=metrics.actualBoundingBoxAscent??fAsc,aDesc=metrics.actualBoundingBoxDescent??fDesc;
    return {yAdj:Math.max(0,fAsc-aAsc)/pxPerMm,h:Math.max(.1,(aAsc+aDesc)/pxPerMm)};
  }
  function textBackgroundInlineInkDyMm(style,fontSizeMm,family,text){
    if(!textShowsBackground(text))return 0;
    const pxPerMm=96/25.4,fontPx=Math.max(.1,fontSizeMm*pxPerMm),sample=String(text??'')||' ';
    const ctx=window.TextMeasure?.context()||document.createElement('canvas').getContext('2d');
    ctx.font=`${style?.italic?'italic ':''}${style?.bold?'700':'400'} ${fontPx}px "${String(family||'Arial').replace(/"/g,'')}"`;
    ctx.textBaseline='alphabetic';
    const alphabetic=ctx.measureText(sample);
    ctx.textBaseline='hanging';
    const hanging=ctx.measureText(sample);
    const ascent=alphabetic.fontBoundingBoxAscent??fontPx*.8,descent=alphabetic.fontBoundingBoxDescent??fontPx*.2;
    const cssBaseline=ascent+(fontPx-ascent-descent)/2;
    const baselineOffsetPx=alphabetic.actualBoundingBoxAscent-hanging.actualBoundingBoxAscent-cssBaseline;
    return Math.max(0,baselineOffsetPx)/pxPerMm;
  }
  function textBackgroundEditPaddingTopLiftMm(style,fontSizeMm,family,text){
    if(!textShowsBackground(text))return 0;
    const fontMm=Math.max(.1,fontSizeMm);
    const ink=hangingInkBackgroundMm(style,fontSizeMm,family,text);
    return textBackgroundInlineInkDyMm(style,fontSizeMm,family,text)+ink.yAdj*.42+fontMm*.085;
  }
  function textBackgroundViewInkNudgeEligible(el,l,text,bg){
    if(bg==='none'||!textShowsBackground(text))return false;
    if(el.native_text_layout||el.text_auto_fit||el.text_box_reserved||el.text_effect||el.text_markup||el.text_runs)return false;
    return l.lines.length===1;
  }
  function textBackgroundViewInkNudgeMm(style,fontSizeMm,family,text){
    if(!textShowsBackground(text))return {dx:0,dy:0};
    const fontMm=Math.max(.1,fontSizeMm);
    const ink=hangingInkBackgroundMm(style,fontSizeMm,family,text);
    const pad=measureLineInkPaddingMm(style,fontSizeMm,family,text);
    return {
      dx:-Math.max(0,fontMm*.074+pad.left*.066),
      dy:0,
    };
  }
  function measureLineInkPaddingMm(style,fontSizeMm,family,line){
    const pxPerMm=96/25.4,fontPx=Math.max(.1,fontSizeMm*pxPerMm);
    const ctx=window.TextMeasure?.context()||document.createElement('canvas').getContext('2d');
    ctx.font=`${style?.italic?'italic ':''}${style?.bold?'700':'400'} ${fontPx}px "${String(family||'Arial').replace(/"/g,'')}"`;
    ctx.textBaseline='hanging';
    const metrics=ctx.measureText(String(line??'')||' ');
    const left=(metrics.actualBoundingBoxLeft??0)/pxPerMm;
    const right=(metrics.actualBoundingBoxRight??0)/pxPerMm;
    const italicPad=style?.italic?Math.max(0,fontSizeMm*Math.tan(Math.abs(TEXT_SLANT_SKEW_DEG)*Math.PI/180)*.35):0;
    return {left:Math.max(0,left)+italicPad,right:Math.max(0,right)};
  }
  // A text object without wrap or Auto Fit has a frame and background that hug its ink, with the padding of the text editor.
  // The readable text of a barcode has a box of its own instead (text_box_reserved): that padding would cover the bars above it.
  function textBackgroundHugsInk(el,l,text){
    return !el.native_text_layout&&!el.text_wrap&&!el.text_auto_fit&&!el.text_box_reserved&&l.lines.length===1&&textShowsBackground(text);
  }
  // SVG slants an upright font. Shearing the four corners of its rectangular
  // metrics includes empty space above rounded letters. Measure the two ink
  // edges in em units, keeping the scratch canvas bounded even for long lines.
  const slantedEdges=new Map();
  let slantedContext;
  function slantedLineInk(el,family,line){
    const em=96,w=4*em,h=3*em;
    if(!slantedContext){
      const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
      slantedContext=canvas.getContext('2d',{willReadFrequently:true});
      document.fonts?.addEventListener?.('loadingdone',()=>slantedEdges.clear());
    }
    const ctx=slantedContext;
    if(!ctx?.getImageData||!ctx.setTransform||!textHasInk(line))return null;
    const font=`${el.small_caps?'small-caps ':''}${el.bold?'700':'400'} ${em}px "${String(family||'Arial').replace(/"/g,'')}"`;
    const key=font+'\n'+line;
    if(slantedEdges.has(key))return slantedEdges.get(key);
    ctx.font=font;ctx.textBaseline='hanging';
    const metrics=ctx.measureText(line),start=Math.floor(-metrics.actualBoundingBoxLeft)-em,end=Math.ceil(metrics.actualBoundingBoxRight)+em;
    if(!Number.isFinite(start+end))return null;
    let left=Infinity,right=-Infinity;
    for(const x0 of end-start>w?[start,end-w]:[start]){
      ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,w,h);
      ctx.setTransform(1,0,Math.tan(TEXT_SLANT_SKEW_DEG*Math.PI/180),1,-x0,em);
      ctx.fillText(line,0,0);
      const pixels=ctx.getImageData(0,0,w,h).data;
      for(let i=3;i<pixels.length;i+=4)if(pixels[i]>=32){
        const x=x0+((i-3)/4)%w;
        left=Math.min(left,x);right=Math.max(right,x+1);
      }
    }
    if(!(right>left))return null;
    const result={left:left/em,right:right/em,advance:metrics.width/em};
    if(line.length<=1024){
      if(slantedEdges.size>=128)slantedEdges.delete(slantedEdges.keys().next().value);
      slantedEdges.set(key,result);
    }
    return result;
  }
  function formattedTextBackgroundBox(el,l,text){
    if(!textBackgroundHugsInk(el,l,text))return {yAdj:0,h:l.h,leftPad:0,rightPad:0,w:l.w};
    const chrome=textSelectionChromeOutsetMm(l.fontSize);
    const content=textVerticalContentBoxMm(el,l.fontSize,l.family,l.lines[0],null);
    const frame=textSelectionFrameVerticalBox(l.fontSize,content.yAdj,content.h,l.offset,null);
    const inset=Math.max(0,Number.isFinite(Number(el.selection_top_inset_mm))?Number(el.selection_top_inset_mm):8*25.4/96);
    const bottomInset=Math.max(0,Number.isFinite(Number(el.selection_bottom_inset_mm))?Number(el.selection_bottom_inset_mm):0);
    const pad=measureLineInkPaddingMm(el,l.fontSize,l.family,l.lines[0]);
    const scale=l.widthScale??1;
    const leftPad=pad.left*scale,rightPad=pad.right*scale;
    const w=Math.max(.1,leftPad+rightPad)+2*chrome;
    return {yAdj:frame.yAdj-inset,h:frame.h+inset+bottomInset,leftPad,rightPad,chromeOutset:chrome,w};
  }
  function formattedTextBackgroundRect(el,l,x,bgBox){
    const w=bgBox.w??l.w,chrome=bgBox.chromeOutset??0,align=el.text_align||'left';
    if(el.italic&&!el.letter_spacing_mm&&textBackgroundHugsInk(el,l,l.lines[0])){
      const line=l.lines[0],ink=slantedLineInk(el,l.family,line);
      if(ink){
        const bg=el.text_inverse?'#000':el.text_background||'none';
        const nudge=textBackgroundViewInkNudgeEligible(el,l,line,bg)?textBackgroundViewInkNudgeMm(el,l.fontSize,l.family,line).dx:0;
        const anchor=align==='right'?1:align==='center'?.5:0,scale=l.fontSize*l.widthScale;
        return {x:x+nudge+anchor*l.w+(ink.left-anchor*ink.advance)*scale,w:(ink.right-ink.left)*scale,slanted:true};
      }
    }
    if(!el.italic&&textBackgroundHugsInk(el,l,l.lines[0])){
      const pxPerMm=96/25.4,measure=window.TextMeasure?.context()||document.createElement('canvas').getContext('2d');
      measure.font=`${el.italic?'italic ':''}${el.bold?'700':'400'} ${l.fontSize*pxPerMm}px "${String(l.family||'Arial').replace(/"/g,'')}"`;
      const line=l.lines[0]||' ',metrics=measure.measureText(line),advance=l.widthOf(line),bearing=(Number(metrics.actualBoundingBoxLeft)||0)/pxPerMm*l.widthScale;
      const anchor=align==='right'||align==='end'?l.w:align==='center'||align==='middle'?l.w/2:0;
      const offset=align==='right'||align==='end'?advance:align==='center'||align==='middle'?advance/2:0;
      const nudge=textBackgroundViewInkNudgeMm(el,l.fontSize,l.family,line).dx;
      const inkWidth=(Number(metrics.actualBoundingBoxLeft)+Number(metrics.actualBoundingBoxRight))/pxPerMm*l.widthScale;
      return {x:x+anchor-offset+nudge-bearing,w:Number.isFinite(inkWidth)&&inkWidth>0?inkWidth:advance};
    }
    if(align==='right')return {x:x+l.w-w,w};
    if(align==='center')return {x:x+(l.w-w)/2,w};
    return {x:x-bgBox.leftPad-chrome,w};
  }
  function formattedTextLayout(el, text) {
    const size=Math.max(.1,(Number(el.font_size_pt)||9)*25.4/72),fontSize=size*(el.script==='sub'||el.script==='super'?.7:1);
    const hasInk=textHasInk(text);
    const measure=window.TextMeasure?.context()||document.createElement('canvas').getContext('2d');
    const family=el.font_family||'Arial';
    measure.font=`${el.italic?'italic ':''}${el.bold?'700':'400'} ${fontSize*96/25.4}px "${family.replace(/"/g,'')}"`;
    const widthScale=Math.max(.1,Math.min(5,(Number(el.text_width_percent)||100)/100));
    const measureFont=measure.font;
    const rawWidthOf=s=>(window.TextMeasure?window.TextMeasure.width(measureFont,s):measure.measureText(s).width)*25.4/96,widthOf=s=>rawWidthOf(s)*widthScale;
    const boxW=Math.max(1,Number(el.text_box_width_mm)||30),lines=[];
    for(const paragraph of String(text||' ').split('\n')){
      if(!el.text_wrap){lines.push(paragraph);continue;}
      if(el.native_text_layout){
        let line='';
        for(const word of paragraph.match(/\S+\s*|\s+/gu)||['']){
          if(line.trim()&&widthOf(line+word.trimEnd())>boxW){lines.push(line.trimEnd());line=word.trimStart();}else line+=word;
        }
        lines.push(line.trimEnd());continue;
      }
      const chars=window.TextMeasure?window.TextMeasure.graphemes(paragraph):fallbackSegmenter?[...fallbackSegmenter.segment(paragraph)].map(part=>part.segment):Array.from(paragraph);let line='';for(const char of chars){if(line&&widthOf(line+char)>boxW){const split=line.search(/\s+\S*$/u);if(split>0){lines.push(line.slice(0,split));line=line.slice(split).trimStart();}else {lines.push(line.trimEnd());line='';}}line+=char;}lines.push(line.trimEnd());
    }
    const naturalW=Math.max(.1,...lines.map(rawWidthOf)),naturalWidth=naturalW*widthScale;
    const caretMm=Math.max(.1,fontSize*.35);
    const inkW=Math.max(naturalWidth,.1);
    const alignNorm=String(el.text_align||'left').toLowerCase();
    const alignUsesBox=['center','middle','right','end','justify','distributed'].includes(alignNorm);
    let w;
    if(el.text_auto_fit)w=boxW;
    else if(el.text_wrap)w=Math.max(boxW,inkW);
    else if(el.text_fixed_width||alignUsesBox)w=Math.max(boxW,inkW);
    else w=hasInk?inkW:Math.max(inkW,caretMm);
    const native=el.native_text_layout,metricLine=native?Number(native.line_height_em)*fontSize:fontSize;
    const rawHeight=native?metricLine*lines.length:fontSize*(1+(lines.length-1)*Math.max(.8,Number(el.line_spacing)||1.2)),boxHeight=Number(el.text_box_height_mm)||0;
    const needsWidthFit=!el.text_wrap&&naturalWidth>w+1e-4;
    const scale=(el.text_auto_fit||needsWidthFit)?Math.min(1,w/naturalWidth,boxHeight>0?boxHeight/rawHeight:1):1;
    const spacing=native?Number(native.line_height_em):Math.max(.8,Number(el.line_spacing)||1.2),naturalH=native?metricLine*scale*lines.length:fontSize*scale*(1+(lines.length-1)*spacing);
    // In the box reserved for the readable text of a barcode (hri_box_height_mm) middle and bottom have room to move in.
    const reserveHeight=el.text_box_reserved||el.vertical_align==='middle'||el.vertical_align==='bottom';
    const h=(el.text_wrap||el.text_auto_fit||reserveHeight||!hasInk)?Math.max(naturalH,boxHeight):Math.max(naturalH,.1);
    const offset=el.vertical_align==='bottom'?h-naturalH:el.vertical_align==='middle'?(h-naturalH)/2:0;
    return {lines,w,h,fontSize:fontSize*scale,spacing,offset,family,widthOf,widthScale,supOffset:el.script==='sub'?size*.25:0,baseline:native?fontSize*scale*Number(native.ascent_em):0};
  }
  function nativeTextOrigin(el,layout,x,y){
    if(!el.native_text_layout)return{x,y};
    const anchors={TopLeft:[0,0],TopCenter:[.5,0],TopRight:[1,0],CenterLeft:[0,.5],Center:[.5,.5],CenterRight:[1,.5],BottomLeft:[0,1],BottomCenter:[.5,1],BottomRight:[1,1]},point=anchors[el.native_text_layout.reference_point]||anchors.TopLeft;
    return{x:x-layout.w*point[0],y:y-layout.h*point[1]};
  }
  function textBoxFrame(el,x,y,w,h){return el.text_box_border?`<rect data-text-box="true" x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#9ccc9c" stroke-width="0.3"/>`:'';}
  function parseMarkup(kind,raw){
    const source=String(raw??''),ranges=[];let text='';
    const push=(chunk,style)=>{const start=text.length;text+=chunk;if(chunk&&(style.bold||style.italic))ranges.push({start,end:text.length,...style});};
    if(kind==='rtf'){let bold=false,italic=false,i=0;const body=source.replace(/^{\\rtf1?/i,'').replace(/}$/,'');while(i<body.length){if(body[i]==='\\'){const word=/^\\([a-z]+)(-?\d+)? ?/i.exec(body.slice(i));if(word){const name=word[1].toLowerCase();if(name==='b')bold=word[2]!=='0';else if(name==='i')italic=word[2]!=='0';else if(name==='par')push('\n',{});i+=word[0].length;continue;}i++;continue;}if(body[i]==='{'||body[i]==='}'){i++;continue;}let chunk='';while(i<body.length&&body[i]!=='\\'&&body[i]!=='{'&&body[i]!=='}')chunk+=body[i++];push(chunk,{bold,italic});}return {text:text||' ',ranges};}
    if(kind==='xaml'){const blocks=[...source.matchAll(/<(Bold|Italic|Run|TextBlock|Span)\b([^>]*)>([\s\S]*?)<\/\1>/gi)];if(!blocks.length)return {text:source.replace(/<[^>]+>/g,'')||' ',ranges};for(const block of blocks){const tag=block[1].toLowerCase(),inner=block[3].replace(/<[^>]+>/g,'');push(inner,{bold:tag==='bold'||/FontWeight\s*=\s*"Bold"/i.test(block[2]),italic:tag==='italic'||/FontStyle\s*=\s*"Italic"/i.test(block[2])});}return {text:text||' ',ranges};}
    let bold=false,italic=false,i=0;while(i<source.length){if(source[i]==='<'){const tag=/^<\/?([a-z0-9]+)\b[^>]*>/i.exec(source.slice(i));if(tag){const name=tag[1].toLowerCase(),close=tag[0][1]==='/';if(name==='br')push('\n',{});else if(name==='b'||name==='strong')bold=!close;else if(name==='i'||name==='em')italic=!close;i+=tag[0].length;continue;}}let chunk='';while(i<source.length&&source[i]!=='<')chunk+=source[i++];push(chunk,{bold,italic});}return {text:text||' ',ranges};
  }
  function effectPose(name,t){
    const s=Math.sin(t*Math.PI),s2=Math.sin(t*Math.PI*2),circle=-Math.PI/2+t*Math.PI*2;
    const poses={
      'Arch up':{x:t,y:.78-s*.55,rot:(t-.5)*62,scale:1},
      'Arch down':{x:t,y:.22+s*.55,rot:(t-.5)*-62,scale:1},
      'Circle':{x:.5+Math.cos(circle)*.34,y:.5+Math.sin(circle)*.36,rot:circle*180/Math.PI+90,scale:.72},
      'Button':{x:t,y:.62-s*.38,rot:(t-.5)*36,scale:.75+s*.55},
      'Wave 1':{x:t,y:.5+s2*.32,rot:Math.cos(t*Math.PI*2)*32,scale:1},
      'Wave 2':{x:t,y:.5+Math.sin(t*Math.PI*3)*.28,rot:Math.cos(t*Math.PI*3)*28,scale:1},
      'Slant up':{x:t,y:.78-t*.5,rot:-32,scale:1},
      'Slant down':{x:t,y:.28+t*.5,rot:32,scale:1},
      'Fade right':{x:t,y:.55,rot:0,scale:1.35-t*.85},
      'Fade left':{x:t,y:.55,rot:0,scale:.5+t*.85},
      'Fade up':{x:t,y:.78-t*.42,rot:0,scale:1.3-t*.75},
      'Fade down':{x:t,y:.3+t*.42,rot:0,scale:.55+t*.75},
      'Inflate':{x:t,y:.55,rot:0,scale:.55+s*.9},
      'Deflate':{x:t,y:.55,rot:0,scale:1.25-s*.75},
      'Curve up':{x:t,y:.72-s*.42,rot:(t-.5)*42,scale:1},
      'Curve down':{x:t,y:.28+s*.42,rot:(t-.5)*-42,scale:1}
    };
    return poses[name]||{x:t,y:.5,rot:0,scale:1};
  }
  function effectPoint(name,t,w,h){
    if(name==='Circle'){const ang=-Math.PI/2+t*Math.PI*2;return {x:w/2+Math.cos(ang)*w*(32/92),y:h/2+Math.sin(ang)*h*(15/46),rot:ang*180/Math.PI+90,opacity:1,scale:1};}
    const p=effectPose(name,t);return {x:w*(.08+p.x*.84),y:h*(.12+p.y*.76),rot:p.rot,opacity:1,scale:p.scale};
  }
  function effectGlyphSize(w,h,count,name){if(name==='Circle')return h*(7/46);const n=Math.max(1,count);return Math.min(h*.22,(w*.78)/n);}
  function effectSampleT(name,index,count){if(count<=1)return .5;return name==='Circle'?(index+.5)/count:index/(count-1);}
  function renderEffectText(el,text,x,y){
    const chars=Array.from(String(text||'AaBbCc')),w=Math.max(4,Number(el.text_box_width_mm)||28),h=Math.max(4,Number(el.text_box_height_mm)||14),size=effectGlyphSize(w,h,chars.length,el.text_effect),color=el.text_color||'#111';
    let out=textBoxFrame(el,x,y,w,h);
    let charStart=0;chars.forEach((char,index)=>{const start=charStart;charStart+=char.length;const t=effectSampleT(el.text_effect,index,chars.length),p=effectPoint(el.text_effect,t,w,h),glyph=size*(p.scale||1);out+=`<text data-char-start="${start}" x="0" y="0" font-size="${glyph}" font-family="${esc(el.font_family||'Times New Roman')}" fill="${esc(color)}" opacity="${p.opacity}" dominant-baseline="middle" text-anchor="middle" transform="translate(${x+p.x} ${y+p.y}) rotate(${p.rot})">${esc(char)}</text>`;});
    return out;
  }
  function renderFormattedText(el,text,x,y){ if(el.letter_spacing_mm)return renderFormattedTextRanges(el,text,x,y,[]);
    const l=formattedTextLayout(el,text),color=el.text_inverse?'#fff':el.text_color||'#111',bg=el.text_inverse?'#000':el.text_background||'none',ink=textHasInk(text);
    ({x,y}=nativeTextOrigin(el,l,x,y));
    const bgBox=formattedTextBackgroundBox(el,l,text);
    const bgRect=formattedTextBackgroundRect(el,l,x,bgBox);
    const viewInkNudge=textBackgroundViewInkNudgeEligible(el,l,text,bg)?textBackgroundViewInkNudgeMm(el,l.fontSize,l.family,l.lines[0]):{dx:0,dy:0};
    const bgInkDy=viewInkNudge.dy;
    let out=bg!=='none'&&textShowsBackground(text)?`<rect data-text-background="true" x="${bgRect.x}" y="${y+bgBox.yAdj}" width="${bgRect.w}" height="${bgBox.h}" fill="${esc(bg)}"/>`:'';
    if(el.stroke_color&&Number(el.thickness_mm)>0)out+=`<rect x="${x}" y="${y}" width="${l.w}" height="${l.h}" fill="none" stroke="${esc(el.stroke_color)}" stroke-width="${Number(el.thickness_mm)}"${lineDash(el)}/>`;
    out+=textBoxFrame(el,x,y,l.w,l.h);
    l.lines.forEach((line,i)=>{
      const align=el.text_align||'left',tx=x+(align==='right'?l.w:align==='center'?l.w/2:0)+(i===0?viewInkNudge.dx:0),anchor=align==='right'?'end':align==='center'?'middle':'start';
      const justify=(align==='distributed'||(align==='justify'&&i<l.lines.length-1))&&Array.from(line).length>1?` textLength="${l.w}" lengthAdjust="spacing"`:'';
      const decorations=[el.underline?'underline':'',el.strike?'line-through':''].filter(Boolean).join(' ')||'none',stroke=el.text_outline?` stroke="${esc(el.text_outline_color||'#111111')}" stroke-width="${Math.max(.01,Number(el.text_outline_width_pt)||.5)*25.4/72}" paint-order="stroke fill" stroke-linejoin="round"`:'';
      const transform=svgTextPresentationTransform(el, tx, l.widthScale);
      out+=`<text x="${tx}" y="${y+l.offset+l.supOffset+l.baseline+i*l.fontSize*l.spacing+(i===0?bgInkDy:0)}" font-size="${l.fontSize}" font-family="${esc(l.family)}" font-weight="${el.bold?'700':'400'}" font-style="${svgFontStyle(el)}" font-variant="${el.small_caps?'small-caps':'normal'}" text-decoration="${decorations}" text-anchor="${anchor}" dominant-baseline="${el.native_text_layout?'alphabetic':'hanging'}" opacity="${el.text_opacity??1}" fill="${esc(color)}"${stroke}${transform}${justify}>${esc(line)||' '}</text>`;
    });return out;
  }
  // Script text reserves the normal line's metrics while positioning each run on a shared baseline.
  const textHasScript=el=>['sub','super'].includes(el?.script)||(el?.text_runs||[]).some(r=>Object.hasOwn(r,'script'));
  function scriptTextLayout(el,text,ranges=el.text_runs||[]){
    const ctx=window.TextMeasure?.context()||document.createElement('canvas').getContext('2d'),px=96/25.4,source=String(text??''),base=Math.max(.1,(Number(el.font_size_pt)||9)*25.4/72),widthScale=Math.max(.1,Math.min(5,(Number(el.text_width_percent)||100)/100)),limit=Math.max(1,Number(el.text_box_width_mm)||30),spacing=Math.max(.8,Number(el.line_spacing)||1.2);
    const setFont=(family,size,bold,italic)=>{ctx.font=`${italic?'italic ':''}${bold?'700':'400'} ${size*px}px "${family.replace(/"/g,'')}"`;};
    const metrics=(family,size,bold,italic)=>{setFont(family,size,bold,italic);const baseline=ctx.textBaseline;ctx.textBaseline='alphabetic';const m=ctx.measureText('Ag');ctx.textBaseline=baseline;return {a:(m.fontBoundingBoxAscent||size*px*.8)/px,d:(m.fontBoundingBoxDescent||size*px*.2)/px};};
    const family=el.font_family||'Arial',initial=metrics(family,base,!!el.bold,!!el.italic),newLine=(start=0)=>({items:[],width:0,a:initial.a,d:initial.d,start,end:start}),lines=[newLine()];let index=0;
    const chars=window.TextMeasure?.graphemes(source)||(typeof Intl.Segmenter==='function'?[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(source)].map(x=>x.segment):Array.from(source));
    for(const char of chars){const start=index;index+=char.length;if(char==='\n'){lines.at(-1).end=start;lines.push(newLine(index));continue;}const style=ranges.find(r=>r.start<=start&&r.end>=index)||{},baseSize=Math.max(.1,Number(style.font_size_pt||el.font_size_pt||9)*25.4/72),script=style.script??el.script??'none',size=baseSize*(['sub','super'].includes(script)?.7:1),shift=script==='sub'?baseSize*.2:script==='super'?-baseSize*.3:0,f=style.font_family||family,bold=style.bold??!!el.bold,italic=style.italic??!!el.italic,full=metrics(f,baseSize,bold,italic),m=metrics(f,size,bold,italic);setFont(f,size,bold,italic);const width=(ctx.measureText(char).width/px+(Number(el.letter_spacing_mm)||0))*widthScale;let line=lines.at(-1);if(el.text_wrap&&line.items.length&&line.width+width>limit){line=newLine(start);lines.push(line);}line.end=index;line.items.push({char,start,end:index,style,size,family:f,bold,italic,shift,a:m.a,d:m.d,x:line.width,width});line.width+=width;line.a=Math.max(line.a,full.a,m.a-shift);line.d=Math.max(line.d,full.d,m.d+shift);}
    let naturalH=0;for(const line of lines){line.top=naturalH;line.baseline=naturalH+line.a;line.height=line.a+line.d;naturalH+=line.height*spacing;}if(lines.length)naturalH-=lines.at(-1).height*(spacing-1);
    const naturalW=Math.max(.1,...lines.map(l=>l.width)),usesBox=el.text_wrap||el.text_auto_fit||['center','middle','right','end','justify'].includes(el.text_align),w=usesBox?Math.max(limit,el.text_auto_fit?0:naturalW):naturalW,boxH=Math.max(0,Number(el.text_box_height_mm)||0),fit=el.text_auto_fit?Math.min(1,limit/naturalW,boxH>0?boxH/Math.max(.1,naturalH):1):1,h=Math.max(naturalH*fit,(el.text_wrap||el.text_auto_fit)?boxH:0),offset=el.vertical_align==='bottom'?h-naturalH*fit:el.vertical_align==='middle'?(h-naturalH*fit)/2:0;
    const items=[],carets=[];for(const line of lines){const x=el.text_align==='right'||el.text_align==='end'?w-line.width*fit:el.text_align==='center'||el.text_align==='middle'?(w-line.width*fit)/2:0;for(const item of line.items)items.push({...item,x:x+item.x*fit,y:offset+(line.baseline+item.shift)*fit,size:item.size*fit,width:item.width*fit,a:item.a*fit,d:item.d*fit});carets.push({index:line.end,x:x+line.width*fit,y:offset+line.top*fit,h:line.height*fit});}return {items,carets,lines,w,h,base,widthScale,fit};
  }
  function renderScriptText(el,text,x,y,ranges){
    const outline=el.text_outline?` stroke="${esc(el.text_outline_color||'#111111')}" stroke-width="${Math.max(.01,Number(el.text_outline_width_pt)||.5)*25.4/72}" paint-order="stroke fill" stroke-linejoin="round"`:'';
    const l=scriptTextLayout(el,text,ranges);let out=textBoxFrame(el,x,y,l.w,l.h);for(const item of l.items){const s=item.style,bg=(s.text_inverse??el.text_inverse)?'#000':s.text_background||el.text_background||'none',color=(s.text_inverse??el.text_inverse)?'#fff':s.text_color||el.text_color||'#111',tx=x+item.x,ty=y+item.y,dec=[(s.underline??el.underline)?'underline':'',(s.strike??el.strike)?'line-through':''].filter(Boolean).join(' ')||'none';if(bg!=='none')out+=`<rect x="${tx}" y="${ty-item.a}" width="${item.width}" height="${item.a+item.d}" fill="${esc(bg)}"/>`;const transform=l.widthScale!==1?` transform="translate(${tx} 0) scale(${l.widthScale} 1) translate(${-tx} 0)"`:'';out+=`<text data-script-start="${item.start}" data-script-end="${item.end}" x="${tx}" y="${ty}" font-family="${esc(item.family)}" font-size="${item.size}" font-weight="${item.bold?'700':'400'}" font-style="${item.italic?'italic':'normal'}" font-variant="${el.small_caps?'small-caps':'normal'}" opacity="${el.text_opacity??1}" text-decoration="${dec}" dominant-baseline="alphabetic" fill="${esc(color)}"${outline}${transform}>${esc(item.char)}</text>`;}for(const caret of l.carets)out+=`<rect data-script-caret="${caret.index}" x="${x+caret.x}" y="${y+caret.y}" width="0" height="${caret.h}" fill="none" pointer-events="none"/>`;return out;
  }
  function drawScriptText(ctx,el,text,x,y,ranges){
    const l=scriptTextLayout(el,text,ranges);ctx.save();ctx.globalAlpha*=el.text_opacity??1;if('fontVariantCaps' in ctx)ctx.fontVariantCaps=el.small_caps?'small-caps':'normal';ctx.textBaseline='alphabetic';ctx.textAlign='left';for(const item of l.items){const s=item.style,tx=x+item.x,ty=y+item.y,bg=(s.text_inverse??el.text_inverse)?'#000':s.text_background||el.text_background||'none';ctx.font=`${item.italic?'italic ':''}${item.bold?'700':'400'} ${item.size}px "${item.family}"`;if(bg!=='none'){ctx.fillStyle=bg;ctx.fillRect(tx,ty-item.a,item.width,item.a+item.d);}ctx.fillStyle=(s.text_inverse??el.text_inverse)?'#fff':s.text_color||el.text_color||'#111';ctx.save();ctx.translate(tx,ty);ctx.scale(l.widthScale,1);if(el.text_outline){const fillStyle=ctx.fillStyle;ctx.strokeStyle=el.text_outline_color||'#111111';ctx.lineWidth=Math.max(.01,Number(el.text_outline_width_pt)||.5)*25.4/72;ctx.lineJoin='round';ctx.strokeText(item.char,0,0);ctx.fillStyle=fillStyle;}ctx.fillText(item.char,0,0);ctx.restore();ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=Math.max(.05,item.size*.05);for(const dy of [(s.underline??el.underline)?item.d*.5:null,(s.strike??el.strike)?-item.a*.4:null])if(dy!==null){ctx.beginPath();ctx.moveTo(tx,ty+dy);ctx.lineTo(tx+item.width,ty+dy);ctx.stroke();}}ctx.restore();
  }

  function formattedRangeLines(el,text,ranges){
    const base=Math.max(.1,(Number(el.font_size_pt)||9)*25.4/72),scale=Math.max(.1,Math.min(5,(Number(el.text_width_percent)||100)/100)),width=Math.max(.1,Number(el.text_box_width_mm)||30),ctx=window.TextMeasure?.context()||document.createElement('canvas').getContext('2d'),segmenter=typeof Intl!=='undefined'&&Intl.Segmenter?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null,chars=window.TextMeasure?.graphemes(String(text??''))||(segmenter?[...segmenter.segment(String(text??''))].map(item=>item.segment):Array.from(String(text??''))),result=[{items:[],width:0,height:base}],source=String(text??'');let offset=0;
    for(const char of chars){const start=offset;offset+=char.length;if(char==='\n'){result.push({items:[],width:0,height:base});continue;}const range=(ranges||[]).find(item=>item.start<=start&&item.end>=offset)||{},family=range.font_family||el.font_family||'Arial',size=Math.max(.1,Number(range.font_size_pt||el.font_size_pt||9)*25.4/72),bold=Object.hasOwn(range,'bold')?!!range.bold:!!el.bold,italic=Object.hasOwn(range,'italic')?!!range.italic:!!el.italic;ctx.font=`${italic?'italic ':''}${bold?'700':'400'} ${size*96/25.4}px "${family.replace(/"/g,'')}"`;const glyphWidth=((window.TextMeasure?window.TextMeasure.width(ctx.font,char):ctx.measureText(char).width)*25.4/96+(Number(el.letter_spacing_mm)||0))*scale;let line=result.at(-1);if(el.text_wrap&&line.items.length&&line.width+glyphWidth>width){line={items:[],width:0,height:base};result.push(line);}line.items.push({char,start,end:offset,width:glyphWidth,style:range,size,family,bold,italic});line.width+=glyphWidth;line.height=Math.max(line.height,size);}
    if(el.text_auto_fit){const widest=Math.max(.1,...result.map(line=>line.width)),naturalHeight=result.reduce((sum,line)=>sum+line.height*Math.max(.8,Number(el.line_spacing)||1.2),0),boxHeight=Number(el.text_box_height_mm)||0,fit=Math.min(1,width/widest,boxHeight>0?boxHeight/Math.max(.1,naturalHeight):1);if(fit<1){for(const line of result){line.width*=fit;line.height*=fit;for(const item of line.items){item.width*=fit;item.size*=fit;}}}}
    const spacing=Math.max(.8,Number(el.line_spacing)||1.2);
    const naturalHeight=result.reduce((sum,line)=>sum+line.height*spacing,0);
    const height=Math.max(naturalHeight,Number(el.text_box_height_mm)||0);
    return {lines:result,base,width,height,spacing,scale};
  }
  function justifyGaps(layout,line,index,text,align){
    const gaps=new Map(),last=line.items.at(-1);
    if(!last)return gaps;
    if(align!=='distributed'&&(align!=='justify'||index===layout.lines.length-1||String(text)[last.end]==='\n'))return gaps;
    const spaces=line.items.filter((item,i)=>i<line.items.length-1&&/\s/u.test(item.char));
    const targets=align!=='distributed'&&spaces.length?spaces:line.items.filter((item,i)=>i<line.items.length-1&&!/\p{Mark}/u.test(line.items[i+1].char));
    const extra=Math.max(0,layout.width-line.width)/Math.max(1,targets.length);
    for(const item of targets)gaps.set(item,extra);return gaps;
  }
  function renderFormattedTextRanges(el,text,x,y,ranges){
    if(textHasScript(el))return renderScriptText(el,text,x,y,ranges);
    const l=formattedRangeLines(el,text,ranges),align=el.text_align||'left',offset=el.vertical_align==='bottom'?l.height-l.lines.reduce((n,line)=>n+line.height*l.spacing,0):el.vertical_align==='middle'?(l.height-l.lines.reduce((n,line)=>n+line.height*l.spacing,0))/2:0;let out=textBoxFrame(el,x,y,l.width,Math.max(l.height,l.lines.reduce((n,line)=>n+line.height*l.spacing,0)));
    l.lines.forEach((line,index)=>{const gaps=justifyGaps(l,line,index,text,align);let cursor=x+(align==='right'?l.width:align==='center'?l.width/2:0),baseline=y+offset+l.lines.slice(0,index).reduce((n,item)=>n+item.height*l.spacing,0),tx=cursor-(align==='right'?line.width:align==='center'?line.width/2:0);for(const item of line.items){const color=item.style.text_inverse?'#fff':item.style.text_color||el.text_color||'#111',background=item.style.text_inverse?'#000':item.style.text_background||'none',decorations=[(item.style.underline??el.underline)?'underline':'',(item.style.strike??el.strike)?'line-through':''].filter(Boolean).join(' ')||'none',transformParts=[];if(l.scale!==1)transformParts.push(`translate(${tx} 0) scale(${l.scale} 1) translate(${-tx} 0)`);if(item.italic)transformParts.push(`skewX(${TEXT_SLANT_SKEW_DEG})`);const transform=transformParts.length?` transform="${transformParts.join(' ')}"`:'';if(background!=='none')out+=`<rect x="${tx}" y="${baseline}" width="${item.width/l.scale}" height="${item.size}" fill="${esc(background)}"${transform}/>`;out+=`<text data-char-start="${item.start}" x="${tx}" y="${baseline}" font-size="${item.size}" font-family="${esc(item.family)}" font-weight="${item.bold?'700':'400'}" font-style="${svgFontStyle(el,item.italic)}" text-decoration="${decorations}" text-anchor="start" dominant-baseline="hanging" opacity="${el.text_opacity??1}" fill="${esc(color)}"${transform}>${esc(item.char)}</text>`;tx+=item.width+(gaps.get(item)||0);}});return out;
  }
  function drawFormattedTextRangesCanvas(ctx,el,text,x,y,ranges){
    if(textHasScript(el))return drawScriptText(ctx,el,text,x,y,ranges);
    const l=formattedRangeLines(el,text,ranges),align=el.text_align||'left',totalHeight=l.lines.reduce((n,line)=>n+line.height*l.spacing,0),offset=el.vertical_align==='bottom'?l.height-totalHeight:el.vertical_align==='middle'?(l.height-totalHeight)/2:0;ctx.save();ctx.globalAlpha*=el.text_opacity??1;ctx.textBaseline='top';
    l.lines.forEach((line,index)=>{const gaps=justifyGaps(l,line,index,text,align);let tx=x+(align==='right'?l.width:align==='center'?l.width/2:0),ty=y+offset+l.lines.slice(0,index).reduce((n,item)=>n+item.height*l.spacing,0);if(align==='right')tx-=line.width;else if(align==='center')tx-=line.width/2;for(const item of line.items){const style=item.style,color=style.text_inverse?'#fff':style.text_color||el.text_color||'#111',background=style.text_inverse?'#000':style.text_background||'none';ctx.font=`${item.italic?'italic ':''}${item.bold?'700 ':'400 '}${item.size}px "${item.family}"`;ctx.fillStyle=color;ctx.save();if(l.scale!==1){ctx.translate(tx,0);ctx.scale(l.scale,1);ctx.translate(-tx,0);}if(background!=='none'){ctx.fillStyle=background;ctx.fillRect(tx,ty,item.width/l.scale,item.size);ctx.fillStyle=color;}ctx.fillText(item.char,tx,ty);const measured=ctx.measureText(item.char).width;if((style.underline??el.underline)||(style.strike??el.strike)){ctx.strokeStyle=color;ctx.lineWidth=Math.max(.05,item.size*.05);if(style.underline??el.underline){ctx.beginPath();ctx.moveTo(tx,ty+item.size);ctx.lineTo(tx+measured,ty+item.size);ctx.stroke();}if(style.strike??el.strike){ctx.beginPath();ctx.moveTo(tx,ty+item.size*.5);ctx.lineTo(tx+measured,ty+item.size*.5);ctx.stroke();}}ctx.restore();tx+=item.width+(gaps.get(item)||0);}});ctx.restore();
  }
  function drawFormattedTextCanvas(ctx,el,text,x,y){
    if(['justify','distributed'].includes(el.text_align)||el.letter_spacing_mm)return drawFormattedTextRangesCanvas(ctx,el,text,x,y,[]);
    const l=formattedTextLayout(el,text),bg=el.text_inverse?'#000':el.text_background||'none',color=el.text_inverse?'#fff':el.text_color||'#111';
    ({x,y}=nativeTextOrigin(el,l,x,y));
    const bgBox=formattedTextBackgroundBox(el,l,text);
    const bgRect=formattedTextBackgroundRect(el,l,x,bgBox);
    ctx.save();ctx.globalAlpha*=el.text_opacity??1;if(bg!=='none'&&textShowsBackground(text)){ctx.fillStyle=bg;ctx.fillRect(bgRect.x,y+bgBox.yAdj,bgRect.w,bgBox.h);}
    if(el.stroke_color&&Number(el.thickness_mm)>0){ctx.strokeStyle=el.stroke_color;ctx.lineWidth=Number(el.thickness_mm);ctx.setLineDash(LineDash.dashArray(el));ctx.strokeRect(x,y,l.w,l.h);}
    ctx.fillStyle=color;ctx.font=`${el.italic?'italic ':''}${el.bold?'700':'400'} ${l.fontSize}px "${l.family}"`;if('fontVariantCaps' in ctx)ctx.fontVariantCaps=el.small_caps?'small-caps':'normal';ctx.textBaseline=el.native_text_layout?'alphabetic':'top';
    const align=el.text_align||'left';ctx.textAlign=align==='right'?'right':align==='center'?'center':'left';
    const viewInkNudge=textBackgroundViewInkNudgeEligible(el,l,text,bg)?textBackgroundViewInkNudgeMm(el,l.fontSize,l.family,l.lines[0]):{dx:0,dy:0};
    l.lines.forEach((line,i)=>{const tx=x+(align==='right'?l.w:align==='center'?l.w/2:0)+(i===0?viewInkNudge.dx:0),ty=y+l.offset+l.supOffset+l.baseline+i*l.fontSize*l.spacing+(i===0?viewInkNudge.dy:0);ctx.save();if(l.widthScale!==1){ctx.translate(tx,0);ctx.scale(l.widthScale,1);ctx.translate(-tx,0);}if(el.italic){ctx.translate(tx,ty);ctx.transform(1,0,Math.tan(TEXT_SLANT_SKEW_DEG*Math.PI/180),1,0,0);ctx.translate(-tx,-ty);}if(el.text_outline){ctx.strokeStyle=el.text_outline_color||'#111111';ctx.lineWidth=Math.max(.01,Number(el.text_outline_width_pt)||.5)*25.4/72;ctx.lineJoin='round';ctx.strokeText(line,tx,ty);}ctx.fillText(line,tx,ty);ctx.restore();
      if(el.underline||el.strike){const width=ctx.measureText(line).width*l.widthScale,start=tx-(align==='right'?width:align==='center'?width/2:0);ctx.strokeStyle=color;ctx.lineWidth=Math.max(.05,l.fontSize*.05);ctx.setLineDash([]);for(const offset of [el.underline?l.fontSize:0,el.strike?l.fontSize*.5:0].filter(Boolean)){ctx.beginPath();ctx.moveTo(start,ty+offset);ctx.lineTo(start+width,ty+offset);ctx.stroke();}}
    });ctx.restore();
  }
  function lineDash(el){return LineDash.svgAttr(el);}
  const editorBarcodeRasterCache=new Map(),EDITOR_BARCODE_RASTER_CACHE_MAX=160;
  function editorDesignSheet(options){return !!(options?.designSheet||options?.editorPlaceholders);}
  function editorBarcodeRasterKey(parts){return parts.join('|');}
  // Only drawings on the screen lose dots to stay fast. What leaves the program (print, driver, PDF, exported image) keeps the dots
  // of the printer, or of the export: a barcode reduced to 96 dpi cannot be scanned.
  function designSheetBitmapDpi(options,dpi,widthMm,heightMm){
    if(options?.editorPlaceholders||options?.templateThumbnail)return Math.min(Number(dpi)||96,96);
    const wanted=Number(options?.exportDpi)||Number(dpi)||203,dots=mmToDots(widthMm,wanted)*mmToDots(heightMm,wanted);
    // A picture larger than the bitmap limit is drawn with the most dots that fit instead of failing.
    return dots>15e6?wanted*Math.sqrt(15e6/dots):wanted;
  }
  // The dots themselves identify a picture: two records give one object the same id, size and design text, but not the same bars.
  function bitmapInkKey(bytes){let key='';for(let i=0;i<bytes.length;i+=8192)key+=String.fromCharCode.apply(null,bytes.subarray(i,i+8192));return key;}
  function rememberEditorBarcodeRaster(key,href){
    if(editorBarcodeRasterCache.size>=EDITOR_BARCODE_RASTER_CACHE_MAX){
      const oldest=editorBarcodeRasterCache.keys().next().value;
      if(oldest!==undefined)editorBarcodeRasterCache.delete(oldest);
    }
    editorBarcodeRasterCache.set(key,href);
  }
  function bitmapRunsToEditorImage(b,x,y,wMm,hMm,fill,remember){
    if(typeof document==='undefined')return null;
    const cacheKey=remember?editorBarcodeRasterKey(['bitmap',b.width,b.height,fill,bitmapInkKey(b.bytes)]):'';
    let href=remember?editorBarcodeRasterCache.get(cacheKey):null;
    if(!href){
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,b.width);canvas.height=Math.max(1,b.height);
      const ctx=canvas.getContext('2d');
      if(!ctx||typeof ctx.fillRect!=='function'||typeof canvas.toDataURL!=='function')return null;
      ctx.fillStyle=fill;
      // A photo over a whole label has hundreds of thousands of runs: they go into one picture, not into one drawing call each.
      if(ctx.createImageData&&ctx.getImageData&&ctx.putImageData){
        ctx.fillRect(0,0,1,1);const ink=new Uint32Array(ctx.getImageData(0,0,1,1).data.buffer)[0],image=ctx.createImageData(canvas.width,canvas.height),dots=new Uint32Array(image.data.buffer);
        window.LabelBitmap.runs(b,(px,py,w)=>dots.fill(ink,py*canvas.width+px,py*canvas.width+px+w));ctx.putImageData(image,0,0);
      }else window.LabelBitmap.runs(b,(px,py,w)=>ctx.fillRect(px,py,w,1));
      href=canvas.toDataURL('image/png');
      if(remember)rememberEditorBarcodeRaster(cacheKey,href);
    }
    return `<image x="${x}" y="${y}" width="${wMm}" height="${hMm}" href="${href}" preserveAspectRatio="none" style="image-rendering:pixelated"/>`;
  }
  function moduleWidthsToEditorImage(widths,x,y,h,moduleMm,dpi,fill,cacheKey){
    if(typeof document==='undefined'||!widths?.length)return null;
    let href=editorBarcodeRasterCache.get(cacheKey);
    if(!href){
      const wMm=widths.reduce((sum,n)=>sum+(Number(n)||0),0)*moduleMm;
      const pw=Math.max(1,mmToDots(wMm,dpi)),ph=Math.max(1,mmToDots(h,dpi));
      const canvas=document.createElement('canvas');
      canvas.width=pw;canvas.height=ph;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle=fill;
      let cursor=0;
      for(let i=0;i<widths.length;i++){
        const ww=Math.max(1,Math.round((Number(widths[i])||0)*moduleMm*dpi/25.4));
        if(i%2===0)ctx.fillRect(cursor,0,ww,ph);
        cursor+=ww;
      }
      href=canvas.toDataURL('image/png');
      rememberEditorBarcodeRaster(cacheKey,href);
    }
    const wMm=widths.reduce((sum,n)=>sum+(Number(n)||0),0)*moduleMm;
    return `<image x="${x}" y="${y}" width="${wMm.toFixed(4)}" height="${h}" href="${href}" preserveAspectRatio="none" style="image-rendering:pixelated"/>`;
  }
  function barcodeBars(value, x, y, totalW, h) {
    const seedStr = value || '000';
    let bars = '';
    let cursor = x;
    let seed = 0;
    for (let i = 0; i < seedStr.length; i++) seed = (seed * 31 + seedStr.charCodeAt(i)) % 100000;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    while (cursor < x + totalW - 0.3) {
      const w = 0.25 + rnd() * 0.6;
      if (rnd() > 0.4) {
        bars += `<rect x="${cursor.toFixed(2)}" y="${y}" width="${w.toFixed(2)}" height="${h}" fill="#111"/>`;
      }
      cursor += w + 0.2;
    }
    return bars;
  }

  function qrBox(value, x, y, size, qrCache) {
    const m = qrCache && qrCache[value];
    if (m && m.size) {
      const n = m.size;
      const cell = size / n;
      let cells = `<rect x="${x}" y="${y}" width="${size}" height="${size}" fill="#fff"/>`;
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          if (m.data[r * n + c]) {
            cells += `<rect x="${(x + c * cell).toFixed(3)}" y="${(y + r * cell).toFixed(3)}" width="${(cell + 0.02).toFixed(3)}" height="${(cell + 0.02).toFixed(3)}" fill="#111"/>`;
          }
        }
      }
      return cells;
    }
    return `<rect x="${x}" y="${y}" width="${size}" height="${size}" fill="#fff" stroke="#111" stroke-width="0.2"/>` +
      `<text x="${(x + size / 2).toFixed(2)}" y="${(y + size / 2).toFixed(2)}" font-size="${(size / 6).toFixed(2)}" text-anchor="middle" dominant-baseline="middle" fill="#94a3b8">QR</text>`;
  }
  function matrixBox(matrix,x,y,size){
    let cells=`<rect x="${x}" y="${y}" width="${size}" height="${size}" fill="#fff"/>`;
    for(let row=0;row<matrix.height;row++)for(let column=0;column<matrix.width;column++)if(matrix.data[row*matrix.width+column])cells+=`<rect x="${(x+column*size/matrix.width).toFixed(3)}" y="${(y+row*size/matrix.height).toFixed(3)}" width="${(size/matrix.width+.02).toFixed(3)}" height="${(size/matrix.height+.02).toFixed(3)}" fill="#111"/>`;
    return cells;
  }

  function hriInkHeight(el,text,dpi){
    const hri=zebraHri(el,dpi),ctx=document.createElement('canvas').getContext('2d');
    ctx.font=`${hri.hMm*96/25.4}px "Arial Narrow", Arial, Helvetica, sans-serif`;ctx.textBaseline='hanging';
    const descent=ctx.measureText(String(text)).actualBoundingBoxDescent;
    return Number.isFinite(descent)&&descent>0?descent*25.4/96:hri.hMm;
  }
  function hriText(x, w, y, barH, text, el, dpi) {
    const hri = zebraHri(el, dpi);
    const boxHeight=Math.max(hri.hMm,Number(el.hri_box_height_mm)||hri.hMm),alignment=el.vertical_align||'top';
    const alignOffset=(boxHeight-hri.hMm)*(alignment==='middle'?.5:alignment==='bottom'?1:0);
    const ty = y + barH + hri.gapMm + Math.max(-hri.gapMm, Number(el.hri_offset_mm) || 0);
    if(el.font_family||el.bold||el.italic||el.underline||el.text_wrap)return renderFormattedText({...el,font_family:el.font_family||'Arial Narrow',font_size_pt:el.font_size_pt||hri.hMm*72/25.4,text_align:el.hri_align||el.text_align||'center',text_box_width_mm:w,text_box_height_mm:boxHeight,text_box_reserved:true},text,x,ty);
    const align=el.hri_align||el.text_align||'center',tx=align==='left'?x:align==='right'?x+w:x+w/2,anchor=align==='left'?'start':align==='right'?'end':'middle';
    const measure=document.createElement('canvas').getContext('2d');measure.font=`${hri.hMm*96/25.4}px "Arial Narrow", Arial, Helvetica, sans-serif`;
    const textWidthMm=measure.measureText(String(text)).width*25.4/96,fit=textWidthMm>w?` textLength="${w.toFixed(2)}" lengthAdjust="spacingAndGlyphs"`:'';
    const bg=el.text_inverse?'#000':el.text_background||'none',color=el.text_inverse?'#fff':el.text_color||'#111';
    const textY=ty+alignOffset;
    return `<rect data-text-background="true" x="${x}" y="${ty.toFixed(2)}" width="${w}" height="${(alignOffset+hriInkHeight(el,text,dpi)).toFixed(2)}" fill="${esc(bg)}"/><text x="${tx.toFixed(2)}" y="${textY.toFixed(2)}" font-size="${hri.hMm.toFixed(2)}" font-family="Arial Narrow, Arial, Helvetica, sans-serif" font-stretch="normal" text-anchor="${anchor}"${fit} dominant-baseline="hanging" fill="${esc(color)}">${esc(text)}</text>`;
  }

  function linearBarcode(el, dpi, data, options) {
    const x = Number(el.x_mm) || 0;
    const y = Number(el.y_mm) || 0;
    const size = symbolSize(el, dpi, data);
    const text = size.text;
    const h = size.barH;
    const moduleMm = size.moduleMm;
    let out = '', w = size.w, label = size.label;
    const inkFill=el.text_inverse?'#fff':'#111';
    // Data the symbology cannot encode: the design area marks the barcode (the reason shows on hover). Anything that
    // prints or exports (print, driver print, PDF, preview) stops with the reason instead of drawing other bars.
    const problem=(typeof window !== 'undefined' && window.Barcode?.objectDataProblem?.(el, text))||'';
    if (problem && !(options?.editorPlaceholders && options?.mode !== 'print')) throw new Error(problem);
    if (problem) {
      out=`<g data-barcode-error="true"><title>${esc(problem)}</title><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff5f5" stroke="#dc2626" stroke-width="0.3"/><path d="M${x} ${y}L${x+w} ${y+h}M${x+w} ${y}L${x} ${y+h}" fill="none" stroke="#dc2626" stroke-width="0.25"/></g>`;
    } else if (typeof window !== 'undefined' && window.Barcode) {
      let r,widths=null;
      if (el.type === 'ean13') {
        const enc=window.Barcode.encodeEAN13?.(text);
        // EAN bits are a 0/1 module string; convert to alternating bar/space run lengths.
        if(enc?.bits)widths=String(enc.bits).match(/1+|0+/g)?.map(run=>run.length)||null;
        r = window.Barcode.ean13SVG(text, x, y, h, moduleMm);
      }
      else if (el.type === 'code93'){widths=window.Barcode.encode93(text);r=window.Barcode.code93SVG(text, x, y, h, moduleMm);}
      else if (el.type === 'code39'){widths=window.Barcode.encode39(text);r=window.Barcode.code39SVG(text, x, y, h, moduleMm);}
      else{widths=window.Barcode.encode128B(text);r=window.Barcode.code128SVG(text, x, y, h, moduleMm);}
      if(editorDesignSheet(options)&&!options?.liveGesture&&widths?.length){
        const cacheKey=editorBarcodeRasterKey(['linear',el.type,text,moduleMm,h,dpi,inkFill,widths.join(',')]);
        const image=moduleWidthsToEditorImage(widths,x,y,h,moduleMm,dpi,inkFill,cacheKey);
        if(image){out=image;w=widths.reduce((sum,n)=>sum+(Number(n)||0),0)*moduleMm;}
      }else if (r) { out = r.svg; w = r.width; if (r.digits) label = r.digits; }
    }
    if (!out) {
      out = barcodeBars(text, x, y, w, h);
    }
    label=data?.['$qlabel.sources']?.objects?.[el.id]?.hriText??label;
    if(el.text_inverse)out=out.replace(/fill="(?:#111|#000|black)"/g,'fill="#fff"');
    const showText=el.show_text!==false,hri=zebraHri(el,dpi),offset=Math.max(-hri.gapMm,Number(el.hri_offset_mm)||0);
    const textY=y+h+hri.gapMm+offset,textHeight=showText?(el.font_family?size.hriBoxHeight:hriInkHeight(el,label,dpi)+(size.hriBoxHeight-hri.hMm)*(el.vertical_align==='middle'?.5:el.vertical_align==='bottom'?1:0)):0;
    const bg=el.text_inverse?'#000':el.text_background||'none';
    if(bg!=='none'){
      const textOnly=el.barcode_fill_scope==='text'&&showText,bgY=textOnly?textY:y,bgH=textOnly?textHeight:(showText?Math.max(h,textY-y+textHeight):h);
      out=`<rect data-barcode-background="true" data-fill-scope="${textOnly?'text':'all'}" x="${x}" y="${bgY}" width="${w}" height="${bgH}" fill="${esc(bg)}"/>`+out;
    }
    if(showText)out += `<g data-barcode-hri="true">${hriText(x, w, y, h, label, el, dpi)}</g>`;
    return out;
  }

  function tableAxisLengths(items, total) {
    if(window.TableTools?.lengths)return window.TableTools.lengths(items,total);
    const minOf=item=>Math.max(Number(item.min)||.1,Number(item.contentMin)||0),maxOf=item=>Math.max(minOf(item),Number(item.max)||254);
    const fixed=items.reduce((n,item)=>n+(item.mode==='Fixed'?Math.max(minOf(item),Math.min(maxOf(item),Number(item.size)||minOf(item))):0),0);
    const weight=items.reduce((n,item)=>n+(item.mode==='Auto'?Number(item.weight)||0:0),0);
    const sizes=items.map(item=>item.mode==='Fixed'?Math.max(minOf(item),Math.min(maxOf(item),Number(item.size)||minOf(item))):Math.max(minOf(item),Math.min(maxOf(item),(total-fixed)*(Number(item.weight)||0)/Math.max(1,weight))));
    const sum=sizes.reduce((total,size)=>total+size,0);
    if(sum>total)return sizes.map(size=>size*total/sum);
    if(sum<total&&sizes.length)sizes[sizes.length-1]+=total-sum;
    return sizes;
  }

  function renderTableSVG(el,data,options) {
    if(window.TableTools?.ensureContentFits?.(el)&&!options?.interactive)window.TableTools.bake(el,data);
    const model=el.table_model,rows=model.rows||[],columns=model.columns||[],values=model.values||[];
    const width=Math.max(.1,Number(el.width_mm)||1),height=Math.max(.1,Number(el.height_mm)||1);
    const rowHeights=tableAxisLengths(rows,height),columnWidths=tableAxisLengths(columns,width),resolvedValues=values.map(row=>row.map(value=>window.ObjectData.resolve({text:value},data||{})));
    const padding=Math.max(0,Number(model.padding)||0),fontSize=Math.max(.1,Number(model.fontSize)||3);
    const borderWidth=Math.max(.01,Number(model.stroke)||.35),fill=esc(el.text_inverse?'#000':model.fill||'#fff'),border=esc(model.border||'#000');
    let markup=`<rect x="${el.x_mm}" y="${el.y_mm}" width="${width}" height="${height}" fill="${fill}"/>`;
    let y=0;
    for(let r=0;r<rowHeights.length;r++){
      let x=0;
      for(let c=0;c<columnWidths.length;c++){
        const cellWidth=columnWidths[c],cellHeight=rowHeights[r],style=window.TableDesign.cell(model,r,c),cellStyle=model.cellStyles?.[r+','+c]||{},cellFontSize=Math.max(.1,Number(style.fontSize)||fontSize),rowAlign=String(style.verticalAlign||rows[r]?.align||el.vertical_align||'top').toLowerCase(),columnAlign=String(style.align||columns[c]?.align||el.text_align||'left').toLowerCase(),bold=Object.prototype.hasOwnProperty.call(cellStyle,'bold')?!!cellStyle.bold:!!(style.bold||el.bold),italic=Object.prototype.hasOwnProperty.call(cellStyle,'italic')?!!cellStyle.italic:!!el.italic,underline=Object.prototype.hasOwnProperty.call(cellStyle,'underline')?!!cellStyle.underline:!!el.underline,strike=Object.prototype.hasOwnProperty.call(cellStyle,'strike')?!!cellStyle.strike:!!el.strike;
        const anchor=columnAlign==='center'?'middle':columnAlign==='right'||columnAlign==='end'?'end':'start';
        markup+=`<rect x="${Number(el.x_mm)+x}" y="${Number(el.y_mm)+y}" width="${cellWidth}" height="${cellHeight}" fill="${esc(style.fill)}"/>`;
        const cellText=String(resolvedValues[r]?.[c]||''),cellRuns=model.cellTextStyles?.[r+','+c],textSpec={...el,font_family:style.fontFamily||el.font_family||'Arial',font_size_pt:cellFontSize*72/25.4,text_wrap:cellStyle.text_wrap??el.text_wrap??true,text_auto_fit:cellStyle.text_auto_fit??el.text_auto_fit??false,letter_spacing_mm:style.letter_spacing_mm||0,text_opacity:style.text_opacity??1,text_color:style.color,bold,italic,underline,strike,text_background:"none",text_box_width_mm:Math.max(.1,cellWidth-2*padding),text_box_height_mm:Math.max(.1,cellHeight-2*padding),text_align:columnAlign==='center'?'center':columnAlign==='right'||columnAlign==='end'?'right':columnAlign==='justify'?'justify':'left',vertical_align:rowAlign==='middle'||rowAlign==='center'?'middle':rowAlign==='bottom'||rowAlign==='end'?'bottom':'top'},text=cellRuns?.length?renderFormattedTextRanges(textSpec,cellText,padding,padding,cellRuns):renderFormattedText(textSpec,cellText,padding,padding);
        const cellMarkup=model.errors?.clip?`<svg x="${el.x_mm+x}" y="${el.y_mm+y}" width="${cellWidth}" height="${cellHeight}" viewBox="0 0 ${cellWidth} ${cellHeight}" overflow="hidden">${text}</svg>`:`<g transform="translate(${el.x_mm+x} ${el.y_mm+y})">${text}</g>`;
        markup+=`<g data-table-cell="${r},${c}">${cellMarkup}</g>`;x+=cellWidth;
      }
      y+=rowHeights[r];
    }
    for(const edge of window.TableDesign.edges(model,columnWidths,rowHeights)){
      const clamp=(v,max)=>Math.max(edge.width/2,Math.min(max-edge.width/2,v)),x0=Number(el.x_mm)||0,y0=Number(el.y_mm)||0;
      markup+=`<path d="M ${x0+clamp(edge.x1,width)} ${y0+clamp(edge.y1,height)} L ${x0+clamp(edge.x2,width)} ${y0+clamp(edge.y2,height)}" fill="none" stroke="${edge.style==='Erase'?'none':esc(edge.color)}" stroke-width="${edge.width}" stroke-dasharray="${window.TableDesign.dash(edge.style,edge.width).join(' ')}"/>`;
    }
    return markup;
  }

  function updateTableSVG(host,el,data,resizeCache){
    const m=el.table_model,rows=m.rows||[],columns=m.columns||[],width=Number(el.width_mm),height=Number(el.height_mm),x0=Number(el.x_mm)||0,y0=Number(el.y_mm)||0;
    const content=host.firstElementChild?.localName==='g'?host.firstElementChild:host;
    let nodes=host._tableLiveNodes;
    if(!nodes||nodes.content!==content){
      nodes={content,rects:[...content.querySelectorAll(':scope > rect')],cells:[...content.querySelectorAll(':scope > g[data-table-cell]')],paths:[...content.querySelectorAll(':scope > path')]};host._tableLiveNodes=nodes;
    }
    if(nodes.cells.length!==rows.length*columns.length||nodes.rects.length!==nodes.cells.length+1)return false;
    const attr=(node,key,value)=>{const next=String(value);if(node.getAttribute(key)!==next)node.setAttribute(key,next);};
    const rectangle=(node,x,y,w,h)=>{attr(node,'x',x);attr(node,'y',y);attr(node,'width',w);attr(node,'height',h);};
    const ws=tableAxisLengths(columns,width),hs=tableAxisLengths(rows,height),pad=Math.max(0,Number(m.padding)||0),font=Math.max(.1,Number(m.fontSize)||3);
    if(content!==host)attr(content,'transform',`rotate(${Number(el.rotation_deg)||0} ${x0+width/2} ${y0+height/2})`);
    rectangle(nodes.rects[0],x0,y0,width,height);
    let y=0,n=0;
    for(let r=0;r<rows.length;r++){
      let x=0;
      for(let c=0;c<columns.length;c++,n++){
        rectangle(nodes.rects[n+1],x0+x,y0+y,ws[c],hs[r]);
        const body=nodes.cells[n].firstElementChild;
        if(body.localName==='svg'){rectangle(body,x0+x,y0+y,ws[c],hs[r]);attr(body,'viewBox',`0 0 ${ws[c]} ${hs[r]}`);}else attr(body,'transform',`translate(${x0+x} ${y0+y})`);
        const previous=resizeCache?.[n];
        if(previous?.body===body&&previous.width===ws[c]&&previous.height===hs[r]){x+=ws[c];continue;}
        let spec=previous?.spec,value=previous?.value;
        if(!spec){
          const style=window.TableDesign.cell(m,r,c),overrides=m.cellStyles?.[r+','+c]||{},vertical=String(style.verticalAlign||rows[r].align||el.vertical_align||'top').toLowerCase(),align=String(style.align||columns[c].align||el.text_align||'left').toLowerCase();
          spec={...el,font_family:style.fontFamily||el.font_family||'Arial',font_size_pt:(Number(style.fontSize)||font)*72/25.4,text_wrap:overrides.text_wrap??el.text_wrap??true,text_auto_fit:overrides.text_auto_fit??el.text_auto_fit??false,letter_spacing_mm:style.letter_spacing_mm||0,text_opacity:style.text_opacity??1,text_color:style.color,bold:Object.hasOwn(overrides,'bold')?!!overrides.bold:!!(style.bold||el.bold),italic:Object.hasOwn(overrides,'italic')?!!overrides.italic:!!el.italic,underline:Object.hasOwn(overrides,'underline')?!!overrides.underline:!!el.underline,strike:Object.hasOwn(overrides,'strike')?!!overrides.strike:!!el.strike,text_background:'none',text_box_width_mm:Math.max(.1,ws[c]-2*pad),text_box_height_mm:Math.max(.1,hs[r]-2*pad),text_align:align==='center'?'center':align==='right'||align==='end'?'right':align==='justify'?'justify':'left',vertical_align:vertical==='middle'||vertical==='center'?'middle':vertical==='bottom'||vertical==='end'?'bottom':'top'};
          value=String(window.ObjectData.resolve({text:m.values[r]?.[c]||''},data||{})||'');
        }
        spec.text_box_width_mm=Math.max(.1,ws[c]-2*pad);
        spec.text_box_height_mm=Math.max(.1,hs[r]-2*pad);
        if(resizeCache)resizeCache[n]={body,width:ws[c],height:hs[r],spec,value};
        const ranges=m.cellTextStyles?.[r+','+c];
        // This empty text stays at the top-left and has no size-dependent adornments.
        if(!value&&!ranges?.length&&!spec.letter_spacing_mm&&!spec.text_auto_fit
            &&!spec.native_text_layout&&spec.text_align==='left'&&spec.vertical_align==='top'
            &&!spec.text_box_border&&!(spec.stroke_color&&Number(spec.thickness_mm)>0)){
          x+=ws[c];
          continue;
        }
        if(ranges?.length||spec.letter_spacing_mm||spec.native_text_layout){
          const markup=ranges?.length
            ?renderFormattedTextRanges(spec,value,pad,pad,ranges)
            :renderFormattedText(spec,value,pad,pad);
          body.innerHTML=markup;
          body._liveTexts=null;
          body._liveRects=null;
          x+=ws[c];
          continue;
        }
        const layout=formattedTextLayout(spec,value);
        let textNodes=body._liveTexts||(body._liveTexts=[...body.querySelectorAll(':scope > text')]);
        if(textNodes.length!==layout.lines.length||textNodes.some((node,i)=>node.textContent!==(layout.lines[i]||' '))){body.innerHTML=renderFormattedText(spec,value,pad,pad);body._liveTexts=null;body._liveRects=null;}
        else{
          const backgrounds=body._liveRects||(body._liveRects=[...body.querySelectorAll(':scope > rect')]);
          for(const rect of backgrounds){attr(rect,'width',layout.w);attr(rect,'height',layout.h);}
          const tx=pad+(spec.text_align==='right'?layout.w:spec.text_align==='center'?layout.w/2:0);
          textNodes.forEach((node,i)=>{
            attr(node,'x',tx);
            attr(node,'y',pad+layout.offset+layout.supOffset+layout.baseline+i*layout.fontSize*layout.spacing);
            attr(node,'font-size',layout.fontSize);
            const transform=svgTextTransform(spec,tx,layout.widthScale);
            if(transform)attr(node,'transform',transform);
            if((spec.text_align==='distributed'||(spec.text_align==='justify'&&i<layout.lines.length-1))&&Array.from(layout.lines[i]).length>1)attr(node,'textLength',layout.w);
          });
        }
        x+=ws[c];
      }
      y+=hs[r];
    }
    const edges=window.TableDesign.edges(m,ws,hs);if(edges.length!==nodes.paths.length)return false;
    edges.forEach((edge,i)=>{const clamp=(v,max)=>Math.max(edge.width/2,Math.min(max-edge.width/2,v)),path=nodes.paths[i],dash=window.TableDesign.dash(edge.style,edge.width);attr(path,'d',`M ${x0+clamp(edge.x1,width)} ${y0+clamp(edge.y1,height)} L ${x0+clamp(edge.x2,width)} ${y0+clamp(edge.y2,height)}`);attr(path,'stroke-width',edge.width);attr(path,'stroke',edge.style==='Erase'?'none':edge.color);attr(path,'stroke-dasharray',dash.length?dash.join(' '):'');});
    return true;
  }

  // Zebra printers are black and white only: any stored colour is drawn as black or white.
  const MONO_FIELDS=['text_color','text_background','stroke_color','fill_color','text_outline_color'];
  function monoColor(value){
    if(typeof value!=='string')return value;
    const v=value.trim().toLowerCase();
    if(v===''||v==='none'||v==='transparent')return value;
    let r,g,b,m;
    if((m=/^#([0-9a-f]{3})$/.exec(v)))[r,g,b]=m[1].split('').map(c=>parseInt(c+c,16));
    else if((m=/^#([0-9a-f]{6})$/.exec(v)))[r,g,b]=[0,2,4].map(i=>parseInt(m[1].slice(i,i+2),16));
    else if((m=/^rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/.exec(v)))[r,g,b]=[+m[1],+m[2],+m[3]];
    else return v==='white'?'#ffffff':'#000000';
    return (0.299*r+0.587*g+0.114*b)>=128?'#ffffff':'#000000';
  }
  function prepareArtwork(el,exportColors){
    if(!el||typeof el!=='object')return el;
    if(window.FontPolicy)el=window.FontPolicy.sanitize(el);
    let copy=null;
    // Image export converts the final pixels after rasterization. Keep authored
    // colour values here, while Zebra and the editor retain their two-tone policy.
    for(const key of MONO_FIELDS){
      const value=el[key];
      if(typeof value!=='string')continue;
      if(exportColors && /^\s*(?:#[0-9a-f]{3,8}|[a-z]+|rgba?\([\d.,%\s/]+\))\s*$/i.test(value))continue;
      const mono=monoColor(value);
      if(mono!==value){copy||={...el};copy[key]=mono;}
    }
    return copy||el;
  }
  function renderElement(el, dpi, data, qrCache, options) {
    const onScreen=!!(options?.editorPlaceholders||options?.templateThumbnail)&&options?.mode!=='print';
    el=prepareArtwork(ObjectData.artwork?ObjectData.artwork(el,data,false,onScreen):el,options?.exportColors);
    const x = Number(el.x_mm) || 0;
    const y = Number(el.y_mm) || 0;
    switch (el.type) {
      case 'image': {
        if (el.placeholder) return '';
        if(el.shape_preset&&window.ShapeTools)return window.ShapeTools.render(el,x,y);
        if (el.table_model) return renderTableSVG(el,data,options);
        const styledBarcode=el.font_family&&el.barcode_spec?.show_text!==false&&el.barcode_bars,barcodeText=el.barcode_display_text||el.barcode_spec?.text||'';
        const source=styledBarcode?{...el,...el.barcode_bars}:el;
        const transparentBackground=el.transparent_background===true||el.source_format==='svg'||(!el.barcode_spec&&el.transparent_background!==false)||/^TIS Mark\s/.test(String(el.label||''))||!!el.color_image_data;
        const background=el.text_inverse?'#000':el.text_background||(transparentBackground?'none':'#fff');
        // On the page a smooth picture stands in for the print raster below. It lies on the same ground as the printed label.
        const pictureGround=background==='none'||el.text_inverse?'':`<rect data-barcode-background="true" data-fill-scope="all" x="${x}" y="${y}" width="${Number(el.width_mm)||1}" height="${Number(el.height_mm)||1}" fill="${esc(background)}"/>`;
        if(el.source_format==='svg'&&el.svg_data&&options?.mode!=='print'&&window.SvgArtwork){
          const vector=window.SvgArtwork.renderMarkup(el,x,y,Number(el.width_mm)||1,Number(el.height_mm)||1);
          if(vector)return pictureGround+vector;
        }
        if(options?.editorPlaceholders&&window.LabelBitmap&&!window.LabelBitmap.isValidRaster(source)){
          const width=Math.max(.1,Number(el.width_mm)||1),height=Math.max(.1,Number(el.height_mm)||1);
          return `<g data-invalid-bitmap="true"><title>Invalid image bitmap. Replace or remove this image.</title>${renderEditorPicturePlaceholder(x,y,width,height,el.corner_radius_mm)}</g>`;
        }
        const catalogBarHeight=window.catalogBarHeightMm?.bind(window);
        const barHeight=styledBarcode
          ? catalogBarHeight?catalogBarHeight(el,el.width_mm):Number(el.width_mm)*source.bitmap_height/source.bitmap_width
          : el.barcode_spec&&catalogBarHeight?catalogBarHeight(el,el.width_mm):Number(el.height_mm);
        const useColorPicture=options?.mode!=='print'&&!styledBarcode&&!el.shape_preset&&!el.table_model&&el.source_format!=='svg'&&el.picture_ink_preview!==true&&window.PictureColor;
        if(useColorPicture){const color=window.PictureColor.markup(el,x,y,Number(el.width_mm)||1,Number(el.height_mm)||1);if(color)return pictureGround+color;}
        if(options?.mode!=='print'&&!styledBarcode&&!el.barcode_spec&&!el.text_inverse&&!el.shape_preset&&!el.table_model&&window.PictureColor?.inkMarkup){const ink=window.PictureColor.inkMarkup(el,x,y,Number(el.width_mm)||1,Number(el.height_mm)||1);if(ink)return pictureGround+ink;}
        const rasterDpi=editorDesignSheet(options)?designSheetBitmapDpi(options,dpi,el.width_mm,barHeight):dpi;
        const b = window.LabelBitmap.raster(source, mmToDots(el.width_mm, rasterDpi), mmToDots(barHeight, rasterDpi));
        const d = rasterDpi / 25.4;
        let backgroundHeight=b.height/d,backgroundY=y;
        if(styledBarcode){const labelHeight=formattedTextLayout({...el,text_box_width_mm:Number(el.width_mm)},barcodeText).h;const textY=hriOriginMm(el,y,barHeight,labelHeight);backgroundY=el.barcode_fill_scope==='text'?textY:Math.min(y,textY);backgroundHeight=el.barcode_fill_scope==='text'?labelHeight:Math.max(y+barHeight,textY+labelHeight)-backgroundY;}
        let rects=background==='none'?'':`<rect data-barcode-background="true" data-fill-scope="${el.barcode_fill_scope==='text'?'text':'all'}" x="${x}" y="${backgroundY}" width="${b.width/d}" height="${backgroundHeight}" fill="${esc(background)}"/>`;
        const barFill=el.text_inverse?'#fff':String(el.barcode_spec?.bar_color||'#000');
        const barInk=editorDesignSheet(options)
          ?bitmapRunsToEditorImage(b,x,y,b.width/d,barHeight,barFill,!!(options?.editorPlaceholders||options?.templateThumbnail))
          :null;
        if(barInk)rects+=barInk;
        else window.LabelBitmap.runs(b, (px, py, w) => { rects += `<rect x="${x + px / d}" y="${y + py / d}" width="${w / d}" height="${1 / d}" fill="${barFill}"/>`; });
        if(styledBarcode){
          const hriSpec=window.catalogHriTextSpec?.(el,el.width_mm)||{...el,text_box_width_mm:Number(el.width_mm),text_box_height_mm:0,vertical_align:'top',text_align:el.hri_align||el.text_align||'center'};
          const labelHeight=formattedTextLayout(hriSpec,barcodeText).h;
          rects+=`<g data-barcode-hri="true">${renderFormattedText({...hriSpec,text_box_reserved:true},barcodeText,x+(Number(el.hri_h_offset_mm)||0),hriOriginMm(el,y,barHeight,labelHeight))}</g>`;
        }
        if(el.barcode_border)rects+=`<rect data-barcode-border="true" x="${x}" y="${backgroundY}" width="${b.width/d}" height="${backgroundHeight}" fill="none" stroke="${esc(el.stroke_color||'#111111')}" stroke-width="${Math.max(.01,Number(el.thickness_mm)||.2)}"/>`;
        return rects;
      }
      case 'text': {
        const text = editorSourceText(el,ObjectData.resolve(el, data));
        const scale=textScale(el),markup=el.text_markup?parseMarkup(el.text_markup,text):null,useFormatted=textUsesFormattedLayout(el),body=el.text_effect?renderEffectText(el,text,0,0):markup||el.text_runs||textHasScript(el)?renderFormattedTextRanges({...el,font_family:el.font_family||'Arial',text_wrap:textHasScript(el)?!!el.text_wrap:el.text_wrap!==false},markup?.text||text,0,0,markup?.ranges||el.text_runs):useFormatted?renderFormattedText({...el,font_family:el.font_family||'Arial',font_size_pt:el.font_size_pt||Math.max(1,(Number(el.height_mm)||3)*.9*72/25.4)},text,0,0):(()=>{const {fontSize,naturalWidth}=zebraTextStyle(el,dpi,text),color=el.text_inverse?'#fff':el.text_color||'#111',bg=el.text_inverse?'#000':el.text_background||'none',align=el.text_align||'left',boxW=Math.max(naturalWidth,Number(el.text_box_width_mm)||naturalWidth),tx=align==='right'?boxW:align==='center'?boxW/2:0,anchor=align==='right'?'end':align==='center'?'middle':'start',slant=el.italic?` transform="skewX(${TEXT_SLANT_SKEW_DEG})"`:'';const zebraPad=textShowsBackground(text)?measureLineInkPaddingMm(el,fontSize,'Arial, Helvetica, sans-serif',text):{left:0,right:0};
const zebraContent=textShowsBackground(text)?textVerticalContentBoxMm(el,fontSize,'Arial, Helvetica, sans-serif',text):{yAdj:0,h:fontSize};
const zebraFrame=textSelectionFrameVerticalBox(fontSize,zebraContent.yAdj,zebraContent.h,0);
const zebraSpanW=Math.max(.1,zebraPad.left+zebraPad.right);
const zebraBgW=zebraSpanW;
const zebraBgX=align==='right'?boxW-zebraSpanW:align==='center'?(boxW-zebraSpanW)/2:-zebraPad.left;
const zebraBgY=zebraFrame.yAdj,zebraBgH=zebraFrame.h;
const zebraViewNudge=bg!=='none'&&textShowsBackground(text)?textBackgroundViewInkNudgeMm(el,fontSize,'Arial, Helvetica, sans-serif',text):{dx:0,dy:0};
return `${bg!=='none'&&textShowsBackground(text)?`<rect data-text-background="true" x="${zebraBgX.toFixed(2)}" y="${zebraBgY.toFixed(2)}" width="${zebraBgW.toFixed(2)}" height="${zebraBgH.toFixed(2)}" fill="${esc(bg)}"/>`:''}<text x="${(tx+zebraViewNudge.dx).toFixed(4)}" y="${zebraViewNudge.dy.toFixed(4)}" font-size="${fontSize.toFixed(2)}" font-family="Arial, Helvetica, sans-serif" font-weight="${el.bold?'700':'400'}" font-style="${svgFontStyle(el)}" text-anchor="${anchor}" dominant-baseline="hanging" fill="${esc(color)}"${slant}>${esc(text)||' '}</text>`;})();
        return `<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${scale.x} ${scale.y})">${body}</g>`;
      }
      case 'barcode128':
      case 'code39':
      case 'code93':
      case 'ean13':
        return linearBarcode(el, dpi, data, options);
      case 'rfid': {
        // RFID encoder objects print nothing; the design area shows a marker so the object can be selected and moved.
        if (!(options?.editorPlaceholders && options?.mode !== 'print')) return '';
        const w = Math.max(2, Number(el.width_mm) || 10), h = Math.max(2, Number(el.height_mm) || 10), c = Math.min(w, h), cx = x + w / 2, cy = y + h / 2 - c * .06, r = c * .12;
        const arc = (k, side = 1) => { const rr = r * k, a = Math.PI / 4, sx = v => (cx + side * rr * Math.cos(v)).toFixed(3); return `M${sx(-a)} ${(cy + rr * Math.sin(-a)).toFixed(3)}A${rr.toFixed(3)} ${rr.toFixed(3)} 0 0 ${side > 0 ? 1 : 0} ${sx(a)} ${(cy + rr * Math.sin(a)).toFixed(3)}`; };
        const sw = Math.max(.12, c * .035).toFixed(3);
        return `<g data-rfid-marker="true"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${(c * .12).toFixed(3)}" fill="#faf5ff" stroke="#7e22ce" stroke-width="${sw}" stroke-dasharray="${(c * .08).toFixed(3)} ${(c * .06).toFixed(3)}"/>`
          + `<circle cx="${cx.toFixed(3)}" cy="${cy.toFixed(3)}" r="${(c * .035).toFixed(3)}" fill="#7e22ce"/>`
          + `<path d="${arc(1.6)}${arc(2.6)}${arc(3.6)}${arc(1.6, -1)}${arc(2.6, -1)}${arc(3.6, -1)}" fill="none" stroke="#7e22ce" stroke-width="${sw}" stroke-linecap="round"/>`
          + `<text x="${cx.toFixed(3)}" y="${(y + h - c * .08).toFixed(3)}" font-size="${(c * .14).toFixed(3)}" text-anchor="middle" fill="#7e22ce" font-family="Segoe UI, Arial, sans-serif">RFID</text></g>`;
      }
      case 'datamatrix': {
        const text = ObjectData.resolve(el, data);
        const size = (el.magnification || 5) * 4;
        const prepared=data?.['$qlabel.sources']?.objects?.[el.id];if(prepared?.matrix)return matrixBox(prepared.matrix,x,y,size);
        if(!text && !(options?.editorPlaceholders && options?.mode!=='print' && !prepared?.bytes)) return '';
        const url = !prepared?.bytes&&qrCache && qrCache['dm:' + (text || ' ')];
        if (url) {
          return `<image x="${x}" y="${y}" width="${size}" height="${size}" href="${url}" style="image-rendering:pixelated"/>`;
        }
        return `<rect x="${x}" y="${y}" width="${size}" height="${size}" fill="#fff" stroke="#111" stroke-width="0.2"/>` +
          `<text x="${(x + size / 2).toFixed(2)}" y="${(y + size / 2).toFixed(2)}" font-size="${(size / 6).toFixed(2)}" text-anchor="middle" dominant-baseline="middle" fill="#94a3b8">DM</text>`;
      }
      case 'qrcode': {
        const text = ObjectData.resolve(el, data);
        const size = Number(el.width_mm) || (el.magnification || 4) * 5;
        const prepared=data?.['$qlabel.sources']?.objects?.[el.id];if(prepared?.matrix)return matrixBox(prepared.matrix,x,y,size);
        if (!text) {
          if (options?.editorPlaceholders && options?.mode !== 'print' && !prepared?.bytes) return qrBox(' ', x, y, size, qrCache);
          return '';
        }
        return qrBox(text, x, y, size, prepared?.bytes?{}:qrCache);
      }
      case 'line': {
        if(!LineArtwork&&typeof window!=='undefined')LineArtwork=window.LineArtwork;
        const t = Math.max(0.1, Number(el.thickness_mm) || 0.3);
        const endpoints=window.LineGeometry?.endpoints(el)||[{x,y},{x:x+(Number(el.width_mm)||0),y:y+(Number(el.height_mm)||0)}];
        const decorate=markup=>{if(!LineArtwork)return markup;return '<g opacity="'+LineArtwork.opacity(el)+'" fill="'+esc(el.stroke_color||'#111')+'" stroke="'+esc(el.stroke_color||'#111')+'">'+markup+(el.line_style==='erase'?'':LineArtwork.svg(el,endpoints,t))+'</g>';};
        if(LineCompound.isCompound(el)&&el.line_style!=='erase'){
          const dx=endpoints[1].x-endpoints[0].x,dy=endpoints[1].y-endpoints[0].y,len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len;
          return decorate(LineCompound.stripes(el).map(b=>{const o=b.from+b.width/2-t/2;return `<line x1="${endpoints[0].x+nx*o}" y1="${endpoints[0].y+ny*o}" x2="${endpoints[1].x+nx*o}" y2="${endpoints[1].y+ny*o}" stroke="${esc(el.stroke_color||'#111')}" stroke-width="${b.width}" stroke-linecap="butt"${lineDash(el)}/>`;}).join(''));
        }
        return decorate(`<line x1="${endpoints[0].x}" y1="${endpoints[0].y}" x2="${endpoints[1].x}" y2="${endpoints[1].y}" stroke="${el.line_style==='erase'?'none':esc(el.stroke_color||'#111')}" stroke-width="${t}" stroke-linecap="butt"${lineDash(el)}/>`);
      }
      case 'box': {
        const w = Number(el.width_mm) || 0;
        const h = Number(el.height_mm) || 0;
        const t = Math.max(0.1, Number(el.thickness_mm) || 0.3);
        const radius=Math.max(0,Math.min(w/2,h/2,Number(el.corner_radius_mm)||0));
        if(LineCompound.isCompound(el)&&el.line_style!=='erase'){
          const frame=LineCompound.stripes(el).map(b=>{const o=b.from+b.width/2-t/2;return `<rect x="${x+o}" y="${y+o}" width="${Math.max(0,w-2*o)}" height="${Math.max(0,h-2*o)}"${radius?` rx="${Math.max(0,radius-o)}" ry="${Math.max(0,radius-o)}"`:''} fill="none" stroke="${esc(el.stroke_color||'#111')}" stroke-width="${b.width}"${lineDash(el)}/>`;}).join('');
          return `<rect x="${x}" y="${y}" width="${w}" height="${h}"${radius?` rx="${radius}" ry="${radius}"`:''} fill="${esc(el.fill_color||'none')}" stroke="none"/>`+frame;
        }
        return `<rect x="${x}" y="${y}" width="${w}" height="${h}"${radius?` rx="${radius}" ry="${radius}"`:''} fill="${esc(el.fill_color||'none')}" stroke="${el.line_style==='erase'?'none':esc(el.stroke_color||'#111')}" stroke-width="${t}"${lineDash(el)}/>`;
      }
      case 'ellipse': {
        const w = Number(el.width_mm) || 0, h = Number(el.height_mm) || 0;
        const t = Math.max(0.1, Number(el.thickness_mm) || 0.3);
        if(LineCompound.isCompound(el)&&el.line_style!=='erase'){
          const rings=LineCompound.stripes(el).map(b=>{const c=b.from+b.width/2;return `<ellipse cx="${x+w/2}" cy="${y+h/2}" rx="${Math.max(0,w/2-c)}" ry="${Math.max(0,h/2-c)}" fill="none" stroke="${esc(el.stroke_color||'#111')}" stroke-width="${b.width}"${lineDash(el)}/>`;}).join('');
          return `<ellipse cx="${x+w/2}" cy="${y+h/2}" rx="${Math.max(0,w-t)/2}" ry="${Math.max(0,h-t)/2}" fill="${esc(el.fill_color||'none')}" stroke="none"/>`+rings;
        }
        return `<ellipse cx="${x+w/2}" cy="${y+h/2}" rx="${Math.max(0,w-t)/2}" ry="${Math.max(0,h-t)/2}" fill="${esc(el.fill_color||'none')}" stroke="${el.line_style==='erase'?'none':esc(el.stroke_color||'#111')}" stroke-width="${t}"${lineDash(el)}/>`;
      }
      case 'inverse': {
        const w = Number(el.width_mm) || 0, h = Number(el.height_mm) || 0;
        return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#111"/>`;
      }
      default:
        return '';
    }
  }

  function renderEditorPicturePlaceholder(x,y,w,h,radius=0){
    const stroke=Math.min(Math.min(w,h),Math.max(.25,Math.min(w,h)*.055)),inset=stroke/2,ix=x+inset,iy=y+inset,iw=Math.max(.1,w-stroke),ih=Math.max(.1,h-stroke);
    return `<g fill="none" stroke="#334155" stroke-width="${stroke}" stroke-linecap="square" stroke-linejoin="miter"><rect vector-effect="non-scaling-stroke" x="${ix}" y="${iy}" width="${iw}" height="${ih}" rx="${Math.max(0,Math.min(w/2,h/2,Number(radius)||0)-inset)}" ry="${Math.max(0,Math.min(w/2,h/2,Number(radius)||0)-inset)}"/><circle vector-effect="non-scaling-stroke" cx="${ix+iw*.35}" cy="${iy+ih*.34}" r="${Math.min(iw,ih)*.12}"/><path vector-effect="non-scaling-stroke" d="M${ix+iw*.12} ${iy+ih*.82}L${ix+iw*.46} ${iy+ih*.48}L${ix+iw*.62} ${iy+ih*.64}L${ix+iw*.73} ${iy+ih*.53}L${ix+iw*.9} ${iy+ih*.82}Z"/></g>`;
  }

  function shouldClipPictureToObjectBounds(el) {
    return el?.type === 'image' && !el.table_model && !el.barcode_spec && !(el.font_family && el.barcode_bars);
  }

  function wrapElementArtworkClip(markup, x, y, w, h) {
    if (!markup || w <= 0 || h <= 0) return markup;
    return `<svg x="${x}" y="${y}" width="${w}" height="${h}" overflow="hidden" xmlns="http://www.w3.org/2000/svg"><g transform="translate(${-x},${-y})">${markup}</g></svg>`;
  }

  function labelBoundsClipPathMarkup(id, template, x, y, w, h) {
    const shape = ['rectangle', 'rounded', 'ellipse', 'circle'].includes(template?.label_shape) ? template.label_shape : 'rectangle';
    const corner = Math.min(w / 2, h / 2, Math.max(0, Number(template.corner_radius_mm ?? 2)));
    let shapeMarkup = '';
    if (shape === 'ellipse') shapeMarkup = `<ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w / 2}" ry="${h / 2}"/>`;
    else if (shape === 'circle') shapeMarkup = `<circle cx="${x + w / 2}" cy="${y + h / 2}" r="${Math.min(w, h) / 2}"/>`;
    else if (shape === 'rounded') shapeMarkup = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${corner}" ry="${corner}"/>`;
    else shapeMarkup = `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`;
    return `<clipPath id="${id}" clipPathUnits="userSpaceOnUse">${shapeMarkup}</clipPath>`;
  }

  function applyLabelBoundsCanvasClip(ctx, template, widthDots, heightDots, dpi) {
    const shape = ['rectangle', 'rounded', 'ellipse', 'circle'].includes(template?.label_shape) ? template.label_shape : 'rectangle';
    ctx.beginPath();
    if (shape === 'ellipse') ctx.ellipse(widthDots / 2, heightDots / 2, widthDots / 2, heightDots / 2, 0, 0, Math.PI * 2);
    else if (shape === 'circle') ctx.arc(widthDots / 2, heightDots / 2, Math.min(widthDots, heightDots) / 2, 0, Math.PI * 2);
    else if (shape === 'rounded') {
      const r = Math.min(widthDots / 2, heightDots / 2, mmToDots(Number(template.corner_radius_mm ?? 2), dpi));
      if (typeof ctx.roundRect === 'function') ctx.roundRect(0, 0, widthDots, heightDots, r);
      else ctx.rect(0, 0, widthDots, heightDots);
    } else ctx.rect(0, 0, widthDots, heightDots);
    ctx.clip();
  }

  function renderDesignPaperBackground(template, templateW, templateH, designSheet, paper) {
    const shape = ['rectangle', 'rounded', 'ellipse', 'circle'].includes(template?.label_shape) ? template.label_shape : 'rectangle';
    const radius = Math.min(templateW / 2, templateH / 2, Math.max(0, Number(template.corner_radius_mm ?? 2)));
    if (designSheet && paper) {
      if (shape === 'ellipse') {
        return `<ellipse data-design-paper="true" cx="${templateW / 2}" cy="${templateH / 2}" rx="${templateW / 2}" ry="${templateH / 2}" fill="#fff"/>`;
      }
      if (shape === 'circle') return `<circle data-design-paper="true" cx="${templateW/2}" cy="${templateH/2}" r="${Math.min(templateW,templateH)/2}" fill="#fff"/>`;
      if (shape === 'rounded') {
        return `<rect data-design-paper="true" x="0" y="0" width="${templateW}" height="${templateH}" fill="#fff" rx="${radius}" ry="${radius}"/>`;
      }
      return `<rect data-design-paper="true" x="0" y="0" width="${templateW}" height="${templateH}" fill="#fff"/>`;
    }
    return '';
  }

  function renderPreviewSVG(template, data, enabledIndices, qrCache, extras) {
    const dpi = template.dpi || 203;
    const templateW = Number(template.width_mm) || 50, templateH = Number(template.height_mm) || 25;
    const paper=extras?.paperPage&&template.page?.enabled?template.page:null;
    const W = paper?Number(paper.width_mm)||templateW:templateW;
    const H = paper?Number(paper.height_mm)||templateH:templateH;
    // Design shows one continuous sheet from the paper origin. Layout offsets
    // remain available to the layout/print preview, rather than adding a UI inset.
    const designSheet=!!extras?.designSheet;
    const exportColors=!!extras?.exportViewport && extras.mode!=='print';
    const originX=paper?-(Number(paper.left_mm)||0):0,originY=paper?-(Number(paper.top_mm)||0):0;
    const enabledSet = Array.isArray(enabledIndices) ? new Set(enabledIndices) : null;
    const B = typeof window !== 'undefined' ? window.Barcode : null;
    let body = '';
    const imageClipDefs=[];
    const inverseDefs=[],inverseRegions=[];
    // Ids must be unique per render: the editor keeps older copies of this SVG in the document, and url(#id) resolves to the first match.
    const inverseKey=Math.random().toString(36).slice(2,10);
    if (template.background) {
      const bg = { ...template.background, type: 'image', x_mm: 0, y_mm: 0, width_mm: templateW, height_mm: templateH };
      body += `<g opacity="${Math.max(0.1, Math.min(1, Number(template.background.opacity) || 0.5))}">${renderElement(bg, dpi, data, qrCache,{exportColors,editorPlaceholders:!!extras?.editorPlaceholders,mode:extras?.mode||'design'})}</g>`;
    }
    if (extras?.editorPlaceholders && template.design_guide_image && !template.design_guide_hidden && /^data:image\//.test(template.design_guide_image)) {
      body += `<image data-design-guide="true" x="0" y="0" width="${templateW}" height="${templateH}" href="${esc(template.design_guide_image)}" preserveAspectRatio="none" opacity=".5" style="pointer-events:none"/>`;
    }
    const elementBoxes = computeBoxes(template, data);
    (template.elements || []).forEach((element, i) => {
      let el=element;
      if(el&&el.text_box_border)el={...el,text_box_border:false};
      const on = (enabledSet ? enabledSet.has(i) : el.enabled !== false)&&(!window.ObjectPropertyValues||window.ObjectPropertyValues.shouldPrintObject(el,{mode:extras?.mode||'design',values:data}));
      const invalidData=on&&el.error_handling&&el.error_handling.action!=='show'&&data?.['$qlabel.sources']?.diagnostics?.some(item=>item.objectId===el.id&&item.severity==='error');
      if(on&&invalidData&&el.error_handling.action==='hide'){el=null;}
      if (el&&on) {
        if(invalidData&&el.error_handling.action==='placeholder')el={...el,text:el.error_handling.placeholder||'',barcode_spec:el.barcode_spec?{...el.barcode_spec,text:el.error_handling.placeholder||''}:el.barcode_spec};
        const box = elementBoxes.find(item => item.index === i),rawBox=box?.contentBounds||box;
        const x = (Number(el.x_mm) || 0) + (Number(template.margin_mm?.left) || 0);
        const y = (Number(el.y_mm) || 0) + (Number(template.margin_mm?.top) || 0);
        const markup = el.placeholder&&extras?.editorPlaceholders
          ? renderEditorPicturePlaceholder(x,y,Number(el.width_mm)||24,Number(el.height_mm)||18,el.corner_radius_mm)
          : renderElement({ ...el, x_mm: x, y_mm: y }, dpi, data, qrCache,{exportColors,editorPlaceholders:!!extras?.editorPlaceholders,templateThumbnail:!!extras?.templateThumbnail,exportDpi:extras?.exportViewport?extras.exportDpi:0,designSheet,mode:extras?.mode||'design'});
        const cornerClip=rawBox&&(el.type==='image'||(typeof window!=='undefined'&&window.isBarcodeElement?.(el)));
        const clipHeight=cornerClip?cornerBarHeight(el,dpi,data,rawBox):0;
        const cornerRadius=cornerClip?Math.max(0,Math.min(rawBox.w/2,clipHeight/2,Number(el.corner_radius_mm)||0)):0;
        if(cornerRadius>0){const remainder=rawBox.h-clipHeight;imageClipDefs.push(`<clipPath id="image-corner-clip-${i}" clipPathUnits="userSpaceOnUse"><rect x="${x}" y="${y}" width="${rawBox.w}" height="${clipHeight}" rx="${cornerRadius}" ry="${cornerRadius}"/>${remainder>0?`<rect x="${x}" y="${y+clipHeight}" width="${rawBox.w}" height="${remainder}"/>`:''}</clipPath>`);}
        const clippedMarkup=cornerRadius>0?`<g clip-path="url(#image-corner-clip-${i})">${markup}</g>`:markup;
        const angle = el.type==='line'?0:(Number(el.rotation_deg)||0),flipX=el.flip_x?-1:1,flipY=el.flip_y?-1:1;
        const transform=(angle||flipX<0||flipY<0)&&box?`translate(${((box.rotationCenter?.x??(box.x+(Number.isFinite(el.rotation_pivot_x_mm)?el.rotation_pivot_x_mm:box.w/2)))).toFixed(3)} ${((box.rotationCenter?.y??(box.y+(Number.isFinite(el.rotation_pivot_y_mm)?el.rotation_pivot_y_mm:box.h/2)))).toFixed(3)}) rotate(${angle}) scale(${flipX} ${flipY}) translate(${-((box.rotationCenter?.x??(box.x+(Number.isFinite(el.rotation_pivot_x_mm)?el.rotation_pivot_x_mm:box.w/2)))).toFixed(3)} ${-((box.rotationCenter?.y??(box.y+(Number.isFinite(el.rotation_pivot_y_mm)?el.rotation_pivot_y_mm:box.h/2)))).toFixed(3)})`:'';
        const border=el.border&&window.ObjectLayout?window.ObjectLayout.borderGeometry(el,rawBox):null;
        let framedMarkup=border?window.ObjectLayout.borderSvg(border,'fill')+clippedMarkup+window.ObjectLayout.borderSvg(border,'stroke'):clippedMarkup;
        if (shouldClipPictureToObjectBounds(el) && rawBox) framedMarkup = wrapElementArtworkClip(framedMarkup, x, y, rawBox.w, rawBox.h);
        const positionedMarkup=transform?`<g transform="${transform}">${framedMarkup}</g>`:framedMarkup;
        const showSourceNames=!!(extras?.editorPlaceholders&&template.show_data_source_names===true);
        const namedRefs=showSourceNames&&Array.isArray(el.dataSourceRefs)?el.dataSourceRefs.map(id=>template.sourceDefinitions?.[id]?.name).filter(Boolean):[];
        const sourceNames=namedRefs.length?namedRefs:(showSourceNames?embeddedSourceParts(el).map(part=>part.name).filter(Boolean):[]);
        let sourceLabel='';
        if(sourceNames.length&&box){
          const anchor=box.contentBounds||box,shown=editorSourceText(el,el.text||''),layout=el.type==='text'?formattedTextLayout(el,shown):null,word=String(shown).match(/^\S+/)?.[0]||'',size=2.1,charW=size*0.56,padX=0.35,padY=0.2,lineHeight=size+0.35,maxWidth=Math.max(word?layout?.widthOf?.(word)||word.length*charW:size*4,size*4),lines=[];
          let line='';
          for(const name of sourceNames){const next=line?line+', '+name:name;if(line&&next.length*charW>maxWidth){lines.push(line);line=name;}else line=next;}
          if(line)lines.push(line);
          const width=Math.max(...lines.map(text=>text.length*charW))+padX*2,height=lines.length*lineHeight+padY*2;
          sourceLabel=`<rect data-source-label="true" x="${anchor.x.toFixed(2)}" y="${anchor.y.toFixed(2)}" width="${width.toFixed(2)}" height="${height.toFixed(2)}" fill="#16a34a" fill-opacity="0.28"/>`+lines.map((text,index)=>`<text data-source-label="true" x="${(anchor.x+padX).toFixed(2)}" y="${(anchor.y+padY+size*0.82+index*lineHeight).toFixed(2)}" font-size="${size}" font-family="Segoe UI, Arial, sans-serif" fill="#14532d">${esc(text)}</text>`).join('');
        }
        body+=`<g data-label-element="${i}" id="label-element-${inverseKey}-${i}">${positionedMarkup}</g>${sourceLabel}`;
        if(el.type==='inverse'&&box){
          inverseRegions.push({x,y,w:box.w,h:box.h,transform});
        }else if(inverseRegions.length){
          const clipId=`inverse-clip-${inverseKey}-${i}`,filterId=`inverse-filter-${inverseKey}-${i}`;
          inverseDefs.push(`<clipPath id="${clipId}" clipPathUnits="userSpaceOnUse">${inverseRegions.map(region=>`<rect x="${region.x}" y="${region.y}" width="${region.w}" height="${region.h}"${region.transform?` transform="${region.transform}"`:''}/>`).join('')}</clipPath><filter id="${filterId}" filterUnits="userSpaceOnUse" x="${originX}" y="${originY}" width="${W}" height="${H}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="-1 0 0 0 1 0 -1 0 0 1 0 0 -1 0 1 0 0 0 1 0"/></filter>`);
          body+=`<g data-inverse-element="${i}" clip-path="url(#${clipId})"><use href="#label-element-${inverseKey}-${i}" filter="url(#${filterId})"/></g>`;
        }
      }
    });
    const m = template.margin_mm || {};
    const guide = extras && !designSheet && Object.values(m).some(v => Number(v) > 0) ? `<rect x="${m.left || 0}" y="${m.top || 0}" width="${Math.max(0, templateW - (m.left || 0) - (m.right || 0))}" height="${Math.max(0, templateH - (m.top || 0) - (m.bottom || 0))}" fill="none" stroke="#16a34a" stroke-width="0.2" stroke-dasharray="1 1"/>` : '';
    const labelClipId = 'label-content-clip';
    const labelClipDef = labelBoundsClipPathMarkup(labelClipId, template, 0, 0, templateW, templateH);
    const showOverflow = !!extras?.noLabelClip || !!extras?.editorPlaceholders && extras?.mode !== 'print' && !extras?.exportViewport && !extras?.printContentBounds;
    const clippedBody = body && !showOverflow ? `<g clip-path="url(#${labelClipId})">${body}</g>` : body;
    const clipDefs = `${labelClipDef}${imageClipDefs.join('')}${inverseDefs.join('')}`;
    const before = ((extras && extras.before) || '') + (clipDefs ? `<defs>${clipDefs}</defs>` : '') + guide + renderShapeOutline(template,0,0,templateW,templateH,!!(extras?.shapePreview||(extras?.paperPage&&!designSheet)),1,extras?.mode==='print'?borderInsetMm(template):0);
    const after = (extras && extras.after) || '';
    const viewport=extras?.exportViewport||extras?.printContentBounds;
    const designPaper = extras?.transparentBackground ? '' : (renderDesignPaperBackground(template, templateW, templateH, designSheet, paper)
      || `<rect x="${originX}" y="${originY}" width="${W}" height="${H}" fill="#fff"/>`);
    return `<svg class="visual overlay" viewBox="${viewport?`${viewport.x} ${viewport.y} ${viewport.w} ${viewport.h}`:`${originX} ${originY} ${W} ${H}`}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="${viewport?'none':'xMidYMid meet'}">
      ${extras?.underlay||''}
      ${designPaper}
      ${before}
      ${clippedBody}
      ${after}
    </svg>`;
  }

  function borderInsetMm(template){return window.PrintGeometry&&window.PrintGeometry.printBorderInsetMm?window.PrintGeometry.printBorderInsetMm(template):1.5;}
  function renderShapeOutline(template,x,y,w,h,showGuide=false,unitScale=1,insetMm=0){if(template&&template.print_border&&insetMm>0){const d=Math.min(insetMm*unitScale,Math.max(0,Math.min(w,h)/4));x+=d;y+=d;w-=2*d;h-=2*d;}
    const shape=['rectangle','rounded','ellipse','circle'].includes(template?.label_shape)?template.label_shape:'rectangle';
    if(!template?.print_border&&!showGuide)return '';
    const printed=!!template.print_border,stroke=printed?'#111':'#91a4bb',width=(printed?Math.max(.1,Number(template.border_width_mm)||.3):.25)*unitScale,dash=printed?'':' stroke-dasharray="1 0.7"';
    const attrs=`data-label-shape="${shape}" fill="none" stroke="${stroke}" stroke-width="${width}"${dash} pointer-events="none"`;
    if(shape==='ellipse')return `<ellipse cx="${x+w/2}" cy="${y+h/2}" rx="${Math.max(0,w-width)/2}" ry="${Math.max(0,h-width)/2}" ${attrs}/>`;
    if(shape==='circle')return `<circle cx="${x+w/2}" cy="${y+h/2}" r="${Math.max(0,Math.min(w,h)-width)/2}" ${attrs}/>`;
    if(shape==='circle')return `<circle cx="${x+w/2}" cy="${y+h/2}" r="${Math.max(0,Math.min(w,h)-width)/2}" ${attrs}/>`;
    if(shape==='rounded'){const radius=Math.min(w/2,h/2,Math.max(0,Number(template.corner_radius_mm??2))*unitScale);return `<rect x="${x+width/2}" y="${y+width/2}" width="${Math.max(0,w-width)}" height="${Math.max(0,h-width)}" rx="${radius}" ${attrs}/>`;}
    return `<rect x="${x+width/2}" y="${y+width/2}" width="${Math.max(0,w-width)}" height="${Math.max(0,h-width)}" ${attrs}/>`;
  }

  function drawBarsFromWidths(ctx, widths, x, y, h, modulePx) {
    let cursor = x;
    for (let i = 0; i < widths.length; i++) {
      const w = widths[i] * modulePx;
      if (i % 2 === 0) ctx.fillRect(cursor, y, w, h);
      cursor += w;
    }
    return cursor - x;
  }

  function drawFont0(ctx, text, x, y, hPx, wPx) {
    if (!text) return;
    ctx.save();
    ctx.fillStyle = '#111';
    let size = Math.max(1, hPx);
    const family = '400 ' + size + 'px Arial, Helvetica, sans-serif';
    ctx.font = family;
    let m = ctx.measureText('H');
    let cap = m.actualBoundingBoxAscent || size * 0.72;
    if (cap > 0.1) size *= (hPx * 0.9) / cap;
    ctx.font = '400 ' + size + 'px Arial, Helvetica, sans-serif';
    m = ctx.measureText('H');
    cap = m.actualBoundingBoxAscent || size * 0.72;
    const measured = ctx.measureText(text).width || 1;
    const sx = 1;
    ctx.textBaseline = 'alphabetic';
    ctx.scale(sx, 1);
    ctx.fillText(text, x / sx, y + cap);
    ctx.restore();
  }

  function drawHriPx(ctx, text, barX, barW, barBottom, el, dpi) {
    const hri = zebraHri(el, dpi);
    if(el.font_family||el.text_wrap){const offset=Math.max(-hri.gapMm,Number(el.hri_offset_mm)||0);ctx.save();ctx.scale(dpi/25.4,dpi/25.4);drawFormattedTextCanvas(ctx,{...el,font_family:el.font_family||'Arial Narrow',font_size_pt:el.font_size_pt||hri.hMm*72/25.4,text_box_height_mm:Math.max(hri.hMm,Number(el.hri_box_height_mm)||0),text_box_reserved:true,text_box_width_mm:barW*25.4/dpi,text_align:el.hri_align||el.text_align||'center'},text,barX*25.4/dpi,barBottom*25.4/dpi+hri.gapMm+offset);ctx.restore();return;}
    ctx.save();
    ctx.fillStyle = '#111';
    let size = Math.max(1, hri.hDots);
    ctx.font = size + 'px "Arial Narrow", Arial, Helvetica, sans-serif';
    let m = ctx.measureText('H');
    let cap = m.actualBoundingBoxAscent || size * 0.72;
    if (cap > 0.1) size *= (hri.hDots * 0.88) / cap;
    ctx.font = size + 'px "Arial Narrow", Arial, Helvetica, sans-serif';
    m = ctx.measureText('H');
    cap = m.actualBoundingBoxAscent || size * 0.72;
    const align=el.hri_align||'center',baseX=align==='left'?barX:align==='right'?barX+barW:barX+barW/2;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(text, baseX, barBottom + hri.gapDots + mmToDots(Math.max(-hri.gapMm,Number(el.hri_offset_mm)||0),dpi) + cap, barW);
    ctx.restore();
  }

  function drawElementCanvas(ctx, el, dpi, data, qrCache) {
    el=ObjectData.artwork?ObjectData.artwork(el,data):el;
    const x = mmToDots(el.x_mm ?? el.x, dpi);
    const y = mmToDots(el.y_mm ?? el.y, dpi);
    switch (el.type) {
      case 'image': {
        const styledBarcode=el.font_family&&el.barcode_spec?.show_text!==false&&el.barcode_bars,source=styledBarcode?{...el,...el.barcode_bars}:el;
        const barcodeText=el.barcode_display_text||el.barcode_spec?.text||'',width=mmToDots(el.width_mm,dpi);
        const barHeightMm=styledBarcode
          ? (window.catalogBarHeightMm?.(el,el.width_mm)??Number(el.width_mm)*source.bitmap_height/source.bitmap_width)
          : (el.barcode_spec&&window.catalogBarHeightMm?window.catalogBarHeightMm(el,el.width_mm):Number(el.height_mm));
        const barHeight=Math.max(1,Math.round(mmToDots(barHeightMm,dpi)));
        const labelHeightMm=styledBarcode?formattedTextLayout({...el,text_box_width_mm:Number(el.width_mm)},barcodeText).h:0;
        const textYmm=styledBarcode?hriOriginMm(el,el.y_mm||0,barHeightMm,labelHeightMm):0;
        const b=window.LabelBitmap.raster(source,width,barHeight),labelHeight=mmToDots(labelHeightMm,dpi),textY=mmToDots(textYmm,dpi),top=styledBarcode?Math.min(y,textY):y,totalHeight=styledBarcode?Math.max(y+barHeight,textY+labelHeight)-top:barHeight;
        const transparentBackground=el.transparent_background===true||el.source_format==='svg'||(!el.barcode_spec&&!el.table_model&&!el.shape_preset&&el.transparent_background!==false)||/^TIS Mark\s/.test(String(el.label||''))||!!el.color_image_data;
        const fill=el.text_inverse?'#000':el.text_background||(transparentBackground?'none':'#fff');
        if(fill!=='none'){ctx.fillStyle=fill;ctx.fillRect(x,top,b.width,totalHeight);}
        ctx.fillStyle = el.text_inverse?'#fff':el.barcode_spec?.bar_color||'#000';
        window.LabelBitmap.runs(b, (px, py, w) => ctx.fillRect(x + px, y + py, w, 1));
        if(styledBarcode){
          const hriSpec=window.catalogHriTextSpec?.(el,el.width_mm)||{...el,text_box_width_mm:Number(el.width_mm),text_box_height_mm:0,vertical_align:'top',text_align:el.hri_align||el.text_align||'center'};
          ctx.save();ctx.scale(dpi/25.4,dpi/25.4);
          drawFormattedTextCanvas(ctx,{...hriSpec,text_box_reserved:true},barcodeText,x*25.4/dpi+(Number(el.hri_h_offset_mm)||0),textYmm);
          ctx.restore();
        }
        if(el.barcode_border){ctx.strokeStyle=el.stroke_color||'#111111';ctx.lineWidth=Math.max(1,mmToDots(Number(el.thickness_mm)||.2,dpi));ctx.strokeRect(x+ctx.lineWidth/2,top+ctx.lineWidth/2,Math.max(0,b.width-ctx.lineWidth),Math.max(0,totalHeight-ctx.lineWidth));}
        break;
      }
      case 'text': {
        const text = editorSourceText(el,ObjectData.resolve(el, data));
        const h = el.height_dots || mmToDots(el.height_mm || 3, dpi);
        const w = el.width_dots || mmToDots(el.width_mm || 3, dpi);
        const scale=textScale(el);ctx.save();ctx.translate(x,y);ctx.scale(scale.x,scale.y);
        if(el.text_effect||el.text_markup||el.text_runs||el.font_family||el.text_wrap||textHasScript(el)){ctx.scale(dpi/25.4,dpi/25.4);if(el.text_effect){const chars=Array.from(String(text||'')),bw=Math.max(4,Number(el.text_box_width_mm)||28),bh=Math.max(4,Number(el.text_box_height_mm)||14);ctx.fillStyle=el.text_color||'#111';chars.forEach((char,index)=>{const t=effectSampleT(el.text_effect,index,chars.length),p=effectPoint(el.text_effect,t,bw,bh);ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.rot*Math.PI/180);ctx.globalAlpha*=p.opacity;ctx.font=`${effectGlyphSize(bw,bh,chars.length,el.text_effect)*(p.scale||1)}px ${el.font_family||'Times New Roman'}`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(char,0,0);ctx.restore();});}else {const markup=el.text_markup?parseMarkup(el.text_markup,text):null;if(markup||el.text_runs||textHasScript(el))drawFormattedTextRangesCanvas(ctx,{...el,font_family:el.font_family||'Arial',text_wrap:textHasScript(el)?!!el.text_wrap:el.text_wrap!==false},markup?.text||text,0,0,markup?.ranges||el.text_runs);else drawFormattedTextCanvas(ctx,el,text,0,0);}}else drawFont0(ctx,text,0,0,h,w);
        ctx.restore();
        break;
      }
      case 'barcode128':
      case 'code39':
      case 'code93':
      case 'ean13': {
        const raw = ObjectData.resolve(el, data) || (el.type === 'ean13' ? '000000000000' : '000');
        // This canvas is only printed: data the symbology cannot encode stops the job with the reason.
        const problem = typeof window !== 'undefined' && window.Barcode?.objectDataProblem?.(el, raw);
        if (problem) throw new Error(problem);
        const h = el.bar_height_dots || mmToDots(el.bar_height_mm || 10, dpi);
        const modulePx = zebraModuleDots(el);
        let barW = 0;
        let label = raw;
        ctx.fillStyle = '#111';
        if (typeof window !== 'undefined' && window.Barcode) {
          if (el.type === 'ean13') {
            const enc = window.Barcode.encodeEAN13(raw);
            if (enc) {
              label = enc.digits;
              for (let i = 0; i < enc.bits.length; i++) {
                if (enc.bits[i] === '1') ctx.fillRect(x + i * modulePx, y, modulePx, h);
              }
              barW = enc.bits.length * modulePx;
            }
          } else {
            const widths = el.type === 'code39' ? window.Barcode.encode39(raw)
              : el.type === 'code93' ? window.Barcode.encode93(raw)
              : window.Barcode.encode128B(raw);
            barW = drawBarsFromWidths(ctx, widths, x, y, h, modulePx);
          }
        }
        if (!barW) barW = Math.max(20, raw.length * 2.2) * (dpi / 25.4);
        label=data?.['$qlabel.sources']?.objects?.[el.id]?.hriText??label;
        if (el.show_text !== false) drawHriPx(ctx, label, x, barW, y + h, el, dpi);
        break;
      }
      case 'qrcode': {
        const text = ObjectData.resolve(el, data);
        const size = mmToDots(Number(el.width_mm) || (el.magnification || 4) * 5, dpi);
        const prepared=data?.['$qlabel.sources']?.objects?.[el.id],m=prepared?.matrix?{size:prepared.matrix.width,data:prepared.matrix.data}:!prepared?.bytes&&qrCache&&qrCache[text];
        ctx.fillStyle = '#fff';
        ctx.fillRect(x, y, size, size);
        if (m && m.size) {
          const cell = size / m.size;
          ctx.fillStyle = '#111';
          for (let r = 0; r < m.size; r++) {
            for (let c = 0; c < m.size; c++) {
              if (m.data[r * m.size + c]) {
                const left = Math.floor(c * cell), top = Math.floor(r * cell);
                ctx.fillRect(x + left, y + top, Math.floor((c + 1) * cell) - left, Math.floor((r + 1) * cell) - top);
              }
            }
          }
        } else {
          ctx.strokeStyle = '#111';
          ctx.strokeRect(x, y, size, size);
        }
        break;
      }
      case 'datamatrix': {
        const text = ObjectData.resolve(el, data);
        const size = mmToDots((el.magnification || 5) * 4, dpi);
        const prepared=data?.['$qlabel.sources']?.objects?.[el.id];
        if(prepared?.matrix){const matrix=prepared.matrix;ctx.fillStyle='#fff';ctx.fillRect(x,y,size,size);ctx.fillStyle='#111';for(let row=0;row<matrix.height;row++)for(let column=0;column<matrix.width;column++)if(matrix.data[row*matrix.width+column]){const left=Math.ceil(column*size/matrix.width),top=Math.ceil(row*size/matrix.height);ctx.fillRect(x+left,y+top,Math.ceil((column+1)*size/matrix.width)-left,Math.ceil((row+1)*size/matrix.height)-top);}break;}
        const url = !prepared?.bytes&&qrCache && qrCache['dm:' + text];
        if (url) {
          const im = new Image();
          im.src = url;
          if (im.complete && im.naturalWidth) ctx.drawImage(im, x, y, size, size);
        } else {
          ctx.strokeStyle = '#111';
          ctx.strokeRect(x, y, size, size);
        }
        break;
      }
      case 'line': {
        if(!LineArtwork&&typeof window!=='undefined')LineArtwork=window.LineArtwork;
        if(el.line_style==='erase')break;
        const w = mmToDots(el.width_mm, dpi);
        const h = mmToDots(el.height_mm, dpi);
        const t = Math.max(1, el.thickness_dots || mmToDots(el.thickness_mm || 0.3, dpi));
        const alpha=LineArtwork?LineArtwork.opacity(el):1;if(alpha===0)break;let layer=null,lineCtx=ctx;if(alpha<1){layer=document.createElement('canvas');layer.width=ctx.canvas.width;layer.height=ctx.canvas.height;lineCtx=layer.getContext('2d');lineCtx.setTransform(ctx.getTransform());}lineCtx.strokeStyle=el.stroke_color||'#111';lineCtx.fillStyle=lineCtx.strokeStyle;
        const paintCaps=()=>{LineArtwork?.paint(lineCtx,el,[{x,y},{x:x+w,y:y+h}],t);if(layer){ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha*=alpha;ctx.drawImage(layer,0,0);ctx.restore();}};
        lineCtx.lineWidth = t;
        const dashUnit=dpi/25.4;lineCtx.setLineDash(LineDash.dashArray(el).map(v=>v*dashUnit));
        if(LineCompound.isCompound(el)){
          const len=Math.hypot(w,h)||1,nx=-h/len,ny=w/len,thicknessMm=t/dashUnit;
          for(const b of LineCompound.stripes(el)){const o=(b.from+b.width/2-thicknessMm/2)*dashUnit;lineCtx.lineWidth=Math.max(1,b.width*dashUnit);lineCtx.beginPath();lineCtx.moveTo(x+nx*o,y+ny*o);lineCtx.lineTo(x+w+nx*o,y+h+ny*o);lineCtx.stroke();}
          paintCaps();break;
        }
        lineCtx.beginPath();
        lineCtx.moveTo(x, y);
        lineCtx.lineTo(x + w, y + h);
        lineCtx.stroke();paintCaps();
        break;
      }
      case 'box': {
        const w = mmToDots(el.width_mm, dpi);
        const h = mmToDots(el.height_mm, dpi);
        const t = Math.max(1, el.thickness_dots || mmToDots(el.thickness_mm || 0.3, dpi));
        const radius=Math.max(0,Math.min(w/2,h/2,mmToDots(Number(el.corner_radius_mm)||0,dpi))),left=x+t/2,top=y+t/2,innerW=Math.max(0,w-t),innerH=Math.max(0,h-t);
        const fill=el.fill_color||'none';if(fill!=='none'){ctx.fillStyle=fill;if(radius&&ctx.roundRect){ctx.beginPath();ctx.roundRect(x,y,w,h,radius);ctx.fill();}else ctx.fillRect(x,y,w,h);}
        if(el.line_style==='erase')break;
        ctx.strokeStyle = '#111';ctx.lineWidth = t;
        const dashUnit=dpi/25.4;ctx.setLineDash(LineDash.dashArray(el).map(v=>v*dashUnit));
        if(LineCompound.isCompound(el)){
          for(const b of LineCompound.stripes(el)){const c=(b.from+b.width/2)*dashUnit;ctx.lineWidth=Math.max(1,b.width*dashUnit);const bw=Math.max(0,w-2*c),bh=Math.max(0,h-2*c);if(radius&&ctx.roundRect){ctx.beginPath();ctx.roundRect(x+c,y+c,bw,bh,Math.max(0,radius-c));ctx.stroke();}else ctx.strokeRect(x+c,y+c,bw,bh);}
        }else if(radius&&ctx.roundRect){ctx.beginPath();ctx.roundRect(left,top,innerW,innerH,radius);ctx.stroke();}else ctx.strokeRect(left,top,innerW,innerH);
        break;
      }
      case 'ellipse': {
        const w=mmToDots(el.width_mm,dpi),h=mmToDots(el.height_mm,dpi);
        const t=Math.max(1,el.thickness_dots||mmToDots(el.thickness_mm||0.3,dpi));
        ctx.beginPath();ctx.ellipse(x+w/2,y+h/2,Math.max(0,(w-t)/2),Math.max(0,(h-t)/2),0,0,Math.PI*2);const fill=el.fill_color||'none';if(fill!=='none'){ctx.fillStyle=fill;ctx.fill();}
        if(el.line_style==='erase')break;
        ctx.strokeStyle='#111';ctx.lineWidth=t;const dashUnit=dpi/25.4;ctx.setLineDash(LineDash.dashArray(el).map(v=>v*dashUnit));
        if(LineCompound.isCompound(el)){for(const b of LineCompound.stripes(el)){const c=(b.from+b.width/2)*dashUnit;ctx.lineWidth=Math.max(1,b.width*dashUnit);ctx.beginPath();ctx.ellipse(x+w/2,y+h/2,Math.max(0,w/2-c),Math.max(0,h/2-c),0,0,Math.PI*2);ctx.stroke();}}else ctx.stroke();
        break;
      }
      case 'inverse': {
        const w=mmToDots(el.width_mm,dpi),h=mmToDots(el.height_mm,dpi);
        ctx.fillStyle='#111';ctx.fillRect(x,y,w,h);
        break;
      }
      default:
        break;
    }
  }

  function rasterizeCanvas(template, data, enabledIndices, qrCache, extras={mode:'print'}) {
    const dpi = template.dpi || 203;
    // let: the print border below draws inside its inset, so W and H shrink there.
    let W = Math.max(1, mmToDots(template.width_mm || 50, dpi));
    let H = Math.max(1, mmToDots(template.height_mm || 25, dpi));
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = false;
    ctx.save();
    applyLabelBoundsCanvasClip(ctx, template, W, H, dpi);
    if (template.background) {
      ctx.globalAlpha = Math.max(0.1, Math.min(1, Number(template.background.opacity) || 0.5));
      drawElementCanvas(ctx, { ...template.background, type: 'image', x_mm: 0, y_mm: 0, width_mm: template.width_mm, height_mm: template.height_mm }, dpi, data, qrCache);
      ctx.globalAlpha = 1;
    }
    const enabledSet = Array.isArray(enabledIndices) ? new Set(enabledIndices) : null;
    const elementBoxes = computeBoxes(template, data);
    (template.elements || []).forEach((el, i) => {
      const on = (enabledSet ? enabledSet.has(i) : el.enabled !== false)&&(!window.ObjectPropertyValues||window.ObjectPropertyValues.shouldPrintObject(el,{mode:extras?.mode||'print',values:data}));
      if (on) {
        const box = elementBoxes.find(item => item.index === i),rawBox=box?.contentBounds||box;
        const angle = Number(el.rotation_deg) || 0,flipX=el.flip_x?-1:1,flipY=el.flip_y?-1:1,cornerClip=rawBox&&(el.type==='image'||(typeof window!=='undefined'&&window.isBarcodeElement?.(el))),clipHeight=cornerClip?cornerBarHeight(el,dpi,data,rawBox):0,cornerRadius=cornerClip?Math.max(0,Math.min(rawBox.w/2,clipHeight/2,Number(el.corner_radius_mm)||0)):0;
        const pictureBoundsClip=shouldClipPictureToObjectBounds(el)&&rawBox&&!cornerRadius;
        if ((angle||flipX<0||flipY<0||cornerRadius>0||pictureBoundsClip) && box) {
          const d = dpi / 25.4, cx = (box.rotationCenter?.x??(box.x + (Number.isFinite(el.rotation_pivot_x_mm)?el.rotation_pivot_x_mm:box.w/2))) * d, cy = (box.rotationCenter?.y??(box.y + (Number.isFinite(el.rotation_pivot_y_mm)?el.rotation_pivot_y_mm:box.h/2))) * d;
          ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle * Math.PI / 180); ctx.scale(flipX,flipY); ctx.translate(-cx, -cy);
          if(cornerRadius>0){const x=(Number(el.x_mm||0)+Number(template.margin_mm?.left||0))*d,y=(Number(el.y_mm||0)+Number(template.margin_mm?.top||0))*d,w=rawBox.w*d,h=clipHeight*d,r=cornerRadius*d;ctx.beginPath();ctx.roundRect(x,y,w,h,r);if(rawBox.h>clipHeight)ctx.rect(x,y+h,w,(rawBox.h-clipHeight)*d);ctx.clip();}
        }
        const border=el.border&&window.ObjectLayout?window.ObjectLayout.borderGeometry(el,box?.contentBounds||box):null;
        if(border)window.ObjectLayout.drawBorderCanvas(ctx,border,dpi,Path2D,'fill');
        if(pictureBoundsClip&&box&&!cornerRadius){const d=dpi/25.4,px=(Number(el.x_mm||0)+Number(template.margin_mm?.left||0))*d,py=(Number(el.y_mm||0)+Number(template.margin_mm?.top||0))*d;ctx.save();ctx.beginPath();ctx.rect(px,py,rawBox.w*d,rawBox.h*d);ctx.clip();}
        drawElementCanvas(ctx, { ...el, x_mm: (Number(el.x_mm) || 0) + (Number(template.margin_mm?.left) || 0), y_mm: (Number(el.y_mm) || 0) + (Number(template.margin_mm?.top) || 0) }, dpi, data, qrCache);
        if(pictureBoundsClip&&box&&!cornerRadius)ctx.restore();
        if(border)window.ObjectLayout.drawBorderCanvas(ctx,border,dpi,Path2D,'stroke');
        if ((angle||flipX<0||flipY<0||cornerRadius>0||pictureBoundsClip) && box) ctx.restore();
      }
    });
    ctx.restore();
    if(template.print_border){const t=Math.max(1,mmToDots(Number(template.border_width_mm)||.3,dpi)),shape=template.label_shape||'rectangle',ins=Math.min(mmToDots(borderInsetMm(template),dpi),Math.floor(Math.min(W,H)/4));ctx.save();ctx.translate(ins,ins);W-=2*ins;H-=2*ins;ctx.strokeStyle='#111';ctx.lineWidth=t;ctx.beginPath();if(shape==='ellipse')ctx.ellipse(W/2,H/2,Math.max(0,(W-t)/2),Math.max(0,(H-t)/2),0,0,Math.PI*2);else if(shape==='circle')ctx.arc(W/2,H/2,Math.max(0,(Math.min(W,H)-t)/2),0,Math.PI*2);else if(shape==='rounded'){const r=Math.min(W/2,H/2,mmToDots(Number(template.corner_radius_mm??2),dpi));ctx.roundRect(t/2,t/2,Math.max(0,W-t),Math.max(0,H-t),r);}else ctx.rect(t/2,t/2,Math.max(0,W-t),Math.max(0,H-t));ctx.stroke();ctx.restore();}
    canvas.className = 'visual';
    return canvas;
  }

  function computeBoxes(template, data) {
    const dpi = template.dpi || 203;
    const W = Number(template.width_mm) || 50;
    const B = typeof window !== 'undefined' ? window.Barcode : null;
    const boxes = [];
    (template.elements || []).forEach((el, index) => {
      if(window.FontPolicy)el=window.FontPolicy.sanitize(el);
      if(el.barcode_spec?.native_upca&&ObjectData.artwork)el=ObjectData.artwork(el,data);
      let x = (Number(el.x_mm) || 0) + (Number(template.margin_mm?.left) || 0);
      let y = (Number(el.y_mm) || 0) + (Number(template.margin_mm?.top) || 0);
      let w = 4, h = 4;
      if (el.type === 'text') {
        const text = editorSourceText(el,ObjectData.resolve(el, data)) || 'testo';
        const { hmm, wmm, naturalWidth } = zebraTextStyle(el, dpi, text);
        h = Math.max(hmm, hmm * 0.9);
        w = Math.max(.1, naturalWidth);
        if(textHasScript(el)){const l=scriptTextLayout(el,text);w=l.w;h=l.h;}
        else if(el.text_effect){w=Math.max(1,Number(el.text_box_width_mm)||28);h=Math.max(1,Number(el.text_box_height_mm)||14);}
        else if(el.font_family||el.text_wrap||el.text_markup||el.text_runs){const scaled=!el.text_markup&&!el.text_runs&&((Number(el.text_scale_x)||1)!==1||(Number(el.text_scale_y)||1)!==1),spec=scaled&&!el.font_size_pt?{...el,font_size_pt:Math.max(1,(Number(el.height_mm)||3)*.9*72/25.4)}:el;const layout=formattedTextLayout(spec,el.text_markup?parseMarkup(el.text_markup,text).text:text);w=layout.w;h=layout.h;if((el.text_runs?.length||el.letter_spacing_mm)&&!el.text_markup){
            const lines=formattedRangeLines({...el,font_family:el.font_family||'Arial',text_wrap:el.text_runs?.length?el.text_wrap!==false:!!el.text_wrap},text,el.text_runs||[]);
            const widest=Math.max(.1,...lines.lines.map(line=>line.width));
            w=el.text_fixed_width||el.text_wrap||el.text_auto_fit?Math.max(layout.w,widest):widest;
            h=Math.max(h,lines.lines.reduce((n,line)=>n+line.height*lines.spacing,0));
          }({x,y}=nativeTextOrigin(el,layout,x,y));
          // Centred or right text wider than its box is drawn around the box, past its left edge: the frame follows the text. The text itself never moves.
          if(el.text_runs?.length&&!el.text_markup&&!el.text_wrap&&!el.text_auto_fit&&!Number(el.rotation_deg)&&!el.flip_x&&!el.flip_y){const share={center:.5,right:1}[el.text_align]||0;x-=share*Math.max(0,w-Math.max(.1,Number(el.text_box_width_mm)||30));}}
        const scale=textScale(el);w*=scale.x;h*=scale.y;
      } else if (el.type === 'barcode128' || el.type === 'code39' || el.type === 'code93' || el.type === 'ean13') {
        const size = symbolSize(el, dpi, data);
        w = size.w;
        h = size.h;
      } else if (el.type === 'qrcode') {
        w = h = Number(el.width_mm) || (el.magnification || 4) * 5;
      } else if (el.type === 'rfid') {
        w = Math.max(2, Number(el.width_mm) || 10); h = Math.max(2, Number(el.height_mm) || 10);
      } else if (el.type === 'datamatrix') {
        w = h = (el.magnification || 5) * 4;
      } else if (el.type === 'image') {
        w = Number(el.width_mm) || 1; h = Number(el.height_mm) || 1;
        if(el.font_family&&el.barcode_bars&&el.barcode_spec?.show_text!==false){
          const barH=window.catalogBarHeightMm?.(el,w)??w*el.barcode_bars.bitmap_height/el.barcode_bars.bitmap_width;
          const hriSpec=window.catalogHriTextSpec?.(el,w)||{...el,text_box_width_mm:w,text_box_height_mm:0,vertical_align:'top'};
          const hriH=formattedTextLayout(hriSpec,el.barcode_display_text||el.barcode_spec.text||'').h;
          if(el.hri_placement==='top'){y-=hriH;h=barH+hriH;}else h=barH+hriH;
        }else if(el.barcode_spec&&window.catalogBarHeightMm)h=window.catalogBarHeightMm(el,w);
      } else if (el.type === 'box' || el.type === 'ellipse' || el.type === 'inverse' || el.type === 'line') {
        w = Number(el.width_mm) || 0; h = Math.max(Number(el.height_mm) || 0, el.thickness_mm || 0.3);
      }
      const contentBounds={x,y,w,h},border=el.border&&window.ObjectLayout?window.ObjectLayout.borderGeometry(el,contentBounds):null;
      boxes.push({ index, type: el.type, x, y, w, h,...(border?{...border.bounds,contentBounds}:{}),rotationCenter:{x:x+(Number.isFinite(el.rotation_pivot_x_mm)?el.rotation_pivot_x_mm:w/2),y:y+(Number.isFinite(el.rotation_pivot_y_mm)?el.rotation_pivot_y_mm:h/2)} });
    });
    return boxes;
  }

  function positionBounds(element,box,dpi=203,data={}){
    const native=['barcode128','code39','code93','ean13'].includes(element.type);
    if(!native&&!element.barcode_spec)return box;
    const content=box.contentBounds||box;
    const barHeight=native?symbolSize(element,dpi,data).barH:(window.catalogBarHeightMm?.(element,content.w)??(Number(element.barcode_spec.bar_height_mm)||content.h));
    return {...box,x:content.x,y:content.y,w:content.w,h:Math.max(.001,Number(barHeight)||content.h),contentBounds:{...content}};
  }

  function designSheetSize(template, extras) {
    if(extras?.exportViewport){const v=extras.exportViewport,dpi=extras.exportDpi||template.dpi||203;return {widthMm:v.w,heightMm:v.h,dpi,width:Math.max(1,mmToDots(v.w,dpi)),height:Math.max(1,mmToDots(v.h,dpi))};}
    const page = extras?.paperPage && template.page?.enabled ? template.page : null;
    const widthMm = Number(page ? page.width_mm : template.width_mm) || 50;
    const heightMm = Number(page ? page.height_mm : template.height_mm) || 25;
    const dpi = template.dpi || 203;
    return { widthMm, heightMm, dpi, width: Math.max(1, mmToDots(widthMm, dpi)), height: Math.max(1, mmToDots(heightMm, dpi)) };
  }

  function canvasToGraphicBytes(canvas,options={}) {
    const width = canvas.width, height = canvas.height;
    const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data;
    const stride = Math.ceil(width / 8);
    const bytes = new Uint8Array(stride * height);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const index = (y * width + x) * 4;
      if (pixels[index] * 0.299 + pixels[index + 1] * 0.587 + pixels[index + 2] * 0.114 < (options.dither?([[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]][y%4][x%4]+.5)*16:128) && pixels[index + 3] > 127) {
        bytes[y * stride + (x >> 3)] |= 128 >> (x & 7);
      }
    }
    return { width, height, stride, bytes, hex: Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('') };
  }

  const embeddedFonts=new Map();
  async function fontStyles(template){
    const families=new Set((template.elements||[]).map(e=>e.font_family).filter(Boolean));let css='';
    for(const sheet of document.styleSheets){let rules;try{rules=sheet.cssRules;}catch{continue;}
      for(const rule of rules||[]){if(rule.type!==CSSRule.FONT_FACE_RULE)continue;
        const family=rule.style.fontFamily.replace(/^["']|["']$/g,'');if(!families.has(family))continue;
        const match=rule.style.src.match(/url\(["']?([^"')]+)["']?\)/);if(!match)continue;
        const url=new URL(match[1],sheet.href||document.baseURI).href;
        if(!embeddedFonts.has(url))embeddedFonts.set(url,fetch(url).then(r=>{if(!r.ok)throw Error('Could not load print font');return r.blob();}).then(blob=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);})).catch(error=>{embeddedFonts.delete(url);throw error;}));
        css+=`@font-face{font-family:"${family}";src:url("${await embeddedFonts.get(url)}")}`;
      }
    }return css;
  }
  async function rasterizeDesignSheetCanvas(template, data, enabledIndices, qrCache, extras) {
    const size = designSheetSize(template, extras);
    if (size.width > 8192 || size.height > 8192 || size.width * size.height > 16000000) {
      throw new Error('Graphic object exceeds the print bitmap limit.');
    }
    await document.fonts.ready;
    const fonts=await fontStyles(template);
    let svg = renderPreviewSVG(template, data, enabledIndices, qrCache, {
      paperPage: !!extras?.paperPage,
      designSheet: extras?.designSheet !== false,
      ...(extras || {}),
    }).replace('<svg ', `<svg width="${size.width}" height="${size.height}" `);
    if(fonts)svg=svg.replace(/(<svg[^>]*>)/,'$1<style>'+esc(fonts)+'</style>');
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    try {
      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = async () => {
          try { if (image.decode) await image.decode(); } catch (_) {}
          resolve();
        };
        image.onerror = () => reject(new Error('Could not rasterize the design page'));
        image.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = size.width;
      canvas.height = size.height;
      const ctx = canvas.getContext('2d');
      if(!extras?.transparentBackground){ctx.fillStyle = '#fff';ctx.fillRect(0, 0, size.width, size.height);}
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, 0, 0, size.width, size.height);
      canvas.className = 'visual';
      if(extras?.printContentBounds&&!extras.inkViewportResolved&&window.PrintGeometry?.rasterInkViewport){
        const current=extras.printContentBounds;
        const refined=window.PrintGeometry.rasterInkViewport(template,current,ctx.getImageData(0,0,size.width,size.height));
        if(['x','y','w','h'].some(key=>Math.abs(refined[key]-current[key])>.001)){
          return await rasterizeDesignSheetCanvas(template,data,enabledIndices,qrCache,{...extras,printContentBounds:refined,inkViewportResolved:true});
        }
      }
      return canvas;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function textBackgroundFrameLocalMm(element,text){
    const l=formattedTextLayout(element,text);
    const bgBox=formattedTextBackgroundBox(element,l,text);
    const bgRect=formattedTextBackgroundRect(element,l,0,bgBox);
    return {x:bgRect.x,y:bgBox.yAdj,w:bgRect.w,h:bgBox.h,slanted:bgRect.slanted,layout:l};
  }
  function textBackgroundFrameLabelMm(element,text,margin={left:0,top:0}){
    const local=textBackgroundFrameLocalMm(element,text);
    const ox=(Number(element?.x_mm)||0)+(Number(margin.left)||0),oy=(Number(element?.y_mm)||0)+(Number(margin.top)||0);
    const scale=textScale(element);
    const l=local.layout;
    const inkDy=textBackgroundHugsInk(element,l,text)?textBackgroundInlineInkDyMm(element,l.fontSize,l.family,l.lines[0]):0;
    return {x:ox+local.x*scale.x,y:oy+local.y*scale.y,w:Math.max(.1,local.w*scale.x),h:Math.max(.1,local.h*scale.y),textY:oy+(l.offset+(l.baseline||0)+inkDy)*scale.y,...(local.slanted?{slanted:true}:{})};
  }
  /** First-line text anchor in label mm — matches renderFormattedText tx/ty (not the background rect). */
  function textInkOriginLabelMm(element,text,margin={left:0,top:0}){
    const l=formattedTextLayout(element,text);
    const scale=textScale(element);
    const ox=(Number(element?.x_mm)||0)+(Number(margin.left)||0);
    const oy=(Number(element?.y_mm)||0)+(Number(margin.top)||0);
    const bg=element.text_inverse?'#000':element.text_background||'none';
    const align=element.text_align||'left';
    const viewInkNudge=textBackgroundViewInkNudgeEligible(element,l,text,bg)?textBackgroundViewInkNudgeMm(element,l.fontSize,l.family,l.lines[0]):{dx:0,dy:0};
    const alignOffset=align==='right'||align==='end'?l.w:align==='center'||align==='middle'?l.w/2:0;
    const ty0=l.offset+l.supOffset+(l.baseline||0)+viewInkNudge.dy;
    return {x:ox+(alignOffset+viewInkNudge.dx)*scale.x,y:oy+ty0*scale.y,w:l.w*scale.x,fontSizeMm:l.fontSize};
  }
  function textBackgroundEditPaperLiftMm(fontSizeMm){
    return Math.max(.1,fontSizeMm)*.045;
  }
  /** Ink-only frame in label mm — matches the first typed glyph, not padded background chrome. */
  function textInkFrameLabelMm(element,text,margin={left:0,top:0}){
    const l=formattedTextLayout(element,text),scale=textScale(element),origin=textInkOriginLabelMm(element,text,margin);
    const inkW=Math.max(.1,(textHasInk(text)?l.w:Math.max(l.w,.1))*scale.x);
    const inkH=Math.max(.1,l.fontSize*scale.y);
    const align=element.text_align||'left',advance=l.widthOf(l.lines[0]||' ')*scale.x;
    const offset=align==='center'||align==='middle'?advance/2:align==='right'||align==='end'?advance:0;
    return {x:origin.x-offset,y:origin.y,w:inkW,h:inkH};
  }
  window.LabelPreview = {hasScript:textHasScript,scriptTextLayout, renderPreviewSVG, positionBounds, renderElement, renderShapeOutline, rasterizeCanvas, rasterizeDesignSheetCanvas, canvasToGraphicBytes, computeBoxes, drawFormattedTextCanvas, drawFormattedTextRangesCanvas, renderFormattedTextRanges, formattedRangeLines, updateTableSVG, effectPose, textBackgroundFrameLabelMm, textBackgroundInlineInkDyMm, textBackgroundViewInkNudgeMm, textBackgroundEditPaddingTopLiftMm, textInkOriginLabelMm, textInkFrameLabelMm, textBackgroundEditPaperLiftMm };
})();
