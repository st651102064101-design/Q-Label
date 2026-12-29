'use strict';
// The SVG export and the picture in the History show the label with its values. A field in a barcode from "Choose a barcode" has to be encoded
// for them first; without that the barcode was a white square and the texts showed {{field}}.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{JSDOM}=require('jsdom');
const Model=require('../gui/source-model'),Engine=require('../gui/data-source-engine'),{collectInputs}=require('../lib/source-adapters'),{encode}=require('../lib/barcode-catalog');
const renderer=fs.readFileSync(require.resolve('../gui/renderer'),'utf8');
function functions(...names){return names.map(name=>{const start=renderer.search(new RegExp('^(?:async )?function '+name+'\\(','m'));assert.ok(start>=0,name+' exists');const end=renderer.indexOf('\n}',start),line=renderer.indexOf('\n',start);return renderer.slice(start,renderer.slice(start,line).trimEnd().endsWith('}')?line:end+2);}).join('\n');}
const spec=text=>({bcid:'code128',text,show_text:false}),V='106141412345678908';
async function label(text='{{sscc}}'){const made=await encode(spec('12345678'));return {name:'case',width_mm:60,height_mm:30,dpi:203,values:{sscc:V},elements:[{id:'b',type:'image',label:'Case code',x_mm:2,y_mm:2,width_mm:50,height_mm:12,bitmap_width:made.bitmap_width,bitmap_height:made.bitmap_height,bitmap_hex:made.bitmap_hex,barcode_spec:spec(text)},{id:'t',type:'text',text:'T {{sscc}}',x_mm:2,y_mm:20,height_mm:3}]};}
function app(editing,more={}){
  const saved=[],drawn=[],status=[],context={editing,rawTemplate:null,settings:{},databasePreviewRecord:0,qrCache:{},structuredClone,saved,drawn,status,el:()=>({style:{display:''},value:''}),t:(key,o)=>key+(o?.e||''),readEditorIntoDraft(){},collectData:()=>({...context.editing.values}),collectEnabledIndices:()=>null,setEditorStatus:(...args)=>status.push(args),document:new JSDOM('').window.document,
    window:{SourceModel:Model,DataSourceEngine:Engine,ObjectData:require('../gui/object-data'),LabelPreview:{renderPreviewSVG(template,data){drawn.push({template,data});return '<svg ></svg>';}},zebra:{saveFile:async file=>{saved.push(file);return {canceled:false,path:file.defaultName};},prepareSourceInputs:async({template,context:c})=>{try{return {ok:true,inputs:await collectInputs(template,{...c,mode:'preview'})};}catch(error){return {ok:false,error:error.message};}}}},...more};
  vm.createContext(context);vm.runInContext(functions('placeholderNames','sampleData','preparedValues','exportTemplateSVG','historyPreviewTemplate','captureHistoryPreview','recordHistory'),context);return context;
}
const shown=({template,data})=>({text:require('../gui/object-data').resolve(template.elements[1],data),bars:require('../gui/object-data').artwork(template.elements[0],data).bitmap_hex});

test('an exported SVG shows the value of a field in the text and in the barcode',async()=>{
  const document=Model.migrate(await label()),w=app(document);await w.exportTemplateSVG();
  assert.equal(w.saved.length,1);assert.deepEqual(shown(w.drawn[0]),{text:'T '+V,bars:(await encode(spec(V))).bitmap_hex});
});
test('a barcode that cannot be encoded stops the SVG export with the reason',async()=>{
  const document=await label();Object.assign(document.elements[0].barcode_spec,{bcid:'ean13'});const w=app(Model.migrate(document));await w.exportTemplateSVG();
  assert.equal(w.saved.length,0);assert.match(w.status[0].join(' '),/err.*EAN-13/);
});
test('an SVG with a value that cannot be used is written only when the user wants it',async()=>{
  for(const answer of [false,true]){
    const document=Model.migrate(await label());document.sourceDefinitions[document.elements[1].dataSourceRefs[0]]={id:document.elements[1].dataSourceRefs[0],kind:'file',name:'',config:{path:require('node:path').join(__dirname,'no such file.txt')},transforms:[],dataType:{kind:'text'}};
    const w=app(document),asked=[],Problems=require('../gui/source-problems');w.window.SourceProblems={...Problems,ask:async notice=>{asked.push(notice);return answer;}};await w.exportTemplateSVG();
    assert.equal(asked.length,1);assert.match(asked[0].title,/cannot be used/);assert.match(asked[0].items[0],/^File not found: .*no such file\.txt/);assert.equal(asked[0].confirmLabel,'Export anyway');assert.equal(w.saved.length,answer?1:0);
    // An object that this record does not print is not in the file either.
    asked.length=0;w.collectEnabledIndices=()=>[0];await w.exportTemplateSVG();assert.deepEqual(asked,[]);
  }
});
test('an exported SVG of a label without prepared sources shows the record of the design view',async()=>{
  const document={name:'x',width_mm:60,height_mm:30,dpi:203,values:{},data_sources:{code:{category:'Database Fields',type:'table',column:'code',row:'auto',rows:[{code:'A1'},{code:'A2'}]}},elements:[{type:'box'},{type:'text',text:'T {{code}}'}]};
  const w=app(document);w.databasePreviewRecord=1;await w.exportTemplateSVG();assert.equal(require('../gui/object-data').resolve(document.elements[1],w.drawn[0].data),'T A2');
});

