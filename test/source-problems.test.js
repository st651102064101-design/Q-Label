'use strict';
// A value that cannot be read: which object, why in plain words, and the question before the user leaves it like that.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const Problems=require('../gui/source-problems'),Engine=require('../gui/data-source-engine'),Model=require('../gui/source-model'),Preview=require('../gui/source-preview');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');

const source=(id,kind,config,more={})=>[id,{id,kind,name:'',config,dataType:{kind:'text'},transforms:[],...more}];
const label=(definitions,elements,more={})=>({dataSourceSchemaVersion:1,sourceDocumentId:'doc',width_mm:50,height_mm:30,sourceDefinitions:Object.fromEntries(definitions),elements:elements.map((element,at)=>({id:'o'+(at+1),type:'text',label:'Text '+(at+1),text:'OLD',sourceTextSnapshot:'OLD',x_mm:1,y_mm:1,...element})),...more});
const evaluate=(document,context={})=>Engine.resolve(document,{},{mode:'preview',design:true,...context});
const noPlant='This PC has no global field "Plant". Choose another one in Field Name.';

test('a value that cannot be read is found with its object, its source and the reason',()=>{
  const document=label([source('a','embedded',{value:'A'}),source('g','global',{key:'Plant'}),source('n','named',{definitionId:'g'})],[{dataSourceRefs:['a']},{dataSourceRefs:['a','g']},{dataSourceRefs:['a','n'],label:''}]);
  assert.deepEqual(Problems.find(document,evaluate(document)).map(({objectId,index,name,source,definitionId,message})=>[objectId,index,name,source,definitionId,message]),[
    ['o2',1,'Text 2',1,'g',noPlant],
    ['o3',2,'Object 3',1,'g',noPlant],
  ],'the place is the one in the object, also when that source only shows another one');
  assert.deepEqual(Problems.find(document,evaluate(document,{globals:{Plant:'BKK'}})),[]);
});

test('objects that are not printed, or that have no data source, are not a problem',()=>{
  const document=label([source('g','global',{key:'Plant'})],[{dataSourceRefs:['g'],enabled:false},{type:'box',text:undefined}]);
  assert.deepEqual(Problems.find(document,evaluate(document)),[]);
  assert.deepEqual(Problems.find(document,{}),[]);assert.deepEqual(Problems.find(null,null),[]);
});

test('a source that only decides whether an object is printed is a problem of that object',()=>{
  const rule=sourceId=>({mode:'source',sourceId,operator:'equals',value:'A'});
  const document=label([source('a','embedded',{value:'A'}),source('g','global',{key:'Plant'},{name:'Where'})],[{dataSourceRefs:['a']},{type:'box',text:undefined,label:'Frame',print_when:rule('g')},{dataSourceRefs:['a'],print_when:rule('a')}]);
  assert.deepEqual(Problems.find(document,evaluate(document)).map(problem=>[problem.name,problem.source,problem.message]),[['Frame',-1,'Print when: '+noPlant]]);
});

test('when the label cannot be evaluated at all, every object with a data source has that reason',()=>{
  const document=label([source('a','embedded',{value:'A'})],[{dataSourceRefs:['a']},{type:'box',text:undefined}]);
  assert.deepEqual(Problems.find(document,{'$qlabel.failure':'Something else is wrong.'}).map(problem=>[problem.objectId,problem.message]),[['o1','Something else is wrong.']]);
});

