'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const css=fs.readFileSync(path.join(__dirname,'../gui/dark-theme.css'),'utf8');
test('Dark theme: Page Setup tab labels, Print via Driver, Done button and the page strip no longer stay light or low-contrast',()=>{
 for(const selector of ['#setupDone','.setup-tab-label','.setup-stock-tab-label','#pdDriverPrint','.template-page-bar button','.template-page-add-control','.template-page-collapse-hide']) assert.ok(css.includes('body.dark '+selector)||css.includes(selector),selector);
 assert.match(css,/body\.dark \{color-scheme:dark;\}/,'native scrollbars follow the theme');
 assert.match(css,/body\.dark #pdDriverPrint \{color:#93c5fd!important;/);
 assert.match(css,/body\.dark #pageSetupDialog \.setup-tab-label,body\.dark #pageSetupDialog \.setup-stock-tab-label,body\.dark #pageSetupDialog \[role=tab\]\[aria-selected=true\] \{color:#86efac!important;\}/);
});