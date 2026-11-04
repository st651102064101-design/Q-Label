'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom'),{bind}=require('../gui/file-menu-hover.js'),RibbonTabBehavior=require('../gui/ribbon-tab-behavior');
test('File menu icons keep their own colors',()=>{
 const icons=require('../gui/ribbon-color-icons');
 assert.match(require('node:fs').readFileSync(require.resolve('../gui/ribbon.js'),'utf8'),/class="fm-colored"/);
 assert.match(require('node:fs').readFileSync(require.resolve('../gui/ribbon.js'),'utf8'),/fileMenuSvg/);
 const sample=['New','Open…','Close label','Save','Page Setup…','Print History','Exit'].map(label=>icons.fileMenuSvg(label)).join('');
 for (const color of ['#e8b323','#2563eb','#16a34a','#dc2626','#f59e0b','#0d9488','#ea580c']) assert.match(sample,new RegExp(color));
 assert.ok(/#[0-9a-f]{3,6}/i.test(icons.pageSetupTabSvg('Shape')),'Page Setup tabs expose colorful SVG markup');
 assert.doesNotMatch(require('node:fs').readFileSync(require.resolve('../gui/ribbon.js'),'utf8'),/button:hover \.fm-icon\{color:var\(--accent/);
});
test('File tab ignores pointer entry and opens on click',()=>{const dom=new JSDOM('<button>File</button>'),button=dom.window.document.querySelector('button');let opened=0;bind(button,()=>opened++);button.dispatchEvent(new dom.window.Event('pointerenter'));assert.equal(opened,0);button.click();assert.equal(opened,1);dom.window.close();});
test('clicking File opens its dropdown without selecting the empty File panel',()=>{const dom=new JSDOM('<button id="home" aria-selected="false"></button><div id="home-panel" hidden></div><button id="file" aria-selected="false"></button><div id="file-panel" hidden></div><div id="menu" hidden></div>'),d=dom.window.document,home=d.querySelector('#home'),file=d.querySelector('#file'),homePanel=d.querySelector('#home-panel'),filePanel=d.querySelector('#file-panel'),menu=d.querySelector('#menu');const activate=button=>{home.setAttribute('aria-selected',String(button===home));file.setAttribute('aria-selected',String(button===file));homePanel.hidden=button!==home;filePanel.hidden=button!==file;};RibbonTabBehavior.bind(home,()=>activate(home));RibbonTabBehavior.bind(file,()=>activate(file),{click:false});bind(file,()=>{menu.hidden=false;});home.click();file.click();assert.equal(menu.hidden,false,'File dropdown opens');assert.equal(home.getAttribute('aria-selected'),'true','the prior ribbon tab stays selected');assert.equal(homePanel.hidden,false,'the prior ribbon panel stays visible');assert.equal(filePanel.hidden,true,'File does not reveal its empty panel');dom.window.close();});