test('the reasons are plain words that say what to do, without error codes, ids or the word undefined',()=>{
  const document=label([source('s','object',{objectId:'o1'},{name:'Total'})],[{dataSourceRefs:['s']}],{database_connection:{fields:{},rows:[]}});
  const says={
    "ENOENT: no such file or directory, stat 'D:\\gone\\it's here.txt'":"File not found: D:\\gone\\it's here.txt. Check its name, folder and drive, or choose another file.",
    "ENOTDIR: not a directory, stat 'D:\\a.txt\\b.txt'":'File not found: D:\\a.txt\\b.txt. Check its name, folder and drive, or choose another file.',
    "EPERM: operation not permitted, stat 'D:\\secret.txt'":'Windows does not allow Q-Label to use this file: D:\\secret.txt. Ask for access to it, or choose another file.',
    "EPERM: operation not permitted, rename 'C:\\list.json.1.tmp' -> 'C:\\list.json'":'Windows does not allow Q-Label to use this file: C:\\list.json. Ask for access to it, or choose another file.',
    "EACCES: permission denied, open 'D:\\secret.txt'":'Windows does not allow Q-Label to use this file: D:\\secret.txt. Ask for access to it, or choose another file.',
    "EBUSY: resource busy or locked, open 'D:\\open.txt'":'Another program is using this file: D:\\open.txt. Close it there.',
    'EBUSY: resource busy or locked, read':'Another program is using this file. Close it there.',
    "UNKNOWN: unknown error, stat '\\\\server\\share\\a.txt'":'Q-Label cannot reach this file: \\\\server\\share\\a.txt. Check that its server or drive is connected.',
    "ENOENT: no such file or directory, stat 'D:\\two\nlines.txt'":'File not found: D:\\two\nlines.txt. Check its name, folder and drive, or choose another file.',
    'External source must be a file':'This is a folder, not a file. Choose a file.',
    'Choose an external file':'An object has the data source External File without a file. Choose one in Object Properties.',
    'The encoded data was not valid for encoding utf-8':'The text of the file does not match the chosen Encoding. Choose another one.',
    'Missing named input: undefined':'No named data source is chosen. Choose one.',
    'Missing named input: Lot':'There is no data source named "Lot" on this label. Correct the name, or give a data source this name.',
    'Library phrase/language is unavailable':'No phrase is chosen, or this label does not have it. Choose one with Manage Phrases…, or use Connect Library File… and then Browse Library Phrases…',
    'Phrase/language is unavailable in the library':'The library does not have this phrase in this language. Choose one with Browse Library Phrases…',
    'Library file must be JSON':'This file is not a phrase library, or it is damaged. Choose another file.',
    'VBScript: 11: Microsoft VBScript runtime error: Division by zero':'The script stopped with an error: Division by zero. Correct the script.',
    'VBScript: 1002: Microsoft VBScript compilation error: Syntax error':'The script has a mistake: Syntax error. Correct the script.',
    'VBScript timed out':'The script did not finish in time. Look for an endless loop or a message box in it.',
    'Global field is unavailable: undefined':'No global field is chosen. Choose one in Field Name.',
    'Global field is unavailable: Plant':noPlant,
    'Database field is unavailable: ':'No database field is chosen. Choose one in Field Name.',
    'Database field is unavailable: sku':'The database has no value for the field "sku". Connect the database again, or choose another field.',
    'Data source sku: database connection is unavailable or deleted.':'The database of the field "sku" is no longer connected. Connect it again, or choose another field.',
    'Table column is unavailable: undefined':'No table field is chosen. Choose one in Field Name.',
    'Table record is unavailable: 4':'The table has no record 5. Check the records of the database, or choose another data source.',
    'Unknown print job field: undefined':'No print job field is chosen. Choose one in Field.',
    'Circular data source: object:o1 → source:s:o1 → object:o1':'This value uses itself: Text 1, Total. Choose another object or data source.',
    'Enter a valid number':'The value is not a number, or it is empty. Change the value, or choose another data type.',
    'bwipp.ean13badLength#6878: EAN-13 must be 12 or 13 digits':'EAN-13 must be 12 or 13 digits. Correct the value.',
    'Source requires prepared input: file':'Q-Label is still reading this value. Check that its server or drive is connected.',
    'Picture data requires a decoded image':'This is not a picture that Q-Label can read. Choose a picture file, or another data type.',
    'Anything else stays as it is.':'Anything else stays as it is.',
  };
  for(const [message,plain] of Object.entries(says))assert.equal(Problems.plain(message,document),plain);
  assert.equal(Problems.plain('Table record is unavailable: 0',label([],[])),'No database table is connected to this label. Connect one, or choose another data source.');
  assert.doesNotMatch(Object.values(says).join(),/[—–]|undefined|\bENO|\bo1\b/);
});

test('printing joins the reasons of all objects, and the same reason is said once',()=>{
  assert.equal(Problems.plain("ENOENT: no such file or directory, stat 'D:\\a.txt'\nVBScript timed out\nVBScript timed out"),'File not found: D:\\a.txt. Check its name, folder and drive, or choose another file.\nThe script did not finish in time. Look for an endless loop or a message box in it.');
  assert.equal(Problems.plain("Barcode 1: EAN-13 must be 12 or 13 digits (ABC)\nENOENT: no such file or directory, stat 'D:\\a.txt'\nENOENT: no such file or directory, stat 'D:\\b.txt'\nLibrary file must be JSON"),'Barcode 1: EAN-13 must be 12 or 13 digits (ABC)\nFile not found: D:\\a.txt. Check its name, folder and drive, or choose another file.\nFile not found: D:\\b.txt. Check its name, folder and drive, or choose another file.\nThis file is not a phrase library, or it is damaged. Choose another file.','every reason is told by itself, also beside a line that is not in the list');
});

test('only a problem that was not there before is asked about',()=>{
  const known=[{objectId:'o1',message:'File not found: D:/a.txt'},{objectId:'o2',message:'File not found: D:/a.txt'}];
  assert.deepEqual(Problems.fresh(known,known),[]);
  assert.deepEqual(Problems.fresh(known,[known[0]]),[known[1]],'another object');
  assert.deepEqual(Problems.fresh([{objectId:'o1',message:'File not found: D:/b.txt'}],known),[{objectId:'o1',message:'File not found: D:/b.txt'}],'the same object with another file');
});

test('a value that is still being read is asked about when its data source was changed, not when it was so before',()=>{
  const document=label([source('f','file',{path:'C:/a.txt'})],[{dataSourceRefs:['f']}]),late=Problems.find(document,evaluate(document))[0],gone={...late,late:false,message:'File not found: a.txt.'};
  assert.equal(late.late,true);assert.match(late.message,/^Q-Label is still reading this value/);
  const asked=(found,before,changed)=>Problems.fresh([found],[before],id=>{assert.equal(id,'f');return !changed;}).length;
  for(const [found,before] of [[late,late],[late,gone],[gone,late]])assert.deepEqual([asked(found,before,false),asked(found,before,true)],[0,1]);
  assert.equal(Problems.fresh([gone],[gone]).length,0,'the same reason as before');
});

