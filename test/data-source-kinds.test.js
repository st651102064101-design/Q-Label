'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const Model=require('../gui/source-model'),Resolver=require('../gui/source-resolver');
const doc=(source,extra={})=>{let n=0;const made=Model.migrate({...extra,elements:[{type:'text',text:'x'}]},{newId:()=>`s${++n}`});Object.assign(made.sourceDefinitions[made.elements[0].dataSourceRefs[0]],source);return made;};
const text=(made,context={})=>{const result=Resolver.evaluateDocument(made,context);return result.diagnostics[0]?.code||result.objects[made.elements[0].id].text;};
const connection={type:'csv',fields:{stock:'name'},rows:[{sku:'A-001',name:'กล่อง'},{sku:'A-002',name:'Tape'}]};

test('a Table Data Field made in the type wizard reads the connected table',()=>{
  const made=doc({kind:'table',config:{column:'name',row:'auto'}},{database_connection:connection});
  assert.equal(text(made,{recordIndex:0}),'กล่อง');assert.equal(text(made,{recordIndex:1}),'Tape');
  assert.equal(text(doc({kind:'table',config:{column:'stock',row:'auto'}},{database_connection:connection}),{recordIndex:1}),'Tape','by the name of the field');
  assert.equal(text(doc({kind:'table',config:{column:'sku',row:'auto'}},{database_connections:[{id:'other',rows:[{x:1}]},connection]}),{recordIndex:1}),'A-002','the connection that has the column');
});
test('a Table Data Field without a table or column still says so',()=>{
  assert.equal(text(doc({kind:'table',config:{column:'name',row:'auto'}})),'record-bounds');
  assert.equal(text(doc({kind:'table',config:{column:'none',row:'auto'}},{database_connection:connection})),'missing-field');
});
test('a new Clock source starts as a readable date, not as the UTC text of the computer',()=>{
  const ui=fs.readFileSync(path.join(__dirname,'..','gui','object-data-sources-ui.js'),'utf8'),body=/function replaceKind\(source,kind\)\{.*\}/.exec(ui)[0];
  const replaceKind=Function(body+';return replaceKind;')(),source={kind:'embedded',config:{value:''}};replaceKind(source,'clock');
  assert.equal(text(doc(source),{now:new Date(2026,11,28,16,41).getTime()}),'28/12/2026');
  replaceKind(source,'embedded');assert.deepEqual(source.dataType,{kind:'text'});
});
