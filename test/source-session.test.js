'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createSession}=require('../gui/source-session');
test('cancel discards edits to shared named definitions without mutating original',()=>{
  const input={data_sources:{lot:{type:'constant',value:'old'}},elements:[{text:'{{lot}}'},{text:'{{lot}}'}]},before=JSON.stringify(input);
  const session=createSession(input),id=session.draft.elements[0].dataSourceRefs[0];
  session.update(d=>{d.sourceDefinitions[id].config.source.value='new';});
  const result=session.evaluate({});assert.deepEqual(Object.values(result.objects).map(o=>o.text),['new','new']);
  session.cancel();assert.equal(JSON.stringify(input),before);assert.throws(()=>session.commit(),/closed/i);
});
test('commit returns one validated document and does not leak mutable session state',()=>{
  const input={elements:[{text:'old'}]},session=createSession(input);
  session.update(d=>{d.sourceDefinitions[d.elements[0].dataSourceRefs[0]].config.value='new';});
  const committed=session.commit();assert.equal(input.elements[0].text,'old');assert.equal(session.revision,1);
  assert.equal(committed.sourceDefinitions[committed.elements[0].dataSourceRefs[0]].config.value,'new');
});
test('late async response cannot replace newer revision or cancelled session',async()=>{
  const session=createSession({elements:[{text:'x'}]});let finish;
  const pending=session.evaluateAsync({},()=>new Promise(resolve=>{finish=resolve;}));
  session.update(()=>{});finish({});assert.equal(await pending,null);
  let finish2;const second=session.evaluateAsync({},()=>new Promise(resolve=>{finish2=resolve;}));session.cancel();finish2({});assert.equal(await second,null);
});
test('asynchronous preview caches prepared data without repeatedly reading files on redraw',async()=>{
  const Model=require('../gui/source-model'),{create}=require('../gui/source-preview'),ObjectData=require('../gui/object-data');
  const doc=Model.migrate({elements:[{text:'sample'}]}),id=doc.elements[0].dataSourceRefs[0];doc.sourceDefinitions[id]={id,kind:'file',config:{path:'fixture'}};
  let reads=0,ready=0;const preview=create({collectInputs:async()=>{reads++;return{preparedSources:{[id]:'LOADED'}};},onReady:()=>ready++});
  preview.resolve(doc);await new Promise(resolve=>setImmediate(resolve));
  assert.equal(ObjectData.resolve(doc.elements[0],preview.resolve(doc)),'LOADED');assert.equal(reads,1);assert.equal(ready,1);
  preview.resolve(doc);assert.equal(reads,1);preview.invalidate();preview.resolve(doc);await new Promise(resolve=>setImmediate(resolve));assert.equal(reads,2);
});
test('prepared preview invalidates artwork when barcode symbology, options, font or GS1 layout changes',async()=>{
  const Model=require('../gui/source-model'),{create}=require('../gui/source-preview'),doc=Model.migrate({elements:[{type:'image',barcode_spec:{bcid:'code128',text:'123456'},text:'123456'}]});let reads=0;
  const preview=create({collectInputs:async()=>{reads++;return{};}}),settle=()=>new Promise(resolve=>setImmediate(resolve));
  preview.resolve(doc);await settle();assert.equal(reads,1);
  for(const change of [()=>doc.elements[0].barcode_spec.bcid='code39',()=>doc.elements[0].barcode_spec.show_text=false,()=>doc.elements[0].font_family='Arial',()=>doc.elements[0].gs1={symbology:'gs1-128'}]){change();preview.resolve(doc);await settle();}
  assert.equal(reads,5);preview.resolve(doc);await settle();assert.equal(reads,5);
});
test('native source-backed QR requests its prepared matrix even without an external source',async()=>{
  const Model=require('../gui/source-model'),{create}=require('../gui/source-preview'),doc=Model.migrate({elements:[{type:'qrcode',text:'123'}]});let reads=0;
  const preview=create({collectInputs:async()=>{reads++;return{sourceMatrices:{[doc.elements[0].id]:{width:1,height:1,data:[1]}}};}});
  preview.resolve(doc);await new Promise(resolve=>setImmediate(resolve));assert.equal(reads,1);assert.deepEqual(preview.resolve(doc)['$qlabel.sources'].objects[doc.elements[0].id].matrix.data,[1]);
});
test('session async evaluation consumes prepared adapters while preserving input fields',async()=>{
  const session=createSession({elements:[{text:'file'},{text:'{{record}}'}]}),id=session.draft.elements[0].dataSourceRefs[0];session.update(doc=>{doc.sourceDefinitions[id]={id,kind:'file',config:{path:'fixture'}};});
  const result=await session.evaluateAsync({inputs:{record:'A'}},async()=>({preparedSources:{[id]:'PREPARED'}}));
  assert.deepEqual(result.diagnostics,[]);assert.equal(Object.values(result.objects)[0].text,'PREPARED');assert.equal(Object.values(result.objects)[1].text,'A');
});

