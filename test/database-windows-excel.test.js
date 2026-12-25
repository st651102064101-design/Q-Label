'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const XLSX = require('xlsx');
const {restoreCells} = require('../lib/database/windows-excel');
const long = 'ทดสอบ '.repeat(80) + '\nท้าย';
function source() {
  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.sheet_add_aoa({}, [
    ['id','name','amount','date','ok'],
    ['001000000000000002',long,12.5,45000,true],
    [],
    ['A-22','X',721,'soon',false]
  ], {origin:'C4'});
  sheet['!ref']='C4:G7';
  sheet.F5.z='dd/mm/yyyy';
  XLSX.utils.book_append_sheet(book,sheet,"It's a.test");
  XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['id'],['wrong sheet']]),'Other');
  book.Workbook={Names:[{Name:'Part',Ref:"'It''s a.test'!$C$4:$D$7"}]};
  return book;
}
const name = "'It''s a#test$'";
const columns = ['id','name','amount','date','ok'];
function data() {
  return {columns, rows:[
    {id:'1E+15',name:long.slice(0,255),amount:'12.50',date:'2023-03-15',ok:'True'},
    {id:'',name:'',amount:'',date:'',ok:''},
    {id:'',name:'X',amount:'',date:'',ok:''}
  ]};
}
test('Excel restores original text, mixed numbers and booleans, retaining native dates, amounts and interior blank rows',()=>{
  const table = data();
  restoreCells(source(),name,table);
  assert.deepEqual(table.rows,[
    {id:'001000000000000002',name:long,amount:'12.50',date:'2023-03-15',ok:'True'},
    data().rows[1],
    {id:'A-22',name:'X',amount:'721',date:'soon',ok:'False'}
  ]);
});
test('Excel reads a bounded preview, preserving leading zeros and cached formula text',()=>{
  const book = source(), sheet = book.Sheets["It's a.test"];
  sheet.C5 = {t:'n',v:27,z:'000000'};
  sheet.D5 = {t:'s',v:long,f:'A1&B1'};
  const table = {...data(),hasMore:true};
  table.rows.length=1;
  table.rows[0].id='';
  restoreCells(book,name,table);
  assert.equal(table.rows.length,1);
  assert.equal(table.rows[0].id,'000027');
  assert.equal(table.rows[0].name,long);
});
test('Excel preserves the header row with HDR=NO and honors a defined range',()=>{
  const table = {columns:['F1','F2'],rows:[{F1:'id',F2:'name'},{F1:'',F2:''},{F1:'',F2:''},{F1:'',F2:'X'}]};
  restoreCells(source(),'Part',table);
  assert.deepEqual(table.rows,[{F1:'id',F2:'name'},{F1:'001000000000000002',F2:long},{F1:'',F2:''},{F1:'A-22',F2:'X'}]);
});
test('Excel never copies a worksheet into an unrelated provider object or mismatched selection',()=>{
  const table = data();
  restoreCells(source(),'OtherQuery',table);
  assert.deepEqual(table,data());
  assert.throws(()=>restoreCells(source(),'Other$',table),{code:'INCOMPLETE_SNAPSHOT'});
  table.rows.splice(1,1);
  assert.throws(()=>restoreCells(source(),name,table),{code:'INCOMPLETE_SNAPSHOT'});
});
test('Excel checks the output byte limit again after expanding long text',()=>{
  assert.throws(()=>restoreCells(source(),name,data(),300),{code:'SNAPSHOT_BYTE_LIMIT'});
});

test('An actual F1 header is not printed as a data row in a preview',()=>{
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['F1'],[123],['mixed'],['later']]),'Codes');
  const table = {columns:['F1'],rows:[{F1:'123'},{F1:''}],hasMore:true};
  restoreCells(book,'Codes$',table);
  assert.deepEqual(table.rows,[{F1:'123'},{F1:'mixed'}]);
});
