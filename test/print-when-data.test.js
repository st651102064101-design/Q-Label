'use strict';
// Print when with a named source or an expression, through the evaluation that a real print uses. The other tests of the rules hand the values over themselves.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const Resolver=require('../gui/source-resolver'),Engine=require('../gui/data-source-engine'),Preview=require('../gui/source-preview'),Values=require('../gui/object-property-values');
const {preparePrintJob,preparePrintJobAsync}=require('../lib/print-job'),{collectInputs}=require('../lib/source-adapters');
const KEY='$qlabel.stored',field=name=>({kind:'database',config:{field:name}}),is=(sourceId,value,operator='equals')=>({mode:'source',sourceId,operator,value});
const predicate=(sourceId,value,operator='equals')=>({type:'predicate',sourceId,operator,value}),rule=expression=>({mode:'expression',expression});
// sources: {id:{kind,config,...}}; elements: the text of an object, or its own settings. The name of a source is its id with a capital.
function label(sources,elements,extra={}){
  const sourceDefinitions=Object.fromEntries(Object.entries(sources).map(([id,source])=>[id,{id,name:id[0].toUpperCase()+id.slice(1),dataType:{kind:'text'},transforms:[],...source}]));
  const list=elements.map((element,index)=>{const id='e'+index,own='own-'+index;if(!element.dataSourceRefs)sourceDefinitions[own]={id:own,name:'',kind:'embedded',config:{value:element.text},dataType:{kind:'text'},transforms:[]};return {id,type:'text',x_mm:2,y_mm:2+index*8,height_mm:3,width_mm:2,dataSourceRefs:[own],...element};});
  return {name:'x',width_mm:70,height_mm:50,dpi:203,dataSourceSchemaVersion:1,sourceDocumentId:'print-when-test',sourceDefinitions,data_sources:{},elements:list,...extra};
}
const print=(template,rows,payload={},options={})=>preparePrintJobAsync({template,rows,data:{},connection:{type:'ip',ip:'127.0.0.1'},performance:{variableData:false},...payload},{},options);
const pages=job=>job.zpl.toString().split('^XZ').filter(page=>page.includes('^XA'));
const shown=(job,text)=>pages(job).map(page=>page.includes(text));
const refused=promise=>promise.then(()=>null,error=>error.message);
const rows=[{code:'0001'},{code:'0002'},{code:''}];

test('a text with Print when prints only for the records that match',async()=>{
  const job=await print(label({code:field('code')},[{text:'ONLY',print_when:is('code','0001')},{text:'EVERY'}]),rows);
  assert.deepEqual(shown(job,'ONLY'),[true,false,false]);assert.deepEqual(shown(job,'EVERY'),[true,true,true]);
  assert.deepEqual(job.previewIndexes.map(index=>job.previewTemplates[index].elements[0].enabled!==false),[true,false,false]);
});

test('an expression gets all its sources, also in groups and behind Not',async()=>{
  const both=rule({type:'group',operator:'and',children:[predicate('code','0002','not-equals'),{type:'not',child:{type:'group',operator:'or',children:[predicate('size','L'),predicate('fixed','no')]}}]});
  const job=await print(label({code:field('code'),size:field('size'),fixed:{kind:'embedded',config:{value:'yes'}}},[{text:'ONLY',print_when:both}]),[{code:'0001',size:'S'},{code:'0001',size:'L'},{code:'0002',size:'S'}]);
  assert.deepEqual(shown(job,'ONLY'),[true,false,false]);
});

