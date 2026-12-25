const test=require('node:test');
const assert=require('node:assert/strict');
const {create}=require('../gui/source-preview');

test('asynchronous serial input is marked pending until its prepared value arrives',async()=>{
 let finish,ready=0;
 const preview=create({collectInputs:()=>new Promise(resolve=>{finish=resolve;}),onReady:()=>ready++});
 const template={dataSourceSchemaVersion:1,elements:[],sourceDefinitions:{serial:{kind:'embedded',config:{value:'1'},transforms:[{kind:'serialization',enabled:true}]}}};
 const first=preview.resolve(template);
 assert.equal(first['$qlabel.previewPending'],true);
 await Promise.resolve();
 finish({});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(ready,1);
 assert.equal(preview.resolve(template)['$qlabel.previewPending'],undefined);
});

// Every finished page draws the label again, and every drawing asks for all pages. When a page was forgotten in between, this went on without end and the window froze.
const pages=count=>Array.from({length:count},(_,n)=>({dataSourceSchemaVersion:1,elements:[{id:'b'+n,type:'image',barcode_spec:{bcid:'code128',text:'{{sscc}}'},dataSourceRefs:['s']}],sourceDefinitions:{s:{id:'s',name:'sscc',kind:'input',config:{key:'sscc'},transforms:[]}}}));
async function draw(count,{later=false}={}){
 const templates=pages(count);let calls=0,scheduled=false,preview;
 const redraw=()=>{for(const template of templates)preview.resolve(template,{sscc:'1'});};
 preview=create({collectInputs:async()=>{if(++calls>400)throw Error('still preparing');return {};},onReady:()=>{if(calls>400)return;if(!later)return redraw();if(!scheduled){scheduled=true;setImmediate(()=>{scheduled=false;redraw();});}}});
 redraw();for(let last=-1;last!==calls&&calls<=400;){last=calls;for(let n=0;n<5;n++)await new Promise(resolve=>setImmediate(resolve));}
 return {calls,preview,templates};
}
test('a label with many pages prepares every page once, then it rests',async()=>{
 for(const later of [false,true])for(const count of [8,9,40])assert.equal((await draw(count,{later})).calls,count,count+' pages'+(later?', drawn later':''));
});
test('values that are no longer on the screen are forgotten',async()=>{
 const [template]=pages(1);let calls=0,preview=create({collectInputs:async()=>{calls++;return {};},onReady:()=>{}});
 const type=async sscc=>{preview.resolve(template,{sscc});for(let n=0;n<3;n++)await new Promise(resolve=>setImmediate(resolve));};
 for(let n=0;n<30;n++)await type(String(n));assert.equal(calls,30);
 await type('29');assert.equal(calls,30,'the newest value is still there');await type('0');assert.equal(calls,31,'the first one was forgotten');
});
