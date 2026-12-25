'use strict';
// A table from an Excel file carries the stored values beside the texts that are seen, because a filter, a sort order, a calculation or a script of a label made with
// version 0.2046 worked with them: {stored:{column:[string or null per record]}}, null where both are the same, and asShown for an .xls file.
const test=require('node:test'),assert=require('node:assert/strict');
const ExcelJS=require('exceljs/dist/exceljs.min.js'),XLSX=require('xlsx');
const api=require('../lib/database-import');
const {createProviderRegistry}=require('../lib/database/provider-registry');
const {createLazyTableResource}=require('../lib/database/lazy-table-resource');
const {storedText}=require('../lib/database/excel-text');
const {createTimeSetting}=require('../lib/database/windows-time-setting');
// columns {name:[cell, …]}; a cell is a value or [value, format]; both kinds of file. SSF keeps SheetJS from writing the formats of the file read before.
const formats={...XLSX.SSF.get_table()};
const files=columns=>['xlsx','biff8'].map(bookType=>{
  const names=Object.keys(columns),rows=Math.max(...names.map(name=>columns[name].length)),sheet={'!ref':'A1:'+XLSX.utils.encode_cell({r:rows,c:names.length-1})};
  names.forEach((name,c)=>[[name],...columns[name].map(cell=>Array.isArray(cell)?cell:[cell])].forEach(([v,z],r)=>{if(v!=null)sheet[XLSX.utils.encode_cell({r,c})]={t:{number:'n',boolean:'b',string:'s'}[typeof v],v,...(z&&{z})};}));
  return new Uint8Array(XLSX.write({SheetNames:['S'],Sheets:{S:sheet},SSF:{...formats}},{type:'buffer',bookType}));
});
const first=async(bytes,options)=>(await api.importFile('excel',bytes,options))[0];

