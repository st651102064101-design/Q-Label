'use strict';
// {{object.1}} names the second object of the page. Its source keeps the id of that object, so deleting or moving other objects does not change what is printed.
const test=require('node:test'),assert=require('node:assert/strict');
const Model=require('../gui/source-model'),Resolver=require('../gui/source-resolver'),Engine=require('../gui/data-source-engine');
const {preparePrintJobAsync}=require('../lib/print-job');
const text=(id,value,more)=>({id,type:'text',x_mm:2,y_mm:2,height_mm:3,text:value,...more}),bars=(id,value)=>text(id,value,{type:'barcode128',height_mm:8});
const catalog=(id,value)=>({id,type:'image',x_mm:2,y_mm:2,width_mm:40,height_mm:10,bitmap_width:8,bitmap_height:1,bitmap_hex:'FF',barcode_spec:{bcid:'code128',text:value}});
const label=(elements,more)=>({name:'x',width_mm:80,height_mm:50,dpi:203,elements,...more});
const json=value=>JSON.parse(JSON.stringify(value));
async function printed(template,ids){const job=await preparePrintJobAsync({template:json(template),data:{},connection:{type:'ip',ip:'127.0.0.1'}},{},{previewOnly:true}),objects=job.dataList[0]['$qlabel.sources'].objects;return ids.map(id=>objects[id]?.text);}
const refused=promise=>promise.then(()=>null,error=>error.message);
// The drop of an item of Object Values: the text changes, then the editor reconciles the label.
const drop=(document,id,token)=>{const element=Model.elements(document).find(e=>e.id===id);if(element.barcode_spec)element.barcode_spec={...element.barcode_spec,text:token};else element.text=token;Model.reconcileInPlace(document);return document;};
const made=(target=bars('b','1'))=>drop(Model.migrate(label([text('acme','ACME'),text('code','10614141234'),text('lot','Lot A-99'),target])),'b','{{object.1}}');

test('deleting or moving another object does not change the object that is shown',async()=>{
  for(const target of [bars('b','1'),catalog('b','1'),text('b','1')]){
    const document=made(target);assert.deepEqual(await printed(document,['b']),['10614141234']);
    const shorter=json(document);shorter.elements.splice(0,1);Model.reconcileInPlace(shorter);assert.deepEqual(await printed(shorter,['b']),['10614141234'],'deleted');
    assert.deepEqual(await printed(Model.migrate(json(shorter)),['b']),['10614141234'],'saved and opened');
    const swapped=json(document);swapped.elements.reverse();Model.reconcileInPlace(swapped);assert.deepEqual(await printed(swapped,['b']),['10614141234'],'moved');
    const next=json(document);next.elements=[next.elements[0],next.elements[3],next.elements[1]];Model.reconcileInPlace(next);assert.deepEqual(await printed(next,['b']),['10614141234'],'the barcode itself is in the old place');
  }
});

test('a print is refused when the object that is shown was deleted',async()=>{
  for(const target of [bars('b','1'),catalog('b','1')]){
    const document=made({...target,label:'Barcode 7'});document.elements.splice(1,1);Model.reconcileInPlace(document);
    assert.match(await refused(printed(document,['b'])),/Barcode 7.*deleted/);
  }
});

test('a text that is edited keeps the object that it shows',async()=>{
  const document=made();document.elements.splice(0,1);Model.reconcileInPlace(document);drop(document,'b','A{{object.1}}');
  assert.deepEqual(await printed(document,['b']),['A10614141234']);
  // A new token means the object that is in that place now.
  drop(document,'lot','{{object.0}}');assert.deepEqual(await printed(document,['lot','b']),['10614141234','A10614141234']);
  const other=made();other.elements.splice(0,1);Model.reconcileInPlace(other);other.elements.push({...text('late','x')});Model.reconcileInPlace(other);drop(other,'late','{{object.1}}');
  assert.deepEqual(await printed(other,['b','late']),['10614141234','Lot A-99'],'the same token in another object, dropped later');
  // The same item dropped on the barcode again: the editor takes the snapshot of the text away, because the text itself does not change.
  const again=made();again.elements.splice(1,1);Model.reconcileInPlace(again);delete again.elements[2].sourceTextSnapshot;Model.reconcileInPlace(again);assert.deepEqual(await printed(again,['b']),['Lot A-99']);
});