test('a problem that no visible object shows is kept for the status line',()=>{
  const failure=(text,edit=()=>{})=>{const document=Model.migrate({name:'Label',width_mm:50,height_mm:30,dpi:203,elements:[{type:'text',label:'Text 1',text,x_mm:1,y_mm:1}],data_sources:{Part:{type:'database-missing',missingReason:'The database connection was deleted.'},Name:{type:'expression',value:'x{{Part}}'}}});edit(document);return evaluate(document)['$qlabel.failure'];};
  assert.match(failure('A'),/^Data source Part: The database connection was deleted/,'a field that no object uses stops the print job too');
  assert.match(failure('{{Part}}',document=>{document.elements[0].enabled=false;}),/^Data source Part: /);
  assert.equal(failure('{{Part}}'),undefined,'its own object says it');
});

test('the question names the object and says that the data source is kept',()=>{
  const one=Problems.describe([{name:'Text 1',message:'File not found: D:/a.txt.'}]);
  assert.equal(one.title,'The value of "Text 1" cannot be used');assert.deepEqual(one.items,['File not found: D:/a.txt.']);
  assert.equal(one.note,'The data source is kept. The label cannot be printed until this value can be used.');
  assert.deepEqual([one.confirmLabel,one.cancelLabel],['Close anyway','Go back and fix']);
  const many=Problems.describe(Array.from({length:11},(_,at)=>({name:'Text '+(at+1),message:'File not found.'})));
  assert.equal(many.title,'11 values cannot be used');assert.equal(many.items.length,9);assert.equal(many.items[0],'Text 1: File not found.');assert.equal(many.items.at(-1),'and 3 more');
  assert.equal(many.note,'The data sources are kept. The label cannot be printed until these values can be used.');
  const written=Problems.describe([{name:'Text 1',message:'File not found.'}],'Export');
  assert.deepEqual([written.note,written.confirmLabel],['The export would show the old value or an empty place instead.','Export anyway']);
  const lost=Problems.describeUnsaved("The name 'Price' is already in use or reserved.");
  assert.deepEqual([lost.title,lost.items,lost.confirmLabel,lost.cancelLabel],['The last changes cannot be saved',["The name 'Price' is already in use or reserved."],'Close without saving','Go back and fix']);
  assert.doesNotMatch(JSON.stringify([one,many,written,lost]),/[—–]|undefined/);
});

test('Enter goes back, Ctrl+Enter goes on, Escape goes back, and the question never stays behind',async()=>{
  const {JSDOM}=require('jsdom');
  for(const [act,expected] of [[key=>key({key:'Enter'}),false],[key=>key({key:'Enter',ctrlKey:true}),true],[(_key,dialog,window)=>dialog.dispatchEvent(new window.Event('cancel',{cancelable:true})),false],[(_key,dialog,window)=>dialog.dispatchEvent(new window.Event('close')),false]]){
    const {window}=new JSDOM('',{url:'https://example.test'}),answer=Problems.ask(Problems.describe([{name:'<b>1</b>',message:'<i>gone</i>\nand more'}]),window.document);
    const dialog=window.document.querySelector('dialog'),[go,back]=dialog.querySelectorAll('button');
    assert.equal(dialog.getAttribute('role'),'alertdialog');assert.equal(dialog.querySelector('b,i'),null,'names and reasons are text');assert.match(dialog.textContent,/<i>gone<\/i>\nand more/);
    assert.equal(window.document.activeElement,back);assert.deepEqual([go,back].map(button=>button.getAttribute('aria-keyshortcuts')),['Control+Enter','Enter']);
    const key=options=>back.dispatchEvent(new window.KeyboardEvent('keydown',{bubbles:true,cancelable:true,...options}));
    key({key:'Enter',ctrlKey:true,repeat:true});key({key:'Enter',ctrlKey:true,isComposing:true});assert.equal(dialog.isConnected,true,'a held key and the Thai or Japanese input method do not answer');
    act(key,dialog,window);assert.equal(await answer,expected);assert.equal(window.document.querySelector('dialog'),null);window.close();
  }
  assert.equal(await Problems.ask(Problems.describe([{name:'A',message:'B'}]),null),true,'without a page there is nobody to ask');
});

test('the title of the question can be read in the dark theme too',()=>{
  const {JSDOM}=require('jsdom');
  for(const [theme,color] of [['','var(--err,#b91c1c)'],['dark','rgb(248, 113, 113)']]){
    const {window}=new JSDOM('<body class="'+theme+'"></body>',{url:'https://example.test'});void Problems.ask(Problems.describe([{name:'A',message:'B'}]),window.document);
    assert.equal(window.document.getElementById('sourceProblemTitle').style.color.replace(/, ?/g,','),color.replace(/, ?/g,','));window.close();
  }
});

