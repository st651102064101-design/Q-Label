'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const Model=require('../gui/source-model');
const ids=()=>{let n=0;return ()=>`id-${++n}`;};
test('duplicate data source names get the first free suffix while the current source may keep its name',()=>{
 const definitions={a:{name:'test'},b:{name:'test (1)'},c:{name:'other'}};
 assert.equal(Model.uniqueSourceName(definitions,' test '),'test (2)');
 assert.equal(Model.uniqueSourceName(definitions,'test','a'),'test');
 assert.equal(Model.uniqueSourceName(definitions,'new'),'new');
});
test('new and legacy unnamed sources remain unnamed',()=>{
 const doc=Model.migrate({elements:[{label:'Old',text:'old'},{label:'Text 1',text:'hello',pendingSourceName:'Text 1'},{label:'Text 1',text:'world',pendingSourceName:'Text 1'}]},{newId:ids()});
 const sources=doc.elements.map(element=>doc.sourceDefinitions[element.dataSourceRefs[0]]);
 assert.equal(sources[0].name,'');assert.equal(sources[1].name,'');assert.equal(sources[2].name,'');
 assert.equal(sources[1].config.value,'hello');assert.equal(doc.elements[1].pendingSourceName,undefined);
});
test('editing an unnamed embedded source preserves its identity',()=>{
 const newId=ids(),doc=Model.migrate({elements:[{label:'Text 1',text:'before',pendingSourceName:'Text 1'}]},{newId}),element=doc.elements[0],id=element.dataSourceRefs[0];
 element.text='after';Model.reconcileInPlace(doc,{newId});assert.equal(element.dataSourceRefs[0],id);assert.equal(doc.sourceDefinitions[id].name,'');assert.equal(doc.sourceDefinitions[id].config.value,'after');
});
test('duplicating an automatically named source creates a unique copy unless it is shared',()=>{
 const newId=ids(),doc=Model.migrate({elements:[{label:'Text 1',text:'value',pendingSourceName:'Text 1'}]},{newId}),original=doc.elements[0],id=original.dataSourceRefs[0],copy=structuredClone(original);
 doc.sourceDefinitions[id].name='Text 1';doc.sourceDefinitions[id].autoAssignedName=true;Model.cloneObjectSources(doc,[copy],{newId});assert.notEqual(copy.dataSourceRefs[0],id);assert.equal(doc.sourceDefinitions[copy.dataSourceRefs[0]].name,'Text 1 (1)');
 doc.elements.push({...structuredClone(original),id:newId()});const linkedCopy=structuredClone(original);Model.cloneObjectSources(doc,[linkedCopy],{newId});assert.equal(linkedCopy.dataSourceRefs[0],id);
});
test('blank source names survive serialization and reopening',()=>{
 const doc=Model.migrate({elements:[{label:'Text 1',text:'hello',pendingSourceName:'Text 1'}]},{newId:ids()}),reopened=Model.migrate(JSON.parse(JSON.stringify(doc))),id=reopened.elements[0].dataSourceRefs[0];
 assert.equal(reopened.sourceDefinitions[id].name,'');assert.equal(reopened.sourceDefinitions[id].config.value,'hello');assert.deepEqual(reopened,doc);
});
test('a duplicate requested name is suffixed before dependent references are updated',()=>{
 const doc=Model.migrate({elements:[{text:'2'},{text:'other'},{text:'file'}]},{newId:ids()}),[first,second,file]=doc.elements.map(element=>element.dataSourceRefs[0]);
 doc.sourceDefinitions[first].name='Old';doc.sourceDefinitions[second].name='test';doc.sourceDefinitions[file].kind='file';doc.sourceDefinitions[file].config={pathMode:'named',pathSource:'Old'};
 const name=Model.uniqueSourceName(doc.sourceDefinitions,'test',first),updated=Model.renameSource(doc,first,name);
 assert.equal(updated.sourceDefinitions[first].name,'test (1)');assert.equal(updated.sourceDefinitions[file].config.pathSource,'test (1)');assert.equal(doc.sourceDefinitions[first].name,'Old');
});
test('renaming a source preserves named file and transform dependencies without changing unrelated fields',()=>{
  const Resolver=require('../gui/source-resolver');const doc=Model.migrate({elements:[{type:'text',text:'2'},{type:'text',text:'10'},{type:'text',text:'KEEP'},{type:'text',text:'file'},{type:'text',text:'database'}]},{newId:ids()});const refs=doc.elements.map(e=>e.dataSourceRefs[0]);doc.sourceDefinitions[refs[0]].name='Amount';doc.sourceDefinitions[refs[1]].dataType={kind:'number'};doc.sourceDefinitions[refs[1]].transforms=[{kind:'offset',offsetSource:'named',source:'Amount'}];doc.sourceDefinitions[refs[2]].transforms=[{kind:'suppression',when:'equals',source:'Amount',value:'2'}];doc.sourceDefinitions[refs[3]].kind='file';doc.sourceDefinitions[refs[3]].config={pathMode:'named',pathSource:'Amount'};doc.sourceDefinitions[refs[4]].kind='database';doc.sourceDefinitions[refs[4]].config={field:'Amount',sampleData:'untouched'};const before=JSON.stringify(doc);
  const next=Model.renameSource(doc,refs[0],'Quantity');assert.equal(JSON.stringify(doc),before);assert.equal(next.sourceDefinitions[refs[3]].config.pathSource,'Quantity');assert.equal(next.sourceDefinitions[refs[4]].config.field,'Amount');const result=Resolver.evaluateDocument(next);assert.equal(result.objects[doc.elements[1].id].text,'12');assert.equal(result.objects[doc.elements[2].id].text,'');assert.equal(result.namedValues.Quantity,'2');assert.equal(result.namedValues.Amount,undefined);assert.deepEqual(next.elements.map(e=>e.dataSourceRefs),doc.elements.map(e=>e.dataSourceRefs));
});
test('removing a name used by explicit dependencies is rejected atomically',()=>{
  const doc=Model.migrate({elements:[{type:'text',text:'2'},{type:'text',text:'10'}]},{newId:ids()}),id=doc.elements[0].dataSourceRefs[0],other=doc.elements[1].dataSourceRefs[0];doc.sourceDefinitions[id].name='Amount';doc.sourceDefinitions[other].transforms=[{kind:'offset',offsetSource:'named',source:'Amount'}];const before=JSON.stringify(doc);assert.throws(()=>Model.renameSource(doc,id,''),/used|depend/i);assert.equal(JSON.stringify(doc),before);doc.sourceDefinitions[other].transforms=[];assert.equal(Model.renameSource(doc,id,'').sourceDefinitions[id].name,'');
});
test('source rename follows literal script calls and file tokens without rewriting comments or arbitrary strings',()=>{
  const doc=Model.migrate({elements:[{type:'text',text:'2'},{type:'text',text:'script'},{type:'text',text:'file'}]},{newId:ids()}),[id,script,file]=doc.elements.map(e=>e.dataSourceRefs[0]);doc.sourceDefinitions[id].name='Amount';doc.sourceDefinitions[script].kind='vbscript';doc.sourceDefinitions[script].config={code:'Value = NamedSubString("Amount") & Format.NamedSubStrings("Amount").Value\n\' NamedSubString("Amount")\nValue = Value & "Amount"'};doc.sourceDefinitions[file].kind='file';doc.sourceDefinitions[file].config={path:'C:/labels/{{ Amount }}.txt'};
  const next=Model.renameSource(doc,id,'Quantity');assert.equal(next.sourceDefinitions[script].config.code,'Value = NamedSubString("Quantity") & Format.NamedSubStrings("Quantity").Value\n\' NamedSubString("Amount")\nValue = Value & "Amount"');assert.equal(next.sourceDefinitions[file].config.path,'C:/labels/{{ Quantity }}.txt');assert.throws(()=>Model.renameSource(doc,id,''),/used|depend/i);
});
test('Duplicate assigns new source identities before rendering or insertion',()=>{
  const fs=require('node:fs'),vm=require('node:vm'),source=fs.readFileSync(require.resolve('../gui/renderer'),'utf8');
  const doc=Model.migrate({elements:[{type:'text',text:'original',x_mm:0,y_mm:0}]}),original=structuredClone(doc.elements[0]);
  const context={editing:doc,editorSelection:new Set([0]),editorSel:0,window:{SourceModel:Model},freshGroupIds:v=>v,readEditorIntoDraft(){},pushSnapshot(){},noteRecentObjectUsage(){},refreshEditorUI(){assert.notEqual(doc.elements[1].id,original.id);},updateUndoButtons(){},touchEditor(){}};
  vm.createContext(context);vm.runInContext(require('./helpers/renderer-selection').source,context);vm.runInContext(source.slice(source.indexOf('function duplicateSelectedElement()'),source.indexOf('function selectAllEditorElements()')),context);context.duplicateSelectedElement();
  assert.equal(doc.elements[0].id,original.id);assert.notEqual(doc.elements[1].dataSourceRefs[0],original.dataSourceRefs[0]);
});
test('migration preserves literal/token order and shared references without mutating the input',()=>{
  const input={name:'label',data_sources:{lot:{type:'constant',value:'123'}},elements:[{type:'text',text:'A{{lot}}B',data_prefix:'[',data_suffix:']'},{type:'barcode128',text:'{{lot}}'}]};
  const before=JSON.stringify(input),doc=Model.migrate(input,{newId:ids()});
  assert.equal(JSON.stringify(input),before);assert.equal(doc.dataSourceSchemaVersion,1);
  const refs=doc.elements[0].dataSourceRefs;
  assert.equal(refs.length,3);assert.equal(refs[1],doc.elements[1].dataSourceRefs[0]);
  assert.equal(doc.sourceDefinitions[refs[0]].config.value,'A');
  assert.equal(doc.sourceDefinitions[refs[2]].config.value,'B');
  assert.equal(doc.elements[0].data_prefix,'[');
  assert.deepEqual(Model.migrate(doc,{newId:ids()}),doc);
});
test('migration preserves catalog input and unknown metadata through JSON round trip',()=>{
  const input={custom:{keep:true},elements:[{type:'image',barcode_spec:{text:'12345678',bcid:'code128'},bitmap_hex:'abcd',custom:'retained'}]};
  const doc=Model.migrate(input,{newId:ids()}),el=doc.elements[0];
  assert.equal(doc.sourceDefinitions[el.dataSourceRefs[0]].config.value,'12345678');
  assert.equal(el.bitmap_hex,'abcd');assert.equal(el.custom,'retained');
  assert.deepEqual(JSON.parse(JSON.stringify(doc)),doc);
});
test('source operations copy or link explicitly, reorder, and keep definitions used elsewhere',()=>{
  const newId=ids();let doc=Model.migrate({elements:[{type:'text',text:'A'},{type:'text',text:'B'}]},{newId});
  const a=doc.elements[0],b=doc.elements[1],id=a.dataSourceRefs[0];
  const linked=Model.copySource(doc,id,{linked:true,newId});assert.equal(linked.definitionId,id);
  const copy=Model.copySource(doc,id,{linked:false,newId});assert.notEqual(copy.definitionId,id);doc=copy.document;
  doc=Model.addSource(doc,b.id,doc.sourceDefinitions[id],1);
  assert.equal(doc.elements[1].dataSourceRefs[1],id);
  doc=Model.moveSource(doc,b.id,1,0);assert.equal(doc.elements[1].dataSourceRefs[0],id);
  const before=doc;assert.throws(()=>Model.moveSource(doc,b.id,0,2),/index/i);assert.deepEqual(doc,before);
  doc=Model.removeSource(doc,a.id,0);assert.ok(doc.sourceDefinitions[id]);
  assert.deepEqual(doc.elements[0].dataSourceRefs,[]);
});
test('reconciliation removes deleted legacy sources from shared objects, values, and named-source choices',()=>{
  const Resolver=require('../gui/source-resolver'),doc=Model.migrate({data_sources:{Lot:{type:'constant',value:'OLD'}},values:{Lot:'OLD'},elements:[{type:'text',text:'{{Lot}}'},{type:'text',text:'Prefix {{Lot}} suffix'}]},{newId:ids()});
  const sourceId=Object.values(doc.sourceDefinitions).find(source=>source.name==='Lot').id;
  doc.sourceDefinitions.alias={id:'alias',name:'Lot Alias',kind:'named',config:{definitionId:sourceId}};doc.elements[0].dataSourceRefs.push('alias');
  delete doc.data_sources.Lot;
  Model.reconcileInPlace(doc);
  assert.equal(doc.values.Lot,undefined);
  assert.equal(doc.sourceDefinitions[sourceId],undefined);
  assert.equal(doc.sourceDefinitions.alias,undefined);
  assert.equal(doc.elements.every(element=>!element.dataSourceRefs.includes(sourceId)),true);
  assert.deepEqual(doc.elements[0].dataSourceRefs,[]);assert.equal(doc.elements[1].dataSourceRefs.length,2);
  assert.deepEqual(doc.elements.map(element=>element.text),['','Prefix  suffix']);
  assert.equal(Resolver.evaluateDocument(doc).objects[doc.elements[0].id].text,'');
  assert.equal(Resolver.evaluateDocument(doc).objects[doc.elements[1].id].text,'Prefix  suffix');
  assert.equal(Object.values(doc.sourceDefinitions).some(source=>source.name==='Lot'),false);
});
test('deleted source cleanup synchronizes page caches and preserves pending direct text edits',()=>{
  const doc=Model.migrate({data_sources:{Lot:{type:'constant',value:'OLD'}},elements:[{text:'{{Lot}}'},{text:'before'}],designs:{front:{elements:[]},back:{elements:[{text:'{{Lot}}'}]}},template_pages:[{design:{elements:[]}},{design:{elements:[{text:'{{Lot}}'}]}}]},{newId:ids()});
  doc.elements[1].text='after';delete doc.data_sources.Lot;Model.reconcileInPlace(doc);
  const result=require('../gui/source-resolver').evaluateDocument(doc,{includeInactive:true});
  assert.equal(result.objects[doc.elements[1].id].text,'after');
  assert.deepEqual(doc.designs.front.elements,doc.elements);
  assert.deepEqual(doc.template_pages[0].design.elements,doc.elements);
  for(const element of Model.elements(doc).filter(e=>e.id!==doc.elements[1].id))assert.equal(result.objects[element.id].text,'');
});
test('validation rejects duplicate IDs, dangling references, and duplicate named definitions',()=>{
  assert.throws(()=>Model.migrate({elements:[{id:'same',text:'a'},{id:'same',text:'b'}]},{newId:ids()}),/duplicate.*object/i);
  const doc=Model.migrate({elements:[{text:'x'}]},{newId:ids()});
  doc.elements[0].dataSourceRefs=['missing'];assert.throws(()=>Model.validate(doc),/missing/i);
  doc.elements[0].dataSourceRefs=[];
  doc.sourceDefinitions={a:{id:'a',name:'Lot',kind:'embedded',config:{value:'a'}},b:{id:'b',name:'Lot',kind:'embedded',config:{value:'b'}}};
  assert.throws(()=>Model.validate(doc),/name/i);
});
test('stable object identities span pages and migration preserves unknown named sources',()=>{
  const doc=Model.migrate({data_sources:{future:{type:'future-kind',value:'x'}},elements:[{text:'first'}],pages:[{elements:[{text:'second'}]}]},{newId:ids()});
  assert.notEqual(doc.elements[0].id,doc.pages[0].elements[0].id);
  assert.ok(doc.pages[0].id);
  const source=Object.values(doc.sourceDefinitions).find(s=>s.name==='future');
  assert.equal(source.kind,'legacy');assert.equal(source.config.source.type,'future-kind');
});
test('active template and side caches retain identical IDs while inactive pages get distinct IDs',()=>{
  const doc=Model.migrate({elements:[{text:'active'}],design_active:'front',designs:{front:{elements:[{text:'stale'}]},back:{elements:[{text:'back'}]}},template_pages:[{design:{elements:[{text:'stale page'}]}},{design:{elements:[{text:'other page'}]}}],template_page_active:0},{newId:ids()});
  assert.deepEqual(doc.elements,doc.designs.front.elements);
  assert.deepEqual(doc.elements,doc.template_pages[0].design.elements);
  assert.equal(new Set(Model.elements(doc).map(e=>e.id)).size,3);
  assert.deepEqual(Model.migrate(doc),doc);
});
test('direct text editing rebuilds that source list while new objects and copies receive independent identities',()=>{
  const newId=ids(),doc=Model.migrate({elements:[{text:'old'}]},{newId});
  doc.elements[0].text='edited';Model.reconcileInPlace(doc,{newId});
  assert.equal(doc.sourceDefinitions[doc.elements[0].dataSourceRefs[0]].config.value,'edited');
  const copy=structuredClone(doc.elements[0]);Model.cloneObjectSources(doc,[copy],{newId});doc.elements.push(copy,{text:'new'});Model.reconcileInPlace(doc,{newId});
  assert.equal(new Set(doc.elements.map(e=>e.id)).size,3);assert.notEqual(doc.elements[0].dataSourceRefs[0],copy.dataSourceRefs[0]);
  assert.doesNotThrow(()=>Model.validate(doc));
});
test('copying an object follows unnamed named-reference dependencies and retains deliberately shared names',()=>{
  const newId=ids(),doc=Model.migrate({elements:[{text:'A'},{text:'B'}]},{newId}),first=doc.elements[0],second=doc.elements[1];
  const a=first.dataSourceRefs[0],b=second.dataSourceRefs[0];
  doc.sourceDefinitions[a]={id:a,kind:'named',config:{definitionId:b}};
  const copy=structuredClone(first);Model.cloneObjectSources(doc,[copy],{newId});
  const linked=doc.sourceDefinitions[copy.dataSourceRefs[0]].config.definitionId;
  assert.notEqual(linked,b);assert.equal(doc.sourceDefinitions[linked].config.value,'B');
  doc.sourceDefinitions[b].name='Shared';const sharedCopy=structuredClone(first);Model.cloneObjectSources(doc,[sharedCopy],{newId});
  assert.equal(doc.sourceDefinitions[sharedCopy.dataSourceRefs[0]].config.definitionId,b);
});
test('clipboard snapshot imports data into another project without overwriting colliding source IDs or names',()=>{
  const source=Model.migrate({elements:[{text:'COPIED'}]},{newId:ids()}),target=Model.migrate({elements:[{text:'EXISTING'}]},{newId:ids()});
  target.sourceDocumentId='different-project';
  const id=source.elements[0].dataSourceRefs[0];source.sourceDefinitions[id].name='Lot';target.sourceDefinitions[id].name='Lot';
  const copies=structuredClone(source.elements);Model.cloneObjectSources(target,copies,{sourceDocument:source});
  assert.notEqual(copies[0].dataSourceRefs[0],id);const imported=target.sourceDefinitions[copies[0].dataSourceRefs[0]];
  assert.equal(imported.config.value,'COPIED');assert.equal(imported.name,'Lot (1)');assert.equal(target.sourceDefinitions[id].config.value,'EXISTING');
  target.elements.push(...copies);assert.doesNotThrow(()=>Model.validate(target));
});
test('renderer Copy/Paste preserves copied source values after changing projects',()=>{
  const fs=require('node:fs'),vm=require('node:vm'),source=fs.readFileSync(require.resolve('../gui/renderer'),'utf8'),original=Model.migrate({elements:[{type:'text',text:'COPIED',x_mm:1,y_mm:1}]}),target=Model.migrate({elements:[{type:'text',text:'TARGET'}]});
  const context={structuredClone,editing:original,editorSelection:new Set([0]),editorSel:0,elementClipboard:null,elementClipboardSources:null,window:{SourceModel:Model,LabelPreview:{computeBoxes:()=>[{x:1,y:1,w:2,h:2}]}},document:{dispatchEvent(){}},Event:class{},lastPastePointMm:null,editorGrid:{snap:false},freshGroupIds:v=>v,designPaperBounds:()=>({x:0,y:0,width:60,height:30}),sampleData:()=>({}),readEditorIntoDraft(){},pushSnapshot(){},noteRecentObjectUsage(){},refreshEditorUI(){},updateUndoButtons(){},touchEditor(){}};
  vm.createContext(context);vm.runInContext(require('./helpers/renderer-selection').source,context);vm.runInContext(source.slice(source.indexOf('function copySelectedElement('),source.indexOf('function deleteSelectedElement()')),context);
  context.copySelectedElement();context.editing=target;context.pasteElement();
  const pasted=target.elements[1],definition=target.sourceDefinitions[pasted.dataSourceRefs[0]];assert.ok(definition);assert.equal(definition.config.value,'COPIED');assert.notEqual(pasted.id,original.elements[0].id);
});


