'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const {EventEmitter}=require('node:events');
const api=require('../lib/database-import');
const {createProviderRegistry}=require('../lib/database/provider-registry');
const {createProviderSessions}=require('../lib/database/provider-sessions');
const plain=value=>JSON.parse(JSON.stringify(value));

const cases=[
 {name:'blank physical lines before semicolon header',text:'\r\n  \r\ncode;name\r\n0001;ชา',columns:['code','name'],rows:[{code:'0001',name:'ชา'}]},
 {name:'quoted multiline semicolon header',text:'"product\r\ncode";name\r\n0001;Tea',columns:['product\r\ncode','name'],rows:[{'product\r\ncode':'0001',name:'Tea'}]},
 {name:'no-header multiline first logical record',text:'"first\nline"|0001\nnext|0002',options:{headers:false},columns:['Field_1','Field_2'],rows:[{Field_1:'first\nline',Field_2:'0001'},{Field_1:'next',Field_2:'0002'}]},
 {name:'single field containing quoted delimiters',text:'"name;part|kind"\n"Tea; milk|large"',columns:['name;part|kind'],rows:[{'name;part|kind':'Tea; milk|large'}]},
 {name:'escaped quote does not end delimiter inspection',text:'"code"";label";name\n0001;Tea',columns:['code";label','name'],rows:[{'code";label':'0001',name:'Tea'}]},
 {name:'explicit empty and whitespace-only rows',text:'code,name\n"",""\n,\n"  "," "\n0001,ชา\n\n',columns:['code','name'],rows:[{code:'',name:''},{code:'',name:''},{code:'  ',name:' '},{code:'0001',name:'ชา'}]},
 {name:'explicit single-field empty records',text:'code\n""\n"   "\n0001\n',columns:['code'],rows:[{code:''},{code:'   '},{code:'0001'}]},
 {name:'quoted empty final record without newline',text:'code\n0001\n""',columns:['code'],rows:[{code:'0001'},{code:''}]},
 {name:'one separator-only record without headers',text:',\n',options:{headers:false},columns:['Field_1','Field_2'],rows:[{Field_1:'',Field_2:''}]},
 {name:'manual delimiter overrides inference',text:'code;name\n0001;Tea',options:{delimiter:','},columns:['code;name'],rows:[{'code;name':'0001;Tea'}]},
 {name:'blank physical lines add no records',text:'code,name\r\n\r\n0001,Tea\r\n   \r\n0002,Coffee\r\n',columns:['code','name'],rows:[{code:'0001',name:'Tea'},{code:'0002',name:'Coffee'}]},
 {name:'trailing cells and quoted CR LF are unchanged',text:'code,name,note\r\n0001,"Tea\r\nMilk",\r\n0002,Coffee,"a ""quoted"" note"',columns:['code','name','note'],rows:[{code:'0001',name:'Tea\r\nMilk',note:''},{code:'0002',name:'Coffee',note:'a "quoted" note'}]}
];
for(const item of cases)test('Text correctness: '+item.name,()=>{
 assert.deepEqual(api.parseText(item.text,item.options),{columns:item.columns,rows:item.rows});
});
for(const delimiter of [',',';','\t','|'])test('Text correctness: Auto mode retains explicit empty '+JSON.stringify(delimiter)+' records',()=>{
 const text='\ncode'+delimiter+'name\n'+delimiter+'\n0001'+delimiter+'Tea\n';
 assert.deepEqual(api.parseText(text),{columns:['code','name'],rows:[{code:'',name:''},{code:'0001',name:'Tea'}]});
});
test('Text correctness: header validation and malformed quoting remain errors',()=>{
 for(const text of ['a,a\n1,2','"",""\n1,2','__proto__,x\n1,2','a,b\n1,2,3','a,b\n"unfinished,2','a,b\n"x"tail,2','a,b\n\n'])assert.throws(()=>api.parseText(text));
 assert.throws(()=>api.parseText('a,b\n1,2',{delimiter:':'}),/delimiter/);
});
test('Text correctness: explicit empty records still count toward the existing row limit',()=>{
 assert.equal(api.parseText('code\n'+'""\n'.repeat(10000)).rows.length,10000);
 assert.equal(api.parseText('code\n'+'""\n'.repeat(10001)).rows.length,10001);
});
test('Text correctness: BOM and explicit legacy encodings retain authored strings',async()=>{
 assert.deepEqual(api.parseText('\uFEFF\ncode;name\n0001;ชา').rows,[{code:'0001',name:'ชา'}]);
 const utf16=Buffer.concat([Buffer.from([255,254]),Buffer.from('code;name\r\n0001;ชา','utf16le')]);
 assert.deepEqual((await api.importFile('text',utf16,{encoding:'utf-16le'}))[0].rows,[{code:'0001',name:'ชา'}]);
 const thai=Buffer.concat([Buffer.from('code,name\n0001,'),Buffer.from([0xaa,0xd2])]);
 assert.deepEqual((await api.importFile('text',thai,{encoding:'windows-874'}))[0].rows,[{code:'0001',name:'ชา'}]);
});
test('Text correctness: renderer bundle and main-process parser agree on expected records',()=>{
 const context={TextDecoder,TextEncoder,console,setTimeout,clearTimeout};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../gui/database-import.bundle.js'),'utf8'),context,{timeout:15000});
 for(const item of cases)assert.deepEqual(plain(context.DatabaseImport.parseText(item.text,item.options)),{columns:item.columns,rows:item.rows},item.name);
});
test('Text correctness: real file snapshots and prepared print copies keep explicit empty records',async()=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-text-correctness-')),file=path.join(directory,'source.csv'),owner=new EventEmitter();
 const sessions=createProviderSessions({registry:createProviderRegistry()}),request={sessionId:'text-correctness',generation:1,typeId:'text',config:{filePath:file,options:{delimiter:'auto',headers:true}}};
 const rows=[{code:'',name:''},{code:'0001',name:'ชา'}];owner.isDestroyed=()=>false;
 try{
  fs.writeFileSync(file,'\r\ncode;name\r\n;\r\n0001;ชา\r\n');
  const schema=await sessions.inspect(owner,request);assert.equal(schema.ok,true,JSON.stringify(schema));
  const tableId=schema.data.tables[0].id;
  const preview=await sessions.preview(owner,{...request,selection:{tableId},limit:50});assert.equal(preview.ok,true);assert.deepEqual(preview.data.rows,rows);
  const full=await sessions.materialize(owner,{...request,selection:{tableIds:[tableId]}});assert.equal(full.ok,true);assert.equal(full.data.complete,true);assert.deepEqual(full.data.tables[0].rows,rows);
  const roundTrip=JSON.parse(JSON.stringify(full.data));assert.deepEqual(roundTrip.tables[0].rows,rows);
  const sources=api.createSources(roundTrip.tables[0],['code','name']);
  const template={width_mm:50,height_mm:30,dpi:203,elements:[{type:'text',x_mm:1,y_mm:1,height_mm:3,text:'{{code}} {{name}}'}],data_sources:sources,database_connection:{fields:{code:'code',name:'name'}}};
  const job=require('../lib/print-job').preparePrintJob({template:api.printTemplate(template,true),rows,copies:2});
  assert.deepEqual(job.dataList.map(row=>row.code),['','','0001','0001']);assert.deepEqual(job.dataList.map(row=>row.name),['','','ชา','ชา']);
 }finally{await sessions.dispose(owner,request);owner.emit('destroyed');assert.ok(path.resolve(directory).startsWith(path.resolve(os.tmpdir())+path.sep+'qlabel-text-correctness-'));fs.rmSync(directory,{recursive:true,force:true});}
});
test('Text correctness: query layer preserves empty text separately from real NULL and numeric blanks',async()=>{
 const engine=require('../gui/database-engine');
 const rows=[{text:'',number:''},{text:null,number:null},{text:' ',number:'0'},{text:'0001',number:'12.5'}];
 const connection={name:'Records',tables:[{name:'Records',columns:['text','number'],rows}],fieldTypes:{text:'Text',number:'Number'}};
 assert.deepEqual((await engine.query(connection)).rows,[{text:'',number:null},{text:null,number:null},{text:' ',number:0},{text:'0001',number:12.5}]);
 const nullOnly=await engine.query({...connection,sql:'SELECT * FROM "Records" WHERE "text" IS NULL'});assert.deepEqual(nullOnly.rows,[{text:null,number:null}]);
 const emptyOnly=await engine.query({...connection,sql:'SELECT * FROM "Records" WHERE "text" = \'\''});assert.deepEqual(emptyOnly.rows,[{text:'',number:null}]);
});
