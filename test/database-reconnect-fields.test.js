'use strict';
// A label must keep showing its data after its file is chosen again with Database Setup Wizard, and after a field gets another name.
// The real dialogs run here together with gui/source-model.js, as in the app: that module takes references to fields that are gone off the label.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');
const api=require('../lib/database-import'),Model=require('../gui/source-model'),ObjectData=require('../gui/object-data'),{preparePrintJobAsync}=require('../lib/print-job');
const CSV='code,name\n001,Tea\n002,Coffee',copy=value=>JSON.parse(JSON.stringify(value));
const picture={type:'image',x_mm:2,y_mm:2,width_mm:50,height_mm:12,bitmap_width:1,bitmap_height:1,bitmap_hex:'00'};
const barcode=(id,text)=>({id,...picture,barcode_spec:{bcid:'code128',text,show_text:false}});
const text=(id,text,more)=>({id,type:'text',x_mm:2,y_mm:16,text,...more});
const table=(id,values)=>({id,...picture,table_model:{rows:[6],columns:[25,25],values}});
const until=async done=>{for(let i=0;i<400&&!done();i++)await new Promise(resolve=>setTimeout(resolve,5));assert.ok(done(),'the dialog answers');};
// These editor functions are read from renderer.js, because the file needs the whole window.
const renderer=fs.readFileSync(require.resolve('../gui/renderer'),'utf8');
const rendererFunction=name=>{const start=renderer.indexOf('function '+name+'(');assert.ok(start>=0,name+' exists');return renderer.slice(start,renderer.indexOf('\n}',start)+2);};

function app(label={}){
  const w=new JSDOM('<!doctype html><html><head></head><body></body></html>',{runScripts:'outside-only'}).window,q=selector=>w.document.querySelector('#databaseSetupDialog '+selector);
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
  Object.assign(w,{structuredClone,nudgePanelTimer:null,DatabaseImport:api,DatabaseProviderTypes:require('../gui/database-provider-types'),DataSourceEngine:require('../gui/data-source-engine'),settings:{},editorSelection:new Set(),lastValueNames:'',undoStack:[],redoStack:[],
    current:null,factoryEdited:false,editorDirty:false,clearDocumentSaveHint(){},autoSavePolicy:{markDirty(){}},setEditorStatus(kind,message){throw Error(message);},readEditorIntoDraft(){},renderEditorValues(){},updateEditorPreview(){},
    editing:{name:'Box',width_mm:60,height_mm:30,dpi:203,elements:[],data_sources:{},values:{},...label}});
  w.pushSnapshot=()=>{Object.assign(w,w.EditHistory.pushUndoSnapshot(w.undoStack,w.redoStack,w.editing));};w.persistEditor=async()=>{w.readEditorIntoDraft();};
  for(const file of ['source-model','edit-history','database-field-names','database-type-icons','database-setup','data-sources'])w.eval(fs.readFileSync(require.resolve('../gui/'+file),'utf8'));
  for(const name of ['adoptBarcodeFields','touchEditor'])w.eval(rendererFunction(name));
  return {w,
    label:()=>copy(w.editing),
    // Puts objects on the label. Object Properties saves a label with the source model, older files do not have it.
    design(elements,{oldFormat=false}={}){w.editing.elements=elements;if(!oldFormat)Object.assign(w.editing,w.SourceModel.migrate(w.editing));},
    source:name=>Object.values(w.editing.sourceDefinitions).find(source=>source.name===name),
    // Database Setup Wizard from the first page to "Add fields". Returns the error it shows.
    async choose(content,{mode,file='box.csv',prefix='',row='auto',without=[],look=()=>{}}={}){
      w.DatabaseSetupUI.open(mode?{mode}:{});q('[data-type=text]').click();q('.db-next').click();
      const input=q('input[type=file]');Object.defineProperty(input,'files',{value:[{name:file,arrayBuffer:async()=>new TextEncoder().encode(content).buffer}]});input.dispatchEvent(new w.Event('change'));
      await until(()=>!q('.db-next').disabled||q('.db-error').textContent);q('.db-next').click();
      q('[name=prefix]').value=prefix;q('[name=row]').value=row;
      for(const column of without){const box=q('input[data-column='+column+']');box.checked=false;box.dispatchEvent(new w.Event('change'));}
      look(q);q('.db-finish').click();const dialog=w.document.getElementById('databaseSetupDialog');await until(()=>!dialog.open||q('.db-error').textContent);return dialog.open?q('.db-error').textContent:'';
    },
    // Data Sources pane: opens a field, changes the form and saves it. Returns the error it shows.
    async edit(name,changes){
      w.DataSourcesUI.open(w.editing.data_sources[name].category,name);const dialog=w.document.getElementById('dataSourceDialog'),form=dialog.querySelector('form'),error=dialog.querySelector('.source-error');
      for(const [key,value] of Object.entries(changes)){const input=form.elements.namedItem(key);input.value=value;input.dispatchEvent(new w.Event('change'));}
      form.dispatchEvent(new w.Event('submit',{cancelable:true}));await until(()=>!dialog.open||error.textContent);return error.textContent;
    },
    undo(){w.editing=w.undoStack.pop();w.touchEditor();},
  };
}
// What each record prints, prepared as in the Print window: the job gets the values of the fields only. Objects print without their condition; the tests look at the source it names.
async function printed(label){
  label=copy(label);for(const element of label.elements)delete element.print_when;
  const names=Object.keys(api.connections.printFields(label)),rows=api.connections.effectiveRows(label).map(row=>Object.fromEntries(names.map(name=>[name,row[name]])));
  const job=await preparePrintJobAsync({template:copy(api.printTemplate(label,true)),rows,connection:{type:'printer',printer:'T'}},{},{previewOnly:true});
  return job.dataList.map(data=>Object.fromEntries(label.elements.filter(element=>!element.table_model).map(element=>[element.id,ObjectData.resolve(element,data)])));
}
const tokens=label=>label.elements.map(element=>element.table_model?.values??element.barcode_spec?.text??element.text);
const fields=label=>label.database_connection.fields;

test('choosing the same file again changes nothing on a label from Object Properties',async()=>{
  const {w,label,...a}=app();assert.equal(await a.choose(CSV),'');
  a.design([barcode('bar','{{code}}'),text('title','No. {{code}} {{name}}'),table('list',[['Code','{{code}}']]),text('special','Special')]);
  w.editing.elements[3].print_when={mode:'source',sourceId:a.source('code').id,operator:'equals',value:'001'};
  const before=label();
  assert.equal(await a.choose(CSV),'');
  assert.deepEqual(tokens(label()),['{{code}}','No. {{code}} {{name}}',[['Code','{{code}}']],'Special']);
  assert.deepEqual(label(),before);
  assert.deepEqual(await printed(label()),[{bar:'001',title:'No. 001 Tea',special:'Special'},{bar:'002',title:'No. 002 Coffee',special:'Special'}]);
});

