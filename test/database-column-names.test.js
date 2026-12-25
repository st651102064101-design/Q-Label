'use strict';
// A label names its fields with Latin letters, digits, _ . and - only. The columns of a file may be named in any language.
const test=require('node:test'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom'),fs=require('node:fs'),path=require('node:path');
const api=require('../lib/database-import');
const names=(columns,options)=>Object.entries(api.createSources({name:'Records',columns,rows:[Object.fromEntries(columns.map((c,i)=>[c,String(i)]))]},columns,options)).map(([name,source])=>[name,source.column]);
test('a file with several Thai column names can be connected, each field named by the place of its column',async()=>{
 const wizard=new api.Wizard();wizard.select('text');wizard.next();wizard.load(await api.importFile('text',new TextEncoder().encode('รหัส,ชื่อสินค้า,ราคา\nA1,ชาเขียว,12.50\n')),'สินค้า.csv');wizard.next();
 const sources=wizard.finish({},{});assert.deepEqual(Object.entries(sources).map(([name,source])=>[name,source.column,source.rows[0][source.column]]),[['Field_1','รหัส','A1'],['Field_2','ชื่อสินค้า','ชาเขียว'],['Field_3','ราคา','12.50']]);
 assert.deepEqual(names(['code','ชื่อ','ราคา']),[['code','code'],['Field_2','ชื่อ'],['Field_3','ราคา']]);assert.deepEqual(names(['รหัส','ชื่อ'],{prefix:'p_'}),[['p_Field_1','รหัส'],['p_Field_2','ชื่อ']]);
});
test('the place counts in the file, not among the chosen columns, so the names stay when another column is left out',()=>{
 const table={name:'Records',columns:['รหัส','ชื่อ','ราคา'],rows:[]};assert.deepEqual(Object.keys(api.createSources(table,['ชื่อ','ราคา'])),['Field_2','Field_3']);
});
test('columns whose names become the same get a number instead of stopping the wizard',()=>{
 assert.deepEqual(names(['Item No','Item_No','item no','Item_No_2']),[['Item_No_3','Item No'],['Item_No','Item_No'],['item_no','item no'],['Item_No_2','Item_No_2']]);
 assert.deepEqual(names(['ชื่อ','Field_1','2025','2026']),[['Field_1_2','ชื่อ'],['Field_1','Field_1'],['Field_3','2025'],['Field_4','2026']]);
 assert.deepEqual(names(['ชื่อ (TH)','ชื่อ (EN)','Größe']),[['field_TH_','ชื่อ (TH)'],['field_EN_','ชื่อ (EN)'],['Gr__e','Größe']]);
});
test('a name that the label already uses is still refused',()=>{
 assert.throws(()=>api.createSources({name:'Records',columns:['code'],rows:[]},['code'],{},{code:{}}),/already exists/);assert.throws(()=>api.createSources({name:'Records',columns:['constructor'],rows:[]},['constructor']),/invalid/);
});
test('the sidebar tells which Thai column a field shows, other fields keep their short label',()=>{
 const dom=new JSDOM('<div id="sidebarDataFields"></div>',{runScripts:'outside-only',pretendToBeVisual:true}),w=dom.window;
 try{
  const field=column=>({category:'Database Fields',type:'table',column,row:'auto',rows:[{[column]:'A1'}]});
  w.editing={data_sources:{Field_1:field('รหัสสินค้า'),field_TH_:field('ชื่อ (TH)'),code:field('code'),Item_No:field('Item No'),gone:{category:'Database Fields',type:'database-missing',rows:[]}},elements:[]};w.settings={};w.ResizeObserver=class{observe(){} disconnect(){}};w.placeholderNames=()=>[];
  for(const file of ['print-job-fields','data-sources'])w.eval(fs.readFileSync(path.join(__dirname,'../gui',file+'.js'),'utf8'));
  assert.deepEqual([...w.document.querySelectorAll('[data-group="Database Fields"] .source-item')].map(b=>[b.dataset.sourceField,b.querySelector('.source-marquee-text').textContent]),[['Field_1','Field_1 · รหัสสินค้า'],['field_TH_','field_TH_ · ชื่อ (TH)'],['code','code'],['Item_No','Item_No'],['gone','gone']]);
 }finally{dom.window.close();}
});
