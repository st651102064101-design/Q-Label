'use strict';
// An Excel cell arrives as the text a person sees: 1,500 or 15% or 12:00. Number, Currency, Percentage and Time objects have to read it.
const test=require('node:test'),assert=require('node:assert/strict');
const Types=require('../gui/source-types'),Resolver=require('../gui/source-resolver');
const print=(value,config,context)=>Types.parseAndFormat(value,{locale:'en-US',...config},context).text.replaceAll('\u00a0',' ');

test('numbers written for people are read by their value',()=>{
  for(const [text,value]of [['1,500',1500],['1,234,567.50',1234567.5],['0,012',12],['-1,250.50',-1250.5],['1,250.50-',-1250.5],['+1,500',1500],['(1,250.50)',-1250.5],['15%',0.15],['7.00%',0.07],['50 %',0.5],['-5%',-0.05],['(5%)',-0.05],
    ['฿1,250.50',1250.5],['฿ 1,250.50',1250.5],['฿\u00a01,250.50',1250.5],['1,250.50\u202f€',1250.5],['-$5.00',-5],['$-5.00',-5],['($5.00)',-5],['$(5.00)',-5],['THB 90.00',90],['90.00THB',90],['5 บาท',5],['บาท 5',5],
    ['1.5E+03',1500],['1e2%',1],['1 1/2',1.5],['-2 3/4',-2.75],['1\u00a01/3',4/3],['5-',-5],['1500',1500],['.5',.5],['5.',5]])assert.equal(Types.numeric(text,{}),value,text);
});
test('no digit changes: 0.1% is 0.001 and a long decimal keeps its digits',()=>{
  for(const [text,value]of [['0.1%',0.001],['0.7%',0.007],['110%',1.1],['0.57%',0.0057],['14.35%',0.1435]])assert.equal(Types.numeric(text,{}),value,text);
  assert.equal(print('฿1,234,567,890,123,456.78',{kind:'number',decimals:2}),'1,234,567,890,123,456.78');
  assert.equal(print('1.1234567890123456789%',{kind:'number',precisionMode:'maximum'}),'0.011234567890123456789');
});
test('everything else stays refused with the message it had',()=>{
  for(const text of ['','1,5','12 34','25 kg','25 KGS','25 PCS','1,50','1500,000','1,2345','12,34,567','1,500,','1.5,000','--5','-5-','(-5)','(5','5)','%','5%%','%5','$','$$5','$5฿','$15%','thb 5','1/2','1 3/2','1 1/0','1 1/2/3','1.5 1/2','12x','1e','0x10','NaN','Infinity','2026-01-02','081-234-5678','1 500'])assert.throws(()=>Types.numeric(text,{}),{message:'Enter a valid number'},text);
  const start=performance.now();for(const text of ['฿'+' '.repeat(50000)+'x','x'+' '.repeat(50000)+'y'])assert.equal(Types.plainNumber(text),null);assert.ok(performance.now()-start<1000,'a long text is refused at once');
  assert.throws(()=>Types.numeric('1e999',{}),{message:'Enter a finite number'});
});
test('Number, Currency, Percentage and Fraction objects print a formatted source text',()=>{
  assert.equal(print('1,500',{kind:'number',decimals:0}),'1,500');assert.equal(print('(1,250.5)',{kind:'number',decimals:2,grouping:false,negativePattern:1}),'-1250.50');
  assert.equal(print('1,250.50',{kind:'currency',currency:'THB',decimals:2}),'THB 1,250.50');assert.equal(print('15%',{kind:'percentage'}),'15%');assert.equal(print('1 1/2',{kind:'fraction',denominator:4}),'1 1/2');
  assert.equal(print('15%',{kind:'number',decimals:2}),'0.15');
});
test('an input locale keeps its own separators',()=>{
  const config={inputLocale:'de-DE'};
  for(const [text,value]of [['1.250,50',1250.5],['1,500',1.5],['1.250,50 €',1250.5],['12,5 %',0.125]])assert.equal(Types.numeric(text,config),value,text);
  assert.equal(print('1.250,50 €',{kind:'number',decimals:2,inputLocale:'de-DE'}),'1,250.50');
});
test('an object with numeric data accepts the same texts',()=>{
  const evaluate=text=>Resolver.evaluateDocument({elements:[{id:'t',type:'text',text,data_type:'number'}],sourceDefinitions:{}},{});
  for(const text of ['1,500','15%','฿1,250.50','(5.00)','5','-5.50'])assert.equal(evaluate(text).objects.t?.text,text);
  for(const text of ['1,5','25 kg','abc',' 5'])assert.equal(evaluate(text).diagnostics[0]?.code,'invalid-number',text);
});
test('a label of the old format accepts the same numeric data when it is printed',()=>{
  const {resolve}=require('../gui/object-data'),print=text=>resolve({type:'text',text:'{{qty}}',data_type:'number'},{qty:text},true);
  for(const text of ['1,500','15%','฿1,250.50','(5.00)','5','-5.50','1e5',''])assert.equal(print(text),text);
  for(const text of ['1,5','25 kg','abc',' 5'])assert.throws(()=>print(text),{message:'Object data must be numeric.'},text);
});
test('a Time object prints the clock time of a time alone, whatever the time zone',()=>{
  for(const [text,want]of [['12:00','12:00:00'],['8:30','08:30:00'],['00:00','00:00:00'],['23:59:59','23:59:59'],['08:30:05','08:30:05'],['1:45 PM','13:45:00'],['1:45:00 pm','13:45:00'],['12:05 AM','00:05:00'],['12:05 PM','12:05:00'],['1:45\u202fPM','13:45:00']]){
    for(const timeZone of [undefined,'UTC','Asia/Bangkok','America/New_York','Asia/Kolkata','Pacific/Kiritimati'])assert.equal(print(text,{kind:'time',pattern:'HH:mm:ss',timeZone}),want,text+' '+timeZone);
    assert.equal(print(text,{kind:'time',pattern:'HH:mm:ss'},{timeZone:'America/New_York'}),want,text);
  }
  assert.equal(print('1:45 PM',{kind:'time',pattern:'h:mm tt'}),'1:45 PM');
});
test('a time out of range stays refused, and so does a time alone as a date',()=>{
  for(const text of ['25:00','24:00','12:60','12:00:60','13:00 PM','0:30 AM','12:0','noon'])assert.throws(()=>print(text,{kind:'time',pattern:'HH:mm'}),{message:'Enter a valid date or time'},text);
  assert.throws(()=>print('12:00',{kind:'date',pattern:'yyyy-MM-dd'}),{message:'Enter a valid date or time'});
});
