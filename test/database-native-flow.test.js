'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');

test('SQL server suggestions load separately without blocking or overwriting manual entry',async()=>{
 const {mount}=require('../gui/database-native-flow'),dom=new JSDOM('<main></main>'),d=dom.window.document;let resolve,calls=0;
 try{
  mount(d.querySelector('main'),{typeId:'sqlserver',availability:{drivers:['ODBC Driver 17 for SQL Server']},discoverServers:()=>{calls++;return new Promise(r=>resolve=r);}});
  const input=d.querySelector('[name=server]');assert.equal(input.disabled,false);input.value='manual-server';await Promise.resolve();assert.equal(calls,1);
  resolve({servers:['DISCOVERED']});await new Promise(r=>setImmediate(r));assert.equal(input.value,'manual-server');assert.ok(d.querySelector('datalist option[value=DISCOVERED]'));
 }finally{dom.window.close();}
});

test('server discovery cannot append options to a closed connection form',async()=>{
 const {mount}=require('../gui/database-native-flow'),dom=new JSDOM('<main></main>'),d=dom.window.document;let resolve;
 try{
  mount(d.querySelector('main'),{typeId:'sqlserver',availability:{drivers:[]},discoverServers:()=>new Promise(r=>resolve=r)});
  await Promise.resolve();assert.equal(typeof resolve,'function','server discovery starts separately');const list=d.querySelector('datalist');d.querySelector('main').replaceChildren();resolve({servers:['LATE']});await new Promise(r=>setImmediate(r));assert.equal(list.children.length,0);
 }finally{dom.window.close();}
});
test('Oracle DSN flow validates selection and excludes passwords from saved configuration',()=>{const {mount}=require('../gui/database-native-flow'),dom=new JSDOM('<main></main>'),d=dom.window.document;const flow=mount(d.querySelector('main'),{typeId:'oracle',availability:{dataSources:[{name:'Oracle sales',type:'User'}]}});assert.match(d.querySelector('h2').textContent,/Oracle/);assert.equal(flow.isValid(),false);d.querySelector('[name=dsn]').value='Oracle sales';d.querySelector('[name=password]').value='secret';assert.equal(flow.isValid(),true);assert.equal(flow.publicConfig().password,undefined);assert.equal(flow.publicConfig().requiresPassword,true);dom.window.close();});
test('SQL Server and Azure SQL use the BarTender-style server page without persisting passwords',async()=>{
 const {mount}=require('../gui/database-native-flow');
 for(const typeId of ['sqlserver','azure-sql']){
  const dom=new JSDOM('<main></main>'),d=dom.window.document;
  const flow=mount(d.querySelector('main'),{typeId,availability:{drivers:['ODBC Driver 17 for SQL Server'],servers:['localhost']},listDatabases:async()=>({databases:['master','SalesDB']})});
  assert.match(d.querySelector('h2').textContent,/SQL/i);
  assert.equal(d.querySelector('[name=dsn]'),null,'SQL Server no longer uses the ODBC DSN list on this page');
  const main=d.querySelector('main');
  assert.match(main.textContent,/Windows Authentication/i);
  assert.match(main.querySelector('[value=store]').parentElement.textContent,/Remember only the user name with the document/i);
  assert.doesNotMatch(main.textContent,/Store the credentials with the document/i);
  assert.equal(flow.isValid(),false);
  d.querySelector('[name=server]').value='localhost';
  await flow.refreshDatabases();
  await new Promise(r=>setTimeout(r,0));
  d.querySelector('[name=database]').value='SalesDB';
  d.querySelector('[name=authMode][value=sql]').checked=true;
  d.querySelector('[name=authMode][value=sql]').dispatchEvent(new dom.window.Event('change'));
  d.querySelector('[name=userName]').value='alice';
  d.querySelector('[name=password]').value='secret';
  assert.equal(flow.isValid(),true);
  assert.equal(flow.publicConfig().password,undefined);
  assert.equal(flow.publicConfig().server,'localhost');
  assert.equal(flow.publicConfig().database,'SalesDB');
  dom.window.close();
 }
});
test('ODBC flow switches between real DSN choices and File DSN and excludes the password from saved config',async()=>{
 const {mount}=require('../gui/database-native-flow');const dom=new JSDOM('<main></main>'),d=dom.window.document;let changes=0;
 const flow=mount(d.querySelector('main'),{typeId:'odbc',availability:{dataSources:[{name:'Reports',type:'User'}]},onChange:()=>changes++,pickFile:async()=>({ok:true,filePath:'C:/reports.dsn'})});
 assert.equal(flow.isValid(),false);const sources=d.querySelector('[name=dsn]');sources.value='Reports';sources.dispatchEvent(new dom.window.Event('change'));assert.equal(flow.isValid(),true);
 d.querySelector('[name=password]').value='private';assert.equal(flow.readConfig().password,'private');assert.equal(flow.publicConfig().password,undefined);
 const fileMode=d.querySelector('[value=file]');fileMode.checked=true;fileMode.dispatchEvent(new dom.window.Event('change'));assert.equal(flow.isValid(),false);assert.equal(sources.disabled,true);
 d.querySelector('[data-native-browse]').click();await new Promise(r=>setTimeout(r,0));assert.equal(flow.isValid(),true);assert.equal(flow.readConfig().fileDsn,'C:/reports.dsn');assert.equal(flow.readConfig().dsn,undefined);assert.ok(changes>=2);dom.window.close();
});
test('OLE DB flow requires a provider and data source, and integrated security disables credential fields',()=>{
 const {mount}=require('../gui/database-native-flow');const dom=new JSDOM('<main></main>'),d=dom.window.document;
 const flow=mount(d.querySelector('main'),{typeId:'oledb',availability:{providers:[{id:'Microsoft.ACE.OLEDB.16.0',name:'Access provider'}]}});
 assert.equal(flow.isValid(),false);d.querySelector('[name=provider]').value='Microsoft.ACE.OLEDB.16.0';d.querySelector('[name=dataSource]').value='C:/data.accdb';assert.equal(flow.isValid(),true);
 d.querySelector('[name=integratedSecurity]').checked=true;d.querySelector('[name=integratedSecurity]').dispatchEvent(new dom.window.Event('change'));
 assert.equal(d.querySelector('[name=password]').disabled,true);assert.equal(flow.publicConfig().integratedSecurity,true);dom.window.close();
});
test('OLE DB UDL selection uses the file path without serializing credentials',async()=>{
 const {mount}=require('../gui/database-native-flow');const dom=new JSDOM('<main></main>'),d=dom.window.document;
 const flow=mount(d.querySelector('main'),{typeId:'oledb',availability:{providers:[]},pickFile:async()=>({ok:true,filePath:'C:/connection.udl'})});
 const select=d.querySelector('[name=provider]');select.value='__udl__';select.dispatchEvent(new dom.window.Event('change'));
 d.querySelector('[data-native-browse]').click();await new Promise(r=>setTimeout(r,0));
 assert.equal(flow.isValid(),true);assert.deepEqual(flow.publicConfig(),{udl:'C:/connection.udl'});assert.equal(d.querySelector('[name=password]').disabled,true);dom.window.close();
});

