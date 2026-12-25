'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Types=require('../gui/source-types');

// An Excel cell has a text that is seen (1,500) and a value that is stored in it (1500). Version 0.2046 gave the stored one of an .xlsx file and the seen one of an .xls file.
test('a text shows what is seen, a calculation gets what version 0.2046 gave',()=>{
  const forms=(...cell)=>Object.fromEntries(['text','was','also','value'].map(form=>[form,Types.cellForm(form,...cell)]));
  assert.deepEqual(forms('1,251','1250.5',false),{text:'1,251',was:'1250.5',also:'1,251',value:'1250.5'});
  assert.deepEqual(forms('1,251','1250.5',true),{text:'1,251',was:'1,251',also:'1250.5',value:'1250.5'});
  assert.deepEqual(forms('2','1.5',true),{text:'2',was:'2',also:'1.5',value:'2'},'an .xls number that could be read before is calculated as before');
  assert.deepEqual(forms('','0',true),{text:'',was:'',also:'0',value:'0'});
  assert.deepEqual(forms('LOT',null,false),{text:'LOT',was:'LOT',also:'LOT',value:'LOT'},'a cell without a second form');
});

test('a barcode gets the digits that are seen, without what is only there for reading',()=>{
  for(const [text,stored,code] of [
    ['1,500','1500','1500'],['1 500','1500','1500'],['-1,500','-1500','-1500'],['(1,500)','-1500','-1500'],['1,500','1500000','1500'],
    ['00001','1','00001'],['8-85-123456-789-0','8851234567890','8851234567890'],['081-234-5678','812345678','0812345678'],
    ['1,250.50','1250.5','1250.50'],['(1,250.50)','-1250.5','-1250.50'],['1,251','1250.5','1251'],['12.50','12.5','12.50'],['5.00','5','5.00'],['0.3','0.30000000000000004','0.3'],
    ['0.00','0','0.00'],['0,000','0','0000'],['-','0','0'],['','0',''],
    ['LOT-0001','1','LOT-0001'],['25 kg','25','25 kg'],['15%','0.15','15%'],['฿1,250.50','1250.5','฿1,250.50'],['1 1/2','1.5','1 1/2'],
    ['08:30','1899-12-30 08:30:00','08:30'],['TRUE','true','TRUE'],
  ])assert.equal(Types.cellForm('code',text,stored,false),code,text+' of '+stored);
  assert.equal(Types.cellForm('code','1,500','1500',true),'1,500','the text of an .xls file stays as it was');
  assert.equal(Types.cellForm('code','1,500',undefined,false),'1,500','a text that somebody typed stays');
});

test('a value typed in a filter or a rule finds the cell by what is stored and by what is seen',()=>{
  const xlsx=(typed,text,stored)=>Types.sameCell(typed,stored,text),xls=(typed,text,stored)=>Types.sameCell(typed,text,stored);
  assert.ok(xlsx('1250.5','1,251','1250.5'));
  assert.ok(xlsx('1,251','1,251','1250.5'));
  assert.ok(xlsx('LOT-0001','LOT-0001','1'));
  assert.ok(xlsx('00001','00001','1'));
  assert.ok(!xlsx('2','2','1.5'),'a plain number means the stored number');
  assert.ok(!xlsx('1251','1,251','1250.5'));
  assert.ok(xls('2','2','1.5'),'an .xls file was compared by what is seen');
  assert.ok(xls('1,500','1,500','1500'));
  assert.ok(xls('1500','1,500','1500'));
  assert.ok(!xls('1.5','2','1.5'));
  assert.ok(Types.sameCell('lot-1','LOT-1','LOT-1',text=>text.toLowerCase()));
  assert.ok(!Types.sameCell('lot-1','LOT-1','LOT-1'));
  assert.ok(Types.sameCell('','',''));
  assert.ok(!xlsx('','','1'),'an empty value means an empty cell, not a number that the format hides');
  assert.ok(xls('','','1'));assert.ok(xlsx('','-',''));
});

test('a clock time typed in a filter or a rule is compared with the time that is stored',()=>{
  assert.equal(Types.clockStamp('8:30'),'1899-12-30 08:30:00');
  assert.equal(Types.clockStamp('1:45 PM'),'1899-12-30 13:45:00');
  assert.equal(Types.clockStamp('12:00:05 am'),'1899-12-30 00:00:05');
  for(const text of ['25:00','12:60','8','LOT 8:30','',null])assert.equal(Types.clockStamp(text),null,String(text));
  assert.deepEqual(Types.clockPair('12:00','1899-12-30 08:30:00','08:30'),['1899-12-30 08:30:00','1899-12-30 12:00:00']);
  assert.deepEqual(Types.clockPair('12:00','08:30','1899-12-30 08:30:00'),['1899-12-30 08:30:00','1899-12-30 12:00:00']);
  assert.equal(Types.clockPair('12:00','2026-01-02 08:30:00','2026-01-02 08:30:00'),null,'a date with a time is no clock time');
  assert.equal(Types.clockPair('9','1899-12-30 08:30:00','08:30'),null);
  // Midnight and whole days are stored without a time.
  assert.deepEqual(Types.clockPair('12:00','1899-12-30','00:00'),['1899-12-30 00:00:00','1899-12-30 12:00:00']);
  assert.deepEqual(Types.clockPair('12:00','12:00:00 AM','1899-12-30'),['1899-12-30 00:00:00','1899-12-30 12:00:00']);
  assert.deepEqual(Types.clockPair('12:00','1899-12-31','24:00'),['1899-12-31 00:00:00','1899-12-30 12:00:00']);
  assert.deepEqual(Types.clockPair('12:00','1900-01-03','100:00'.replace('100','96')),['1900-01-03 00:00:00','1899-12-30 12:00:00']);
  assert.equal(Types.clockPair('12:00','1899-12-30','1899-12-30'),null,'a date is no clock time');
  assert.equal(Types.clockPair('12:00','1900-01-03','03/01/1900'),null);
});
