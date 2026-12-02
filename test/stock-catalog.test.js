'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

function catalog(){
  const context={window:{}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../gui/stock-catalog'),'utf8'),context);
  return context.window.QLabelStockCatalog;
}
const everySize=stocks=>stocks.getManufacturers().flatMap(group=>stocks.getStocks(group));
const ROLLS=['Roll labels (inch)','Roll labels (mm)'],SHEETS=['Sheet labels (A4)','Sheet labels (Letter)'];

test('the catalog is Q LABEL\'s own short list of common label sizes in four groups',()=>{
  const stocks=catalog();
  assert.deepEqual(Array.from(stocks.getManufacturers()),[...ROLLS,...SHEETS]);
  const all=everySize(stocks);
  assert.ok(all.length>=20&&all.length<=60,`${all.length} sizes`);
  for(const group of stocks.getManufacturers())assert.ok(stocks.getStocks(group).length>=5,group);
  assert.ok(fs.statSync(require.resolve('../gui/stock-catalog')).size<30000,'the file stays small: it is a hand-written list, not an imported database');
});

test('every size is complete, fits its page and is named once per group',()=>{
  const stocks=catalog();
  for(const group of stocks.getManufacturers()){
    const names=new Set();
    for(const stock of stocks.getStocks(group)){
      const id=`${group} / ${stock.name}`;
      assert.ok(!names.has(stock.name),`${id} is unique`);names.add(stock.name);
      assert.equal(stock.manufacturer,group,id);
      for(const key of ['width_mm','height_mm','paper_width_mm','paper_height_mm'])assert.ok(stock[key]>0,`${id} ${key}`);
      for(const key of ['margin_top_mm','margin_left_mm','margin_right_mm','margin_bottom_mm','gap_x_mm','gap_y_mm'])assert.ok(stock[key]>=0,`${id} ${key}`);
      assert.ok(Number.isInteger(stock.columns)&&stock.columns>=1&&Number.isInteger(stock.rows)&&stock.rows>=1,id);
      const usedWidth=stock.margin_left_mm+stock.columns*stock.width_mm+(stock.columns-1)*stock.gap_x_mm+stock.margin_right_mm;
      const usedHeight=stock.margin_top_mm+stock.rows*stock.height_mm+(stock.rows-1)*stock.gap_y_mm+stock.margin_bottom_mm;
      assert.ok(Math.abs(usedWidth-stock.paper_width_mm)<0.001,`${id}: columns, gaps and margins add up to the page width`);
      assert.ok(Math.abs(usedHeight-stock.paper_height_mm)<0.001,`${id}: rows, gaps and margins add up to the page height`);
    }
  }
});

test('rolls hold one label per row and sheets are centred on the page',()=>{
  const stocks=catalog();
  for(const group of ROLLS)for(const stock of stocks.getStocks(group)){
    assert.equal(stock.printer_type,'Roll',stock.name);assert.equal(stock.columns*stock.rows,1,stock.name);
    assert.equal(stock.paper_width_mm,stock.width_mm,stock.name);assert.equal(stock.paper_height_mm,stock.height_mm,stock.name);
  }
  for(const group of SHEETS)for(const stock of stocks.getStocks(group)){
    assert.equal(stock.printer_type,'Page',stock.name);assert.ok(stock.columns*stock.rows>=6,stock.name);
    assert.equal(stock.margin_left_mm,stock.margin_right_mm,stock.name);assert.equal(stock.margin_top_mm,stock.margin_bottom_mm,stock.name);
  }
  const a4=stocks.getStock('Sheet labels (A4)','2 x 7 (99.1 x 38.1 mm)');
  assert.deepEqual([a4.paper_width_mm,a4.paper_height_mm,a4.columns,a4.rows],[210,297,2,7]);
  assert.equal(a4.margin_left_mm,4.65);assert.equal(a4.gap_x_mm,2.5);
  const letter=stocks.getStock('Sheet labels (Letter)','3 x 10 (2.625 x 1 in)');
  assert.deepEqual([letter.paper_width_mm,letter.paper_height_mm,letter.columns,letter.rows],[215.9,279.4,3,10]);
  assert.ok(Math.abs(letter.width_mm-66.675)<1e-9&&Math.abs(letter.gap_x_mm-3.175)<1e-9);
});

test('inch sizes are exact inches, millimetre sizes are exact, and round labels are circles',()=>{
  const stocks=catalog();
  const six=stocks.getStock('Roll labels (inch)','4 x 6 in');assert.equal(six.width_mm,101.6);assert.equal(six.height_mm,152.4);
  const metric=stocks.getStock('Roll labels (mm)','100 x 150 mm');assert.equal(metric.width_mm,100);assert.equal(metric.height_mm,150);
  for(const [group,name] of [['Roll labels (inch)','Round 2 in'],['Roll labels (mm)','Round 50 mm']]){
    const circle=stocks.getStock(group,name);assert.equal(circle.shape,1,name);assert.equal(circle.width_mm,circle.height_mm,name);
  }
});

test('lists are in natural order, and the API hands out copies of the stored lists',()=>{
  const stocks=catalog();
  const inch=stocks.getStocks('Roll labels (inch)');
  assert.deepEqual(Array.from(inch).slice(0,5).map(item=>item.name),['1 x 1 in','1.5 x 1 in','2 x 1 in','2 x 2 in','2.25 x 1.25 in']);
  assert.equal(inch.at(-1).name,'Round 2 in','round labels come last');
  const metric=stocks.getStocks('Roll labels (mm)').map(item=>item.name);
  assert.ok(metric.indexOf('50 x 30 mm')<metric.indexOf('100 x 50 mm'),'numbers sort as numbers: 50 before 100');
  const list=stocks.getStocks('Roll labels (mm)');list.length=0;assert.ok(stocks.getStocks('Roll labels (mm)').length>5);
  const groups=stocks.getManufacturers();groups.length=0;assert.equal(stocks.getManufacturers().length,4);
  assert.deepEqual(Array.from(stocks.getStocks('Nobody')),[]);
  assert.equal(stocks.getStock('Roll labels (mm)','nothing'),null);assert.equal(stocks.getStock('Nobody','100 x 150 mm'),null);
  assert.throws(()=>{stocks.getStock('Roll labels (mm)','100 x 150 mm').width_mm=1;},TypeError,'a record cannot be changed by the caller');
});

test('no brand, manufacturer or product number appears in the list or its source',()=>{
  const stocks=catalog();
  assert.doesNotMatch(JSON.stringify(everySize(stocks)),/avery|zweckform|herma|ades|apli|bartender|seagull|zebra|a-one|aone|\bl7\d{3}\b|\b5160\b|\b3474\b/i);
  assert.doesNotMatch(fs.readFileSync(require.resolve('../gui/stock-catalog'),'utf8'),/avery|zweckform|herma|apli|bartender|seagull|mfg\.stk/i);
});
