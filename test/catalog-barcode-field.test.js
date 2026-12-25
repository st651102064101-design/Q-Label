'use strict';
// A barcode from "Choose a barcode" is a picture. When its data is a field ({{sscc}}) it has to be encoded again for every record,
// also on a label that was never changed in Object Properties, in a file made by an older version, and in the print server and the CLI.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const Model=require('../gui/source-model'),{encode}=require('../lib/barcode-catalog'),{preparePrintJobAsync}=require('../lib/print-job');
const spec=text=>({bcid:'code128',text,show_text:false}),VALUES=['106141412345678908','106141412345678915'];
const bitmap=({bitmap_width,bitmap_height,bitmap_hex})=>({bitmap_width,bitmap_height,bitmap_hex});
async function label(text){return {name:'field-in-barcode',width_mm:60,height_mm:30,dpi:203,elements:[{id:'b',type:'image',x_mm:2,y_mm:2,width_mm:50,height_mm:12,...bitmap(await encode(spec(text))),barcode_spec:spec(text)}]};}
const rows=VALUES.map(sscc=>({sscc}));
const pictures=zpl=>[...zpl.toString('ascii').matchAll(/\^GFA,[^^]*/g)].map(match=>match[0]);

test('a label with a field in a catalog barcode is converted in place, other labels stay as they are',async()=>{
  const document={...await label('{{sscc}}'),template_pages:[{design:{elements:[{id:'p2',type:'text',text:'page'}]}}]},element=document.elements[0],elements=document.elements;
  assert.equal(Model.needsSources(document),true);
  assert.equal(Model.adoptSources(document),true);
  assert.equal(document.dataSourceSchemaVersion,1);
  assert.equal(document.elements,elements,'the list the editor works with is kept');assert.equal(document.elements[0],element,'and so is the object it has selected');
  assert.equal(document.sourceDefinitions[element.dataSourceRefs[0]].name,'sscc');Model.validate(document);
  assert.equal(Model.adoptSources(document),false,'once is enough');
  const plain=await label('12345678'),before=structuredClone(plain);
  assert.equal(Model.adoptSources(plain),false);assert.deepEqual(plain,before);assert.equal(Model.needsSources(null),false);
});

test('the design view and Object Properties show the record for a field, not an empty or an older value that the label keeps',async()=>{
  // One object shows the field by its name, {{sscc}}; the barcode got it as Database Field in Object Properties.
  const {JSDOM}=require('jsdom'),{window:w}=new JSDOM('',{runScripts:'outside-only'}),source={category:'Database Fields',type:'table',rows,column:'sscc',row:'auto',connectionId:'c'};
  const document=Model.migrate({...await label('000000000000000000'),database_connection:{id:'c',fields:{sscc:'sscc'},rows},data_sources:{sscc:source,note:{type:'entry',value:''}}});document.elements.push({id:'t',type:'text',text:'{{sscc}} {{note}}'});Model.reconcileInPlace(document);
  const bound=document.elements[0].dataSourceRefs[0];document.sourceDefinitions[bound]={...document.sourceDefinitions[bound],kind:'database',config:{field:'sscc'}};
  Object.assign(w,{settings:{},databasePreviewRecord:0,DataSourceEngine:require('../gui/data-source-engine'),setEditorStatus:(...args)=>assert.fail(args.join(' '))});w.eval(functions('placeholderNames','sampleData'));
  for(const values of [{},{sscc:''},{sscc:VALUES[0]}])for(const [record,value] of VALUES.entries()){
    w.databasePreviewRecord=record;const data=w.sampleData({...document,values:{...values,note:'typed'}});assert.deepEqual([data['$qlabel.sources'].objects.b.text,data['$qlabel.sources'].objects.t.text],[value,value+' typed'],JSON.stringify([values,record]));
  }
});
test('a printed label encodes the value of each record',async()=>{
  const job=await preparePrintJobAsync({template:await label('{{sscc}}'),rows,connection:{type:'printer',printer:'T'}},{},{previewOnly:true});
  const objects=job.dataList.map(data=>data['$qlabel.sources'].objects.b);
  assert.deepEqual(objects.map(object=>object.text),VALUES);
  for(const [index,text] of VALUES.entries())assert.deepEqual(bitmap(objects[index].artwork),bitmap(await encode(spec(text))));
});

