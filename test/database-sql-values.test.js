'use strict';
// Values are compared, sorted, calculated and grouped as numbers, and printed with the characters of their own source cell.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {query,infer,fieldType}=require('../gui/database-engine');
const table=(name,columns,rows,stored)=>({name,columns,rows:rows.map(row=>Object.fromEntries(columns.map((c,i)=>[c,row[i]]))),...(stored&&{stored})});
const run=async(tables,extra)=>(await query({name:'t',tables:[].concat(tables),tableIndex:0,...extra})).rows.map(row=>Object.values(row).map(value=>String(value??'')));
const where=(field,operator,value,extra)=>({filter:{conditions:[{field,operator,value,...extra}]}});
const prices=()=>table('R',['code','price'],[['a','12.50'],['b','8.00'],['c','100.00']]);

test('SQL: a record never gets the text of another record',async()=>{
  assert.deepEqual(await run(table('R',['code','rev'],[['A','1.1'],['B','2']]),{sql:'SELECT * FROM R'}),[['A','1.1'],['B','2']]);
  assert.deepEqual(await run(table('R',['code','rev'],[['A','1.1'],['B','2'],['C','1.10']]),{sql:'SELECT * FROM R'}),[['A','1.1'],['B','2'],['C','1.1']]);
  assert.deepEqual(await run(table('R',['size'],[['5'],['5.0'],['0'],['-0.00'],['7.0']]),{sql:'SELECT * FROM R'}),[['5'],['5'],['0'],['0'],['7.0']]);
});
test('SQL: a record never gets the text of another table',async()=>{
  const tables=[table('Stock',['sku','qty'],[['x','10.00'],['y','2.00']]),table('Orders',['no','sku','qty'],[['1','x','10'],['2','y','2']])];
  assert.deepEqual(await run(tables,{sql:'SELECT o.no, o.qty, s.qty AS stock FROM Orders o JOIN Stock s ON s.sku=o.sku'}),[['1','10','10.00'],['2','2','2.00']]);
});
test('SQL: a renamed column keeps the characters of its source, also through quotes, subqueries and parameters',async()=>{
  for(const sql of ['SELECT code, price AS cost FROM R','SELECT r.code AS "Item code", r.price AS "Unit ""price"" @x" FROM "R" r ;','SELECT CODE, PRICE FROM R','SELECT t.code, t.p FROM (SELECT code, price AS p FROM R) t','SELECT code, [price] AS [it (a)] FROM R',
    "SELECT code, price AS cost FROM R WHERE code<>@skip AND code<>':skip;' ORDER BY code LIMIT 10;",'SELECT code, price AS cost FROM R WHERE code NOT LIKE@skip'])assert.deepEqual(await run(prices(),{sql,prompts:{skip:'z'}}),[['a','12.50'],['b','8.00'],['c','100.00']],sql);
  const odd=table('A "b"',['it\'s','price "THB" (net)'],[['a','12.50']]);
  assert.deepEqual(await run(odd,{sql:'SELECT "it\'s" AS code, "price ""THB"" (net)" AS price FROM "A ""b"""'}),[['a','12.50']]);
});
test('SQL: a calculated value stays as calculated, whatever its name',async()=>{
  const stock=table('R',['code','qty'],[['A','5.00'],['A','5.00'],['B','2.50'],['B','5.00'],['C','10.00']]);
  assert.deepEqual(await run(stock,{sql:'SELECT code, SUM(qty) AS qty FROM R GROUP BY code'}),[['A','10'],['B','7.5'],['C','10']]);
  assert.deepEqual(await run(prices(),{sql:'SELECT CAST(price AS REAL) AS price FROM R'}),[['12.5'],['8'],['100']]);
  assert.deepEqual(await run(table('R',['price'],[['12.40'],['12.00']]),{sql:'SELECT ROUND(price,0) AS price FROM R'}),[['12'],['12']]);
});
test('SQL: UNION gives a text only when it belongs to every place the number can come from',async()=>{
  const A=table('A',['price'],[['1.10'],['2.50']]),B=table('B',['cost'],[['1.1'],['3.00']]);
  assert.deepEqual(await run([A,B],{sql:'SELECT price FROM A UNION ALL SELECT cost FROM B ORDER BY price'}),[['1.1'],['1.1'],['2.50'],['3.00']]);
  assert.deepEqual(await run([A,B],{sql:'SELECT x FROM (SELECT price AS x FROM A UNION ALL SELECT cost FROM B)'}),[['1.1'],['2.5'],['1.1'],['3']]);
  assert.deepEqual(await run([A,table('E',['cost'],[['']])],{fieldTypes:{cost:'Number'},sql:'SELECT price FROM A UNION ALL SELECT cost FROM E'}),[['1.10'],['2.50'],['']]);
  assert.deepEqual(await run([A,B],{sql:'SELECT price FROM A UNION ALL SELECT SUM(price)-1.1 FROM A'}),[['1.1'],['2.5'],['2.5']]);
});
test('SQL: a column of type Text keeps its text and is not converted',async()=>{
  assert.deepEqual(await run(prices(),{fieldTypes:{price:'Text'},sql:"SELECT price AS cost, price||' THB' AS label FROM R WHERE price='12.50'"}),[['12.50','12.50 THB']]);
});
test('a fraction with many digits is a number, a whole number with 16 digits is a code',async()=>{
  assert.equal(infer(['5.3500000000000005','10']),'Number');assert.equal(infer(['12.50000000000000000000']),'Number');assert.equal(infer(['1234567890123456','1']),'Text');assert.equal(infer(['-1234567890123456']),'Text');
  const long=table('R',['w'],[['5.3500000000000005'],['10'],['21.721000000000004'],['107']]);
  for(const fieldTypes of [undefined,{w:'Number'}])assert.deepEqual(await run(long,{fieldTypes,...where('w','gt','9')}),[['10'],['21.721000000000004'],['107']]);
  assert.deepEqual(await run(long,{sort:[{field:'w',descending:true}]}),[['107'],['21.721000000000004'],['10'],['5.3500000000000005']]);
  assert.deepEqual(await run(long,{sql:'SELECT w FROM R WHERE w>9'}),[['10'],['21.721000000000004'],['107']]);
  assert.deepEqual(await run(table('R',['w'],[['106141412345678908'],['106141412345678915']]),{fieldTypes:{w:'Integer'},...where('w','eq','106141412345678908')}),[['106141412345678908']]);
});
test('Break when field changes compares the values and prints the texts',async()=>{
  const orders=table('R',['order','item'],[['1001','a'],['1001.0','b'],['1002','c']]),recordsPerItem={maximum:10,breakField:'order',combineField:'item',separator:'+'};
  const {rows}=await query({tables:[orders],tableIndex:0,recordsPerItem});assert.deepEqual(rows.map(row=>[String(row.order),row['item [+]']]),[['1001','a+b'],['1002','c']]);assert.equal(rows[0]['order [2]'],'1001.0');
  const codes=table('R',['order','item'],[['7','x'],['008','c'],['007','a'],['7','b']]);
  const sorted=await query({tables:[codes],tableIndex:0,fieldTypes:{order:'Integer'},sort:[{field:'order'}],limitEnabled:true,limit:3,recordsPerItem});assert.deepEqual(sorted.rows.map(row=>row['item [+]']),['x+a+b']);
});

