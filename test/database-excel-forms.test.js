'use strict';
// A cell of an Excel file has two forms: rows hold the text that is seen (1,500), table.stored the value that version 0.2046 imported from an .xlsx file (1500).
// Filters, sorting and SQL choose the records that they chose in 0.2046, the label prints the text. In an .xls file (asShown) 0.2046 worked with the text.
const test=require('node:test'),assert=require('node:assert/strict');
const {query,fieldType,bind}=require('../gui/database-engine'),connections=require('../lib/database/connections');
// {column:[[text,stored],…]}; one cell without a second form is a text.
const book=(columns,asShown)=>{
  const names=Object.keys(columns),cell=value=>[].concat(value),rows=columns[names[0]].map((_,i)=>Object.fromEntries(names.map(name=>[name,cell(columns[name][i])[0]])));
  const stored=Object.fromEntries(names.map(name=>[name,columns[name].map(value=>cell(value)[1]??null)]).filter(([,list])=>list.some(value=>value!==null)));
  return {name:'Stock',columns:names,rows,...(Object.keys(stored).length&&{stored,...(asShown&&{asShown})})};
};
const columns={
  sku:['A','B','C','D'],
  qty:[['1,500','1500'],'250','90','0'],
  hash:[['1,500','1500'],'250','90',['','0']],
  code:[['00001','1'],['00025','25'],['00300','300'],['04000','4000']],
  lot:[['LOT-0001','1'],['LOT-0025','25'],['LOT-0300','300'],['LOT-4000','4000']],
  phone:[['081-234-5678','812345678'],['000-000-0020','20'],['000-000-0030','30'],['000-000-0040','40']],
  kg:[['25 kg','25'],['30 kg','30'],['5 kg','5'],['100 kg','100']],
  mix:[['1,500','1500'],'250','90','N/A'],
  part:[['1','1.4'],['2','1.5'],['3','2.6'],['4','3.7']],
  at:[['9:00 AM','1899-12-30 09:00:00'],['1:45 PM','1899-12-30 13:45:00'],['7:30 AM','1899-12-30 07:30:00'],['12:00 PM','1899-12-30 12:00:00']],
  yes:[['TRUE','true'],['FALSE','false'],['TRUE','true'],['FALSE','false']],
};
const xlsx=()=>book(columns),xls=()=>book(columns,true);
const ask=(table,extra)=>query({name:'t',tables:[].concat(table),tableIndex:0,...extra});
const skus=async(table,extra)=>(await ask(table,extra)).rows.map(row=>row.sku).join('');
const where=(field,operator,value,extra)=>({filter:{conditions:[{field,operator,value,...extra}]}});
const both=async(extra,wantXlsx,wantXls,name=JSON.stringify(extra))=>{assert.equal(await skus(xlsx(),extra),wantXlsx,'.xlsx '+name);assert.equal(await skus(xls(),extra),wantXls,'.xls '+name);};