test('choosing the same file again changes nothing on a label in the old format',async()=>{
  const {w,label,...a}=app();await a.choose(CSV);
  a.design([text('title','No. {{code}} {{name}}'),table('list',[['Code','{{code}}']])],{oldFormat:true});w.editing.values={code:'001'};
  const before=label();
  assert.equal(await a.choose(CSV),'');
  assert.deepEqual(tokens(label()),['No. {{code}} {{name}}',[['Code','{{code}}']]]);
  assert.deepEqual(label(),before);
  assert.deepEqual(await printed(label()),[{title:'No. 001 Tea'},{title:'No. 002 Coffee'}]);
});

test('a barcode with a field prints its records after the file is chosen again on a label that was never opened in Object Properties',async()=>{
  const {label,...a}=app();await a.choose(CSV);a.design([barcode('bar','{{code}}')],{oldFormat:true});
  assert.equal(await a.choose(CSV),'');
  assert.deepEqual(fields(label()),{code:'code',name:'name'});assert.deepEqual(tokens(label()),['{{code}}']);
  assert.deepEqual(await printed(label()),[{bar:'001'},{bar:'002'}]);
});

test('a field keeps the name and the settings the user gave it, and two fields on one column both stay',async()=>{
  const {w,label,...a}=app(),file='code,name\nA1,Tea\nB2,Coffee';await a.choose(file);
  const {code,name}=w.editing.data_sources;w.editing.data_sources={name,sku:{...code,prefix:'#'},small:{...code,transform:'lower',suffix:'!'}};
  for(const connection of [w.editing.database_connection,...w.editing.database_connections]){connection.fields={name:'name',sku:'code',small:'code'};connection.fieldIds={name:connection.fieldIds.name,sku:connection.fieldIds.code};}
  Object.assign(w.editing,api.connections.migrate(w.editing));a.design([barcode('bar','{{sku}}'),text('note','{{small}}')]);
  const before=label();
  assert.equal(await a.choose(file),'');
  assert.deepEqual(fields(label()),{name:'name',sku:'code',small:'code'});assert.deepEqual(label(),before);
  assert.deepEqual(await printed(label()),[{bar:'#A1',note:'a1!'},{bar:'#B2',note:'b2!'}]);
});

test('a field on a column with an alias keeps its name',async()=>{
  const {w,label,...a}=app();await a.choose(CSV);
  // Database Manager > Fields > Alias: the records and the fields use the alias in place of the column name.
  const alias=connection=>({...connection,fieldAliases:{code:'Item'},fields:{code:'Item',name:'name'}}),rows=[{Item:'001',name:'Tea'},{Item:'002',name:'Coffee'}];
  Object.assign(w.editing,api.connections.commit(w.editing,alias(w.editing.database_connection),{columns:['Item','name'],rows}));a.design([barcode('bar','{{code}}')]);
  assert.deepEqual(await printed(label()),[{bar:'001'},{bar:'002'}]);
  assert.equal(await a.choose(CSV),'');
  assert.deepEqual(fields(label()),{code:'code',name:'name'});assert.deepEqual(tokens(label()),['{{code}}']);assert.deepEqual(await printed(label()),[{bar:'001'},{bar:'002'}]);
});

test('a new column gets the first free name, and names of other connections and sources stay theirs',async()=>{
  const {w,label,...a}=app();await a.choose(CSV);await a.choose('price\n5\n6',{mode:'add',file:'prices.csv'});
  Object.assign(w.editing,api.connections.select(w.editing,'connection-1'));w.editing.data_sources.note={category:'Embedded Data',type:'constant',value:'Hello'};
  a.design([barcode('bar','{{code}}'),text('rest','{{price}} {{note}}')]);
  assert.equal(await a.choose('code,note,price,size\n001,n1,9,XL\n002,n2,8,S'),'');
  assert.deepEqual(fields(label()),{code:'code',note_2:'note',price_2:'price',size:'size'});
  assert.deepEqual(label().database_connections.map(connection=>connection.fields),[{code:'code',note_2:'note',price_2:'price',size:'size'},{price:'price'}]);
  assert.equal(label().data_sources.note.value,'Hello');assert.deepEqual(await printed(label()),[{bar:'001',rest:'5 Hello'},{bar:'002',rest:'6 Hello'}]);
});

for(const [reason,content,options,why] of [['is not chosen',CSV,{without:['name']},'The column "name" was not chosen.'],['is no longer in the file','code\n001\n002',{},'The chosen file has no column "name".']]){
  test('a column that '+reason+' takes its field off the label when nothing uses it',async()=>{
    const {w,label,...a}=app();await a.choose(CSV);a.design([barcode('bar','{{code}}'),text('title','{{code}}/')]);w.editing.values={code:'001',name:'Tea'};
    assert.equal(await a.choose(content,options),'');
    assert.deepEqual(fields(label()),{code:'code'});assert.deepEqual(Object.keys(label().data_sources),['code']);assert.deepEqual(label().values,{code:'001'});
    assert.deepEqual(tokens(label()),['{{code}}','{{code}}/']);assert.deepEqual(await printed(label()),[{bar:'001',title:'001/'},{bar:'002',title:'002/'}]);
  });
  for(const oldFormat of [false,true])test('a column that '+reason+' leaves its field on the label as missing when something uses it'+(oldFormat?', old format':''),async()=>{
    const {w,label,...a}=app();await a.choose(CSV);w.editing.data_sources.name.prefix='#';a.design([text('title','{{code}}/{{name}}'),table('list',[['{{name}}']])],{oldFormat});w.editing.values={code:'001',name:'Tea'};
    const before=label(),{connectionId,fieldId,tableId}=before.data_sources.name;
    assert.equal(await a.choose(content,options),'');
    assert.deepEqual(fields(label()),{code:'code'});assert.deepEqual(tokens(label()),tokens(before));assert.deepEqual(label().values,{code:'001'});
    assert.deepEqual(label().data_sources.name,{category:'Database Fields',type:'database-missing',column:'name',row:'auto',rows:[],fileName:'box.csv',prefix:'#',connectionId,fieldId,tableId,missingReason:why});
    await assert.rejects(printed(label()),error=>error.message.includes('Data source name')&&error.message.endsWith(why));
    // The right file brings the field back with its settings, also after the label was saved and opened.
    w.editing=label();assert.equal(await a.choose(CSV),'');assert.deepEqual(label().data_sources,before.data_sources);assert.deepEqual(tokens(label()),tokens(before));
    assert.deepEqual(await printed(label()),[{title:'001/#Tea'},{title:'002/#Coffee'}]);
  });
}

test('a barcode comes back after a wrong file, also when the wrong file was chosen twice',async()=>{
  const {label,...a}=app();await a.choose(CSV);a.design([barcode('bar','{{code}}'),text('title','{{name}}')]);const before=label();
  for(let i=0;i<2;i++){assert.equal(await a.choose('SKU,Desc\n9,X',{file:'wrong.csv'}),'');assert.deepEqual(tokens(label()),['{{code}}','{{name}}']);assert.deepEqual(fields(label()),{SKU:'SKU',Desc:'Desc'});await assert.rejects(printed(label()),/Data source (code|name)\b/);}
  {const only=label();only.elements.pop();await assert.rejects(printed(only),/code/);}
  assert.equal(await a.choose(CSV),'');assert.deepEqual(label().data_sources,before.data_sources);assert.deepEqual(tokens(label()),tokens(before));assert.deepEqual(await printed(label()),[{bar:'001',title:'Tea'},{bar:'002',title:'Coffee'}]);
});