const dates=time=>({date:[[46024,'dd/mm/yyyy']],made:[[46024+0.5,'dd/mm/yyyy hh:mm']],time:[[time(8,30),'h:mm']],span:[[time(26,30),'[h]:mm']],minutes:[[time(0,5,30),'mm:ss']],midnight:[[0,'h:mm']],hours:[[1.5,'[h]']]});
test('numbers, times, durations, TRUE and FALSE carry the value that version 0.2046 gave for them, in both kinds of file',async()=>{
  const at=(h,m,s=0)=>(h*3600+m*60+s)/86400,columns={qty:[[1250.5,'#,##0'],[20,'#,##0'],null],percent:[[0.15,'0%'],null,[-0.05,'0%']],hidden:[[0,'0;-0;;@'],[0,'#,##0;-#,##0;"-"'],[5,'0;-0;;@']],code:[[1,'00000'],'A1',12345],lot:[['A1','"LOT "@'],['A2',';;;'],'A3'],yes:[true,false,[5,'0.00']],calc:[0.1+0.2,8850999320014,'x']};
  for(const [i,file]of files({...columns,...dates(at)}).entries()){const table=await first(file);
    assert.deepEqual(table.stored,{qty:['1250.5',null,null],percent:['0.15',null,'-0.05'],hidden:['0','0',null],code:['1',null,null],lot:['A1','A2',null],yes:['true','false','5'],calc:['0.30000000000000004',null,null],
      time:['1899-12-30 08:30:00',null,null],span:['1899-12-31 02:30:00',null,null],minutes:['1899-12-30 00:05:30',null,null],midnight:['1899-12-30',null,null],hours:['1.5',null,null]});
    assert.equal(table.asShown,i?true:undefined);assert.deepEqual(table.rows.map(row=>row.hidden+'|'+row.lot),['|LOT A1','-|','5|A3']);
  }
});
test('a date with a time that its format hides, or a time with a hidden date, has both forms in both kinds of file',async()=>{
  const day=46024,full='2026-01-02 08:30:00',columns={date:[[day+8.5/24,'yyyy-mm-dd'],[day,'yyyy-mm-dd']],thai:[[day+8.5/24,'[$-41E]d mmm yyyy'],null],time:[[day+8.5/24,'hh:mm'],[day,'hh:mm']],clock:[[day+8.5/24,'h:mm AM/PM'],null],both:[[day+8.5/24,'dd/mm/yyyy hh:mm'],[day,'dd/mm/yyyy hh:mm']]};
  for(const [i,file]of files(columns).entries()){const table=await first(file);
    assert.deepEqual(table.rows,[{date:'2026-01-02',thai:'2026-01-02',time:'08:30',clock:'8:30 AM',both:full},{date:'2026-01-02',thai:'',time:'00:00',clock:'',both:'2026-01-02'}]);
    assert.deepEqual(table.stored,{date:[full,null],thai:[full,null],time:[full,'2026-01-02'],clock:[full,null]});assert.equal(table.asShown,i?true:undefined);}
});
test('a table in which every value is seen as it is stored is as before',async()=>{
  for(const file of files({name:['A1',null],date:[[46024,'dd/mm/yyyy'],[46024.5,'d/m/yy h:mm']],digits:['0001',[5,'0']],plain:[1500,0.15],format:[['A1','_(@_)'],['A2','General']],empty:[null,null]}))assert.deepEqual(Object.keys(await first(file)),['name','rows','columns']);
});
test('the stored value: whole seconds, 0.2046 took a unit for a date by mistake, and it did not know [h]',()=>{
  const day=46024,clock=(13*3600+44*60+59.6)/86400;
  assert.equal(storedText(day+clock,true),'2026-01-02 13:45:00');assert.equal(storedText(day-1462,true,true),'2026-01-02');assert.equal(storedText(1,true),'1899-12-31');assert.equal(storedText(-0.5,true),'1899-12-29 12:00:00');assert.equal(storedText(-0,false),'0');assert.equal(storedText(1e21,false),'1e+21');
});
test('a number whose unit looks like a part of a date is a number',async()=>{
  for(const file of files({size:[[25,'0\\ \\m\\m']],net:[[12.5,'0.0\\ \\d']]})){const table=await first(file);assert.deepEqual(table.rows,[{size:'25 mm',net:'12.5 d'}]);assert.deepEqual(table.stored,{size:['25'],net:['12.5']});}
});
test('formula results and errors have both forms too',async()=>{
  const book=new ExcelJS.Workbook(),sheet=book.addWorksheet('S'),formula=result=>({formula:'A9',result});sheet.addRow(['bad','sum','at','lot','yes','failed']);sheet.addRow([{error:'#N/A'},formula(1500),formula(0.5),formula('A1'),formula(true),formula({error:'#DIV/0!'})]);
  ['0','#,##0','h:mm','"LOT "@','General','0'].forEach((code,c)=>{sheet.getCell(2,c+1).numFmt=code;});const table=await first(new Uint8Array(await book.xlsx.writeBuffer()));
  assert.deepEqual(table.rows,[{bad:'#N/A',sum:'1,500',at:'12:00',lot:'LOT A1',yes:'TRUE',failed:'#DIV/0!'}]);assert.deepEqual(table.stored,{sum:['1500'],at:['1899-12-30 12:00:00'],lot:['A1'],yes:['true']});
});
test('an error in an .xls file is a text, although the file keeps a number for it',async()=>{
  const sheet={'!ref':'A1:B2',A1:{t:'s',v:'bad'},B1:{t:'s',v:'good'},A2:{t:'e',v:7},B2:{t:'n',v:1500,z:'#,##0'}};
  for(const bookType of ['xlsx','biff8']){const table=await first(new Uint8Array(XLSX.write({SheetNames:['S'],Sheets:{S:sheet},SSF:{...formats}},{type:'buffer',bookType})));assert.equal(table.rows[0].bad,'#DIV/0!');assert.deepEqual(table.stored,{good:['1500']});}
});
test('the stored values stay with their record when the sheet has empty rows, starts lower or has a merged cell',async()=>{
  const book=new ExcelJS.Workbook(),sheet=book.addWorksheet('S');sheet.getCell('B3').value='name';sheet.getCell('C3').value='qty';sheet.getCell('A3').value='no';
  for(const [row,name,qty]of [[4,'A',1500],[6,'B',20.5],[7,'C',null]]){sheet.getCell('B'+row).value=name;sheet.getCell('C'+row).value=qty;sheet.getCell('C'+row).numFmt='#,##0';}sheet.mergeCells('C6:C7');
  const xlsx=new Uint8Array(await book.xlsx.writeBuffer()),table=await first(xlsx);assert.deepEqual(table.rows.map(row=>row.name+row.qty),['A1,500','B21','C21']);assert.deepEqual(table.stored,{qty:['1500','20.5','20.5']});
  const cells={'!ref':'B3:C6',B3:{t:'s',v:'name'},C3:{t:'s',v:'qty'},B4:{t:'s',v:'A'},C4:{t:'n',v:1500,z:'#,##0'},B6:{t:'s',v:'B'},C6:{t:'n',v:20.5,z:'#,##0'}},xls=await first(new Uint8Array(XLSX.write({SheetNames:['S'],Sheets:{S:cells}},{type:'buffer',bookType:'biff8'})));
  assert.deepEqual(xls.rows.map(row=>row.name+row.qty),['A1,500','','B21']);assert.deepEqual(xls.stored,{qty:['1500',null,'20.5']});
});
test('a sheet whose only column holds whole lines with tabs has the stored values of its columns',async()=>{
  for(const file of files({'code\tqty':[['A1\t5','"LOT "@'],[1500,'#,##0'],'A2\t6']})){const table=await first(file);assert.deepEqual(table.rows,[{code:'LOT A1',qty:'5'},{code:'1,500',qty:''},{code:'A2',qty:'6'}]);assert.deepEqual(table.stored,{code:['A1','1500',null]});}
  assert.deepEqual((await first(files({'code\tqty':[['A1\t5',';;;']]})[0])).stored,{code:['A1'],qty:['5']});
});

