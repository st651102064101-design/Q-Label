'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
test('insert sidebar does not show a separate New field button',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../gui/index.html'),'utf8');
 assert.doesNotMatch(html,/id=["']addSidebarField["']/);
 assert.doesNotMatch(html,/New field/);
});
test('empty sidebar groups stay flat without chevron; populated groups toggle with svg chevrons',()=>{
 const dom=new JSDOM('<div id="sidebarDataFields"></div>',{runScripts:'outside-only',pretendToBeVisual:true}),w=dom.window;
 try{
 w.editing={data_sources:{},elements:[]};w.settings={};w.ResizeObserver=class{observe(){} disconnect(){}};w.placeholderNames=()=>[];
 w.eval(fs.readFileSync(require.resolve('../gui/print-job-fields'),'utf8'));
 w.eval(fs.readFileSync(require.resolve('../gui/data-sources'),'utf8'));
 const embedded=()=>w.document.querySelector('[data-group="Embedded Data"]');
 const groups=()=>w.document.querySelectorAll('#sidebarDataFields .source-group');
 assert.equal(groups().length,15);
 assert.equal(w.document.querySelectorAll('.source-none').length,0);
 assert.equal(embedded().dataset.empty,'true');assert.equal(embedded().querySelector('.source-item'),null);assert.equal(embedded().querySelector('.source-add'),null);
 assert.equal(embedded().classList.contains('is-collapsible'),false);
 assert.match(w.document.querySelector('style')?.textContent||'',/:not\(\.is-collapsible\) \.source-group-header \.source-caption\{padding-left:calc\(var\(--source-icon-col\) - 5px\)/);
 assert.ok(embedded().querySelector('.source-group-header'));assert.doesNotMatch(embedded().outerHTML,/<summary|details/i);
 assert.match(embedded().querySelector('.source-group-header').title,/drag onto the label to add/);assert.doesNotThrow(()=>embedded().querySelector('.source-group-header').oncontextmenu({preventDefault(){},stopPropagation(){}}));
 assert.doesNotMatch(fs.readFileSync(path.join(__dirname,'../gui/index.html'),'utf8'),/source-group summary::before|▸/);
 w.editing.data_sources.zero={type:'constant',value:0,category:'Embedded Data'};w.DataSourcesUI.render();
 assert.equal(embedded().dataset.empty,'true','embedded values are listed under Object Values in the current sidebar');assert.ok(w.document.querySelector('[data-group="Object Values"] [data-source-field="zero"]'));
 w.editing.data_sources.zero.category='Global Data Fields';w.DataSourcesUI.render();const grouped=()=>w.document.querySelector('[data-group="Global Data Fields"]');
 assert.equal(grouped().dataset.empty,'false');assert.equal(grouped().dataset.hasItems,'true');assert.equal(grouped().querySelector('.source-group-children .source-item').dataset.sourceField,'zero');assert.ok(grouped().querySelector('.source-group-chevron'));assert.equal(grouped().classList.contains('is-expanded'),false,'Global Data Fields starts collapsed');grouped().querySelector('.source-group-chevron').click();assert.equal(grouped().classList.contains('is-expanded'),true);assert.equal(grouped().querySelector('.source-group-children').hidden,false);grouped().querySelector('.source-group-chevron').click();assert.equal(grouped().classList.contains('is-expanded'),false);assert.equal(grouped().querySelector('.source-group-children').hidden,true);
 delete w.editing.data_sources.zero;w.DataSourcesUI.render();
 assert.equal(embedded().dataset.empty,'true');assert.equal(embedded().querySelector('.source-none'),null);
 w.DataSourcesUI.render();
 const globalGroup=w.document.querySelector('[data-group="Global Data Fields"]');
 assert.equal(globalGroup.querySelector('.source-empty')?.textContent,'[none]');
 const style=w.document.querySelector('style')?.textContent||'';
 assert.match(style,/#sidebarDataFields \.source-group-children \.source-empty\{[^}]*padding:[^;]*var\(--source-header-label-inset\)/);
 assert.match(style,/--source-header-label-inset:calc\(var\(--source-chevron-col\) \+ 3px \+ 14px \+ 5px\)/);
 }finally{dom.window.close();}
});