test('the mark in the design view is a frame with a cross under the handles, and pointing at the object says the reason',()=>{
  const {JSDOM}=require('jsdom'),{window}=new JSDOM('<svg xmlns="http://www.w3.org/2000/svg"><g data-editor-overlay="0"><rect class="hover-outline" x="2" y="3" width="20" height="6" transform="rotate(30 12 6)"/><rect class="hit" data-hit="0" x="1" y="3" width="22" height="6"/><rect class="sel"/></g></svg>',{url:'https://example.test'});
  const group=window.document.querySelector('g');Problems.mark(group,'File <b>not</b> found');
  const [outline,hit,badge,selection]=group.children;assert.deepEqual([outline,hit,badge,selection].map(node=>node.getAttribute('class')),['hover-outline','hit','source-problem-badge','sel']);
  assert.equal(hit.querySelector('title').textContent,'File <b>not</b> found');assert.equal(badge.getAttribute('pointer-events'),'none','a click goes to the object');
  const frame=badge.querySelector('rect'),cross=badge.querySelector('circle');
  assert.deepEqual(['x','y','width','height'].map(name=>frame.getAttribute(name)),['2','3','20','6']);assert.equal(badge.getAttribute('transform'),'rotate(30 12 6)');assert.deepEqual(['cx','cy'].map(name=>cross.getAttribute(name)),['12','6']);
  assert.match(badge.querySelector('path').getAttribute('transform'),/^rotate\(-30 12 6\)$/,'the cross stays upright');window.close();
});

test('the mark of a line lies on the line',()=>{
  const {JSDOM}=require('jsdom'),{window}=new JSDOM('<svg xmlns="http://www.w3.org/2000/svg"><g><line class="hit" x1="40" y1="8" x2="10" y2="20"/></g><g><line class="hit" x1="10" y1="30" x2="50" y2="30"/></g></svg>',{url:'https://example.test'});
  const marks=[...window.document.querySelectorAll('g')].map(group=>{Problems.mark(group,'gone');const frame=group.querySelector('rect'),cross=group.querySelector('circle');return [...['x','y','width','height'].map(name=>Number(frame.getAttribute(name))),...['cx','cy'].map(name=>Number(cross.getAttribute(name)))];});
  assert.deepEqual(marks,[[10,8,30,12,25,14],[10,30,40,0,30,30]]);window.close();
});

test('a file with line breaks keeps its binding when the label reads its own fields back',()=>{
  const document=label([source('f','file',{path:'D:/lines.txt'})],[{dataSourceRefs:['f'],text:'LOT-77\r\n',sourceTextSnapshot:'LOT-77\r\n'}]);
  // An input field gives every line break back as \n.
  document.elements[0].text='LOT-77\n';Model.reconcileInPlace(document);
  assert.deepEqual(document.elements[0].dataSourceRefs,['f']);assert.equal(document.sourceDefinitions.f.kind,'file');
  document.elements[0].text='LOT-78\n';Model.reconcileInPlace(document);
  assert.notDeepEqual(document.elements[0].dataSourceRefs,['f'],'a text that was really typed still replaces the source');
});

test('a deleted database field is a problem of its own object, and the rest of the label keeps its values',()=>{
  const missing={type:'database-missing',missingReason:'the table is gone.'};
  const document=label([source('a','embedded',{value:'A'}),source('p','legacy',{legacyName:'Part',source:{type:'table'}},{name:'Part'})],[{dataSourceRefs:['a']},{dataSourceRefs:['p'],text:'{{Part}}',sourceTextSnapshot:'{{Part}}'},{dataSourceRefs:['a']}],{data_sources:{Part:missing}});
  const data=evaluate(document);
  assert.deepEqual(['o1','o2','o3'].map(id=>data['$qlabel.sources'].objects[id]?.text),['A',undefined,'A']);
  assert.deepEqual(Problems.find(document,data).map(problem=>[problem.name,problem.message]),[['Text 2','Data source Part: the table is gone.']]);
  assert.throws(()=>evaluate(document,{mode:'print'}),/Data source Part: the table is gone\./,'a print of this label is still refused');
});

test('a serial number that has no start value does not take the values of the other objects away',async()=>{
  const serial={kind:'serialization',step:1},document=label([source('a','file',{path:__filename}),source('s','file',{path:path.join(__dirname,'no such file.txt')},{transforms:[serial]})],[{dataSourceRefs:['a']},{dataSourceRefs:['s']}]);
  const handlers={};require('../lib/source-ipc')({ipcMain:{handle:(name,handler)=>{handlers[name]=handler;}},dialog:{},settings:()=>({}),serialStore:{peekState:async(_id,configs)=>{assert.deepEqual(configs,[],'nothing to count without a start value');return {values:{},positions:{}};}}});
  for(const design of [true,false]){
    const answer=await handlers['prepare-source-inputs'](null,{template:document,context:{design}});
    assert.equal(answer.ok,true,answer.error);
    const found=Problems.find(document,Engine.resolve(document,{},{mode:'preview',design,...answer.inputs}));
    assert.deepEqual(found.map(problem=>problem.name),['Text 2']);assert.match(found[0].message,/^File not found: .*no such file\.txt\. Check/);
  }
});

