'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { createCanvas } = require('@napi-rs/canvas');

test('italic background follows the actual skewed ink through width changes and repeats', () => {
  const window = {};
  const document = {createElement: () => createCanvas(1, 1)};
  vm.runInNewContext(fs.readFileSync(require.resolve('../gui/preview.js'), 'utf8'), {window, document});
  for (const [text, stretch] of [['Italic', 1], ['Italic', 1.4], ['flying', 1], ['Long text with curved end c', .75]]) {
    const element = {type:'text', font_family:'Arial', italic:true, text_background:'#fff', font_size_pt:36, text_width_percent:stretch*100};
    const frame = window.LabelPreview.textBackgroundFrameLabelMm(element, text);
    const anchor = window.LabelPreview.textInkOriginLabelMm(element, text);
    const px = 10, margin = 80;
    const canvas = createCanvas(2000, 300), ctx = canvas.getContext('2d');
    ctx.font = '400 ' + (anchor.fontSizeMm * px) + 'px "Arial"';
    ctx.textBaseline = 'hanging';
    ctx.translate(margin + anchor.x*px, margin + anchor.y*px);
    ctx.scale(stretch, 1);
    ctx.transform(1, 0, Math.tan(-14*Math.PI/180), 1, 0, 0);
    ctx.fillText(text, 0, 0);
    const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let left = Infinity, right = -Infinity;
    for (let i = 3; i < rgba.length; i += 4) if (rgba[i] >= 32) {
      const x = (i-3)/4 % canvas.width;
      left = Math.min(left, x);
      right = Math.max(right, x+1);
    }
    assert.ok(Math.abs(left - margin - frame.x*px)<3, text + ' left edge follows the tilted glyph');
    assert.ok(Math.abs(right - margin - (frame.x+frame.w)*px)<3, text + ' right edge excludes the empty top corner');
  }
});

test('formatted text layout includes bold and italic flags', () => {
  const source = fs.readFileSync(require.resolve('../gui/preview.js'), 'utf8');
  assert.match(source, /function textUsesFormattedLayout/);
  assert.match(source, /el\?\.italic/);
  assert.match(source, /skewX\(\$\{TEXT_SLANT_SKEW_DEG\}\)/);
});

