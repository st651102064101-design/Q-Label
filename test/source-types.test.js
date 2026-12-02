'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const Types=require('../gui/source-types');
const nativeNumberFixture=require('./fixtures/native-number-source-profiles.json');
test('native source decimal formatting follows all independently measured non-offset catalog profiles',()=>{
 for(const row of nativeNumberFixture.values){
  const node=nativeNumberFixture.profiles[row.index].node;if(['11','23','24','26'].includes(String(row.index)))continue;
  const locale=node['@_CultureID']==='1043'?'nl-NL':node['@_CultureID']==='1036'?'fr-FR':'en-US';
  const config={kind:'number',nativeNumber:{profile:'BarTender12.1.0-decimal',locale,inputLocale:'en-US'},decimals:Number(node['@_DecimalPlaces']??2),precisionMode:node['@_PrecisionType']==='LimitedTo'?'limit':'fixed',negativePattern:Number(node['@_NegativePattern']??0),grouping:node['@_UseGroupSeparator']!=='false',leadingZero:node['@_ShowLeadingZero']!=='false'};
  assert.equal(Types.parseAndFormat(row.input,config).text,row.output,row.index+':'+row.input);
 }
});
test('native source decimal parsing supports observed locale fallback, currency, signs, whitespace and 96-bit limits',()=>{
 const rows=require('./fixtures/native-number-source-boundaries.json');
 for(const row of rows){const locale=['en-US','nl-NL','fr-FR'][row.index],config={kind:'number',nativeNumber:{profile:'BarTender12.1.0-decimal',locale,inputLocale:'en-US'},decimals:2,precisionMode:'fixed',negativePattern:0};assert.equal(Types.parseAndFormat(row.input,config).text,row.output,row.index+':'+row.input);}
 assert.throws(()=>Types.parseAndFormat('12',{kind:'number',nativeNumber:{profile:'guess',locale:'en-US',inputLocale:'en-US'}}),/native number/i);
 assert.throws(()=>Types.parseAndFormat('12',{kind:'number',nativeNumber:{profile:'BarTender12.1.0-decimal',locale:'unknown',inputLocale:'en-US'}}),/native number/i);
});
test('text preserves zeroes, control characters and Unicode',()=>{
  assert.equal(Types.parseAndFormat('001\x1dก😀',{kind:'text'}).text,'001\x1dก😀');
});
test('numbers support locale, hexadecimal, Roman and scientific notation without silent invalid values',()=>{
  assert.equal(Types.parseAndFormat('1234',{kind:'number',notation:'hex',minimumLength:4}).text,'04D2');
  assert.equal(Types.parseAndFormat('1234',{kind:'number',notation:'roman'}).text,'MCCXXXIV');
  assert.equal(Types.parseAndFormat('0',{kind:'number',notation:'roman'}).text,'N');
  assert.equal(Types.parseAndFormat('1234',{kind:'number',notation:'scientific',decimals:3}).text,'1.234E+003');
  assert.equal(Types.parseAndFormat('1234.5',{kind:'number',locale:'de-DE',decimals:2}).text,'1.234,50');
  assert.throws(()=>Types.parseAndFormat('12x',{kind:'number'}),/number/i);
  assert.throws(()=>Types.parseAndFormat('4000',{kind:'number',notation:'roman'}),/3999/);
});
test('currency percentage and fractions retain numeric values and format specified precision',()=>{
  assert.equal(Types.parseAndFormat('12.5',{kind:'currency',currency:'USD',locale:'en-US',decimals:2}).text,'$12.50');
  assert.equal(Types.parseAndFormat('0.125',{kind:'percentage',locale:'en-US',decimals:1}).text,'12.5%');
  assert.equal(Types.parseAndFormat('1.5',{kind:'fraction',denominator:4}).text,'1 1/2');
  assert.equal(Types.parseAndFormat('1.5',{kind:'fraction',denominator:4,improper:true}).text,'3/2');
});
test('fraction precision retains existing quarter and up-to-three-digit cases',()=>{
  assert.equal(Types.parseAndFormat('0.333333333',{kind:'fraction',precision:'up-to-3'}).text,'1/3');
  assert.equal(Types.parseAndFormat('0.31',{kind:'fraction',precision:'quarters'}).text,'1/4');
  assert.equal(Types.parseAndFormat('1.333333333',{kind:'fraction',precision:'up-to-3',improper:true}).text,'4/3');
  assert.throws(()=>Types.parseAndFormat('1',{kind:'fraction',denominator:0}),/denominator/i);
});
test('fraction explicit precision matches measured installed formatter outputs',()=>{
  const cases=[['up-to-3','0.2','1/5'],['up-to-2','0.125','1/8'],['up-to-1','0.2','1/5'],['quarters','0.5','2/4'],['eighths','0.5','4/8'],['reduced-quarters','0.5','1/2'],['quarters','1.9999','1 4/4'],['up-to-3','1.9999','1 1'],['quarters','-0.125','- 1/4'],['reduced-quarters','-0.125','-']];
  for(const [precision,value,want] of cases)assert.equal(Types.parseAndFormat(value,{kind:'fraction',precision}).text,want,precision+':'+value);
});
test('date and time use explicit timezone and custom pattern and reject invalid dates',()=>{
  const value='2026-10-17T03:04:05Z';
  assert.equal(Types.parseAndFormat(value,{kind:'date',pattern:'yyyy-MM-dd HH:mm:ss',timeZone:'UTC'}).text,'2026-10-17 03:04:05');
  assert.equal(Types.parseAndFormat(value,{kind:'time',pattern:'HH:mm:ss',timeZone:'Asia/Bangkok'}).text,'10:04:05');
  assert.throws(()=>Types.parseAndFormat('not a date',{kind:'date'}),/date/i);
});
test('binary decoding preserves every byte and validates hex/base64 instead of dropping data',()=>{
  const result=Types.parseAndFormat('00ff1d',{kind:'binary',encoding:'hex'});
  assert.deepEqual(result.bytes,[0,255,29]);assert.equal(result.text,'\0ÿ\x1d');
  assert.deepEqual(Types.parseAndFormat('AP8d',{kind:'binary',encoding:'base64'}).bytes,result.bytes);
  assert.throws(()=>Types.parseAndFormat('0ff',{kind:'binary',encoding:'hex'}),/hex/i);
  assert.throws(()=>Types.parseAndFormat('??',{kind:'binary',encoding:'base64'}),/base64/i);
});