test('the print server and the CLI print the same bars as a barcode typed by hand',async()=>{
  const {printJob}=require('../lib/server'),send=async(template,job)=>{let bytes;await printJob(()=>template,{template:'t',connection:{type:'ip',ip:'127.0.0.1'},...job},{send:async data=>{bytes=data;}});return pictures(bytes);};
  const typed=[];for(const text of VALUES)typed.push(pictures(require('../lib/render').buildLabel(await label(text),[{}],{}))[0]);assert.ok(typed[0]&&typed[0]!==typed[1]);
  assert.deepEqual(await send(await label('{{sscc}}'),{rows}),typed,'server');
  const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'qlabel-barcode-field-'));try{
    const file=path.join(dir,'label.json'),records=path.join(dir,'rows.json');await fsp.writeFile(file,JSON.stringify(await label('{{sscc}}')));await fsp.writeFile(records,JSON.stringify(rows));
    const run=require('node:child_process').spawnSync(process.execPath,['cli.js','print','--template',file,'--data',records,'--dry-run'],{cwd:path.resolve(__dirname,'..'),encoding:'utf8',env:{...process.env,QLABEL_STATE_DIR:path.join(dir,'state')},timeout:20000,windowsHide:true});
    assert.equal(run.status,0,run.stderr);assert.deepEqual(pictures(run.stdout),typed,'CLI');
  }finally{await fsp.rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:40});}
});

// The editor functions are read from renderer.js, because the file needs the whole window.
const renderer=fs.readFileSync(require.resolve('../gui/renderer'),'utf8');
function functions(...names){return names.map(name=>{const start=renderer.indexOf('function '+name+'(');assert.ok(start>=0,name+' exists');const end=renderer.indexOf('\n}',start);const line=renderer.indexOf('\n',start);return renderer.slice(start,renderer.slice(start,line).trimEnd().endsWith('}')?line:end+2);}).join('\n');}
function editor(editing){
  const context={editing,nudgePanelTimer:null,window:{SourceModel:Model},document:{dispatchEvent(){}},Event:class{},queueMicrotask(){},current:null,factoryEdited:false,editorDirty:false,clearDocumentSaveHint(){},autoSavePolicy:{markDirty(){}},status:[],setEditorStatus(...args){context.status.push(args);}};
  vm.createContext(context);vm.runInContext(functions('adoptBarcodeFields','touchEditor','placeholderNames','canHoldField','putFieldIn'),context);return context;
}
test('typing a field into a catalog barcode connects it to the data source at once',async()=>{
  const context=editor(await label('{{sscc}}'));context.touchEditor();
  assert.equal(context.editing.dataSourceSchemaVersion,1);assert.equal(context.editorDirty,true);
  assert.deepEqual([...context.placeholderNames(context.editing)],['sscc'],'the field can be filled in like the fields of a text');
});
test('a label that cannot be converted stays open and says why',async()=>{
  const broken=await label('{{sscc}}');broken.elements.push({...broken.elements[0]});const context=editor(broken);
  context.touchEditor();assert.equal(context.editing.dataSourceSchemaVersion,undefined);assert.match(context.status[0].join(' '),/duplicate object ID/i);
});
test('a field can be dropped on text and on every kind of barcode',async()=>{
  const {editing,canHoldField,putFieldIn}=editor(await label('12345678')),barcode=editing.elements[0],text={type:'text',text:'x'},common={type:'qrcode',text:'x'};
  for(const element of [barcode,text,common]){assert.equal(canHoldField(element),true);putFieldIn(element,'{{sscc}}');}
  assert.equal(barcode.barcode_spec.text,'{{sscc}}');assert.equal(barcode.barcode_spec.bcid,'code128');assert.equal('text' in barcode,false);
  assert.equal(text.text,'{{sscc}}');assert.equal(common.text,'{{sscc}}');
  for(const element of [null,{type:'image'},{type:'box'},{type:'line'}])assert.equal(canHoldField(element),false);
});