test('text background width grows with single-line ink when wrap is off', () => {
  const source = fs.readFileSync(require.resolve('../gui/preview.js'), 'utf8');
  const renderer = fs.readFileSync(require.resolve('../gui/renderer.js'), 'utf8');
  assert.doesNotMatch(source, /text_box_width_mm\)>0\),w=useBoxWidth\?boxW:naturalWidth/);
  assert.match(source, /textHasInk/);
  assert.match(source, /else if\(el\.text_wrap\)w=Math\.max\(boxW,inkW\)/);
  assert.match(source, /!\hasInk\)\?Math\.max\(naturalH,boxHeight\):Math\.max\(naturalH/);
  assert.match(source, /function textShowsBackground\(text\)\{return String\(text\?\?''\)\.length>0;\}/);
  assert.match(source, /function hangingInkBackgroundMm\(style,fontSizeMm,family,text\)/);
  assert.match(source, /function measureLineInkPaddingMm\(style,fontSizeMm,family,line\)/);
  assert.match(source, /function textBackgroundHugsInk\(el,l,text\)/);
  assert.match(source, /function formattedTextBackgroundRect\(el,l,x,bgBox\)/);
  assert.match(source, /function textBackgroundFrameLocalMm\(element,text\)/);
  assert.match(source, /const bgRect=formattedTextBackgroundRect\(element,l,0,bgBox\)/);
  assert.match(source, /TEXT_FRAME_MIN_HEIGHT_EM=1\.28/);
  assert.match(source, /function textSelectionFrameVerticalBox\(fontSizeMm,contentYAdj,contentH,layoutOffset,symmetricPadMm\)/);
  assert.match(source, /function textVerticalContentBoxMm\(style,fontSizeMm,family,text,symmetricPadMm\)/);
  assert.doesNotMatch(source, /TEXT_FRAME_TOP_PAD_EM/);
  assert.match(source, /const topExtra=Math\.max\(stroke,bottomInnerPad\+Math\.max\(0,ink\.yAdj\)\)/);
  assert.match(renderer, /const topExtra=Math\.max\(strokeHalf,bottomInnerPad\+Math\.max\(0,inkY-y\)\)/);
  assert.match(source, /function textBackgroundEditPaddingTopLiftMm\(style,fontSizeMm,family,text\)/);
  assert.match(source, /ink\.yAdj\*\.42\+fontMm\*\.085/);
  assert.match(renderer, /function canvasTextInputScreenTopFromViewFrame\(/);
  assert.match(renderer, /function canvasTextInputScreenLeftFromViewFrame\(/);
  assert.match(source, /function textInkOriginLabelMm\(element,text,margin=\{left:0,top:0\}\)/);
  assert.match(source, /function textBackgroundEditPaperLiftMm\(fontSizeMm\)/);
  assert.match(source, /ty0=l\.offset\+l\.supOffset/);
  assert.match(renderer, /textInkOriginLabelMm/);
  assert.match(renderer, /textBackgroundEditPaperLiftMm/);
  assert.match(renderer, /origin\.y-lift/);
  assert.match(renderer, /dataEditPaperTyping/);
  assert.match(renderer, /function alignTextInkOriginToLabelPoint\(element,pointLabelMm\)/);
  assert.match(renderer, /options\.alignInkToPoint/);
  assert.match(source, /bottomInnerPad\+Math\.max\(0,ink\.yAdj\)/);
  assert.match(source, /const inkBottom=ink\.yAdj\+ink\.h/);
  assert.match(source, /function textBackgroundInlineInkDyMm\(style,fontSizeMm,family,text\)/);
  assert.match(source, /cssBaseline=ascent\+\(fontPx-ascent-descent\)\/2/);
  assert.match(source, /function textBackgroundViewInkNudgeEligible\(el,l,text,bg\)/);
  assert.match(source, /function textBackgroundViewInkNudgeMm\(style,fontSizeMm,family,text\)/);
  assert.match(source, /textBackgroundViewInkNudgeEligible\(el,l,text,bg\)/);
  assert.match(source, /viewInkNudge\.dx/);
  // The view nudge is horizontal only: the vertical term (ink.yAdj*.16+fontMm*.155) was dropped, so dy stays 0.
  assert.match(source, /dx:-Math\.max\(0,fontMm\*\.074\+pad\.left\*\.066\),\s*dy:0,/);
  assert.match(source, /dx:-Math\.max\(0,fontMm\*\.074\+pad\.left\*\.066\)/);
  assert.match(source, /zebraViewNudge\.dx/);
  assert.match(source, /i===0\?bgInkDy:0/);
  assert.match(source, /const frame=textSelectionFrameVerticalBox\(l\.fontSize,content\.yAdj,content\.h,l\.offset,null\)/);
  assert.match(source, /const bgRect=formattedTextBackgroundRect\(el,l,x,bgBox\)/);
  assert.match(source, /formattedTextBackgroundBox\(el,l,text\)/);
  assert.match(source, /TEXT_SELECTION_CHROME_OUTSET_EM=\.075/);
  assert.match(source, /chromeOutset:chrome,w/);
  assert.match(source, /x-bgBox\.leftPad-chrome,w/);
  assert.match(source, /textVerticalContentBoxMm\(style,fontSizeMm,family,text,symmetricPadMm\)/);
  assert.match(source, /const content=textVerticalContentBoxMm\(el,l\.fontSize,l\.family,l\.lines\[0\],null\)/);
  assert.match(source, /ink\.yAdj-p-stroke,bodyBottom=ink\.yAdj\+ink\.h\+p\+stroke/);
  assert.match(source, /bg!=='none'&&textShowsBackground\(text\)\?`<rect data-text-background="true"/);
});

test('Data Edit inline editor paints text background on the textarea', () => {
  const source = fs.readFileSync(require.resolve('../gui/renderer.js'), 'utf8');
  assert.match(source, /scheduleDataEditTextBackground/);
  assert.match(source, /refreshDataEditTextBackground/);
});

test('empty canvas placeholder keeps ghost text without SVG text background', () => {
  const source = fs.readFileSync(require.resolve('../gui/renderer.js'), 'utf8');
  assert.match(source, /text:'Text',text_background:'none',text_inverse:false/);
  assert.match(source, /data-text-background-live="true"\]`\)\.forEach\(node=>node\.remove\(\)/);
});
