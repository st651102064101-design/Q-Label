'use strict';
// Validate raw Connect label data results, including cases where a wizard logged a failure and exited normally.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const dir = path.resolve(process.argv[2] || 'test-results/database-2051-final','out');
const read = name => fs.readFileSync(path.join(dir,name),'utf8').trim();
const lines = name => read(name+'.jsonl').split(/\r?\n/).map(line=>JSON.parse(line));
const csv = ['files','access','noace','sql','odbc','oledb'].flatMap(n=>JSON.parse(read('checks-'+n+'.json')));
assert.equal(csv.length,122,'incomplete provider checks');
assert.deepEqual(csv.filter(c=>!c.pass).map(c=>[c.type,c.name]),[]);
const expected = ['text','xml','excel','access','sqlite','sqlserver','json','azure-sql','oledb','odbc'];
const readAll = name => ['files','drivers'].flatMap(k=>lines('wizard-'+k+'/'+name)).filter(r=>r.type);
const records = rows => rows.map(row=>Object.fromEntries(Object.entries(row).filter(([key])=>!key.startsWith('$qlabel.')).map(([key,value])=>[key,String(value??'')])));
const wiz = readAll('results'), restart = readAll('again');
for(const group of [wiz,restart]) assert.deepEqual(group.map(r=>r.type).sort(),[...expected].sort());
for(const r of wiz){
  const again=restart.find(x=>x.type===r.type);
  assert(!r.fail&&!again.fail&&r.wizard.preview.length,r.type);
  const rows=records(r.finish.rows);
  assert.equal(rows.length,2,r.type);
  for(const [i,label] of [r.label1,r.label2].entries()){
    assert(Object.keys(label).length,r.type);
    for(const [key,value] of Object.entries(label))assert.equal(String(value),rows[i][key]??'',r.type+' '+key);
  }
  assert.equal(r.nav1.text,'1 of 2');assert.equal(r.nav2.text,'2 of 2');
  for(const batch of [r.print,r.reopen.rows,r.openClose.afterClose,r.printAfterClose])assert.deepEqual(records(batch),rows,r.type);
  assert(!r.reopen.savedPassword&&!r.refresh.error&&!again.message,r.type);
  assert.equal(r.refresh.afterClose[0].name,'CHANGED');assert.equal(again.name,'RESTARTED');
}
const edges=lines('wizard-edge/results').filter(x=>x.name);
assert.equal(edges.length,22);
for(const item of edges)assert(!item.fail&&!item.fatal,item.name);
const edge=name=>edges.find(x=>x.name.startsWith(name));
for(const [name,count] of [['xml 2',1],['xml 1',2],['json 2',1],['csv gains',1]]){
  const {after}=edge(name);assert.equal(after.length,count);assert(Object.values(after[0]).includes('CHANGED'));
}
for(const name of ['csv loses','csv deleted'])assert.deepEqual(edge(name).after,edge(name).before);
const code='106141412345678908';
assert.equal(edge('excel text').after[0].sscc,code);assert.equal(edge('excel text').after[0].price,'12.50');
const pick=edge('file button');assert(pick.keepsPath);assert.equal(pick.after[0].name,'CHANGED');
for(const x of edges.filter(e=>e.name.startsWith('barcode and table'))){
  assert.equal(x.after.barcodeTyped.printWindow,code);
  if(x.after.barcodeChosen?.printWindow)assert.equal(x.after.barcodeChosen.printWindow,code);
}
for(const [name,pattern] of [['free-form',/0001/],['missing key',/0002/],['windows-874',/ชาเขียว/],['10,001',/10001 records.*010001/],['password workbook',/password/i],['password database',/password/i]]){
  assert.match(edge('message: '+name).message,pattern);
}
const prints=lines('wizard-print/results').filter(x=>x.type==='print');
assert.equal(prints.length,9);
assert.equal(prints.find(x=>x.schema===1).text,code);
assert.equal(prints.find(x=>x.addedTextObjects!==undefined).addedTextObjects,0);
assert.match(prints.find(x=>x.name.startsWith('Print when')).result,/พิมพ์ได้ 2 ดวง/);
const decoded=prints.filter(r=>r.labels).flatMap(r=>Object.values(r).filter(Array.isArray).flat());
assert.equal(decoded.length,43);assert(decoded.every(x=>x==='ถูกและสแกนได้'));
const pages=lines('print-window/results');
assert.equal(pages.length,4);
let scans=0;
for(const page of pages){
  assert.equal(page.pictureStripes,'160/160');
  for(const mode of ['printWindow','driver','pdf']){
    for(const name of ['Common Code 128','Catalog Code 128','Catalog QR','Common QR']){
      assert.equal(page[mode][name],name==='Common Code 128'?'12345678':code);scans++;
    }
  }
}
const report={verified:true,providers:expected.length,checks:csv.length,edgeScenarios:edges.length,recordScans:decoded.length,outputScans:scans,checked:new Date()};
fs.writeFileSync(path.join(dir,'verified.json'),JSON.stringify(report,null,2)+'\n');
console.log(report);