test('SQL advanced transport options are explicit and passwords are never described as stored',()=>{const dom=new JSDOM('<main></main>'),d=dom.window.document;try{const flow=require('../gui/database-native-flow').mount(d.querySelector('main'),{typeId:'sqlserver',availability:{drivers:['ODBC Driver 18 for SQL Server']}});assert.match(d.querySelector('main').textContent,/password.*requested again/i);const encrypt=d.querySelector('[name=encrypt]'),trust=d.querySelector('[name=trustServerCertificate]');assert.ok(encrypt);assert.ok(trust);assert.equal(encrypt.value,'driver-default');assert.equal(trust.checked,false);encrypt.value='yes';trust.checked=true;assert.equal(flow.readConfig().encrypt,'yes');assert.equal(flow.publicConfig().trustServerCertificate,true);assert.equal(flow.publicConfig().password,undefined);}finally{dom.window.close();}});

test('Azure SQL starts with database login and keeps the previously chosen Windows mode',()=>{
 const {mount}=require('../gui/database-native-flow');
 for(const [initial,expected] of [[{},false],[{integratedSecurity:true},true],[{integratedSecurity:false},false]]){
  const dom=new JSDOM('<main></main>'),d=dom.window.document;
  const flow=mount(d.querySelector('main'),{typeId:'azure-sql',initial,availability:{drivers:['SQL Server']}});
  assert.equal(flow.readConfig().integratedSecurity,expected);
  assert.equal(d.querySelector('[name=userName]').disabled,expected);
  assert.equal(d.querySelector('[name=password]').disabled,expected);
  dom.window.close();
 }
});