test('a value that could not be read is read again when it is asked for, and the label is drawn again only for another answer',async()=>{
  let missing=true;const reads=[];let drawn=0;
  const preview=Preview.create({collectInputs:async template=>{const {path}=template.sourceDefinitions.f.config;reads.push(path);if(missing&&path==='down')throw Error('no answer');return missing&&path==='bad'?{sourceErrors:{f:'gone'},preparedSources:{f:{error:'gone'}}}:{preparedSources:{f:path+' value'}};},onReady:()=>drawn++});
  const file=path=>label([source('f','file',{path})],[{dataSourceRefs:['f']}]),value=path=>preview.resolve(file(path))['$qlabel.sources'].objects.o1?.text,first=async path=>{value(path);await new Promise(done=>setTimeout(done));return value(path);};
  assert.deepEqual([await first('good'),await first('bad'),await first('down')],['good value',undefined,undefined]);
  await preview.retry();assert.deepEqual(reads,['good','bad','down','bad','down'],'what was read stays');assert.equal(drawn,3,'the same answer draws nothing');
  missing=false;assert.equal(value('bad'),undefined,'the answer is remembered');assert.equal(preview.resolve(file('bad'))['$qlabel.previewPending'],undefined);
  await preview.retry();assert.deepEqual([value('bad'),value('down'),drawn],['bad value','down value',5]);
  await preview.retry();assert.equal(reads.length,7,'nothing is wrong any more');
});

test('only what the label shows now is read again, not every file name that was typed on the way',async()=>{
  const reads=[];const preview=Preview.create({collectInputs:async template=>{reads.push(template.sourceDefinitions.f.config.path);return {sourceErrors:{f:'gone'},preparedSources:{f:{error:'gone'}}};}});
  for(const path of ['D','D:','D:/','D:/a','D:/a.txt']){const document=label([source('f','file',{path})],[{dataSourceRefs:['f']}]);preview.resolve(document);await new Promise(done=>setTimeout(done));preview.resolve(document);}
  reads.length=0;await preview.retry();assert.ok(reads.includes('D:/a.txt'));assert.ok(!reads.includes('D')&&!reads.includes('D:'),reads.join());
});

test('an error that does not come from a data source keeps its words',()=>{
  for(const text of ['Invalid JSON: Unterminated string in JSON at position 227 (line 14 column 14)','Unexpected token \'<\', "<html>" is not valid JSON','Unexpected end of JSON input'])assert.equal(Problems.plain(text),text,'a damaged label file is not a phrase library');
  assert.equal(Problems.plain("Error: ENOENT: no such file or directory, open 'D:\\a.txt'"),'Error: File not found: D:\\a.txt. Check its name, folder and drive, or choose another file.','printing without the print window writes this word first');
});

test('a library file that is not JSON says so itself',async()=>{
  const {collectInputs}=require('../lib/source-adapters'),{inspectLibraryFile}=require('../lib/source-library'),folder=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'qlabel-problems-')),file=path.join(folder,'phrases.json');
  try{for(const text of ['{"phrases": oops','12 bottles','']){
    fs.writeFileSync(file,text);const document=label([source('l','library',{libraryFile:file,phrase:'a',language:'en'})],[{dataSourceRefs:['l']}]);
    assert.equal((await collectInputs(document,{mode:'preview'})).sourceErrors.l,'Library file must be JSON');await assert.rejects(inspectLibraryFile(file),{message:'Library file must be JSON'});
  }}finally{fs.rmSync(folder,{recursive:true,force:true});}
});

test('the advice names only what the page of the data source has',()=>{
  const says=(message,source,document)=>Problems.plain(message,document,source),file=(pathMode,pathSource)=>({kind:'file',config:{pathMode,pathSource}});
  assert.equal(says('Choose an external file',file('literal')),'No file is chosen. Type its name, or choose it with Browse…');
  for(const mode of ['database','named'])assert.equal(says('Choose an external file',file(mode,'Lot')),'Field / Named Source has no file name in this record. Choose another one, or correct the data.');
  assert.equal(says('Choose an external file'),'An object has the data source External File without a file. Choose one in Object Properties.','printing does not know which page is meant');
  const gone='Text 1: the object whose value it shows was deleted or is not on this label.';
  assert.equal(says(gone,{kind:'object',config:{objectId:'x'}}),'The object whose value it shows was deleted or is not on this label. Choose one in Object Name.','another object can have the same source');
  assert.equal(says(gone),gone+' Choose one in Object Name.');
  assert.equal(says('Table record is unavailable: 0',{kind:'table',config:{row:'auto'}},{database_connection:{rows:[]}}),'The table has no record 1. Check the records of the database, or choose another data source.');
  assert.equal(says('Library is unavailable in the Data Builder file: '),'The file has no library, or more than one. Choose one with Browse Library Phrases…');
});

