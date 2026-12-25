'use strict';
// An Excel cell gives what the person sees in Excel: 1 with the format 00000 is 00001, 0.15 with 0% is 15%, 12:00 is not 1899-12-30 12:00:00.
// The exception is the date part, which is written 2026-01-02 whatever the order in its format, because a Date object on a label reads 02/01/2026 as 1 February.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib');
const ExcelJS=require('exceljs/dist/exceljs.min.js'),XLSX=require('xlsx');
const {excelText}=require('../lib/database/excel-text');
const api=require('../lib/database-import');
const time=(h,m,s=0)=>(h*3600+m*60+s)/86400,day=46024; // 2 January 2026
// [number format, value, text]
const check=(cases,date1904)=>assert.deepEqual(cases.map(([format,value])=>[format,value,excelText(value,format,date1904)]),cases);

test('numbers follow the number format of the cell',()=>check([
  ['00000',1,'00001'],['00000',-1,'-00001'],['00000',123456,'123456'],['0.00',12.5,'12.50'],['0.0#',12.5,'12.5'],['0%',0.15,'15%'],['0.00%',0.07,'7.00%'],['0 %',0.5,'50 %'],
  ['#,##0',1234567,'1,234,567'],['#,##0',0,'0'],['#,##0.00',-1234.5,'-1,234.50'],['0,000',12,'0,012'],['# ##0',1234567,'1234 567'],['#,##0,',1234567,'1,235'],['0.0,,"M"',1234567,'1.2M'],['0,.0',1500,'1.5'],
  ['0.##',12,'12.'],['#.##',0.5,'.5'],['#',0,''],['???0',5,'5'],['0.0?',1.5,'1.5'],['0',8850999320014,'8850999320014'],['0000000000000',885099932001,'0885099932001'],
  ['"SKU-"0000',7,'SKU-0007'],['\\S\\K\\U\\-0000',7,'SKU-0007'],['"A"000"B"',12,'A012B'],['"No. "0',-5,'-No. 5'],['"No. "General',7,'No. 7'],['General" kg"',12.5,'12.5 kg'],
  ['0\\ "บาท"',5,'5 บาท'],['0 บาท',5,'5 บาท'],['0\\ \\ก\\ก\\.',5,'5 กก.'],['0.0\\ \\k\\g',12.5,'12.5 kg'],['0\\ \\m\\m',25,'25 mm'],['0\\%',15,'15%'],['0\\"',5,'5"'],['0°',90,'90°'],['0_ "pcs"',5,'5 pcs'],
  ['000-000-0000',812345678,'081-234-5678'],['0##-###-####',812345678,'081-234-5678'],['0\\-0000\\-00000\\-00\\-0',1100800123456,'1-1008-00123-45-6'],['0 0000 00000 00 0',1100800123456,'1 1008 00123 45 6'],
  ['###-####',1234,'-1234'],['00:00',130,'01:30'],['(0)',5,'(5)'],['0.0"x"0',5.25,'5.2x5'],['[Red]0.00',5,'5.00'],['[Color10]0.00',5,'5.00'],
]));
test('rounding goes by the decimal digits, half away from zero',()=>check([
  ['0.00',1.005,'1.01'],['0.00',2.675,'2.68'],['0.00',8.325,'8.33'],['0.00',-12.345,'-12.35'],['0%',0.285,'29%'],['0',2.5,'3'],['0',-2.5,'-3'],['0.0',0.25,'0.3'],['#,##0.00',999.999,'1,000.00'],['0.00',1e10+0.125,'10000000000.13'],['0.00',1e-7,'0.00'],['0.00',-0.001,'-0.00'],
]));
test('General and Text give every digit without an exponent, at most 15 of them',()=>check([
  [undefined,8850999320014,'8850999320014'],['General',0.1+0.2,'0.3'],['General',3.3000000000000003,'3.3'],['General',-5.25,'-5.25'],['General',0,'0'],['General',-0,'0'],['General',1234567.891,'1234567.891'],['General',106141412345678910,'106141412345679000'],
  ['General',1e21,'1000000000000000000000'],['General',1.5e-7,'0.00000015'],['@',8850999320014,'8850999320014'],['General;[Red]-General',-5.5,'-5.5'],
]));
test('a whole number that is exact in the file keeps all its digits, so ten serial numbers of 16 digits stay ten',()=>check([
  ['General',2026010200000121,'2026010200000121'],['General',2026010200000122,'2026010200000122'],['General',-1234567890123456,'-1234567890123456'],['General',9007199254740991,'9007199254740991'],['@',4000123412341231,'4000123412341231'],
  ['0',2026010200000121,'2026010200000121'],['00000',2026010200000122,'2026010200000122'],['00000000000000000',2026010200000122,'02026010200000122'],['#,##0',2026010200000121,'2,026,010,200,000,121'],['#,##0',-2026010200000121,'-2,026,010,200,000,121'],['0000-0000-0000-0000',4000123412341231,'4000-1234-1234-1231'],
  ['0',9007199254740992,'9007199254740990'],['0.00E+00',2026010200000121,'2.03E+15'],['0.00000000000000E+00',2026010200000126,'2.02601020000013E+15'],
]));
test('accounting and currency formats lose the padding around the number',()=>{
  const plain='_(* #,##0.00_);_(* \\(#,##0.00\\);_(* "-"??_);_(@_)',baht='_-"฿"* #,##0.00_-;\\-"฿"* #,##0.00_-;_-"฿"* "-"??_-;_-@_-',symbol='_-[$฿-41E]* #,##0.00_-;\\-[$฿-41E]* #,##0.00_-;_-[$฿-41E]* "-"??_-;_-@_-';
  check([
    [plain,1234.5,'1,234.50'],[plain,-1234.5,'(1,234.50)'],[plain,0,'-'],[baht,1234.5,'฿1,234.50'],[baht,-5,'-฿5.00'],[baht,0,'฿-'],[symbol,1234.5,'฿1,234.50'],[symbol,-5,'-฿5.00'],
    ['"฿"#,##0.00',-1234.5,'-฿1,234.50'],['[$฿-41E]#,##0.00;[Red]\\-[$฿-41E]#,##0.00',-1234.5,'-฿1,234.50'],['"$"#,##0.00_);[Red]\\("$"#,##0.00\\)',-12.5,'($12.50)'],['$#,##0.00',5,'$5.00'],
    ['[$$-409]#,##0.00',12.5,'$12.50'],['[$-409]0.00',12.5,'12.50'],['[$-1000000]#,##0',1234,'1,234'],['[$€-2] #,##0.00',12.5,'€ 12.50'],['#,##0.00\\ [$€-407]',12.5,'12.50 €'],['[$THB] #,##0.00',12.5,'THB 12.50'],
  ]);
});
test('the section for positive, negative or zero, or the one whose condition is met, is used',()=>{
  const thai='[<=99999999][$-1000000]0-####-####;[$-1000000]#-####-####',large='[>=1000000]0.0,,"M";[>=1000]0.0,"K";0';
  check([
    ['0_);(0)',-3,'(3)'],['0_);(0)',3,'3'],['0;0',-3,'3'],['+0;-0;0',5,'+5'],['+0;-0;0',-5,'-5'],['0.00;-0.00;"-"',0,'-'],['0;-0;;@',0,''],['0;-0;;@',4,'4'],['0;;',-5,''],[';;;',5,''],['0;0;@',0,'0'],
    ['"Yes";"Yes";"No"',3,'Yes'],['"Yes";"Yes";"No"',0,'No'],['[=1]"Yes";[=0]"No";0',0,'No'],['[=1]"Yes";[=0]"No";0',7,'7'],['[=0]"";General',0,''],['[=0]"";0.00',5,'5.00'],['[Red][<0]0.00;[Blue]0.00',5,'5.00'],
    [large,2500000,'2.5M'],[large,1500,'1.5K'],[large,12,'12'],[thai,21234567,'0-2123-4567'],[thai,812345678,'8-1234-5678'],['[<=9999999]###-####;(###) ###-####',2125551234,'(212) 555-1234'],
  ]);
});
test('a negative number in a section chosen by a condition has the sign that the section gives it',()=>check([
  ['[>=0]0.0%;[Red]-0.0%',-0.05,'-5.0%'],['[>=0]0.0%;[Red]-0.0%',0.05,'5.0%'],['[>=0]0.0%;[Red]-0.0%',0,'0.0%'],['[Color10][>0]0.0%;[Red][<0]-0.0%;0.0%',-0.05,'-5.0%'],['[Color10][>0]0.0%;[Red][<0]-0.0%;0.0%',0,'0.0%'],
  ['[>=0]0.0"°C";[Blue]-0.0"°C"',-18.5,'-18.5°C'],['[>=0]0.00_);[Red]\\(0.00\\)',-5,'(5.00)'],['[>0]+0;[<0]\\-0;0',-5,'-5'],['[>=1000]0.0,"K";[>=0]0.0;-0.00',-5,'-5.00'],['[=0]"-";-0.00',-5,'-5.00'],['[>=0]General;[Red]-General',-5.5,'-5.5'],['[Red][<0]0.00;[Blue]0.00',-5,'5.00'],
  ['[<100]0.0;0',-5,'-5'],['[>=0]0.0',-5,'-5'],['[<0]0.0',-5,'-5'],['[<=99999999]0-####-####;#-####-####',-5,'-5'],
]));
test('scientific formats and fractions',()=>check([
  ['0.00E+00',12345,'1.23E+04'],['0.00E+00',0.00012,'1.20E-04'],['0.00E+00',-12345,'-1.23E+04'],['0.00E+00',9.996,'1.00E+01'],['0.00E+00',0,'0.00E+00'],['0E+00',8850999320014,'9E+12'],['0.00E-00',12345,'1.23E04'],['##0.0E+0',12345,'12.3E+3'],['##0.0E+0',999.96,'1.0E+3'],
  ['# ?/?',1.5,'1 1/2'],['# ?/?',5,'5'],['# ?/?',0.3,'2/7'],['# ?/?\\"',1.5,'1 1/2"'],['# ??/??',0.25,'1/4'],['# ??/??',1.25,'1 1/4'],['#\\ ?/8',0.375,'3/8'],['#\\ ??/16',2.3125,'2 5/16'],['# ?/?',-1.5,'-1 1/2'],['# ?/?',1e21,'1000000000000000000000'],
]));
test('a fraction without a place for the whole part has everything above the line',()=>check([
  ['?/?',0.5,'1/2'],['?/?',1.5,'3/2'],['?/?',0,'0/1'],['?/?',5,'5/1'],['??/??',0.5,'1/2'],['??/??',0.0625,'1/16'],['???/???',3.125,'25/8'],['?/8',0.5,'4/8'],['?/8',1.5,'12/8'],['?/8',0.3,'2/8'],['??/16',2.3125,'37/16'],['?/8',0.01,'0/8'],
  ['?/?',-0.5,'-1/2'],['?/?;\\-?/?',-0.5,'-1/2'],['?/?;(?/?)',-1.5,'(3/2)'],['?/?" in"',0.75,'3/4 in'],['?/8\\"',0.375,'3/8"'],['"R "?/?',0.5,'R 1/2'],['0 ?/?',1.5,'1.5'],['?/0',1.5,'1.5'],
]));
test('a format that cannot be shown exactly gives the plain value, never an error',()=>check([
  ['t0.00',5,'5'],['[$-D000000]#,##0',1234,'1234'],['[$-D00041E]0.00',5,'5'],['[$-th-TH,D07]0.00',5,'5'],['[DBNum1]0',5,'5'],['0*-',5,'5'],['0.00 kg',5,'5'],['0 mm',25,'25'],['0.0.0',5.25,'5.25'],['0%%',0.5,'0.5'],['0.00"kg',5,'5'],['0.00\\',5,'5'],['0.00[',5,'5'],['"No. "@',7,'7'],
  ['0;0;0;0;0',5.5,'5.5'],['[>=1000]0.0,"K"',500,'500'],['[>=1000]0.0,"K";0.0',-5,'-5'],['0.00;',-5,'-5'],['0##-###-####',12345,'12345'],['# ?/0',1.5,'1.5'],['00E+0',12345,'12345'],['##0.0E+0',0,'0'],['General0',5,'5'],['บาท',5,'5'],['',5,'5'],['0.00',Infinity,'Infinity'],
]));
test('a calendar date is an ISO date whatever its format, with the time only when the format shows one',()=>{
  for(const format of ['m/d/yy','dd/mm/yyyy','d-mmm-yy','mmm-yy','dddd','mm','[$-409]d\\-mmm\\-yy;@','[$-41E]d mmmm yyyy','[$-107041E]d mmm yy;@','[$-D07041E]d mmm yyyy','[$-F800]dddd, mmmm dd, yyyy','yyyy\\-mm\\-dd;@','d/m/bb','yyyy"年"m"月"d"日"'])
    check([[format,day,'2026-01-02'],[format,day+time(13,45),'2026-01-02'],[format,day+365-1/86400,'2027-01-01'],[format,day+time(23,59,59.7),'2026-01-02'],[format,day-1e-10,'2026-01-02']]);
  for(const format of ['m/d/yy h:mm','yyyy-mm-dd hh:mm:ss','d mmm h AM/PM'])check([[format,day,'2026-01-02'],[format,day+time(13,45),'2026-01-02 13:45:00'],[format,day+365-1/86400,'2027-01-01 23:59:59']]);
  check([['dd/mm/yyyy',1,'1900-01-01'],['dd/mm/yyyy',59,'1900-02-28'],['dd/mm/yyyy',61,'1900-03-01'],['dd/mm/yyyy',2958465,'9999-12-31'],['dd/mm/yyyy',0,'1900-01-00'],['dd/mm/yyyy',0.5,'1900-01-00'],['dd/mm/yyyy',2958465.5,'2958465.5'],['dd/mm/yyyy',2958466,'2958466'],['dd/mm/yyyy',-1,'-1']]);
  check([['dd/mm/yyyy',day-1462,'2026-01-02'],['dd/mm/yyyy h:mm',day-1462+time(13,45),'2026-01-02 13:45:00'],['dd/mm/yyyy',0,'1904-01-01'],['h:mm',0.5,'12:00'],['dd/mm/yyyy',day-1462+time(13,45),'2026-01-02'],['h:mm',day-1462+time(13,45),'13:45']],true);
});
test('a time of day and a duration are shown as in Excel',()=>check([
  ['h:mm',0.5,'12:00'],['hh:mm',time(9,5),'09:05'],['h:mm',time(0,1),'0:01'],['h:mm',0,'0:00'],['h:mm:ss',time(23,59,59),'23:59:59'],['h:mm AM/PM',time(13,45),'1:45 PM'],['h:mm AM/PM',time(0,5),'12:05 AM'],['h:mm AM/PM',0.5,'12:00 PM'],['[$-409]h:mm:ss AM/PM;@',time(13,45,1),'1:45:01 PM'],['h:mm A/P',time(13,45),'1:45 P'],
  ['hh:mm;@',time(13,45),'13:45'],['hh.mm "น."',time(13,45),'13.45 น.'],['hh\\.mm\\ \\น\\.',time(13,45),'13.45 น.'],['HHmm',time(9,5),'0905'],['h"h"mm',time(13,45),'13h45'],['mm:ss',time(0,5,7),'05:07'],['mm:ss.0',time(0,5,7.2),'05:07.2'],['mmss.0',time(0,5,7.2),'05:07.2'],['h',time(13,45),'13'],
  ['[h]:mm',1.5,'36:00'],['[h]:mm:ss',1.5+1/86400,'36:00:01'],['[h]:mm',0.25,'6:00'],['[hh]:mm',time(3,5),'03:05'],['[mm]:ss',time(1,30,5),'90:05'],['[m]',time(1,30),'90'],['[ss]',time(0,1,5),'65'],
  ['d/m/yyyy h:mm',0.5,'12:00:00'],['[$-F400]h:mm:ss AM/PM',time(13,45),'13:45:00'],['[$-D07041E]h:mm',time(13,45),'13:45:00'],['h:mm',-0.5,'-0.5'],['[h]:mm',-0.5,'-0.5'],
]));
test('a time past midnight and a full date show the clock when the format has no day, month or year',()=>{
  for(const date1904 of [false,true])check([['hh:mm',time(26,0),'02:00'],['hh:mm',1,'00:00'],['hh:mm',time(40,0),'16:00'],['h:mm AM/PM',time(26,0),'2:00 AM'],['hh:mm:ss',2+time(8,30,5),'08:30:05'],['hh.mm "น."',time(26,0),'02.00 น.'],['mm:ss',time(26,5,7),'05:07'],['[h]:mm',time(26,0),'26:00'],['[$-F400]h:mm:ss AM/PM',time(26,0),'02:00:00'],['hh:mm',366.5,'12:00']],date1904);
  check([['dd/mm/yyyy hh:mm',time(26,0),'1900-01-01 02:00:00'],['hh:mm',367.5,'12:00'],['hh:mm',day+time(8,30),'08:30'],['hh:mm',day,'00:00'],['h:mm',day,'0:00'],['h:mm AM/PM',day+time(8,30),'8:30 AM'],['[$-409]h:mm AM/PM;@',day+time(13,45),'1:45 PM'],['h:mm:ss',day+time(23,59,59),'23:59:59'],['mm:ss',day+time(8,30,5),'30:05'],['[$-F400]h:mm:ss AM/PM',day+time(13,45),'13:45:00'],['[h]:mm',day+time(8,30),'1104584:30']]);
});
test('dates and times are rounded to whole seconds, as Excel shows them',()=>{
  check([['dd/mm/yyyy hh:mm:ss',day+time(13,44,59.6),'2026-01-02 13:45:00'],['dd/mm/yyyy hh:mm:ss',day+time(13,44,59.4),'2026-01-02 13:44:59'],['dd/mm/yyyy hh:mm:ss',day+time(23,59,59.7),'2026-01-03'],['dd/mm/yyyy hh:mm:ss',time(23,59,59.7),'1900-01-01'],['hh:mm:ss',time(13,44,59.6),'13:45:00'],['hh:mm:ss',time(23,59,59.7),'00:00:00'],['hh:mm',time(47,59,59.7),'00:00'],['[$-F400]h:mm:ss AM/PM',time(23,59,59.7),'00:00:00']]);
  for(let s=0;s<86400;s+=7)assert.equal(excelText(day+s/86400,'dd/mm/yyyy hh:mm:ss').slice(11)||'00:00:00',new Date(s*1000).toISOString().slice(11,19));
});
test('the text part of a format is applied to a text, without the padding around it',()=>{
  const accounting='_-* #,##0.00_-;\\-* #,##0.00_-;_-* "-"??_-;_-@_-';
  check([['"LOT "@','A1','LOT A1'],['@"-TH"','A1','A1-TH'],['\\L@','7','L7'],['0;0;0;"LOT "@','A1','LOT A1'],['0;-0;0;"text"','A1','text'],[';;;','A1',''],[';;;@','A1','A1'],[accounting,'A001','A001'],[accounting,' A 1 ',' A 1 '],['[$-409]d\\-mmm\\-yy;@','A1','A1'],
    ['0;-0;;@','A1','A1'],['0.00;-0.00;"-"','A1','A1'],['"No. "0','A1','A1'],['@','0001','0001'],['"LOT "@','',''],['[DBNum1]@','A1','A1'],['0;0;0;0;@','A1','A1'],['"LOT "@',true,'TRUE']]);
});
test('TRUE, FALSE and text',()=>{
  check([[undefined,true,'TRUE'],['0.00',false,'FALSE'],['0.00','0001','0001'],['"No. "@','A1','No. A1'],['General','','']]);
  assert.equal(excelText(new Date(Date.UTC(2026,0,2,13,45))),'2026-01-02 13:45:00');
});

