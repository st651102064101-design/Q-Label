'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {EventEmitter}=require('node:events'),{JSDOM}=require('jsdom');
const api=require('../lib/database-import'),{registerDatabaseIpc}=require('../gui/database-ipc');
const pause=()=>new Promise(resolve=>setTimeout(resolve,5));
async function until(predicate,label){for(let n=0;n<400;n++){if(predicate())return;await pause();}throw Error('Timed out: '+label);}
async function harness(t,bytes){
 const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'qlabel-text-retry-')),file=path.join(dir,'Products.csv');await fsp.writeFile(file,bytes);
 const dom=new JSDOM('<!doctype html><html><head></head><body></body></html>',{runScripts:'outside-only'}),w=dom.window,handlers=new Map(),owner=new EventEmitter(),calls=[];
 owner.isDestroyed=()=>false;let picker=async()=>({filePaths:[file]});
 registerDatabaseIpc({ipcMain:{handle:(name,fn)=>handlers.set(name,fn)},dialog:{showOpenDialog:async()=>{calls.push(['picker']);return picker();}}});
 const database={detect:async()=>({available:false})};for(const [name,channel]of Object.entries({selectFile:'select-file',pick:'pick',inspect:'inspect',preview:'preview',materialize:'materialize',dispose:'dispose'}))database[name]=async request=>{calls.push([name,structuredClone(request)]);const handler=handlers.get('database-'+channel);assert.equal(typeof handler,'function','production route '+channel);return handler({sender:owner},request);};
 w.zebra={database};w.DatabaseImport=api;w.DatabaseProviderTypes=require('../gui/database-provider-types');w.DatabaseTableSelection=require('../gui/database-table-selection');
 w.editing={name:'Existing label',elements:[{type:'text',text:'KEEP'}],data_sources:{keep:{type:'constant',value:'unchanged'}}};w.undoStack=['before'];w.redoStack=['redo'];w.lastValueNames='';
 for(const name of ['readEditorIntoDraft','touchEditor','renderEditorValues','updateEditorPreview'])w[name]=()=>{};w.pushSnapshot=()=>w.undoStack.push(JSON.stringify(w.editing));w.persistEditor=async()=>{};w.DataSourcesUI={render(){}};
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
 for(const name of ['database-field-names','database-setup'])w.eval(fs.readFileSync(require.resolve('../gui/'+name),'utf8'));
 const q=selector=>w.document.querySelector('#databaseSetupDialog '+selector),original=JSON.stringify(w.editing);
 async function settled(){await until(()=>!q('.db-back').disabled,'wizard operation');}
 t.after(async()=>{q('.db-cancel')?.click();owner.emit('destroyed');await pause();dom.window.close();assert.ok(path.resolve(dir).startsWith(path.resolve(os.tmpdir())+path.sep+'qlabel-text-retry-'));await fsp.rm(dir,{recursive:true,force:true});});
 return {w,q,dir,file,calls,original,setPicker:fn=>picker=fn,async start(){w.DatabaseSetupUI.open();q('[data-type=text]').click();q('.db-next').click();q('.db-native-browse').click();await settled();},settled,async change(name,value){const input=q('[name='+name+']');if(input.type==='checkbox')input.checked=value;else input.value=value;input.dispatchEvent(new w.Event('change',{bubbles:true}));await settled();},unchanged(){assert.equal(JSON.stringify(w.editing),original);assert.deepEqual([...w.undoStack],['before']);assert.deepEqual([...w.redoStack],['redo']);},async finish(){q('.db-next').click();q('.db-finish').click();await until(()=>!q('.db-finish').closest('dialog').open,'Finish');return w.editing;}};
}

test('Windows874 decode error is recoverable by changing encoding with one real file selection',async t=>{
 const h=await harness(t,Buffer.concat([Buffer.from('code,name,note\n0001,'),Buffer.from([0xaa,0xd2]),Buffer.from(',\n0002,Tea,ok')]));await h.start();
 assert.match(h.q('[role=alert]').textContent,/Encoding/);assert.equal(h.q('.db-next').disabled,true);assert.match(h.q('main').textContent,/Products\.csv/);h.unchanged();
 await h.change('encoding','windows-874');assert.equal(h.q('[role=alert]').textContent,'');assert.equal(h.q('.db-next').disabled,false);assert.match(h.q('.db-preview').textContent,/0001|ชา/);assert.equal(h.calls.filter(c=>c[0]==='picker').length,1);h.unchanged();
 const doc=await h.finish();assert.equal(doc.database_connection.sourcePath,h.file);assert.equal(doc.database_connection.importOptions.encoding,'windows-874');assert.equal(doc.database_connection.rows[0].code,'0001');assert.equal(doc.database_connection.rows[0].name,'ชา');
});

