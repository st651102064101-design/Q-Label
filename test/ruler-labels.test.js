const test=require('node:test');
const assert=require('node:assert/strict');
const RulerLabels=require('../gui/ruler-labels');

test('ruler coordinates round tiny negative values to positive zero at displayed precision',()=>{
  assert.equal(RulerLabels.formatCoordinate(-0.001), '0.00','a sub-cent rounding residual must not display as negative zero');
  assert.equal(RulerLabels.formatCoordinate(-0), '0.00','signed zero uses the same zero origin label');
  assert.equal(RulerLabels.formatCoordinate(-0.01), '-0.01','real negative distances remain negative');
  assert.equal(RulerLabels.formatCoordinate(-0.0001,3), '0.000','zero normalization follows requested precision');
});

test('coordinate marker snaps to the green zero tick when the displayed value rounds to zero',()=>{
  assert.equal(RulerLabels.coordinatePosition(99.8,100,-0.004),100,'negative rounded zero aligns its red marker and label to the ruler origin');
  assert.equal(RulerLabels.coordinatePosition(100.2,100,0.004),100,'positive rounded zero also aligns to the origin');
  assert.equal(RulerLabels.coordinatePosition(98,100,-0.02),98,'a displayed nonzero distance retains the actual pointer position');
});

function context(){
  const calls=[];
  const value={fillStyle:'#000',textAlign:'start',textBaseline:'alphabetic',font:'10px sans-serif',
    measureText:text=>({width:String(text).length*6}),
    clearRect:(...args)=>calls.push({type:'clearRect',args}),
    fillRect:(...args)=>calls.push({type:'fillRect',args,fillStyle:value.fillStyle}),
    fillText:(...args)=>calls.push({type:'fillText',args,fillStyle:value.fillStyle,textAlign:value.textAlign,textBaseline:value.textBaseline}),
    save:()=>calls.push({type:'save'}),restore:()=>calls.push({type:'restore'}),
    translate:(...args)=>calls.push({type:'translate',args}),rotate:value=>calls.push({type:'rotate',value})
  };
  return {value,calls};
}

test('horizontal ruler numbers use a narrow label band that clears vertical ticks but not strip edges',()=>{
  const {value,calls}=context();
  const top=4,pad=RulerLabels.THICKNESS,band=RulerLabels.horizontalLabelBandHeight(pad);
  RulerLabels.horizontal(value,{pos:120,label:'12'},top,pad);
  const text=calls.find(call=>call.type==='fillText');
  assert.deepEqual(text.args,['12',120,top+pad/2]);
  assert.equal(text.fillStyle,'#16a34a');
  assert.equal(text.textAlign,'center');
  assert.equal(RulerLabels.TICK_STROKE,'#64748b');assert.equal(value.font,'600 15px Segoe UI,sans-serif');
  assert.equal(calls.some(call=>call.type==='clearRect'),false);
  assert.deepEqual(calls.filter(call=>call.type==='fillRect'),[
    {type:'fillRect',args:[112.5,top+(pad-band)/2,15,band],fillStyle:RulerLabels.BACKGROUND}
  ]);
  assert.ok(band<pad,'label band stays shorter than the ruler strip');
});

test('vertical ruler numbers are 50% larger with a matching light background',()=>{
  const {value,calls}=context();
  RulerLabels.vertical(value,{pos:90,label:'8'},RulerLabels.THICKNESS);
  const text=calls.find(call=>call.type==='fillText');
  assert.deepEqual(text.args,['8',0,0]);
  assert.equal(text.fillStyle,'#16a34a');
  assert.equal(text.textAlign,'center');
  assert.equal(text.textBaseline,'middle');
  assert.equal(value.font,'600 15px Segoe UI,sans-serif');
  assert.equal(calls.some(call=>call.type==='clearRect'),false);
  assert.deepEqual(calls.filter(call=>call.type==='fillRect'),[{type:'fillRect',args:[0,85.5,19.5,9],fillStyle:RulerLabels.BACKGROUND}]);
  assert.ok(calls.some(call=>call.type==='rotate'&&call.value===-Math.PI/2));
});

test('the light area behind an edge number stops exactly at the paper, on both rulers and at both ends',()=>{
  const pad=RulerLabels.THICKNESS,band=RulerLabels.horizontalLabelBandHeight(pad),bandTop=4+(pad-band)/2;
  // "0" is 6 px wide in this test context, so its box is 9 px: 4.5 px on each side of the tick.
  for(const [name,pos,light,outside] of [
    ['zero at the start of the paper',100,[100,4.5],[95.5,4.5]],
    ['last number at the end of the paper',300,[295.5,4.5],[300,4.5]],
    ['number close to the end of the paper',298,[293.5,6.5],[300,2.5]],
    ['number inside the paper',200,[195.5,9],null],
  ]){
    const across=context(),down=context(),entry={pos,label:'0',onPaper:true,paperStart:100,paperEnd:300};
    RulerLabels.horizontal(across.value,entry,4,pad);
    RulerLabels.vertical(down.value,entry,pad);
    const painted=(calls,colour)=>calls.filter(call=>call.type==='fillRect'&&call.fillStyle===colour).map(call=>call.args);
    assert.deepEqual(painted(across.calls,RulerLabels.BACKGROUND),[[light[0],bandTop,light[1],band]],'horizontal, light part: '+name);
    assert.deepEqual(painted(across.calls,RulerLabels.STRIP_OUTSIDE),outside?[[outside[0],bandTop,outside[1],band]]:[],'horizontal, part off the paper: '+name);
    assert.deepEqual(painted(down.calls,RulerLabels.BACKGROUND),[[0,light[0],pad,light[1]]],'vertical, light part: '+name);
    assert.deepEqual(painted(down.calls,RulerLabels.STRIP_OUTSIDE),outside?[[0,outside[0],pad,outside[1]]]:[],'vertical, part off the paper: '+name);
    assert.deepEqual(across.calls.find(call=>call.type==='fillText').args,['0',pos,4+pad/2],'the number stays centred on its tick: '+name);
  }
});

