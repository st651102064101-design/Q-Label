'use strict';
// A label must be repairable after its file is chosen again: fields wait for their column, and the Connection page of Database Setup keeps the link to its file.
// The real dialogs run here with the real reader behind them, as in the app; only the Windows file dialog is replaced.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{EventEmitter}=require('node:events');
const {JSDOM}=require('jsdom'),XLSX=require('xlsx');
const api=require('../lib/database-import'),Model=require('../gui/source-model'),{registerDatabaseIpc}=require('../gui/database-ipc'),{createProviderRegistry}=require('../lib/database/provider-registry');
const copy=value=>JSON.parse(JSON.stringify(value)),until=async(done,what='the dialog answers')=>{for(let i=0;i<600&&!done();i++)await new Promise(resolve=>setTimeout(resolve,5));assert.ok(done(),what);};
const text=(id,text)=>({id,type:'text',x_mm:2,y_mm:16,text}),label=(...elements)=>({name:'L',width_mm:60,height_mm:30,dpi:203,elements,data_sources:{},values:{}});

function app(t){
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-again-'));t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
  const handlers=new Map(),owner=new EventEmitter(),calls=[];owner.isDestroyed=()=>false;let next=null;
  registerDatabaseIpc({ipcMain:{handle:(name,run)=>handlers.set(name,run)},dialog:{showOpenDialog:async options=>{calls.push(options.filters[0].extensions.join());return next?{canceled:false,filePaths:[next]}:{canceled:true,filePaths:[]};}},registry:createProviderRegistry({timeLeadingZero:async()=>true})});
  const call=name=>async request=>copy(await handlers.get('database-'+name)({sender:owner},copy(request)));
  const w=new JSDOM('<!doctype html><html><head></head><body></body></html>',{runScripts:'outside-only'}).window;t.after(()=>w.close());
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
  Object.assign(w,{structuredClone,DatabaseImport:api,DatabaseEngine:require('../gui/database-engine'),DatabaseProviderTypes:require('../gui/database-provider-types'),DatabaseTableSelection:require('../gui/database-table-selection'),settings:{},lastValueNames:'',editing:label(),
    zebra:{database:Object.fromEntries(Object.entries({selectFile:'select-file',pick:'pick',inspect:'inspect',preview:'preview',materialize:'materialize',dispose:'dispose',detect:'detect',open:'open',refresh:'refresh'}).map(([key,name])=>[key,call(name)]))}});
  for(const name of ['readEditorIntoDraft','pushSnapshot','touchEditor','renderEditorValues','updateEditorPreview'])w[name]=()=>{};w.persistEditor=async()=>{};
  for(const file of ['source-model','database-field-names','database-setup','database-manager'])w.eval(fs.readFileSync(require.resolve('../gui/'+file),'utf8'));
  const q=selector=>w.document.querySelector('#databaseSetupDialog '+selector),d=w.document.querySelector('#databaseManagerDialog'),ready=()=>until(()=>!d.querySelector('[data-ok]').disabled,'Database Setup answers');
  const save=(name,content)=>{const file=path.join(folder,name);fs.writeFileSync(file,content);return next=file;};
  return {w,d,calls,save,ready,label:()=>copy(w.editing),cancel(){next=null;},error:()=>d.querySelector('.dbm-error').textContent,missing:()=>q('.db-missing').hidden?'':q('.db-missing').textContent,
    async wizard(name,content,{look=()=>{}}={}){
      if(content!==undefined)save(name,content);w.DatabaseSetupWizardUI.open();q('[data-type='+(/xlsx?$/.test(name)?'excel':'text')+']').click();q('.db-next').click();
      await until(()=>!q('.db-next').disabled||q('.db-error').textContent);q('.db-next').click();look(q);q('.db-finish').click();const dialog=w.document.getElementById('databaseSetupDialog');await until(()=>!dialog.open||q('.db-error').textContent);assert.equal(q('.db-error').textContent,'');
    },
    async open(section='Connection'){w.DatabaseSetupUI.open();await ready();d.querySelector('[data-section="'+section+'"]').click();await ready();},
    async sql(statement){d.querySelector('[data-section="SQL Statement"]').click();const area=d.querySelector('textarea');area.value=statement;area.dispatchEvent(new w.Event('input'));await ready();},
    async tick(column){d.querySelector('[data-section="Fields"]').click();await ready();const box=[...d.querySelectorAll('main label')].filter(l=>l.querySelector('input[type=checkbox]')).find(l=>l.textContent===column).querySelector('input');box.click();await ready();},
    choose(){return [...d.querySelectorAll('main button')].find(b=>b.textContent==='Choose file…');},
    async refresh(){d.querySelector('[aria-label="Refresh"]').click();await ready();},
    design(...elements){w.editing.elements=elements;Object.assign(w.editing,Model.migrate(copy(w.editing)));},
  };
}
// The source with its records as texts: the Connection page keeps plain numbers as numbers.
const settled=(doc,name)=>({...doc.data_sources[name],rows:doc.data_sources[name].rows.map(row=>Object.fromEntries(Object.entries(row).map(([key,value])=>[key,String(value)])))});
const fields=doc=>doc.database_connection.fields,first=doc=>doc.database_connection.rows[0];

