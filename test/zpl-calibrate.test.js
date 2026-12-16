'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {calibratePrinter}=require('../lib/printer-media-profile');
const quick={settle:0,poll:1,limit:100};
test('Calibrate sets gap/notch sensing first and waits until the printer stops reporting paper out',async()=>{
 const sent=[];let hs=0;
 const states=['\x02030,1,1,0884,001\x03','\x02030,0,0,1488,001\x03'];
 const result=await calibratePrinter({host:'p',port:9100},'gap',async(_h,_p,buffer)=>{sent.push(buffer.toString());},async(_h,_p,command)=>command==='~HS'?states[Math.min(hs++,states.length-1)]:'gap/notch',async()=>{},quick);
 assert.deepEqual(result,{media_type:'gap/notch',label_length_dots:1488});
 assert.match(sent[0],/\^XA\^MNY\^XZ/);
 assert.match(sent[1],/zpl\.label_length_always" "no"[\s\S]*~JC/);
 assert.match(sent[2],/\^XA\^JUS\^XZ/);
});
test('Calibrate asks for black-mark sensing only when chosen',async()=>{
 const sent=[];
 await calibratePrinter({host:'p'},'mark',async(_h,_p,b)=>{sent.push(b.toString());},async(_h,_p,c)=>c==='~HS'?'\x02030,0,0,0884,001\x03':'mark',async()=>{},quick);
 assert.match(sent[0],/\^MNM/);
});
test('Calibrate never returns a length while the printer reports paper out or does not switch type',async()=>{
 await assert.rejects(calibratePrinter({host:'p'},'gap',async()=>{},async(_h,_p,c)=>c==='~HS'?'\x02030,1,1,0884,001\x03':'gap/notch',async()=>{},{settle:0,poll:1,limit:5}),/paper out/);
 await assert.rejects(calibratePrinter({host:'p'},'gap',async()=>{},async()=>'mark',async()=>{},{settle:0,poll:1,limit:5}),/would not switch/);
});