// The real editor on the canvas: a click on the barcode opens an input, every key is stored at once, leaving the input finishes the text.
function canvas(editing){
  const {JSDOM}=require('jsdom'),dom=new JSDOM('<body></body>',{pretendToBeVisual:true}),w=dom.window,context=editor(editing),drawn=[];
  Object.assign(w,{SourceModel:Model,Barcode:require('../gui/barcode'),zebra:{barcodeEncode:async options=>{try{return {ok:true,...await encode(options)};}catch(error){return {ok:false,error:error.message};}}}});w.HTMLCanvasElement.prototype.getContext=()=>null;
  Object.assign(context,{window:w,document:w.document,Event:w.Event,structuredClone,requestAnimationFrame:w.requestAnimationFrame,rulerPointer:null,liveOverlay:()=>null,pushSnapshot(){},persistEditor(){},renderEditorElements(){},updateRulerPointerMarkers(){},
    drawEditorCanvas(){drawn.push(context.editing.elements.map(element=>names(context.editing,element)));},liveElementText:element=>element.barcode_spec?.text??element.text});
  vm.runInContext(functions('applyDataEditFieldStyle','setBarcodeEditorValue','focusBarcodeData'),context);
  const until=async done=>{for(const end=Date.now()+5000;!done();){if(Date.now()>end)throw Error('The canvas editor did not finish');await new Promise(resolve=>setTimeout(resolve,1));}},encoding={now:0},plain=w.zebra.barcodeEncode;
  w.zebra.barcodeEncode=async options=>{encoding.now++;try{return await plain(options);}finally{encoding.now--;}};
  return {context,drawn,close:()=>w.close(),async type(index,text,{paste=false,leave=null}={}){
    context.focusBarcodeData(index);const input=w.document.getElementById('canvasBarcodeEditor');
    // A list of texts is typed one after the other: the input is emptied before each of them.
    for(const part of [].concat(text))for(let n=paste?part.length:part===text?1:0;n<=part.length;n++){input.value=part.slice(0,n);input.dispatchEvent(new w.Event('input'));let calm=0;await until(()=>encoding.now?calm=0:++calm>4);}
    if(leave)input.dispatchEvent(new w.KeyboardEvent('keydown',{key:leave,cancelable:true}));else input.blur();await until(()=>!w.document.getElementById('canvasBarcodeEditor'));
  }};
}
const names=(document,element)=>(element.dataSourceRefs||[]).map(id=>{const {name,config}=document.sourceDefinitions[id];return name||'"'+config.value+'"';});
async function twoBarcodes(){const document=await label('12345678');document.elements.push({id:'c',type:'barcode128',x_mm:2,y_mm:20,text:'1'},{id:'t',type:'text',text:'T {{sscc}} {{size}}'});document.values={sscc:'10614141',size:'42'};return document;}