test('a missing field goes when nothing uses it any more',async()=>{
  const {w,label,...a}=app();await a.choose(CSV);a.design([barcode('bar','{{code}}'),text('title','{{name}}')]);await a.choose('code\n1');assert.equal(label().data_sources.name.type,'database-missing');
  w.editing.elements.pop();assert.equal(await a.choose('code\n1'),'');assert.deepEqual(Object.keys(label().data_sources),['code']);
});

test('fields on columns made by a SQL statement or by Records Per Item stay as missing when the same file is chosen',async()=>{
  const {w,label,...a}=app();await a.choose(CSV);const rows=[{item:'001','name [2]':'Coffee'}];
  Object.assign(w.editing,api.connections.commit(w.editing,{...copy(w.editing.database_connection),queryMode:'custom',fields:{item:'item',name_2_:'name [2]'}},{columns:['item','name [2]'],rows}));
  a.design([barcode('bar','{{item}}'),text('title','{{name_2_}}')]);assert.deepEqual(await printed(label()),[{bar:'001',title:'Coffee'}]);
  assert.equal(await a.choose(CSV),'');assert.deepEqual(tokens(label()),['{{item}}','{{name_2_}}']);assert.deepEqual(fields(label()),{code:'code',name:'name'});
  assert.deepEqual(['item','name_2_'].map(name=>label().data_sources[name].missingReason),['The chosen file has no column "item".','The chosen file has no column "name [2]".']);await assert.rejects(printed(label()),/Data source (item|name_2_)\b/);
});

for(const mode of ['replace','add'])test('the fields of a deleted connection come back with its file, mode '+mode,async()=>{
  const {w,label,...a}=app();await a.choose(CSV);w.editing.data_sources.code.prefix='#';a.design([barcode('bar','{{code}}'),text('title','{{name}}')]);
  Object.assign(w.editing,api.connections.remove(w.editing,'connection-1'));delete w.editing.database_connection;w.editing=label();
  assert.equal(await a.choose(CSV,{mode}),'');assert.deepEqual(fields(label()),{code:'code',name:'name'});assert.deepEqual(await printed(label()),[{bar:'#001',title:'Tea'},{bar:'#002',title:'Coffee'}]);
});

test('a missing field never gets the data of another connection',async()=>{
  const {w,label,...a}=app();await a.choose(CSV);await a.choose('code,size\n9,XL\n8,S',{mode:'add',file:'sizes.csv'});a.design([barcode('bar','{{code}}'),text('title','{{code_2}} {{size}}')]);
  await a.choose('code\n9\n8',{file:'sizes.csv'});assert.equal(label().data_sources.size.type,'database-missing');
  // The field waits for its own connection.
  Object.assign(w.editing,api.connections.select(w.editing,'connection-1'));assert.equal(await a.choose('code,name,size\n001,Tea,M'),'');assert.deepEqual(fields(label()),{code:'code',name:'name',size_2:'size'});assert.equal(label().data_sources.size.type,'database-missing');
  // Its connection is deleted: a column that shows in a field already does not go into a second one.
  Object.assign(w.editing,api.connections.remove(w.editing,'connection-2'));assert.equal(await a.choose('code,name,size\n001,Tea,M'),'');
  assert.deepEqual(fields(label()),{code:'code',name:'name',size_2:'size'});assert.deepEqual(['code_2','size'].map(name=>label().data_sources[name].type),['database-missing','database-missing']);assert.equal(label().data_sources.code_2.missingReason,'The database connection was deleted.');
});

for(const oldFormat of [false,true])test('a new column with the name of a field that lost its column takes the field over'+(oldFormat?', old format':''),async()=>{
  const {w,label,...a}=app();await a.choose('SSCC no,name\n001,Tea');w.editing.data_sources.SSCC_no.prefix='#';a.design([text('title','{{SSCC_no}} {{name}}'),table('list',[['{{SSCC_no}}']])],{oldFormat});
  for(let i=0;i<2;i++){assert.equal(await a.choose('SSCC_no,name\n002,Tea'),'');assert.deepEqual(fields(label()),{SSCC_no:'SSCC_no',name:'name'});assert.deepEqual(await printed(label()),[{title:'#002 Tea'}]);}
});

test('a new column takes over a field that the user gave its name, also while the field is missing',async()=>{
  const {label,...a}=app();await a.choose(CSV);a.design([barcode('bar','{{code}}')]);await a.edit('code',{name:'SSCC18'});
  await a.choose('other\n1');assert.equal(label().data_sources.SSCC18.type,'database-missing');
  assert.equal(await a.choose('SSCC18,name\n106,Tea'),'');assert.deepEqual(fields(label()),{SSCC18:'SSCC18',name:'name'});assert.deepEqual(tokens(label()),['{{SSCC18}}']);assert.deepEqual(await printed(label()),[{bar:'106'}]);
});

test('a different Thai column never takes the place of another one',async()=>{
  const {w,label,...a}=app(),first='รหัส,ชื่อ,เลข (TH)\nA1,ชา,7';await a.choose(first);w.editing.data_sources.Field_2.prefix='#';a.design([barcode('bar','{{Field_1}}'),text('title','{{Field_2}} {{field_TH_}}')]);const before=label();
  assert.deepEqual(fields(before),{Field_1:'รหัส',Field_2:'ชื่อ',field_TH_:'เลข (TH)'});
  assert.equal(await a.choose('รหัส,ราคา,วันที่ (TH)\nA1,12.50,8'),'');
  assert.deepEqual(fields(label()),{Field_1:'รหัส',Field_2_2:'ราคา',field_TH__2:'วันที่ (TH)'});assert.equal(label().data_sources.Field_2_2.prefix,undefined);assert.equal(label().data_sources.Field_2.missingReason,'The chosen file has no column "ชื่อ".');await assert.rejects(printed(label()),/Field_2/);
  assert.equal(await a.choose(first),'');assert.deepEqual(fields(label()),fields(before));assert.deepEqual(await printed(label()),[{bar:'A1',title:'#ชา 7'}]);
  // A header that really is Field_2 is another column too.
  await a.choose('Field_2\n5');assert.deepEqual(fields(label()),{Field_2_2:'Field_2'});
  // Database Setup gives names like Field_2 to columns of any language, so they say nothing there either.
  const b=app();await b.choose('item,name\nA1,Tea');b.design([barcode('bar','{{item}}')]);await b.edit('item',{name:'Field_1'});await b.choose('Field_1\nB2');assert.deepEqual(fields(b.label()),{Field_1_2:'Field_1'});assert.equal(b.label().data_sources.Field_1.type,'database-missing');
  // A name that nothing uses is free, without the settings of the other column.
  w.editing.elements.pop();await a.choose(first);w.editing.data_sources.Field_2.prefix='#';await a.choose('รหัส,ราคา\nA1,12.50');assert.deepEqual(fields(label()),{Field_1:'รหัส',Field_2:'ราคา'});assert.equal(label().data_sources.Field_2.prefix,undefined);
});

