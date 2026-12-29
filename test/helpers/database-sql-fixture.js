'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
async function createSqlFixture(){
 if(process.env.QLABEL_SQL_SIMULATION==='1')return require('./database-sql-simulation').simulateSqlFixture();
 if(process.platform!=='win32')throw Error('SQL Server fixture requires the approved Windows test host.');
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-sql-owned-')),database='QLABEL_TEST_'+crypto.randomBytes(16).toString('hex'),owner=crypto.randomBytes(16).toString('hex'),recordPath=path.join(directory,'owner.json');
 const config={server:['localhost','BARTENDER'].join(String.fromCharCode(92)),database,driver:'ODBC Driver 17 for SQL Server',integratedSecurity:true,encrypt:'driver-default',trustServerCertificate:false};
 fs.writeFileSync(recordPath,JSON.stringify({database,owner,created:false}));let disposed=false;
 function run(operation){const payload={database,owner,recordPath,operation,connectionFactory:path.resolve(__dirname,'../../scripts/database-windows-connection.ps1')};const stdout=execFileSync(path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.join(__dirname,'sqlserver-fixture.ps1')],{input:JSON.stringify(payload),encoding:'utf8',windowsHide:true,timeout:30000,maxBuffer:1024*1024});const result=JSON.parse(stdout.trim().replace(/^\uFEFF/,''));if(!result.ok)throw Error('Isolated SQL fixture '+operation+' failed ('+result.errorType+'; native '+JSON.stringify(result.nativeCodes||[])+'). Ownership record retained at '+recordPath);return result;}
 async function dispose(){if(disposed)return;const record=JSON.parse(fs.readFileSync(recordPath));if(record.database!==database||record.owner!==owner)throw Error('Fixture identity changed; refusing cleanup.');if(record.created){run('verifyCleanup');run('dropOwned');}disposed=true;}
 try{run('create');}catch(error){try{await dispose();}catch(cleanup){throw new AggregateError([error,cleanup],'SQL fixture setup failed and safe cleanup could not complete.');}throw error;}
 return {config,database,directory,async act(operation){if(disposed||!['changeRows','changeAgain','restoreName','changeThird','dropGroups','dropBeta','removeName'].includes(operation))throw Error('Invalid owned fixture action.');run(operation);},dispose};
}
module.exports={createSqlFixture};
