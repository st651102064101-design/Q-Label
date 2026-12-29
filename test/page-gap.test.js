'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const pageGap=require('../gui/page-gap');

test('single label with zero margins shows left/right zero guides and 1.27 mm top/bottom tabs',()=>{
  const page={enabled:true,width_mm:51,height_mm:25,rows:1,columns:1,left_mm:0,right_mm:0,top_mm:0,bottom_mm:0};
  assert.equal(pageGap.hasGap(page),true);
  const dom=new JSDOM(`<svg>${pageGap.render({show:true,page,templateWidth:51,templateHeight:25})}</svg>`);
  const guides=[...dom.window.document.querySelectorAll('[data-paper-edge]')];
  assert.deepEqual(guides.map(guide=>guide.dataset.paperEdge),['left','right']);
  assert.ok(guides.every(guide=>guide.textContent.includes('0 mm')));
  const tabs=[...dom.window.document.querySelectorAll('[data-paper-tab]')];
  assert.deepEqual(tabs.map(tab=>tab.dataset.paperTab),['top','bottom']);
  assert.ok(tabs.every(tab=>tab.textContent.includes('1.27 mm')));
  dom.window.close();
});

test('paper gap layout keeps the entered paper size (no extra liner) and the unused trailing paper without changing print data',()=>{
  const template={width_mm:50,height_mm:25,page:{enabled:true,width_mm:54,height_mm:29,rows:1,columns:1,left_mm:1,top_mm:1,right_mm:0,bottom_mm:0},stock:{liner_left_mm:2,liner_right_mm:3}};
  const before=JSON.stringify(template),page=pageGap.layout(template);
  assert.equal(page.width_mm,54);assert.equal(page.height_mm,29); // an entered paper size already is the whole paper: the stock liner is not added on top of it
  assert.deepEqual([page.left_mm,page.right_mm,page.top_mm,page.bottom_mm],[1,3,1,3]);
  assert.equal(JSON.stringify(template),before);
  const dom=new JSDOM(`<svg>${pageGap.render({show:true,page,templateWidth:50,templateHeight:25})}</svg>`);
  assert.equal(dom.window.document.querySelectorAll('[data-paper-edge]').length,4);
  dom.window.close();
});

test('gap margin overlay does not draw a sharp label boundary stroke on rounded labels',()=>{
  const page={enabled:true,width_mm:53.56,height_mm:38.56,columns:1,rows:1,left_mm:1.78,right_mm:1.78,top_mm:1.78,bottom_mm:1.78};
  const dom=new JSDOM(`<svg>${pageGap.render({show:true,page,templateWidth:50,templateHeight:35})}</svg>`);
  assert.equal(dom.window.document.querySelector('[data-paper-margin-boundary]'),null,'angular corner lines came from the removed boundary rect');
  dom.window.close();
});

test('one column enables the gap control for paper margins and draws all four physical edge distances',()=>{
  const page={enabled:true,width_mm:53.56,height_mm:38.56,columns:1,rows:1,left_mm:1.78,right_mm:1.78,top_mm:1.78,bottom_mm:1.78,gap_x_mm:0,gap_y_mm:0};
  const before=JSON.stringify(page);
  assert.equal(pageGap.hasGap(page),true,'paper margins are visible spacing even without inter-label gaps');
  const dom=new JSDOM(`<svg>${pageGap.render({show:true,page,templateWidth:50,templateHeight:35})}</svg>`),doc=dom.window.document;
  const marks=[...doc.querySelectorAll('[data-paper-margin]')];
  assert.deepEqual(marks.map(mark=>mark.getAttribute('data-paper-margin')),['top','bottom','left','right']);
  assert.deepEqual(marks.map(mark=>mark.getAttribute('data-distance-mm')),['1.78','1.78','1.78','1.78']);
  assert.deepEqual(marks.map(mark=>mark.querySelector('text').textContent),['Top 1.78 mm','Bottom 1.78 mm','Left 1.78 mm','Right 1.78 mm']);
  assert.equal(doc.querySelectorAll('[data-label-gap]').length,0,'single-label margins do not invent extra columns');
  assert.equal(doc.querySelector('.editor-paper-margins').getAttribute('pointer-events'),'none');
  assert.equal(JSON.stringify(page),before,'showing margins does not alter print/layout data');
  dom.window.close();
});

test('margin-only toggle is usable and drawing ignores zero, negative and invalid margins',()=>{
  const page={enabled:true,width_mm:40,height_mm:30,columns:1,rows:1,left_mm:2,right_mm:0,top_mm:-1,bottom_mm:'bad'};
  const dom=new JSDOM('<button><span class="ribbon-caption"></span></button>'),button=dom.window.document.querySelector('button');
  const toggle=pageGap.bindToggle(button,()=>{},()=>pageGap.hasGap(page));
  assert.equal(button.disabled,false);assert.equal(toggle.visible,false);button.click();assert.equal(toggle.visible,true);
  const doc=new JSDOM(`<svg>${pageGap.render({show:true,page,templateWidth:38,templateHeight:30})}</svg>`).window.document;
  assert.equal(doc.querySelectorAll('[data-paper-margin]').length,1);
  const band=doc.querySelector('[data-paper-margin="left"] rect');
  assert.equal(band.getAttribute('x'),'-2');assert.equal(band.getAttribute('width'),'2');
  assert.equal(pageGap.hasGap({...page,enabled:false}),false);
  assert.equal(pageGap.hasGap({...page,left_mm:0}),true,'valid single-label paper keeps the zero-distance outer guides available');
  assert.equal(pageGap.hasGap({...page,width_mm:0,height_mm:0,left_mm:0}),false,'unconfigured geometry still has no paper to show');
  dom.window.close();doc.defaultView.close();
});