// The same workbook columns with the formats #,##0  #,##0.00  0%  "THB "0.00 and a General code.
const stock=()=>table('Stock',['sku','qty','price','disc','cost'],[['A','1,500','1,250.50','15%','THB 5.00'],['B','250','90.00','5%','THB 12.00'],['C','90','20.00','0%','THB 7.50'],['D','','','','']],{qty:['1500',null,null,null],price:['1250.5','90','20',null],disc:['0.15','0.05','0',null],cost:['5','12','7.5',null]});
const skus=async extra=>(await query({tables:[stock()],tableIndex:0,...extra})).rows.map(row=>row.sku).join('');
test('stored numbers decide the type that Database Setup shows',()=>{
  const type=(c,list=stock().stored[c])=>fieldType({...stock(),stored:{[c]:list}},c);
  assert.deepEqual(['sku','qty','price','disc','cost'].map(c=>type(c)),['Text','Integer','Number','Number','Number']);
  for(const bad of [['1500',null,null],[1500,null,null,null],['1500',null,undefined,null],[null,null,null,null],'1500',{length:4}])assert.equal(type('qty',bad),'Text');
});
test('filters, sorting and SQL use the stored numbers and print the texts',async()=>{
  assert.equal(await skus(where('qty','gt','100')),'AB');assert.equal(await skus(where('disc','gte','0.1')),'A');assert.equal(await skus(where('price','isEmpty','')),'D');
  assert.equal(await skus({sort:[{field:'price',descending:true}]}),'ABCD');assert.equal(await skus({sort:[{field:'cost'}]}),'DACB');
  const sql='SELECT sku, qty AS amount, disc FROM Stock WHERE qty > 100 ORDER BY qty';
  assert.deepEqual(await run(stock(),{sql}),[['B','250','5%'],['A','1,500','15%']]);
  assert.deepEqual(await run(stock(),{sql:'SELECT SUM(qty) AS qty FROM Stock'}),[['1840']]);
  assert.deepEqual((await run(stock()))[0],['A','1,500','1,250.50','15%','THB 5.00']);
  for(const fieldTypes of [{qty:'Integer'},{qty:'Number',price:'Number',disc:'Number'}])assert.deepEqual((await run(stock(),{fieldTypes,...where('qty','gt','100')})).map(row=>row[1]),['1,500','250']);
  assert.equal(await skus({fieldTypes:{qty:'Text'},...where('qty','eq','1,500')}),'A');assert.equal(await skus({fieldTypes:{qty:'Text'},sort:[{field:'qty'}],...where('qty','gt','2')}),'CB');
  await assert.rejects(()=>skus({fieldTypes:{price:'Integer'}}),/Invalid Integer value: 1,250\.50/);
});
test('records with one stored number stay together, whatever their format',async()=>{
  const t=table('R',['n','item'],[['1,500','a'],['1500.00','b'],['20','c']],{n:['1500','1500',null]});
  assert.deepEqual(await run(t,{recordsPerItem:{maximum:5,breakField:'n'}}),[['1,500','a','1500.00','b'],['20','c']]);
  assert.deepEqual(await run(t,{sql:'SELECT n FROM R'}),[['1500'],['1500'],['20']]);
});
test('a stored entry that does not fit its table is ignored',async()=>{
  for(const stored of [{qty:['1500']},{qty:[1500,'x',90,null]},{other:['1',null,null,null]},null,'x',{qty:null}]){const result=await query({tables:[{...stock(),stored}],tableIndex:0});assert.equal(result.rows[0].qty,'1,500');assert.equal('stored' in result,false);}
  assert.equal((await query({tables:[{...stock(),stored:{qty:['1500']}}],tableIndex:0,...where('qty','eq','1,500')})).rows.length,1);
});
test('a filter value and a query prompt are read the way people write numbers',async()=>{
  for(const [field,operator,value,want]of [['qty','eq','1,500','A'],['qty','gte','1,500','A'],['disc','eq','15%','A'],['disc','lt','15%','BC'],['cost','gt','THB 7.00','BC'],['qty','ne','1,500','BC']]){assert.equal(await skus(where(field,operator,value)),want,field+value);assert.equal(await skus({prompts:{p:value},...where(field,operator,'',{prompt:'p'})}),want,field+value);}
  for(const [sql,p,want]of [['qty >= @p','1,500','A'],['Stock.QTY=:p','1,500','A'],['s."disc" = @p','15%','A'],['@p<[qty]','100.00','AB'],['$p < qty','(1,500)','ABC'],['qty BETWEEN @p AND 1500','1,500','A'],['qty NOT BETWEEN 0 AND @p','1,000','A'],['qty IN (90,@p)','1,500','AC'],["sku='qty=@p' OR qty=@p",'1,500','A']])
    assert.equal((await query({tables:[stock()],tableIndex:0,prompts:{p},sql:'SELECT * FROM Stock'+(sql[0]==='s'&&sql[1]==='.'?' s':'')+' WHERE '+sql})).rows.map(row=>row.sku).join(''),want,sql);
  const text=table('R',['code','n'],[['1,500','2']]);assert.deepEqual(await run(text,{prompts:{p:'1,500'},sql:'SELECT * FROM R WHERE code=@p'}),[['1,500','2']]);
});
test('Contains, Starts with and Ends with match the printed text or the plain number',async()=>{
  for(const [field,operator,value,want]of [['qty','contains','1,5','A'],['qty','contains','1500','A'],['qty','starts','15','A'],['disc','ends','%','ABC'],['disc','starts','0.1','A'],['cost','contains','thb','ABC'],['price','ends','.50','A'],['price','ends','.5','A'],['price','starts','9','B']])assert.equal(await skus(where(field,operator,value)),want,field+' '+operator+' '+value);
  assert.deepEqual(await run(prices(),where('price','ends','.50')),[['a','12.50']]);
  assert.deepEqual(await run(table('R',['w'],[['007'],['70']]),{fieldTypes:{w:'Integer'},...where('w','starts','007')}),[['007'],['70']]); // 007 was read as 7 before
});
test('without stored numbers 1,500 stays text until a number type is chosen',async()=>{
  const csv=()=>table('R',['n'],[['1,500'],['250'],['฿90.00'],['(5)'],['']]);assert.equal(infer(csv().rows.map(row=>row.n)),'Text');
  assert.deepEqual(await run(csv(),{fieldTypes:{n:'Number'},sort:[{field:'n'}],...where('n','lt','1,500')}),[['(5)'],['฿90.00'],['250']]);
  assert.deepEqual(await run(csv(),{fieldTypes:{n:'Integer'},sql:'SELECT n AS x FROM R WHERE n>100'}),[['1,500'],['250']]);
  await assert.rejects(()=>run(table('R',['n'],[['25 kg']]),{fieldTypes:{n:'Number'}}),/Invalid Number value: 25 kg/);
});
test('in the window the engine finds the number reader that was loaded before it',async()=>{
  const {JSDOM}=require('jsdom'),dom=new JSDOM('',{runScripts:'outside-only'}),w=dom.window,load=file=>w.eval(fs.readFileSync(path.join(__dirname,'../gui',file),'utf8'));
  w.initSqlJs=require('sql.js/dist/sql-asm.js');w.DatabaseImport={connections:{}};load('database-engine.js');
  const plain=JSON.parse(JSON.stringify((await w.DatabaseEngine.query({tables:[prices()],tableIndex:0,...where('price','gt','9')})).rows));assert.deepEqual(plain.map(row=>row.price),['12.50','100.00']);
  load('number-format.js');load('source-types.js');
  assert.equal((await w.DatabaseEngine.query({tables:[stock()],tableIndex:0,...where('qty','gt','1,000')})).rows.map(row=>row.sku).join(''),'A');dom.window.close();
});