test('copies show the copy of the object when it was copied too, else the same object',async()=>{
  const document=made(),copies=json([document.elements[3],document.elements[1]]);
  Model.cloneObjectSources(document,copies);document.elements.push(...copies);Model.reconcileInPlace(document);
  document.elements[1].text='1';Model.reconcileInPlace(document);assert.deepEqual(await printed(document,['b',copies[0].id]),['1','10614141234']);
  const single=json([document.elements[3]]);Model.cloneObjectSources(document,single);document.elements.push(...single);Model.reconcileInPlace(document);
  assert.deepEqual(await printed(document,[single[0].id]),['1']);
  // Another label: the object stays behind when only the barcode is pasted.
  const other=Model.migrate(label([text('p','P'),text('q','Q')])),pasted=json([document.elements[3]]);Model.cloneObjectSources(other,pasted,{sourceDocument:document});other.elements.push(...pasted);Model.reconcileInPlace(other);
  assert.match(await refused(printed(other,['p'])),/deleted or is not on this label/);
});

test('every page and side has its own objects',async()=>{
  const page=(a,b)=>({elements:[text(a,a.toUpperCase()),bars(b,'{{object.0}}')]});
  const document=Model.migrate(label(page('one','b1').elements,{template_page_active:0,template_pages:[{name:'1',design:page('one','b1')},{name:'2',design:page('two','b2')}]}));
  const second={...document,...json(document.template_pages[1].design),template_page_active:1};
  assert.deepEqual(await printed(document,['b1']),['ONE']);assert.deepEqual(await printed(second,['b2']),['TWO']);
  second.elements.unshift(text('new','NEW'));Model.reconcileInPlace(second);assert.deepEqual(await printed(second,['b2']),['TWO']);
});

test('a label of version 0.2046 gets the ids when it is opened',async()=>{
  // Saved with one source for the token, without an id, and shared by two pages.
  const saved=label([text('a','A',{dataSourceRefs:['sa'],sourceTextSnapshot:'A'}),bars('b','{{object.0}}')],{dataSourceSchemaVersion:1,sourceDefinitions:{sa:{id:'sa',name:'',kind:'embedded',config:{value:'A'}},s:{id:'s',name:'object.0',kind:'input',config:{key:'object.0'}}},values:{'object.0':''},
    template_page_active:0,template_pages:[{design:{}},{design:{elements:[text('z','Z',{dataSourceRefs:['sa'],sourceTextSnapshot:'Z'}),bars('y','{{object.0}}')]}}]});
  for(const e of [saved.elements[1],saved.template_pages[1].design.elements[1]])Object.assign(e,{dataSourceRefs:['s'],sourceTextSnapshot:'{{object.0}}'});
  assert.deepEqual(await printed(saved,['b']),['A']);
  const document=Model.migrate(json(saved));assert.deepEqual(await printed(document,['b']),['A']);
  document.elements.unshift(text('new','NEW'));Model.reconcileInPlace(document);assert.deepEqual(await printed(document,['b']),['A']);
  const target=e=>document.sourceDefinitions[e.dataSourceRefs[0]].config.objectId;assert.equal(target(document.template_pages[1].design.elements[1]),'z');
  assert.deepEqual(Model.migrate(json(document)).sourceDefinitions,json(document.sourceDefinitions),'opening it again changes nothing');
});

test('a chain of objects is no circle, and a real circle is still refused',async()=>{
  const document=drop(drop(Model.migrate(label([text('a','A'),text('b','x'),text('c','x')])),'b','{{object.0}}'),'c','{{object.1}}');
  document.elements=[document.elements[2],document.elements[1],document.elements[0]];Model.reconcileInPlace(document);
  assert.deepEqual(await printed(document,['c','b']),['A','A']);assert.equal(Engine.usesDatabaseRecords(document),false);
  document.elements[2].text='{{object.0}}';assert.throws(()=>Engine.resolve(document),/Circular/);
});

test('the object that is shown decides whether a label uses the records of a database',()=>{
  const bound=drop(Model.migrate(label([text('a','A'),text('sku','{{SKU}}',{enabled:false}),bars('b','1')],{database_connection:{fields:{SKU:'SKU'},rows:[{SKU:'1'}]}})),'b','{{object.1}}');
  assert.equal(Engine.usesDatabaseRecords(bound),true);bound.elements.reverse();bound.elements.push(text('z','Z'));Model.reconcileInPlace(bound);assert.equal(Engine.usesDatabaseRecords(bound),true);
  const plain=drop(Model.migrate(label([text('a','A'),text('sku','{{SKU}}',{enabled:false}),bars('b','1')],{database_connection:{fields:{SKU:'SKU'},rows:[{SKU:'1'}]}})),'b','{{object.0}}');
  plain.elements=[plain.elements[1],plain.elements[0],plain.elements[2]];Model.reconcileInPlace(plain);assert.equal(Engine.usesDatabaseRecords(plain),false);
});
