'use strict';
// A cell of Excel has two forms: the text that is seen (1,251) and the value that is stored (1250.5). A text prints the first one. Numbers, rules, scripts and
// barcodes work as in version 0.2046, which had only the stored one of an .xlsx file and only the seen one of an .xls file (asShown).
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const Model=require('../gui/source-model'),Resolver=require('../gui/source-resolver'),Engine=require('../gui/data-source-engine'),ObjectData=require('../gui/object-data'),Values=require('../gui/object-property-values');
const {collectInputs}=require('../lib/source-adapters'),{preparePrintJob,preparePrintJobAsync}=require('../lib/print-job'),{printTemplate}=require('../lib/database-import');
const KEY='$qlabel.stored';
// cells: {field:[[text,stored?],...]}
function label(cells,elements,{asShown=false,migrate=true}={}){
  const names=Object.keys(cells),count=cells[names[0]].length,rows=Array.from({length:count},(_,i)=>Object.fromEntries(names.map(name=>[name,cells[name][i][0]])));
  const stored=Object.fromEntries(names.filter(name=>cells[name].some(cell=>cell[1]!=null)).map(name=>[name,cells[name].map(cell=>cell[1]??null)])),two=Object.keys(stored).length>0;
  const connection={id:'c1',name:'c',type:'excel',fields:Object.fromEntries(names.map(name=>[name,name])),fieldIds:{},tableIds:{},rows,...(two?{stored}:{}),...(two&&asShown?{asShown:true}:{})};
  const document={name:'x',width_mm:80,height_mm:50,dpi:203,database_connections:[connection],database_connection:structuredClone(connection),active_database_connection_id:'c1',
    data_sources:Object.fromEntries(names.map(name=>[name,{type:'table',column:name,row:'auto',rows,connectionId:'c1',...(stored[name]?{stored:stored[name],...(asShown?{asShown:true}:{})}:{})}])),
    elements:elements.map((element,index)=>({type:'text',x_mm:2,y_mm:2+index*5,height_mm:3,...element}))};
  const records=rows.map((row,i)=>{const forms=Object.fromEntries(names.filter(name=>cells[name][i][1]!=null).map(name=>[name,cells[name][i][1]]));return {...row,...(Object.keys(forms).length?{[KEY]:forms}:{})};});
  return {document:migrate?Model.migrate(document):document,records};
}
const first=(document,object)=>document.sourceDefinitions[document.elements.find(e=>e.id===object).dataSourceRefs[0]];
async function print({document,records},payload={}){
  const job=await preparePrintJobAsync({template:printTemplate(document,true),rows:records,data:{},connection:{type:'ip',ip:'127.0.0.1'},...payload});
  return Object.fromEntries(document.elements.map(element=>[element.id,job.dataList.map(data=>ObjectData.resolve(element,data,true).replaceAll('\u00a0',' '))]));
}
const refused=promise=>promise.then(()=>null,error=>error.message);
const one=(text,stored,extra)=>label({v:[[text,stored]]},[{id:'t',text:'{{v}}'}],extra);

test('Number, Currency, Percentage, Fraction and Time objects read the stored value',async()=>{
  const cases=[
    ['1,251','1250.5',{kind:'currency',currency:'THB',decimals:2},'THB 1,250.50'],['16%','0.155',{kind:'percentage',decimals:1},'15.5%'],['2','1500',{kind:'number',decimals:2},'1,500.00'],
    ['12.50','-12.5',{kind:'number',decimals:2},'-12.50'],[' -   ','0',{kind:'currency',currency:'THB',decimals:2},'THB 0.00'],['','0',{kind:'number',decimals:2},'0.00'],['25 kg','25',{kind:'number',decimals:2},'25.00'],
    ['LOT-0025','25',{kind:'number',decimals:0},'25'],['1/2','0.5',{kind:'fraction'},'1/2'],['05:30','1899-12-30 00:05:30',{kind:'time',pattern:'HH:mm:ss'},'00:05:30'],['26:30','1899-12-31 02:30:00',{kind:'time',pattern:'HH:mm'},'02:30'],
    ['1:45 PM','1899-12-30 13:45:00',{kind:'time',pattern:'HH:mm'},'13:45']];
  for(const [text,stored,dataType,want]of cases){
    for(const kind of ['legacy','database']){const made=one(text,stored);Object.assign(first(made.document,'t'),{dataType:{locale:'en-US',...dataType}},kind==='database'?{kind,config:{field:'v'}}:{});assert.deepEqual((await print(made)).t,[want],kind+' '+text);}
  }
  const xls=(text,stored,dataType)=>{const made=one(text,stored,{asShown:true});first(made.document,'t').dataType={locale:'en-US',...dataType};return print(made).then(x=>x.t[0]);};
  assert.equal(await xls('2','1.5',{kind:'number',decimals:2}),'2.00','an .xls number that could be read is calculated as before');
  assert.equal(await xls('1,500','1500',{kind:'number',decimals:2}),'1,500.00');
  assert.equal(await xls('-','0',{kind:'number',decimals:2}),'0.00');
});