test('entering the SQL statement again and ticking its column brings the missing fields back',async t=>{
  const a=app(t),csv='code,sscc\n1,40011\n2,40022';await a.wizard('a.csv',csv);await a.open();await a.sql('SELECT code, sscc AS item FROM "Records"');await a.tick('item');
  const name=Object.entries(fields(a.label())).find(([,column])=>column==='item')[0];a.w.editing.data_sources[name].prefix='#';a.w.editing.data_sources.twin=copy(a.w.editing.data_sources[name]);for(const c of [a.w.editing.database_connection,...a.w.editing.database_connections])c.fields.twin='item';
  a.design(text('t','{{'+name+'}} {{twin}}'));a.w.document.querySelector('#databaseManagerDialog').close();
  await a.wizard('a.csv');assert.equal(a.label().data_sources[name].type,'database-missing');
  await a.open();await a.sql('SELECT code, sscc AS item FROM "Records"');await a.tick('item');const doc=a.label();
  assert.equal(fields(doc)[name],'item');assert.equal(fields(doc).twin,'item');assert.equal(Object.values(fields(doc)).filter(column=>column==='item').length,2,'no new field');
  for(const key of [name,'twin']){const source=doc.data_sources[key];assert.equal(source.type,'table');assert.equal(source.missingReason,undefined);assert.equal(source.prefix,'#');assert.equal(String(source.rows[0].item),'40011');}
  await a.sql('SELECT code, sscc AS item, sscc AS lot FROM "Records"');await a.tick('lot');const fresh=Object.entries(fields(a.label())).find(([,column])=>column==='lot')[0];assert.match(fresh,/^Field_\d+$/);assert.notEqual(fresh,name);
});
test('a column of Records Per Item comes back in the same way',async t=>{
  const a=app(t),csv='code,sscc\n1,40011\n2,40022';await a.wizard('a.csv',csv);await a.open();
  const pair=async()=>{a.d.querySelector('[data-section="Records Per Item"]').click();const input=a.d.querySelector('main input[type=number]');input.value='2';input.dispatchEvent(new a.w.Event('input'));await a.ready();await a.tick('sscc [2]');return Object.entries(fields(a.label())).find(([,column])=>column==='sscc [2]')[0];};
  const name=await pair();a.design(text('t','{{'+name+'}}'));a.w.document.querySelector('#databaseManagerDialog').close();await a.wizard('a.csv');assert.equal(a.label().data_sources[name].type,'database-missing');
  await a.open();assert.equal(await pair(),name);assert.equal(String(first(a.label())['sscc [2]']),'40022');assert.equal(a.label().data_sources[name].type,'table');
});
for(const [old,other,back] of [['250ml','500ml','25011'],['2D code','1D code','25011']])test(`${other} never takes over the field of ${old}`,async t=>{
  const a=app(t);await a.wizard('a.csv','code,'+old+'\n1,25011');const name=Object.entries(fields(a.label())).find(([,column])=>column===old)[0];a.design(text('t','{{'+name+'}}'));let told='';
  await a.wizard('b.csv','code,'+other+'\n1,50011',{look:()=>{told=a.missing();}});assert.equal(told,'Used on this label but not in this file: '+name+' ('+old+')');assert.equal(a.label().data_sources[name].type,'database-missing');assert.equal(fields(a.label())[name],undefined);
  await a.wizard('a.csv','code,'+old+'\n1,25011');assert.equal(fields(a.label())[name],old);assert.equal(first(a.label())[old],back);
});
test('a field that took over a column of the wrong file goes back to its own column, and the wizard names the change',async t=>{
  const a=app(t),right='ลำดับ,รหัสสินค้า\n1,60011',wrong='code,addr\n999,x';await a.wizard('a.csv',right);
  let doc=a.label();const old=Object.entries(fields(doc)).find(([,column])=>column==='รหัสสินค้า')[0];Object.assign(a.w.editing,Model.renameFields(a.w.editing,{[old]:'code'}));a.design(text('t','{{code}}'));const before=a.label();let told=[];
  const look=q=>{told.push(a.missing());const box=q('input[data-column=code]');if(!box)return;box.checked=false;box.dispatchEvent(new a.w.Event('change'));told.push(a.missing());box.checked=true;box.dispatchEvent(new a.w.Event('change'));};
  for(let i=0;i<2;i++){await a.wizard('b.csv',wrong,{look});assert.equal(fields(a.label()).code,'code');assert.equal(a.label().data_sources.code.formerColumn,'รหัสสินค้า');}
  assert.deepEqual(told,['code now shows the column code instead of รหัสสินค้า.','Used on this label but not in this file: code (รหัสสินค้า)','','Used on this label but not in this file: code']);
  await a.wizard('c.csv','other\n5');assert.equal(a.label().data_sources.code.type,'database-missing');
  await a.wizard('a.csv',right);doc=a.label();assert.equal(fields(doc).code,'รหัสสินค้า');assert.deepEqual(doc.data_sources.code,before.data_sources.code);
});
test('a field renamed to the header of another file finds its old header again',async t=>{
  const a=app(t);await a.wizard('a.csv','code,sscc\n1,40011');Object.assign(a.w.editing,Model.renameFields(a.w.editing,{sscc:'SSCC18'}));a.design(text('t','{{SSCC18}} {{code}}'));let told='';
  await a.wizard('b.csv','code,SSCC18\n1,41011',{look:()=>{told=a.missing();}});assert.equal(told,'SSCC18 now shows the column SSCC18 instead of sscc.');assert.equal(fields(a.label()).SSCC18,'SSCC18');
  await a.wizard('a.csv','code,sscc\n1,40011');assert.equal(fields(a.label()).SSCC18,'sscc');assert.equal(a.label().data_sources.SSCC18.formerColumn,undefined);
  await a.wizard('d.csv','Code,x\n1,2',{look:()=>{told=a.missing();}});assert.equal(told,'Used on this label but not in this file: code, SSCC18 (sscc)');
});
test('a constant that nothing uses does not keep a dropped column on the label',async t=>{
  const constant={category:'Named Data Sources',type:'constant',value:'see {{sscc}}',transform:'none'};
  for(const used of [false,true]){
    const a=app(t);await a.wizard('a.csv','code,sscc\n1,40011');a.w.editing.data_sources.memo=copy(constant);a.w.editing.data_sources.outer={...constant,value:'{{memo}}'};a.design(text('t',used?'{{outer}}':'PLAIN'));
    await a.wizard('b.csv','code\n1');assert.equal(a.label().data_sources.sscc?.type,used?'database-missing':undefined);
  }
  const uses=(elements,data_sources)=>[...Model.usedFields({elements,data_sources})].sort();
  assert.deepEqual(uses([text('t','{{a}}')],{a:{type:'constant',value:'{{b}}'},b:{type:'constant',value:'{{a}} {{c}}'},d:{type:'constant',value:'{{e}}'}}),['a','b','c']);
  const named={elements:[],data_sources:{memo:constant},sourceDefinitions:{m:{id:'m',name:'memo',kind:'legacy',config:{legacyName:'memo',source:constant}}}};assert.equal(Model.usedFields(named).has('sscc'),false);
  assert.equal(Model.usedFields({...named,elements:[{id:'a',dataSourceRefs:['m']}]}).has('sscc'),true);
});

