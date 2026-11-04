'use strict';
const {createLazyTableResource,MAX_ROWS,MAX_BYTES,MAX_TABLES}=require('./lazy-table-resource');
const {DatabaseProviderError}=require('./provider-error');
async function createLazyWindowsResource(options={}){
 if(!['odbc','oledb'].includes(options.typeId))throw new DatabaseProviderError('INVALID_SCHEMA');
 return createLazyTableResource(options);
}
module.exports={createLazyWindowsResource,MAX_ROWS,MAX_BYTES,MAX_TABLES};
