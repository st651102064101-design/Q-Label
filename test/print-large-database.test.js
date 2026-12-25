'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const FontPolicy=require('../gui/font-policy');
const {buildZpl}=require('../lib/zpl');

// Every printed page asks for the fonts of the label. A label keeps the records of its database several times,
// so looking for fonts in them made 3,000 pages take minutes.
const untouched=()=>new Proxy([{code:'0001'}],{ownKeys(){throw Error('the records were searched');},get(){throw Error('the records were searched');}});
const label=()=>({name:'x',width_mm:50,height_mm:30,dpi:203,elements:[{id:'a',type:'text',x_mm:1,y_mm:1,text:'0001',font_size:10,font_family:'BarTender Sans'}],
  data_sources:{code:{type:'table',column:'code',rows:untouched(),stored:untouched()}},sourceDefinitions:{s:{id:'s',kind:'legacy',config:{source:{rows:untouched()}}}},
  database_connection:{name:'c',rows:untouched()},database_connections:[{name:'c',rows:untouched(),tables:untouched()}]});

test('the records of a database are not searched for fonts, the objects are',()=>{
  const template=label(),clean=FontPolicy.sanitize(template);
  assert.equal(clean.elements[0].font_family,'Arial');
  assert.equal(clean.data_sources,template.data_sources);assert.equal(clean.database_connections,template.database_connections);
  assert.equal(template.elements[0].font_family,'BarTender Sans','the label itself stays');
});
test('a page is drawn without looking at the records',()=>{assert.match(String(buildZpl(label(),[{}])),/0001/);});
test('a column with the name font_family keeps its data',()=>{
  const rows=[{font_family:'BarTender Sans'}],template={elements:[],data_sources:{f:{type:'table',column:'font_family',rows}}};
  assert.equal(FontPolicy.sanitize(template),template);assert.equal(rows[0].font_family,'BarTender Sans');
});
test('fonts of table cells, pages and nested objects are still replaced',()=>{
  const clean=FontPolicy.sanitize({pages:[{elements:[{type:'table',cells:[[{font_family:'Seagull Mono'}]]}]}],elements:[{type:'group',elements:[{symbol_font:'BarTender'}]}]});
  assert.equal(clean.pages[0].elements[0].cells[0][0].font_family,'Arial');assert.equal(clean.elements[0].elements[0].symbol_font,'Arial');
});