test('a condition of Print when is told with its reason, whatever the name of its source is',()=>{
  const rule=sourceId=>({mode:'source',sourceId,operator:'equals',value:'A'}),document=label([source('g','global',{key:'Plant'},{name:'Lot No. 1'}),source('h','embedded',{value:'A'},{name:'Lot No'})],[{type:'box',text:undefined,label:'Frame',print_when:rule('g')}]);
  assert.deepEqual(Problems.find(document,evaluate(document)).map(problem=>[problem.message,problem.printWhen]),[['Print when: '+noPlant,true]]);
  assert.equal(Problems.plain('Named source for Print when cannot be read: Lot No. 1. Global field is unavailable: Plant',document),'Print when: '+noPlant,'the print window has the text only');
});

test('a ring names what the user knows: objects and fields, not places or ids',()=>{
  assert.equal(Problems.plain('Circular data source: Weight',{data_sources:{Weight:{type:'expression'}}}),'This value uses itself: Weight. Choose another object or data source.');
  const document=label([source('a','input',{key:'object.1',objectId:'o2'},{name:'object.1'}),source('b','input',{key:'object.0',objectId:'o1'},{name:'object.0'})],[{dataSourceRefs:['a']},{dataSourceRefs:['b']}]);
  assert.equal(Problems.plain('Circular data source: object:o1 → source:a:o1 → object:o2 → source:b:o2 → object:o1',document),'This value uses itself: Text 1, Text 2. Choose another object or data source.');
});

test('what only printing refuses is found too: a barcode of the Insert menu, an RFID tag and a condition',()=>{
  const rule=sourceId=>({mode:'source',sourceId,operator:'greater',value:'5'});
  const document=label([source('e','embedded',{value:'XY'}),source('q','embedded',{value:'many'},{name:'Qty'}),source('i','input',{key:'Asked'},{name:'Asked'})],[{type:'ean13',label:'EAN 1',dataSourceRefs:['e']},{type:'rfid',label:'RFID 1',dataSourceRefs:['e']},{type:'box',text:undefined,label:'Frame',print_when:rule('q')},{type:'box',text:undefined,label:'Other',print_when:rule('gone')},{type:'ean13',label:'Empty',dataSourceRefs:['i']},{type:'box',text:undefined,label:'Later',print_when:rule('i')}]);
  assert.deepEqual(Problems.find(document,evaluate(document)).map(({name,source,message,drawn,printOnly})=>[name,source,message,drawn,printOnly]),[
    ['EAN 1',0,'EAN-13 takes digits only, not "X", "Y".',true,true],
    ['RFID 1',0,'An RFID tag takes hexadecimal digits only (0-9, A-F). Correct the value.',false,true],
    ['Frame',-1,'Print when: The condition compares numbers, but the value is not a number, or it is empty. Change the value or the condition.',false,true],
    ['Other',-1,'Print when: The data source of the condition was deleted or is not on this label. Choose another one.',false,true],
  ],'the older barcodes draw their own cross, and a value that is asked for when the label is printed is not missing here');
});

test('the question says that the label cannot be printed only when printing really refuses, and an export asks only about what it would show wrong',()=>{
  const document=label([source('g','global',{key:'Plant'}),source('e','embedded',{value:'XY'})],[{dataSourceRefs:['g'],print_when:{mode:'never'}},{dataSourceRefs:['g'],error_handling:{action:'placeholder',placeholder:'NO DATA'}},{dataSourceRefs:['g']},{type:'ean13',dataSourceRefs:['e']}]);
  const found=Problems.find(document,evaluate(document)),note=(...at)=>Problems.describe(at.map(i=>found[i])).note;
  assert.deepEqual(found.map(problem=>problem.printed),[false,true,true,true]);
  assert.equal(note(0),'The data source is kept.');assert.equal(note(0,1),'The data sources are kept. The label cannot be printed until these values can be used.');
  assert.deepEqual(Problems.exported(found).map(problem=>problem.objectId),['o1','o3'],'the user chose what is shown for the second one, and the barcode stops the export with its own reason');
  assert.deepEqual(Problems.exported(found,[1,2]).map(problem=>problem.objectId),['o3'],'only what the export contains');
});

