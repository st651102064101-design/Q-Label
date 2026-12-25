'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const X=require('xlsx');
const {ranges,materialize}=require('../lib/database/excel-defined-range');
function sample(expressions){
 const book=X.utils.book_new();
 X.utils.book_append_sheet(book,X.utils.sheet_add_aoa({},[['unrelated','id','qty'],['secret','00042',15],['secret','A-2',0]],{origin:'B3'}),'Data');
 book.Workbook={Names:expressions.map((Ref,i)=>({Name:'Data'+i,Ref}))};
 return book;
}
test('Excel rectangular dynamic names keep their own origin and preview bound',()=>{
 const book=sample(['OFFSET(Data!$B$2,1,1,COUNTA(Data!$D:$D),2)','Data!$C3:INDEX(Data!$D$3:$D$9,COUNT(Data!D4:D9)+1)']);
 const named=ranges(book,[]);
 assert.equal(named.length,2);
 for(const {spec} of named){
  const data=materialize(book,spec,'preview',1,1024);
  assert.deepEqual(data,{columns:['id','qty'],rows:[{id:'00042',qty:'15'}],complete:false,hasMore:true});
  assert.deepEqual(materialize(book,spec,'read',null,1024).rows[1],{id:'A-2',qty:'0'});
 }
});
test('Excel skips external, invalid, unrelated and multi-sheet expressions',()=>{
 const book=sample(["OFFSET('[other.xlsx]Data'!C3,0,0,3,2)",'OFFSET(Data!$C3,0,0,COUNTA(Other!A:A),2)',
  'OFFSET(Data!C3,0,-9,9,1)','OFFSET(Data!XFD1,0,0,3,2)','INDIRECT("A1:C3")','Data!A1:INDEX(Other!C:C,1)','OFFSET(Data!C3,0,0,3,2)']);
 assert.deepEqual(ranges(book,[{name:'Data6'}]),[]);
});
test('Excel reads large computed ranges and still checks headers and explicit budgets',()=>{
 const book=sample(['OFFSET(Data!$C$3,0,0,10002,2)','OFFSET(Data!C3,0,0,3,2)','OFFSET(Data!C3,0,0,3,3)']);
 const [large,normal,blank]=ranges(book,[]);
 assert.equal(materialize(book,large.spec,'read').rows.length,10001);
 for(const [entry,budget,code] of [[normal,10,'SNAPSHOT_BYTE_LIMIT'],[blank,1024,'DUPLICATE_COLUMNS']])
  assert.throws(()=>materialize(book,entry.spec,'read',null,budget),{code});
});

test('Excel batch views retain headers, exact row boundaries and byte budgets, even when the last batch is short',()=>{
 const {batches}=require('../lib/database/excel-defined-range');
 const book=X.utils.book_new();
 const values=Array.from({length:10003},(_,i)=>[String(i+1).padStart(6,'0'),i+1]);
 X.utils.book_append_sheet(book,X.utils.aoa_to_sheet([['code','n'],...values]),'Labels');
 const set=batches(book,['Labels']);
 assert.deepEqual(set.map(item=>item.name),['Labels$ (rows 1-10000)','Labels$ (rows 10001-10003)']);
 const first=materialize(book,set[0].spec,'read',null,32*1024*1024);
 const rest=materialize(book,set[1].spec,'read',null,32*1024*1024);
 assert.equal(first.rows.length,10000);
 assert.equal(first.rows.at(-1).code,'010000');
 assert.deepEqual(rest.columns,['code','n']);
 assert.deepEqual(rest.rows.map(r=>r.code),['010001','010002','010003']);
 const small=sample([]);
 small.Sheets.Data['!ref']='B3:D5';
 assert.equal(batches(small,['Data']).length,0);
 const split=batches(small,['Data'],70);
 assert.deepEqual(split.map(b=>materialize(small,b.spec,'read',null,120).rows[0].id),['00042','A-2']);
 assert.deepEqual(batches(book,[]),[]);
});