test('two fields typed into one barcode on the canvas belong to the barcode, not to the value of the first field',async()=>{
  const {context,drawn,type,close}=canvas(await twoBarcodes()),document=context.editing;
  try{
    await type(0,'{{sscc}}-{{size}}');
    assert.deepEqual({...document.values},{sscc:'10614141',size:'42'});assert.equal(document.elements[0].barcode_spec.text,'{{sscc}}-{{size}}');
    assert.deepEqual(names(document,document.elements[0]),['sscc','"-"','size']);assert.deepEqual(names(document,document.elements[2]),['"T "','sscc','" "','size']);
    assert.deepEqual(drawn.at(-1)[0],['sscc','"-"','size'],'the canvas is drawn after the fields are connected');
  }finally{close();}
});
test('a field typed into the next barcode on the canvas is connected too, whatever it held before',async()=>{
  const {context,type,close}=canvas(await twoBarcodes()),document=context.editing;
  try{
    await type(0,'{{sscc}}');await type(1,'{{size}}');assert.deepEqual(names(document,document.elements[1]),['size']);
    // A label of an earlier version that holds the braces as plain data: typing the same text again repairs it.
    const id=document.elements[1].dataSourceRefs[0];document.sourceDefinitions[id]={id,name:'',kind:'embedded',config:{value:'{{size}}'}};document.elements[1].sourceTextSnapshot='{{size}}';
    await type(1,'{{size}}',{paste:true});assert.deepEqual(names(document,document.elements[1]),['size']);assert.deepEqual({...document.values},{sscc:'10614141',size:'42'});
  }finally{close();}
});
test('a field typed over the value of another field replaces that field and leaves its value alone',async()=>{
  const document=await twoBarcodes();document.data_sources={lot:{type:'entry',value:'L1'},shift:{type:'constant',value:'A'}};document.values.lot='L1';document.elements[1].text='{{lot}}';document.elements.push({id:'d',type:'code39',text:'{{shift}}'});
  const {context,type,close}=canvas(Model.migrate(document)),live=context.editing;
  try{
    await type(0,'{{sscc}}');await type(0,'{{size}}');assert.deepEqual(names(live,live.elements[0]),['size']);
    await type(1,'{{size}}');await type(3,'{{size}}');assert.deepEqual([1,3].map(index=>names(live,live.elements[index])),[['size'],['size']]);
    assert.deepEqual({...live.values},{sscc:'10614141',size:'42',lot:'L1'});assert.equal(live.data_sources.lot.value,'L1');assert.equal(live.data_sources.shift.value,'A');
    await type(0,'77');assert.equal(live.values.size,'77','plain text still changes the value of the field that the barcode shows');Model.validate(live);
  }finally{close();}
});
// Barcodes that show a field, a constant, an entry field and plain data, of both kinds.
async function boundLabel(){
  const document=await label('{{lot}}'),field=['{{lot}}','{{shift}}','{{entry}}','12345678'];document.elements=[];
  for(const text of field)document.elements.push({...(await label(text)).elements[0],id:'c'+document.elements.length},{id:'b'+document.elements.length,type:'barcode128',x_mm:2,y_mm:20,text});
  document.elements.push({id:'t',type:'text',text:'T {{lot}} {{sscc}}'});document.values={lot:'LOT77',sscc:'10614141',entry:'E1'};document.data_sources={shift:{type:'constant',value:'A'},entry:{type:'entry',value:'E1'}};return document;
}
const plainData=document=>JSON.parse(JSON.stringify(document));
test('plain data typed after a field in the same barcode works as if the field had never been typed',async()=>{
  const converted=Model.migrate(await boundLabel()),older=await boundLabel();older.elements=older.elements.filter(element=>element.type!=='image'||element.barcode_spec.text==='12345678');
  const typed=async(start,index,text,options)=>{const {context,type,close}=canvas(structuredClone(start));try{await type(index,text,options);return plainData(context.editing);}finally{close();}};
  for(const start of [converted,older])for(let index=0;index<start.elements.length-1;index++){
    const direct=await typed(start,index,'X99123',{paste:true});assert.match(JSON.stringify(direct),/X99123/);
    for(const detour of [['{{sscc}}'],['{{sscc}}','{{lot}}'],['{{sscc}}-{{lot}}/']])assert.deepEqual(await typed(start,index,[...detour,'X99123'],{paste:true,leave:'Enter'}),direct,JSON.stringify([start===older?'older':'converted',start.elements[index].type,start.elements[index].barcode_spec?.text??start.elements[index].text,detour]));
  }
  const lot=await typed(converted,0,['{{sscc}}','X99123']);
  assert.equal(lot.elements[0].barcode_spec.text,'{{lot}}');assert.deepEqual(names(lot,lot.elements[0]),['lot']);assert.equal(lot.values.lot,'X99123');assert.equal(lot.values.sscc,'10614141');Model.validate(lot);
});
test('a field typed again after plain data, Escape and undo leave the values of the label alone',async()=>{
  const start=Model.migrate(await boundLabel());
  for(const index of [0,1]){
    const {context,type,close}=canvas(structuredClone(start)),undo=[];context.pushSnapshot=()=>undo.push(plainData(context.editing));
    try{
      await type(index,['{{sscc}}','X99123'],{leave:'Escape'});assert.deepEqual(plainData(context.editing),plainData(start),'Escape');undo.length=0;
      await type(index,['{{sscc}}','X99123','{{sscc}}']);const live=context.editing;assert.deepEqual(names(live,live.elements[index]),['sscc']);assert.deepEqual({...live.values},start.values);assert.equal(undo.length,1);assert.deepEqual(undo[0],plainData(start),'undo');
    }finally{close();}
  }
});
test('a source that was connected to the barcode while it was typed does not get the plain data',async()=>{
  const {context,type,close}=canvas(Model.migrate(await boundLabel())),live=context.editing;
  try{
    // Reading the editor panel while the input is open connects the fields that are complete.
    context.drawEditorCanvas=()=>{if(live.elements[0].barcode_spec.text==='{{sscc}}')Model.reconcileInPlace(live);};
    await type(0,['{{sscc}}','X99123']);assert.deepEqual(names(live,live.elements[0]),['lot']);assert.deepEqual({...live.values},{lot:'X99123',sscc:'10614141',entry:'E1'});
  }finally{close();}
});
test('a field can be typed on the canvas into barcodes that take digits only, wrong plain data is still refused',async()=>{
  const document=await label('4006381333931');document.elements[0].barcode_spec={bcid:'ean13',text:'4006381333931',show_text:false};document.elements.push({id:'e',type:'ean13',text:'400638133393'});document.values={ean:'4006381333931'};
  const {context,type,close}=canvas(document),live=context.editing,bars=live.elements[0].bitmap_hex;
  try{
    await type(0,'{{ean}}');await type(1,'{{ean}}');assert.deepEqual([0,1].map(index=>names(live,live.elements[index])),[['ean'],['ean']]);assert.equal(live.elements[0].bitmap_hex,bars,'the design keeps readable bars, not the bars of the braces');
    context.focusBarcodeData(1);const input=context.document.getElementById('canvasBarcodeEditor');input.value='40063';input.dispatchEvent(new context.Event('input'));await new Promise(resolve=>setTimeout(resolve,20));
    assert.equal(input.getAttribute('aria-invalid'),'true');assert.equal(live.values.ean,'4006381333931');
  }finally{close();}
});

