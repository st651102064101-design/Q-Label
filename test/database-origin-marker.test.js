const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');
function fixture(template){const dom=new JSDOM('',{runScripts:'outside-only'}),w=dom.window;w.editing=template;const source=fs.readFileSync(require.resolve('../gui/renderer'),'utf8'),start=source.indexOf('function databaseFieldsUsedBy('),end=source.indexOf('\nfunction drawEditorCanvas(',start);w.eval(source.slice(start,end));return w;}
test('detects direct imported database field tokens',()=>{const w=fixture({database_connection:{fields:{SKU:{}}},elements:[]});assert.deepEqual([...w.databaseFieldsUsedBy({text:'{{SKU}}'})],['SKU']);});
test('detects database fields mixed with ordinary text',()=>{const w=fixture({database_connection:{fields:{SKU:{}}},elements:[]});assert.deepEqual([...w.databaseFieldsUsedBy({text:'Item {{SKU}}'})],['SKU']);});
test('does not mark embedded, date, or constant sources as database fields',()=>{const w=fixture({database_connection:{fields:{SKU:{}}},data_sources:{Date:{type:'date'},Fixed:{type:'constant',value:'{{SKU}}'}},elements:[]});assert.deepEqual([...w.databaseFieldsUsedBy({text:'{{Date}} {{Fixed}}'})],[]);});
test('follows object value references into database-bound text',()=>{const w=fixture({database_connection:{fields:{SKU:{}}},data_sources:{'object.0':{type:'object',index:0}},elements:[{text:'{{SKU}}'}]});assert.deepEqual([...w.databaseFieldsUsedBy({text:'{{object.0}}'})],['SKU']);});
test('marks a barcode from "Choose a barcode", and an object that shows a text whose place has changed',()=>{
 const Model=require('../gui/source-model'),document=Model.migrate({width_mm:50,height_mm:30,database_connection:{fields:{SKU:'SKU'}},elements:[{id:'n',type:'text',text:'note'},{id:'s',type:'text',text:'{{SKU}}'},{id:'p',type:'text',text:'plain'},{id:'r',type:'text',text:'{{object.1}}'},{id:'c',type:'image',barcode_spec:{symbology:'code128',text:'{{SKU}}'}}]}),w=fixture(document);w.SourceModel=Model;
 const marks=()=>document.elements.map(element=>[element.id,...w.databaseFieldsUsedBy(element)]);
 assert.deepEqual(marks(),[['n'],['s','SKU'],['p'],['r','SKU'],['c','SKU']]);
 document.elements.splice(0,1);Model.reconcileInPlace(document);assert.deepEqual(marks(),[['s','SKU'],['p'],['r','SKU'],['c','SKU']]);
});
test('does not mark objects with no field tokens',()=>{const w=fixture({database_connection:{fields:{SKU:{}}},elements:[]});assert.deepEqual([...w.databaseFieldsUsedBy({text:'Printed label'})],[]);});
test('source marker is a compact icon only, titled, and visible for selected or hovered objects',()=>{const renderer=fs.readFileSync(require.resolve('../gui/renderer'),'utf8'),styles=fs.readFileSync(require.resolve('../gui/index.html'),'utf8');assert.match(renderer,/source-origin-badge/);assert.match(renderer,/Database: '\+fields\.join/);assert.match(renderer,/setAttribute\('width','2\.5'\)/);assert.doesNotMatch(renderer,/textContent='DB'/);assert.match(styles,/is-selected \.source-origin-badge/);assert.match(renderer,/clearEditorOverlayChrome[\s\S]{0,180}\.source-origin-badge/);assert.match(styles,/is-selected \.source-origin-badge,[\s\S]{0,80}\{display:block\}/);assert.match(styles,/is-source-hover \.source-origin-badge/);});
test('a catalog barcode set via Database Field retains its origin badge without a token',()=>{
 const w=fixture({database_connection:{fields:{SKU:'SKU'}},sourceDefinitions:{d:{kind:'database',config:{field:'SKU'}}}});
 assert.deepEqual([...w.databaseFieldsUsedBy({dataSourceRefs:['d'],barcode_spec:{text:'00000'}})],['SKU']);
});