test('Text format guidance: new BOM source uses Auto with one chooser and persists that policy',async t=>{
 const h=await harness(t,Buffer.concat([Buffer.from([255,254]),Buffer.from('code;name\n0001;ชา','utf16le')]));await h.start();
 assert.equal(h.q('[name=encoding]').value,'auto');assert.equal(h.q('[role=alert]').textContent,'');assert.match(h.q('.db-text-encoding-help').textContent,/BOM|UTF-8/);
 assert.ok(h.q('[name=encoding] option[value="utf-16be"]'));assert.equal(h.calls.filter(c=>c[0]==='picker').length,1);
 h.q('.db-next').click();h.q('.db-back').click();assert.equal(h.q('[name=encoding]').value,'auto');
 const doc=await h.finish();assert.equal(doc.database_connection.importOptions.encoding,'auto');assert.equal(doc.database_connection.rows[0].name,'ชา');
});

test('Text format guidance: manual encoding is retained on replacement and recovered without another chooser',async t=>{
 const h=await harness(t,'code;name\n0001;Tea');await h.start();await h.change('encoding','utf-8');
 await fsp.writeFile(h.file,Buffer.concat([Buffer.from([255,254]),Buffer.from('code;name\n0002;ชา','utf16le')]));
 h.q('.db-native-browse').click();await h.settled();assert.equal(h.q('[name=encoding]').value,'utf-8');assert.ok(h.q('[role=alert]').textContent);assert.equal(h.calls.filter(c=>c[0]==='picker').length,2);
 await h.change('encoding','auto');assert.equal(h.q('[role=alert]').textContent,'');assert.equal(h.calls.filter(c=>c[0]==='picker').length,2);
 await h.change('encoding','utf-16le');h.q('.db-next').click();h.q('.db-back').click();assert.equal(h.q('[name=encoding]').value,'utf-16le');
 const doc=await h.finish();assert.equal(doc.database_connection.importOptions.encoding,'utf-16le');assert.equal(doc.database_connection.rows[0].code,'0002');
});

test('Text format guidance: hides irrelevant controls without losing draft widths or delimiter',async t=>{
 const h=await harness(t,'0001Tea \n0002Milk');await h.start();
 assert.equal(h.q('[name=widths]').closest('label').hidden,true);assert.equal(h.q('[name=widths]').disabled,true);assert.equal(h.w.getComputedStyle(h.q('[name=widths]').closest('label')).display,'none');
 await h.change('delimiter','|');await h.change('textFormat','fixed');
 assert.equal(h.q('[name=delimiter]').closest('label').hidden,true);assert.equal(h.q('[name=delimiter]').disabled,true);assert.equal(h.w.getComputedStyle(h.q('[name=delimiter]').closest('label')).display,'none');assert.equal(h.q('[name=widths]').closest('label').hidden,false);
 await h.change('headers',false);await h.change('widths','4,4');h.q('.db-next').click();h.q('.db-back').click();assert.equal(h.q('[name=widths]').value,'4,4');
 await h.change('textFormat','delimited');assert.equal(h.q('[name=delimiter]').value,'|');assert.equal(h.q('[name=widths]').closest('label').hidden,true);
 await h.change('textFormat','fixed');assert.equal(h.q('[name=widths]').value,'4,4');assert.equal(h.q('[role=alert]').textContent,'');
 const doc=await h.finish();assert.deepEqual([...doc.database_connection.importOptions.widths],[4,4]);assert.equal(doc.database_connection.rows[1].Field_2,'Milk');
});

test('Text format guidance: invalid raw widths remain editable after Back and Next',async t=>{
 const h=await harness(t,'0001Tea \n0002Milk');await h.start();await h.change('textFormat','fixed');await h.change('headers',false);await h.change('widths','4,x');
 assert.ok(h.q('[role=alert]').textContent);h.q('.db-back').click();h.q('.db-next').click();assert.equal(h.q('[name=widths]').value,'4,x');assert.equal(h.q('[name=widths]').disabled,false);
 await h.change('widths','4,4');assert.equal(h.q('[role=alert]').textContent,'');assert.equal(h.calls.filter(c=>c[0]==='picker').length,1);
});

test('Text format guidance: settings chosen before a file survive navigation and mode changes',async t=>{
 const h=await harness(t,'code|name\n0001|Tea');h.w.DatabaseSetupUI.open();
 // Double-click enters the configuration view directly, Next starts a native picker.
 h.q('[data-type=text]').dispatchEvent(new h.w.MouseEvent('dblclick',{bubbles:true}));
 await h.change('encoding','windows-874');await h.change('delimiter','|');await h.change('headers',false);await h.change('textFormat','fixed');await h.change('widths','4,x');await h.change('textFormat','delimited');
 assert.equal(h.calls.filter(c=>c[0]==='picker').length,0);h.q('.db-back').click();h.setPicker(async()=>({canceled:true,filePaths:[]}));h.q('.db-next').click();await h.settled();
 assert.equal(h.calls.filter(c=>c[0]==='picker').length,1);assert.equal(h.q('.db-next').disabled,true);
 assert.equal(h.q('[name=encoding]').value,'windows-874');assert.equal(h.q('[name=delimiter]').value,'|');assert.equal(h.q('[name=headers]').checked,false);assert.equal(h.q('[name=widths]').value,'4,x');assert.equal(h.q('[name=widths]').closest('label').hidden,true);
 await h.change('textFormat','fixed');assert.equal(h.q('[name=widths]').value,'4,x');assert.equal(h.q('[name=widths]').disabled,false);h.unchanged();
});