test('a text prints what is seen, also after a prefix, upper case, a cut or beside other parts',async()=>{
  const made=label({qty:[['1,500','1500'],['250',null]],code:[['00001','1'],['00002','2']]},[{id:'t',text:'{{qty}}'},{id:'two',text:'{{code}}/{{qty}}',data_prefix:'<',data_suffix:'>',data_type:'text'}]);
  first(made.document,'t').transforms=[{id:'p',kind:'prefix-suffix',prefix:'Q'},{id:'c',kind:'truncation',keepRight:4}];
  assert.deepEqual(await print(made),{t:[',500','Q250'],two:['<00001/,500>','<00002/Q250>']});
});

test('a barcode gets the digits, a text beside it what is seen',async()=>{
  const cells=[['1,500','1500','1500'],['00001','1','00001'],['8-85-123456-789-0','8851234567890','8851234567890'],['LOT-0001','1','LOT-0001'],['15%','0.15','15%'],['08:30','1899-12-30 08:30:00','08:30']];
  for(const migrate of [true,false])for(const element of [{type:'barcode128'},{type:'qrcode'},{type:'datamatrix'},...(migrate?[{type:'image',width_mm:30,height_mm:10,barcode_spec:{bcid:'code128',text:'{{v}}'},text:undefined}]:[])]){
    const made=label({v:cells.map(cell=>cell.slice(0,2))},[{id:'t',text:'{{v}}'},{id:'b',text:'{{v}}',...element}],{migrate});
    const out=await print(made);assert.deepEqual(out.t,cells.map(cell=>cell[0]),element.type+' text');assert.deepEqual(out.b,cells.map(cell=>cell[2]),element.type+' '+migrate);
    const shown=label({v:cells.map(cell=>cell.slice(0,2))},[{id:'b',text:'{{v}}',...element}],{migrate,asShown:true});assert.deepEqual((await print(shown)).b,cells.map(cell=>cell[0]),'.xls '+element.type);
  }
});

test('the symbol holds the data of the barcode',async()=>{
  const matrix=async(cells,type)=>{const made=label({v:cells},[{id:'b',type,text:'{{v}}'}]);const job=await preparePrintJobAsync({template:printTemplate(made.document,true),rows:made.records,connection:{type:'ip',ip:'127.0.0.1'}});return job.dataList[0]['$qlabel.sources'].objects.b.matrix;};
  for(const type of ['qrcode','datamatrix'])assert.deepEqual(await matrix([['1,500','1500']],type),await matrix([['1500',null]],type));
  const bars=async cells=>{const made=label({v:cells},[{id:'b',type:'image',width_mm:30,height_mm:10,barcode_spec:{bcid:'code128',text:'{{v}}'}}]);return (await collectInputs(made.document,{mode:'print',inputs:made.records[0]})).sourceBitmaps.b;};
  assert.equal((await bars([['1,500','1500']])).bitmap_hex,(await bars([['1500',null]])).bitmap_hex);
});

test('a barcode that cannot hold the seen text gets the value of version 0.2046; the message names the seen text when it cannot hold either',async()=>{
  const spec={type:'image',width_mm:30,height_mm:10,label:'Box',barcode_spec:{bcid:'interleaved2of5',text:'{{v}}'}};
  const itf=(text,stored,extra)=>label({v:[[text,stored]]},[{id:'b',...spec}],extra);
  assert.deepEqual((await print(itf('LOT-0012','12'))).b,['12']);
  assert.match(await refused(print(itf('LOT-0012','12',{asShown:true}))),/\(LOT-0012\)$/,'an .xls file gave the seen text');
  assert.match(await refused(print(itf('1,250.5 kg','1250.5'))),/^Box: .*\(1,250\.5 kg\)$/);
  assert.match(await refused(print(itf('1,250.50','1250.5'))),/\(1,250\.50\)$/);
  for(const migrate of [true,false]){
    const made=label({v:[['฿1,250.50','1250.5']]},['barcode128','code39','code93'].map(type=>({id:type,type,text:'{{v}}'})),{migrate});
    assert.deepEqual(await print(made),{barcode128:['1250.5'],code39:['1250.5'],code93:['1250.5']},String(migrate));
    assert.deepEqual((await print(label({v:[['8-85-1234-56789-8','8851234567898']]},[{id:'b',type:'ean13',text:'{{v}}'}],{migrate}))).b,['8851234567898']);
    assert.deepEqual((await print(label({v:[['1,500 PCS','1500'],['00001500','1500']]},[{id:'b',type:'rfid',text:'{{v}}'}],{migrate}))).b,['1500','00001500'],'an RFID tag');
    assert.match(await refused(print(label({v:[['LOT-0001','1']]},[{id:'b',type:'ean13',text:'{{v}}'}],{migrate}))),/not "L", "O", "T", "-"/);
  }
});