test('a barcode that cannot be drawn is the problem of that object, not of the others with the same data source',async()=>{
  const {collectInputs}=require('../lib/source-adapters'),spec=bcid=>({type:'image',text:undefined,barcode_spec:{bcid,text:'OLD',x_mm:.25},dataSourceRefs:['e'],bitmap_width:8,bitmap_height:1,bitmap_hex:'00',width_mm:20,height_mm:10});
  const document=label([source('e','embedded',{value:'ABC-123'},{name:'Lot'}),source('v','object',{objectId:'o2'}),source('b','embedded',{value:'x'})],[{dataSourceRefs:['e']},{...spec('ean13'),label:'Barcode 1'},{dataSourceRefs:['v']},{...spec('code128'),label:'Barcode 2'},{type:'qrcode',label:'QR',dataSourceRefs:['e']},{...spec('gs1-128'),label:'GS1',gs1:{symbology:'gs1-128'},dataSourceRefs:['b']}]);
  document.sourceDefinitions.b.gs1AI='01';
  const data=evaluate(document,await collectInputs(document,{mode:'preview'})),objects=data['$qlabel.sources'].objects;
  assert.deepEqual(['o1','o3','o4'].map(id=>objects[id]?.text),['ABC-123','ABC-123','ABC-123']);assert.ok(objects.o4.artwork);assert.ok(objects.o5.matrix);
  assert.deepEqual(Problems.find(document,data).map(problem=>[problem.name,problem.source]),[['Barcode 1',0],['GS1',0]]);
  assert.match(Problems.find(document,data)[0].message,/^EAN-13 must be 12 or 13 digits/);assert.match(Problems.find(document,data)[1].message,/^GS1 \(01\)/);
  const printed=await collectInputs(document,{mode:'print'});assert.throws(()=>evaluate(document,{mode:'print',...printed}),error=>/Barcode 1: EAN-13 must be 12 or 13 digits.*\(ABC-123\)/.test(error.message)&&error.message.split('Barcode 1').length===2,'printing is refused, and the barcode is named once');
});

test('a barcode that can be drawn again after its file was corrected is drawn again',async()=>{
  let wrong=true,drawn=0;const document=label([source('f','file',{path:'a'})],[{dataSourceRefs:['f']}]),preview=Preview.create({collectInputs:async()=>({preparedSources:{f:'ABC'},sourceErrors:{},objectErrors:wrong?{o1:'bad'}:{}}),onReady:()=>drawn++});
  const text=()=>preview.resolve(document)['$qlabel.sources'].objects.o1?.text;text();await new Promise(done=>setTimeout(done));assert.equal(text(),undefined);
  wrong=false;await preview.retry();assert.deepEqual([text(),drawn],['ABC',2]);
});

test('a label with database fields whose connection is gone is converted, so that only the lost field has no value',()=>{
  const fields={Part:{type:'database-missing',missingReason:'The database connection was deleted.'},Price:{type:'table',connectionId:'c2',row:'auto',column:'Price',rows:[{Price:'12.50'}]}},element=(n,text)=>({type:'text',label:'Text '+n,text,x_mm:1,y_mm:n*5});
  const document={width_mm:50,height_mm:30,data_sources:fields,elements:[element(1,'{{Part}}'),element(2,'{{Price}}'),element(3,'fixed')]},whole={...structuredClone(document),data_sources:{Price:fields.Price}};
  assert.equal(Model.needsSources(whole),false,'a label with nothing lost stays as it is');assert.equal(Model.adoptSources(document),true);
  const data=evaluate(document);assert.deepEqual(document.elements.map(element=>data['$qlabel.sources'].objects[element.id]?.text),[undefined,'12.50','fixed']);
  assert.deepEqual(Problems.find(document,data).map(problem=>[problem.name,problem.message]),[['Text 1','Data source Part: The database connection was deleted.']]);
});

test('in a label of the old format every object with a field counts when the label cannot be evaluated',()=>{
  const document={data_sources:{Weight:{type:'expression',value:'{{Total}}'},Total:{type:'expression',value:'{{Weight}}'}},elements:[{type:'text',label:'Text 1',text:'Net {{Weight}}'},{type:'text',label:'Text 2',text:'fixed'},{type:'text',label:'Text 3',text:'{{Weight}}',enabled:false},{type:'box',label:'Table',table_model:{values:[['a','{{Total}}']]}}]};
  let failure='';try{evaluate(document);}catch(error){failure=error.message;}
  assert.deepEqual(Problems.find(document,{'$qlabel.failure':failure}).map(problem=>problem.name),['Text 1','Table']);
  assert.match(Problems.find(document,{'$qlabel.failure':failure})[0].message,/^This value uses itself: (?:Weight|Total)/);
});

test('an empty limit of Range Checking is no limit, and a wrong limit or offset is named',()=>{
  const Transforms=require('../gui/source-transforms'),Types=require('../gui/source-types'),run=(step,context={})=>Transforms.applyTransforms(Types.parseAndFormat('5',{kind:'number'}),[step],{typeConfig:{kind:'number'},...context}).text;
  assert.deepEqual([run({kind:'range',minimum:'',maximum:'10'}),run({kind:'range',minimum:'1',maximum:''}),run({kind:'range'})],['5','5','5']);
  assert.throws(()=>run({kind:'range',minimum:'6',maximum:''}),{message:'Data is outside the allowed range'});
  const reason=(step,context)=>{try{run(step,context);}catch(error){return Problems.plain(error.message);}return 'no error';};
  assert.equal(reason({kind:'range',minimum:'x',maximum:'10'}),'The Minimum of Range Checking is not a number. Correct it.');
  assert.equal(reason({kind:'range',minimum:'9',maximum:'1'}),'The Minimum of Range Checking is greater than its Maximum. Correct one of them.');
  assert.equal(reason({kind:'offset',offsetSource:'named',source:'Plus'},{getOffsetValue:()=>''}),'The amount that Offset adds is not a number, or it is empty. Correct it, or choose another source for it.');
});

