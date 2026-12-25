(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./data-source-engine'),require('./source-types'));else{const api=factory(root.DataSourceEngine,root.SourceTypes);root.SourcePreview=api.create({collectInputs:async(template,context)=>{const result=await root.zebra.prepareSourceInputs({template,context});if(!result.ok)throw Error(result.error);return result.inputs;},onReady:()=>{root.document.dispatchEvent(new root.Event('source-inputs-ready'));}});}})(typeof globalThis!=='undefined'?globalThis:this,function(Engine,Types){
  'use strict';
  const needsPrepared=template=>(template.elements||[]).some(e=>e.gs1||e.dataSourceRefs&&(e.source_picture||e.barcode_spec||['qrcode','datamatrix'].includes(e.type)))||Object.values(template.sourceDefinitions||{}).some(s=>['file','vbscript','pct'].includes(s.kind)||s.kind==='library'&&s.config?.libraryFile||(s.transforms||[]).some(t=>t.enabled!==false&&['compression','vbscript','serialization'].includes(t.kind)));
  // The original export node kept beside a source (and beside its transforms) is provenance. It is large and never
  // changes how the source resolves, so it is left out of the cache key instead of being serialized on every redraw.
  const withoutNative=value=>{if(!value||typeof value!=='object')return value;const {native,...kept}=value;return kept;};
  const behaviorOf=definitions=>{const result={};for(const id of Object.keys(definitions||{})){const kept=withoutNative(definitions[id]);if(Array.isArray(kept.transforms))kept.transforms=kept.transforms.map(withoutNative);result[id]=kept;}return result;};
  function create({collectInputs,onReady=()=>{}}){
    const cache=new Map();let epoch=0,round=0;
    function resolve(template,input={},context={}){
      if(template.dataSourceSchemaVersion!==1||!needsPrepared(template))return Engine.resolve(template,input,context);
      const list=template.database_connections||[template.database_connection].filter(Boolean),at=Number(context.recordIndex||0),database=list.map(connection=>({id:connection.id,fields:connection.fields,row:connection.rows?.[at],...(connection.stored?{asShown:connection.asShown,stored:Object.keys(connection.stored).map(column=>[column,Types.storedCell(connection,column,at)])}:{})}));
      const key=(globalThis.DatabaseImport?.connections?.storage?.text||JSON.stringify)([behaviorOf(template.sourceDefinitions),template.sourceLibraries,database,(template.elements||[]).map(e=>[e.id,e.type,e.dataSourceRefs,e.text,e.source_picture,e.barcode_spec,e.gs1,e.font_family,e.data_prefix,e.data_suffix,e.data_transform,e.enabled,e.print_when]),input,context]);
      let entry=cache.get(key);
      if(!entry){
        entry={inputs:null};cache.set(key,entry);const generation=epoch;
        const snapshot=(globalThis.DatabaseImport?.connections?.storage?.clone||structuredClone)(template);
        entry.promise=Promise.resolve().then(()=>collectInputs(snapshot,{...context,mode:'preview',now:context.now??Date.now(),inputs:input})).then(inputs=>{
          if(generation!==epoch)return;entry.inputs=inputs;round++;onReady(snapshot);
        },error=>{
          if(generation!==epoch)return;entry.inputs={sourceErrors:Object.fromEntries(Object.keys(template.sourceDefinitions||{}).map(id=>[id,error.message]))};round++;onReady(snapshot);
        });
        // Every finished entry draws the label again, and a drawing asks for all pages. What the last two drawings used stays, or a label
        // with many pages would forget and prepare them without end.
        for(const [old,item] of cache){if(cache.size<=8)break;if(item.round<round-1)cache.delete(old);}
      }
      entry.round=round;
      const result=Engine.resolve(template,input,{...context,mode:'preview',now:context.now??Date.now(),...entry.inputs});
      if(entry.inputs===null)result['$qlabel.previewPending']=true;
      return result;
    }
    return {resolve,invalidate(){epoch++;cache.clear();}};
  }
  return {create,needsPrepared};
});