test('GS1 data takes the digits first and the stored value when they are refused',async()=>{
  const gs1=async(cells,ais)=>{const made=label(cells,[{id:'b',type:'barcode128',text:Object.keys(cells).map(name=>'{{'+name+'}}').join(''),gs1:{symbology:'gs1-128'}}]),element=made.document.elements[0];element.dataSourceRefs.forEach((id,i)=>{made.document.sourceDefinitions[id].gs1AI=ais[i];});return (await collectInputs(made.document,{mode:'print',inputs:made.records[0]})).gs1Objects.b?.encodedText;};
  assert.equal(await gs1({gtin:[['0-88-51234-56789-8','8851234567898']],lot:[['LOT-0001','1']]},['01','10']),'(01)08851234567898(10)LOT-0001');
  assert.equal(await gs1({qty:[['25 pcs','25']]},['30']),'(30)25');
  assert.equal(await gs1({gtin:[['0-88-51234-56789-8','8851234567898']],qty:[['25 pcs','25']]},['01','30']),'(01)08851234567898(30)25','each part by itself');
});

// What a suppression rule on another text decides for the records.
async function suppressed(cells,rule,extra){const names=Object.keys(cells),made=label(cells,[{id:'t',text:'{{'+names[0]+'}}'},{id:'big',text:'BIG'}],extra);first(made.document,'big').transforms=[{id:'z',kind:'suppression',source:names[0],...rule}];return (await print(made)).big.map(text=>text==='');}
const qty=[['1,500','1500'],['250',null],['1,000','1000']];

test('suppression rules calculate with the stored number',async()=>{
  for(const [operator,value,want]of [['less','300',[false,true,false]],['less','1,200',[false,false,true]],['greater','1000',[true,false,false]],['greater-equal','1000',[true,false,true]],['equals','1500',[true,false,false]],['equals','1,500',[true,false,false]],['not-equals','1500',[false,true,true]],
    ['contains','500',[true,false,false]],['starts-with','1,5',[true,false,false]],['starts-with','15',[true,false,false]],['not-contains','500',[false,true,true]],['ends-with','50',[false,true,false]]])
    for(const asShown of [false,true])assert.deepEqual(await suppressed({qty},{mode:'condition',operator,value},{asShown}),want,[operator,value,asShown].join(' '));
  // 1,200 is a number only beside a cell with two forms. 250 has one, like a cell of a CSV file, and is compared as a text, as before.
  assert.deepEqual(await suppressed({qty:[['1,500','1500'],['250.00','250']]},{mode:'condition',operator:'less',value:'1,200'}),[false,true]);
  for(const expression of ['[qty] > 1000','1000 < [qty]','Not [qty] <= 1000','[qty] = "1,500" Or [qty] = 77'])assert.deepEqual(await suppressed({qty},{mode:'expression',expression}),[true,false,false],expression);
  const acc=[['-','0'],['5.00','5'],['','0']];
  assert.deepEqual(await suppressed({acc},{mode:'condition',operator:'equals',value:'0'}),[true,false,true]);
  assert.deepEqual(await suppressed({acc},{mode:'condition',operator:'is-empty'}),[false,false,true],'what is printed is empty');
  assert.deepEqual(await suppressed({acc},{when:'equals',value:'0'}),[true,false,true]);
  assert.deepEqual(await suppressed({acc},{when:'equals',value:'-'}),[true,false,false]);
  assert.deepEqual(await suppressed({acc},{when:'native-condition',condition:{operator:'isfalse',source:'acc'}}),[true,false,true]);
  assert.deepEqual(await suppressed({acc},{when:'native-condition',condition:{operator:'isnullorempty',source:'acc'}}),[false,false,true]);
  assert.deepEqual(await suppressed({qty},{when:'native-condition',condition:{operator:'=',source:'qty',value:'1500'}}),[true,false,false]);
});

test('rules read clock times and codes the way they are typed',async()=>{
  const time=[['08:30','1899-12-30 08:30:00'],['13:45','1899-12-30 13:45:00']],lot=[['LOT-0001','1'],['LOT-0100','100'],['LOT-0200','200']];
  for(const asShown of [false,true]){
    assert.deepEqual(await suppressed({time},{mode:'condition',operator:'less',value:'9:00'},{asShown}),[true,false]);
    assert.deepEqual(await suppressed({time},{mode:'condition',operator:'equals',value:'08:30'},{asShown}),[true,false]);
    assert.deepEqual(await suppressed({lot},{mode:'condition',operator:'greater-equal',value:'LOT-0100'},{asShown}),[false,true,true]);
    assert.deepEqual(await suppressed({lot},{mode:'condition',operator:'equals',value:'lot-0100'},{asShown}),[false,true,false]);
  }
});

test('a rule on the own value, after other steps and on the parts beside it',async()=>{
  const made=label({qty},[{id:'t',text:'{{qty}}'},{id:'b',type:'barcode128',text:'{{qty}}'}]);
  first(made.document,'t').transforms=[{id:'z',kind:'suppression',mode:'expression',expression:'Value > 1000'}];
  assert.deepEqual(await print(made),{t:['','250','1,000'],b:['','250','1000']});
  first(made.document,'t').transforms=[{id:'p',kind:'prefix-suffix',prefix:'Q'},{id:'z',kind:'suppression',mode:'expression',expression:'Value = "Q1500"'}];
  assert.deepEqual(await print(made),{t:['','Q250','Q1,000'],b:['','Q250','Q1000']});
  const unit=label({qty,name:[['a'],['b'],['c']]},[{id:'t',text:'{{qty}}{{name}}'}]);unit.document.sourceDefinitions[unit.document.elements[0].dataSourceRefs[1]].transforms=[{id:'z',kind:'suppression',mode:'condition',source:'@previousDataSource',operator:'greater',value:'1000'}];
  assert.deepEqual((await print(unit)).t,['1,500','250b','1,000c']);
});