// The same cells as .xlsx and as .xls; the first row holds the names. SheetJS would write the formats of the file read before into the new file too, hence SSF.
const formats={...XLSX.SSF.get_table()};
const files=(cells,Workbook)=>['xlsx','biff8'].map(bookType=>{const sheet={'!ref':'A1:'+XLSX.utils.encode_cell({r:1,c:cells.length-1})};cells.forEach(([name,cell],c)=>{sheet[XLSX.utils.encode_cell({r:0,c})]={t:'s',v:name};sheet[XLSX.utils.encode_cell({r:1,c})]={t:'n',...cell};});return XLSX.write({SheetNames:['S'],Sheets:{S:sheet},SSF:{...formats},...(Workbook&&{Workbook})},{type:'buffer',bookType});});
const cells=[
  ['code',{v:1,z:'00000'},'00001'],['price',{v:12.5,z:'0.00'},'12.50'],['percent',{v:0.15,z:'0%'},'15%'],['qty',{v:1234567,z:'#,##0'},'1,234,567'],['ean',{v:8850999320014},'8850999320014'],['calc',{v:0.1+0.2},'0.3'],['size',{v:25,z:'0\\ \\m\\m'},'25 mm'],['less',{v:15,z:'0\\%'},'15%'],
  ['cost',{v:1234.5,z:'_-"฿"* #,##0.00_-;\\-"฿"* #,##0.00_-;_-"฿"* "-"??_-;_-@_-'},'฿1,234.50'],['made',{v:day,z:'dd/mm/yyyy'},'2026-01-02'],['short',{v:day,z:'m/d/yy'},'2026-01-02'],['packed',{v:day+time(13,45),z:'dd/mm/yyyy hh:mm'},'2026-01-02 13:45:00'],['at',{v:0.5,z:'h:mm'},'12:00'],['span',{v:1.5,z:'[h]:mm'},'36:00'],
  ['active',{t:'b',v:true},'TRUE'],['sold',{t:'b',v:false},'FALSE'],['divided',{t:'e',v:7},'#DIV/0!'],['missing',{t:'e',v:42},'#N/A'],['name',{t:'s',v:'ชา'},'ชา'],['text',{t:'s',v:'0001'},'0001'],
];
test('the same cells of an .xlsx and an .xls file give the text of Excel',async()=>{
  for(const file of files(cells))assert.deepEqual((await api.importFile('excel',file))[0].rows,[Object.fromEntries(cells.map(([name,,text])=>[name,text]))]);
});
test('texts, long numbers and times past midnight are the same in both kinds of file',async()=>{
  const list=[['lot',{t:'s',v:'A1',z:'"LOT "@'},'LOT A1'],['suffix',{t:'s',v:'A1',z:'@"-TH"'},'A1-TH'],['hidden',{t:'s',v:'A1',z:';;;'},''],['code',{t:'s',v:'A001',z:'_-* #,##0.00_-;\\-* #,##0.00_-;_-* "-"??_-;_-@_-'},'A001'],['spaces',{t:'s',v:' A 1 ',z:'_-* #,##0_-;_-@_-'},' A 1 '],
    ['serial',{v:2026010200000121},'2026010200000121'],['use by',{v:time(26,0),z:'hh:mm'},'02:00'],['midnight',{v:1,z:'hh:mm'},'00:00'],['packed',{v:day+time(13,44,59.6),z:'dd/mm/yyyy hh:mm:ss'},'2026-01-02 13:45:00'],['growth',{v:-0.05,z:'[>=0]0.0%;[Red]-0.0%'},'-5.0%']];
  for(const file of files(list))assert.deepEqual((await api.importFile('excel',file))[0].rows,[Object.fromEntries(list.map(([name,,text])=>[name,text]))]);
});
test('a column name whose format hides it keeps its text',async()=>{
  for(const bookType of ['xlsx','biff8']){const sheet={'!ref':'A1:A2',A1:{t:'s',v:'code',z:';;;'},A2:{t:'s',v:'A1'}};assert.deepEqual((await api.importFile('excel',XLSX.write({SheetNames:['S'],Sheets:{S:sheet}},{type:'buffer',bookType})))[0].rows,[{code:'A1'}]);}
});
test('dates of a workbook with the 1904 date system are right in both kinds of file',async()=>{
  for(const file of files([['made',{v:day-1462,z:'dd/mm/yyyy'}],['packed',{v:day-1462+time(13,45),z:'m/d/yy h:mm'}],['at',{v:0.5,z:'h:mm'}]],{WBProps:{date1904:true}}))assert.deepEqual((await api.importFile('excel',file))[0].rows,[{made:'2026-01-02',packed:'2026-01-02 13:45:00',at:'12:00'}]);
});
test('built-in formats without a code in the file: a date, such as the Thai number 71, stays a date and a price, number 43, has two decimals',async()=>{
  const [xlsx,xls]=files([['made',{v:day,z:'m/d/yy'}],['packed',{v:day+time(13,45),z:'m/d/yy h:mm'}],['best',{v:day,z:'d-mmm-yy'}],['at',{v:0.5,z:'h:mm'}],['price',{v:1234.5,z:'#,##0.00'}],['cost',{v:0.5,z:'#,##0.00'}],['qty',{v:5,z:'0'}]]).map(file=>XLSX.CFB.read(file,{type:'buffer'}));
  const other={14:71,15:73,20:76,4:43},styles=XLSX.CFB.find(xlsx,'/xl/styles.xml'),used=new Set(),number=id=>{if(other[id])used.add(id);return other[id]??id;};
  styles.content=Buffer.from(Buffer.from(styles.content).toString().replace(/numFmtId="(\d+)"/g,(_,id)=>'numFmtId="'+number(+id)+'"'));assert.equal(used.size,4);used.clear();
  const records=XLSX.CFB.find(xls,'Workbook').content;for(let at=0;at<records.length;at+=4+records.readUInt16LE(at+2))if(records.readUInt16LE(at)===0xE0)records.writeUInt16LE(number(records.readUInt16LE(at+6)),at+6);assert.equal(used.size,4);
  for(const file of [XLSX.CFB.write(xlsx,{type:'buffer',fileType:'zip'}),XLSX.CFB.write(xls,{type:'buffer'})])assert.deepEqual((await api.importFile('excel',file))[0].rows,[{made:'2026-01-02',packed:'2026-01-02 13:45:00',best:'2026-01-02',at:'12:00',price:'1,234.50',cost:'0.50',qty:'5'}]);
});
const workbook=async(values,change)=>{const book=new ExcelJS.Workbook(),sheet=book.addWorksheet('ป้าย & ราคา');sheet.addRow(['kind','value']);for(const [kind,value,numFmt]of values){const row=sheet.addRow([kind,value]);if(numFmt)row.getCell(2).numFmt=numFmt;}change?.(sheet);return new Uint8Array(await book.xlsx.writeBuffer());};
const formula=result=>({formula:'A1',result}),imported=async bytes=>{const [table]=await api.importFile('excel',bytes);return Object.fromEntries(table.rows.map(row=>[row.kind,row.value]));};
test('a formula follows the same rules for its saved result, and one without a saved result is still refused',async()=>{
  assert.deepEqual(await imported(await workbook([['number',formula(12.5),'0.00'],['date',formula(day),'dd/mm/yyyy'],['time',formula(0.5),'h:mm'],['true',formula(true)],['text',formula('A1')],['error',formula({error:'#DIV/0!'})]])),
    {number:'12.50',date:'2026-01-02',time:'12:00',true:'TRUE',text:'A1',error:'#DIV/0!'});
  await assert.rejects(workbook([['none',{formula:'A1'}]]).then(imported),{message:'Excel formula has no saved result. Recalculate and save the workbook first.'});
});
test('0, FALSE and an empty text are saved results of a formula too',async()=>{
  assert.deepEqual(await imported(await workbook([['zero',formula(0),'0.00'],['false',formula(false)],['empty',formula('')],['next','A1']])),{zero:'0.00',false:'FALSE',empty:'',next:'A1'});
});
test('a formula whose text is kept in the shared strings of the file gives that text, not its number in the list',async()=>{
  const sheet={'!ref':'A1:B2',A1:{t:'s',v:'code'},B1:{t:'s',v:'name'},A2:{t:'s',v:'0001'},B2:{t:'s',v:'ชาเขียว',f:'"ชา"&"เขียว"'}};
  assert.deepEqual((await api.importFile('excel',XLSX.write({SheetNames:['S'],Sheets:{S:sheet}},{type:'buffer',bookType:'xlsx',bookSST:true})))[0].rows,[{code:'0001',name:'ชาเขียว'}]);
});
test('a What-If data table gives its saved result, never [object Object]',async()=>{
  const book=XLSX.CFB.read(files([['a',{t:'s',v:'A1',f:'X1'}],['b',{v:12.5,z:'0.00',f:'X1'}]])[0],{type:'buffer'}),sheet=XLSX.CFB.find(book,'/xl/worksheets/sheet1.xml');
  sheet.content=Buffer.from(Buffer.from(sheet.content).toString().replaceAll('<f>X1</f>','<f t="dataTable" ref="A2:B2" dt2D="0" dtr="0" r1="C1"/>'));
  assert.deepEqual((await api.importFile('excel',XLSX.CFB.write(book,{type:'buffer',fileType:'zip'})))[0].rows,[{a:'A1',b:'12.50'}]);
});
test('error cells, rich text, links and merged cells give their text',async()=>{
  const rich={richText:[{text:'ชา'},{font:{bold:true},text:'เขียว'}]};
  const bytes=await workbook([['error',{error:'#N/A'}],['rich',rich],['link',{text:'Q Label',hyperlink:'https://example.com/'}],['price',12.5,'0.00'],['price below',null],['rich again',rich],['rich below',null]],sheet=>{for(const range of ['B5:B6','B7:B8'])sheet.mergeCells(range);});
  assert.deepEqual(await imported(bytes),{error:'#N/A',rich:'ชาเขียว',link:'Q Label',price:'12.50','price below':'12.50','rich again':'ชาเขียว','rich below':'ชาเขียว'});
  const link={l:{Target:'https://example.com/'}};
  assert.deepEqual((await api.importFile('excel',files([['price',{v:12.5,z:'0.00',...link}],['made',{v:day,z:'dd/mm/yyyy',...link}],['name',{t:'s',v:'ชา',...link}]])[0]))[0].rows,[{price:'12.50',made:'2026-01-02',name:'ชา'}]);
});
test('merged cells without a value give empty fields',async()=>{
  assert.deepEqual(await imported(await workbook([['nothing',null],['nothing below',null],['next','A1']],sheet=>sheet.mergeCells('B2:B3'))),{nothing:'','nothing below':'',next:'A1'});
});
// The same workbook in an archive with ZIP64 sizes for every entry, as Apache POI can write it: valid, but SheetJS refuses it.
function zip64(bytes,change=(name,data)=>data){
  const u=(n,size)=>{const b=Buffer.alloc(size);if(size===8)b.writeBigUInt64LE(BigInt(n));else b.writeUIntLE(n,0,size);return b;},files=[],central=[],book=XLSX.CFB.read(bytes,{type:'buffer'});let at=0;
  book.FullPaths.forEach((full,i)=>{
    const {content,size}=book.FileIndex[i],name=Buffer.from(full.replace('Root Entry/',''));if(!size||name.includes('Sh33tJ5'))return;const data=change(String(name),Buffer.from(content)),crc=u(zlib.crc32(data),4),sizes=[u(data.length,8),u(data.length,8)],start=at;
    const local=Buffer.concat([u(0x04034b50,4),u(45,2),u(0,8),crc,u(0xffffffff,4),u(0xffffffff,4),u(name.length,2),u(20,2),name,u(1,2),u(16,2),...sizes,data]);files.push(local);at+=local.length;
    central.push(Buffer.concat([u(0x02014b50,4),u(45,2),u(45,2),u(0,8),crc,u(0xffffffff,4),u(0xffffffff,4),u(name.length,2),u(28,2),u(0,6),u(0,4),u(0xffffffff,4),name,u(1,2),u(24,2),...sizes,u(start,8)]));
  });
  const list=Buffer.concat(central),n=central.length;return new Uint8Array(Buffer.concat([...files,list,u(0x06064b50,4),u(44,8),u(45,2),u(45,2),u(0,4),u(0,4),u(n,8),u(n,8),u(list.length,8),u(at,8),u(0x07064b50,4),u(0,4),u(at+list.length,8),u(1,4),u(0x06054b50,4),u(0,4),u(0xffff,2),u(0xffff,2),u(0xffffffff,4),u(0xffffffff,4),u(0,2)]));
}
test('a workbook that only ExcelJS can read still follows the formats that ExcelJS knows',async()=>{
  const bytes=zip64(await workbook([['code',1,'00000'],['price',12.5,'0.00'],['result',formula(12.5),'0.00'],['calc',0.1+0.2],['date',new Date(Date.UTC(2026,0,2))],['made',day+time(13,45),'dd/mm/yyyy hh:mm'],['time',0.5,'h:mm'],['late',formula(time(26,0)),'hh:mm'],['size',25,'0 "mm"'],['true',true],['error',{error:'#N/A'}],['text','0001'],['lot','A1','"LOT "@']]));
  assert.throws(()=>XLSX.read(bytes,{type:'array'}));
  assert.deepEqual(await imported(bytes),{code:'00001',price:'12.50',result:'12.50',calc:'0.3',date:'2026-01-02',made:'2026-01-02 13:45:00',time:'12:00',late:'02:00',size:'25 mm',true:'TRUE',error:'#N/A',text:'0001',lot:'LOT A1'});
});
test('an archive with ZIP64 sizes is read with the formats that the file holds, not with those that ExcelJS makes of them',async()=>{
  const list=[['less',15,'0\\%'],['half',12.5,'0.0\\%'],['dot',125,'0\\.0'],['size',25,'0\\ \\m\\m'],['real',0.15,'0%'],['lot','A1','"LOT "@']],bytes=zip64(await workbook(list)),[table]=await api.importFile('excel',bytes),copy=bytes.slice();
  assert.deepEqual(await imported(bytes),{less:'15%',half:'12.5%',dot:'12.5',size:'25 mm',real:'15%',lot:'LOT A1'});assert.deepEqual(table.stored,{value:['15','12.5','125','25','0.15','A1']});assert.ok(Buffer.from(bytes).equals(copy));
});
test('an archive that SheetJS cannot read at all, such as one with bytes before it, still follows the formats that ExcelJS knows',async()=>{
  const bytes=new Uint8Array(Buffer.concat([Buffer.from('MZ something'),await workbook([['code',1,'00000'],['time',0.5,'h:mm'],['made',day+time(13,45),'dd/mm/yyyy hh:mm'],['size',25.5,'0.0 "mm"'],['lot','A1','"LOT "@'],['yes',true]])]));
  assert.throws(()=>XLSX.CFB.read(bytes,{type:'buffer'}));const [table]=await api.importFile('excel',bytes);
  assert.deepEqual(await imported(bytes),{code:'00001',time:'12:00',made:'2026-01-02 13:45:00',size:'25.5 mm',lot:'LOT A1',yes:'TRUE'});assert.deepEqual(table.stored,{value:['1','1899-12-30 12:00:00',null,'25.5','A1','true']});
});
test('dates of the 1904 date system are right when only ExcelJS can read the workbook',async()=>{
  const [file]=files([['made',{v:day-1462,z:'dd/mm/yyyy'}],['at',{v:0.5,z:'h:mm'}]],{WBProps:{date1904:true}});
  const bytes=zip64(file,(name,data)=>name==='xl/workbook.xml'?Buffer.from(String(data).replace('date1904="true"','date1904="1"')):data); // as Excel writes it
  assert.deepEqual((await api.importFile('excel',bytes))[0].rows,[{made:'2026-01-02',at:'12:00'}]);
});
test('the bundle that the wizard uses in the window gives the same text',async()=>{
  const context={TextDecoder,TextEncoder,console,setTimeout,clearTimeout,Uint8Array,ArrayBuffer};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../gui/database-import.bundle.js'),'utf8'),context,{timeout:15000});
  for(const file of files(cells))assert.deepEqual(JSON.parse(JSON.stringify((await context.DatabaseImport.importFile('excel',new Uint8Array(file)))[0].rows)),[Object.fromEntries(cells.map(([name,,text])=>[name,text]))]);
});
test('Excel reports ignore an isolated title, binary formatting-only columns and expose separate named tables',async()=>{
  const api=require('../lib/database-import');
  const book=new ExcelJS.Workbook(),report=book.addWorksheet('Report'),sheet=book.addWorksheet('Sheet1');
  report.getCell('A1').value='Stock report';report.getCell('A3').value='code';report.getCell('B3').value='name';report.getCell('A4').value='A1';report.getCell('B4').value='ชา';
  for(const [name,ref,column,value] of [['TableA','A1','code','A1'],['TableB','C1','sku','B1']]){
    sheet.addTable({name,ref,headerRow:true,columns:[{name:column}],rows:[[value]]});
  }
  const tables=await api.importFile('excel',await book.xlsx.writeBuffer());
  assert.equal(tables.find(t=>t.name==='Report').rows[0].code,'A1');
  assert.equal(tables.find(t=>t.name==='TableA').rows[0].code,'A1');
  assert.equal(tables.find(t=>t.name==='TableB').rows[0].sku,'B1');
  const data=XLSX.utils.aoa_to_sheet([['code','name'],['A1','ชา'],[],['A2','กาแฟ']]);data['!ref']='A1:D4';
  const binary=XLSX.write({SheetNames:['S'],Sheets:{S:data}},{type:'buffer',bookType:'xls'});
  assert.deepEqual((await api.importFile('excel',binary))[0].rows.map(r=>r.code),['A1','','A2']);
});