test('invalid headers and fixed widths retry the same chosen file',async t=>{
 for(const mode of ['headers','widths'])await t.test(mode,async st=>{const h=await harness(st,mode==='headers'?'same,same\n0001,Tea':'0001Tea ');await h.start();
  if(mode==='headers'){assert.ok(h.q('[role=alert]').textContent);await h.change('headers',false);}else{await h.change('textFormat','fixed');assert.ok(h.q('[role=alert]').textContent);await h.change('headers',false);await h.change('widths','4,4');}
  assert.equal(h.q('[role=alert]').textContent,'');assert.equal(h.q('.db-next').disabled,false);assert.equal(h.calls.filter(c=>c[0]==='picker').length,1);h.unchanged();
  h.q('.db-next').click();h.q('.db-back').click();assert.equal(h.q('[name=headers]').checked,false);if(mode==='widths'){assert.equal(h.q('[name=textFormat]').value,'fixed');assert.equal(h.q('[name=widths]').value,'4,4');}
 });
});

test('cancelled replacement selection keeps the valid preview; an invalid replacement cannot finish old fields',async t=>{
 const h=await harness(t,'code,name\n0001,Tea');await h.start();assert.equal(h.q('.db-next').disabled,false);const preview=h.q('.db-preview').textContent;
 h.setPicker(async()=>({canceled:true}));h.q('.db-native-browse').click();await h.settled();assert.equal(h.q('.db-preview').textContent,preview);assert.equal(h.q('.db-next').disabled,false);h.unchanged();
 const broken=path.join(h.dir,'Broken.csv');await fsp.writeFile(broken,'"unfinished');h.setPicker(async()=>({filePaths:[broken]}));h.q('.db-native-browse').click();await h.settled();assert.ok(h.q('[role=alert]').textContent);assert.equal(h.q('.db-next').disabled,true);assert.equal(h.q('.db-preview'),null);assert.match(h.q('main').textContent,/Broken\.csv/);h.unchanged();
 await fsp.writeFile(broken,'code;name\n0002;Coffee');await h.change('delimiter',';');assert.equal(h.q('.db-next').disabled,false);assert.match(h.q('.db-preview').textContent,/0002/);assert.equal(h.calls.filter(c=>c[0]==='picker').length,3);
});

test('late picker selection cannot change a closed and reopened wizard',async t=>{
 const h=await harness(t,'code,name\n0001,Tea');await h.start();let resolve;h.setPicker(()=>new Promise(done=>resolve=done));h.q('.db-native-browse').click();await until(()=>!!resolve,'replacement picker');h.q('.db-cancel').click();h.w.DatabaseSetupUI.open();resolve({filePaths:[h.file]});await pause();await pause();assert.equal(h.q('[data-type=text]')?.getAttribute('aria-pressed'),'false');assert.equal(h.q('.db-preview'),null);h.unchanged();
});

test('slow option results cannot replace newer preview data or a reopened wizard',async t=>{
 for(const mode of ['newer options','closed wizard'])await t.test(mode,async st=>{
  const h=await harness(st,'code;name\n0001;Tea');await h.start();const inspect=h.w.zebra.database.inspect;let release,slowRequest;
  h.w.zebra.database.inspect=async request=>{const result=await inspect(request);if(request.config.options.delimiter===','){slowRequest=request;return new Promise(resolve=>release=()=>resolve(result));}return result;};
  const input=h.q('[name=delimiter]');input.value=',';input.dispatchEvent(new h.w.Event('change',{bubbles:true}));await until(()=>!!release,'held inspection');
  if(mode==='newer options'){await h.change('delimiter',';');assert.equal(h.q('.db-next').disabled,false);const preview=h.q('.db-preview').textContent;release();await pause();await pause();assert.equal(h.q('.db-preview').textContent,preview);assert.equal(h.q('[name=delimiter]').value,';');assert.equal(h.q('.db-preview th').textContent,'code');}
  else{h.q('.db-cancel').click();h.w.DatabaseSetupUI.open();release();await pause();await pause();assert.equal(h.q('.db-preview'),null);assert.equal(h.q('[data-type=text]')?.getAttribute('aria-pressed'),'false');}
  assert.ok(h.calls.some(c=>c[0]==='dispose'&&c[1].sessionId===slowRequest.sessionId),'the obsolete owned session was released');h.unchanged();
 });
});