test('every kind of source works that only a condition uses',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-when-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  fs.writeFileSync(path.join(dir,'0001.txt'),'yes');fs.writeFileSync(path.join(dir,'0002.txt'),'no');
  const kinds={
    file:[{code:field('code'),x:{kind:'file',config:{pathMode:'named',pathSource:'Code',defaultPath:dir}}},'yes'],
    entry:[{x:{name:'code',kind:'legacy',config:{legacyName:'code',source:{type:'entry',value:'9'}}}},'0001.txt'],
    named:[{code:field('code'),x:{kind:'named',config:{definitionId:'code'}}},'0001.txt'],
    serial:[{x:{kind:'legacy',config:{legacyName:'n',source:{type:'serial',start:5,step:1,digits:3}}}},'005'],
    counter:[{x:{kind:'embedded',config:{value:'A07'},transforms:[{id:'s',kind:'serialization',method:'alphanumeric',step:1}]}},'A07'],
    script:[{code:field('code'),x:{kind:'vbscript',config:{code:'Value = Left(NamedSubString("Code"), 4)',timeoutMs:30000}}},'0001'],
    date:[{x:{kind:'clock',config:{},dataType:{kind:'date',pattern:'yyyy'}}},String(new Date().getFullYear()),[true,true]]};
  for(const [kind,[sources,value,want=[true,false]]]of Object.entries(kinds)){
    const job=await print(label(sources,[{text:'ONLY',print_when:is('x',value)}]),[{code:'0001.txt'},{code:'0002.txt'}]);assert.deepEqual(shown(job,'ONLY'),want,kind);
  }
});

test('a serial number that only a condition uses counts the labels and is remembered',async()=>{
  const template=label({n:{kind:'legacy',config:{legacyName:'n',source:{type:'serial',start:1,step:1}}}},[{text:'ONLY',print_when:is('n','2')}]);
  const reserved=[],serialStore={peekState:async(_id,configs)=>({values:Object.fromEntries(configs.map(c=>[c.id,c.start])),positions:{}}),reserve:async(_id,jobId,configs)=>{reserved.push(...configs.map(c=>[c.id,c.count]));return {status:'reserved',jobId,values:Object.fromEntries(configs.map(c=>[c.id,c.start])),positions:Object.fromEntries(configs.map(c=>[c.id,undefined]))};},markFailed:async()=>{}};
  const job=await print(template,null,{serialization:{enabled:true,count:3}},{serialStore,reserve:true});
  assert.deepEqual(shown(job,'ONLY'),[false,true,false]);assert.deepEqual(reserved,[['n',3]]);
});

test('only the sources of conditions are added to the data of a record',()=>{
  const document=label({code:field('code'),other:{kind:'embedded',config:{value:'x'}}},[{text:'ONLY',print_when:is('code','0001')},{text:'EVERY'}]),evaluated=Resolver.evaluateDocument(document,{mode:'print',inputs:{code:'0001'}});
  assert.deepEqual({...evaluated.definitions},{code:{text:'0001'}});
  for(const element of document.elements)delete element.print_when;assert.deepEqual({...Resolver.evaluateDocument(document,{mode:'print',inputs:{code:'0001'}}).definitions},{});
});

test('both forms of an Excel cell reach the condition',async()=>{
  const records=[{qty:'1,500',[KEY]:{qty:'1500'}},{qty:'250'},{qty:'1,000',[KEY]:{qty:'1000'}}],decide=async(operator,value)=>shown(await print(label({qty:field('qty')},[{text:'ONLY',print_when:is('qty',value,operator)}]),records),'ONLY');
  assert.deepEqual(await decide('greater','1000'),[true,false,false]);assert.deepEqual(await decide('equals','1500'),[true,false,false]);assert.deepEqual(await decide('equals','1,000'),[false,false,true]);
});

test('a condition that cannot be decided stops the print and names its source',async()=>{
  const broken={code:field('code'),gone:{kind:'file',config:{path:'C:\\qlabel-no-such-file.txt'}}},object={text:'ONLY',print_when:is('gone','x')};
  assert.match(await refused(print(label(broken,[object]),rows)),/Print when.*Gone.*no such file/i);
  assert.match(await refused(print(label({code:field('missing')},[{text:'ONLY',print_when:is('code','x')}]),rows)),/Print when.*Code.*unavailable/i);
  assert.match(await refused(print(label({},[{text:'ONLY',print_when:is('deleted','x')}]),rows)),/Missing named source for Print when: deleted/);
  // An object that is switched off, or was printed before, asks for nothing.
  for(const off of [{enabled:false},{preprinted:true}])for(const print_when of [object.print_when,is('deleted','x')])assert.deepEqual(shown(await print(label(broken,[{...object,print_when,...off},{text:'EVERY'}]),[rows[0]]),'EVERY'),[true]);
  assert.deepEqual(shown(await print(label(broken,[object,{text:'EVERY'}]),[rows[0]],{enabledIndices:[1]}),'EVERY'),[true]);
  assert.deepEqual(shown(await print(label({},[{type:'qrcode',text:'1',print_when:is('deleted','x'),enabled:false},{text:'EVERY'}]),[rows[0]]),'EVERY'),[true]);
});

