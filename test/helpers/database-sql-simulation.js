'use strict';
// Exercise the SQL provider and UI entirely in process. No database is created,
// and Windows credentials, user DSNs and the network are never accessed.
const assert = require('node:assert/strict');
const windows = require('../../lib/database/windows-provider');
async function simulateSqlFixture() {
  const database='QLABEL_LOCAL_FIXTURE';
  const config={server:'QLABEL_SIMULATED', database, driver:'ODBC Driver 17 for SQL Server', integratedSecurity:true, encrypt:'driver-default',trustServerCertificate:false};
  const rows = [
    {code:'0001',name:'ชา',price:'12.50',note:null,made:'11/02/2026 00:00:00'},
    {code:'0002',name:'Coffee',price:'15.00',note:'ok',made:'12/02/2026 00:00:00'}
  ];
  const groups = [{code:'0001',department:'Tea'},{code:'0002',department:'Coffee'}];
  const beta = [{code:'0001',name:'Beta'}];
  const tables = {'alpha.Products':rows,'alpha.Groups':groups,'beta.Products':beta};
  function check(c) {
    assert.equal(c.server, config.server);
    assert.equal(c.integratedSecurity,true);
    assert.equal(c.database,database);
    assert.ok(!c.password);
  }
  const replacements = {
    async inspectWindowsProviders(){return {drivers:[config.driver],dataSources:[]};},
    async discoverWindowsServers(){return {servers:[config.server]};},
    async listSqlServerCatalog(c){assert.equal(c.server,config.server);return {databases:[database]};},
    async queryWindowsMetadata({operation,selection,config:c,limit}) {
      check(c);
      if(operation==='test')return {};
      if(operation==='schema')return Object.keys(tables).map(k=>{const [schema,name]=k.split('.');return {schema,name,kind:'table',catalog:database};});
      assert.ok(['preview','read','describe'].includes(operation));
      const records=tables[selection.schema+'.'+selection.name];
      assert.ok(records);
      const count=operation==='preview'?limit:records.length;
      return {columns:Object.keys(records[0]), rows:structuredClone(records.slice(0,count)),complete:count>=records.length,hasMore:count<records.length};
    },
    async readWindowsDatabase(type,c) {
      check(c);
      return Object.entries(tables).map(([name,records])=>({name,columns:Object.keys(records[0]),rows:structuredClone(records)}));
    }
  };
  const previous = {...windows};
  Object.assign(windows,replacements);
  return {config,database,async act(name) {
    switch(name) {
      case 'changeRows': rows[0].name='ใหม่';beta[0].name='Beta new';groups[0].department='Updated';break;
      case 'changeAgain':rows[0].name='ใหม่กว่า';break;
      case 'changeThird':rows[0].name='รอบใหม่';groups[0].department='Third';break;
      case 'removeName':for(const r of rows)delete r.name;break;
      case 'restoreName':rows[0].name='ใหม่กว่า';rows[1].name='Coffee';break;
      case 'dropGroups':delete tables['alpha.Groups'];break;
      case 'dropBeta':delete tables['beta.Products'];break;
      default:throw Error('Unexpected SQL fixture operation: '+name);
    }
  },async dispose(){Object.assign(windows,previous);}};
}
module.exports={simulateSqlFixture};
