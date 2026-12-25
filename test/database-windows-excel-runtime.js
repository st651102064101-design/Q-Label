'use strict';
// Integration tests. Requires x64 Microsoft Excel ODBC and ACE OLE DB 16.0.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const XLSX = require('xlsx');
const {queryWindowsMetadata, readWindowsDatabase} = require('../lib/database/windows-provider');

const long = 'หัวฉลาก ' + 'กข'.repeat(190) + '\nท้ายฉลาก 00000001';
const id = i => i <= 20 ? 1000 + i : i === 23 ? '000100002000030004' : 'A-' + i;
const note = i => i === 3 ? null : i === 24 ? 'a'.repeat(255) : i === 25 ? long :
  i === 26 ? 'b'.repeat(256) : i === 58 ? 'x'.repeat(400) : 'note ' + i;
function fixture(dir, ext) {
  const file = path.join(dir, 'products.' + ext);
  const book = XLSX.utils.book_new();
  const values = [['code', 'qty', 'note', 'price', 'mixed', 'flag']];
  for (let i = 1; i <= 60; i++) {
    values.push([id(i), i, note(i), 12.5, i === 28 ? 721 : 'P-' + i, i === 29 ? 'N/A' : true]);
  }
  const sheet = XLSX.utils.aoa_to_sheet(values, {sheetStubs:true});
  XLSX.utils.book_append_sheet(book, sheet, 'Mixed');
  XLSX.writeFile(book, file, {bookSST:true});
  fs.writeFileSync(file + '.dsn', '[ODBC]\r\nDRIVER=Microsoft Excel Driver (*.xls, *.xlsx, *.xlsm, *.xlsb)\r\nDBQ=' + file + '\r\n');
  fs.writeFileSync(file + '.udl', '\ufeff[oledb]\r\n; Everything after this line is an OLE DB initstring\r\nProvider=Microsoft.ACE.OLEDB.16.0;Data Source=' + file + ';Extended Properties="Excel 12.0 Xml;HDR=YES;IMEX=1"\r\n', 'utf16le');
  return file;
}
function check(data, n) {
  assert.deepEqual(data.columns, ['code', 'qty', 'note', 'price', 'mixed', 'flag']);
  assert.equal(data.rows.length, n);
  const errors = [];
  for (const [index,row] of data.rows.entries()) {
    const i = index + 1;
    const expected = {code:String(id(i)), qty:String(i), note:note(i) || '', price:'12.5',
      mixed:i === 28 ? '721' : 'P-' + i, flag:i === 29 ? 'N/A' : 'True'};
    for (const [field,text] of Object.entries(expected)) {
      if (row[field] !== text) errors.push([i,field,text.length,String(row[field]).length]);
    }
  }
  assert.deepEqual(errors, [], 'row, field, expected length, actual length: ' + JSON.stringify(errors.slice(0,10)));
}
for (const ext of ['xlsx','xls','xlsb','xlsm']) {
  for (const route of ['odbc','oledb',...(ext==='xlsx'?['udl']:[])]) {
    test(route+' reads Excel .'+ext+' mixed columns and long labels exactly', async t => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-excel-'));
      t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
      const file = fixture(dir,ext);
      const typeId = route === 'udl' ? 'oledb' : route;
      const config = route === 'udl' ? {udl:file+'.udl'} : route === 'odbc' ?
        {fileDsn:file+'.dsn'} : {provider:'Microsoft.ACE.OLEDB.16.0', dataSource:file};
      const query = (operation, selection) => queryWindowsMetadata({typeId,config,operation,selection,limit:50});
      const [selection] = await query('schema');
      assert.equal(selection.name, 'Mixed$');
      const preview = await query('preview',selection);
      const read = await query('read',selection);
      const [eager] = await readWindowsDatabase(typeId,config);
      assert.equal(preview.hasMore,true);
      assert.equal(preview.complete,false);
      assert.equal(read.complete,true);
      assert.deepEqual(Object.keys(preview).sort(),['columns','complete','hasMore','rows']);
      assert.deepEqual(Object.keys(eager).sort(),['columns','name','rows']);
      check(preview,50);
      check(read,60);
      check(eager,60);
      assert.deepEqual(preview.rows, read.rows.slice(0,50));
      assert.deepEqual(read.rows,eager.rows);
    });
  }
}