test('the type of a field: what 0.2046 saw as numbers, and in an .xls file also formatted numbers',()=>{
  const types=(table,sql)=>columns=>columns.map(name=>fieldType(table,name,sql)).join(),names=Object.keys(columns).slice(1);
  assert.equal(types(xlsx())(names),'Integer,Integer,Integer,Integer,Integer,Integer,Text,Number,Text,Text');
  assert.equal(types(xls())(names),'Integer,Integer,Integer,Integer,Integer,Integer,Text,Integer,Text,Text');
  assert.equal(types(xlsx(),'SELECT 1')(names),'Integer,Integer,Integer,Integer,Integer,Integer,Text,Number,Text,Text');
  assert.equal(types(xls(),'SELECT 1')(names),'Text,Text,Text,Text,Text,Text,Text,Integer,Text,Text');
  assert.equal(fieldType(book({n:[['1,500','1500'],'1234567890123456']}),'n'),'Text','a code with 16 digits keeps the column a text');
  assert.equal(fieldType(book({n:[['1,234,567,890,123,456','1234567890123456'],'5']}),'n'),'Integer','a number of Excel is no code');
  assert.equal(fieldType(book({n:[['1,500','1500'],'0010']},true),'n'),'Text','a text with zeros is a code');
  assert.equal(fieldType(book({h:[['8','1899-12-30 08:00:00'],['9','1899-12-30 09:00:00']]}),'h'),'Text','an hour that is seen is still the time of 0.2046');
});
test('Equals finds the value that is stored and the text that is seen',async()=>{
  for(const [field,value,want] of [['qty','1500','A'],['qty','1,500','A'],['hash','0','D'],['code','1','A'],['code','00001','A'],['lot','LOT-0001','A'],['lot','lot-0001','A'],['lot','1','A'],['phone','081-234-5678','A'],['kg','25 kg','A'],['kg','25','A'],['mix','1500','A'],['mix','1,500','A'],['mix','n/a','D'],['yes','TRUE','AC'],['yes','false','BD']]){
    await both(where(field,'eq',value),want,want);await both({prompts:{p:value},...where(field,'eq','',{prompt:'p'})},want,want);
    await both(where(field,'ne',value),'ABCD'.replace(new RegExp('['+want+']','g'),''),'ABCD'.replace(new RegExp('['+want+']','g'),''));
  }
  await both(where('part','eq','2'),'','B');await both(where('part','eq','1.5'),'B','');
  assert.equal(await skus(xlsx(),{filter:{ignoreCase:false,conditions:[{field:'lot',operator:'eq',value:'lot-0001'}]}}),'');
});
test('Contains, Starts with and Ends with are true for one of the two forms',async()=>{
  for(const [field,operator,value,want] of [['qty','contains','1500','A'],['qty','starts','1,5','A'],['code','starts','000','AB'],['code','starts','1','A'],['mix','contains','1500','A'],['mix','contains',',5','A'],['lot','ends','0','CD'],['kg','ends',' KG','ABCD'],['at','contains','pm','BD'],['yes','starts','T','AC']])await both(where(field,operator,value),want,want);
});
test('Less and Greater compare numbers, times and codes, never a number with a comma',async()=>{
  for(const [field,operator,value,want] of [['qty','gt','100','AB'],['qty','lt','1,000','BCD'],['hash','lt','100','CD'],['hash','lte','0','D'],['kg','gt','26','BD'],['kg','gte','25','ABD'],['code','lt','300','AB'],['lot','lt','LOT-0100','AB'],['lot','gte','lot-0300','CD'],['at','gt','12:00','B'],['at','gte','12:00 PM','BD'],['at','lt','9:00','C']])await both(where(field,operator,value),want,want);
  await both(where('part','gt','1.4'),'BCD','BCD');await both(where('part','gt','2'),'CD','CD');await both(where('part','lt','1.5'),'A','A');
  assert.equal(await skus(xlsx(),where('at','gt','1899-12-30 08:00:00')),'ABD','a full time that a label of 0.2046 compares with');
  assert.equal(await skus(xlsx(),where('qty','lt','abc')),'','a typed text says nothing about an amount, as before');
  await both(where('mix','gt','100'),'ABCD','BCD');await both(where('mix','lt','300'),'AB','AB');
});
test('Is empty looks at the value that 0.2046 had',async()=>{
  await both(where('hash','isEmpty',''),'','D');await both(where('hash','isNotEmpty',''),'ABCD','ABC');
});
test('records are sorted by the stored value',async()=>{
  for(const [field,want] of [['qty','DCBA'],['hash','DCBA'],['kg','CABD'],['lot','ABCD'],['mix','CBAD'],['part','ABCD'],['at','CADB']]){await both({sort:[{field}]},want,want);await both({sort:[{field,descending:true}]},[...want].reverse().join(''),[...want].reverse().join(''));}
});
test('a chosen type: Number reads what is stored in .xlsx and what is seen in .xls, Text compares as a text',async()=>{
  for(const table of [xlsx(),xls()]){
    const fieldTypes={qty:'Number',hash:'Integer',kg:'Number',lot:'Integer'};assert.equal(await skus(table,{fieldTypes,...where('kg','gt','26')}),'BD');assert.equal(await skus(table,{fieldTypes,sort:[{field:'lot',descending:true}]}),'DCBA');
    assert.equal(await skus(table,{fieldTypes:{qty:'Text'},...where('qty','eq','1500')}),'A');assert.equal(await skus(table,{fieldTypes:{qty:'Text'},sort:[{field:'qty'}]}),'DCBA');
    await assert.rejects(ask(table,{fieldTypes:{mix:'Number'}}),/Invalid Number value: N\/A/);
  }
  await assert.rejects(ask(xlsx(),{fieldTypes:{part:'Integer'}}),/Invalid Integer value: 1/);assert.equal(await skus(xls(),{fieldTypes:{part:'Integer'},...where('part','eq','2')}),'B');
});
test('SQL works with the values of 0.2046 and prints the texts',async()=>{
  const value=async(table,sql,extra)=>(await ask(table,{sql,...extra})).rows.map(row=>Object.values(row).join(' ')).join('|');
  const each=async(sql,wantXlsx,wantXls,extra)=>{assert.equal(await value(xlsx(),sql,extra),wantXlsx,'.xlsx '+sql);assert.equal(await value(xls(),sql,extra),wantXls,'.xls '+sql);};
  await each("SELECT 'P'||code||sku FROM Stock",'P1A|P25B|P300C|P4000D','P00001A|P00025B|P00300C|P04000D');
  await each("SELECT 'P'||code||sku FROM Stock",'P1A|P25B|P300C|P4000D','P00001A|P00025B|P00300C|P04000D',{fieldTypes:{code:'Text'}});
  await each("SELECT code||'x' FROM Stock WHERE sku='A'",'1x','1x',{fieldTypes:{code:'Integer'}});
  await each('SELECT substr(code,1,3) FROM Stock','1|25|300|400','000|000|003|040');
  await each("SELECT code FROM Stock WHERE code LIKE '000%'",'','00001|00025');
  await each("SELECT sku FROM Stock WHERE phone='081-234-5678'",'','A');
  await each('SELECT sku FROM Stock WHERE hash<100','C|D','A|D');
  await each('SELECT sum(mix) FROM Stock','1840','341');
  await each("SELECT mix, yes AS y, at, hash FROM Stock WHERE sku IN ('A','D') ORDER BY sku",'1,500 TRUE 9:00 AM 1,500|N/A FALSE 12:00 PM ','1,500 TRUE 9:00 AM 1,500|N/A FALSE 12:00 PM ');
  await each('SELECT qty AS q FROM Stock WHERE qty>=@p','1,500','1,500',{prompts:{p:'1,500'},fieldTypes:{qty:'Integer'}});
  await each('SELECT sku FROM Stock ORDER BY at','C|A|D|B','D|B|C|A');
});
test('the result carries the stored form of each printed text, in the order of the records',async()=>{
  const stored=async(table,extra)=>(await ask(table,extra)).stored;
  assert.deepEqual((await stored(xlsx())).qty,['1500',null,null,null]);
  const some={sort:[{field:'kg'}],...where('sku','ne','B'),limitEnabled:true,limit:2,fieldAliases:{kg:'weight'}};some.sort[0].field='weight';
  for(const table of [xlsx(),xls()]){const result=await ask(table,some);assert.deepEqual(result.rows.map(row=>row.weight),['5 kg','25 kg']);assert.deepEqual(result.stored.weight,['5','25']);assert.deepEqual(result.stored.qty,[null,'1500']);assert.equal(Object.hasOwn(result.stored,'sku'),false);}
  assert.deepEqual(await stored(xlsx(),where('sku','eq','C')),{code:['300'],lot:['300'],phone:['30'],kg:['5'],part:['2.6'],at:['1899-12-30 07:30:00'],yes:['true']});
  for(const table of [xlsx(),xls()]){
    assert.deepEqual(await ask(table,{sql:"SELECT sku, lot AS l, qty||'' AS q FROM Stock WHERE sku<'C' ORDER BY lot DESC"}),{rows:[{sku:'B',l:'LOT-0025',q:'250'},{sku:'A',l:'LOT-0001',q:table.asShown?'1,500':'1500'}],columns:['sku','l','q'],stored:{l:['25','1']}});
    assert.equal(Object.hasOwn(await ask(table,{sql:'SELECT sku FROM Stock'}),'stored'),false);
  }
});
test('a value with two texts in its column is printed as itself, without a stored form',async()=>{
  const table=book({n:[['1,500','1500'],['1500.00','1500'],['20.0','20']],t:[['1,500','1500'],'1500','x']});
  assert.deepEqual(await ask(table,{sql:'SELECT n, t FROM Stock'}),{rows:[{n:1500,t:'1500'},{n:1500,t:'1500'},{n:'20.0',t:'x'}],columns:['n','t'],stored:{n:[null,null,'20']}});
  const twice=book({n:[['2','1.5'],['2','2.4'],['1,000','1000']]},true);
  assert.deepEqual(await ask(twice,{sql:'SELECT n FROM Stock'}),{rows:[{n:'2'},{n:'2'},{n:'1,000'}],columns:['n'],stored:{n:[null,null,'1000']}});
});
test('records per item: each place has its own list, and a combined field has none',async()=>{
  const recordsPerItem={maximum:3,breakField:'code',combineField:'qty',separator:'+'},table=book({code:[['01','1'],['1','1.0'],['2',null],['3',null]],qty:[['1,500','1500'],['2,000','2000'],'5',['7.0','7']]});
  const result=await ask(table,{recordsPerItem});assert.deepEqual(result.rows.map(row=>row['qty [+]']),['1,500+2,000','5','7.0']);
  assert.deepEqual(result.stored,{code:['1',null,null],qty:['1500',null,'7'],'code [2]':['1.0',null,null],'qty [2]':['2000',null,null]});
});
test('a table without second forms gives exactly what it gave before',async()=>{
  const plain=book({sku:['A','B'],price:['12.50','8']});assert.deepEqual(Object.keys(plain),['name','columns','rows']);
  assert.deepEqual(await ask(plain,where('price','gt','9')),{rows:[{sku:'A',price:'12.50'}],columns:['sku','price']});assert.deepEqual(await ask(plain,{sort:[{field:'price'}]}),{rows:[{sku:'B',price:8},{sku:'A',price:'12.50'}],columns:['sku','price']});
});