// SSF keeps SheetJS from writing the formats of the file read before.
const formats={...XLSX.SSF.get_table()};
const workbook=(rows,name='Stock')=>{const sheet=XLSX.utils.aoa_to_sheet([['sku','at','qty'],...rows]);rows.forEach((_,i)=>{sheet['B'+(i+2)].z='h:mm';sheet['C'+(i+2)].z='#,##0';});return XLSX.write({SheetNames:[name],Sheets:{[name]:sheet},SSF:{...formats}},{type:'buffer',bookType:'xlsx'});};
test('a file chosen on the Connection page is read by the app, stays linked and is read again by Refresh',async t=>{
  const a=app(t);await a.wizard('a.xlsx',workbook([['A',8.5/24,1500]]));a.design(text('t','{{sku}} {{at}}'));a.w.editing.database_connection.importOptions.encoding='utf-8';const options=a.label().database_connection.importOptions;
  await a.open();assert.equal(a.d.querySelector('main input[type=file]'),null);await a.sql('SELECT * FROM "Stock"');a.d.querySelector('[data-section=Connection]').click();a.calls.length=0;
  const file=a.save('b.xlsx',workbook([['B',9.25/24,2500]]));a.choose().click();await a.ready();await until(()=>first(a.label()).sku==='B');let c=a.label().database_connection;
  assert.deepEqual(a.calls,['xls,xlsx,xlsm']);assert.equal(a.error(),'');assert.equal(c.sourcePath,file);assert.equal(c.fileName,'b.xlsx');assert.equal(c.type,'excel');assert.equal(c.sql,'');assert.deepEqual(c.importOptions,options);assert.equal(first(a.label()).at,'09:15');assert.equal(a.label().data_sources.at.rows[0].at,'09:15');assert.match(a.d.querySelector('main').textContent,/File: b\.xlsx/);
  a.save('b.xlsx',workbook([['C',10/24,3500]]));await a.refresh();assert.equal(a.error(),'');assert.deepEqual(first(a.label()),{sku:'C',at:'10:00',qty:'3,500'});assert.equal(a.label().elements[0].text,'{{sku}} {{at}}');
});
test('the Connection page: a cancelled choice and a file that cannot be read change nothing',async t=>{
  const a=app(t);await a.wizard('a.xlsx',workbook([['A',8.5/24,1500]]));await a.open();const before=a.label();
  a.cancel();a.choose().click();await a.ready();assert.deepEqual(a.label(),before);assert.equal(a.error(),'');
  a.save('bad.xlsx','no workbook');a.choose().click();await until(()=>a.error());await a.ready();assert.deepEqual(a.label(),before);assert.match(a.d.querySelector('main').textContent,/File: a\.xlsx/);
  a.w.zebra.database.selectFile=async()=>({ok:false,error:{message:'Not available.'}});a.choose().click();await until(()=>a.error()==='Not available.');await a.ready();assert.deepEqual(a.label(),before);
  a.save('a.xlsx',workbook([['Z',8.5/24,1500]]));await a.refresh();assert.equal(first(a.label()).sku,'Z','the old link still works');
});
test('the Connection page: the saved tables are found by name, else the tables of the file; a used field without a column stays as missing',async t=>{
  const a=app(t);await a.wizard('a.xlsx',workbook([['A',8.5/24,1500]]));a.design(text('t','{{sku}} {{qty}}'));await a.open();
  a.save('b.xlsx',XLSX.write({SheetNames:['Info','Goods'],Sheets:{Info:XLSX.utils.aoa_to_sheet([['sku','note'],['I1','x']]),Goods:XLSX.utils.aoa_to_sheet([['sku'],['G1']])}},{type:'buffer',bookType:'xlsx'}));
  a.choose().click();await until(()=>first(a.label()).sku==='I1',a.error());await a.ready();let doc=a.label();assert.deepEqual(doc.database_connection.tables.map(table=>table.name),['Info','Goods']);assert.deepEqual(fields(doc),{sku:'sku'});
  assert.equal(doc.data_sources.qty.type,'database-missing');assert.equal(doc.data_sources.qty.missingReason,'The chosen file has no column "qty".');assert.equal(doc.data_sources.at,undefined,'nothing used it');
  a.save('c.xlsx',XLSX.write({SheetNames:['More','Goods','Info'],Sheets:{More:XLSX.utils.aoa_to_sheet([['z'],['1']]),Goods:XLSX.utils.aoa_to_sheet([['sku'],['G2']]),Info:XLSX.utils.aoa_to_sheet([['sku','qty'],['I2','7']])}},{type:'buffer',bookType:'xlsx'}));
  a.choose().click();await until(()=>first(a.label()).sku==='I2',a.error());doc=a.label();assert.deepEqual(doc.database_connection.tables.map(table=>table.name),['Info','Goods']);assert.deepEqual(fields(doc),{sku:'sku',qty:'qty'});assert.equal(doc.data_sources.qty.type,'table');
});
test('a file chosen after the connection was deleted fills the fields that wait on the label',async t=>{
  const a=app(t);await a.wizard('a.csv','code,name\n1,Tea');a.design(text('t','{{code}}'));await a.open();a.d.querySelector('[aria-label="Delete connection"]').click();await a.ready();await until(()=>a.label().data_sources.code.type==='database-missing');
  a.d.querySelector('[data-section=Connection]').click();a.save('a.csv','code,name\n7,Tea');a.choose().click();await until(()=>a.label().database_connection,'the connection is there again '+a.error());await a.ready();const doc=a.label();
  assert.equal(a.error(),'');assert.equal(doc.database_connections.length,1);assert.equal(fields(doc).code,'code');assert.equal(String(doc.data_sources.code.rows[0].code),'7');assert.equal(doc.data_sources.code.missingReason,undefined);
});
test('Refresh of a connection without a link to its file says so',async t=>{
  const a=app(t);await a.wizard('a.csv','code\n1');for(const c of [a.w.editing.database_connection,...a.w.editing.database_connections]){delete c.sourcePath;delete c.providerOptions;}
  await a.open();await a.tick('code');assert.equal(a.error(),'');const before=a.label();await a.refresh();assert.match(a.error(),/no link to a file/);assert.deepEqual(a.label(),before);
});
test('Database Setup shows the type that the engine uses',async t=>{
  const a=app(t);await a.wizard('a.csv','code\n1');const type=()=>[...a.d.querySelectorAll('main label')].filter(l=>l.firstChild.textContent==='Type').map(l=>l.querySelector('select').value).join();
  for(const [asShown,sql,want] of [[false,'','Integer,Text'],[true,'','Integer,Text'],[true,'SELECT * FROM "T"','Text,Text'],[false,'SELECT * FROM "T"','Integer,Text']]){
    for(const c of [a.w.editing.database_connection,...a.w.editing.database_connections])Object.assign(c,{sql,fieldTypes:{},tables:[{name:'T',columns:['qty','lot'],rows:[{qty:'1,500',lot:'1,500'},{qty:'20',lot:'x'}],stored:{qty:['1500',null],lot:['1500',null]},...(asShown&&{asShown})}],tableIndex:0});
    await a.open('Fields');assert.equal(type(),want,asShown+sql);
  }
});

