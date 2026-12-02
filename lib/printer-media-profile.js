'use strict';
const net=require('net');
function connectionKey(c){return c.type==='printer'?c.printer:`${c.type}:${c.ip||c.usb||''}:${c.port||9100}`;}
function query(host,port,command,quoted=true){
 return new Promise((resolve,reject)=>{
  const socket=net.connect(Number(port)||9100,host);let data='',done=false,idle;
  const finish=(error)=>{if(done)return;done=true;clearTimeout(idle);clearTimeout(deadline);socket.destroy();error?reject(error):resolve(quoted===true?data.match(/"([^"\r\n]*)"/)?.[1]:data);};
  const deadline=setTimeout(()=>finish(data?null:Error('Printer did not return media information.')),8000);
  socket.on('error',finish);socket.on('connect',()=>socket.write(command+'\r\n'));
  socket.on('data',chunk=>{data+=chunk.toString('latin1');if(quoted===true&&/"[^"\r\n]*"/.test(data))finish();else{clearTimeout(idle);idle=setTimeout(()=>finish(),350);}});
  socket.on('end',()=>data?finish():finish(Error('Printer returned no media information.')));
 });
}
function parseAllValues(report=''){
 const values={};
 for(const line of String(report).split(/\r?\n/)){
  const match=line.match(/^\s*([a-z0-9_.\[\]|-]+)\s*:\s*(.*)$/i);if(!match)continue;
  const name=match[1],raw=match[2].replace(/\s*,\s*Choices:.*$/i,'').trim();
  values[name]=/(password|secret|token|credential|community|private|psk|snmp|\.key|key$)/i.test(name)?'[redacted]':raw;
 }
 return values;
}
function parseMediaModes(report=''){
 const line=String(report).split(/\r?\n/).find(row=>/^\s*media\.printmode\s*:/i.test(row));
 const choices=line?.match(/\bChoices\s*:\s*(.*)$/i)?.[1];
 if(!choices)return null;
 const modes=new Set();
 for(const choice of choices.split(',')){
  const normalized=choice.trim().toLowerCase().replace(/[\s_-]+/g,'');
  const mode=({tearoff:'T',peel:'P',peeloff:'P',cutter:'C',rewind:'R'})[normalized];
  if(mode)modes.add(mode);
 }
 return [...modes];
}
function safeAllValuesReport(report=''){
 return String(report).split(/\r?\n/).map(line=>{
  const match=line.match(/^\s*([a-z0-9_.\[\]|-]+)\s*:/i);
  return match&&/(password|secret|token|credential|community|private|psk|snmp|\.key|key$)/i.test(match[1])?`${match[1]} : [redacted]`:line;
 }).join('\n');
}
function parseHostStatus(raw=''){
 const parts=String(raw).split('\x03').map(s=>s.replace(/[\x02\r\n]/g,'').trim()).filter(Boolean);
 const first=parts[0]?.split(',')||[];
 return {raw:String(raw),paper_out:first[1]??null,paused:first[2]??null,label_length_dots:Number(first[3])||null,strings:parts};
}
async function readProfile(target,previous={},queryFn=query){
 const get=name=>queryFn(target.host,target.port,`! U1 getvar "${name}"`);
 const always=await get('zpl.label_length_always');
 if(always!=='no')throw Error('Calibrate & Remember is required: the printer length is currently overridden.');
 const tracking=await get('ezpl.media_type');
 if(!['gap/notch','mark'].includes(tracking))throw Error('Automatic media detection requires gap or black-mark stock.');
 const dots=Number(await get('zpl.label_length'));
 const identity=await queryFn(target.host,target.port,'~HI',false);
 const resolution=identity.match(/\b(6|8|12|24)\s*\/\s*MM\b/i)||identity.match(/^[\s\x02]*[^,]+,[^,]+,(6|8|12|24),/);
 if(!resolution||!Number.isInteger(dots)||dots<1||dots>32000)throw Error('Printer returned invalid length or resolution.');
 const dotsPerMm=Number(resolution[1]);
 const [allValuesResult,statusResult]=await Promise.allSettled([
  queryFn(target.host,target.port,'! U1 getvar "allcv"',false),
  queryFn(target.host,target.port,'~HS',false)
 ]);
 const allValuesRaw=allValuesResult.status==='fulfilled'?allValuesResult.value:'',statusRaw=statusResult.status==='fulfilled'?statusResult.value:'';
 const reportedValues=parseAllValues(allValuesRaw),status=parseHostStatus(statusRaw),mediaModes=parseMediaModes(allValuesRaw);
 const cleanIdentity=identity.replace(/[\x00-\x1f\x7f]/g,'').trim();
 const reportText=[`~HI\n${cleanIdentity}`,`~HS\n${status.raw.trim()}`,`! U1 getvar "allcv"\n${safeAllValuesReport(allValuesRaw)}`].join('\n\n');
 return {source:'printer',host:target.host,port:target.port||9100,tracking,length_dots:dots,dots_per_mm:dotsPerMm,label_height_mm:dots/trueDotsPerMm(dotsPerMm),read_at:new Date().toISOString(),width_mm:previous.width_mm,gap_y_mm:previous.gap_y_mm,reported_at:new Date().toISOString(),reported_values:reportedValues,reported_values_count:Object.keys(reportedValues).length,reported_values_text:reportText,reported_values_error:allValuesResult.status==='rejected'?allValuesResult.reason.message:null,host_status:status,host_status_error:statusResult.status==='rejected'?statusResult.reason.message:null,host_identity:cleanIdentity,...(mediaModes?{capabilities:{mediaModes}}:{})};
}
// Zebra reports resolution in rounded dots per mm (a 600 dpi head says 24, but 600 dpi is 23.622 dots/mm). Using the rounded number
// printed every label 1.6% too large, so the right and bottom of the artwork ran past the sticker.
function trueDotsPerMm(reported){
 const mm=Number(reported);if(!(mm>0))return mm;
 const nominal=[203,300,406,600,1200].find(dpi=>Math.abs(mm*25.4-dpi)/dpi<0.03);
 return nominal?nominal/25.4:mm;
}
function profileMedia(profile,base={}){
 const width=Number(base.width_mm||profile.width_mm),gap=Math.max(0,Number(base.gap_y_mm??profile.gap_y_mm)||0);
 // zpl.label_length is the calibrated label length, not a pitch from which
 // another gap must be deducted. Older profiles stored it under pitch_height_mm.
 const height=Number(profile.length_dots)>0&&Number(profile.dots_per_mm)>0?Number(profile.length_dots)/trueDotsPerMm(profile.dots_per_mm):Number(profile.label_height_mm);
 if(!(width>0&&height>0))throw Error('Select a stock with a valid width and gap.');
 return {...base,width_mm:width,height_mm:height,gap_y_mm:gap,pitch_height_mm:height+gap,calibrated_label_dots:profile.length_dots,calibrated_dots_per_mm:profile.dots_per_mm,fit:'fill',source:'printer'};
}
// Reads what a new ZPL document needs: resolution, set print width and calibrated label length. Read only, nothing feeds.
// The width is the printer's setting, not a measurement of the stock, so the user can still change it.
async function detectMedia(target,queryFn=query){
 const identity=await queryFn(target.host,target.port,'~HI',false);
 const resolution=String(identity).match(/\b(6|8|12|24)\s*\/\s*MM\b/i)||String(identity).match(/^[\s\x02]*[^,]+,[^,]+,(6|8|12|24),/);
 if(!resolution)throw Error('Printer returned no resolution.');
 const dotsPerMm=trueDotsPerMm(Number(resolution[1])),dpi=Math.round(dotsPerMm*25.4);
 const widthDots=Number(await queryFn(target.host,target.port,'! U1 getvar "ezpl.print_width"'));
 const lengthDots=Number(await queryFn(target.host,target.port,'! U1 getvar "zpl.label_length"'));
 const valid=n=>Number.isInteger(n)&&n>0&&n<=32000;
 if(!valid(widthDots)||!valid(lengthDots))throw Error('Printer returned no valid media size.');
 const mm=dots=>Math.round(dots/dotsPerMm*100)/100;
 const model=String(identity).replace(/[\x00-\x1f\x7f]/g,'').split(',')[0].trim();
 return {model,dpi,width_dots:widthDots,length_dots:lengthDots,width_mm:mm(widthDots),height_mm:mm(lengthDots)};
}
// Stores the print width in the printer, only when the user asks. The value is read back before ^JUS saves it, so a width
// the printer refused is never saved. ^JUS keeps all current printer settings, not only the width.
async function setPrintWidth(target,widthMm,sendFn,queryFn=query,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 const width=Number(widthMm);
 if(!(width>=5&&width<=300))throw Error('Enter a width between 5 and 300 mm.');
 const identity=await queryFn(target.host,target.port,'~HI',false);
 const resolution=String(identity).match(/\b(6|8|12|24)\s*\/\s*MM\b/i)||String(identity).match(/^[\s\x02]*[^,]+,[^,]+,(6|8|12|24),/);
 if(!resolution)throw Error('Printer returned no resolution.');
 const dotsPerMm=trueDotsPerMm(Number(resolution[1])),dots=Math.round(width*dotsPerMm);
 const send=command=>sendFn(target.host,target.port,Buffer.from(command+'\r\n','ascii'));
 await send(`! U1 setvar "ezpl.print_width" "${dots}"`);
 await wait(700);
 const stored=Number(await queryFn(target.host,target.port,'! U1 getvar "ezpl.print_width"'));
 if(stored!==dots)throw Error(`The printer did not accept ${dots} dots (it reports ${stored||'no value'}).`);
 await send('^XA^JUS^XZ');
 return {width_dots:dots,width_mm:Math.round(dots/dotsPerMm*100)/100};
}
// A millimetre ruler across the whole printhead: the user reads where the label edge cuts it. ZT411 head is 104 mm.
const RULER_MM=103;
function widthRulerZpl(dotsPerMm,lengthDots){
 const dots=mm=>Math.round(mm*dotsPerMm),tall=Math.min(dots(16),lengthDots),scale=tall/dots(16),y=mm=>Math.round(dots(mm)*scale),line=Math.max(2,dots(.2));
 const out=['^XA',`^PW${dots(RULER_MM+1)}`,`^FO0,${y(1)}^GB${dots(RULER_MM)},${line},${line}^FS`];
 for(let mm=0;mm<=RULER_MM;mm++){
  const length=mm%10===0?7:mm%5===0?5:3;
  out.push(`^FO${dots(mm)},${y(1)}^GB${line},${y(length)},${line}^FS`);
  // Every 5 mm gets a number; neighbours alternate between two rows so they never touch.
  if(mm%5===0){const size=y(mm%10===0?3.2:2.4),box=dots(8);out.push(`^FO${Math.max(0,dots(mm)-box/2|0)},${y(mm%10===0?9:12.6)}^A0N,${size},${size}^FB${box},1,0,${mm?'C':'L'}^FD${mm}^FS`);}
 }
 out.push('^XZ');
 return out.join('\n');
}
// Prints one ruler label, then puts the previous print width back. Nothing is saved in the printer.
async function printWidthRuler(target,sendFn,queryFn=query,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 const identity=await queryFn(target.host,target.port,'~HI',false);
 const resolution=String(identity).match(/\b(6|8|12|24)\s*\/\s*MM\b/i)||String(identity).match(/^[\s\x02]*[^,]+,[^,]+,(6|8|12|24),/);
 if(!resolution)throw Error('Printer returned no resolution.');
 const previous=Number(await queryFn(target.host,target.port,'! U1 getvar "ezpl.print_width"'));
 const length=Number(await queryFn(target.host,target.port,'! U1 getvar "zpl.label_length"'));
 if(!(previous>0&&length>0))throw Error('Printer returned no valid media size.');
 const send=command=>sendFn(target.host,target.port,Buffer.from(command+'\r\n','ascii'));
 await send(widthRulerZpl(trueDotsPerMm(Number(resolution[1])),length));
 await wait(3000);
 await send(`! U1 setvar "ezpl.print_width" "${previous}"`);
 return {max_mm:RULER_MM};
}
module.exports={widthRulerZpl,printWidthRuler,setPrintWidth,detectMedia,trueDotsPerMm,query,connectionKey,readProfile,profileMedia,parseAllValues,parseMediaModes,parseHostStatus,safeAllValuesReport};