test('off-paper ruler numbers clear tick marks beneath text and leave no box in the strip',()=>{
  const horizontal=context(),vertical=context();
  RulerLabels.horizontal(horizontal.value,{pos:40,label:'-1',onPaper:false},4,RulerLabels.THICKNESS);
  RulerLabels.vertical(vertical.value,{pos:60,label:'-1',onPaper:false},RulerLabels.THICKNESS);
  for(const {calls} of [horizontal,vertical]){
    const text=calls.find(call=>call.type==='fillText');
    assert.equal(text?.args[0],'-1','the off-paper integer coordinate is still drawn');
    assert.equal(text.fillStyle,'#16a34a','off-paper coordinates keep ruler number styling');
    assert.equal(calls.some(call=>call.type==='clearRect'),false,'no hole in the strip: the dark theme or a sheet behind the ruler would show through as a box');
    assert.ok(calls.filter(call=>call.type==='fillRect').every(call=>call.fillStyle===RulerLabels.STRIP_OUTSIDE),'the number stands on the colour of the strip outside the paper');
    assert.deepEqual(calls.filter(call=>call.type==='fillRect').map(call=>call.args),[
      horizontal.calls===calls?[32.5,6,15,15.5]:[0,52.5,RulerLabels.THICKNESS,15]
    ],'the ruler tick is erased only from behind the coordinate digits');
  }
});

test('off-paper label clearing preserves any part of its text band that overlaps the paper',()=>{
  const horizontal=context(),vertical=context();
  RulerLabels.horizontal(horizontal.value,{pos:4,label:'-1',onPaper:false,paperStart:0,paperEnd:10},4,RulerLabels.THICKNESS);
  RulerLabels.vertical(vertical.value,{pos:4,label:'-1',onPaper:false,paperStart:0,paperEnd:10},RulerLabels.THICKNESS);
  assert.deepEqual(horizontal.calls.filter(call=>call.type==='fillRect').map(call=>call.args),[
    [-3.5,6,3.5,15.5],[10,6,1.5,15.5]
  ]);
  assert.deepEqual(vertical.calls.filter(call=>call.type==='fillRect').map(call=>call.args),[
    [0,-3.5,RulerLabels.THICKNESS,3.5],[0,10,RulerLabels.THICKNESS,1.5]
  ]);
});

test('the ruler numbers meet both paper edges, and far from a small label the rounding does not grow',()=>{
  // 10 mm are 25.4 pixels, painted as 25 whole pixels from 100 to 125.
  const at=mm=>RulerLabels.tickPosition(mm,100,25,10,2.54);
  assert.deepEqual([at(0),at(5),at(10)],[100,112.5,125]);
  for(const [mm,exact] of [[100,125+90*2.54],[11,125+2.54],[-1,100-2.54],[-50,100-50*2.54]])assert.ok(Math.abs(at(mm)-exact)<1e-9,mm+' mm: '+at(mm));
});

test('vertical ruler zero stays aligned to the paper top after frame borders and scrolling',()=>{
  const frameTop=100,frameClientTop=2,paperTop=42;
  const rulerTop=frameTop+frameClientTop;
  const origin=RulerLabels.verticalOrigin(paperTop,frameTop,frameClientTop);
  assert.equal(rulerTop+origin,paperTop,'the zero tick is drawn at the paper top in viewport coordinates');
});

test('vertical ruler visible span is clipped to the visible paper height',()=>{
  assert.deepEqual(RulerLabels.visibleSpan(80,300,600),{start:80,end:380},'ruler starts and ends exactly with a fully visible paper');
  assert.deepEqual(RulerLabels.visibleSpan(-20,120,600),{start:0,end:100},'a paper clipped by the viewport ruler starts at the viewport edge');
  assert.deepEqual(RulerLabels.visibleSpan(80,300,200),{start:80,end:200},'a paper extending below the viewport is clipped at the viewport edge');
  assert.deepEqual(RulerLabels.visibleSpan(80,300,600,100),{start:100,end:380},'a navbar overlay may hide the paper top without extending the ruler above it');
  assert.deepEqual(RulerLabels.visibleSpan(0,600,600,100),{start:100,end:600},'the ruler itself spans all visible space below a navbar even beyond paper');
});

