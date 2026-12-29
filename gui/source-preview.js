(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./data-source-engine'),require('./source-types'));else{const api=factory(root.DataSourceEngine,root.SourceTypes);root.SourcePreview=api.create({collectInputs:async(template,context)=>{const result=await root.zebra.prepareSourceInputs({template,context});if(!result.ok)throw Error(result.error);return result.inputs;},onReady:()=>{root.document.dispatchEvent(new root.Event('source-inputs-ready'));}});}})(typeof globalThis!=='undefined'?globalThis:this,function(Engine,Types){
  'use strict';
  const needsPrepared=template=>(template.elements||[]).some(e=>e.gs1||e.dataSourceRefs&&(e.source_picture||e.barcode_spec||['qrcode','datamatrix'].includes(e.type)))||Object.values(template.sourceDefinitions||{}).some(s=>['file','vbscript','pct','job'].includes(s.kind)||s.kind==='legacy'&&(template.data_sources?.[s.config?.legacyName]||s.config?.source)?.type==='job'||s.kind==='library'&&s.config?.libraryFile||(s.transforms||[]).some(t=>t.enabled!==false&&['compression','vbscript','serialization'].includes(t.kind)));
  // The original export node kept beside a source (and beside its transforms) is provenance. It is large and never
  // changes how the source resolves, so it is left out of the cache key instead of being serialized on every redraw.
  const withoutNative=value=>{if(!value||typeof value!=='object')return value;const {native,...kept}=value;return kept;};
  const behaviorOf=definitions=>{const result={};for(const id of Object.keys(definitions||{})){const kept=withoutNative(definitions[id]);if(Array.isArray(kept.transforms))kept.transforms=kept.transforms.map(withoutNative);result[id]=kept;}return result;};
  const errorsOf=entry=>{const errors=[...Object.entries(entry.inputs?.sourceErrors||{}),...Object.entries(entry.inputs?.objectErrors||{})];return errors.length?JSON.stringify(errors):'';};
  const hasScript=template=>Object.values(template.sourceDefinitions||{}).some(source=>source.kind==='vbscript'||(source.transforms||[]).some(step=>step.enabled!==false&&step.kind==='vbscript'));
  const fileFailed=(template,inputs)=>Object.keys(inputs.sourceErrors||{}).some(id=>['file','library'].includes(template.sourceDefinitions?.[id]?.kind));
  function create({collectInputs,onReady=()=>{}}){
    const cache=new Map();let epoch=0,round=0;
    function resolve(template,input={},context={}){
      if(template.dataSourceSchemaVersion!==1||!needsPrepared(template))return Engine.resolve(template,input,context);
      const list=template.database_connections||[template.database_connection].filter(Boolean),at=Number(context.recordIndex||0),database=list.map(connection=>({id:connection.id,fields:connection.fields,row:connection.rows?.[at],...(connection.stored?{asShown:connection.asShown,stored:Object.keys(connection.stored).map(column=>[column,Types.storedCell(connection,column,at)])}:{})}));
      const key=(globalThis.DatabaseImport?.connections?.storage?.text||JSON.stringify)([behaviorOf(template.sourceDefinitions),template.sourceLibraries,database,(template.elements||[]).map(e=>[e.id,e.type,e.dataSourceRefs,e.text,e.source_picture,e.barcode_spec,e.gs1,e.font_family,e.data_prefix,e.data_suffix,e.data_transform,e.enabled,e.print_when]),input,context]);
      let entry=cache.get(key);
      if(!entry){
        entry={inputs:null};cache.set(key,entry);const generation=epoch,made=entry;
        const snapshot=(globalThis.DatabaseImport?.connections?.storage?.clone||structuredClone)(template);
        const read=async()=>{
          let inputs;try{inputs=await collectInputs(snapshot,{...context,mode:'preview',now:context.now??Date.now(),inputs:input});}
          catch(error){inputs={sourceErrors:Object.fromEntries(Object.keys(snapshot.sourceDefinitions||{}).map(id=>[id,error.message]))};}
          if(generation!==epoch)return;
          const before=errorsOf(made),same=made.inputs&&before===errorsOf({inputs});made.again=errorsOf({inputs})&&read;made.wait=made.again&&hasScript(snapshot)&&(fileFailed(snapshot,inputs)?'asked':'change');
          if(same)return;made.inputs=inputs;round++;onReady(snapshot);
        };
        entry.promise=Promise.resolve().then(read);
        // Every finished entry draws the label again, and a drawing asks for all pages. What the last two drawings used stays, or a label
        // with many pages would forget and prepare them without end.
        for(const [old,item] of cache){if(cache.size<=8)break;if(item.round<round-1)cache.delete(old);}
      }
      entry.round=round;
      const result=Engine.resolve(template,input,{...context,mode:'preview',now:context.now??Date.now(),...entry.inputs});
      if(entry.inputs===null)result['$qlabel.previewPending']=true;
      return result;
    }
    // What the label shows now and could not be read is read once more, because the user may have put the file back. The label stays as it is until the answer is another one.
    // A script can do more than give a value, so a label that has one is not read again without need: only when Properties asks (asked), and only for a file.
    const retry=asked=>Promise.all([...cache.values()].filter(entry=>entry.again&&entry.round>=round-1&&(!entry.wait||asked&&entry.wait==='asked')).map(entry=>{const again=entry.again;entry.again=null;return again();}));
    return {resolve,retry,invalidate(){epoch++;cache.clear();}};
  }
  return {create,needsPrepared};
});