// The names of the columns: header cells are [value, format], the record below them is the column number.
const named=async(cells,bookType,options)=>{const sheet={'!ref':'A1:'+XLSX.utils.encode_cell({r:1,c:cells.length-1})};cells.forEach(([v,z],c)=>{sheet[XLSX.utils.encode_cell({r:0,c})]={t:{number:'n',boolean:'b',string:'s'}[typeof v],v,...(z&&{z})};sheet[XLSX.utils.encode_cell({r:1,c})]={t:'n',v:c};});
  return (await first(new Uint8Array(XLSX.write({SheetNames:['S'],Sheets:{S:sheet},SSF:{...formats}},{type:'buffer',bookType})),options)).columns;};
const header=[['lot','"LOT "@'],['size','@" pcs"'],['code',';;;'],[' name ','@'],[1500,'#,##0'],[0.15,'0%'],[46024,'mmm-yy'],[46024,'m/d/yy'],[0.5,'h:mm'],[7,'00000'],[true],[25,'0\\ \\m\\m']];
test('a column of an .xlsx file has the name that version 0.2046 gave it, whatever the format of the header cell',async()=>{
  assert.deepEqual(await named(header.filter((cell,i)=>i!==7),'xlsx'),['7','1500','lot','size','code','name','0.15','2026-01-02','1899-12-30 12:00:00','true','1900-01-24']);
  assert.deepEqual(await named([['q1','#,##0;-#,##0;"-";"-"'],['q2','#,##0;-#,##0;"-";"-"']],'xlsx'),['q1','q2']);
});
test('a column of an .xls file has the name that SheetJS gives with its own formats, also after another file and with a leading zero in the times of Windows',async()=>{
  const wanted=['LOT lot','size pcs','code','name','1,500','15%','Jan-26','1/2/26','12:00','00007','TRUE','25 mm'];
  for(const timeLeadingZero of [false,true])assert.deepEqual(await named(header,'biff8',{timeLeadingZero}),wanted);
  for(const timeLeadingZero of [false,true])assert.deepEqual(await named([['name'],[8.5/24,'h:mm'],[8.5/24,'hh:mm']],'biff8',{timeLeadingZero}),['name','8:30','08:30']);
});
test('TRUE and FALSE in the header of an .xls file are named with their format, as SheetJS does',async()=>{
  assert.deepEqual(await named([['name'],[true,'"LOT "@'],[false,'@" pcs"'],[true]],'biff8'),['name','LOT TRUE','FALSE pcs','TRUE']);assert.deepEqual(await named([['name'],[false,'#,##0']],'biff8'),['name','FALSE']);
});
// ExcelJS opens an archive with something before it, SheetJS does not. ExcelJS drops the backslash of 0\%, so that a % outside quotes can be either.
test('a file that only ExcelJS can open gives the plain number where its format has a % outside quotes',async()=>{
  const file=Buffer.concat([Buffer.from('junkjunk'),files({part:[[15,'0\\%']],share:[[0.15,'0.0%']],quoted:[[15,'0"%"']],code:[[1,'00000']],lot:[['A1','@"%"']],at:[[0.5,'h:mm']]})[0]]),table=await first(new Uint8Array(file));
  assert.deepEqual(table.rows,[{part:'15',share:'0.15',quoted:'15%',code:'00001',lot:'A1%',at:'12:00'}]);assert.deepEqual(table.stored,{quoted:['15'],code:['1'],lot:['A1'],at:['1899-12-30 12:00:00']});
});
test('a header cell that 0.2046 could not read has the stored text as its name, and names are still refused as before',async()=>{
  const book=new ExcelJS.Workbook(),sheet=book.addWorksheet('S');sheet.addRow([{formula:'A9',result:{error:'#N/A'}},'b']);sheet.addRow([1,2]);assert.deepEqual((await first(new Uint8Array(await book.xlsx.writeBuffer()))).columns,['[object Object]','b']);
  for(const bookType of ['xlsx','biff8'])for(const cells of [[['a'],['a']],[['a'],['constructor']]])await assert.rejects(named(cells,bookType),{message:'Worksheet S has invalid or duplicate column names.'});
});