const nativeDatePatterns=require('./fixtures/native-date-patterns.json');
test('extended date tokens match actual native formatter outputs across year and leap boundaries',()=>{
  for(const row of nativeDatePatterns)assert.equal(Types.parseAndFormat(row.date+'T00:00:00Z',{kind:'date',locale:'en-US',timeZone:'UTC',pattern:row.pattern}).text,row.output,row.date+' '+row.pattern);
});
test('extended date tokens follow the selected timezone civil date',()=>{
  const row=nativeDatePatterns.find(row=>row.date==='2021-01-03'&&row.pattern==="YYYY-'W'VV-u");
  assert.equal(Types.parseAndFormat('2021-01-04T00:30:00Z',{kind:'date',timeZone:'America/Los_Angeles',pattern:row.pattern}).text,row.output);
  assert.equal(Types.parseAndFormat('2021-01-04T00:30:00Z',{kind:'date',timeZone:'UTC',pattern:row.pattern}).text,'2021-W01-1');
});

test('date patterns reuse their formatters so large labels redraw quickly',()=>{
 const real=Intl.DateTimeFormat;let constructed=0;
 Intl.DateTimeFormat=new Proxy(real,{construct(target,args){constructed++;return Reflect.construct(target,args);}});
 try{
  const config={kind:'date',pattern:'dddd dd MMMM yyyy HH:mm',locale:'en-US',timeZone:'UTC'};
  const first=Types.parseAndFormat('2023-03-04T10:15:00Z',config).text;
  const afterFirst=constructed;
  for(let i=0;i<500;i++)assert.equal(Types.parseAndFormat('2023-03-04T10:15:00Z',config).text,first);
  assert.equal(first,'Saturday 04 March 2023 10:15');
  assert.ok(constructed-afterFirst<=2,`repeated formatting built ${constructed-afterFirst} more formatters`);
 }finally{Intl.DateTimeFormat=real;}
});
test('cached date formatters keep results correct across locales, zones and calendars',()=>{
 const date='2023-12-31T23:30:00Z';
 const utc=Types.parseAndFormat(date,{kind:'date',pattern:'yyyy-MM-dd HH:mm',timeZone:'UTC'}).text;
 const tokyo=Types.parseAndFormat(date,{kind:'date',pattern:'yyyy-MM-dd HH:mm',timeZone:'Asia/Tokyo'}).text;
 assert.equal(utc,'2023-12-31 23:30');assert.equal(tokyo,'2024-01-01 08:30');
 assert.equal(Types.parseAndFormat(date,{kind:'date',pattern:'MMMM',locale:'en-US',timeZone:'UTC'}).text,'December');
 assert.equal(Types.parseAndFormat(date,{kind:'date',pattern:'MMMM',locale:'fr-FR',timeZone:'UTC'}).text,'décembre');
 assert.equal(Types.parseAndFormat(date,{kind:'date',pattern:'MMMM',locale:'en-US',timeZone:'UTC'}).text,'December','the first locale still formats after another was cached');
});
