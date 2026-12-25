'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {preparePrintJob,preparePrintJobAsync}=require('../lib/print-job');
const template={name:'Large',width_mm:60,height_mm:30,dpi:203,elements:[{type:'text',text:'{{code}}',x_mm:1,y_mm:2,height_mm:3}]};
const connection={type:'ip',ip:'127.0.0.1',port:9100},rows=Array.from({length:10003},(_,i)=>({code:'X'+String(i+1).padStart(6,'0')}));
const base={template,connection,rows,now:12345};
const readCodes=zpl=>[...zpl.toString('ascii').matchAll(/\^FD(X\d+)\^FS[\s\S]*?\^PQ(\d+)/g)].flatMap(m=>Array(Number(m[2])).fill(m[1]));
test('10,003 rows and 10,003 copies are both valid, invalid and unsafe counts are rejected',()=>{
 const full=preparePrintJob(base);
 assert.equal(full.count,rows.length);assert.deepEqual(readCodes(full.zpl),rows.map(row=>row.code));
 const copies=preparePrintJob({...base,rows:rows.slice(0,1),copies:10003});
 assert.equal(copies.count,10003);assert.equal(readCodes(copies.zpl).length,10003);
 for(const copies of [1.2,0,Infinity,-1,Number.MAX_SAFE_INTEGER])assert.throws(()=>preparePrintJob({...base,copies}),/whole|safe|large/i);
});
test('page windows include copies, variable quantities and reordered records exactly once',async()=>{
 const payload={...base,rows:[rows.at(-1),rows[0],rows[1]],multiField:'part',multiItems:[{value:'A',qty:2},{value:'B',qty:3}],copies:3};
 const all=preparePrintJob(payload),result=[];
 for(let start=0;start<all.count;start+=7){
  const job=await preparePrintJobAsync(payload,{}, {range:{start,length:7}});
  assert.equal(job.totalPages,45);assert.equal(job.count,Math.min(7,45-start));
  result.push(...job.dataList);
 }
 assert.deepEqual(result,all.dataList);
 const last=await preparePrintJobAsync({...base,serialization:{enabled:true,count:10003,field:'id',start:'00001',step:1},copies:2},{},{previewOnly:true,range:{start:10003*10003*2-1,length:1}});
 assert.equal(last.count,1);assert.equal(last.dataList[0].id,'10003');assert.equal(last.dataList[0].code,rows.at(-1).code);
});
function runtime(opts={}){
 const handlers=new Map(),sent=[];
 const api=require('../gui/print-ipc')({ipcMain:{handle:(name,fn)=>handlers.set(name,fn)},settings:()=>({}),saveSettings:()=>({}),printerNames:async()=>[],sendNetwork:async(host,port,bytes)=>{assert.equal(host,'127.0.0.1');sent.push(bytes);},...opts});
 return {api,handlers,sent};
}
test('one Print streams every record in order, yields to timers, and the final preview page matches',async()=>{
 const {api,handlers,sent}=runtime();
 const last=await handlers.get('prepare-print-job')({}, {...base,previewOnly:true,pageRange:{start:10002,length:30}});
 assert.ok(last.ok,last.error);assert.equal(last.count,1);assert.equal(last.totalPages,10003);assert.equal(last.dataList[0].code,'X010003');
 let ticks=0;const timer=setInterval(()=>ticks++,3);
 try{
  const result=await api.print(base);
  assert.equal(result.count,10003);assert.equal(result.labels,10003);assert.equal(sent.length,1);
  assert.deepEqual(readCodes(sent[0]),rows.map(row=>row.code));assert.ok(ticks>=3,'main loop never yielded');
 }finally{clearInterval(timer);}
});
test('one ZPL file with full counts, no real destination and no partial overwrite after an invalid page',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'qlabel-bulk-'));t.after(()=>fs.rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100}));
 const file=path.join(dir,'out.zpl');let prompts=0;
 const {api,sent}=runtime({dialog:{showSaveDialog:async()=>{prompts++;return {filePath:file}}}});
 const output=await api.print({...base,toFile:true});
 assert.equal(prompts,1);assert.equal(output.count,10003);assert.equal(sent.length,0);
 assert.deepEqual(readCodes(await fs.readFile(file)),rows.map(row=>row.code));
});
test('a single counter reservation covers all windows, preview and cancellation do not consume serials',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'qlabel-counter-'));t.after(()=>fs.rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100}));
 const serialStore=require('../lib/source-serialization').createStore(path.join(dir,'ledger.json'));
 const doc=require('../gui/source-model').migrate({...template,data_sources:{code:{type:'serial',start:1,step:1,digits:5,prefix:'X'}}});
 const payload={template:doc,connection,serialization:{enabled:true,count:5002},copies:2};
 const {api,sent}=runtime({serialStore,dialog:{showSaveDialog:async()=>({canceled:true})}});
 const at=async start=>(await preparePrintJobAsync(payload,{}, {previewOnly:true,serialStore,range:{start,length:1}})).dataList[0];
 const read=async start=>require('../gui/object-data').resolve(doc.elements[0],await at(start));
 assert.equal(await read(10003),'X05002');
 assert.equal((await api.print({...payload,toFile:true})).canceled,true);assert.equal(await read(0),'X00001');
 const result=await api.print(payload);assert.equal(result.count,10004);
 assert.equal(sent.length,1);assert.deepEqual(readCodes(sent[0]),Array.from({length:10004},(_,i)=>'X'+String(Math.floor(i/2)+1).padStart(5,'0')));
 assert.equal(await read(0),'X05003');
});
test('cancel during preparation rolls back reserved serials and preserves an existing file',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'qlabel-stop-'));t.after(()=>fs.rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100}));
 const file=path.join(dir,'old.zpl');await fs.writeFile(file,'previous');
 const serialStore=require('../lib/source-serialization').createStore(path.join(dir,'ledger.json'));
 const doc=require('../gui/source-model').migrate({...template,data_sources:{code:{type:'serial',start:1,step:1,digits:5,prefix:'X'}}});
 const job={template:doc,connection,toFile:true,serialization:{enabled:true,count:10003},reportProgress:true};
 const {api,sent}=runtime({serialStore,dialog:{showSaveDialog:async()=>({filePath:file})}});
 const result=await api.print(job,undefined,undefined,async part=>part.start>0?{canceled:true}:{ok:true});
 assert.equal(result.canceled,true);assert.equal(sent.length,0);
 assert.equal(await fs.readFile(file,'utf8'),'previous');assert(!(await fs.readdir(dir)).some(n=>n.startsWith('.qlabel-print-')));
 const page=await preparePrintJobAsync(job,{}, {previewOnly:true,serialStore,range:{start:0,length:1}});
 assert.equal(require('../gui/object-data').resolve(doc.elements[0],page.dataList[0]),'X00001');
 await assert.rejects(api.print(job,undefined,undefined,async part=>part.start?{ok:false,error:'bad page'}:{ok:true}),/bad page/);
 assert.equal(await fs.readFile(file,'utf8'),'previous');
});
test('large RAW spool streams over one loopback connection with no missing bytes',async t=>{
 const net=require('node:net'),{once}=require('node:events');
 let calls=0,bytes=0;
 const server=net.createServer(socket=>{calls++;socket.on('data',chunk=>{bytes+=chunk.length;});socket.on('end',()=>server.emit('done'));});
 server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>server.close());
 const done=once(server,'done');
 const {api}=runtime({sendNetwork:async(host,port,data)=>{
  assert(data instanceof require('node:fs').ReadStream);
  return require('../lib/print').sendNetwork(host,port,data);
 }});
 const output=await api.print({...base,connection:{...connection,port:server.address().port},rows:rows.map(r=>({code:r.code+'a'.repeat(850)}))});
 await done;assert.equal(calls,1);assert.equal(output.count,10003);assert.equal(bytes,output.bytes);assert(bytes>8*1024*1024);
});
test('Windows driver is called once and one final vector PDF preserves all 10,003 pages in order',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'qlabel-pages-'));t.after(()=>fs.rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100}));
 let loads=0,prints=0,pdfs=0;
 const {PDFDocument}=require('pdf-lib');
 class BrowserWindow{
  webContents={print:(_,cb)=>{prints++;cb(true);},printToPDF:async()=>{
   pdfs++;const doc=await PDFDocument.create();
   for(const id of this.codes)doc.addPage([Number(id.slice(1)),40]);
   return doc.save();
  }};
  codes=[];
  async loadFile(file){
   const page=await fs.readFile(file,'utf8');loads++;
   assert.equal(page.match(/<body>/g).length,1);assert.equal(page.match(/<\/body>/g).length,1);
   this.codes=[...page.matchAll(/<text>(X\d+)<\/text>/g)].map(m=>m[1]);
   assert(this.codes.length);
   if(loads===1)assert.deepEqual(this.codes,rows.map(r=>r.code));
  }
  isDestroyed(){return false} destroy(){}
 }
 const {vectors}=require('../gui/print-part-bridge');
 for(const driver of [true,false]){
  const pages=await vectors(base,driver,async part=>{
   if(part.sending)return {ok:true};
   assert.equal(part.driver,driver);assert(part.count<=32);assert.equal(part.total,10003);
   return {ok:true,svgPages:part.job.dataList.map(r=>'<svg><text>'+r.code+'</text></svg>'),width_mm:60,height_mm:30};
  },{});
  const opts={BrowserWindow,tmpDir:dir,deviceName:'mock',...pages};
  if(driver)assert.equal((await require('../lib/driver-print').printSvgPages(opts)).count,10003);
  else {
   const pdf=await PDFDocument.load(await require('../lib/export-pdf').renderPdf(opts));
   assert.equal(pdf.getPageCount(),10003);
   assert.deepEqual(pdf.getPages().map(page=>page.getWidth()),rows.map(row=>Number(row.code.slice(1))));
  }
 }
 assert.deepEqual([loads,prints,pdfs],[41,1,40]);assert.deepEqual(await fs.readdir(dir),[]);
 const svgPages=Array(10003).fill('<svg></svg>');svgPages[10002]='<svg onload="unsafe"></svg>';
 await assert.rejects(require('../lib/driver-print').printSvgPages({BrowserWindow,tmpDir:dir,deviceName:'mock',svgPages,width_mm:50,height_mm:20}),/active content/);
 assert.equal(prints,1);assert.deepEqual(await fs.readdir(dir),[]);
});
test('connected records may be projected on demand with stored Excel values intact',()=>{
 const c=require('../lib/database/connections');
 const table={name:'inventory',columns:['code'],rows},doc=c.commit({...template},{tables:[table],fields:{code:'code'},rawRows:rows},table);
 const lazy=c.effectiveRows(doc,{lazy:true}),full=c.effectiveRows(doc);
 assert.equal(lazy.length,10003);assert.deepEqual(lazy.read(10002),full[10002]);assert.deepEqual(lazy.read(0),full[0]);
 assert.equal(c.storage.artwork(doc).database_connection.rows.length,0);
 assert.equal(doc.database_connection.rows.length,10003);
});
