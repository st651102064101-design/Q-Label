'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
test('dark theme makes settings navigation and sidebar readable, while light theme remains unchanged',()=>{
 const file=path.join(__dirname,'../gui/dark-theme.css');assert.ok(fs.existsSync(file),'dark theme overrides must be available');
 const css=fs.readFileSync(file,'utf8'),html=fs.readFileSync(path.join(__dirname,'../gui/index.html'),'utf8');assert.match(html,/dark-theme\.css/);
 const dom=new JSDOM('<style>.settings-nav-btn[aria-current="page"]{background:#eef2f7;color:#e2e8f0}#insertSidebar{background:white;color:#202124}</style><style>'+css+'</style><body class="dark"><button class="settings-nav-btn" aria-current="page">Appearance</button><aside id="insertSidebar"><div class="insert-sidebar-title">Data Sources</div><div class="source-group-header">Text</div></aside></body>');
 try{const w=dom.window,nav=w.document.querySelector('button'),side=w.document.querySelector('aside'),title=side.querySelector('.insert-sidebar-title');assert.equal(w.getComputedStyle(nav).backgroundColor,'rgb(49, 65, 89)');assert.equal(w.getComputedStyle(nav).color,'rgb(241, 245, 249)');assert.equal(w.getComputedStyle(side).backgroundColor,'rgb(23, 34, 53)');assert.equal(w.getComputedStyle(title).color,'rgb(241, 245, 249)');w.document.body.className='';assert.equal(w.getComputedStyle(side).backgroundColor,'rgb(255, 255, 255)');}finally{dom.window.close();}
});

test('dark theme keeps the label paper white and gives both rulers the same dark treatment',()=>{
 const css=fs.readFileSync(path.join(__dirname,'../gui/dark-theme.css'),'utf8');
 assert.match(css,/body\.dark #previewRuler,body\.dark #previewLeftRuler\s*\{filter:invert\(\.85\) hue-rotate\(180deg\);\}/);
 assert.doesNotMatch(css,/body\.dark #previewFrame \.canvaswrap > svg\.visual\.overlay > g:first-of-type\s*\{filter:invert\(1\);\}/);
});