test('Print when reads the forms of a source',()=>{
  const {document,records}=label({qty,acc:[['-','0'],['','0'],['5.00','5']],lot:[['LOT-0001','1'],['LOT-0100','100'],['LOT-0200','200']],at:[['08:30','1899-12-30 08:30:00'],['13:45','1899-12-30 13:45:00'],['9:00 PM','1899-12-30 21:00:00']]},[{id:'t',text:'{{qty}}{{acc}}{{lot}}{{at}}'}]);
  const id=name=>Object.values(document.sourceDefinitions).find(s=>s.name===name).id;
  const decide=(name,operator,value)=>records.map((record,recordIndex)=>{const sourceResults=Resolver.evaluateDocument(document,{mode:'print',inputs:record,recordIndex,requestedSourceIds:[id(name)]}),source=Values.shouldPrintObject({print_when:{mode:'source',sourceId:id(name),operator,value}},{mode:'print',sourceResults});
    assert.equal(Values.shouldPrintObject({print_when:{mode:'expression',expression:{type:'predicate',sourceId:id(name),operator,value}}},{mode:'print',sourceResults}),source);return source;});
  for(const [name,operator,value,want]of [['qty','greater','1000',[true,false,false]],['qty','equals','1500',[true,false,false]],['qty','equals','1,500',[true,false,false]],['qty','not-equals','1500',[false,true,true]],['qty','begins','15',[true,false,false]],['qty','contains',',',[true,false,true]],
    ['acc','equals','0',[true,true,false]],['acc','empty',undefined,[false,true,false]],['acc','not-empty',undefined,[true,false,true]],['acc','less','1',[true,true,false]],['lot','greater','50',[false,true,true]],['lot','greater-equal','LOT-0100',[false,true,true]],['at','less','9:00',[true,false,false]]])assert.deepEqual(decide(name,operator,value),want,[name,operator,value].join(' '));
  assert.throws(()=>decide('qty','less',''),/numbers/);assert.throws(()=>decide('qty','less-equal','1,000'),/numbers/,'250 has one form: refused, as before');
});

test('steps that refuse the seen text take the value of version 0.2046',async()=>{
  const run=(text,stored,transforms,extra)=>{const made=one(text,stored,extra);first(made.document,'t').transforms=transforms.map((t,i)=>({id:'x'+i,...t}));return print(made).then(x=>x.t[0]);};
  const digits={kind:'filter',mode:'digits',removeInvalid:false};
  assert.equal(await run('1,500','1500',[digits]),'1500');
  assert.equal(await run('1,500 pcs','1500',[{kind:'length',maximum:5}]),'1500');
  assert.equal(await run('','12345',[{kind:'length',minimum:5}]),'12345');
  await assert.rejects(run('1,500','15.5',[digits]),/invalid characters/);
  await assert.rejects(run('1,500 pcs','1500000',[{kind:'length',maximum:5}]),/maximum number/);
  assert.equal(await run('1,500','1500',[{kind:'filter',mode:'digits',nativeValidation:{filter:true}}]),'1500');
  assert.equal(await run('1,500','1500',[{kind:'length',maximum:5}]),'1,500');
  assert.equal(await run('1,251','1250.5',[{kind:'offset',amount:1}]),'1,251.5');
  assert.equal(await run('-','0',[{kind:'offset',amount:1}]),'1');
  assert.equal(await run('1,500','1500',[{kind:'range',minimum:'1000',maximum:'2000'}]),'1,500');
  await assert.rejects(run('2','1500',[{kind:'range',maximum:'1000'}]),/outside/);
  assert.equal(await run('1,500','1500',[{kind:'serialization',step:1}]),'1500');
  const counted=one('LOT-0009','9');first(counted.document,'t').transforms=[{id:'s',kind:'serialization',step:1}];
  assert.deepEqual((await print(counted,{serialization:{enabled:true,count:3}})).t,['LOT-0009','LOT-0010','LOT-0011']);
  const amount=label({qty:[['1,500','1500']],add:[['1,000.5','1000.5']]},[{id:'t',text:'{{qty}}'}]);first(amount.document,'t').transforms=[{id:'o',kind:'offset',offsetSource:'database',source:'add'}];
  assert.deepEqual((await print(amount)).t,['2,500.5']);
  Object.assign(first(amount.document,'t').transforms[0],{offsetSource:'named'});assert.deepEqual((await print(amount)).t,['2,500.5']);
});

test('the bounds of a Time are read in the zone of its data type',()=>{
  const document={elements:[{id:'t',type:'text',dataSourceRefs:['s']}],sourceDefinitions:{s:{id:'s',kind:'embedded',config:{value:'08:30'},dataType:{kind:'time',pattern:'HH:mm',timeZone:'America/New_York'},transforms:[{id:'r',kind:'range',minimum:'08:00',maximum:'09:00'}]}}};
  assert.equal(Resolver.evaluateDocument(document).objects.t?.text,'08:30');
});

