'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');

test('missing recent files show a clear status and remain removable in both views',async()=>{
 const dom=new JSDOM('<!doctype html><body></body>',{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost'}),w=dom.window;
 const loaded=[];let removed='';
 w.projectHomeData=()=>({templates:[{file:'lost.qlabel',name:'Lost label',path:'D:\\Labels\\lost.qlabel',missing:true,editable:true,width_mm:0,height_mm:0},{file:'present.qlabel',name:'Present label',editable:true,width_mm:40,height_mm:20}]});
 w.zebra={loadTemplateRaw:async file=>{loaded.push(file);return null;}};w.confirmAction=async()=>true;w.removeProjectFromRecent=async file=>{removed=file;return {ok:true};};
 w.eval(fs.readFileSync(require.resolve('../gui/project-home'),'utf8'));await w.showProjectHome();
 const recent=w.document.getElementById('phRecent'),missing=recent.querySelector('[data-template-file="lost.qlabel"]'),present=recent.querySelector('[data-template-file="present.qlabel"]');
 assert.equal(missing.getAttribute('aria-label'),'File not found: Lost label');assert.equal(missing.title,'File not found: D:\\Labels\\lost.qlabel');assert.match(missing.querySelector('.ph-project-name').textContent,/^File not found — Lost label$/);assert.equal(missing.querySelector('small').textContent,'File not found');assert.ok(missing.querySelector('.ph-thumb svg'));assert.ok(!missing.textContent.includes('0 × 0'));assert.equal(present.querySelector('.ph-project-name').textContent,'Present label');assert.deepEqual(loaded,['present.qlabel']);
 w.document.querySelector('[data-home-view="grid"]').click();assert.equal(recent.dataset.view,'grid');assert.ok(missing.querySelector('.ph-thumb svg'));
 w.document.querySelector('[data-home-view="list"]').click();assert.equal(recent.dataset.view,'list');missing.querySelector('.ph-delete').click();await new Promise(resolve=>setImmediate(resolve));assert.equal(removed,'lost.qlabel');dom.window.close();
});

test('recent projects switch between grid and accessible list and retain the preference',async()=>{
 const dom=new JSDOM('<!doctype html><body></body>',{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost'}),w=dom.window;let opened='';
 w.projectHomeData=()=>({templates:[{file:'one.json',name:'One',width_mm:40,height_mm:20,editable:true}],recentFiles:[{file:'one.json',accessedAt:'2026-10-20T12:00:00Z'}]});w.zebra={loadTemplateRaw:async()=>null};w.selectProjectTemplate=async file=>{opened=file;return true;};
 w.eval(fs.readFileSync(require.resolve('../gui/project-home'),'utf8'));await w.showProjectHome();const list=w.document.querySelector('[data-home-view="list"]'),grid=w.document.querySelector('[data-home-view="grid"]'),recent=w.document.getElementById('phRecent');assert.ok(list&&grid);assert.equal(list.getAttribute('aria-pressed'),'true');assert.equal(recent.dataset.view,'list');assert.ok(recent.querySelector('.ph-recent-date'));
 list.click();assert.equal(recent.dataset.view,'list');assert.equal(list.getAttribute('aria-pressed'),'true');assert.ok(recent.querySelector('.ph-project-name'));assert.match(recent.textContent,/2026|Oct/);assert.equal(w.localStorage.getItem('projectHomeView'),'list');
 w.refreshProjectHome();assert.equal(recent.dataset.view,'list');recent.querySelector('.ph-project').click();await new Promise(r=>setImmediate(r));assert.equal(opened,'one.json');await w.showProjectHome();grid.click();assert.equal(recent.dataset.view,'grid');assert.equal(grid.getAttribute('aria-pressed'),'true');w.refreshProjectHome();assert.equal(recent.dataset.view,'grid','explicit grid choice persists');dom.window.close();
});

test('recent project preview shows empty QR objects and picture placeholders from the saved design',async()=>{
  const dom=new JSDOM('<!doctype html><html><head></head><body></body></html>',{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost'}),w=dom.window;
  const QRCode=require('qrcode');
  for(const file of ['object-data','preview'])w.eval(fs.readFileSync(require.resolve('../gui/'+file),'utf8'));
  const source={width_mm:100,height_mm:100,dpi:203,elements:[
    {type:'qrcode',x_mm:5,y_mm:5,width_mm:20},
    {type:'qrcode',x_mm:30,y_mm:5,width_mm:20},
    {type:'qrcode',x_mm:55,y_mm:5,width_mm:20},
    {type:'image',placeholder:true,x_mm:5,y_mm:35,width_mm:25,height_mm:20}
  ]};
  w.projectHomeData=()=>({templates:[{file:'new-label.json',name:'new-label',editable:true,width_mm:100,height_mm:100}]});
  w.zebra={loadTemplateRaw:async()=>source,qrMatrix:async value=>{const m=QRCode.create(value,{errorCorrectionLevel:'M'}).modules;return {size:m.size,data:Array.from(m.data)};}};
  w.DataSourceEngine={resolve:()=>({})};
  w.eval(fs.readFileSync(require.resolve('../gui/project-home'),'utf8'));
  await w.showProjectHome();
  for(let i=0;i<20&&(w.document.querySelectorAll('#phRecent [data-label-element="0"] rect[fill="#111"]').length<20);i++)await new Promise(resolve=>setTimeout(resolve,5));
  const thumb=w.document.querySelector('#phRecent .ph-thumb svg');
  assert.ok(thumb,'the card renders a preview');
  const objects=[...thumb.querySelectorAll('[data-label-element]')];
  assert.equal(objects.length,4);
  for(const qr of objects.slice(0,3))assert.ok(qr.querySelectorAll('rect[fill="#111"]').length>20,'each empty QR has real preview modules');
  assert.ok(objects[3].querySelector('circle')&&objects[3].querySelector('path'),'the picture placeholder is visible');
  dom.window.close();
});

test('project preview refreshes source values and ignores source events after Home closes',async()=>{
  const dom=new JSDOM('<!doctype html><html><head></head><body></body></html>',{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost'}),w=dom.window;
  let value='first',renders=0;
  const source={width_mm:20,height_mm:20,elements:[{type:'text',text:'{{value}}'}]};
  w.projectHomeData=()=>({templates:[{file:'source.json',name:'Source',width_mm:20,height_mm:20}]});
  w.zebra={loadTemplateRaw:async()=>source};w.sampleData=()=>({value});
  w.LabelPreview={renderPreviewSVG:(_source,data)=>{renders++;return `<svg data-value="${data.value}"></svg>`;}};
  w.eval(fs.readFileSync(require.resolve('../gui/project-home'),'utf8'));await w.showProjectHome();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(w.document.querySelector('#phRecent svg').dataset.value,'first');
  value='updated';w.document.dispatchEvent(new w.Event('source-inputs-ready'));
  assert.equal(w.document.querySelector('#phRecent svg').dataset.value,'updated');
  w.hideProjectHome();const before=renders;w.document.dispatchEvent(new w.Event('source-inputs-ready'));
  assert.equal(renders,before,'hidden Home no longer responds to source updates');
  dom.window.close();
});

test('Create a New Label opens a wizard layer above Project Home',()=>{
  const dom=new JSDOM('<!doctype html><html><head></head><body></body></html>',{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost'}),w=dom.window;
  w.HTMLDialogElement.prototype.show=function(){this.setAttribute('open','');};
  w.eval(fs.readFileSync(require.resolve('../gui/modal-windows'),'utf8'));
  const wizard=w.document.createElement('dialog');wizard.id='newLabelWizard';w.document.body.append(wizard);
  w.openNewLabelWizard=()=>wizard.showModal();
  w.eval(fs.readFileSync(require.resolve('../gui/project-home'),'utf8'));
  w.showProjectHome();
  w.document.querySelector('#phNew').click();
  assert.equal(wizard.open,true,'the New Label action should open its wizard');
  const homeZ=Number.parseInt(w.getComputedStyle(w.document.getElementById('projectHome')).zIndex,10);
  assert.ok(homeZ<1000,`Project Home must stay below regular modal layers, got z-index ${homeZ}`);
  assert.ok(Number(wizard.style.zIndex)>homeZ,'the wizard must paint above Project Home');
  dom.window.close();
});

test('startup Home skeleton renders exactly the supplied project count',()=>{
  const dom=new JSDOM('<!doctype html><html><head></head><body><div id="startupHomeSkeleton"><div class="sk-projects"></div><footer></footer></div></body></html>',{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost'}),w=dom.window;
  w.eval(fs.readFileSync(require.resolve('../gui/project-home'),'utf8'));
  const templates=Array.from({length:10},(_,i)=>({file:`project-${i}.json`,name:`Project ${i}`,width_mm:50,height_mm:30}));
  w.renderStartupHomeSkeleton([]);
  assert.equal(w.document.querySelectorAll('#startupHomeSkeleton .sk-project').length,0,'an empty project list must not show phantom project cards');
  assert.equal(w.document.querySelector('#startupHomeSkeleton .sk-empty')?.textContent,'No labels yet. Create a new label to get started.','an empty list shows the same empty state as Home');
  w.renderStartupHomeSkeleton(templates);
  assert.equal(w.document.querySelectorAll('#startupHomeSkeleton .sk-project').length,10,'skeleton card count matches all actual projects');
  assert.equal(w.document.querySelector('#startupHomeSkeleton .sk-empty'),null,'the empty state is removed when projects exist');
  dom.window.close();
});

test('startup skeleton follows the saved list or grid view and represents row contents',()=>{
 const dom=new JSDOM('<!doctype html><body><div id="startupHomeSkeleton"><div class="sk-projects"></div></div></body>',{runScripts:'dangerously',url:'http://localhost'}),w=dom.window;
 w.localStorage.setItem('projectHomeView','list');w.eval(fs.readFileSync(require.resolve('../gui/project-home'),'utf8'));w.renderStartupHomeSkeleton([{file:'a'},{file:'b'}]);
 const root=w.document.getElementById('startupHomeSkeleton');assert.equal(root.dataset.view,'list');assert.equal(root.querySelectorAll('.sk-project').length,2);assert.ok(root.querySelector('.sk-project .sk-thumb'));assert.ok(root.querySelector('.sk-project .sk-title'));assert.ok(root.querySelector('.sk-project .sk-date'));
 w.localStorage.setItem('projectHomeView','grid');w.renderStartupHomeSkeleton([{file:'a'}]);assert.equal(root.dataset.view,'grid');dom.window.close();
});

test('New Label Wizard removes right margin and padding from every right-edge panel',()=>{
  const dom=new JSDOM('<!doctype html><html><head></head><body></body></html>',{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost'}),w=dom.window;
  w.HTMLDialogElement.prototype.show=function(){this.setAttribute('open','');};
  w.eval(fs.readFileSync(require.resolve('../gui/new-label-wizard'),'utf8'));
  for(const selector of ['#newLabelWizard > header','#newLabelWizard .nw-heading','#newLabelWizard .nw-body','#newLabelWizard .nw-body > aside']){
    const element=w.document.querySelector(selector);
    assert.ok(element,`missing wizard layout element ${selector}`);
    const style=w.getComputedStyle(element);
    assert.equal(style.paddingRight,'0px',`${selector} must reach the right edge without padding`);
    assert.equal(style.marginRight,'0px',`${selector} must reach the right edge without margin`);
  }
  const footer=w.document.querySelector('#newLabelWizard > form > footer');
  assert.ok(footer,'wizard footer is present');
  assert.equal(w.getComputedStyle(footer).paddingRight,'16px','footer keeps right inset so Finish is not flush with the dialog edge');
  const wizardStyle=[...w.document.querySelectorAll('style')].map(style=>style.textContent).join('\n');
  assert.match(wizardStyle,/#newLabelWizard>header,#newLabelWizard>form\{[^}]*width:100%!important/,'header and form explicitly cover the full dialog content width');
  dom.window.close();
});

test('New Label wizard action buttons keep their icon and label inside a responsive footer',()=>{
  const dom=new JSDOM('<!doctype html><html><head></head><body></body></html>',{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost'}),w=dom.window;
  w.HTMLDialogElement.prototype.show=function(){this.setAttribute('open','');};
  w.eval(fs.readFileSync(require.resolve('../gui/new-label-wizard'),'utf8'));
  w.eval(fs.readFileSync(require.resolve('../gui/action-button-ui'),'utf8'));
  const footer=w.document.querySelector('#newLabelWizard footer'),buttons=[...footer.querySelectorAll('button')];
  assert.equal(w.getComputedStyle(w.document.querySelector('#newLabelWizard header')).backgroundColor,'rgb(22, 163, 74)','the wizard title bar uses the green theme');
  assert.equal(w.getComputedStyle(w.document.querySelector('#newLabelWizard')).borderTopColor,'rgb(21, 128, 61)','the wizard frame matches its green title bar');
  assert.equal(w.getComputedStyle(w.document.querySelector('#nwPreview')).width,'100%','the label layout preview fills its panel');
  assert.equal(w.getComputedStyle(footer).flexWrap,'wrap','buttons must wrap instead of overlapping on narrow windows');
  for(const button of buttons){
    const style=w.getComputedStyle(button);
    assert.equal(style.flexGrow,'0',`${button.textContent.trim()} keeps the compact wizard button width`);
    assert.equal(style.flexShrink,'0',`${button.textContent.trim()} retains its compact width before footer wrapping`);
    assert.equal(style.flexBasis,'86px',`${button.textContent.trim()} uses the current compact wizard button size`);
    assert.equal(style.minWidth,'0px',`${button.textContent.trim()} must be allowed to fit narrow rows`);
    assert.equal(style.whiteSpace,'nowrap',`${button.textContent.trim()} label must stay on one line`);
    assert.ok(button.querySelector('svg')&&button.textContent.trim(),`${button.id} keeps its icon and readable label`);
    assert.equal(w.getComputedStyle(button.querySelector('svg')).width,'14px',`${button.textContent.trim()} icon stays compact so it cannot force its label into a narrow column`);
    assert.equal(style.width,'86px',`${button.textContent.trim()} has the current compact width`);
  }
  dom.window.close();
});

test('project cards rotate multi-page previews every three seconds and keep card opening intact',async()=>{
  const dom=new JSDOM('<!doctype html><html><head></head><body></body></html>',{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost'}),w=dom.window;
  const timers=[];w.setInterval=(callback,delay)=>{const timer={callback,delay,cleared:false};timers.push(timer);return timer;};w.clearInterval=timer=>{timer.cleared=true;};
  const multiSource={width_mm:50,height_mm:30,elements:[],template_pages:[{design:{elements:[{text:'PAGE ONE'}]}},{design:{elements:[{text:'PAGE TWO'}]}}]};
  const singleSource={width_mm:50,height_mm:30,elements:[{text:'SINGLE PAGE'}]};let openedFile=null;
  w.projectHomeData=()=>({templates:[{file:'multi.json',name:'Multi',editable:true,width_mm:50,height_mm:30},{file:'single.json',name:'Single',editable:true,width_mm:50,height_mm:30}]});
  w.zebra={loadTemplateRaw:async file=>file==='multi.json'?multiSource:singleSource};
  w.DataSourceEngine={resolve:source=>source.values||{}};w.LabelPreview={renderPreviewSVG:template=>`<svg data-preview="${template.elements?.[0]?.text||'EMPTY'}"></svg>`};
  w.selectProjectTemplate=async file=>{openedFile=file;return true;};
  w.eval(fs.readFileSync(require.resolve('../gui/project-home'),'utf8'));w.showProjectHome();await new Promise(resolve=>setImmediate(resolve));
  const multiCards=[...w.document.querySelectorAll('.ph-project[data-template-file="multi.json"]')],singleCards=[...w.document.querySelectorAll('.ph-project[data-template-file="single.json"]')];
  assert.equal(multiCards.length,1,'recent list renders one project card');assert.equal(singleCards.length,1);
  assert.ok(multiCards.every(card=>card.querySelector('.ph-thumb svg')?.dataset.preview==='PAGE ONE'),'multi-page cards begin with the first page preview');
  assert.ok(singleCards.every(card=>card.querySelector('.ph-thumb svg')?.dataset.preview==='SINGLE PAGE'),'single-page cards retain their existing preview');
  assert.ok(singleCards.every(card=>w.getComputedStyle(card.querySelector('.ph-thumb')).backgroundColor==='rgb(229, 231, 235)'),'white blank labels remain visible against the grey thumbnail stage');
  assert.ok(singleCards.every(card=>card.querySelector('.ph-thumb svg')?.getAttribute('width')==='80%'),'blank sheets retain visible grey space around their thumbnail');
  assert.equal(timers.length,1,'only multi-page cards receive a carousel timer');assert.ok(timers.every(timer=>timer.delay===3000),'each preview rotates on a three-second interval');
  for(const timer of timers)timer.callback();
  assert.ok(multiCards.every(card=>card.querySelector('.ph-thumb svg')?.dataset.preview==='PAGE TWO'),'each card advances to the next template page');
  for(const timer of timers)timer.callback();
  assert.ok(multiCards.every(card=>card.querySelector('.ph-thumb svg')?.dataset.preview==='PAGE ONE'),'the carousel wraps back to the first page');
  multiCards[0].click();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(openedFile,'multi.json','clicking the card still opens its project');assert.equal(w.document.getElementById('projectHome').hidden,true,'successful project opening hides Project Home');assert.ok(timers.every(timer=>timer.cleared),'hiding Project Home clears preview timers');
  dom.window.close();
});

test('home brand image uses an SVG included in the packaged GUI',()=>{
 const source=fs.readFileSync(require.resolve('../gui/project-home'),'utf8');assert.match(source,/src="assets\/branding\/qlabel-icon\.svg"/);const iconPath=require('node:path').join(__dirname,'../gui/assets/branding/qlabel-icon.svg');assert.ok(fs.existsSync(iconPath));const svg=fs.readFileSync(iconPath,'utf8');assert.match(svg,/#16a34a|#15803d|#22c55e/i);assert.doesNotMatch(svg,/#4f46e5|#818cf8|#6366f1/i);
});

test('missing recent project gives a missing-file dialog and does not switch projects',async()=>{
 const src=fs.readFileSync(require.resolve('../gui/renderer'),'utf8');const start=src.indexOf('function recentProjectKey('),end=src.indexOf('\nfunction setPreviewLoading(',src.indexOf('async function selectTemplate(',start));const fn=src.slice(start,end);const calls=[];const c={templates:[{file:'gone.json',name:'gone',path:'C:\\Users\\test\\Documents\\gone.json',missing:true}],current:{file:'open.json'},window:{getCloseState:()=>({dirty:false}),alertAction:async options=>calls.push(options),prepareEditorNavigation:async()=>true},setPreviewLoading(){},rememberPrintPage(){throw Error('must not change project')},dismissStartupPresentation(){},console};require('node:vm').runInNewContext(fn,c);assert.equal(await c.selectTemplate('gone.json'),false);assert.equal(c.current.file,'open.json');assert.equal(calls[0].title,'File not found');assert.match(calls[0].message,/gone\.json/);assert.match(calls[0].message,/moved|renamed|deleted/i);
});

test('recent-row close hides saved and missing projects without deleting files',async()=>{
 const dom=new JSDOM('<!doctype html><body></body>',{runScripts:'dangerously',url:'http://localhost'}),w=dom.window,hidden=new Set(),deleted=[],removed=[];const templates=[{file:'saved.qlabel',name:'Saved',editable:true,width_mm:50,height_mm:30},{file:'missing.qlabel',name:'Missing',editable:true,missing:true,width_mm:0,height_mm:0},{file:'listed.qlabel',name:'Listed',editable:true,width_mm:10,height_mm:10}];
 let allowRemove=false;w.confirmAction=async request=>{assert.equal(request.title,'Remove from recent projects?');assert.match(request.message,/recent list/);assert.equal(request.confirmLabel,'Remove');return allowRemove;};w.projectHomeData=()=>({templates,hiddenRecentTemplates:[...hidden]});w.zebra={loadTemplateRaw:async()=>null};w.removeProjectFromRecent=async file=>{removed.push(file);hidden.add(file);return {ok:true};};w.deleteProjectTemplate=async t=>{deleted.push(t.file);return {ok:true};};w.eval(fs.readFileSync(require.resolve('../gui/project-home'),'utf8'));await w.showProjectHome();
 const savedButton=w.document.querySelector('#phRecent [data-template-file="saved.qlabel"] .ph-delete');savedButton.click();await new Promise(r=>setImmediate(r));assert.ok(w.document.querySelector('#phRecent [data-template-file="saved.qlabel"]'),'cancel keeps the recent row');assert.deepEqual(removed,[]);
 allowRemove=true;
 for(const file of ['saved.qlabel','missing.qlabel']){const button=w.document.querySelector(`#phRecent [data-template-file="${file}"] .ph-delete`);assert.equal(button.title,'Remove from recent projects');button.click();await new Promise(r=>setImmediate(r));assert.equal(w.document.querySelector(`#phRecent [data-template-file="${file}"]`),null);}const listedButton=w.document.querySelector('#phRecent [data-template-file="listed.qlabel"] .ph-delete');listedButton.click();await new Promise(r=>setImmediate(r));assert.equal(w.document.querySelector('#phRecent [data-template-file="listed.qlabel"]'),null);assert.deepEqual(deleted,[]);assert.deepEqual(removed,['saved.qlabel','missing.qlabel','listed.qlabel']);dom.window.close();
});

test('opening a project again restores it to Recent',()=>{
 const src=fs.readFileSync(require.resolve('../gui/renderer'),'utf8'),a=src.indexOf('function recentProjectKey('),b=src.indexOf('\nasync function selectTemplate(',a),vm=require('vm'),saved=[];const c={settings:{hiddenRecentTemplates:['saved.qlabel','other.qlabel'],recentTemplateFiles:[]},templates:[{file:'saved.qlabel',name:'Saved',path:'C:/Documents/saved.qlabel',editable:true}],window:{zebra:{saveSettings:async value=>saved.push(value)}},Date};vm.runInNewContext(src.slice(a,b),c);c.rememberRecentTemplate('saved.qlabel');assert.deepEqual(Array.from(c.settings.hiddenRecentTemplates),['other.qlabel']);assert.deepEqual(Array.from(saved[0].hiddenRecentTemplates),['other.qlabel']);
});

test('project home deduplicates templates with the same project key',()=>{
 const source=fs.readFileSync(require.resolve('../gui/project-home'),'utf8');assert.match(source,/uniqueByProjectKey/);
});

test('rename project updates recent path so home does not show a stale duplicate',()=>{
 const renderer=fs.readFileSync(require.resolve('../gui/renderer'),'utf8');assert.match(renderer,/result\.path \? \{ path: result\.path \}/);const main=fs.readFileSync(require.resolve('../gui/main'),'utf8');assert.match(main,/file: targetName, name, path: target/);
});

test('already-open project is not reopened from the renderer',()=>{
 const source=fs.readFileSync(require.resolve('../gui/renderer'),'utf8');assert.match(source,/function reopenSameProjectIfActive/);assert.match(source,/function findTemplateByFile/);
});

test('project home does not claim the list is empty while startup data is still loading',async()=>{
 const dom=new JSDOM('<!doctype html><body></body>',{runScripts:'dangerously',url:'http://localhost'}),w=dom.window;
 w.__QLABEL_HOME_DATA_READY__=false;w.projectHomeData=()=>({templates:[]});w.zebra={loadTemplateRaw:async()=>null};
 w.eval(fs.readFileSync(require.resolve('../gui/project-home'),'utf8'));await w.showProjectHome();
 assert.equal(w.document.querySelector('#phRecent .ph-empty')?.textContent,'Loading projects…');
 w.__QLABEL_HOME_DATA_READY__=true;w.refreshProjectHome();
 assert.equal(w.document.querySelector('#phRecent .ph-empty')?.textContent,'No labels yet. Create a new label to get started.');
 dom.window.close();
});
test('normal shortcut startup shows Project Home instead of a blank label',()=>{
 const source=fs.readFileSync(require.resolve('../gui/renderer'),'utf8');
 const home=fs.readFileSync(require.resolve('../gui/project-home'),'utf8');
 const html=fs.readFileSync(require.resolve('../gui/index.html'),'utf8');
 assert.match(source,/getLaunchLabelPath/);
 assert.doesNotMatch(source,/const startFile = \(settings\.lastTemplate/);
 assert.doesNotMatch(source,/else \{\s*openEditor\(blankTemplate\(\)\)/);
 assert.match(source,/if \(!openingDocument && !labelDocumentLaunchActive\) \{ window\.dismissNewLabelWizard\?\.\(\); window\.__QLABEL_STARTUP_SETTLED__ = true; if \(!editing && !\(await restoreAfterHotReload\(\)\)\) window\.showProjectHome\?\.\(\); \}/);
 assert.match(home,/qlabel-startup-home'\)\)revealStartupHome\(\)/);
 assert.match(html,/qlabel-startup-home/);
 assert.match(html,/frame\?\.classList\.remove\("preview-loading"\)/);
});

test('document file launch skips the startup home skeleton',()=>{
 const html=fs.readFileSync(require.resolve('../gui/index.html'),'utf8');
 const preload=fs.readFileSync(require.resolve('../gui/preload'),'utf8');
 const renderer=fs.readFileSync(require.resolve('../gui/renderer'),'utf8');
 assert.match(html,/__QLABEL_OPENING_DOCUMENT__/);
 assert.match(html,/qlabel-open-document/);
 assert.match(html,/getElementById\("startupHomeSkeleton"\)\?\.remove\(\)/);
 assert.doesNotMatch(html,/projectHomeSkeletonCount/);
 assert.match(preload,/peek-launch-label-path/);
 assert.match(renderer,/prepareDocumentFileLaunchPresentation/);
 assert.match(renderer,/ensurePreloadedDocumentLoading/);
 assert.match(renderer,/applyStartupWorkspaceChrome/);
 assert.match(renderer,/runDocumentLaunchCore/);
 assert.ok(fs.existsSync(require.resolve('../gui/document-launch-defer')));
});

test('document launches keep the automatic fit at 77 percent while user zoom stays free',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),renderer=fs.readFileSync(require.resolve('../gui/renderer'),'utf8');
 const start=renderer.indexOf('let previewZoom ='),end=renderer.indexOf("el('previewFitPage')?.addEventListener",start);
 const classes=new Set(['qlabel-editor-from-file']);let control;
 const ctx={document:{documentElement:{classList:{contains:x=>classes.has(x)}}},window:{PreviewNavigation:{createMiddlePanState:()=>({})}},el:id=>id==='previewZoomValue'?(control||(control={textContent:''})):null};
 vm.runInNewContext(renderer.slice(start,end)+`;syncPreviewZoomControl();fitPreviewPage();globalThis.result={zoom:previewZoom,target:previewZoomTarget};`,ctx);
 assert.equal(ctx.result.zoom,.77);assert.equal(ctx.result.target,.77);assert.equal(control.textContent,'77%');
});

test('reopening the same project skips the unsaved Save prompt',async()=>{
 const src=fs.readFileSync(require.resolve('../gui/renderer'),'utf8');
 const start=src.indexOf('function recentProjectKey(');
 const end=src.indexOf('\nfunction setPreviewLoading(',src.indexOf('async function selectTemplate(',start));
 let prompts=0,loads=0;
 const c={
   templates:[{file:'new-label.qlabel',name:'new-label',editable:true}],
   current:{file:'new-label.qlabel',name:'new-label'},
   editing:{name:'new-label'},
   settings:{recentTemplateFiles:[],hiddenRecentTemplates:[]},
   window:{hideProjectHome(){},getCloseState:()=>({dirty:true}),prepareEditorNavigation:async()=>{prompts++;return false;},zebra:{saveSettings:async()=>{},loadTemplateRaw:async()=>{loads++;return{};}}},
   dismissStartupPresentation(){},
   syncWindowDocumentTitle(){},
   rememberRecentTemplate(){},
   startupRequest:async(_label,work)=>work(),
   setPreviewLoading(){},
   requestAnimationFrame:fn=>{if(typeof fn==='function')fn();},
   labelDocumentLaunchActive:false,
   labelDocumentOpenBusy:false,
   appInitializing:false,
   drawEditorCanvas(){},
   document:{documentElement:{classList:{contains:()=>false}}},
   el:()=>({style:{},classList:{remove(){}},removeAttribute(){},querySelector:()=>null}),
   openEditor(){loads++;},
   applyProjectPrinter(){},
   rememberPrintPage(){},
   console,
   importedRows:null,
   csvRaw:null,
   rawTemplate:null,
   editHistoryFile:null,
   editRevisions:[],
   undoStack:[],
   redoStack:[],
   editorSel:null,
   editorSelection:new Set(),
 };
 require('node:vm').runInNewContext(src.slice(start,end),c);
 assert.equal(c.reopenSameProjectIfActive('new-label.qlabel'),true);
 assert.equal(prompts,0);
 assert.equal(await c.selectTemplate('new-label.qlabel'),true);
 assert.equal(prompts,0);
 assert.equal(loads,0);
});

test('recent remove button only clears history and never deletes project files',()=>{
 const source=fs.readFileSync(require.resolve('../gui/project-home'),'utf8');assert.match(source,/remove\.title='Remove from recent projects'/);assert.match(source,/removeProjectFromRecent/);assert.doesNotMatch(source,/remove\.onclick[\s\S]*?deleteProjectTemplate/);
});

test('remove from recent drops missing project paths from saved recent list',()=>{
 const src=fs.readFileSync(require.resolve('../gui/renderer'),'utf8'),start=src.indexOf('function recentProjectKey('),end=src.indexOf('\nfunction rememberRecentTemplate(',start),vm=require('vm');const settings={recentTemplateFiles:[{file:'box-102x51.qlabel',path:'C:/Users/me/Documents/box-102x51.qlabel',name:'box-102x51',accessedAt:'2026-10-30T00:00:00.000Z'},{file:'new-label.qlabel',path:'C:/Users/me/Documents/new-label.qlabel',name:'new-label',accessedAt:''}],hiddenRecentTemplates:[]};vm.runInNewContext(`${src.slice(start,end)}\npurgeRecentProjectReference('box-102x51.qlabel');`,{settings});assert.deepEqual(settings.recentTemplateFiles.map(item=>item.file),['new-label.qlabel']);assert.ok(settings.hiddenRecentTemplates.includes('box-102x51.qlabel'));
});

test('opening a qlabel file closes and blocks the new label wizard',()=>{
 const renderer=fs.readFileSync(require.resolve('../gui/renderer'),'utf8');
 const wizard=fs.readFileSync(require.resolve('../gui/new-label-wizard'),'utf8');
 const html=fs.readFileSync(require.resolve('../gui/index.html'),'utf8');
 assert.match(renderer,/dismissNewLabelWizard\(\)/);
 assert.match(renderer,/shouldSuppressNewLabelWizard/);
 assert.doesNotMatch(renderer,/__QLABEL_LAUNCH__\.suppressNewLabelWizard\s*=/);
 assert.match(renderer,/loadTemplateFromPath/);
 assert.match(renderer,/initializeQlabelApplication/);
 assert.match(wizard,/isWizardLaunchSuppressed/);
 assert.match(html,/document-launch-defer\.js/);
 assert.match(html,/__QLABEL_PRELOADED_DOCUMENT_PROMISE__/);
 assert.match(renderer,/ensureEditorPreviewVisible/);
 assert.match(renderer,/commitLoadedLabelToEditor/);
 assert.match(renderer,/workspaceBootstrapPromise/);
 assert.match(renderer,/releaseWorkspaceBootstrap/);
 assert.match(renderer,/labelDocumentOpenFlight/);
 assert.match(renderer,/onOpenLabelDocument\?\.\(payload/);
 assert.ok(renderer.indexOf('onOpenLabelDocument?.(payload') < renderer.indexOf('async function init()'));
 assert.match(html,/qlabel-open-document .preview-frame.preview-loading > \* { visibility: visible/);
 assert.match(html,/qlabel-editor-from-file #newLabelWizard/);
 assert.match(renderer,/qlabel-editor-from-file/);
 assert.match(renderer,/clearDocumentFileLaunchPresentation/);
 assert.match(renderer,/deferSavedBaseline/);
 assert.match(renderer,/templateListReady/);
});

test('recent projects paginate ten at a time with More documents',async()=>{
 const dom=new JSDOM('<!doctype html><html><head></head><body></body></html>',{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost'}),w=dom.window;
 const templates=Array.from({length:15},(_,i)=>({file:`label-${i}.qlabel`,name:`Label ${i}`,width_mm:40,height_mm:20,editable:true}));
 w.projectHomeData=()=>({templates});w.zebra={loadTemplateRaw:async()=>null};w.selectProjectTemplate=async()=>true;
 w.eval(fs.readFileSync(require.resolve('../gui/project-home'),'utf8'));
 await w.showProjectHome();
 assert.equal(w.document.querySelectorAll('#phRecent .ph-project').length,10);
 const more=w.document.getElementById('phMoreDocuments');
 assert.equal(more.hidden,false);
 assert.match(more.textContent,/More documents/);
 more.click();
 assert.equal(w.document.querySelectorAll('#phRecent .ph-project').length,15);
 assert.equal(more.hidden,true);
 w.hideProjectHome();
 await w.showProjectHome();
 assert.equal(w.document.querySelectorAll('#phRecent .ph-project').length,10,'returning to Home resets pagination');
 assert.doesNotMatch(fs.readFileSync(require.resolve('../gui/project-home'),'utf8'),/Browse all labels|id="phAll"|id="phProjects"/);
 dom.window.close();
});

test('project cards never show loading text and the startup cover waits for thumbnails',async()=>{
 const dom=new JSDOM('<!doctype html><body></body>',{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost'}),w=dom.window;
 w.projectHomeData=()=>({templates:[{file:'one.json',name:'One',width_mm:40,height_mm:20,editable:true}],recentFiles:[]});w.zebra={loadTemplateRaw:async()=>null};w.selectProjectTemplate=async()=>true;
 const source=fs.readFileSync(require.resolve('../gui/project-home'),'utf8');
 assert.doesNotMatch(source,/Loading preview|Preview unavailable|ph-thumb-loading/);assert.match(source,/Promise\.allSettled\(pendingThumbs\)/);
 w.eval(source);await w.showProjectHome();assert.doesNotMatch(w.document.getElementById('phRecent').textContent,/Loading preview/);
});

test('startup skeleton sweeps left to right and mirrors the Home sections',()=>{
 const html=fs.readFileSync(require.resolve('../gui/index.html'),'utf8');
 assert.match(html,/@keyframes homeSkeletonShimmer\{from\{background-position:120% 0\}to\{background-position:-120% 0\}\}/);
 assert.doesNotMatch(html,/qlabel-startup-home #startupHomeSkeleton i,[\s\S]{0,160}animation: none !important/);
 for(const part of ['sk-brand','sk-ico','sk-toggle','sk-section-end'])assert.ok(html.includes(part),part);
});

test('a reload for a source change reopens the open label instead of the project chooser',()=>{
 const source=fs.readFileSync(require.resolve('../gui/renderer'),'utf8');
 const home=fs.readFileSync(require.resolve('../gui/project-home'),'utf8');
 const main=fs.readFileSync(require.resolve('../gui/main'),'utf8');
 assert.match(source,/qlabel\.hotReloadRestore/);
 assert.match(source,/window\.prepareHotReload=\(\)=>\{[\s\S]*sessionStorage\.setItem\(HOT_RELOAD_RESTORE_KEY/);
 assert.match(source,/async function restoreAfterHotReload\(\)/);
 assert.match(source,/await restoreAfterHotReload\(\)/);
 // The late "project list is ready" reveal must not cover a label that is already open.
 assert.match(home,/function revealStartupHome\(\)\{[\s\S]*?if\(typeof editing!=='undefined'&&editing\)\{liftStartupCover\(\);return;\}/);
 // A dropped file or link must never navigate the window away from the app page.
 assert.match(main,/webContents\.on\('will-navigate'/);
 // While the label reopens after such a reload the project-chooser skeleton must not cover the window.
 const html=fs.readFileSync(require.resolve('../gui/index.html'),'utf8');
 assert.match(html,/qlabel\.hotReloadRestore[\s\S]*?if\(reopening\)\{document\.getElementById\("startupHomeSkeleton"\)\?\.remove\(\);return;\}/);
});

test('the window is never reloaded by the app: the source-file watcher and its reload were removed, and Ctrl+R and F5 are blocked',()=>{
 const main=fs.readFileSync(require.resolve('../gui/main'),'utf8');
 assert.doesNotMatch(main,/watchEditorFiles|QLABEL_HOT_RELOAD|reloadIgnoringCache/);
 assert.match(main,/String\(input\.key\)\.toLowerCase\(\) === 'f5'/);
});
test('a drag that starts on the grey workspace draws a selection rectangle and a double click on the inline text editor opens Properties',()=>{
 const source=fs.readFileSync(require.resolve('../gui/renderer'),'utf8');
 assert.match(source,/_qlabelOutsideMarqueeBound[\s\S]{0,400}startMarqueeSelection\(event,live\)/);
 assert.match(source,/marquee\.className = 'marquee-box'/,'the rubber band is a screen-space box that can leave the paper');
 assert.match(source,/const editorTarget=event\.target\.closest\?\.\('#canvasTextEditor'\)/);
 assert.match(source,/document\.addEventListener\('dblclick',event=>\{if\(event\.target\.closest\?\.\('#canvasTextEditor'\)/);
});
