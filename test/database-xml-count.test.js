'use strict';
// XML has no lists: one <product> is a field of <products>, two are records. A label keeps its table when the count changes (retainRecordTables).
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{JSDOM}=require('jsdom');
const api=require('../lib/database-import');
const {createProviderRegistry}=require('../lib/database/provider-registry');
const product=(code,name=code+' ชา',more='')=>`<product><code>${code}</code><name>${name}</name>${more}</product>`,products=(...list)=>'<products>'+list.join('')+'</products>';
const hint=table=>({name:table.name,columns:[...table.columns]}),plain=table=>table&&{name:table.name,columns:table.columns,rows:table.rows};
const again=(before,after,name)=>{const old=api.xmlTables(before).find(table=>table.name===name);return plain(api.xmlTables(after,{retainRecordTables:[hint(old)]}).find(table=>table.name===name));};
const one=products(product('1')),two=products(product('1'),product('2'));
test('from many records to one, and from one to many, the table keeps its name and columns',()=>{
 assert.deepEqual(again(two,one,'products.product'),{name:'products.product',columns:['code','name'],rows:[{code:'1',name:'1 ชา'}]});
 assert.deepEqual(again(one,two,'products'),{name:'products',columns:['product.code','product.name'],rows:[{'product.code':'1','product.name':'1 ชา'},{'product.code':'2','product.name':'2 ชา'}]});
 assert.deepEqual(plain(api.xmlTables(two,{retainRecordTables:[hint(api.xmlTables(one)[0])]})[0]).name,'products','the table of the label is the first');
});
test('without the option, and for a table that is still there, nothing changes',()=>{
 for(const text of [one,two])for(const options of [undefined,{},{retainRecordTables:[]},{retainRecordTables:api.xmlTables(text).map(hint)},{retainRecordTables:[{name:'orders.order',columns:['a']}]}])assert.deepEqual(api.xmlTables(text,options).map(plain),api.xmlTables(text).map(plain));
});
test('attributes, other fields of the parent and a missing field',()=>{
 const wide=list=>`<products date="d1"><shop><city>กทม</city></shop>${list}</products>`;
 assert.deepEqual(again(wide(product('1')),wide(product('1')+product('2','')+'<product><code>3</code></product>'),'products').rows,[['1','1 ชา'],['2',''],['3','']].map(([code,name])=>({'shop.city':'กทม','product.code':code,'product.name':name,'@date':'d1'})));
 assert.deepEqual(again(two,products('<product><code>9</code><extra>x</extra></product>'),'products.product'),{name:'products.product',columns:['code','name'],rows:[{code:'9',name:''}]});
 assert.deepEqual(again('<p><i id="1">A</i></p>','<p><i id="1">A</i><i>B</i></p>','p').rows,[{'i.#text':'A','i.@id':'1'},{'i.#text':'B','i.@id':''}]);
 assert.deepEqual(again(one,products(product('1'),'<product/>'),'products').rows,[{'product.code':'1','product.name':'1 ชา'},{'product.code':'','product.name':''}],'an empty record beside a full one');
});
test('records inside records are found when each group has one',()=>{
 const order=(...items)=>'<order>'+items.map(sku=>`<item><sku>${sku}</sku></item>`).join('')+'</order>',orders=(...list)=>'<orders>'+list.join('')+'</orders>',wanted=rows=>({name:'orders.order.item',columns:['sku'],rows:rows.map(sku=>({sku}))});
 assert.deepEqual(again(orders(order('A','B'),order('C')),orders(order('X'),order('Y')),'orders.order.item'),wanted(['X','Y']));
 assert.deepEqual(again(orders(order('A','B'),order('C')),orders(order('X')),'orders.order.item'),wanted(['X']));
});
test('what cannot be told for certain is not given',()=>{
 const absent=(before,after,name)=>assert.equal(again(before,after,name),undefined);
 absent('<p><a><x>1</x></a><b><y>1</y></b></p>','<p><a><x>1</x></a><a><x>2</x></a><b><y>1</y></b><b><y>2</y></b></p>','p'); // two lists
 const maker=(...cities)=>cities.map(city=>`<maker><city>${city}</city></maker>`).join('');absent(products(product('1','a',maker('X'))),products(product('1','a',maker('X','Y')),product('2','b',maker('Z'))),'products'); // a list in a list
 absent(products(product('1','a',maker('X')),product('2','b',maker('Y'))),products(product('1','a',maker('X','Y'))),'products.product');
 absent(two,products('<product><id>1</id></product>'),'products.product'); // none of the fields
 absent('<r><a.b><v>1</v></a.b><a.b><v>2</v></a.b></r>','<r><k><c>1</c></k><k><c>2</c></k><a.b><v>1</v></a.b><a><b><v>2</v></b></a></r>','r.a.b'); // two places with one name
});
test('a list of plain values is named in both options',()=>{
 const both=[{name:'p.i',columns:['#text']}],scalar=[{name:'p.i',segments:['p','i']}],read=text=>api.xmlTables(text,{retainScalarTables:scalar,retainRecordTables:both}).filter(table=>table.name==='p.i');
 for(const [text,rows]of [['<p><i>A</i></p>',['A']],['<p><i>A</i><i>B</i></p>',['A','B']],['<p><i id="1">A</i><i>B</i></p>',['A','B']]]){const tables=read(text);assert.equal(tables.length,1,text);assert.deepEqual(tables[0].rows.map(row=>row['#text']),rows);}
 assert.throws(()=>api.xmlTables('<p><i id="1">A</i><i>B</i></p>',{retainScalarTables:scalar}),/Ambiguous/,'as before without the option');
});
test('an option that does not fit is left out, and the limits hold',()=>{
 const natural=api.xmlTables(one).map(plain),good={name:'products.product',columns:['code']};
 for(const list of ['x',{},[null,5,{name:'products.product'},{name:5,columns:['code']},{...good,columns:[]},{...good,columns:[5]},{...good,columns:['code','code']},{...good,columns:['code','__proto__']},{...good,columns:['code','x'.repeat(4097)]},{...good,columns:Array.from({length:16385},(_,i)=>i?'c'+i:'code')},{name:'x'.repeat(4097),columns:['code']}]])assert.deepEqual(api.xmlTables(one,{retainRecordTables:list}).map(plain),natural);
 assert.deepEqual(api.xmlTables(one,{retainRecordTables:[...Array.from({length:64},(_,i)=>({name:'t'+i,columns:['a']})),good]}).map(plain),natural,'at most 64');
 const many=products(...Array.from({length:10001},(_,i)=>`<product><code>${i}</code></product>`));assert.equal(api.xmlTables(many,{retainRecordTables:[{name:'products',columns:['product.code']}]}).find(t=>t.name==='products').rows.at(-1)['product.code'],'10000');
 const rows=products(...Array.from({length:2000},(_,i)=>`<product><code>${i}</code></product>`));assert.throws(()=>api.xmlTables(rows,{retainRecordTables:[{name:'products',columns:['product.code',...Array.from({length:600},(_,i)=>'c'+i)]}]}),/too many fields/);
});
test('the provider gives the same table id after the count has changed',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-xml-count-')),file=path.join(dir,'a.xml');t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const open=async options=>{const resource=await createProviderRegistry().open('xml',{filePath:file,options},{metadataOnly:true});t.after(()=>resource.dispose());return resource;};
 for(const [before,after,name,count]of [[two,one,'products.product',1],[one,two,'products',2]]){
  fs.writeFileSync(file,before);const saved=await open(),table=(await saved.schema()).find(entry=>entry.name===name),old=(await saved.materialize({selection:{tableIds:[table.id]}})).tables[0];
  fs.writeFileSync(file,after);const refreshed=(await (await open({encoding:'auto',retainRecordTables:[{name:old.sourceName,columns:old.columns}]})).materialize({selection:{tableIds:[table.id]}})).tables[0];
  assert.equal(refreshed.rows.length,count);assert.deepEqual(refreshed.columns,old.columns);assert.equal(refreshed.rows[0][old.columns[0]],'1');
 }
});
// The wizard tells the reader the same, but only when it replaces an XML source, and the label does not keep it.
async function wizard(t,{type='xml',mode='replace',connected='xml'}={}){
 const w=new JSDOM('<!doctype html><body></body>',{runScripts:'outside-only'}).window,asked=[];t.after(()=>w.close());
 Object.assign(w,{DatabaseImport:api,DatabaseProviderTypes:require('../gui/database-provider-types'),DatabaseTableSelection:require('../gui/database-table-selection'),settings:{},lastValueNames:''});
 w.editing={elements:[],data_sources:{code:{type:'table',column:'code',row:'auto'}},database_connection:{name:'a',type:connected,fileName:'a.xml',tables:[{id:'1',name:'Shown',sourceName:'products.product',columns:['code'],rows:[]},{id:'2',name:'other',columns:['x'],rows:[]}],providerOptions:{contractVersion:2,selection:{tableIds:['1']}},rows:[],fields:{code:'code'}}};
 const table={id:'1',name:'products.product',schema:null,catalog:null,kind:'table'},answer={ok:true,data:{tables:[table],fileName:'b.xml',filePath:'C:/b.xml'}};
 w.zebra={database:{pick:async request=>{asked.push(JSON.parse(JSON.stringify(request.options)));return {...answer,sessionId:'p',generation:1};},inspect:async request=>{asked.push(JSON.parse(JSON.stringify(request.config.options)));return answer;},preview:async()=>({ok:true,data:{tableId:'1',columns:['code'],rows:[{code:'1'}]}}),materialize:async()=>({ok:true,data:{complete:true,tables:[{id:'1',name:'products.product',sourceName:'products.product',columns:['code'],rows:[{code:'1'}],complete:true}]}}),dispose:async()=>{}}};
 for(const name of ['readEditorIntoDraft','pushSnapshot','touchEditor','renderEditorValues','updateEditorPreview'])w[name]=()=>{};w.persistEditor=async()=>{};
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
 w.eval(fs.readFileSync(require.resolve('../gui/database-setup.js'),'utf8'));w.DatabaseSetupUI.open({mode});const d=w.document.querySelector('#databaseSetupDialog'),wait=()=>new Promise(resolve=>setTimeout(resolve,30));
 d.querySelector(`[data-type=${type}]`).click();d.querySelector('.db-next').click();await wait();
 return {w,d,asked,wait};
}
test('the wizard sends the tables of the XML source it replaces and does not save them',async t=>{
 const h=await wizard(t);assert.deepEqual(h.asked[0].retainRecordTables,[{name:'products.product',columns:['code']}]);assert.equal(h.asked[0].encoding,'auto');
 h.d.querySelector('.db-next').click();h.d.querySelector('.db-finish').click();await h.wait();
 const saved=h.w.editing.database_connection;assert.equal(saved.fileName,'b.xml',h.d.querySelector('.db-error').textContent);assert.equal(saved.importOptions.encoding,'auto');assert.equal(JSON.stringify(h.w.editing).includes('retainRecordTables'),false);
});
test('a second connection, another type and a label without XML get no such option',async t=>{
 for(const options of [{mode:'add'},{connected:'json'},{type:'json'}])assert.equal(Object.hasOwn((await wizard(t,options)).asked[0],'retainRecordTables'),false,JSON.stringify(options));
});
test('a change in record count cannot silently discard a field that became a nested object',()=>{
  const base='<ps><p><code>1</code><qty>2</qty></p><p><code>2</code><qty>3</qty></p></ps>';
  for(const qty of ['<qty unit="kg">7</qty>','<qty><v>7</v></qty>']){
    assert.throws(()=>again(base,'<ps><p><code>6</code>'+qty+'</p></ps>','ps.p'),/fields changed/);
  }
});
