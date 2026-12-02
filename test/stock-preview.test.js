'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');
function fixture(){const dom=new JSDOM('<aside></aside>',{runScripts:'dangerously'});for(const file of ['stock-catalog','stock-apply','stock-preview'])dom.window.eval(fs.readFileSync(require.resolve('../gui/'+file),'utf8'));return dom;}
// Shapes the catalog does not list (several round labels on a roll or sheet, a disc with a hole) are drawn from records written here.
const base={manufacturer:'Test',orientation:0,corners_or_hole:0,border_or_diameter_mm:0,placeholder_or_border_mm:0,gap_y_mm:0,margin_top_mm:3.175,margin_bottom_mm:3.175};
const threeRound={...base,name:'Round 3 up',printer_type:'Roll',shape:1,width_mm:19.05,height_mm:19.05,paper_width_mm:76.2,paper_height_mm:25.4,columns:3,rows:1,margin_left_mm:3.175,margin_right_mm:3.175,gap_x_mm:6.35};
const roundSheet={...base,name:'Round sheet',printer_type:'Page',shape:1,width_mm:63.5,height_mm:63.5,paper_width_mm:210,paper_height_mm:297,columns:2,rows:3,margin_left_mm:10,margin_right_mm:10,margin_top_mm:25,margin_bottom_mm:25,gap_x_mm:10};
const disc={...base,name:'Disc',printer_type:'Page',shape:1,corners_or_hole:1,width_mm:118,height_mm:118,border_or_diameter_mm:15,paper_width_mm:210,paper_height_mm:297,columns:1,rows:1,margin_left_mm:46,margin_right_mm:46,margin_top_mm:89.5,margin_bottom_mm:89.5,gap_x_mm:0};
test('stock preview draws circle and all columns without stretching the template',()=>{
  const dom=fixture(),w=dom.window,target=w.document.querySelector('aside');
  w.StockPreview.render(target,threeRound,'in');
  const labels=[...target.querySelectorAll('[data-stock-labels] ellipse')];assert.equal(labels.length,3);
  for(const label of labels)assert.equal(label.getAttribute('rx'),label.getAttribute('ry'));
  assert.equal(target.querySelector('small').textContent,'Template Size: 0.75 × 0.75 in');
  assert.ok(Number(labels[1].getAttribute('cx'))-Number(labels[0].getAttribute('cx'))>2*Number(labels[0].getAttribute('rx')));
  dom.window.close();
});
test('stock preview keeps the catalog dimensions, the rounded roll illustration, and has no layout annotations',()=>{
  const dom=fixture(),w=dom.window,target=w.document.querySelector('aside');
  w.StockPreview.render(target,w.QLabelStockCatalog.getStock('Roll labels (inch)','4 x 6 in'),'in');
  assert.equal(target.querySelector('small').textContent,'Template Size: 4 × 6 in');
  assert.ok(Number(target.querySelector('[data-stock-labels] rect').getAttribute('rx'))>0);
  assert.equal(target.querySelectorAll('text').length,0);
  dom.window.close();
});
test('sheet stock preview shows every row and column and changes units without changing geometry',()=>{
  const dom=fixture(),w=dom.window,target=w.document.querySelector('aside');
  w.StockPreview.render(target,roundSheet);assert.equal(target.querySelectorAll('[data-stock-labels] ellipse').length,roundSheet.rows*roundSheet.columns);
  const radius=target.querySelector('ellipse').getAttribute('rx');w.StockPreview.render(target,roundSheet,'in');
  assert.equal(target.querySelector('ellipse').getAttribute('rx'),radius);assert.match(target.querySelector('small').textContent,/2.5 × 2.5 in/);
  dom.window.close();
});
test('a catalog sheet size draws every label of its grid as a rectangle',()=>{
  const dom=fixture(),w=dom.window,target=w.document.querySelector('aside');
  const stock=w.QLabelStockCatalog.getStock('Sheet labels (A4)','3 x 7 (63.5 x 38.1 mm)');
  w.StockPreview.render(target,stock);
  assert.equal(target.querySelectorAll('[data-stock-labels] rect[data-stock-label]').length,21);
  assert.match(target.querySelector('small').textContent,/63.5 × 38.1 mm/);
  dom.window.close();
});
test('disc stock preview shows the central hole from the stock diameter',()=>{
  const dom=fixture(),w=dom.window,target=w.document.querySelector('aside');
  w.StockPreview.render(target,disc);
  const outer=target.querySelector('[data-stock-labels] ellipse'),hole=target.querySelector('[data-stock-labels] [data-stock-hole]');
  assert.ok(hole);assert.ok(Math.abs(Number(hole.getAttribute('r'))/Number(outer.getAttribute('rx'))-disc.border_or_diameter_mm/disc.width_mm)<1e-9);
  dom.window.close();
});
test('stock selection preview has a blue background',()=>{const dom=fixture(),w=dom.window,target=w.document.querySelector('aside');w.StockPreview.render(target,w.QLabelStockCatalog.getStock('Roll labels (inch)','4 x 6 in'),'in');const stops=[...target.querySelectorAll('linearGradient[id$="background"] stop')];assert.deepEqual(stops.map(stop=>stop.getAttribute('stop-color')),['#c7d9ee','#89a6c4']);dom.window.close();});
