'use strict';
// A label from before several connections could be used has fields with names of their own, such as Item for the column code. When it is opened, a field gets the name of its column.
// Only texts of the page on screen followed: a barcode, a table cell or an object on another page asked for the old name and stayed empty.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const Model=require('../gui/source-model'),{preparePrintJobAsync}=require('../lib/print-job'),copy=value=>JSON.parse(JSON.stringify(value));
const renderer=fs.readFileSync(require.resolve('../gui/renderer'),'utf8'),start=renderer.indexOf('function migrateDatabaseFieldAliases('),code=renderer.slice(start,renderer.indexOf('\n}',start)+2);
const open=label=>{const context={window:{SourceModel:Model},template:copy(label)};vm.runInNewContext(code+';changed=migrateDatabaseFieldAliases(template)',context);return {label:copy(context.template),changed:context.changed};};
const rows=[{code:'0001',name:'ชา'},{code:'0002',name:'กาแฟ'}],field=column=>({category:'Database Fields',type:'table',column,row:'auto',rows}),bars=text=>({type:'image',x_mm:2,y_mm:2,width_mm:50,height_mm:12,bitmap_width:1,bitmap_height:1,bitmap_hex:'00',barcode_spec:{bcid:'code128',text,show_text:false}});
const old=more=>({name:'Box',width_mm:60,height_mm:30,dpi:203,values:{Item:'0001'},field_meta:{Item:{label:'Item no.'}},data_sources:{Item:field('code'),Product:field('name'),both:{category:'Named Data Sources',type:'entry',value:'{{Item}} {{Product}}'}},
  database_connection:{type:'text',fileName:'box.csv',tables:[{name:'Records'}],tableIndex:0,fields:{Item:'code',Product:'name'}},elements:[{id:'t',type:'text',text:'No. {{Item}}'},{id:'b',...bars('{{ Item }}')},{id:'l',type:'image',table_model:{rows:[6],columns:[25],values:[['{{Product}}']]}}],...more});

test('every object of every page follows the names of the columns',()=>{
  const page=(...elements)=>({design:{elements}}),first=old().elements,{label,changed}=open(old({template_page_active:0,template_pages:[page(...first),page({id:'x',type:'text',text:'{{Product}}'},{id:'y',...bars('{{Item}}')})]}));
  assert.equal(changed,true);assert.deepEqual(label.database_connection.fields,{code:'code',name:'name'});assert.deepEqual(Object.keys(label.data_sources),['code','name','both']);assert.equal(label.data_sources.both.value,'{{code}} {{name}}');
  assert.deepEqual([label.values,label.field_meta],[{code:'0001'},{code:{label:'Item no.'}}]);
  for(const elements of [label.elements,label.template_pages[0].design.elements])assert.deepEqual([elements[0].text,elements[1].barcode_spec.text,elements[2].table_model.values],['No. {{code}}','{{ code }}',[['{{name}}']]]);
  assert.deepEqual(label.template_pages[1].design.elements.map(e=>e.barcode_spec?.text??e.text),['{{name}}','{{code}}']);assert.equal(open(label).changed,false);
});
test('such a label prints its records, also when it was saved with the source model',async()=>{
  for(const before of [old(),Model.migrate(old())]){
    const {label}=open(before),job=await preparePrintJobAsync({template:label,data:{...label.values},rows,connection:{type:'printer',printer:'Test'}},{},{previewOnly:true});
    const shown=job.dataList.map(data=>[require('../gui/object-data').resolve(label.elements[0],data),require('../gui/object-data').resolve(label.elements[1],data)]);
    assert.deepEqual(shown,[['No. 0001','0001'],['No. 0002','0002']],String(before.dataSourceSchemaVersion));
  }
});
test('a name that another source has is not taken',()=>{
  const before=Model.migrate(old());before.sourceDefinitions.fixed={id:'fixed',name:'code',kind:'embedded',config:{value:'ACME'}};
  const {label}=open(before);assert.deepEqual(label.database_connection.fields,{code_2:'code',name:'name'});assert.equal(label.elements[1].barcode_spec.text,'{{ code_2 }}');
});