function historyApp(){
  const w=app(null,{history:[],HISTORY_LIMIT:300,HISTORY_PREVIEWS:20,current:{name:'case'},renderHistory(){},ensureQR:async()=>{},qrValuesOf:()=>[],dmValuesOf:()=>[],Blob:class{},URL:{createObjectURL:()=>'blob:',revokeObjectURL(){}},Image:class{set src(value){setImmediate(()=>this.onload());}},Date});
  w.window.zebra.saveSettings=()=>{};w.document.createElement=()=>({getContext:()=>({fillRect(){},drawImage(){}}),toDataURL:()=>'data:image/jpeg;base64,AA=='});return w;
}
test('the History keeps the picture that was printed',async()=>{
  const w=historyApp(),template=Model.migrate(await label()),picture={width_mm:60,height_mm:30,elements:[{type:'image',bitmap_hex:'ff'}]};
  await w.recordHistory({template,data:{sscc:V},recordTemplates:[{data:{},template:picture},{data:{},template:{}}],enabledIndices:[0]},2);
  assert.equal(w.drawn.length,1);assert.deepEqual(JSON.parse(JSON.stringify(w.drawn[0].template.elements)),picture.elements);assert.equal(w.history[0].preview,'data:image/jpeg;base64,AA==');
  assert.equal(w.history[0].payload.recordTemplates,undefined);assert.equal(w.history[0].payload.template,template,'printing again uses the label, not the picture');
});
test('a label that was sent without a picture is drawn with the values of its first record',async()=>{
  const w=historyApp();await w.recordHistory({template:Model.migrate(await label()),data:{},rows:[{sscc:V},{sscc:'1'}]},2);
  assert.deepEqual(shown(w.drawn[0]),{text:'T '+V,bars:(await encode(spec(V))).bitmap_hex});
});
test('design and SVG render the selected or fixed record in the encoded bars despite saved values', async()=>{
  const rows=[{sscc:'1111111111111'},{sscc:'3333333333333'}];
  for(const row of ['auto',0])for(const saved of ['2222222222222','']){
    const doc=Model.migrate({...await label('0000000000000'),values:{sscc:saved},database_connection:{id:'c',fields:{sscc:'sscc'},rows},data_sources:{sscc:{type:'table',rows,row,column:'sscc',connectionId:'c'}}});
    const id=doc.elements[0].dataSourceRefs[0];doc.sourceDefinitions[id]={...doc.sourceDefinitions[id],kind:'database',config:{field:'sscc'}};
    const w=app(doc);w.databasePreviewRecord=1;vm.runInContext(functions('collectData'),w);
    const ready=new Promise(resolve=>{w.window.SourcePreview=require('../gui/source-preview').create({collectInputs,onReady:resolve});});
    w.sampleData(doc);await ready;
    const canvas=w.sampleData(doc),value=rows[row==='auto'?1:row].sscc,expected=(await encode(spec(value))).bitmap_hex;
    await w.exportTemplateSVG();
    for(const data of [canvas,w.drawn[0]?.data]){
      assert.equal(data?.['$qlabel.sources']?.objects.b.text,value);
      assert.ok(require('../gui/object-data').artwork(doc.elements[0],data).bitmap_hex===expected,'barcode pixels must encode '+value);
    }
  }
});
