'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {parseHostStatus,readHostStatus}=require('../lib/printer-media-profile');
function host({paper=0,pause=0,head=0,ribbon=0}={}){
  return '\x02030,'+paper+','+pause+',0800,001,0,0,0,000,0,0,0\x03\r\n\x02000,0,'+head+','+ribbon+',1,2,0,0,00000000,1,000\x03\r\n\x020000,0\x03';
}
test('Zebra host status distinguishes all four faults and preserves raw fields',async()=>{
  const raw=host({paper:1,pause:1,head:1,ribbon:1});
  const parsed=parseHostStatus(raw);
  assert.equal(parsed.ribbon_out,'1');
  assert.equal(parsed.head_up,'1');
  assert.equal(parsed.label_length_dots,800);
  for(const [key,label] of Object.entries({paper:'Paper out',pause:'Paused',head:'Printhead open',ribbon:'Ribbon out'})){
    const out=await readHostStatus({host:'127.0.0.1',port:9100},async(ip,port,cmd,quoted)=>{
      assert.deepEqual([ip,port,cmd,quoted],['127.0.0.1',9100,'~HS',false]);
      return host({[key]:1});
    });
    assert.deepEqual(out.faults,[label]);
  }
  assert.equal((await readHostStatus({},async()=>host())).state,'ready');
});
test('Incomplete replies and timeouts are unknown, refused connections are disconnected',async()=>{
  for(const text of ['','ok','\x02030,0,0,0800,001\x03',host().replace('000,0,0,0,1','000,0,X,0,1')]){
    assert.equal((await readHostStatus({},async()=>text)).state,'unknown');
  }
  const refused=async()=>{throw Object.assign(Error('Refused'),{code:'ECONNREFUSED'})};
  assert.equal((await readHostStatus({},refused)).state,'disconnected');
  assert.equal((await readHostStatus({},async()=>{throw Error('No reply')})).state,'unknown');
});
test('Multiple records round trip through rendered Code 128, EAN-13 and QR pixels',async()=>{
  const {encode}=require('../lib/barcode-catalog');
  const Z=require('@zxing/library'),{PNG}=require('pngjs');
  for(const bcid of ['code128','qrcode','ean13']){
    const records=bcid==='ean13'?['4006381333931','5901234123457']:['BOX-001','BOX-002'];
    for(const text of records){
      const result=await encode({bcid,text,show_text:false,x_mm:.4,bar_height_mm:12});
      const image=PNG.sync.read(Buffer.from(result.src.split(',')[1],'base64'));
      const margin=40,w=image.width+margin*2,h=image.height+margin*2;
      const pixels=new Uint8ClampedArray(w*h).fill(255);
      for(let y=0;y<image.height;y++)for(let x=0;x<image.width;x++){
        const p=(y*image.width+x)*4;
        pixels[(y+margin)*w+x+margin]=image.data[p];
      }
      const reader=new Z.MultiFormatReader();
      reader.setHints(new Map([[Z.DecodeHintType.TRY_HARDER,true]]));
      const binary=new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.RGBLuminanceSource(pixels,w,h)));
      const decoded=bcid==='qrcode'?new Z.QRCodeReader().decode(binary,new Map([[Z.DecodeHintType.PURE_BARCODE,true]])):reader.decode(binary);
      assert.equal(decoded.getText(),text);
    }
  }
});


test('Edge diagnostic produces a single simulated label with four inset boxes',()=>{
  const {edgeReferenceZpl}=require('../lib/print-calibration');
  const preview=edgeReferenceZpl({width_mm:76,height_mm:125},8).toString('ascii');
  assert.equal(preview.match(/\^GB/g)?.length,4);
  assert.equal(preview.match(/\^PQ1\b/g)?.length,1);
  assert.doesNotMatch(preview,/\^JU|~JC/);
});
test('Per-job speed and darkness compare two jobs without persisting printer changes',()=>{
  const {buildZpl}=require('../lib/zpl');
  const label={width_mm:76,height_mm:125,dpi:203,elements:[]};
  const original=JSON.stringify(label);
  for(const [speed,darkness] of [[2,8],[4,12]]){
    const preview=buildZpl(label,[{}],{speed,darkness}).toString('ascii');
    assert.ok(preview.includes('~SD'+darkness));
    assert.ok(preview.includes('^PR'+speed));
    assert.doesNotMatch(preview,/\^JU|! U1 setvar/);
  }
  assert.equal(JSON.stringify(label),original);
  assert.doesNotMatch(buildZpl(label,[{}]).toString('ascii'),/\^PR|~SD/);
});