test('a VBScript gets the values of version 0.2046',{skip:process.platform!=='win32'},async()=>{
  const made=label({qty:[['1,500','1500']],disc:[['15%','0.15']]},[{id:'t',text:'{{qty}}'},{id:'s',text:'x'}]);
  first(made.document,'t').transforms=[{id:'v',kind:'vbscript',code:'Value = CStr(Value * 2) & "/" & Field("disc") & "/" & NamedSubString("disc") & "/" & qlFields.Count'}];
  Object.assign(first(made.document,'s'),{kind:'vbscript',config:{code:'Value = CDbl(Field("qty")) + 1'}});
  assert.deepEqual(await print(made),{t:['3000/0.15/0.15/2'],s:['1501']});
});

test('the path of a file is looked for as in version 0.2046, then as it is seen',async()=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-forms-'));
  try{
    fs.writeFileSync(path.join(directory,'1.txt'),'stored');fs.writeFileSync(path.join(directory,'00002.txt'),'seen');
    const made=label({code:[['00001','1'],['00002','2'],['00003','3']]},[{id:'t',text:'x'}]);Object.assign(first(made.document,'t'),{kind:'file',config:{path:directory.replaceAll('\\','/')+'/{{code}}.txt'}});
    assert.deepEqual((await print({document:made.document,records:made.records.slice(0,2)})).t,['stored','seen']);
    assert.match(await refused(print({document:made.document,records:made.records.slice(2)})),/ENOENT.*[\\/]3\.txt/);
    Object.assign(first(made.document,'t').config,{pathMode:'database',pathSource:'code',defaultPath:directory});fs.writeFileSync(path.join(directory,'00001'),'file');
    assert.deepEqual((await print({document:made.document,records:made.records.slice(0,1)})).t,['file']);
  }finally{fs.rmSync(directory,{recursive:true,force:true});}
});

test('an object with numeric data accepts a cell whose stored value is a number',async()=>{
  for(const migrate of [true,false]){
    const made=label({v:[['25 kg','25'],['1,500','1500'],['-','0'],['','0']]},[{id:'t',text:'{{v}}',data_type:'number'}],{migrate});
    assert.deepEqual((await print(made)).t,['25 kg','1,500','-','']);
    assert.match(await refused(print(label({v:[['25 kg',null]]},[{id:'t',text:'{{v}}',data_type:'number'}],{migrate}))),/must be numeric/);
  }
});

test('records out of order, copies and the values of a serial field keep their own forms',async()=>{
  const cells={v:[['1,500','1500'],['00001','1'],['250',null]]},objects=[{id:'t',text:'{{v}}'},{id:'b',type:'barcode128',text:'{{v}}'}];
  for(const migrate of [true,false]){
    const made=label(cells,objects,{migrate}),[a,b,c]=made.records,before=JSON.stringify(made.records);
    assert.deepEqual(await print({...made,records:[c,b,a]},{copies:2}),{t:['250','250','00001','00001','1,500','1,500'],b:['250','250','00001','00001','1500','1500']});
    assert.deepEqual(await print({...made,records:[a]},{serialization:{enabled:true,field:'v',start:'7',step:'1',count:2}}),{t:['7','8'],b:['7','8']});
    assert.deepEqual(await print({...made,records:[a]},{multiField:'v',multiItems:[{value:'x',qty:1}]}),{t:['x'],b:['x']});
    assert.deepEqual(await print({...made,records:[c]},{data:{v:'1,500',[KEY]:{v:'1500'}}}),{t:['250'],b:['250']},'the forms of the entered values do not reach a record');
    assert.equal(JSON.stringify(made.records),before);
  }
});

test('the first and the second preparation of a job, and a reprint from the history, give the same data',async()=>{
  const made=label({v:[['1,500','1500'],['LOT-0012','12']]},[{id:'t',text:'{{v}}'},{id:'b',type:'image',width_mm:30,height_mm:10,barcode_spec:{bcid:'interleaved2of5',text:'{{v}}'}}]);
  const payload=JSON.parse(JSON.stringify({template:printTemplate(made.document,true),rows:made.records,now:1,connection:{type:'ip',ip:'127.0.0.1'}}));
  const job=structuredClone(await preparePrintJobAsync(payload)),picture={type:'image',x_mm:0,y_mm:0,width_mm:80,height_mm:50,bitmap_width:8,bitmap_height:1,bitmap_hex:'FF'};
  const again=await preparePrintJobAsync({...payload,recordTemplates:job.dataList.map(data=>({data,template:{...job.template,elements:[picture]}}))});
  assert.equal(again.count,2);assert.deepEqual(JSON.parse(JSON.stringify(again.dataList)),JSON.parse(JSON.stringify(job.dataList)));
  assert.deepEqual(job.dataList.map(data=>ObjectData.resolve(made.document.elements[1],data)),['1500','12']);
});