test('UDL with HDR=NO includes the first row and reads the exact defined range',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-range-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=fixture(dir,'xlsx');
  const book=XLSX.readFile(file);
  book.Workbook.Names=[{Name:'Subset', Ref:'Mixed!$A$2:$C$30'}];
  XLSX.writeFile(book,file);
  const udl=file+'.udl';
  fs.writeFileSync(udl,fs.readFileSync(udl,'utf16le').replace('HDR=YES','HDR=NO'),'utf16le');
  const request={typeId:'oledb',config:{udl}};
  const selection=(await queryWindowsMetadata({...request,operation:'schema'})).find(s=>s.name==='Subset');
  assert.ok(selection);
  const table=await queryWindowsMetadata({...request,operation:'read',selection});
  assert.deepEqual(table.columns,['F1','F2','F3']);
  assert.equal(table.rows.length,29);
  for (const [index,row] of table.rows.entries()) {
    const i=index+1;
    assert.deepEqual(row,{F1:String(id(i)),F2:String(i),F3:note(i)||''});
  }
});

test('File DSN respects a quoted worksheet, an offset header and blank records',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-offset-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=fixture(dir,'xlsx'),book=XLSX.utils.book_new();
  const values=[['code','note'],...Array.from({length:60},(_,i)=>i===10?[]:[id(i+1),note(i+1)])];
  const sheet=XLSX.utils.sheet_add_aoa({},values,{origin:'C4'});
  sheet['!ref']='C4:D64';
  XLSX.utils.book_append_sheet(book,sheet,"It's a.test");
  XLSX.writeFile(book,file);
  const request={typeId:'odbc',config:{fileDsn:file+'.dsn'}};
  const [selection]=await queryWindowsMetadata({...request,operation:'schema'});
  const preview=await queryWindowsMetadata({...request,operation:'preview',selection,limit:30});
  const table=await queryWindowsMetadata({...request,operation:'read',selection});
  assert.equal(table.rows.length,60);
  assert.equal(preview.hasMore,true);
  assert.deepEqual(preview.rows,table.rows.slice(0,30));
  for (const [index,row] of table.rows.entries()) {
    const i=index+1;
    assert.deepEqual(row,i===11?{code:'',note:''}:{code:String(id(i)),note:note(i)||''});
  }
});