const printer={type:'printer',printer:'T'};
async function mixedLabel(){const document=await label('{{sscc}}');document.elements[0].label='Case code';document.elements.push({id:'q',type:'qrcode',text:'{{url}}',x_mm:2,y_mm:16,magnification:3},{id:'m',type:'datamatrix',text:'{{url}}',x_mm:30,y_mm:16},{id:'t',type:'text',text:'No {{no}}',x_mm:2,y_mm:26,height_mm:3});return document;}
test('a record without a value prints without that barcode and does not stop the others',async()=>{
  const document=await mixedLabel(),records=[{no:'1',sscc:VALUES[0],url:'A'},{no:'2',sscc:'',url:''},{no:'3',sscc:VALUES[1],url:'C'}];
  const job=await preparePrintJobAsync({template:document,rows:records,connection:printer},{},{}),objects=job.dataList.map(data=>data['$qlabel.sources'].objects.b.artwork),{bitmap_width,bitmap_height,bitmap_hex}=document.elements[0];
  assert.deepEqual(bitmap(objects[0]),bitmap(await encode(spec(VALUES[0]))));assert.deepEqual(bitmap(objects[2]),bitmap(await encode(spec(VALUES[1]))));
  assert.deepEqual(bitmap(objects[1]),{bitmap_width,bitmap_height,bitmap_hex:'0'.repeat(bitmap_hex.length)},'an empty picture of the same size, never the bars of the design');
  const labels=job.zpl.toString('latin1').split('^XZ').filter(text=>text.includes('^XA'));assert.equal(labels.length,3);assert.deepEqual(labels.map(text=>/\^FDNo (\d)/.exec(text)?.[1]),['1','2','3']);
  let sent=0;const {printJob}=require('../lib/server'),answer=await printJob(()=>document,{template:'t',rows:records,connection:{type:'ip',ip:'127.0.0.1'}},{send:async()=>{sent++;}});assert.deepEqual([answer.count,sent],[3,1]);
});
test('a wrong value stops the job and the message names the barcode and the value',async()=>{
  const document=await label('{{sscc}}');Object.assign(document.elements[0],{label:'Case code',...bitmap(await encode({bcid:'ean13',text:'4006381333931',show_text:false})),barcode_spec:{bcid:'ean13',text:'{{sscc}}',show_text:false}});
  await assert.rejects(preparePrintJobAsync({template:document,rows:[{sscc:'4006381333931'},{sscc:'4006381333932'}],connection:printer},{},{}),error=>/Case code/.test(error.message)&&/4006381333932/.test(error.message)&&/check digit/i.test(error.message));
});
test('copies and repeated preparations encode a barcode once',async()=>{
  const catalog=require('../lib/barcode-catalog'),real=catalog.encode,asked=[];catalog.encode=options=>{asked.push(options.text);return real(options);};
  try{
    const document=await label('{{sscc}}'),payload=(copies,values)=>({template:document,rows:values.map(sscc=>({sscc})),copies,connection:printer});
    const values=['700000000000000011','700000000000000028'],job=await preparePrintJobAsync(payload(40,values),{},{});assert.equal(job.dataList.length,80);assert.deepEqual(asked,values);
    await preparePrintJobAsync(payload(3,values),{},{});assert.deepEqual(asked,values,'the job that is sent is the one that was prepared');
    document.elements[0].barcode_spec={bcid:'code128',text:'{{sscc}}',x_mm:.33};for(const dpi of [203,600])await preparePrintJobAsync({...payload(1,values.slice(0,1)),template:{...document,dpi}},{},{});assert.equal(asked.length,4,'the bars with their text are drawn for the resolution of the printer');
  }finally{catalog.encode=real;}
});
test('a print server job of such a label follows the documented rules for rows and quantities',async()=>{
  const document=await label('{{sscc}}'),{printJob}=require('../lib/server'),count=async job=>(await printJob(()=>structuredClone(document),{template:'t',connection:{type:'ip',ip:'127.0.0.1'},...job},{send:async()=>{}})).count;
  const quantities={multiField:'sscc',multiItems:[{value:VALUES[0],qty:2},{value:VALUES[1],qty:3}]};
  assert.equal(await count({...quantities}),5);assert.equal(await count({rows,...quantities}),2,'rows overrides multiItems');
  assert.equal(await count({rows:[],data:rows[0]}),1,'an empty list of rows prints the data');assert.equal(await count({rows:[],...quantities}),5);
});