test('a text that shows a barcode shows its data, and a barcode that reads a text gets the digits',async()=>{
  const made=label({v:[['1,500','1500']]},[{id:'t',text:'{{v}}'},{id:'b',type:'barcode128',text:'{{v}}'},{id:'ofB',text:'x'},{id:'ofT',type:'barcode128',text:'x'}]);
  Object.assign(first(made.document,'ofB'),{kind:'object',config:{objectId:'b'}});Object.assign(first(made.document,'ofT'),{kind:'object',config:{objectId:'t'}});
  assert.deepEqual(await print(made),{t:['1,500'],b:['1500'],ofB:['1500'],ofT:['1500']});
});

test('the design shows the same as the job, without records in the input',async()=>{
  for(const migrate of [true,false]){
    const {document}=label({v:[['1,500','1500'],['00001','1']]},[{id:'t',text:'{{v}}'},{id:'b',type:'barcode128',text:'{{v}}'},{id:'k',text:'{{v}}'}],{migrate});
    if(migrate)Object.assign(first(document,'k'),{kind:'database',config:{field:'v'}});
    for(const [recordIndex,want]of [[0,['1,500','1500','1,500']],[1,['00001','00001','00001']]]){const data=Engine.resolve(document,{}, {recordIndex,index:recordIndex});assert.deepEqual(document.elements.map(e=>ObjectData.resolve(e,data)),want);}
  }
});

test('the prepared inputs of the design belong to the stored value of the record',async()=>{
  const Preview=require('../gui/source-preview');let calls=0;const preview=Preview.create({collectInputs:async()=>{calls++;return {};}});
  const made=stored=>label({v:[['2',stored]]},[{id:'b',type:'qrcode',text:'{{v}}'}]).document,document=made('1.5');
  preview.resolve(document,{},{recordIndex:0});preview.resolve(document,{},{recordIndex:0});const changed=structuredClone(document);changed.database_connections[0].stored.v=['1.7'];changed.database_connection.stored.v=['1.7'];
  preview.resolve(changed,{},{recordIndex:0});await new Promise(setImmediate);assert.equal(calls,2);
});

test('without a second form every source is evaluated once and nothing is added',()=>{
  const {document,records}=label({qty:[['1500'],['250']]},[{id:'t',text:'{{qty}}'},{id:'b',type:'barcode128',text:'{{qty}}'}]);let count=0;
  const Types=require('../gui/source-types'),original=Types.parseAndFormat;Types.parseAndFormat=(...args)=>{count++;return original(...args);};
  try{const data=Engine.resolve(document,records[0],{mode:'print',index:0});assert.deepEqual(Object.keys(data).sort(),['$qlabel.sources','qty']);assert.deepEqual(data['$qlabel.sources'].objects.b,{kind:'text',value:'1500',text:'1500',sourceText:'1500'});}finally{Types.parseAndFormat=original;}
  const names=Object.values(document.sourceDefinitions).filter(s=>s.name).length,shared=new Set(document.elements.flatMap(e=>e.dataSourceRefs)).size;
  assert.ok(count<=names+document.elements.length+shared,count+' evaluations');
});

test('entries that do not fit their table are ignored',()=>{
  for(const change of [c=>{c.stored={v:['1500']};},c=>{c.stored={v:[1500,null]};},c=>{c.stored={other:['1','2']};},c=>{c.stored=7;}]){
    const {document}=label({v:[['1,500'],['250']]},[{id:'t',text:'{{v}}'},{id:'b',type:'barcode128',text:'{{v}}'}]);
    for(const c of [document.database_connection,...document.database_connections])change(c);const c={};change(c);document.data_sources.v.stored=c.stored?.v;
    const data=Engine.resolve(document,{},{recordIndex:0,index:0});assert.deepEqual(document.elements.map(e=>ObjectData.resolve(e,data)),['1,500','1,500']);
  }
});

// The Print dialog runs in the window; its functions are taken out of the file.
function dialog(names,context){
  const source=fs.readFileSync(require.resolve('../gui/print-dialog'),'utf8'),vm=require('node:vm');
  const code=names.map(name=>{const start=source.indexOf('  function '+name+'(');assert.ok(start>=0,name);const end=name==='rowsSelected'?'\n  function printPreviewElements':'\n';return source.slice(start,source.indexOf(end,start));}).join('\n');
  vm.createContext(context);vm.runInContext(code,context);return context;
}
test('the Print dialog hands the stored forms on under the names of its fields',()=>{
  const inputs={UseRecords:{checked:true},Range:{value:'3,1-2'}},w=dialog(['rowsSelected'],{q:id=>inputs[id],mappings:{qty:'QTY',name:'NAME'},csvRows:[{QTY:'1,500',NAME:'a',[KEY]:{QTY:'1500',OTHER:'1'}},{QTY:'250',NAME:'b'},{QTY:'-',NAME:'c',[KEY]:{QTY:'0'}}]});
  assert.deepEqual(JSON.parse(JSON.stringify(w.rowsSelected())),[{qty:'-',name:'c',[KEY]:{qty:'0'}},{qty:'1,500',name:'a',[KEY]:{qty:'1500'}},{qty:'250',name:'b'}]);
});
test('a value of the Print dialog keeps its stored form as long as nobody changes it',()=>{
  const {JSDOM}=require('jsdom'),{document}=new JSDOM('<div id="Data"></div><select id="SerialField"></select>').window,made=label({v:[['1,500','1500']],w:[['5.00','5']]},[{id:'t',text:'{{v}}{{w}}'}]);
  const w=dialog(['dataInputs'],{document,q:id=>document.getElementById(id),window:{DataSourceEngine:Engine},source:made.document,fields:['v','w'],entered:{}});w.dataInputs();
  const file=fs.readFileSync(require.resolve('../gui/print-dialog'),'utf8'),start=file.indexOf("if(q('DataEntry').checked)for(const input"),collect=file.slice(start,file.indexOf('\n',start));
  const [first,second]=document.querySelectorAll('[data-print-field]');assert.equal(first.value,'1,500');second.value='7.00';
  const data=require('node:vm').runInContext('(()=>{const data={};const q=id=>id==="DataEntry"?{checked:true}:document.getElementById(id);'+collect+'return data;})()',w);
  assert.deepEqual(JSON.parse(JSON.stringify(data)),{v:'1,500',w:'7.00',[KEY]:{v:'1500'}});
  assert.match(file,/delete editing\.values\['\$qlabel\.stored'\]/,'the second forms are not saved with the values of the label');
});

