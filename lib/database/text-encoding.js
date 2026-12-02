'use strict';
const {DatabaseProviderError}=require('./provider-error');
function decodeText(bytes,encoding='auto'){
 let selected=encoding??'auto';
 if(typeof selected!=='string')throw new DatabaseProviderError('TEXT_DECODING_FAILED');
 selected=selected.trim();
 if(selected.toLowerCase()==='auto'){
  const view=ArrayBuffer.isView(bytes)?new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength):new Uint8Array(bytes);
  if((view[0]===255&&view[1]===254&&view[2]===0&&view[3]===0)||(view[0]===0&&view[1]===0&&view[2]===254&&view[3]===255))throw new DatabaseProviderError('TEXT_ENCODING_UNSUPPORTED');
  selected=view[0]===255&&view[1]===254?'utf-16le':view[0]===254&&view[1]===255?'utf-16be':'utf-8';
 }
 try{return new TextDecoder(selected,{fatal:true}).decode(bytes);}
 catch{throw new DatabaseProviderError('TEXT_DECODING_FAILED');}
}
module.exports={decodeText};