const catalog={type:'image',width_mm:30,height_mm:10,bitmap_width:8,bitmap_height:1,bitmap_hex:'AA',label:'Box',text:undefined,dataSourceRefs:['ean'],barcode_spec:{bcid:'ean13',text:'8851234567898'}};
test('a barcode that is hidden for a record does not stop the job with its data',async()=>{
  const records=[{code:'0001',ean:'8851234567898',gtin:'08851234567898'},{code:'0002',gtin:'12',ean:'not a number'},{code:'',ean:'',gtin:''}],sources={code:field('code'),ean:field('ean')};
  const kinds={catalog,ean13:{type:'ean13',bar_height_mm:10,dataSourceRefs:['ean']},gs1:{type:'barcode128',bar_height_mm:10,dataSourceRefs:['gtin'],gs1:{symbology:'gs1-128'}},datamatrix:{type:'datamatrix',data_type:'number',dataSourceRefs:['ean']},qrcode:{type:'qrcode',data_type:'number',dataSourceRefs:['ean']}};
  for(const [kind,element]of Object.entries(kinds)){
    const all={...sources,...(kind==='gs1'?{gtin:{...field('gtin'),gs1AI:'01'}}:{})};
    const job=await print(label(all,[{...element,print_when:is('code','0001')},{text:'EVERY'}]),records);assert.deepEqual(shown(job,'EVERY'),[true,true,true],kind);
    const drawn=pages(job).map(page=>/\^GF|\^B[A-Z0-9]|\^BQ/.test(page));assert.deepEqual(drawn,[true,false,false],kind);
    assert.ok(await refused(print(label(all,[element]),records)),kind+' that is printed still stops it');
  }
});

test('a hidden 2D code does not stop a label that is printed as one picture',async()=>{
  const border={kind:'rectangle',margins:{top:0,left:0,bottom:0,right:0},corner:'rectangular',sides:'all',line:{widthMm:1,color:'#000000',opacity:1,compound:'single'},fill:'none'};
  for(const type of ['qrcode','datamatrix']){
    const job=await print(label({code:field('code'),ean:field('ean')},[{type,data_type:'number',dataSourceRefs:['ean'],print_when:is('code','0001')},{type:'image',width_mm:10,height_mm:5,x_mm:40,bitmap_width:1,bitmap_height:1,bitmap_hex:'00',border}]),[{code:'0001',ean:'123'},{code:'0002',ean:'x'}]);
    assert.equal(pages(job).length,2);assert.notEqual(pages(job)[0],pages(job)[1],type);
  }
});

test('records that differ only in the condition have pages and pictures of their own',async()=>{
  // The value of the condition is not in the record itself: a counter gives it.
  const template=label({n:{kind:'legacy',config:{legacyName:'n',source:{type:'serial',start:1,step:1}}}},[{text:'ONLY',print_when:is('n','1')}]);
  const job=await print(template,[{},{}],{performance:{variableData:true}});
  assert.equal(new Set(job.previewIndexes).size,2);assert.deepEqual(shown(job,'ONLY'),[true,false]);
  const image=hex=>({...template,elements:[{type:'image',x_mm:0,y_mm:0,width_mm:70,height_mm:50,bitmap_width:8,bitmap_height:1,bitmap_hex:hex}]}),copy=structuredClone(job.dataList);
  const graphic=await print(template,[{},{}],{now:0,recordTemplates:[{data:copy[0],template:image('FF')},{data:copy[1],template:image('00')}]});
  assert.deepEqual(shown(graphic,'FFFF'),[true,false]);
});

test('all labels of a sheet hide the object',async()=>{
  const page={enabled:true,width_mm:140,height_mm:50,rows:1,columns:2,left_mm:0,right_mm:0,top_mm:0,bottom_mm:0,gap_x_mm:0,gap_y_mm:0};
  const job=await print(label({code:field('code')},[{text:'ONLY',print_when:is('code','0001')}],{page}),rows.slice(0,2));assert.deepEqual(pages(job).map(text=>text.split('ONLY').length-1),[2,0]);
});