test('a field with an alias follows its column, else a header that is the alias',async()=>{
  const {w,label,...a}=app();
  const start=async()=>{
    w.editing.elements=[];w.editing.data_sources={};for(const key of ['database_connection','database_connections','sourceDefinitions','dataSourceSchemaVersion'])delete w.editing[key];await a.choose(CSV);
    Object.assign(w.editing,api.connections.commit(w.editing,{...copy(w.editing.database_connection),fieldAliases:{code:'Item'},fields:{code:'Item',name:'name'}},{columns:['Item','name'],rows:[{Item:'001',name:'Tea'}]}));a.design([barcode('bar','{{code}}')]);
  };
  await start();assert.equal(await a.choose('Item,name\n7,Tea'),'');assert.deepEqual(fields(label()),{code:'Item',name:'name'});assert.deepEqual(await printed(label()),[{bar:'7'}]);
  await start();assert.equal(await a.choose('Item,code\n7,8'),'');assert.deepEqual(fields(label()),{Item:'Item',code:'code'});assert.deepEqual(await printed(label()),[{bar:'8'}]);
  // The alias goes with the replaced connection, so a missing field remembers the column of the file.
  await start();await a.choose('other\n1');assert.equal(label().data_sources.code.column,'code');assert.equal(await a.choose(CSV),'');assert.deepEqual(await printed(label()),[{bar:'001'},{bar:'002'}]);
  await start();const id=w.editing.database_connection.id;Object.assign(w.editing,api.connections.remove(w.editing,id));delete w.editing.database_connection;assert.equal(await a.choose(CSV),'');assert.deepEqual(await printed(label()),[{bar:'001'},{bar:'002'}]);
});

// The version before gave a field another name at every choice, code and code_2 in turn, and labels were saved in between.
for(const [column,name,prefix] of [['SSCC no','SSCC_no',''],['SSCC no','SSCC_no','p_'],['SSCC no','x_SSCC_no',''],['เลข','field_','']])test('a label saved with '+name+'_2 while '+name+' is typed on it is repaired by choosing the file'+(prefix?', with a prefix':''),async()=>{
  const {w,label,...a}=app(),file=column+',name\n001,Tea',old=name+'_2';await a.choose(file);const first=Object.keys(w.editing.data_sources)[0];Model.renameFields(w.editing,{[first]:old});
  a.design([barcode('bar','{{'+name+'}}'),text('title','{{'+old+'}}'),table('list',[['{{'+name+'}}']])]);w.editing.field_meta={[name]:{type:'select',label:'Item'}};w.editing=label();
  assert.equal(await a.choose(file,{prefix}),'');const now=prefix+name;
  assert.deepEqual(fields(label()),{[now]:column,[prefix+'name']:'name'});assert.deepEqual(tokens(label()),['{{'+now+'}}','{{'+now+'}}',[['{{'+now+'}}']]]);Model.validate(label());assert.deepEqual(await printed(label()),[{bar:'001',title:'001'}]);
  const after=label();assert.equal(await a.choose(file,{prefix}),'');assert.deepEqual(label(),after);
});

test('a numbered field keeps its name when the name without the number belongs to something else',async()=>{
  const {w,label,...a}=app();await a.choose('Size 10,name\nXL,Tea');a.design([text('title','{{Size_10}} {{Size}}')]);assert.equal(await a.choose('Size 10,name\nXL,Tea'),'');assert.deepEqual(fields(label()),{Size_10:'Size 10',name:'name'});
  const b=app();await b.choose(CSV);Model.renameFields(b.w.editing,{code:'code_2'});b.design([barcode('bar','{{code_2}}'),text('logo','ACME'),table('list',[['{{code}}']])]);b.w.editing.sourceDefinitions[b.w.editing.elements[1].dataSourceRefs[0]].name='code';
  assert.equal(await b.choose(CSV),'');assert.deepEqual(fields(b.label()),{code_2:'code',name:'name'});
});

test('the wizard tells which fields on the label the file does not deliver, and follows the tick boxes',async()=>{
  const {w,label,...a}=app();await a.choose('code,ชื่อ,size,spare\n1,ชา,M,x');a.design([barcode('bar','{{code}}'),text('title','{{Field_2}} {{size}}')]);
  const line=q=>q('.db-missing').hidden?'':q('.db-missing').textContent,tick=(q,column,checked)=>{const box=q('input[data-column='+column+']');box.checked=checked;box.dispatchEvent(new w.Event('change'));};let seen=[];
  assert.equal(await a.choose('code,note\n1,<b>',{look:q=>{seen.push(line(q));tick(q,'code',false);seen.push(line(q));tick(q,'note',false);seen.push(line(q));tick(q,'code',true);seen.push(line(q));assert.equal(q('.db-finish').disabled,false);}}),'');
  const all='Used on this label but not in this file: ',two='Field_2 (ชื่อ), size';assert.deepEqual(seen,[all+two,all+'code, '+two,all+'code, '+two,all+two]);
  // Missing fields are still told, a file that has everything says nothing, and Add does not replace anything.
  seen=[];await a.choose('code\n1',{mode:'add',look:q=>seen.push(q('.db-missing'))});Object.assign(w.editing,api.connections.select(w.editing,'connection-1'));
  await a.choose('code,size\n1,M',{look:q=>seen.push(line(q))});await a.choose('code,ชื่อ,size\n1,ชา,M',{look:q=>seen.push(line(q))});assert.deepEqual(seen,[null,all+'Field_2 (ชื่อ)','']);
  // A prefix can give a column the name of the field.
  const b=app();await b.choose('lot no\n1',{prefix:'p_'});b.design([text('title','{{p_lot_no}}')]);seen=[];
  await b.choose('lot_no\n1',{prefix:'p_',look:q=>{const input=q('[name=prefix]');input.value='';input.dispatchEvent(new b.w.Event('input'));seen.push(line(q));input.value='p_';input.dispatchEvent(new b.w.Event('input'));seen.push(line(q));}});assert.deepEqual(seen,[all+'p_lot_no (lot no)','']);assert.deepEqual(fields(b.label()),{p_lot_no:'lot_no'});
});

