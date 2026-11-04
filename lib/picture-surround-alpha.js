'use strict';
const {PNG}=require('pngjs');

function nearWhite(data,i,tolerance=14){
  if(data[i+3]<128)return true;
  const r=data[i],g=data[i+1],b=data[i+2];
  const lum=r*.299+g*.587+b*.114;
  return lum>240&&Math.max(r,g,b)-Math.min(r,g,b)<tolerance;
}

function clearSurroundWhite(png){
  const w=png.width,h=png.height,seen=new Uint8Array(w*h),queue=[];
  const add=(x,y)=>{
    if(x<0||y<0||x>=w||y>=h)return;
    const p=y*w+x;
    if(seen[p])return;
    seen[p]=1;
    if(nearWhite(png.data,p*4))queue.push(p);
  };
  for(let x=0;x<w;x++){add(x,0);add(x,h-1);}
  for(let y=0;y<h;y++){add(0,y);add(w-1,y);}
  for(let n=0;n<queue.length;n++){
    const p=queue[n];
    png.data[p*4+3]=0;
    const x=p%w,y=(p-x)/w;
    add(x-1,y);add(x+1,y);add(x,y-1);add(x,y+1);
  }
  return png;
}

function stripSurroundWhiteFromPngBuffer(buffer){
  try{
    const png=PNG.sync.read(buffer);
    clearSurroundWhite(png);
    return PNG.sync.write(png);
  }catch{
    return buffer;
  }
}

module.exports={nearWhite,clearSurroundWhite,stripSurroundWhiteFromPngBuffer};