const saved=(more,rows=[{qty:'1,500',name:'A'},{qty:'',name:'B'}])=>api.importFile('import',new TextEncoder().encode(JSON.stringify({format:'ZebraBarConnection',version:1,connection:{tables:[{name:'T',columns:['qty','name'],rows,...more}]}}))).then(tables=>tables[0]);
test('a saved connection keeps the stored values that fit its table and drops the others',async()=>{
  assert.deepEqual((await saved({stored:{qty:['1500',null]}})).stored,{qty:['1500',null]});assert.equal(Object.hasOwn(await saved({stored:{qty:['1500',null]}}),'asShown'),false);assert.equal((await saved({stored:{qty:['1500',null]},asShown:true})).asShown,true);
  assert.equal(Object.hasOwn(await saved({stored:{qty:['1500',null]},asShown:1}),'asShown'),false);
  for(const stored of [undefined,null,5,'x',[],{},{other:['1','2']},{qty:['1500']},{qty:['1500',5]},{qty:['1500',true]},{qty:[null,null]},{qty:5},{qty:null}])assert.deepEqual(Object.keys(await saved({stored,asShown:true,numbers:{qty:[1500,null]}})),['name','columns','rows'],JSON.stringify(stored));
  assert.deepEqual((await saved({stored:{qty:['1500',null],name:['A',5],other:['1','2']}})).stored,{qty:['1500',null]});
});