test('a typed prefix gives the fields new names and everything on the label follows',async()=>{
  const {w,label,...a}=app();await a.choose(CSV);w.editing.data_sources.full={category:'Script / Expressions',type:'expression',value:'{{code}}-{{ name }}'};
  a.design([barcode('bar','{{code}}'),text('title','No. {{code}} {{name}}'),table('list',[['Code','{{code}}']]),text('special','{{full}}')]);
  w.editing.elements[3].print_when={mode:'source',sourceId:a.source('code').id,operator:'equals',value:'001'};w.editing.values={code:'001',name:'Tea'};w.editing.field_meta={code:{type:'select',label:'Item',options:['001']}};
  const before=label(),expected=[{bar:'001',title:'No. 001 Tea',special:'001-Tea'},{bar:'002',title:'No. 002 Coffee',special:'002-Coffee'}];assert.deepEqual(await printed(before),expected);
  assert.equal(await a.choose(CSV,{prefix:'p_'}),'');
  const after=label();
  assert.deepEqual(fields(after),{p_code:'code',p_name:'name'});assert.deepEqual(tokens(after),['{{p_code}}','No. {{p_code}} {{p_name}}',[['Code','{{p_code}}']],'{{full}}']);
  assert.deepEqual(await printed(after),expected);
  assert.equal(after.data_sources.full.value,'{{p_code}}-{{ p_name }}');assert.deepEqual(after.values,{p_code:'001',p_name:'Tea'});assert.deepEqual(after.field_meta,{p_code:{type:'select',label:'Item',options:['001']}});
  assert.equal(after.sourceDefinitions[after.elements[3].print_when.sourceId].config.legacyName,'p_code');assert.deepEqual(after.elements.map(element=>element.dataSourceRefs),before.elements.map(element=>element.dataSourceRefs));
  assert.equal(after.data_sources.p_code.fieldId,before.data_sources.code.fieldId);
  // The same prefix again: the fields have their names already.
  assert.equal(await a.choose(CSV,{prefix:'p_'}),'');assert.deepEqual(label(),after);
});

test('with a prefix, two fields on one column stay two fields',async()=>{
  const {w,label,...a}=app();await a.choose('code\nA1\nB2');
  const {code}=w.editing.data_sources;w.editing.data_sources={small:{...code,transform:'lower'},code};for(const connection of [w.editing.database_connection,...w.editing.database_connections]){connection.fields={small:'code',code:'code'};connection.fieldIds={code:connection.fieldIds.code};}
  Object.assign(w.editing,api.connections.migrate(w.editing));a.design([barcode('bar','{{code}}'),text('note','{{small}}')]);
  for(const again of [false,true]){
    assert.equal(await a.choose('code\nA1\nB2',{prefix:'p_'}),'');
    assert.deepEqual(fields(label()),{p_code:'code',p_code_2:'code'},again?'the same prefix again':'');assert.deepEqual(await printed(label()),[{bar:'A1',note:'a1'},{bar:'B2',note:'b2'}]);
  }
  // Two renames put the first field behind the second one. The names still stay where they are.
  await a.edit('p_code',{name:'x'});await a.edit('x',{name:'p_code'});assert.deepEqual(Object.keys(fields(label())),['p_code_2','p_code']);const before=label();
  assert.equal(await a.choose('code\nA1\nB2',{prefix:'p_'}),'');assert.deepEqual(label(),before);
});

test('with a prefix, fields can swap their names',async()=>{
  const {w,label,...a}=app();await a.choose('a,b\n1,2',{prefix:'p_'});
  // The user has named the fields the other way round.
  const {p_a,p_b}=w.editing.data_sources;w.editing.data_sources={p_b:p_a,p_a:p_b};for(const connection of [w.editing.database_connection,...w.editing.database_connections]){connection.fields={p_b:'a',p_a:'b'};connection.fieldIds={p_b:connection.fieldIds.p_a,p_a:connection.fieldIds.p_b};}
  a.design([barcode('bar','{{p_b}}'),text('title','{{p_b}}-{{p_a}}')]);w.editing.values={p_b:'1',p_a:'2'};assert.deepEqual(await printed(label()),[{bar:'1',title:'1-2'}]);
  assert.equal(await a.choose('a,b\n1,2',{prefix:'p_'}),'');
  assert.deepEqual(fields(label()),{p_a:'a',p_b:'b'});assert.deepEqual(tokens(label()),['{{p_a}}','{{p_a}}-{{p_b}}']);assert.deepEqual(label().values,{p_a:'1',p_b:'2'});
  assert.deepEqual(await printed(label()),[{bar:'1',title:'1-2'}]);
});

test('a prefixed name never lands on another source: not on its field, not on a name the user gave it',async()=>{
  const {w,label,...a}=app();await a.choose(CSV);w.editing.data_sources.p_code={category:'Embedded Data',type:'constant',value:'Fixed'};
  a.design([barcode('bar','{{code}}'),text('title','{{name}} {{p_code}}'),text('logo','ACME')]);
  const logo=w.editing.sourceDefinitions[w.editing.elements[2].dataSourceRefs[0]];logo.name='p_name';
  assert.equal(await a.choose(CSV,{prefix:'p_'}),'');
  assert.deepEqual(fields(label()),{p_code_2:'code',p_name_2:'name'});assert.deepEqual(tokens(label()),['{{p_code_2}}','{{p_name_2}} {{p_code}}','ACME']);Model.validate(label());
  assert.deepEqual(await printed(label()),[{bar:'001',title:'Tea Fixed',logo:'ACME'},{bar:'002',title:'Coffee Fixed',logo:'ACME'}]);
});

test('a prefixed field takes the name of a token that was typed before it existed',async()=>{
  const {label,...a}=app();await a.choose(CSV);a.design([barcode('bar','{{code}}'),text('typed','{{p_code}}')]);
  assert.equal(await a.choose(CSV,{prefix:'p_'}),'');
  assert.deepEqual(fields(label()),{p_code:'code',p_name:'name'});Model.validate(label());assert.deepEqual(await printed(label()),[{bar:'001',typed:'001'},{bar:'002',typed:'002'}]);
  // From now on the typed token follows the field.
  assert.equal(await a.edit('p_code',{name:'item'}),'');assert.deepEqual(tokens(label()),['{{item}}','{{item}}']);assert.deepEqual(await printed(label()),[{bar:'001',typed:'001'},{bar:'002',typed:'002'}]);
});

test('Add keeps the first connection and numbers the names that are taken',async()=>{
  const {w,label,...a}=app();await a.choose(CSV);a.design([barcode('bar','{{code}}')]);const before=label();
  assert.equal(await a.choose('code,size\n9,XL\n8,S',{mode:'add',file:'sizes.csv'}),'');
  assert.deepEqual(label().database_connections.map(connection=>connection.fields),[{code:'code',name:'name'},{code_2:'code',size:'size'}]);
  assert.deepEqual(label().elements,before.elements);assert.deepEqual(label().data_sources.code,before.data_sources.code);assert.deepEqual(await printed(label()),[{bar:'001'},{bar:'002'}]);
  // Only names of fields count here, also with a prefix.
  a.source('code').name='x_code';assert.equal(await a.choose('code\n9\n8',{mode:'add',file:'more.csv',prefix:'x_'}),'');
  assert.equal(await a.choose('code\n9\n8',{mode:'add',file:'even-more.csv',prefix:'x_'}),'');assert.deepEqual(w.editing.database_connections.map(connection=>Object.keys(connection.fields)),[['code','name'],['code_2','size'],['x_code'],['x_code_2']]);
});