test('gap overlay stays hidden by default and renders each configured inter-label gap when shown',()=>{
  const page={enabled:true,width_mm:80,height_mm:60,left_mm:2,right_mm:2,top_mm:3,bottom_mm:3,columns:2,rows:2,gap_x_mm:4,gap_y_mm:5};
  assert.equal(pageGap.render({page,templateWidth:36,templateHeight:27}), '','gap artwork is omitted by default');
  const doc=new JSDOM(`<svg xmlns="http://www.w3.org/2000/svg">${pageGap.render({show:true,page,templateWidth:36,templateHeight:27})}</svg>`).window.document;
  const marks=[...doc.querySelectorAll('[data-label-gap]')];
  assert.equal(marks.length,2,'one band is rendered for each configured axis');
  assert.deepEqual(marks.map(mark=>[mark.getAttribute('x'),mark.getAttribute('y'),mark.getAttribute('width'),mark.getAttribute('height')]),[
    ['36','-3','4','60'],['-2','27','80','5'],
  ],'gap bands use physical page/template dimensions and include paper margins');
  assert.equal(doc.querySelector('.editor-label-gaps').getAttribute('pointer-events'),'none','visual gap bands do not intercept editor input');
});

test('gap toggle starts hidden and updates its accessible state and display label on each click',()=>{
  const dom=new JSDOM('<button><span class="ribbon-caption"></span></button>'),button=dom.window.document.querySelector('button'),changes=[];
  let page={enabled:true,columns:2,rows:1,gap_x_mm:3};
  const toggle=pageGap.bindToggle(button,visible=>changes.push(visible),()=>pageGap.hasGap(page));
  assert.equal(button.disabled,false,'the control is enabled when a physical label gap exists');
  assert.equal(toggle.visible,false,'gaps start hidden on the editor canvas');
  assert.equal(button.getAttribute('aria-pressed'),'false','the button is not active while gaps are hidden');
  assert.equal(button.classList.contains('is-active'),false);
  assert.equal(button.title,'Show gap');
  assert.equal(button.getAttribute('aria-label'),'Show gap');
  assert.equal(button.querySelector('.ribbon-caption').textContent,'Show gap');
  button.click();
  assert.equal(toggle.visible,true);
  assert.equal(button.getAttribute('aria-pressed'),'true','the button is active while gaps are shown');
  assert.equal(button.classList.contains('is-active'),true);
  assert.equal(button.title,'Hide gap');
  assert.equal(button.getAttribute('aria-label'),'Hide gap');
  assert.equal(button.querySelector('.ribbon-caption').textContent,'Hide gap');
  button.click();
  assert.equal(button.getAttribute('aria-pressed'),'false');
  assert.equal(button.title,'Show gap');
  assert.deepEqual(changes,[true,false]);
  page={enabled:true,columns:1,rows:1,gap_x_mm:0};toggle.refresh();
  assert.equal(button.disabled,true,'the control is disabled when the layout has no inter-label gap');
  assert.equal(button.title,'No label gap configured');
  dom.window.close();
});

test('page margin edges are drawn in a grey that stands out from the light workspace',()=>{
  const PageGap=require('../gui/page-gap');
  const markup=PageGap.render({show:true,page:{enabled:true,width_mm:70,height_mm:49.6,left_mm:2,right_mm:2,top_mm:0,bottom_mm:0,rows:1,columns:1},templateWidth:66,templateHeight:49.6});
  assert.match(markup,/data-paper-edge="left"[^>]*><rect[^>]*fill="#8b95a5"[^>]*stroke="#94a3b8"/,'edge bars carry the same grey and outline as the gap bands');
  assert.doesNotMatch(markup,/fill="#e2e8f0" fill-opacity="\.8"/,'the near-white fill that vanished on the workspace is gone');
});

test('page margin and tab captions use the unit the user chose',()=>{
  const PageGap=require('../gui/page-gap');
  const page={enabled:true,width_mm:70,height_mm:49.6,left_mm:3.333,right_mm:3.333,top_mm:0,bottom_mm:0,rows:1,columns:1};
  const text=unit=>[...PageGap.render({show:true,page,templateWidth:63.3,templateHeight:49.6,unit}).matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(match=>match[1]);
  const mm=text('mm'),inch=text('in');
  assert.ok(mm.includes('Left 3.33 mm')&&mm.includes('Top 1.27 mm'),'millimetres by default: '+mm.join('|'));
  assert.ok(inch.includes('Left 0.13 in')&&inch.includes('Top 0.05 in')&&inch.includes('Bottom 0.05 in'),'inches when the user works in inches: '+inch.join('|'));
  assert.equal(page.left_mm,3.333,'formatting captions preserves exact geometry');
  assert.ok(!inch.some(caption=>/ mm$/.test(caption)),'no millimetre caption is left when the unit is inches');
});

test('a stock liner is added only when the paper size is not entered', () => {
  const stock = { liner_left_mm: 1.3, liner_right_mm: 1.3 };
  const withSize = pageGap.layout({ width_mm: 70, height_mm: 49, stock, page: { enabled: true, width_mm: 74, height_mm: 53, left_mm: 2, right_mm: 2, top_mm: 2, bottom_mm: 2 } });
  assert.deepEqual([withSize.width_mm, withSize.left_mm, withSize.right_mm], [74, 2, 2], 'a 2 mm margin stays 2 mm, not 3.3 mm');
  const noSize = pageGap.layout({ width_mm: 70, height_mm: 49, stock, page: { enabled: true, left_mm: 2, right_mm: 2, top_mm: 2, bottom_mm: 2 } });
  assert.ok(Math.abs(noSize.width_mm - 76.6) < 1e-9, 'without a paper size the liner still widens the sheet');
});