test('Suppression reads the named data source that it compares with',async()=>{
  const {collectInputs}=require('../lib/source-adapters'),folder=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'qlabel-problems-')),file=path.join(folder,'lot.txt');
  try{fs.writeFileSync(file,'X1');for(const step of [{mode:'condition',source:'My Lot',operator:'equals',value:'X1'},{mode:'expression',expression:'[My Lot] = "X1"'},{when:'equals',source:'My Lot',value:'X1'},{when:'native-condition',condition:{operator:'=',definitionId:'f',source:'My Lot',value:'X1'}}])for(const [value,text] of [['X1',''],['X2','A']]){
    const change=node=>JSON.parse(JSON.stringify(node).replaceAll('X1',value)),document=label([source('f','file',{path:file},{name:'My Lot'}),source('a','embedded',{value:'A'},{transforms:[{kind:'suppression',...change(step)}]})],[{dataSourceRefs:['a']}]);
    assert.equal(evaluate(document,{mode:'print',...await collectInputs(document,{mode:'print'})})['$qlabel.sources'].objects.o1.text,text,JSON.stringify(step)+' '+value);
  }}finally{fs.rmSync(folder,{recursive:true,force:true});}
});

test('a script whose Value is no text is an error with its reason, not an empty text',async()=>{
  const {executeScript}=require('../lib/source-vbscript'),reason=code=>executeScript({code}).then(answer=>'value '+answer.value,error=>Problems.plain(error.message));
  const [none,nothing,list,empty,number]=await Promise.all(['Value = Null','Set Value = Nothing','Value = Array(1,2)','Value = Empty','Option Explicit\nValue = 1 + 1'].map(reason));
  for(const text of [none,nothing,list])assert.match(text,/^The script stopped with an error: .+\. Correct the script\.$/);
  assert.deepEqual([empty,number],['value ','value 2']);
  assert.equal(Problems.plain('VBScript: -2147024895: : '),'The script stopped with an error that has no text. WScript.Echo does not work here: write the result to Value.');
});

test('a PC without the VBScript engine is told so, not the script',async()=>{
  const child=require('node:child_process'),run=child.execFile,root=process.env.SystemRoot,file=require.resolve('../lib/source-vbscript'),kept=require.cache[file],folder=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'qlabel-problems-'));
  try{delete require.cache[file];child.execFile=(_program,_arguments,_options,done)=>done(Error('Command failed: cscript.exe //Nologo'),Buffer.alloc(0),Buffer.alloc(0));const {executeScript}=require(file),reason=()=>executeScript({code:'Value = 1'}).then(()=>'no error',error=>Problems.plain(error.message));
    assert.equal(await reason(),'The script ended without a value. Correct the script.');
    process.env.SystemRoot=folder;assert.equal(await reason(),'This PC cannot run VBScript. Turn on the Windows feature VBSCRIPT, or use another data source.');
  }finally{child.execFile=run;process.env.SystemRoot=root;require.cache[file]=kept;fs.rmSync(folder,{recursive:true,force:true});}
});

test('a script is not run again when the user only comes back to the window',async()=>{
  const reads=[];let failing=['f'];const preview=Preview.create({collectInputs:async()=>{reads.push(1);return {sourceErrors:Object.fromEntries(failing.map(id=>[id,'gone'])),preparedSources:{f:{error:'gone'},s:'1'}};}});
  const open=async script=>{const document=label([source('f','file',{path:'a '+script+failing}),source('s',script?'vbscript':'embedded',{code:'Value = 1',value:'1'})],[{dataSourceRefs:['f','s']}]);preview.resolve(document);await new Promise(done=>setTimeout(done));preview.resolve(document);reads.length=0;};
  await open(false);await preview.retry();assert.equal(reads.length,1,'a file alone is looked for again');preview.invalidate();
  await open(true);await preview.retry();assert.equal(reads.length,0);await preview.retry(true);assert.equal(reads.length,1,'opening Properties looks for the file');preview.invalidate();
  failing=['s'];await open(true);await preview.retry();await preview.retry(true);assert.equal(reads.length,0,'a script that failed waits for a change');
});

test('an object with an unfinished link to a named data source can be copied',()=>{
  const document=label([source('n','named',{})],[{dataSourceRefs:['n']}]),[copy]=Model.cloneObjectSources(document,[structuredClone(document.elements[0])]);
  assert.notEqual(copy.dataSourceRefs[0],'n');assert.equal(document.sourceDefinitions[copy.dataSourceRefs[0]].kind,'named');
});

test('a missing named source gives the name needed to repair the label', () => {
  assert.match(Problems.plain('Missing named input: BatchCode'), /BatchCode/);
  assert.match(Problems.plain('Missing named input: BatchCode'), /Correct the name/);
});

test('a missing printer clock tells the user which fallback to configure', () => {
  assert.match(Problems.plain('Printer clock is unavailable'), /Use Windows Clock/);
});

test('the program loads the script before the design is drawn',()=>{
  const page=read('gui/index.html');assert.ok(page.indexOf('src="source-problems.js"')>0&&page.indexOf('src="source-problems.js"')<page.indexOf('src="renderer.js"'));
});
