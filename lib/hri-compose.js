'use strict';
// Human readable characters for symbols whose BWIPP renderer prints none (MaxiCode): the bare symbol is rendered first and
// the text is drawn above or below it with the same Placement, Alignment and offsets as every other symbology.
const {PNG}=require('pngjs');
let canvasLib=null;
const canvas=()=>canvasLib||(canvasLib=require('@napi-rs/canvas'));

/** @param barPng PNG buffer of the bare symbol, @param pxPerMm raster pixels per millimetre of the symbol. */
async function composeText(barPng,text,{placement='bottom',align='center',gapMm=0.762,hOffsetMm=0,fontPt=9,family='Arial',pxPerMm}){
  const bare=PNG.sync.read(barPng),size=Math.max(4,Math.round(fontPt*25.4/72*pxPerMm)),gap=Math.max(0,Math.round(gapMm*pxPerMm));
  const {createCanvas,loadImage}=canvas();
  const probe=createCanvas(8,8).getContext('2d');probe.font=`${size}px "${family}", Arial, sans-serif`;
  // Long text wraps to the width of the symbol (a MaxiCode message can be 150 characters) instead of widening the bitmap.
  const lines=[];let current='';
  for(const char of Array.from(String(text))){
    if(char==='\n'){lines.push(current);current='';continue;}
    if(current&&probe.measureText(current+char).width>bare.width){lines.push(current);current='';}
    current+=char;
  }
  lines.push(current);
  const lineHeight=Math.ceil(size*1.25),line=lineHeight*lines.length;
  const width=bare.width,height=bare.height+gap+line;
  const out=createCanvas(width,height),ctx=out.getContext('2d');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);
  const top=placement==='top',barX=Math.round((width-bare.width)/2),barY=top?line+gap:0;
  ctx.drawImage(await loadImage(barPng),barX,barY);
  ctx.fillStyle='#000';ctx.font=`${size}px "${family}", Arial, sans-serif`;ctx.textBaseline='top';
  const shift=Math.round(hOffsetMm*pxPerMm);let x;
  if(align==='left'){ctx.textAlign='left';x=barX;}else if(align==='right'){ctx.textAlign='right';x=barX+bare.width;}else{ctx.textAlign='center';x=barX+bare.width/2;}
  lines.forEach((part,index)=>ctx.fillText(part,x+shift,(top?0:bare.height+gap)+index*lineHeight));
  return out.toBuffer('image/png');
}
module.exports={composeText};