const lazy=(more,rows=[{qty:'1,500'},{qty:''}])=>createLazyTableResource({typeId:'file',provider:'excel',config:{},query:async({operation})=>operation==='test'?{connected:true}:operation==='schema'?[{name:'S',schema:null,catalog:null,kind:'table'}]:{columns:['qty'],rows,...more,complete:true}});
test('a lazy table passes both on for read and materialize, not for preview',async()=>{
  const forms={stored:{qty:['1500',null]},asShown:true},resource=await lazy(forms),[{id}]=await resource.schema(),pick=({stored,asShown})=>({stored,asShown}),preview=await resource.preview({selection:{tableId:id}});
  assert.equal(Object.hasOwn(preview,'stored')||Object.hasOwn(preview,'asShown'),false);assert.deepEqual(pick(await resource.read({selection:{tableId:id}})),forms);
  const table=(await resource.materialize({selection:{tableIds:[id]}})).tables[0];assert.deepEqual(pick(table),forms);
  table.stored.qty[0]='1';assert.deepEqual((await resource.read({selection:{tableId:id}})).stored,forms.stored);
  for(const more of [{},{stored:undefined,asShown:undefined},{stored:{}}]){const plain=await (await lazy(more)).read({selection:{tableId:id}});assert.equal(Object.hasOwn(plain,'stored')||Object.hasOwn(plain,'asShown'),false);}
  assert.equal(Object.hasOwn(await (await lazy({stored:forms.stored})).read({selection:{tableId:id}}),'asShown'),false);
});
test('a lazy table refuses stored values that do not fit',async()=>{
  const good={qty:['1',null]};
  for(const more of [...[5,'x',[],{other:['1','2']},{qty:['1']},{qty:['1','2','3']},{qty:['1',2]},{qty:['1',true]},{qty:['1',undefined]},{qty:[,'1']},{qty:null}].map(stored=>({stored})),{stored:good,asShown:'yes'},{stored:good,asShown:false},{asShown:true}]){const resource=await lazy(more),[{id}]=await resource.schema();
    await assert.rejects(resource.read({selection:{tableId:id}}),{code:'INVALID_SCHEMA'},JSON.stringify(more));await assert.rejects(resource.materialize({selection:{tableIds:[id]}}),{code:'INVALID_SCHEMA'});await resource.preview({selection:{tableId:id}});}
});
test('read, refresh and materialize preserve displayed and stored values across the former 32 MiB boundary',async()=>{
  const list=size=>Array(10000).fill('x'.repeat(size)),ways=[(r,selection)=>r.read({selection:{tableId:selection}}),(r,selection)=>r.refresh({selection:{tableId:selection}}),(r,selection)=>r.materialize({selection:{tableIds:[selection]}})];
  for(const [seen,own,asShown]of [[3340,null,false],[3360,null,false],[3340,3340,true],[3340,3340,false],[3345,24,false],[3360,3340,false],[3340,3360,false],[24,3360,false],[3360,24,true],[3340,3360,true]]){
    const resource=await lazy(own===null?{}:{stored:{qty:list(own)},...(asShown&&{asShown})},list(seen).map(qty=>({qty}))),[{id}]=await resource.schema();
    for(const way of ways){const out=await way(resource,id),table=out.tables?.[0]||out;assert.equal(table.rows.length,10000);assert.equal(table.rows.at(-1).qty.length,seen);assert.equal(table.stored?.qty.at(-1)?.length??null,own);assert.equal(!!table.asShown,asShown);}
  }
});
test('combined tables above 32 MiB retain both Excel representations',async()=>{
  const list=size=>Array(10000).fill('x'.repeat(size)),two=(seen,own)=>createLazyTableResource({typeId:'file',provider:'excel',config:{},query:async({operation})=>operation==='test'?{connected:true}:operation==='schema'?['A','B'].map(name=>({name,schema:null,catalog:null,kind:'table'})):{columns:['qty'],rows:list(seen).map(qty=>({qty})),stored:{qty:list(own)},asShown:true,complete:true}});
  for(const [seen,own]of [[1660,1660],[1700,24],[24,1700]]){const resource=await two(seen,own),tables=await resource.schema(),all=resource.materialize({selection:{tableIds:tables.map(({id})=>id)}});
    const result=await all;assert.equal(result.tables.length,2);for(const t of result.tables){assert.equal(t.rows.at(-1).qty.length,seen);assert.equal(t.stored.qty.at(-1).length,own);}
    const again=await two(seen,own);await again.read({selection:{tableId:tables[0].id}});const second=again.read({selection:{tableId:tables[1].id}});assert.equal((await second).rows.at(-1).qty.length,seen);assert.equal((await second).stored.qty.at(-1).length,own);}
});
test('the provider registry hands both over in both kinds of connection',async()=>{
  for(const [i,file]of files({qty:[[1500,'#,##0'],null],name:['A','B']}).entries()){
    const registry=createProviderRegistry({readFile:async()=>file,timeLeadingZero:async()=>false}),fits=table=>{assert.deepEqual(table.stored,{qty:['1500',null]});assert.equal(table.asShown,i?true:undefined);assert.equal(Object.hasOwn(table,'asShown'),!!i);};
    const whole=await registry.open('excel',{filePath:'C:/a.xlsx'});fits(await whole.read());fits(await whole.refresh());
    const resource=await registry.open('excel',{filePath:'C:/a.xlsx'},{metadataOnly:true}),[{id}]=await resource.schema();fits((await resource.materialize({selection:{tableIds:[id]}})).tables[0]);
  }
  const text=await createProviderRegistry({readFile:async()=>Buffer.from('a\n1')}).open('text',{filePath:'C:/a.csv'});assert.deepEqual(Object.keys(await text.read()),['tableId','name','columns','rows']);
});

