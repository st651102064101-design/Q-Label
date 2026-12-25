(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.DatabaseTableSelection=factory();})(typeof window==='undefined'?globalThis:window,function(){
 'use strict';const clone=typeof module==='object'&&module.exports?require('../lib/database/record-storage').clone:window.DatabaseImport?.connections?.storage?.clone||structuredClone;
 const displayName=table=>[table.schema,table.name].filter(Boolean).join('.');
 function resolveSavedSelection(connection,tables){
  const saved=connection.providerOptions;
  if(saved?.contractVersion===2){const ids=saved.selection?.tableIds;if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!tables.some(t=>t.id===id)))throw Error('Please select the source tables again. The saved selection is unavailable.');return [...ids];}
  const old=connection.tables||[];if(!old.length)throw Error('Please select the source tables again.');
  return old.map(previous=>{let matches=tables.filter(table=>previous.id===table.id||previous.tableId===table.id||previous.name===displayName(table)||previous.name===table.name);
   // Views were not listed for servers when such a label was saved: with several matches the saved one is the table.
   if(matches.length>1&&matches.some(t=>t.kind==='table'))matches=matches.filter(t=>t.kind==='table');
   if(matches.length!==1)throw Error('Please select the source tables again. A saved table is missing or ambiguous.');return matches[0].id;});
 }
 function createSelection({database}){
  let request=null,tables=[],selected=[],epoch=0,closed=false,snapshot=null;
  function attach(data,session){if(!Array.isArray(data?.tables)||!data.tables.length||data.tables.some(t=>typeof t.id!=='string'||!t.id)||new Set(data.tables.map(t=>t.id)).size!==data.tables.length)throw Error('The source returned invalid table metadata.');request={sessionId:session.sessionId,generation:session.generation};tables=clone(data.tables);selected=tables.length===1?[tables[0].id]:[];closed=false;snapshot=null;epoch++;}
  function select(ids){if(closed||!Array.isArray(ids)||new Set(ids).size!==ids.length||ids.some(id=>!tables.some(t=>t.id===id)))throw Error('Select valid source tables.');selected=[...ids];epoch++;}
  function operation(){if(closed||!request)throw Error('The source connection is closed.');return {token:++epoch,request:{...request,generation:++request.generation}};}
  async function preview(id){if(!selected.includes(id))throw Error('Select a table to preview.');const current=operation();const result=await database.preview({...current.request,selection:{tableId:id},limit:50});if(current.token!==epoch||closed)return null;if(!result.ok)throw Error(result.error?.message||'Could not preview this table.');if(result.data?.tableId!==id||!Array.isArray(result.data.columns)||!Array.isArray(result.data.rows)||result.data.rows.length>50)throw Error('The source returned an invalid preview.');return clone(result.data);}
  async function materialize(){if(!selected.length)throw Error('Select at least one source table.');const ids=[...selected],current=operation();const result=await database.materialize({...current.request,selection:{tableIds:ids}});if(current.token!==epoch||closed)return null;if(!result.ok)throw Error(result.error?.message||'Could not read the selected tables.');const data=result.data;if(data?.complete!==true||!Array.isArray(data.tables)||data.tables.length!==ids.length||data.tables.some(t=>t.complete!==true||!Array.isArray(t.rows)||!Array.isArray(t.columns))||new Set(data.tables.map(t=>t.id||t.tableId)).size!==ids.length||ids.some(id=>!data.tables.some(t=>(t.id||t.tableId)===id)))throw Error('The source did not return the complete selected data set. No records were replaced.');snapshot=clone(data);return clone(snapshot);}
  async function dispose(){if(closed)return;closed=true;epoch++;const old=request;request=null;if(old)await database.dispose(old).catch(()=>{});}
  return {attach,select,preview,materialize,dispose,invalidate(){epoch++;},get tables(){return clone(tables);},get selectedIds(){return [...selected];},get snapshot(){return clone(snapshot);}};
 }
 return {createSelection,resolveSavedSelection,displayName};
});