test('a value saved in a label of the old format is not printed for a field that the job leaves out',async()=>{
  const text=(id,value)=>({id,type:'text',text:value,x_mm:2,y_mm:20,font_height_mm:3}),document=await label('{{sscc}}');document.values={sscc:'111',exp:'2025-01-31',who:'old'};
  document.data_sources={who:{type:'entry',value:'old'},site:{type:'constant',value:'BKK'},both:{type:'expression',value:'<{{exp}}>'}};document.elements.push(text('t','EXP {{exp}}'),text('w','WHO {{who}}'),text('s','{{site}}{{both}}'));
  const {printJob}=require('../lib/server'),texts=zpl=>[...zpl.toString('latin1').matchAll(/\^FD([^^]*)/g)].map(match=>match[1]).filter(Boolean),sscc='106141412345678908';
  const send=async(template,job)=>{let bytes;await printJob(()=>structuredClone(template),{template:'t',connection:{type:'ip',ip:'127.0.0.1'},...job},{send:async data=>{bytes=data;}});return texts(bytes);};
  const empty=['EXP ','WHO ','BKK<>'],given=['EXP 2027','WHO me','BKK<2027>'],data={exp:'2027',who:'me'};
  assert.deepEqual(await send(document,{rows:[{sscc}]}),empty,'server');assert.deepEqual(await send(document,{data:{sscc}}),empty);
  assert.deepEqual(await send(document,{rows:[{sscc}],data}),given);assert.deepEqual(await send(document,{rows:[{sscc,...data}]}),given);
  assert.deepEqual(await send(document,{data,multiField:'sscc',multiItems:[{value:sscc,qty:1}]}),given);
  const saved=['EXP 2025-01-31','WHO old','BKK<2025-01-31>'];assert.deepEqual(await send(Model.migrate(document),{rows:[{sscc}]}),saved,'a label saved in the new format keeps its own rules');
  const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'qlabel-saved-value-'));try{
    const file=path.join(dir,'label.json'),converted=path.join(dir,'converted.json'),records=path.join(dir,'rows.json');await fsp.writeFile(file,JSON.stringify(document));await fsp.writeFile(converted,JSON.stringify(Model.migrate(document)));await fsp.writeFile(records,JSON.stringify([{sscc}]));
    const run=(template,...args)=>{const out=require('node:child_process').spawnSync(process.execPath,['cli.js','print','--template',template,...args,'--dry-run'],{cwd:path.resolve(__dirname,'..'),encoding:'utf8',env:{...process.env,QLABEL_STATE_DIR:path.join(dir,'state')},timeout:20000,windowsHide:true});assert.equal(out.status,0,out.stderr);return texts(out.stdout);};
    assert.deepEqual(run(file,'--data',records),empty,'CLI');assert.deepEqual(run(file,'--data',records,'--set','exp=2027','--set','who=me'),given);assert.deepEqual(run(converted,'--data',records),saved);
  }finally{await fsp.rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:40});}
});

