'use strict';
// What is imported has the characters of the file. JSON and SQLite numbers used to go through a JavaScript double, which keeps
// about 15 digits: 106141412345678908 became 106141412345678910 and 12.50 became 12.5, and a barcode then holds another code.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const initSqlJs=require('sql.js');
const api=require('../lib/database-import');
const bytes=text=>new TextEncoder().encode(text),json=async(text,type='json')=>(await api.importFile(type,bytes(text)))[0];

test('JSON: a number without quotes keeps the characters of the file',async()=>{
  const {rows}=await json('[{"sscc":106141412345678908,"price":12.50,"less":-0.10,"whole":7.0,"qty":5,"none":0,"long":123456789012345678901234567890,"text":"12.50"}]');
  assert.deepEqual(rows,[{sscc:'106141412345678908',price:'12.50',less:'-0.10',whole:'7.0',qty:'5',none:'0',long:'123456789012345678901234567890',text:'12.50'}]);
});
test('JSON: numbers in nested objects and arrays keep their characters, and those in an array gain no quotes',async()=>{
  const {columns,rows}=await json('{"maker":{"gln":106141412345678908,"city":"ชา"},"sizes":[1,2.50,[3.0],{"mm":10.0,"gtin":106141412345678908}],"flags":[true,false,null,"1.50"]}');
  assert.deepEqual(columns,['maker.gln','maker.city','sizes','flags']);
  assert.deepEqual(rows,[{'maker.gln':'106141412345678908','maker.city':'ชา',sizes:'[1,2.50,[3.0],{"mm":10.0,"gtin":106141412345678908}]',flags:'[true,false,null,"1.50"]'}]);
});
test('JSON: exponents, true, false, null and a file with one object are read as before',async()=>{
  assert.deepEqual((await json('{"a":1e3,"b":1.50E-7,"c":true,"d":false,"e":null,"f":""}')).rows,[{a:'1000',b:'1.5e-7',c:'true',d:'false',e:'',f:''}]);
  for(const text of ['[1]','5','12.50','[[1.50]]','"x"','null'])await assert.rejects(json(text),{message:'Each record must be an object with named fields.'},text);
  await assert.rejects(json('[]'),{message:'No records found.'});await assert.rejects(json('{"__proto__":{"a":1}}'),{message:'Reserved field name: __proto__'});
  for(const text of ['{broken','','[{"a":01}]','[{"a":1.}]','[{"a":1}'])await assert.rejects(json(text),(()=>{try{JSON.parse(text);}catch(error){return {name:'SyntaxError',message:error.message};}})(),text);
});
test('connection snapshot: numbers of the records keep their characters and the version is still a number',async()=>{
  const snapshot=(version,rows)=>'{"format":"ZebraBarConnection","version":'+version+',"connection":{"tables":[{"name":"Products","columns":["sscc","price"],"rows":'+rows+'}]}}';
  for(const version of ['1','1.0','1e0'])assert.deepEqual((await json(snapshot(version,'[{"sscc":106141412345678908,"price":12.50}]'),'import')).rows,[{sscc:'106141412345678908',price:'12.50'}],version);
  for(const version of ['2','1.5','"1"','null'])await assert.rejects(json(snapshot(version,'[{"sscc":1}]'),'import'),/Invalid or unsupported connection snapshot/,version);
});
test('SQLite: INTEGER values keep every digit, the other storage classes stay as they are',async()=>{
  const SQL=await initSqlJs(),db=new SQL.Database();
  db.run("CREATE TABLE T(id INTEGER,price REAL,code TEXT,photo BLOB,big INTEGER);INSERT INTO T VALUES(106141412345678908,12.50,'00012',x'0102',9223372036854775807),(-9007199254740993,3.0,'106141412345678908',NULL,-9223372036854775808),(5,0.1,'',x'',NULL)");
  const [table]=await api.importFile('sqlite',new Uint8Array(db.export()));db.close();
  assert.deepEqual(table.rows,[
    {id:'106141412345678908',price:'12.5',code:'00012',photo:'',big:'9223372036854775807'},
    {id:'-9007199254740993',price:'3',code:'106141412345678908',photo:'',big:'-9223372036854775808'},
    {id:'5',price:'0.1',code:'',photo:'',big:''},
  ]);
});
test('the bundle that the wizard uses in the window keeps the characters too',async()=>{
  const context={TextDecoder,TextEncoder,console,setTimeout,clearTimeout};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../gui/database-import.bundle.js'),'utf8'),context,{timeout:15000});
  const [table]=await context.DatabaseImport.importFile('json',bytes('[{"sscc":106141412345678908,"price":12.50,"sizes":[2.50]}]'));
  assert.deepEqual(JSON.parse(JSON.stringify(table.rows)),[{sscc:'106141412345678908',price:'12.50',sizes:'[2.50]'}]);
});
