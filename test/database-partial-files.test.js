'use strict';
// One sheet, table or view that cannot be read must not close the whole file: the others work, and only the bad one says what is wrong with it.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const ExcelJS=require('exceljs'),XLSX=require('xlsx'),initSqlJs=require('sql.js');
const api=require('../lib/database-import');
const {createProviderRegistry}=require('../lib/database/provider-registry');
async function open(t,type,bytes,options){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-partial-')),file=path.join(dir,'data');fs.writeFileSync(file,bytes);
 const resource=await createProviderRegistry({timeLeadingZero:async()=>false}).open(type,{filePath:file},{metadataOnly:true,...options});t.after(async()=>{await resource.dispose();fs.rmSync(dir,{recursive:true,force:true});});
 const tables=await resource.schema(),id=name=>tables.find(table=>table.name===name).id;
 return {file,resource,names:tables.map(table=>table.name),id,preview:name=>resource.preview({selection:{tableId:id(name)}}),read:name=>resource.read({selection:{tableId:id(name)}}),finish:name=>resource.materialize({selection:{tableIds:[id(name)]}})};
}
async function sqlite(sql,fill){
 const SQL=await initSqlJs(),db=new SQL.Database();try{db.run(sql);fill?.(db);return new Uint8Array(db.export());}finally{db.close();}
}
const numbers=(name,count)=>`CREATE TABLE ${name}(n TEXT);WITH RECURSIVE c(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM c WHERE i<${count}) INSERT INTO ${name} SELECT i FROM c;`;
const products="CREATE TABLE Products(code TEXT,name TEXT);INSERT INTO Products VALUES('0001','ชา');";
const many=Array.from({length:10001},(_,i)=>[String(i+1)]);
const sheets={
 Notes:[['Prices','','2026'],['see','the','rest']],Twice:[['a','a'],['1','2']],Big:[['n'],...many],Products:[['code','name'],['0001','ชา']],Other:[['id'],['7']],
};
const books={
 xlsx:async names=>{const book=new ExcelJS.Workbook();for(const name of names){const sheet=book.addWorksheet(name);if(name==='Formula'){sheet.addRow(['total']);sheet.getCell('A2').value={formula:'1+1'};}else sheet.addRows(sheets[name]);}return new Uint8Array(await book.xlsx.writeBuffer());},
 biff8:async names=>{const book=XLSX.utils.book_new();for(const name of names)XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet(sheets[name]),name);return new Uint8Array(XLSX.write(book,{type:'array',bookType:'biff8'}));},
};
for(const kind of ['xlsx','biff8'])test('Excel '+kind+': every sheet is listed, a good one works and a bad one says why',async t=>{
 const names=['Notes','Twice','Big','Products','Other'],bytes=await books[kind](names),h=await open(t,'excel',bytes);
 assert.equal(h.names[0],'Big','the first table is a usable one');assert.deepEqual([...h.names].sort(),[...names].sort());assert.ok(h.names.indexOf('Products')<h.names.indexOf('Other'));
 assert.deepEqual((await h.preview('Products')).rows,[{code:'0001',name:'ชา'}]);assert.deepEqual((await h.finish('Products')).tables[0].rows,[{code:'0001',name:'ชา'}]);
 for(const name of ['Notes','Twice'])for(const step of ['preview','read','finish'])await assert.rejects(h[step](name),{code:'DUPLICATE_COLUMNS',message:/blank or repeated column names/},name+' '+step);
 const big=await h.preview('Big');assert.equal(big.rows.length,50);assert.equal(big.hasMore,true);assert.equal(big.rows[49].n,'50');
 for(const step of ['read','finish']){const result=await h[step]('Big');assert.deepEqual((result.tables?.[0]||result).rows.map(row=>[row.n]),many);}
 const alone=await open(t,'excel',await books[kind](['Products']));assert.equal(alone.id('Products'),h.id('Products'),'a saved label finds its table');
 assert.deepEqual((await api.importFile('excel',bytes)).map(table=>table.name),['Big','Products','Other'],'other callers get the usable sheets');
});
test('Excel: a formula without a saved result closes its own sheet only',async t=>{
 const bytes=await books.xlsx(['Formula','Products']),h=await open(t,'excel',bytes);assert.deepEqual(h.names,['Products','Formula']);
 await assert.rejects(h.preview('Formula'),{message:'Excel formula has no saved result. Recalculate and save the workbook first.'});assert.equal((await h.read('Products')).rows.length,1);
 await assert.rejects(api.importFile('excel',await books.xlsx(['Formula'])),{message:'Excel formula has no saved result. Recalculate and save the workbook first.'});
});
test('a workbook in which every sheet is fine keeps its order',async t=>{
 const h=await open(t,'excel',await books.xlsx(['Other','Products']));assert.deepEqual(h.names,['Other','Products']);
});
test('a large sheet previews 50 rows and imports all rows',async t=>{
 const h=await open(t,'excel',await books.xlsx(['Big']));assert.equal((await h.preview('Big')).rows.length,50);assert.equal((await h.finish('Big')).tables[0].rows.length,10001);
 assert.equal((await api.importFile('excel',await books.xlsx(['Big'])))[0].rows.at(-1).n,'10001');
});
test('SQLite: a broken view, a missing module and a big table leave the others usable',async t=>{
 const bytes=await sqlite(numbers('Big',10001)+products+'CREATE TABLE Gone(x);CREATE VIEW Broken AS SELECT x FROM Gone;CREATE VIEW Late AS SELECT json(code) AS j FROM Products;DROP TABLE Gone;',db=>{
  db.run("PRAGMA writable_schema=1;INSERT INTO sqlite_master(type,name,tbl_name,rootpage,sql) VALUES('table','Search','Search',0,'CREATE VIRTUAL TABLE Search USING fts5(body)');PRAGMA writable_schema=0;");
 }),h=await open(t,'sqlite',bytes);
 assert.equal(h.names[0],'Big');assert.deepEqual([...h.names].sort(),['Big','Broken','Late','Products','Search']);
 assert.deepEqual((await h.finish('Products')).tables[0].rows,[{code:'0001',name:'ชา'}]);
 for(const step of ['preview','read','finish']){
  await assert.rejects(h[step]('Broken'),{name:'DatabaseFileError',message:/Broken.*no such table: (main\.)?Gone/},step);
  await assert.rejects(h[step]('Search'),{name:'DatabaseFileError',message:/Search.*fts5/},step);
  await assert.rejects(h[step]('Late'),{name:'DatabaseFileError',message:/Late.*malformed JSON/},step);
 }
 const big=await h.preview('Big');assert.equal(big.rows.length,50);assert.equal(big.hasMore,true);assert.equal(big.complete,false);assert.deepEqual((await h.read('Big')).rows.map(r=>[r.n]),many);
 assert.deepEqual((await api.importFile('sqlite',bytes)).map(table=>table.name),['Big','Products']);
 const only=await sqlite('CREATE TABLE Gone(x);CREATE VIEW Broken AS SELECT x FROM Gone;DROP TABLE Gone;');await assert.rejects(api.importFile('sqlite',only),/no such table/);
});
test('SQLite: exactly 10,000 rows are read, and a repeated or blank column name is told',async t=>{
 const h=await open(t,'sqlite',await sqlite(numbers('Full',10000)+'CREATE TABLE Blank("" TEXT,b TEXT);'));assert.deepEqual(h.names,['Full','Blank']);
 assert.equal((await h.read('Full')).rows.length,10000);const preview=await h.preview('Full');assert.equal(preview.hasMore,true);await assert.rejects(h.preview('Blank'),{code:'DUPLICATE_COLUMNS'});
});
test('SQLite: more than 64 tables are listed, and Refresh reads the file again',async t=>{
 const make=value=>sqlite(Array.from({length:70},(_,i)=>`CREATE TABLE T${i}(a TEXT);INSERT INTO T${i} VALUES('${value}');`).join('')),h=await open(t,'sqlite',await make('old'));
 assert.equal(h.names.length,70);assert.equal(h.names[0],'T0');assert.deepEqual((await h.finish('T69')).tables[0].rows,[{a:'old'}]);
 fs.writeFileSync(h.file,await make('new'));assert.deepEqual((await h.preview('T69')).rows,[{a:'old'}],'the opened file is used until it is read again');
 assert.deepEqual((await h.finish('T69')).tables[0].rows,[{a:'new'}]);assert.deepEqual((await h.preview('T1')).rows,[{a:'new'}]);
 fs.writeFileSync(h.file,'broken');await assert.rejects(h.finish('T69'),/not a SQLite database/);assert.deepEqual((await h.preview('T1')).rows,[{a:'new'}],'a failed Refresh keeps the last file');
 await h.resource.dispose();await assert.rejects(h.resource.preview({selection:{tableId:h.id('T1')}}),{code:'DATABASE_CLOSED'});
});
test('SQLite: showing the list does not read the rows of the tables',async()=>{
 const {openSqlite}=require('../lib/database/sqlite-reader'),{Database}=await initSqlJs();
 const bytes=await sqlite('CREATE TABLE A(a);INSERT INTO A VALUES(1);'+numbers('B',9000)),statement=Object.getPrototypeOf(new Database().prepare('SELECT 1')),step=statement.step;let steps=0;
 statement.step=function(...args){steps++;return step.apply(this,args);};
 try{const source=await openSqlite(bytes);assert.deepEqual(source.names,['A','B']);assert.ok(steps<10,steps+' steps');assert.deepEqual(source.read('B',2),{columns:['n'],rows:[{n:'1'},{n:'2'}],more:true});source.close();}finally{statement.step=step;}
});
