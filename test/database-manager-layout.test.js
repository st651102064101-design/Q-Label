'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
test('Database Setup error line never takes the space that belongs to the panes',()=>{
  const source=fs.readFileSync(path.join(__dirname,'../gui/database-manager.js'),'utf8');
  // The modal framework gives .modal-footer-content flex-grow; the error line must opt out so the panes fill the dialog.
  assert.match(source,/#databaseManagerDialog \.dbm-error\.modal-footer-content\{flex:0 0 auto!important/);
  assert.match(source,/#databaseManagerDialog \.dbm-error:empty\{display:none!important\}/);
});