const time=(h,m,s=0)=>(h*3600+m*60+s)/86400;
test('the built-in time formats 20 and 21 have a leading zero when Windows has one, a custom h:mm never',async()=>{
  const columns={short:[[time(8,30),'h:mm']],long:[[time(8,30,5),'h:mm:ss']],custom:[[time(8,30),'h:mm;@']],same:[[time(8,30),'[$-409]h:mm']],noon:[[time(26,5),'h:mm']],qty:[[1500,'#,##0']],name:[['A1','"LOT "@']]};
  for(const file of files(columns)){
    assert.deepEqual((await first(file,{timeLeadingZero:true})).rows,[{short:'08:30',long:'08:30:05',custom:'8:30',same:'8:30',noon:'02:05',qty:'1,500',name:'LOT A1'}]);
    for(const options of [undefined,{},{timeLeadingZero:false}])assert.deepEqual((await first(file,options)).rows,[{short:'8:30',long:'8:30:05',custom:'8:30',same:'8:30',noon:'2:05',qty:'1,500',name:'LOT A1'}]);
  }
});
test('the Thai time formats 76 and 77 stay times when Windows has a leading zero',async()=>{
  const [xlsx,xls]=files({short:[[time(8,30),'h:mm']],long:[[time(8,30,5),'h:mm:ss']]}),book=XLSX.CFB.read(xls,{type:'buffer'}),records=XLSX.CFB.find(book,'Workbook').content,other={20:76,21:77};
  for(let at=0;at<records.length;at+=4+records.readUInt16LE(at+2))if(records.readUInt16LE(at)===0xE0)records.writeUInt16LE(other[records.readUInt16LE(at+6)]??records.readUInt16LE(at+6),at+6);
  for(const file of [restyled(xlsx,xml=>xml.replace(/numFmtId="(2[01])"/g,(all,id)=>'numFmtId="'+other[id]+'"')),new Uint8Array(XLSX.CFB.write(book,{type:'buffer'}))])for(const timeLeadingZero of [true,false])assert.deepEqual((await first(file,{timeLeadingZero})).rows,[{short:'8:30',long:'8:30:05'}]);
});
// Rewrites the styles of a workbook as other programs write them.
const restyled=(bytes,change)=>{const zip=XLSX.CFB.read(bytes,{type:'buffer'}),styles=XLSX.CFB.find(zip,'/xl/styles.xml');styles.content=Buffer.from(change(Buffer.from(styles.content).toString()));return new Uint8Array(XLSX.CFB.write(zip,{type:'buffer',fileType:'zip'}));};
test('a custom format h:mm under a number of its own has no leading zero, whatever Windows says',async()=>{
  const [file]=files({at:[[time(8,30),'h:mm']],other:[[5,'0" x"']]}),custom=restyled(file,xml=>xml.replace(/<numFmts[^>]*>/,'$&<numFmt numFmtId="190" formatCode="h:mm"/>').replace('numFmtId="20" fontId','numFmtId="190" fontId'));
  assert.deepEqual((await first(custom,{timeLeadingZero:true})).rows,[{at:'8:30',other:'5 x'}]);
});
test('the styles are understood without a list of formats, with an empty one and with a code for the number 20',async()=>{
  const [file]=files({at:[[time(8,30),'h:mm']],code:[[1,'00000']]}),shown=async change=>(await first(restyled(file,change),{timeLeadingZero:true})).rows[0];
  const none=xml=>xml.replace(/<numFmts[^]*<\/numFmts>/,'').replace(/numFmtId="60"/g,'numFmtId="1"');
  assert.deepEqual(await shown(none),{at:'08:30',code:'1'});assert.deepEqual(await shown(xml=>none(xml).replace(/<styleSheet[^>]*>/,'$&<numFmts count="0"/>')),{at:'08:30',code:'1'});
  assert.deepEqual(await shown(xml=>xml.replace(/<numFmts[^>]*>/,'$&<numFmt numFmtId="20" formatCode="hh.mm"/>')),{at:'08.30',code:'00001'});
});
test('the built-in number formats 37 to 41 and 43 are shown without a code in the file, those with a currency stay plain',async()=>{
  const ids=[37,38,39,40,41,43,5,8,42,44],marks=Object.fromEntries(ids.map((id,i)=>['f'+id,[[1234.5,'"m'+i+'"0'],[-1234.5,'"m'+i+'"0'],[0,'"m'+i+'"0']]])),columns={...marks,at:[[0.5,'h:mm'],[0.5,'h:mm'],[0.5,'h:mm']]},[xlsx,xls]=files(columns);
  const wanted={f37:['1,235','(1,235)','0'],f38:['1,235','(1,235)','0'],f39:['1,234.50','(1,234.50)','0.00'],f40:['1,234.50','(1,234.50)','0.00'],f41:['1,235','(1,235)','-'],f43:['1,234.50','(1,234.50)','-']};
  const swap=code=>{const i=/m(\d)/.exec(code)?.[1];return i&&ids[i];},replaced=restyled(xlsx,xml=>{const map={};xml=xml.replace(/<numFmt numFmtId="(\d+)" formatCode="([^"]*)"\/>/g,(all,id,code)=>{const to=swap(code);if(!to)return all;map[id]=to;return '';});return xml.replace(/numFmtId="(\d+)"/g,(all,id)=>map[id]?'numFmtId="'+map[id]+'"':all);});
  const book=XLSX.CFB.read(xls,{type:'buffer'}),records=XLSX.CFB.find(book,'Workbook').content,map={};
  for(let at=0;at<records.length;at+=4+records.readUInt16LE(at+2)){const type=records.readUInt16LE(at),size=records.readUInt16LE(at+2);
    if(type===0x41E){const to=swap(records.subarray(at+4,at+4+size).toString('latin1').replace(/\0/g,''));if(to){map[records.readUInt16LE(at+4)]=to;records.writeUInt16LE(200+to,at+4);}}
    if(type===0xE0)records.writeUInt16LE(map[records.readUInt16LE(at+6)]??records.readUInt16LE(at+6),at+6);}
  for(const file of [replaced,new Uint8Array(XLSX.CFB.write(book,{type:'buffer'}))]){const {rows}=await first(file);for(const id of ids)assert.deepEqual(rows.map(row=>row['f'+id]),wanted['f'+id]??['1234.5','-1234.5','0'],'format '+id);}
});
test('Windows is asked once a minute, only for Excel files, and a failure means no leading zero',async()=>{
  let now=0,calls=[],answer=[null,'\r\nHKEY_CURRENT_USER\\Control Panel\\International\r\n    iTLZero    REG_SZ    1\r\n\r\n'];
  const execFile=(file,args,options,done)=>{calls.push([file,args,options]);setImmediate(done,...answer);},make=platform=>createTimeSetting({platform,execFile,now:()=>now});
  const read=make('win32');assert.deepEqual(await Promise.all([read(),read()]),[true,true]);assert.equal(calls.length,1);
  assert.match(calls[0][0],/\\System32\\reg\.exe$/i);assert.deepEqual(calls[0][1],['query','HKCU\\Control Panel\\International','/v','iTLZero']);assert.equal(calls[0][2].windowsHide,true);assert.ok(calls[0][2].timeout>0);
  answer=[null,'    iTLZero    REG_SZ    0\r\n'];now=59000;assert.equal(await read(),true);now=61000;assert.equal(await read(),false);assert.equal(calls.length,2);
  answer=[Error('timeout'),'    iTLZero    REG_SZ    1'];assert.equal(await make('win32')(),false);assert.equal(await createTimeSetting({platform:'win32',execFile(){throw Error('no reg.exe');}})(),false);
  calls=[];assert.equal(await make('linux')(),false);assert.equal(calls.length,0);
  let asked=0;const [file]=files({at:[[time(8,30),'h:mm']]}),registry=createProviderRegistry({readFile:async path=>path.endsWith('.xlsx')?file:Buffer.from('a\n1'),timeLeadingZero:async()=>{asked++;return true;}});
  await registry.open('text',{filePath:'C:/a.csv'});assert.equal(asked,0);assert.deepEqual((await (await registry.open('excel',{filePath:'C:/a.xlsx'})).read()).rows,[{at:'08:30'}]);assert.equal(asked,1);
});
