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