test('the record selection of the wizard counts for fields that stay',async()=>{
  const {label,...a}=app();await a.choose(CSV);a.design([barcode('bar','{{code}}')]);
  for(const [row,values] of [['0',['001','001']],['auto',['001','002']]]){
    assert.equal(await a.choose(CSV,{row}),'');assert.deepEqual(Object.values(label().data_sources).map(source=>source.row),[row,row]);assert.deepEqual((await printed(label())).map(record=>record.bar),values);
  }
});

test('Undo brings the old names back, also behind a step that shares objects with the label',async()=>{
  const {w,label,...a}=app();await a.choose(CSV);a.design([barcode('bar','{{code}}'),table('list',[['{{code}}']])]);w.editing.values={code:'001'};w.editing.field_meta={code:{type:'select',options:[]}};
  // Dragging an object takes this kind of undo step.
  w.undoStack=[];Object.assign(w,w.EditHistory.pushUndoSnapshot(w.undoStack,w.redoStack,w.editing,{gesture:true}));const before=label();
  assert.equal(await a.choose(CSV,{prefix:'p_'}),'');assert.deepEqual(tokens(label()),['{{p_code}}',[['{{p_code}}']]]);assert.equal(w.undoStack.length,2);
  a.undo();assert.deepEqual(label(),before);a.undo();assert.deepEqual(label(),before);
});

test('when saving fails the label and the undo steps are as before',async()=>{
  const {w,label,...a}=app();await a.choose(CSV);a.design([barcode('bar','{{code}}'),table('list',[['{{code}}']])]);const before=label(),steps=w.undoStack.length;
  w.persistEditor=async()=>{throw Error('Disk full');};
  for(const prefix of ['','p_']){assert.equal(await a.choose(CSV,{prefix}),'Disk full');assert.deepEqual(label(),before);assert.equal(w.undoStack.length,steps);}
});

test('when saving fails the label on screen is as before, also when the editor has put another object in its place',async()=>{
  const {w,label,...a}=app();await a.choose(CSV);a.design([barcode('bar','{{code}}'),table('list',[['{{code}}']])]);w.editing.field_meta={code:{type:'select',label:'Item'}};
  w.redoStack=[label()];const before=label(),undo=copy(w.undoStack),redo=copy(w.redoStack);
  // gui/renderer.js: readEditorIntoDraft ends with editing=normalizeTemplate(editing,...), a new object, and saving reads the editor once more.
  let meta;w.renderFieldMeta=()=>{meta=copy(w.editing.field_meta);};w.renderFieldMeta();w.readEditorIntoDraft=()=>{w.editing={...w.editing,field_meta:copy(meta)};};w.persistEditor=async()=>{w.readEditorIntoDraft();throw Error('Disk full');};
  for(const [content,prefix] of [[CSV,''],[CSV,'p_'],['other\n1','']]){
    assert.equal(await a.choose(content,{prefix}),'Disk full');assert.deepEqual(label(),before);assert.deepEqual(copy(w.undoStack),undo);assert.deepEqual(copy(w.redoStack),redo);w.readEditorIntoDraft();assert.deepEqual(label(),before);
  }
  // Another label that was opened in the meantime stays as it is.
  w.current={file:'a.json'};const other={name:'Other',elements:[],data_sources:{}};w.persistEditor=async()=>{w.current={file:'b.json'};w.editing=other;throw Error('Disk full');};
  assert.equal(await a.choose(CSV),'Disk full');assert.equal(w.editing,other);assert.deepEqual(copy(other),{name:'Other',elements:[],data_sources:{}});
});

test('the open object row and the print fields of the editor do not bring old names back',async()=>{
  const {w,label,...a}=app();await a.choose(CSV);a.design([text('title','{{code}}')]);w.editing.field_meta={code:{type:'select',label:'Item'}};
  // The editor writes both back into the label before it saves.
  let row,meta;w.renderEditorElements=()=>{row=w.editing.elements[0].text;};w.renderFieldMeta=()=>{meta=copy(w.editing.field_meta);};w.renderEditorElements();w.renderFieldMeta();
  w.readEditorIntoDraft=()=>{w.editing.elements[0].text=row;w.editing.field_meta=copy(meta);};
  assert.equal(await a.choose(CSV,{prefix:'p_'}),'');assert.deepEqual(tokens(label()),['{{p_code}}']);assert.deepEqual(label().field_meta,{p_code:{type:'select',label:'Item'}});
  assert.equal(await a.edit('p_code',{name:'item'}),'');assert.deepEqual(tokens(label()),['{{item}}']);assert.deepEqual(label().field_meta,{item:{type:'select',label:'Item'}});
});

for(const oldFormat of [false,true])test('a field renamed in the Data Sources pane stays in barcodes, tables, expressions and print fields'+(oldFormat?' of a label in the old format':''),async()=>{
  const {w,label,...a}=app();await a.choose(CSV);w.editing.data_sources.full={category:'Script / Expressions',type:'expression',value:'{{code}}!'};
  a.design([barcode('bar','{{code}}'),text('title','No. {{code}} {{full}}'),table('list',[['Code','{{code}}']])],{oldFormat});w.editing.values={code:'001',name:'Tea'};w.editing.field_meta={code:{type:'select',label:'Item'}};
  const before=label();
  assert.equal(await a.edit('code',{name:'item'}),'');
  const after=label();
  assert.deepEqual(tokens(after),['{{item}}','No. {{item}} {{full}}',[['Code','{{item}}']]]);assert.deepEqual(await printed(after),[{bar:'001',title:'No. 001 001!'},{bar:'002',title:'No. 002 002!'}]);
  assert.deepEqual(fields(after),{item:'code',name:'name'});assert.equal(after.data_sources.item.fieldId,before.data_sources.code.fieldId);
  assert.deepEqual(after.values,{item:'001',name:'Tea'});assert.deepEqual(after.field_meta,{item:{type:'select',label:'Item'}});
  // "Print when" and other links hold the ID of the source.
  if(!oldFormat)assert.deepEqual(after.elements.map(element=>element.dataSourceRefs),before.elements.map(element=>element.dataSourceRefs));
  assert.deepEqual(copy(w.undoStack.at(-1)),before,'the step that Undo goes back to');
});

test('a database field that gets another name and becomes embedded data stays in the barcode',async()=>{
  const {label,...a}=app();await a.choose(CSV);a.design([barcode('bar','{{code}}')]);
  assert.equal(await a.edit('code',{category:'Embedded Data',name:'fixed',value:'9'}),'');
  assert.deepEqual(tokens(label()),['{{fixed}}']);assert.deepEqual(fields(label()),{name:'name'});assert.deepEqual(await printed(label()),[{bar:'9'},{bar:'9'}]);
});

