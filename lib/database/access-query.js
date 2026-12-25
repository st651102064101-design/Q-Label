'use strict';
const path=require('node:path'),{readFrom,queryBuiltIn,notAccess}=require('../access-database');
function queryAccess(file,payload,{signal}={}){
 if(typeof file!=='string'||!/\.(mdb|accdb)$/i.test(file))return Promise.reject(notAccess());
 if(!['schema','describe','preview','read'].includes(payload.operation))return Promise.reject(Error('Unsupported Access operation.'));
 if(payload.operation==='preview'&&!(payload.limit>=1&&payload.limit<=50))return Promise.reject(Error('Preview limit must be between 1 and 50.'));
 const full=path.resolve(file),args=['-DatabasePath',full,'-Operation',payload.operation];
 if(payload.operation!=='schema')args.push('-TableName',payload.selection?.name||'');
 if(payload.operation==='preview')args.push('-Limit',String(payload.limit));
 return readFrom('query-access.ps1',args,async()=>({data:await queryBuiltIn(full,payload,signal)}),signal).then(answer=>answer.data);
}
module.exports={queryAccess};