test('legacy object.0 binds to stable identity across reorder, deletion and reopen',()=>{
 const Resolver=require('../gui/source-resolver');
 let doc=Model.migrate({elements:[{type:'text',text:'A'},{type:'text',text:'B'},{type:'text',text:'{{object.0}}'}],data_sources:{'object.0':{type:'object',index:0},Test1:{type:'constant',value:'one'},Test2:{type:'constant',value:'two'}}});
 const targetId=doc.elements[0].id,readerId=doc.elements[2].id;
 assert.equal(doc.data_sources['object.0'].objectId,targetId);
 assert.equal(Resolver.evaluateDocument(doc).objects[readerId].text,'A');
 [doc.elements[0],doc.elements[1]]=[doc.elements[1],doc.elements[0]];Model.reconcileInPlace(doc);
 doc=Model.migrate(JSON.parse(JSON.stringify(doc)));assert.equal(Resolver.evaluateDocument(doc).objects[readerId].text,'A','reordering and reopening cannot redirect object.0 to B');
 doc.elements=doc.elements.filter(e=>e.id!==targetId);Model.reconcileInPlace(doc);const result=Resolver.evaluateDocument(doc);
 assert.ok(result.diagnostics.some(d=>d.code==='missing-object'),'deleted target is reported rather than silently pointing at the next object');
 assert.ok(Object.values(doc.sourceDefinitions).some(s=>s.name==='Test1'));assert.ok(Object.values(doc.sourceDefinitions).some(s=>s.name==='Test2'),'legitimate shared named data is retained');
});

 test('unused source cleanup retains shared, hidden, inactive-page, named and script dependencies',()=>{
 const doc=Model.migrate({elements:[{type:'text',text:'A'}]});const root=doc.elements[0].dataSourceRefs[0];doc.sourceDefinitions[root].kind='vbscript';doc.sourceDefinitions[root].config={code:'Value = NamedSubString("ScriptInput")'};for(const name of ['ScriptInput','FileInput','Hidden','Inactive','orphan'])doc.sourceDefinitions[name]={id:name,name,kind:'embedded',config:{value:name}};doc.sourceDefinitions.ScriptInput.transforms=[{kind:'offset',offsetSource:'named',source:'FileInput'}];doc.elements.push({id:'hidden',enabled:false,type:'text',dataSourceRefs:['Hidden']});doc.pages=[{elements:[{id:'inactive',type:'text',dataSourceRefs:['Inactive']}]}];doc.data_sources={orphan:{type:'constant',value:'stale'}};assert.deepEqual(Model.pruneUnusedSources(doc),['orphan']);for(const name of ['ScriptInput','FileInput','Hidden','Inactive'])assert.ok(doc.sourceDefinitions[name],name);assert.equal(doc.data_sources.orphan,undefined);assert.deepEqual(Model.pruneUnusedSources(doc),[]);
 });

test('deleting and recreating an object leaves the new source unnamed',()=>{
 const newId=ids(),doc=Model.migrate({elements:[{label:'Text 1',text:'a',pendingSourceName:'Text 1'}]},{newId});
 assert.equal(Object.values(doc.sourceDefinitions)[0].name,'');
 doc.elements.length=0;
 doc.elements.push({label:'Text 1',text:'b',pendingSourceName:'Text 1'});
 Model.reconcileInPlace(doc,{newId});
 const names=Object.values(doc.sourceDefinitions).map(source=>source.name);
 assert.ok(names.every(name=>name===''),'no automatic source name or suffix is assigned');
 assert.equal(doc.sourceDefinitions[doc.elements[0].dataSourceRefs[0]].name,'');
});
test('automatic pruning keeps user-named sources that no object uses',()=>{
 const newId=ids(),doc=Model.migrate({elements:[{label:'Text 1',text:'a',pendingSourceName:'Text 1'}]},{newId});
 const keep=Object.values(doc.sourceDefinitions)[0];keep.autoAssignedName=false;
 doc.elements.length=0;
 assert.deepEqual(Model.pruneUnusedSources(doc,{autoOnly:true}),[]);
 assert.ok(doc.sourceDefinitions[keep.id]);
});