// The drawing of the app, without a window. Texts are drawn one letter at a time in some layouts, so the objects are counted.
const runtime=()=>require('../lib/object-raster').getRuntime(),objects=svg=>[...svg.matchAll(/data-label-element="(\d+)"/g)].map(match=>Number(match[1]));
function fromSource(file,start,end,scope){const text=fs.readFileSync(path.join(__dirname,'../gui',file),'utf8'),at=text.indexOf(start),stop=text.indexOf(end,at);assert.ok(at>=0&&stop>at,start);return Function(...Object.keys(scope),text.slice(at,stop)+'\nreturn '+/function (\w+)/.exec(start)[1]+';')(...Object.values(scope));}
test('Print preview, PDF and Print via Driver leave out what is not printed',async()=>{
  const window=runtime(),buildPreviewPage=fromSource('print-dialog.js','async function buildPreviewPage','let previewRenderGeneration',{window,ensureQR:async()=>{},qrValuesOf:()=>[],dmValuesOf:()=>[],qrCache:{},graphicTemplate:async(template,_data,_methods,indices)=>({...template,elements:[{type:'image',x_mm:0,y_mm:0,width_mm:70,height_mm:50,bitmap_width:8,bitmap_height:1,bitmap_hex:'AA'},...indices.map(index=>({type:'text',text:'I'+index,x_mm:1,y_mm:1,height_mm:3,width_mm:2}))]})});
  const template=label({code:field('code')},[{text:'ONLY',print_when:is('code','0001')},{text:'EVERY'},{text:'OFF',enabled:false}]),job=await print(template,rows.slice(0,2),{enabledIndices:[0,1]}),size=(width,height)=>({width,height});
  const draw=async(index,extra)=>objects((await buildPreviewPage({...job,enabledIndices:[0,1],pageGraphics:new Map(),...extra},index,size)).svg);
  assert.deepEqual(await draw(0),[0,1]);assert.deepEqual(await draw(1),[1]);
  // As one picture: the objects beside it (RFID tags) are chosen by the same list.
  assert.deepEqual(await draw(0,{previewMethods:{text:'graphic'}}),[0,1]);assert.deepEqual(await draw(1,{previewMethods:{text:'graphic'}}),[0,1]);
  const drawnAs=[];await fromSource('print-dialog.js','async function buildPreviewPage','let previewRenderGeneration',{window,ensureQR:async()=>{},qrValuesOf:()=>[],dmValuesOf:()=>[],qrCache:{},graphicTemplate:async(template,_data,_methods,indices)=>{drawnAs.push(indices);return template;}})({...job,enabledIndices:[0,1],previewMethods:{text:'graphic'},pageGraphics:new Map()},1,size);assert.deepEqual(drawnAs,[[1]]);
});

test('the design view shows the object, the exported SVG only for a record that prints it',async()=>{
  const window=runtime(),template=label({code:field('code')},[{text:'ONLY',print_when:is('code','0001')},{text:'EVERY'}]),data=code=>Engine.resolve(template,{code},{design:true});
  assert.deepEqual(objects(window.LabelPreview.renderPreviewSVG(template,data('0002'),[0,1],{},{designSheet:true})),[0,1]);
  const {printedIndices}=Values;
  assert.deepEqual(printedIndices(template,data('0002'),[0,1]),[1]);assert.deepEqual(printedIndices(template,data('0001'),[0,1]),[0,1]);
});

test('a broken condition does not disturb the design view',async()=>{
  const template=label({gone:{kind:'file',config:{path:'C:\\qlabel-no-such-file.txt'}}},[{text:'ONLY',print_when:is('gone','x')}]),inputs=await collectInputs(template,{mode:'preview',inputs:{}}),data=Engine.resolve(template,{},{mode:'preview',...inputs}),evaluated=data['$qlabel.sources'];
  assert.equal(evaluated.objects.e0.text,'ONLY');assert.equal(evaluated.diagnostics.length,1);assert.equal(evaluated.diagnostics[0].objectId,undefined);assert.match(evaluated.diagnostics[0].message,/Print when.*Gone/);
  assert.deepEqual(objects(runtime().LabelPreview.renderPreviewSVG(template,data,[0],{},{designSheet:true})),[0]);
});