test('visible ruler ticks include the zero origin and extend to the visible paper edge',()=>{
  assert.equal(RulerLabels.tickStartIndex(100,82,720,20),0,'start ticks at the true visible ruler edge rather than after its padding');
  assert.equal(RulerLabels.tickStartIndex(100,101,720,20),1,'a zero tick above the visible area is not forced into the range');
  assert.equal(RulerLabels.tickStartIndex(-20,0,720,20),1,'do not add a zero tick that is above the visible ruler');
  assert.deepEqual(RulerLabels.visibleSpan(0,720,720,82),{start:82,end:720},'the fixed strip covers through the paper bottom after the navbar');
  assert.equal(RulerLabels.visibleHeight(610,636,729,82),636,'extend to the paper bottom when it passes the frame');
  assert.equal(RulerLabels.visibleHeight(700,636,729,82),647,'fill the visible frame when the page is shorter than the viewport');
  assert.equal(RulerLabels.visibleHeight(700,636,782,82),700,'fill the frame height when the page fits inside the frame');
});

test('off-paper ruler strip uses workspace tone and paper span keeps ruler background',()=>{
  const horizontal=context();
  RulerLabels.paintOffPaperStrip(horizontal.value,'horizontal',400,19.5,24,80,400);
  RulerLabels.paintPaperStrip(horizontal.value,'horizontal',120,80,400,19.5,24,19.5);
  assert.deepEqual(horizontal.calls.filter(call=>call.type==='fillRect'),[
    {type:'fillRect',args:[80,24,320,19.5],fillStyle:RulerLabels.STRIP_OUTSIDE},
    {type:'fillRect',args:[120,24,80,19.5],fillStyle:RulerLabels.BACKGROUND}
  ]);
});

test('ruler background is painted only across the measured paper span',()=>{
  const horizontal=context(),vertical=context();
  const h=RulerLabels.paintPaperStrip(horizontal.value,'horizontal',80,120,400,19.5,24,19.5);
  const v=RulerLabels.paintPaperStrip(vertical.value,'vertical',100,150,400,19.5,0,40);
  assert.deepEqual(h,{start:80,end:200});
  assert.deepEqual(horizontal.calls.filter(call=>call.type==='fillRect'),[
    {type:'fillRect',args:[80,24,120,19.5],fillStyle:RulerLabels.BACKGROUND}
  ],'horizontal area outside paper remains transparent');
  assert.deepEqual(v,{start:100,end:250});
  assert.deepEqual(vertical.calls.filter(call=>call.type==='fillRect'),[
    {type:'fillRect',args:[0,100,19.5,150],fillStyle:RulerLabels.BACKGROUND}
  ],'vertical area outside paper remains transparent');
});

test('paper ruler background is clipped to visible paper bounds',()=>{
  const {value,calls}=context();
  const span=RulerLabels.paintPaperStrip(value,'horizontal',-20,90,60,19.5,12,19.5);
  assert.deepEqual(span,{start:19.5,end:60});
  assert.deepEqual(calls.filter(call=>call.type==='fillRect'),[
    {type:'fillRect',args:[19.5,12,40.5,19.5],fillStyle:RulerLabels.BACKGROUND}
  ]);
});

test('paintIntersectionCorner fills a plain workspace square at ruler junctions',()=>{
  const {value,calls}=context();
  RulerLabels.paintIntersectionCorner(value,4,8,19.5);
  assert.deepEqual(calls.filter(call=>call.type==='fillRect'),[
    {type:'fillRect',args:[4,8,19.5,19.5],fillStyle:RulerLabels.STRIP_OUTSIDE},
  ]);
});

test('ruler label intervals are fixed to the zero coordinate, independent of viewport phase',()=>{
 for(const pixelsPerUnit of [.3,3,6.5,11,40,100,600]){const interval=RulerLabels.labelInterval(pixelsPerUnit);assert.ok(interval>=1);assert.ok(interval*pixelsPerUnit>=64-1e-9);assert.equal(RulerLabels.isLabelTick(0,interval),true);assert.equal(RulerLabels.isLabelTick(-interval,interval),true);assert.equal(RulerLabels.isLabelTick(interval,interval),true);assert.equal(RulerLabels.isLabelTick(interval/2,interval),false);
 const labels=origin=>{const result=[];for(let i=Math.ceil((20-origin)/pixelsPerUnit);i<=Math.floor((1000-origin)/pixelsPerUnit);i++)if(RulerLabels.isLabelTick(i,interval))result.push(i);return result;};const a=labels(400),b=labels(417),lo=Math.max(a[0],b[0]),hi=Math.min(a.at(-1),b.at(-1));assert.deepEqual(a.filter(v=>v>=lo&&v<=hi),b.filter(v=>v>=lo&&v<=hi));}
 assert.equal(RulerLabels.labelInterval(11),10);assert.equal(RulerLabels.isLabelTick(9.999999999999998,10),true);assert.equal(RulerLabels.isLabelTick(-30,10),true);assert.equal(RulerLabels.isLabelTick(-31,10),false);
});