// A sign says which column it is: another currency, another size.
for(const [old,other,name] of [['Price ($)','Price (€)','Price____'],['1.5L','15L','field_L'],['1/2in','12in','field_in'],['Price/kg','Price kg','Price_kg'],['A+','A_','A_'],['1-2in','12in','field_in'],['1 1/2in','11/2in','field_in']])test('the column '+other+' never takes over the field of '+old,async t=>{
  // Labels of 0.2046 can hold the field with a number, X_2 in the place of X.
  for(const numbered of [false,true]){
    const a=app(t);await a.wizard('a.csv','code,'+old+'\n1,25011');assert.equal(fields(a.label())[name],old);const field=numbered?name+'_2':name;if(numbered)Object.assign(a.w.editing,Model.renameFields(a.w.editing,{[name]:field}));a.design(text('t','{{'+field+'}}'));const before=a.label();let told='';
    await a.wizard('b.csv','code,'+other+'\n1,50011',{look:()=>{told=a.missing();}});assert.equal(told,'Used on this label but not in this file: '+field+' ('+old+')');assert.equal(a.label().data_sources[field].type,'database-missing');assert.equal(fields(a.label())[field],undefined);
    await a.wizard('a.csv','code,'+old+'\n1,25011',{look:()=>{told=a.missing();}});assert.equal(told,'');assert.deepEqual(a.label().data_sources[field],before.data_sources[field]);
  }
});
test('a header written with other case, spaces, _ or - is the same column, also when it has signs',async t=>{
  for(const [old,other,name] of [['item_code','Item Code',''],['SSCC-18','sscc 18','sscc_18'],['Price ($)','price_($)','price____']]){
    const a=app(t);await a.wizard('a.csv','no,'+old+'\n1,5');const first=Object.entries(fields(a.label())).find(([,column])=>column===old)[0],field=name||'Item_Code';Object.assign(a.w.editing,Model.renameFields(a.w.editing,{[first]:field}));a.design(text('t','{{'+field+'}}'));let told='-';
    await a.wizard('b.csv','no,'+other+'\n1,6',{look:()=>{told=a.missing();}});assert.equal(told,'');assert.equal(fields(a.label())[field],other);
  }
});
test('the former column of a field comes before the column that it took over, in the wizard and on the Connection page',async t=>{
  for(const page of [false,true]){
    const a=app(t),right='code,รหัสสินค้า\n1,60011',only=q=>{const box=q('input[data-column=code]');box.checked=false;box.dispatchEvent(new a.w.Event('change'));};await a.wizard('a.csv',right,{look:only});
    const old=Object.keys(fields(a.label()))[0];Object.assign(a.w.editing,Model.renameFields(a.w.editing,{[old]:'code'}));a.design(text('t','{{code}}'));const before=a.label();
    await a.wizard('b.csv','code,addr\n999,x');assert.equal(fields(a.label()).code,'code');let told='';
    a.save('a.csv',right);if(page){await a.open();a.choose().click();await until(()=>fields(a.label()).code==='รหัสสินค้า');await a.ready();assert.equal(a.error(),'');}else await a.wizard('a.csv',right,{look:()=>{told=a.missing();}});
    assert.deepEqual(settled(a.label(),'code'),settled(before,'code'));assert.equal(told,page?'':'code now shows the column รหัสสินค้า instead of code.');
  }
  // Who leaves the former column out keeps the present one.
  const a=app(t);await a.wizard('a.csv','no,รหัส\n1,6');const old=Object.entries(fields(a.label())).find(([,column])=>column==='รหัส')[0];Object.assign(a.w.editing,Model.renameFields(a.w.editing,{[old]:'code'}));a.design(text('t','{{code}}'));await a.wizard('b.csv','code\n9');
  await a.wizard('c.csv','code,รหัส\n1,6',{look:q=>{const box=q('input[data-column=รหัส]');box.checked=false;box.dispatchEvent(new a.w.Event('change'));}});assert.equal(fields(a.label()).code,'code');
});
test('the Connection page gives a field its former column back, also while the field is missing',async t=>{
  const a=app(t),right='ลำดับ,รหัสสินค้า\n1,60011';await a.wizard('a.csv',right);const old=Object.entries(fields(a.label())).find(([,column])=>column==='รหัสสินค้า')[0];Object.assign(a.w.editing,Model.renameFields(a.w.editing,{[old]:'code'}));a.design(text('t','{{code}}'));const before=a.label();
  const page=async(name,content)=>{a.save(name,content);await a.open();a.choose().click();await until(()=>a.label().database_connection.fileName===name);await a.ready();a.w.document.querySelector('#databaseManagerDialog').close();};
  await a.wizard('b.csv','code,addr\n999,x');await page('a.csv',right);assert.deepEqual(settled(a.label(),'code'),settled(before,'code'));assert.equal(fields(a.label()).code,'รหัสสินค้า');
  await a.wizard('b.csv','code,addr\n999,x');await page('c.csv','other\n5');assert.equal(a.label().data_sources.code.type,'database-missing');await page('a.csv',right);assert.deepEqual(settled(a.label(),'code'),settled(before,'code'));
});
const sheets=(...list)=>XLSX.write({SheetNames:list.map(([name])=>name),Sheets:Object.fromEntries(list.map(([name,...rows])=>[name,XLSX.utils.aoa_to_sheet(rows)])),SSF:{...formats}},{type:'buffer',bookType:'xlsx'});
test('the Connection page takes the sheet of the label again after a wrong workbook, and says when another sheet is used',async t=>{
  const H=['code','sscc'],right=sheets(['Jan',H,['1','11011']],['Feb',H,['1','22011']]),a=app(t),used=()=>{const c=a.label().database_connection;return c.tables[c.tableIndex].name;};
  const page=async(name,content)=>{a.save(name,content);a.choose().click();await until(()=>a.label().database_connection.fileName===name||a.error());await a.ready();return a.error();},pick=async name=>{a.d.querySelector('[data-section=Tables]').click();[...a.d.querySelectorAll('main .dbm-row')].find(row=>row.querySelector('span').textContent===name).querySelector('input[type=checkbox]').click();await a.ready();a.d.querySelector('[data-section=Connection]').click();};
  await a.wizard('f.xlsx',sheets(['Feb',H,['1','20011']]));a.design(text('t','{{sscc}}'));await a.open();assert.equal(await page('m.xlsx',right),'');assert.equal(used(),'Feb');assert.equal(String(first(a.label()).sscc),'22011');
  for(const [name,content] of [['w.xlsx',sheets(['Info',['SKU'],['9']])],['w2.xlsx',sheets(['Info',['SKU'],['9']],['More',['x'],['1']])],['w3.xlsx',sheets(['Jan',H,['1','33011']])]]){
    const told=await page(name,content);assert.equal(told,name==='w2.xlsx'?'The file has no table "Feb", so the label now uses "Info"; you can choose another one in Tables.':'');assert.equal(a.label().database_connection.formerTable,'Feb');
    assert.equal(await page('m.xlsx',right),'');assert.equal(used(),name==='w3.xlsx'?'Jan':'Feb',name);assert.equal(String(first(a.label()).sscc),name==='w3.xlsx'?'11011':'22011');assert.equal(a.label().data_sources.sscc.type,'table');assert.equal(a.label().database_connection.formerTable,undefined);
  }
  await a.wizard('f.xlsx',sheets(['Feb',H,['1','20011']]));await a.open();
  // The sheet has another name: the page says it, and the choice in Tables is the sheet of the label from then on.
  const renamed=sheets(['Note',['x'],['0']],['Feb 2026',H,['1','33011']]);assert.equal(await page('n.xlsx',renamed),'The file has no table "Feb", so the label now uses "Note"; you can choose another one in Tables.');assert.equal(a.label().data_sources.sscc.type,'database-missing');
  await pick('Feb 2026');assert.equal(a.label().database_connection.formerTable,undefined);assert.equal(a.label().data_sources.sscc.type,'table','the fields of the sheet come back');assert.equal(String(first(a.label()).sscc),'33011');
  assert.equal(await page('m.xlsx',right),'The file has no table "Feb 2026", so the label now uses "Jan"; you can choose another one in Tables.');
});
test('the Connection page of a server connection has no file input, only the wizard',async t=>{
  const a=app(t);await a.wizard('a.csv','code\n1');for(const c of [a.w.editing.database_connection,...a.w.editing.database_connections]){c.type='odbc';c.sourcePath=null;}const buttons=()=>[...a.d.querySelectorAll('main .dbm-actions button')].map(b=>b.textContent);
  a.w.DatabaseSetupUI.open();assert.equal(a.d.querySelector('main input[type=file]'),null);assert.equal(a.choose(),undefined);assert.ok(buttons().includes('Database Setup Wizard…'));a.d.close();
  delete a.w.zebra.database.selectFile;a.w.DatabaseSetupUI.open();assert.ok(a.d.querySelector('main input[type=file]'),'without the main process the file is read here');a.d.close();
});
test('an active sheet with working bindings wins when the former sheet also exists',async t=>{
  const a=app(t),H=['code','sscc'],feb=['Feb',H,['1','22011']],mar=['Mar',H,['1','33011']];
  await a.wizard('feb.xlsx',sheets(feb));a.design(text('t','{{sscc}}'));await a.open();
  for(const [name,book] of [['mar.xlsx',sheets(mar)],['year.xlsx',sheets(feb,mar)]]){
    a.save(name,book);a.choose().click();await until(()=>a.label().database_connection.fileName===name||a.error());await a.ready();
    assert.equal(String(first(a.label()).sscc),'33011',name);
  }
});
test('an intermediate sheet without the column retains and restores the binding',async t=>{
  const a=app(t),H=['code','sscc'];
  await a.wizard('a.xlsx',sheets(['Feb',H,['1','1']]));a.design(text('t','{{sscc}}'));await a.open();
  a.save('b.xlsx',sheets(['Note',H,['1','2']],['Info',['SKU'],['I']],['Feb 2026',H,['1','55011']]));
  a.choose().click();await until(()=>a.label().database_connection.fileName==='b.xlsx');await a.ready();
  a.d.querySelector('[data-section=Tables]').click();
  for(const i of [1,2]){
    a.d.querySelectorAll('main .dbm-row input[type=checkbox]')[i].click();await a.ready();
    assert.equal(a.label().data_sources.sscc?.type,i===1?'database-missing':'table');
  }
  assert.equal(String(first(a.label()).sscc),'55011');
});
test('typographic apostrophes and the two representations of Thai sara am preserve bindings',async t=>{
  for(const [old,now] of [["Cust’s No","Cust's No"],['น้ำหนัก kg','น้\u0e4d\u0e32หนัก kg']]){
    const a=app(t);await a.wizard('a.csv',old+',qty\n100,1');
    const name=Object.keys(fields(a.label())).find(key=>fields(a.label())[key]===old);assert.ok(name);
    a.design(text('t','{{'+name+'}}'));await a.wizard('b.csv',now+',qty\n200,2');
    assert.equal(fields(a.label())[name],now);assert.equal(String(first(a.label())[now]),'200');
  }
});
test('a replacement workbook can use a readable sheet beside an invalid one or more than 64 others',async t=>{
  for(const others of [[['Notes',['ref','ref'],['A','B']]], Array.from({length:65},(_,i)=>['Other'+i,['x'],['1']])]){
    const a=app(t);await a.wizard('a.xlsx',sheets(['Products',['sku'],['P1']]));a.design(text('t','{{sku}}'));await a.open();
    a.save('b.xlsx',sheets(['Stock',['sku'],['S1']],...others));a.choose().click();
    await until(()=>a.label().database_connection.fileName==='b.xlsx'||a.error());await a.ready();
    assert.equal(first(a.label()).sku,'S1',a.error());assert.match(a.error(),/Stock/);await a.refresh();
    assert.equal(first(a.label()).sku,'S1');
  }
});