test('the design prepares its sources again when a condition asks for another one',async()=>{
  const asked=[],api=Preview.create({collectInputs:async template=>{asked.push(template.elements[0].print_when?.sourceId);return {};}}),template=label({a:{kind:'vbscript',config:{code:'Value = 1'}},b:{kind:'vbscript',config:{code:'Value = 2'}}},[{text:'ONLY'}]);
  api.resolve(template,{},{now:0});template.elements[0].print_when=is('a','1');api.resolve(template,{},{now:0});template.elements[0].print_when=is('b','1');api.resolve(template,{},{now:0});await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(asked,[undefined,'a','b']);
});

test('the Print dialog offers records and serial numbers when only a condition uses them',()=>{
  const ask=(template,name)=>{const window={DataSourceEngine:Engine,ObjectPropertyValues:Values};return fromSource('print-dialog.js','function '+name,'\n  ',{window,source:template}).call();};
  const texts=[{text:'ONLY',print_when:is('x','1')}],serial={kind:'legacy',config:{legacyName:'n',source:{type:'serial',start:1,step:1}}},off=[{...texts[0],enabled:false}];
  assert.equal(ask(label({x:field('code')},texts),'usesRecords'),true);assert.equal(ask(label({x:field('code')},off),'usesRecords'),false);
  assert.equal(ask(label({x:serial},texts),'hasSourceSerial'),true);assert.equal(ask(label({x:serial},off),'hasSourceSerial'),false);
});

test('a job without conditions keeps its data as it was',()=>{
  const template=label({code:field('code')},[{dataSourceRefs:['code']}]);assert.equal(Values.withConditionSources(template),template);
  const job=preparePrintJob({template,rows:[{code:'1'}],connection:{type:'ip',ip:'127.0.0.1'}});assert.deepEqual({...job.dataList[0]['$qlabel.sources'].definitions},{});
});

// A source needs a name before a condition can use it. printTemplate turns a field of the database into an entry for the records that are printed.
test('a database field or a data entry with a name of its own gets the value of each record',async()=>{
  const {printTemplate}=require('../lib/database-import'),records=[{code:'0001'},{code:'0002'}],connection={id:'c1',name:'c',type:'text',fields:{code:'code'},rows:records};
  const table={type:'table',column:'code',row:'auto',rows:records,connectionId:'c1'},legacy=source=>({id:'code',name:'My code',kind:'legacy',config:{legacyName:'code',source}});
  const template=label({code:legacy(table)},[{dataSourceRefs:['code']},{text:'ONLY',print_when:is('code','0001')}],{data_sources:{code:table},database_connections:[connection],database_connection:connection});
  const job=await print(printTemplate(template,true),records);assert.deepEqual(shown(job,'0002'),[false,true]);assert.deepEqual(shown(job,'ONLY'),[true,false]);
  // Another value under the new name belongs to something else. For a data entry a job may use either name, as before.
  assert.deepEqual(shown(await print(printTemplate(template,true),records,{data:{'My code':'0001'}}),'ONLY'),[true,false]);
  const entry={type:'entry',value:'9'},typed=label({code:legacy(entry)},[{dataSourceRefs:['code']}],{data_sources:{code:entry}});
  for(const [data,want]of [[{code:'A1'},'A1'],[{'My code':'B2'},'B2'],[{},'9']])assert.deepEqual(shown(await print(typed,null,{data}),'^FD'+want),[true],want);
});
test('Print when compares neighbouring SSCCs as exact integers',async()=>{
  const codes=['106141412345678907','106141412345678908','106141412345678909'];
  for(const [operator,expect] of [['less','100'],['greater','001'],['equals','010'],['greater-equal','011'],['less-equal','110']]){
    const job=await print(label({code:field('code')},[{text:'ONLY',print_when:is('code',codes[1],operator)},{text:'EVERY'}]),codes.map(code=>({code})));
    assert.equal(shown(job,'ONLY').map(Number).join(''),expect,operator);
  }
});