test('prepared preview snapshots follow runtime context instead of reusing stale printer and locale inputs',async()=>{
  const Model=require('../gui/source-model'),{create}=require('../gui/source-preview'),doc=Model.migrate({elements:[{text:'sample'}]}),id=doc.elements[0].dataSourceRefs[0];doc.sourceDefinitions[id]={id,kind:'file',config:{path:'fixture'}};
  let reads=0;const preview=create({collectInputs:async(_doc,ctx)=>{reads++;return {preparedSources:{[id]:[ctx.pctFields?.code,ctx.locale,ctx.timeZone,ctx.printer,ctx.now,ctx.jobId].join('|')}};}}),settle=()=>new Promise(r=>setImmediate(r)),value=ctx=>preview.resolve(doc,{},ctx)['$qlabel.sources'].objects[doc.elements[0].id]?.text;
  const context={pctFields:{code:'A'},locale:'en-US',timeZone:'UTC',printer:'P1',now:1000,jobId:'J1'};value(context);await settle();assert.equal(value(context),'A|en-US|UTC|P1|1000|J1');assert.equal(reads,1);
  for(const [key,replacement]of Object.entries({pctFields:{code:'B'},locale:'th-TH',timeZone:'Asia/Bangkok',printer:'P2',now:2000,jobId:'J2'})){
    context[key]=replacement;value(context);await settle();assert.equal(value(context),[context.pctFields.code,context.locale,context.timeZone,context.printer,context.now,context.jobId].join('|'));
  }
  assert.equal(reads,7);value(context);await settle();assert.equal(reads,7);
});

test('prepared preview ignores provenance kept with a source and still follows its behavior',async()=>{
  const Model=require('../gui/source-model'),{create}=require('../gui/source-preview'),doc=Model.migrate({elements:[{type:'image',barcode_spec:{bcid:'code128',text:'123456'},text:'123456'}]}),id=doc.elements[0].dataSourceRefs[0];
  doc.sourceDefinitions[id].native={type:'EmbeddedDataSource',node:{Value:'123456'}};
  let reads=0;const preview=create({collectInputs:async()=>{reads++;return{};}}),settle=()=>new Promise(resolve=>setImmediate(resolve));
  preview.resolve(doc);await settle();assert.equal(reads,1);
  doc.sourceDefinitions[id].native.node.Value='an original export node that is not used to resolve the source';
  doc.sourceDefinitions[id].transforms=[{kind:'native-unsupported',nativeTag:'Example',native:{big:'x'.repeat(1000)}}];
  preview.resolve(doc);await settle();assert.equal(reads,2,'a changed transform list is behavior');
  doc.sourceDefinitions[id].transforms[0].native.big='y'.repeat(1000);
  preview.resolve(doc);await settle();assert.equal(reads,2,'the original node kept for provenance is not behavior');
  doc.sourceDefinitions[id].config.value='654321';
  preview.resolve(doc);await settle();assert.equal(reads,3,'a changed source value rebuilds the prepared data');
});