const label=()=>({name:'L',elements:[],data_sources:{}});
const draft=(table,fields={sku:'sku',n:'qty',lot:'lot'})=>({name:'a',type:'excel',fileName:'a.xlsx',tables:[table],tableIndex:0,rawRows:table.rows,rows:table.rows,fields});
test('a label keeps the stored forms with the connection and with each field, and drops them when they are gone',async()=>{
  for(const table of [xlsx(),xls()]){
    const c=draft(table),result=await query({...c,sort:[{field:'qty'}]});let doc=bind(label(),c,result);
    assert.deepEqual(doc.database_connection.stored,result.stored);assert.deepEqual(doc.data_sources.n.stored,[null,null,null,'1500']);assert.deepEqual(doc.data_sources.lot.stored,['4000','300','25','1']);assert.equal(Object.hasOwn(doc.data_sources.sku,'stored'),false);
    for(const place of [doc.database_connection,doc.database_connections[0],doc.data_sources.n])assert.equal(place.asShown,table.asShown);assert.equal(Object.hasOwn(doc.data_sources.sku,'asShown'),false);
    assert.deepEqual(connections.migrate(JSON.parse(JSON.stringify(doc))),doc);
    const gone=connections.remove(doc,doc.database_connection.id);assert.equal(gone.data_sources.n.type,'database-missing');for(const key of ['stored','asShown'])assert.equal(Object.hasOwn(gone.data_sources.n,key),false);
    const plain={name:'Stock',columns:['sku','qty','lot'],rows:[{sku:'A',qty:'1',lot:'x'}]};doc=bind(doc,{...doc.database_connection,tables:[plain]},{columns:plain.columns,rows:plain.rows});assert.equal(/stored|asShown/.test(JSON.stringify(doc)),false);
  }
});
test('a connection that is opened whole hands the stored forms to the window',async()=>{
  const {registerDatabaseIpc}=require('../gui/database-ipc'),{EventEmitter}=require('node:events'),handlers=new Map(),owner=new EventEmitter();owner.isDestroyed=()=>false;let data,n=0;
  registerDatabaseIpc({ipcMain:{handle:(name,run)=>handlers.set(name,run)},dialog:{},registry:{detect:async()=>({available:true}),open:async()=>({schema:async()=>[{id:'t',name:'Stock',columns:data.columns}],read:async()=>data,dispose:async()=>{}})}});
  for(data of [xls(),xlsx(),book({sku:['A']})]){const request={sessionId:'s'+(++n),generation:1,typeId:'odbc',config:{dsn:'x'}},result=await handlers.get('database-open')({sender:owner},request);assert.equal(result.ok,true,JSON.stringify(result.error));assert.deepEqual(result.data.tables,[{id:'t',...data}]);await handlers.get('database-dispose')({sender:owner},request);}
});
test('stored forms that do not fit the records are not saved and not used',()=>{
  const table=xlsx(),result=stored=>({columns:table.columns,rows:table.rows,stored});
  for(const stored of [5,'x',null,{qty:['1500']},{qty:[1500,null,null,null]},{other:['1',null,null,null]},{qty:[null,null,null,null]}])assert.equal(/"stored"/.test(JSON.stringify(bind(label(),{...draft(table),tables:[{...table,stored:undefined}]},result(stored)))),false,JSON.stringify(stored));
  const doc=JSON.parse(JSON.stringify(bind(label(),draft(table),result(table.stored))));for(const c of doc.database_connections){c.stored.qty=['1500'];c.stored.lot[0]=5;}
  assert.equal(connections.effectiveRows(doc).some(row=>Object.hasOwn(row,'$qlabel.stored')),false);
});
test('a record for printing carries the stored form of its own fields',()=>{
  const table=xlsx();let doc=bind(label(),draft(table),{columns:table.columns,rows:table.rows,stored:table.stored});
  let rows=connections.effectiveRows(doc);assert.deepEqual(rows.map(row=>row['$qlabel.stored']),[{n:'1500',lot:'1'},{lot:'25'},{lot:'300'},{lot:'4000'}]);assert.equal(rows[0].n,'1,500');
  doc.data_sources.lot.row='2';assert.deepEqual(connections.effectiveRows(doc)[0]['$qlabel.stored'],{n:'1500',lot:'300'});
  const plain={name:'P',columns:['a'],rows:[{a:'1'},{a:'2'}]};doc=bind(doc,{name:'P',tables:[plain],tableIndex:0,fields:{a:'a'}},plain);rows=connections.effectiveRows(doc);assert.deepEqual(rows[1],{a:'2',sku:'B',n:'250',lot:'LOT-0300','$qlabel.stored':{lot:'300'}});
  delete doc.database_connections[0].fields.n;delete doc.database_connections[0].fields.lot;assert.equal(Object.hasOwn(connections.effectiveRows(doc)[0],'$qlabel.stored'),false);
});
test('a field that gets another column gets the stored forms of that column',()=>{
  const table=xls();let doc=bind(label(),draft(table,{n:'qty'}),{columns:table.columns,rows:table.rows,stored:table.stored});
  doc.data_sources.m={...doc.data_sources.n,column:'lot'};delete doc.data_sources.n;delete doc.data_sources.m.stored;delete doc.data_sources.m.asShown;doc=connections.updateBinding(doc,'n','m','lot');
  assert.deepEqual(doc.data_sources.m.stored,['1','25','300','4000']);assert.equal(doc.data_sources.m.asShown,true);
  doc=connections.updateBinding(doc,'m','m','sku');assert.equal(Object.hasOwn(doc.data_sources.m,'stored'),false);assert.equal(Object.hasOwn(doc.data_sources.m,'asShown'),false);
});