const itf=(id,field)=>({id,type:'image',width_mm:30,height_mm:10,barcode_spec:{bcid:'interleaved2of5',text:'{{'+field+'}}'}});
const count=(document,ids,more)=>{for(const id of ids){const source=first(document,id);source.transforms=[{id:'s',kind:'serialization',step:1,...more}];}},three={serialization:{enabled:true,count:3}};
test('serial numbers count the stored number and keep what is seen around it',async()=>{
  const cases=[['L1-0001','1',['L1-0001','L1-0002','L1-0003']],['69/0069','69',['69/0069','69/0070','69/0071']],['LOT-0009','9',['LOT-0009','LOT-0010','LOT-0011']],['00009','9',['00009','00010','00011']],['25 kg','25',['25 kg','26 kg','27 kg']],['998 kg','998',['998 kg','999 kg','1000 kg']],
    ['1,999 kg','1999',['1,999 kg','2,000 kg','2,001 kg']],['1.999 kg','1999',['1.999 kg','2.000 kg','2.001 kg']],['1,500','1500',['1500','1501','1502']],['-25 kg','-25',['-25 kg','-26 kg','-27 kg']],
    // The digits at the end are not the stored number, so the stored number is counted, as before.
    ['0012/69','12',['12','13','14']],['25 m2','25',['25','26','27']],['1,251','1250.5',['1250.5','1250.6','1250.7']],['1.500','1.5',['1.5','1.6','1.7']],['(9 kg)','-9',['-9','-10','-11']],['2 m2','2',['2','3','4']],['25 pcs / 12','25',['25','26','27']],['TRUE 7','7',['TRUE 7','TRUE 8','TRUE 9']]];
  for(const [text,stored,want] of cases){const made=label({v:[[text,stored]]},[{id:'t',text:'{{v}}'},{id:'q',type:'qrcode',text:'{{v}}'}]);count(made.document,['t','q']);assert.deepEqual(await print(made,three),{t:want,q:want},text);}
  const letters=one('LOT-0009','9');count(letters.document,['t'],{method:'alphanumeric'});assert.deepEqual((await print(letters,three)).t,['LOT-0009','LOT-000A','LOT-000B'],'the method counts the stored number, not the word');
  const negative=one('-1 kg','-1');count(negative.document,['t'],{method:'numeric'});assert.deepEqual((await print(negative,three)).t,['-1 kg','0 kg','1 kg']);
  const unit=one('25 KG','25');count(unit.document,['t']);assert.deepEqual((await print(unit,three)).t,['25 KG','26 KG','27 KG']);
  const xls=one('0012/69','12',{asShown:true});count(xls.document,['t']);assert.deepEqual((await print(xls,three)).t,['0012/69','0012/70','0012/71'],'an .xls file always counted what is seen');
  const time=one('08:30','1899-12-30 08:30:00');count(time.document,['t']);assert.deepEqual((await print(time,three)).t,['1899-12-30 08:30:00','1899-12-30 08:30:01','1899-12-30 08:30:02']);
  const fixed=one('LOT-0009','9');count(fixed.document,['t'],{start:'100'});assert.deepEqual((await print(fixed,three)).t,['100','101','102']);
});
test('a barcode or a step that refuses the seen text gets the stored number, counted',async()=>{
  const made=label({v:[['25 ชิ้น','25']],lot:[['LOT-0009','9']]},[{id:'c',type:'barcode128',text:'{{v}}'},itf('i','lot')]);count(made.document,['c','i']);
  assert.deepEqual(await print(made,three),{c:['25','26','27'],i:['9','10','11']});
  for(const step of [{kind:'filter',mode:'digits',removeInvalid:false},{kind:'length',maximum:4}]){const other=one('LOT-0009','9');count(other.document,['t']);first(other.document,'t').transforms.push(step);assert.deepEqual((await print(other,three)).t,['9','10','11'],step.kind);}
  const more=one('LOT-0009','9');count(more.document,['t']);first(more.document,'t').transforms.push({kind:'offset',amount:1});assert.deepEqual((await print(more,three)).t,['10','11','12']);
});
test('the counter that is kept between two jobs is the one of version 0.2046',async()=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-serial-'));
  try{
    const made=one('LOT-0009','9');count(made.document,['t']);made.document.sourceDocumentId='doc';const id=made.document.elements[0].dataSourceRefs[0],file=path.join(directory,'ledger.json');
    fs.writeFileSync(file,JSON.stringify({version:1,jobs:{},documents:{doc:{[id]:{next:12,position:0,interval:1,start:'9',lastJob:'old'}}}}));
    const serialStore=require('../lib/source-serialization').createStore(file),run=async jobId=>{const job=await preparePrintJobAsync({template:printTemplate(made.document,true),rows:made.records,data:{},connection:{type:'ip',ip:'127.0.0.1'},serialization:{enabled:true,count:2}},{},{serialStore,reserve:true,jobId});return job.dataList.map(data=>ObjectData.resolve(made.document.elements[0],data,true));};
    assert.deepEqual(await run('a'),['LOT-0012','LOT-0013']);assert.deepEqual(await run('b'),['LOT-0014','LOT-0015']);
    assert.equal(JSON.parse(fs.readFileSync(file,'utf8')).documents.doc[id].next,16);
    const prior=JSON.parse(fs.readFileSync(file,'utf8'));
    Object.assign(prior.documents.doc[id],{start:' 9 ',next:' 16 '});
    fs.writeFileSync(file,JSON.stringify(prior));
    assert.deepEqual(await run('padding'),['LOT-0016','LOT-0017']);
  }finally{fs.rmSync(directory,{recursive:true,force:true});}
});