test('a renamed data entry field prints what the user types for it',async()=>{
  const {w,label,...a}=app({data_sources:{lot:{category:'Data Entry Fields',type:'entry',value:'L1'}}});a.design([barcode('bar','{{lot}}')]);
  assert.equal(await a.edit('lot',{name:'batch'}),'');assert.deepEqual(tokens(label()),['{{batch}}']);assert.deepEqual(label().values,{batch:'L1'});
  const job=await preparePrintJobAsync({template:label(),rows:[{batch:'L2'}],connection:{type:'printer',printer:'T'}},{},{previewOnly:true});assert.equal(ObjectData.resolve(w.editing.elements[0],job.dataList[0]),'L2');
});

test('a field cannot take the name the user gave to another source, and the label stays as it was',async()=>{
  const {w,label,...a}=app();await a.choose(CSV);a.design([barcode('bar','{{code}}'),text('logo','ACME'),table('list',[['{{code}}']])]);
  w.editing.values={code:'001'};w.editing.field_meta={code:{type:'select',label:'Item'}};w.editing.sourceDefinitions[w.editing.elements[1].dataSourceRefs[0]].name='item';const before=label(),steps=w.undoStack.length;
  assert.equal(await a.edit('code',{name:'item'}),'Duplicate source name: item');assert.deepEqual(label(),before);assert.equal(w.undoStack.length,steps);
});

test('an error that shows up after the names have changed leaves the label as it was too',async()=>{
  const {w,label,...a}=app({data_sources:{full:{category:'Script / Expressions',type:'expression',value:'{{code}}!'}}});await a.choose(CSV);a.design([barcode('bar','{{code}}'),text('title','{{full}}'),table('list',[['{{code}}']])]);
  w.editing.values={code:'001'};w.editing.field_meta={code:{type:'select',label:'Item'}};const before=label(),steps=w.undoStack.length;
  // The field becomes an expression on the expression that uses the field.
  assert.match(await a.edit('code',{category:'Script / Expressions',name:'loop',value:'{{full}}'}),/^Circular data source: /);assert.deepEqual(label(),before);assert.equal(w.undoStack.length,steps);
});

test('renameFields changes all names at once, so two fields can swap, also in the old format',()=>{
  const connection={id:'k',fields:{a:'A',b:'B'},fieldIds:{a:'k:1',b:'k:2'}},other={id:'m',fields:{c:'a'},fieldIds:{c:'m:1'}};
  const label={elements:[text('t','{{a}} {{ b }} {{c}} a'),barcode('bar','{{a}}'),table('list',[['{{b}}',7,null],['x']])],data_sources:{a:{type:'table',column:'a'},sum:{type:'expression',value:'{{a}}+{{b}}'},b:{type:'table',column:'b'}},
    values:{a:'1',b:'2',c:'3'},field_meta:{b:{label:'B'}},database_connection:copy(connection),database_connections:[copy(connection),copy(other)]};
  assert.equal(Model.renameFields(label,{a:'b',b:'a'}),label);
  const swapped={id:'k',fields:{b:'A',a:'B'},fieldIds:{b:'k:1',a:'k:2'}};
  assert.deepEqual(label,{elements:[text('t','{{b}} {{ a }} {{c}} a'),barcode('bar','{{b}}'),table('list',[['{{a}}',7,null],['x']])],data_sources:{b:{type:'table',column:'a'},sum:{type:'expression',value:'{{b}}+{{a}}'},a:{type:'table',column:'b'}},
    values:{b:'1',a:'2',c:'3'},field_meta:{a:{label:'B'}},database_connection:swapped,database_connections:[swapped,other]});
  assert.deepEqual(Object.keys(label.data_sources),['b','sum','a'],'the list of fields keeps its order');
});

test('renameFields swaps two fields once when definitions share their settings with the field',()=>{
  const label=Model.migrate({elements:[text('t','{{a}} {{b}}')],data_sources:{a:{type:'expression',value:'{{b}}'},b:{type:'constant',value:'1'}}});Model.reconcileInPlace(label);
  const source=name=>Object.values(label.sourceDefinitions).find(item=>item.name===name),{a,b}={a:source('a'),b:source('b')};assert.equal(a.config.source,label.data_sources.a);
  Model.renameFields(label,{a:'b',b:'a'});
  assert.deepEqual([a.name,a.config.legacyName,a.config.source.value,label.data_sources.b.value],['b','b','{{a}}','{{a}}']);assert.deepEqual([b.name,b.config.legacyName,b.config.source.value],['a','a','1']);
  assert.equal(label.elements[0].text,'{{b}} {{a}}');assert.equal(label.elements[0].sourceTextSnapshot,'{{b}} {{a}}');Model.validate(label);
});

test('renameFields reaches all pages and sides and the stored copies of the ones on screen',()=>{
  const objects=id=>({elements:[barcode(id,'{{a}}')]}),two=id=>({...objects(id+'f'),design_active:'front',designs:{front:objects(id+'f'),back:objects(id+'b')}});
  const label={...two('1'),template_page_active:0,template_pages:[{name:'1',design:two('1')},{name:'2',design:two('2')}],data_sources:{a:{type:'constant',value:'1'}}};
  Model.renameFields(label,{a:'z'});
  const text=JSON.stringify(label);assert.doesNotMatch(text,/\{\{a\}\}/);assert.equal(text.match(/\{\{z\}\}/g).length,9);
  assert.equal(label.designs.back.elements[0].barcode_spec.text,'{{z}}');assert.equal(label.template_pages[1].design.designs.back.elements[0].barcode_spec.text,'{{z}}');
});