// An item of "Object Values" stands for the value of another object. {{object.0}} is the first object of the page.
function dropOn(editing,index,payload){
  const {JSDOM}=require('jsdom'),dom=new JSDOM('<div id="insertSidebar"></div><div id="previewFrame"><div class="canvaswrap"><svg class="overlay"><rect class="hit"></rect></svg></div></div>',{runScripts:'outside-only',pretendToBeVisual:true}),w=dom.window;
  Object.assign(w,{editing,SourceModel:Model,DataSourceEngine:require('../gui/data-source-engine'),messages:[]});
  w.eval(`var settings={},activeInsertPayload=null,editorSel=null,editorSelection=new Set(),current=null,factoryEdited=false,editorDirty=false,autoSavePolicy={markDirty(){}};function el(id){return document.getElementById(id)}function setEditorStatus(...args){messages.push(args.join(' '))}
    for(const name of ['clearTemporalDragGhost','readEditorIntoDraft','pushSnapshot','clearDocumentSaveHint','renderEditorElements','renderEditorValues','updateEditorPreview','isTemporalDragPayload'])window[name]=()=>{};function liveOverlay(){return document.querySelector('svg.overlay')}function clientToMm(e){return {x:e.clientX,y:e.clientY}}`);
  w.nudgePanelTimer=null;
  w.eval(functions('canHoldField','putFieldIn','adoptBarcodeFields','touchEditor'));
  const start=renderer.indexOf("  frame.addEventListener('drop',event=>{"),end=renderer.indexOf('\n  onConnTypeChange(',start);assert.ok(start>=0&&end>start);w.eval(`{const frame=el('previewFrame');${renderer.slice(start,end)}}`);
  const svg=w.document.querySelector('svg'),hit=w.document.querySelector('.hit');svg.getBoundingClientRect=()=>({left:0,top:0,right:100,bottom:100});hit.dataset.hit=String(index);w.eval(`activeInsertPayload=${JSON.stringify(payload)}`);
  const event=new w.Event('drop',{bubbles:true,cancelable:true});Object.assign(event,{clientX:5,clientY:5,dataTransfer:{getData:()=>JSON.stringify(payload)}});hit.dispatchEvent(event);
  const result={editing:JSON.parse(JSON.stringify(w.editing)),messages:[...w.messages]};w.close();return result;
}
test('an item of Object Values dropped on a barcode prints the value of that object',async()=>{
  const document=await label('12345678');document.elements.unshift({id:'t',type:'text',text:VALUES[0],x_mm:2,y_mm:20,height_mm:3});document.elements.push({id:'c',type:'barcode128',text:'1',x_mm:2,y_mm:16});
  let {editing}=dropOn(Model.migrate(document),1,{kind:'field',value:'object.0'});({editing}=dropOn(editing,2,{kind:'field',value:'object.0'}));
  assert.equal(editing.elements[1].barcode_spec.text,'{{object.0}}');assert.equal(editing.values?.['object.0'],undefined,'an empty value would stand in for the value of the object');
  const printed=async template=>(await preparePrintJobAsync({template,data:{...template.values},connection:printer},{},{previewOnly:true})).dataList[0]['$qlabel.sources'].objects,objects=await printed(editing);
  assert.deepEqual([objects.b.text,objects.c.text],[VALUES[0],VALUES[0]]);assert.deepEqual(bitmap(objects.b.artwork),bitmap(await encode(spec(VALUES[0]))));
  // Labels saved by an earlier version hold the empty value.
  assert.equal((await printed({...editing,values:{'object.0':''}})).b.text,VALUES[0]);
});
test('an item of Object Values dropped again stands for the object that has its number now',async()=>{
  const document=await label('12345678'),plain=(id,text)=>({id,type:'text',text,x_mm:2,y_mm:20,height_mm:3});document.elements.unshift(plain('a','ACME'),plain('t',VALUES[0]),plain('lot',VALUES[1]));
  const printed=async template=>(await preparePrintJobAsync({template,data:{...template.values},connection:printer},{},{previewOnly:true})).dataList[0]['$qlabel.sources'].objects.b.text,again={kind:'field',value:'object.1'};
  let {editing}=dropOn(Model.migrate(document),3,again);assert.equal(await printed(editing),VALUES[0]);
  editing.elements.splice(0,1);Model.reconcileInPlace(editing);assert.equal(await printed(editing),VALUES[0],'deleting another object changes nothing');
  // The text of the barcode is {{object.1}} already, so only the drop says that the object with number 1 is meant now.
  ({editing}=dropOn(editing,2,again));assert.equal(await printed(editing),VALUES[1]);
});
test('an object cannot show its own value',async()=>{
  const document=Model.migrate(await label('12345678')),{editing,messages}=dropOn(document,0,{kind:'field',value:'object.0'});
  assert.match(messages.join(' '),/Circular/);assert.equal(editing.elements[0].barcode_spec.text,'12345678');
});
test('a text can show the value of a barcode from "Choose a barcode"',async()=>{
  const document=await label('12345678');document.elements.push({id:'t',type:'text',text:'Code {{object.0}}'});
  assert.equal(require('../gui/data-source-engine').resolve(document)['object.0'],'12345678');
});
