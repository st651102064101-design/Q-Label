'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),api=require('../lib/database-import');
test('Text large-file path retains wide quoted/unquoted fields and escaped quotes',()=>{
 const long='a'.repeat(150000),quoted=('ชา\r\n"x";|,').repeat(1000);
 const text='code,note,quoted\r\n0001,'+long+',"'+quoted.replaceAll('"','""')+'"\r\n';
 assert.deepEqual(api.parseText(text).rows,[{code:'0001',note:long,quoted}]);
});
test('Text row limit stops before parsing invalid trailing data after the first excess record',()=>{
 assert.throws(()=>api.parseText('code\n'+'0001\n'.repeat(10001)+'bad"quote'),/10,000/);
});
test('Text span parsing retains generated CSV strings across each existing delimiter',()=>{
 const values=['',' ','0001','ชา','line\r\nnext','a"b','a,b;c|d\tvalue'];
 for(const delimiter of [',',';','\t','|']){
  const rows=Array.from({length:150},(_,i)=>({code:values[i%values.length],note:values[(i*3+1)%values.length]}));
  const quote=v=>'"'+v.replaceAll('"','""')+'"';
  const text='code'+delimiter+'note\r\n'+rows.map(r=>quote(r.code)+delimiter+quote(r.note)).join('\r\n');
  assert.deepEqual(api.parseText(text,{delimiter}).rows,rows);
 }
});