test('a rule reads a typed 1,000 or 15% as a number only for a cell with a stored form',async()=>{
  const run=async(cells,more)=>{const made=label({v:cells},[{id:'t',text:'BIG'}]);first(made.document,'t').transforms=[{id:'r',kind:'suppression',source:'v',...more}];return (await print(made)).t.map(text=>text==='');};
  const plain=[['99'],['250'],['1500']],forms=[['99.00','99'],['250.00','250'],['1,500','1500']];
  for(const more of [{mode:'expression',expression:'[v] < "1,000"'},{mode:'condition',operator:'less',value:'1,000'}]){assert.deepEqual(await run(plain,more),[false,false,false]);assert.deepEqual(await run(forms,more),[true,true,false]);}
  assert.deepEqual(await run([['1.5']],{mode:'expression',expression:'[v] = "1 1/2"'}),[false]);assert.deepEqual(await run([['0.15']],{mode:'condition',operator:'equals',value:'15%'}),[false]);
  assert.deepEqual(await run([['1500']],{mode:'condition',operator:'less',value:'2000'}),[true]);
  const {compare}=require('../gui/print-condition');assert.throws(()=>compare('250','less','1,000'),/require numbers/);assert.equal(compare({text:'250.00',forms:{was:'250',also:'250.00'}},'less','1,000'),true);
});
test('a rule on a time takes midnight as a time',async()=>{
  const made=label({at:[['00:00','1899-12-30'],['08:30','1899-12-30 08:30:00'],['13:45','1899-12-30 13:45:00']]},[{id:'t',text:'BIG'}]);
  first(made.document,'t').transforms=[{id:'r',kind:'suppression',mode:'condition',operator:'less',source:'at',value:'12:00'}];assert.deepEqual((await print(made)).t,['','','BIG']);
});

test('Save in the Print dialog leaves a value of the database that nobody changed to the record',async()=>{
  const printFields=require('../lib/database/connections').printFields,made=label({price:[['1,251','1250.5']],qty:[['5.00','5']]},[{id:'t',text:'{{price}}{{qty}}{{note}}'}]);
  const w=dialog(['savedValues'],{window:{DatabaseImport:{connections:{printFields}}},source:made.document,entered:{price:{text:'1,251',stored:'1250.5'},qty:{text:'5.00',stored:'5'},note:{text:'a'}}});
  const saved=JSON.parse(JSON.stringify(w.savedValues({price:'1,251',other:'x'},{price:'1,251',qty:'7',note:'a',[KEY]:{price:'1250.5'}})));
  assert.deepEqual(saved,{other:'x',qty:'7',note:'a',[KEY]:{price:'1250.5'}});
  // A later print without records reads the record again.
  const one=label({price:[['1,251','1250.5']]},[{id:'t',text:'{{price}}'}]);Object.assign(first(one.document,'t'),{kind:'database',config:{field:'price'},dataType:{kind:'number',decimals:2}});
  const again=async values=>{const job=await preparePrintJobAsync({template:{...one.document,values},data:{...values},connection:{type:'ip',ip:'127.0.0.1'}});return ObjectData.resolve(one.document.elements[0],job.dataList[0],true);};
  assert.equal(await again({}),'1,250.50');assert.equal(await again({price:'7'}),'7.00','a value that somebody typed');
});
