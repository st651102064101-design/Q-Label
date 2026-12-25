'use strict';
// Types in Database Setup decide how values are compared and sorted. They must not change the characters of a value:
// opening Database Setup and closing it again, or Refresh, used to turn 12.50 into 12.5 and 106141412345678908 into 106141412345678910.
const test=require('node:test'),assert=require('node:assert/strict');
const {query,infer}=require('../gui/database-engine');
const records=[
  {code:'00001',sscc:'106141412345678908',price:'12.50',ratio:'1.10',qty:'5'},
  {code:'00002',sscc:'106141412345678915',price:'8.00',ratio:'1.1',qty:'12'},
  {code:'00003',sscc:'106141412345678922',price:'100.00',ratio:'2.00',qty:''},
];
const text=rows=>rows.map(row=>Object.fromEntries(Object.entries(row).map(([key,value])=>[key,String(value??'')])));
const connection=extra=>({name:'Records',tables:[{name:'Records',columns:Object.keys(records[0]),rows:structuredClone(records)}],tableIndex:0,...extra});

test('records come back with the characters of the source',async()=>{
  assert.deepEqual(text((await query(connection())).rows),records);
});
test('a chosen number type does not change the characters either',async()=>{
  const fieldTypes={sscc:'Integer',price:'Number',ratio:'Number',qty:'Integer'};
  assert.deepEqual(text((await query(connection({fieldTypes}))).rows),records);
  await assert.rejects(()=>query(connection({fieldTypes:{code:'Integer',price:'Integer'}})),/Invalid Integer value: 12\.50/);
});
test('filters and sorting still compare prices as numbers',async()=>{
  const filter={mode:'and',conditions:[{field:'price',operator:'gt',value:'9'}]};
  assert.deepEqual((await query(connection({filter,sort:[{field:'price',descending:true}]}))).rows.map(row=>row.price),['100.00','12.50']);
  assert.deepEqual((await query(connection({sort:[{field:'price'}]}))).rows.map(row=>row.price),['8.00','12.50','100.00']);
});
test('a SQL statement returns the characters of the source and still calculates',async()=>{
  const {rows}=await query(connection({sql:'SELECT code, price, qty*2 AS twice FROM "Records" WHERE price > 9 ORDER BY price DESC'}));
  assert.deepEqual(rows.map(row=>[row.code,row.price]),[['00003','100.00'],['00001','12.50']]);assert.equal(rows[1].twice,10);
});
test('a number with more than 15 digits is a code: every digit counts in a filter',async()=>{
  assert.equal(infer(['106141412345678908']),'Text');assert.equal(infer(['0.1234567890123456']),'Number');assert.equal(infer(['123456789012345']),'Integer');assert.equal(infer(['12.50','8']),'Number');
  const filter={conditions:[{field:'sscc',operator:'eq',value:'106141412345678908'}]};
  assert.deepEqual((await query(connection({filter}))).rows.map(row=>row.code),['00001']);
});
test('combined records and aliases keep the characters',async()=>{
  const {rows}=await query(connection({fieldAliases:{price:'Price'},recordsPerItem:{maximum:3,combineField:'Price',separator:'/'}}));
  assert.equal(rows[0]['Price [+]'],'12.50/8.00/100.00');assert.equal(String(rows[0]['Price [2]']),'8.00');
});