for(const typeId of ['odbc','oledb']){
  test(typeId+' refreshes OFFSET and INDEX workbook ranges without exposing other cells',async t=>{
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-dynamic-'));
    t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
    const file=fixture(dir,'xlsx');
    const config=typeId==='odbc'?{fileDsn:file+'.dsn'}:{provider:'Microsoft.ACE.OLEDB.16.0',dataSource:file};
    const query=(operation,selection,limit=5)=>queryWindowsMetadata({typeId,config,operation,selection,limit});
    function update(n){
      const book=XLSX.utils.book_new();
      const rows=[['outside','code','qty','note','hidden']];
      for(let i=1;i<=n;i++)rows.push(['private',id(i),i,note(i),'private']);
      XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet(rows),'Product List');
      book.Workbook={Names:[
        {Name:'OffsetLabels',Ref:"OFFSET('Product List'!$B$1,0,0,COUNTA('Product List'!$C:$C),3)"},
        {Name:'IndexLabels',Ref:"'Product List'!$B$1:INDEX('Product List'!$D:$D,COUNT('Product List'!$C$2:$C$500)+1)"},
        {Name:'OtherBook',Ref:"OFFSET('[other.xlsx]Products'!A1,0,0,10,3)"}
      ]};
      XLSX.writeFile(book,file);
    }
    update(60);
    const schema=await query('schema');
    const named=schema.filter(x=>x.kind==='view');
    assert.deepEqual(named.map(x=>x.name).sort(),['IndexLabels','OffsetLabels']);
    for(const selection of named){
      assert.deepEqual((await query('describe',selection)).columns,['code','qty','note']);
      const preview=await query('preview',selection,30);
      assert.equal(preview.rows.length,30);
      assert.equal(preview.hasMore,true);
      assert.equal(preview.rows[22].code,id(23));
      assert.equal(preview.rows[24].note,long);
      const table=await query('read',selection);
      assert.equal(table.rows.length,60);
      assert.deepEqual(table.rows[57],{code:id(58),qty:'58',note:note(58)});
    }
    const all=await readWindowsDatabase(typeId,config);
    for (const {name} of named) assert.equal(all.find(t=>t.name===name).rows[24].note,long);
    update(4);
    for(const selection of named){
      const result=await query('preview',selection);
      assert.equal(result.complete,true);
      assert.equal(result.rows.length,4);
    }
    await assert.rejects(query('read',{...named[0],name:'OtherBook'}),{code:'INVALID_TABLE_SELECTION'});
    await assert.rejects(query('read',{...named[0],catalog:'wrong'}),{code:'INVALID_TABLE_SELECTION'});
  });
}

for(const typeId of ['odbc','oledb']){
  test(typeId+' imports complete large worksheets with one selection each and refreshes legacy batch views',async t=>{
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-pages-'));
    t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
    const file=fixture(dir,'xlsx');
    const config=typeId==='odbc'?{fileDsn:file+'.dsn'}:{provider:'Microsoft.ACE.OLEDB.16.0',dataSource:file};
    const query=(operation,selection)=>queryWindowsMetadata({typeId,config,operation,selection,limit:5});
    const book=XLSX.utils.book_new();
    const full='ก'.repeat(12000);
    for (const [name,count] of [['Lots',10003],['Memo',1001]]) {
      const values=Array.from({length:count},(_,i)=>[String(i+1).padStart(6,'0'),name==='Lots'?'item '+(i+1):full]);
      XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['code','value'],...values]),name);
    }
    XLSX.writeFile(book,file,{bookSST:true});
    const schema=await query('schema');
    for (const [name,count] of [['Lots',10003],['Memo',1001]]) {
      const selected=schema.find(s=>s.name===name+'$');
      assert.ok(selected);
      assert.equal(schema.some(s=>s.name.startsWith(name+'$ (rows ')),false);
      const preview=await query('preview',selected);
      assert.equal(preview.rows.length,5);
      assert.equal(preview.hasMore,true);
      const whole=await query('read',selected);
      assert.equal(whole.complete,true);
      assert.equal(whole.rows.length,count);
      for (const [i,row] of whole.rows.entries()) {
        assert.equal(row.code,String(i+1).padStart(6,'0'));
        assert.equal(row.value,name==='Lots'?'item '+(i+1):full);
      }
      if(name==='Memo')assert.ok(Buffer.byteLength(JSON.stringify(whole))>32*1024*1024);
      config.legacyBatchViews=true;
      const pages=(await query('schema')).filter(s=>s.name.startsWith(name+'$ (rows '));
      assert.equal(pages.length,2);
      let index=0;
      for (const page of pages){
        const data=await query('read',page);
        assert.equal(data.complete,true);
        assert.deepEqual(data.columns,['code','value']);
        assert.ok(data.rows.length<=10000);
        assert.ok(Buffer.byteLength(JSON.stringify(data))<=32*1024*1024);
        for (const row of data.rows){
          index++;
          assert.equal(row.code,String(index).padStart(6,'0'));
          assert.equal(row.value,name==='Lots'?'item '+index:full);
        }
      }
      assert.equal(index,count);
      delete config.legacyBatchViews;
    }
  });
}