test('renameFields follows a field into every kind of source that names it, and leaves other texts alone',()=>{
  const list=[
    ['field','legacy',{legacyName:'code',source:{type:'table',column:'code'}},{legacyName:'item',source:{type:'table',column:'code'}}],
    ['sum','legacy',{legacyName:'sum',source:{type:'expression',value:'{{code}} code'}},{legacyName:'sum',source:{type:'expression',value:'{{item}} code'}}],
    ['database','database',{field:'code',sampleData:'code'},{field:'item',sampleData:'code'}],
    ['literal file','file',{pathMode:'literal',path:'C:/code/{{ code }}.txt'},{pathMode:'literal',path:'C:/code/{{ item }}.txt'}],
    ['named file','file',{pathMode:'named',pathSource:'code',defaultPath:'C:/{{code}}'},{pathMode:'named',pathSource:'item',defaultPath:'C:/{{item}}'}],
    ['database file','file',{pathMode:'database',pathSource:'code'},{pathMode:'database',pathSource:'item'}],
    ['script','vbscript',{code:'Value = Field("code") & NamedSubString("code") & "code" \' Field("code")'},{code:'Value = Field("item") & NamedSubString("item") & "code" \' Field("code")'}],
    ['printer','pct',{field:'code'},{field:'code'}],['shared','global',{key:'code'},{key:'code'}],['column','table',{column:'code'},{column:'code'}],['fixed','embedded',{value:'code'},{value:'code'}],
  ],transforms=[
    [{kind:'offset',offsetSource:'named',source:'code'},{kind:'offset',offsetSource:'named',source:'item'}],[{kind:'offset',offsetSource:'database',source:'code'},{kind:'offset',offsetSource:'database',source:'item'}],[{kind:'offset',offsetSource:'pct',source:'code'},{kind:'offset',offsetSource:'pct',source:'code'}],
    [{kind:'suppression',mode:'condition',source:'code',operator:'equals',value:'code'},{kind:'suppression',mode:'condition',source:'item',operator:'equals',value:'code'}],
    [{kind:'suppression',mode:'expression',expression:'[code] = "say ""[code]""" Or {{ code }} = "x"'},{kind:'suppression',mode:'expression',expression:'[item] = "say ""[code]""" Or {{ item }} = "x"'}],
    [{kind:'suppression',when:'native-condition',condition:{operator:'and',left:{operator:'null',source:'code'},right:{operator:'=',source:'@previousDataSource',value:'code'}}},{kind:'suppression',when:'native-condition',condition:{operator:'and',left:{operator:'null',source:'item'},right:{operator:'=',source:'@previousDataSource',value:'code'}}}],
    [{kind:'vbscript',code:'Value = Format.NamedSubStrings("code").Value'},{kind:'vbscript',code:'Value = Format.NamedSubStrings("item").Value'}],
  ];
  const definitions=at=>Object.fromEntries(list.map(row=>[row[0],{id:row[0],name:'',kind:row[1],config:row[at+2],...(row[0]==='fixed'?{transforms:transforms.map(pair=>pair[at])}:{})}]));
  // Object Properties writes conditions with the ID of a source, which stays. A condition can also name its source.
  const conditions=name=>({print_when:{source:name,operator:'equals',value:'code'},print_conditions:[{source:name,operator:'equals',value:'code'}]}),byId={print_when:{mode:'source',sourceId:'field',operator:'equals',value:'code'}};
  const label={dataSourceSchemaVersion:1,elements:[{id:'one',...conditions('code')},{id:'two',...byId}],data_sources:{},sourceDefinitions:definitions(0),...conditions('code')};
  Model.renameFields(label,{code:'item'});
  assert.deepEqual(label,{dataSourceSchemaVersion:1,elements:[{id:'one',...conditions('item')},{id:'two',...byId}],data_sources:{},sourceDefinitions:definitions(1),...conditions('item')});
});

test('usedFields finds a field in every place that can need it',()=>{
  const uses=(more,definitions={})=>Model.usedFields({elements:[],data_sources:{code:{type:'table',column:'code'}},sourceDefinitions:{field:{id:'field',name:'code',kind:'legacy',config:{legacyName:'code',source:{}}},...definitions},...more}).has('code');
  const source=(kind,config,more)=>({one:{id:'one',name:'Mine',kind,config,...more}}),transform=item=>source('embedded',{value:''},{transforms:[item]}),on=element=>({elements:[{id:'a',...element}]});
  assert.equal(uses({}),false);assert.equal(uses(on({text:'code'}),transform({kind:'offset',offsetSource:'pct',source:'code'})),false);
  for(const element of [text('t','{{ code }}'),barcode('b','{{code}}'),table('l',[['',7],['{{code}}']]),{sourceTextSnapshot:'{{code}}'},{dataSourceRefs:['field']},{print_when:{mode:'source',sourceId:'field'}},{print_conditions:[{source:'code',operator:'equals'}]}]){
    assert.equal(uses(on(element)),true,JSON.stringify(element));
    assert.equal(uses({template_page_active:0,template_pages:[{design:{elements:[]}},{design:{elements:[],design_active:'front',designs:{front:{elements:[]},back:{elements:[{id:'z',...element}]}}}}]}),true);
  }
  assert.equal(uses({print_when:{source:'code'}}),true);
  // An expression counts when something shows it.
  const sum={code:{type:'table',column:'code'},sum:{type:'expression',value:'{{code}}!'}};assert.equal(uses({data_sources:sum}),false);assert.equal(uses({...on({text:'{{sum}}'}),data_sources:sum}),true);
  for(const definitions of [source('database',{field:'code'}),source('file',{pathMode:'named',pathSource:'code'}),source('file',{pathMode:'database',pathSource:'code'}),source('file',{pathMode:'literal',path:'C:/{{code}}'}),source('vbscript',{code:'Value = Field("code")'}),source('vbscript',{code:'Value = NamedSubString("code")'}),source('named',{definitionId:'field'}),
    ...[{kind:'offset',offsetSource:'named',source:'code'},{kind:'offset',offsetSource:'database',source:'code'},{kind:'suppression',source:'code'},{kind:'suppression',expression:'[code] = "x"'},{kind:'suppression',condition:{left:{source:'code'}}},{kind:'vbscript',code:'Value = Field("code")'}].map(transform)])assert.equal(uses({},definitions),true,JSON.stringify(definitions));
  // A source without a name counts when something leads to it. A name leads to the source that has it.
  const loose={one:{id:'one',name:'',kind:'database',config:{field:'code'}}};assert.equal(uses({},loose),false);assert.equal(uses(on({dataSourceRefs:['one']}),loose),true);
  assert.equal(uses(on({text:'{{code}}'}),{field:{id:'field',name:'code',kind:'embedded',config:{value:'ACME'}}}),false);assert.equal(uses(on({text:'{{Item}}'}),{field:{id:'field',name:'Item',kind:'legacy',config:{legacyName:'code'}}}),true);
});

test('renameFields drops what was left under the new name before',()=>{
  const label={elements:[],data_sources:{code:{type:'entry'}},values:{code:'001',item:'old'},field_meta:{code:{label:'Item'},item:{label:'Old'}}};
  Model.renameFields(label,{code:'item'});assert.deepEqual(label,{elements:[],data_sources:{item:{type:'entry'}},values:{item:'001'},field_meta:{item:{label:'Item'}}});
});

test('renameFields leaves a name to the source that the user gave it to',()=>{
  const label={dataSourceSchemaVersion:1,data_sources:{code:{type:'constant',value:'1'}},values:{code:'1'},elements:[text('t','{{code}}',{sourceTextSnapshot:'{{code}}',dataSourceRefs:['fixed']})],sourceDefinitions:{
    field:{id:'field',name:'Item',kind:'legacy',config:{legacyName:'code',source:{type:'constant',value:'1'}}},fixed:{id:'fixed',name:'code',kind:'embedded',config:{value:'ACME'}},file:{id:'file',name:'',kind:'file',config:{pathMode:'named',pathSource:'code'}},database:{id:'database',name:'',kind:'database',config:{field:'code'}}}};
  Model.renameFields(label,{code:'sku'});
  assert.deepEqual(Object.values(label.sourceDefinitions).map(source=>[source.name,source.config.legacyName??source.config.pathSource??source.config.field??source.config.value]),[['Item','sku'],['code','ACME'],['','code'],['','sku']]);
  assert.equal(label.elements[0].text,'{{code}}');assert.deepEqual(Object.keys(label.data_sources),['sku']);assert.deepEqual(label.values,{sku:'1'});
});
