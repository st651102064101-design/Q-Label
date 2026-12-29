'use strict';
const {app}=require('electron');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
app.setPath('appData',fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-ruler-')));
const timeout=setTimeout(()=>{console.error('Ruler runtime timed out');app.exit(1);},45000);
app.on('browser-window-created',(_event,win)=>{
  const hide=()=>win.hide();win.on('show',hide);
  win.webContents.once('did-finish-load',async()=>{
    try{
      const result=await win.webContents.executeJavaScript(`(async()=>{
        while(appInitializing)await new Promise(resolve=>setTimeout(resolve,50));
        hideProjectHome();autoSaveEnabled=false;document.body.classList.add('ruler-fixed');Object.defineProperty(window,'devicePixelRatio',{configurable:true,value:2});
        editing={name:'Ruler check',width_mm:100,height_mm:80,dpi:203,unit:'in',margin_mm:{left:0,top:0},elements:[],values:{}};drawEditorCanvas();
        const samples=[],verticalLabels=[],outsideBands={x:[],y:[]},originalH=RulerLabels.horizontal,originalV=RulerLabels.vertical,dpr=devicePixelRatio||1;
        const check=(context,x,y,axis)=>{
          const pixel=[...context.getImageData(Math.floor(x*dpr),Math.floor(y*dpr),1,1).data];
          if(pixel.join(',')!=='243,244,246,255')throw Error(axis+' label exposes dark/transparent background: '+pixel);
          if(!context.font.includes('15px'))throw Error(axis+' labels were not enlarged');
          samples.push({axis,pixel,font:context.font});
        };
        const checkOutsideNumber=(context,entry,axis,top,pad)=>{
          const span=context.measureText(entry.label).width+6,left=axis==='x'?Math.max(0,entry.pos-span/2):0,right=axis==='x'?Math.min(context.canvas.clientWidth||context.canvas.width/dpr,entry.pos+span/2):pad;
          const y=axis==='x'?top:Math.max(0,entry.pos-span/2),bottom=axis==='x'?top+pad:Math.min(context.canvas.height/dpr,entry.pos+span/2);
          outsideBands[axis].push(axis==='x'?[left,right]:[y,bottom]);
          const pixels=context.getImageData(Math.floor(left*dpr),Math.floor(y*dpr),Math.max(1,Math.ceil((right-left)*dpr)),Math.max(1,Math.ceil((bottom-y)*dpr))).data;
          let green=false;for(let i=0;i<pixels.length;i+=4)if(pixels[i+1]>80&&pixels[i+1]>pixels[i]*1.35&&pixels[i+1]>pixels[i+2]*1.15){green=true;break;}
          if(!green)throw Error(axis+' off-paper integer label was not painted: '+entry.label);
          if(axis==='y')for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]>40&&pixels[i]<100&&pixels[i+1]<100&&pixels[i+2]<100)throw Error(axis+' off-paper coordinate '+entry.label+' has a dark tick crossing its digits');
          samples.push({axis,offPaper:true,label:entry.label});
        };
        // The last number stands on the paper edge: its light half is the one on the paper.
        const inside=entry=>Math.min(entry.pos,entry.paperEnd-1);
        RulerLabels.horizontal=(context,entry,top,pad)=>{originalH(context,entry,top,pad);if(entry.onPaper===false)checkOutsideNumber(context,entry,'x',top,pad);else check(context,inside(entry),top+(pad-RulerLabels.horizontalLabelBandHeight(pad))/2+1,'x');};
        RulerLabels.vertical=(context,entry,pad)=>{verticalLabels.push(entry.label);originalV(context,entry,pad);if(entry.onPaper===false)checkOutsideNumber(context,entry,'y',0,pad);else check(context,1,inside(entry),'y');};
        drawPreviewRuler();
        const frameForZero=document.getElementById('previewFrame');
        const runtimeWrap=frameForZero.querySelector('.canvaswrap'),savedRulerTransform=runtimeWrap.style.transform,initialFrame=frameForZero.getBoundingClientRect(),initialSvg=runtimeWrap.querySelector('svg').getBoundingClientRect(),visibleOriginTop=Math.max(0,(Number(document.getElementById('previewRuler').dataset.pointerTop)||0)-frameForZero.clientTop),initialOrigin=RulerLabels.verticalOrigin(initialSvg.top,initialFrame.top,frameForZero.clientTop);
        if(initialOrigin<visibleOriginTop)runtimeWrap.style.transform='translate(0px, '+(visibleOriginTop-initialOrigin+5)+'px)';drawPreviewRuler();
        for(const unit of ['in','mm','dots']){settings.unit=unit;editing.unit=unit;drawPreviewRuler();}
        runtimeWrap.style.transform=savedRulerTransform;outsideBands.x.length=outsideBands.y.length=0;drawPreviewRuler();
        RulerLabels.horizontal=originalH;RulerLabels.vertical=originalV;
        if(!samples.some(sample=>sample.axis==='x')||!samples.some(sample=>sample.axis==='y'))throw Error('Both ruler axes must have labels');
        const ruler=document.getElementById('previewRuler'),leftRuler=document.getElementById('previewLeftRuler'),frame=document.getElementById('previewFrame'),svg=frame.querySelector('.canvaswrap > svg'),fr=frame.getBoundingClientRect(),sr=svg.getBoundingClientRect(),pad=RulerLabels.THICKNESS,w=frame.clientWidth,h=frame.clientHeight,rulerTop=Number(ruler.dataset.pointerTop)||0,ox=sr.left-fr.left-frame.clientLeft,oy=RulerLabels.verticalOrigin(sr.top,fr.top,frame.clientTop);
        const leftHeight=parseFloat(leftRuler.style.height),leftTop=Math.max(0,rulerTop-frame.clientTop),expectedSpan=RulerLabels.visibleSpan(0,leftHeight,leftHeight,leftTop),clipValues=(leftRuler.style.clipPath.match(/[0-9.]+/g)||[]).map(Number);
        if(!verticalLabels.includes('0'))throw Error('Vertical ruler must display its zero label at the visible paper origin: '+JSON.stringify({verticalLabels,origin:oy,frameHeight:h,rulerTop,paperHeight:sr.height,leftHeight}));
        if(clipValues.length<3||Math.abs(clipValues[0]-expectedSpan.start)>.5||Math.abs(clipValues[2]-(leftHeight-expectedSpan.end))>.5)throw Error('Vertical ruler does not span the visible viewport below the navbar: '+leftRuler.style.clipPath);
        if(Math.abs(leftRuler.getBoundingClientRect().height-parseFloat(leftRuler.style.height))>.5)throw Error('Vertical ruler CSS height must match its clipped drawing height independently from device pixel ratio');
        const alpha=(canvas,x,y)=>canvas.getContext('2d').getImageData(Math.floor(x*dpr),Math.floor(y*dpr),1,1).data[3];
        // Off-paper number labels deliberately clear their own tick band.
        // Measure the exposed strip between labels, outside corners and scrollbars.
        const inset=Number(ruler.dataset.pointerLeft)-pad;
        const outsidePoint=(axis,lo,hi,start,end)=>{
          for(let p=Math.ceil(lo+3);p<hi-3;p++){
            if(p>=start-2&&p<=end+2)continue;
            if(!outsideBands[axis].some(([a,b])=>p>=a-1&&p<=b+1))return p;
          }
          return null;
        };
        const paperLeft=Math.max(inset+pad,ox),paperRight=Math.min(w,ox+sr.width),outsideX=outsidePoint('x',inset+pad,w-17-pad,paperLeft,paperRight);
        const sample=(canvas,x,y)=>[...canvas.getContext('2d').getImageData(Math.floor(x*dpr),Math.floor(y*dpr),1,1).data];
        if(outsideX===null||alpha(ruler,outsideX,rulerTop+pad-1)!==255)throw Error('Horizontal ruler strip stays opaque outside the paper');
        if(sample(ruler,outsideX,rulerTop+pad-1).slice(0,3).join(',')!=='209,213,219')throw Error('Horizontal ruler outside paper uses workspace strip tone: '+sample(ruler,outsideX,rulerTop+pad-1));
        if(alpha(ruler,(paperLeft+paperRight)/2,rulerTop+pad-1)!==255)throw Error('Horizontal ruler over the paper lost its background');
        if(sample(ruler,(paperLeft+paperRight)/2,rulerTop+pad-1).slice(0,3).join(',')!=='243,244,246')throw Error('Horizontal ruler over paper keeps light paper tone');
        // The light strip starts and ends exactly at the paper, also behind the numbers on its edges ("0" and the last one).
        const isLight=(canvas,x,y)=>sample(canvas,x,y).slice(0,3).join(',')==='243,244,246',edges=[],edgeNumbers=new Set();
        const paperWrap=frame.querySelector('.canvaswrap'),paperMove=paperWrap.style.transform,shift=Math.max(0,rulerTop+pad+30-oy);
        paperWrap.style.transform='translate(0px, '+shift+'px)';
        RulerLabels.horizontal=(context,entry,top,thickness)=>{originalH(context,entry,top,thickness);if(Math.min(Math.abs(entry.pos-entry.paperStart),Math.abs(entry.pos-entry.paperEnd))<1)edgeNumbers.add('x'+entry.label);};
        RulerLabels.vertical=(context,entry,thickness)=>{originalV(context,entry,thickness);if(Math.min(Math.abs(entry.pos-entry.paperStart),Math.abs(entry.pos-entry.paperEnd))<1)edgeNumbers.add('y'+entry.label);};
        for(const unit of ['in','mm']){
          settings.unit=unit;editing.unit=unit;drawPreviewRuler();
          const box=svg.getBoundingClientRect(),left=box.left-fr.left-frame.clientLeft,top=RulerLabels.verticalOrigin(box.top,fr.top,frame.clientTop),right=left+box.width,bottom=top+box.height;
          for(let d=1;d<=9;d+=.5){
            if(left-d>inset+pad&&isLight(ruler,left-d,rulerTop+pad/2))edges.push(unit+' '+d+' px left of the paper');
            if(right+d<w-17-pad&&isLight(ruler,right+d,rulerTop+pad/2))edges.push(unit+' '+d+' px right of the paper');
            if(top-d>rulerTop+pad&&isLight(leftRuler,1,top-d))edges.push(unit+' '+d+' px above the paper');
            if(bottom+d<h-17-pad&&isLight(leftRuler,1,bottom+d))edges.push(unit+' '+d+' px below the paper');
          }
          if(!isLight(ruler,left+1,rulerTop+pad-1)||!isLight(leftRuler,1,top+1))edges.push(unit+' not light at the first pixel of the paper');
        }
        RulerLabels.horizontal=originalH;RulerLabels.vertical=originalV;paperWrap.style.transform=paperMove;drawPreviewRuler();
        for(const name of ['x0','y0'])if(!edgeNumbers.has(name))throw Error('The check needs the number 0 on both paper edges: '+[...edgeNumbers]);
        if(edges.length)throw Error('The light ruler strip reaches past the paper: '+edges.join('; '));
        const cornerTone='209,213,219',cornerX=inset+pad/2,cornerY=rulerTop+Math.max(1,pad/2);
        if(sample(ruler,cornerX,cornerY).slice(0,3).join(',')!==cornerTone)throw Error('Ruler intersection corner must stay a plain strip without unit badge or ticks: '+sample(ruler,cornerX,cornerY));
        for(let dx=0;dx<pad;dx+=2){const tick=sample(ruler,inset+dx,rulerTop+pad/2);if(tick[0]<120&&tick[1]<120&&tick[2]<120)throw Error('Horizontal ruler ticks must not cross the intersection corner');}
        const pageTop=Math.max(rulerTop+pad,oy),pageBottom=Math.min(h,oy+sr.height),outsideY=outsidePoint('y',rulerTop+pad,h-17-pad,pageTop,pageBottom);
        if(outsideY===null||alpha(leftRuler,pad-1,outsideY)!==255)throw Error('Vertical ruler strip stays opaque outside the paper');
        if(sample(leftRuler,pad-1,outsideY).slice(0,3).join(',')!=='209,213,219')throw Error('Vertical ruler outside paper uses workspace strip tone');
        if(alpha(leftRuler,1,(pageTop+pageBottom)/2)!==255)throw Error('Vertical ruler over the paper lost its background');
        if(sample(leftRuler,1,(pageTop+pageBottom)/2).slice(0,3).join(',')!=='243,244,246')throw Error('Vertical ruler over paper keeps light paper tone');
        const wrap=frame.querySelector('.canvaswrap'),savedTransform=wrap.style.transform,outsideLabels=[];
        RulerLabels.vertical=(context,entry,thickness)=>{originalV(context,entry,thickness);if(entry.onPaper===false)outsideLabels.push(entry);};
        const outsideUnit=measureUnit(),outsideFactor=outsideUnit==='dots'?25.4/editing.dpi:outsideUnit==='in'?25.4:outsideUnit==='cm'?10:outsideUnit==='mil'?.0254:1,outsideScale=sr.height/svg.viewBox.baseVal.height*outsideFactor,outsideInterval=RulerLabels.labelInterval(outsideScale)*outsideScale,outsideShift=Math.max(180,rulerTop-oy+2*outsideInterval);wrap.style.transform='translate(0px, '+outsideShift+'px)';drawPreviewRuler();wrap.style.transform=savedTransform;drawPreviewRuler();RulerLabels.vertical=originalV;
        if(!outsideLabels.length)throw Error('Vertical ruler did not draw integer labels outside measured paper when viewport space was available');
        const originalFrameHeight=frame.style.height,originalFrameFlex=frame.style.flex;frame.style.flex='none';frame.style.height=Math.max(200,h-100)+'px';drawPreviewRuler();
        const reducedHeight=frame.clientHeight,reducedSvg=svg.getBoundingClientRect(),reducedOy=RulerLabels.verticalOrigin(reducedSvg.top,frame.getBoundingClientRect().top,frame.clientTop),push=Math.max(0,reducedHeight-(reducedOy+reducedSvg.height)+30);
        wrap.style.transform='translate(0px, '+push+'px)';drawPreviewRuler();
        const shiftedSvg=svg.getBoundingClientRect(),frameBox=frame.getBoundingClientRect(),yTop=frameBox.top+frame.clientTop,paperBottom=shiftedSvg.bottom-yTop,expectedHeight=RulerLabels.visibleHeight(reducedHeight,paperBottom,frameBox.bottom,yTop),actualHeight=parseFloat(leftRuler.style.height);
        if(Math.abs(actualHeight-expectedHeight)>.5)throw Error('Vertical ruler must match the visible frame or paper span: '+JSON.stringify({actualHeight,expectedHeight,reducedHeight,paperBottom}));
        wrap.style.transform=savedTransform;frame.style.height=originalFrameHeight;frame.style.flex=originalFrameFlex;drawPreviewRuler();
        const thickness=parseFloat(document.getElementById('previewLeftRuler').style.width);
        if(thickness!==19.5)throw Error('Ruler strip was not enlarged by 50%');
        return {thickness,fontSize:15,samples:samples.length,axes:['x','y'],units:['in','mm','dots'],paperBackground:true,lightStripEndsAtPaper:[...edgeNumbers],outsidePaperOpaqueStrip:true,verticalRulerFillsViewport:true,zeroLabel:true,extendsToVisiblePaperBottom:true,outsidePaperNumbers:outsideLabels.length,visibleSpan:expectedSpan};
      })()`);
      win.removeListener('show',hide);win.showInactive();await new Promise(resolve=>setTimeout(resolve,200));
      const shot=await win.webContents.capturePage();fs.mkdirSync(path.join(__dirname,'..','test-results'),{recursive:true});fs.writeFileSync(path.join(__dirname,'..','test-results','ruler-appearance.png'),shot.toPNG());
      console.log('PASS '+JSON.stringify(result));clearTimeout(timeout);app.exit(0);
    }catch(error){console.error(error.stack);clearTimeout(timeout);app.exit(1);}
  });
});
require('../gui/main');
