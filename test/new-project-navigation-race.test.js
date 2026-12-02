const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('a slow previous project load cannot replace a newly finished draft',async()=>{
 const src=fs.readFileSync(require.resolve('../gui/renderer'),'utf8');
 const wizard=fs.readFileSync(require.resolve('../gui/new-label-wizard'),'utf8');
 assert.match(wizard,/window\.__qlabelNavigationGeneration\s*=\s*\(window\.__qlabelNavigationGeneration\|\|0\)\+1;\s*current=\{name:tpl\.name,file:null/,'finishing the wizard invalidates pending loads before installing the new draft');
 const start=src.indexOf('async function selectTemplate('),end=src.indexOf('\nfunction isLabelDocumentLaunchPresentation(',start);
 let resolveLoad;const pending=new Promise(resolve=>{resolveLoad=resolve;});
 const projects=[{file:'old.qlabel',name:'Old',editable:true},{file:'other.qlabel',name:'Other',editable:true}];
 const c={window:{zebra:{loadTemplateRaw:()=>pending,saveSettings:async()=>{}},getCloseState:()=>({dirty:false}),hideProjectHome(){},PrintGeometry:{normalizeTemplate:x=>x}},findTemplateByFile:f=>projects.find(p=>p.file===f),reopenSameProjectIfActive:()=>false,dismissStartupPresentation(){},el:()=>({style:{}}),isSameProjectFile:(a,b)=>a===b,rememberPrintPage(){},applyProjectPrinter(){},setPreviewLoading(){},startupRequest:async(_s,f)=>f(),current:projects[1],editing:{name:'Other'},templates:projects,importedRows:null,csvRaw:null,console};
 Object.assign(c,{rememberRecentTemplate(){},getConnection(){},seedTemplateValues(){},renderTemplateList(){},defaultCopies:1,applyPrintPage(){},openEditor(raw){c.editing=raw;},ensureEditorPreviewVisible(){},editRevisions:[],restoreEditHistory(){},recordEditRevision(){}});
 vm.runInNewContext(src.slice(start,end),c);
 const loading=c.selectTemplate('old.qlabel');
 // The wizard finishes while the old project's data is still in flight.
 c.window.__qlabelNavigationGeneration=(c.window.__qlabelNavigationGeneration||0)+1;c.current={file:null,name:'New'};c.editing={name:'New',elements:[]};
 resolveLoad({name:'Old',elements:[{text:'old artwork'}]});
 assert.equal(await loading,false);assert.equal(c.current.file,null);assert.equal(c.editing.name,'New');
});
