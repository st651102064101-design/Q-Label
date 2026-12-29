(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./source-resolver'),require('./source-types'));else root.DataSourceEngine=factory(root.SourceResolver,root.SourceTypes);})(typeof globalThis!=='undefined'?globalThis:this,function(SourceResolver,Types){
  'use strict';
  // A barcode from "Choose a barcode" is a picture that keeps its data in barcode_spec.
  const textOf=element=>element?.barcode_spec?.text??element?.text;
  // An older source of the kind object has only a place on the page.
  const objectOf=(template,source)=>source.objectId?SourceResolver.elements(template).find(element=>element.id===source.objectId):template.elements?.[Number(source.index)];
  function resolve(template,input={},context={}){
    const data={...(template.values||{}),...input},sources=template.data_sources||{},visiting=new Set(),done=new Map(),twoForms=!!SourceResolver?.hasForms(template,input),known={...data},now=new Date(context.now||Date.now());
    const format=pattern=>String(pattern).replace(/YYYY|MM|DD|HH|mm|ss/g,t=>({YYYY:now.getFullYear(),MM:String(now.getMonth()+1).padStart(2,'0'),DD:String(now.getDate()).padStart(2,'0'),HH:String(now.getHours()).padStart(2,'0'),mm:String(now.getMinutes()).padStart(2,'0'),ss:String(now.getSeconds()).padStart(2,'0')}[t]));
    const fill=(text,form)=>String(text??'').replace(/\{\{\s*([\w.\-]+)\s*\}\}/g,(_,name)=>String(field(name,form)??''));
    // form: one of the two forms of an Excel cell (see cellForm in source-types.js). The data holds what is seen.
    // The text of an object. Its {{object.2}} stands for the object that its source holds, not for the one that is in that place now.
    const objects=new Map(),reading=new Set();
    function objectText(element,form){
      const bound=SourceResolver?.tokenObjects(template,element)||[];
      return String(textOf(element)||'').replace(/\{\{\s*([\w.\-]+)\s*\}\}/g,(_,name)=>{
        const at=bound.findIndex(token=>token.key===name);if(at<0)return String(field(name,form)??'');
        const [{id}]=bound.splice(at,1),key=form+':'+id;
        if(!objects.has(key)){if(reading.has(key))throw Error('Circular data source: '+name);reading.add(key);objects.set(key,objectText(SourceResolver.elements(template).find(item=>item.id===id),form));reading.delete(key);}
        if(form==='text')data[name]=objects.get(key);return objects.get(key);
      });
    }
    const given=(name,form)=>form!=='text'&&Object.hasOwn(input,name)?SourceResolver.inputValue(template,input,name,form):known[name];
    function field(name,form='text'){
      const key=form+':'+name;if(done.has(key))return done.get(key);if(visiting.has(key))throw Error('Circular data source: '+name);visiting.add(key);
      let source=sources[name],value=given(name,form)??'';
      if(!source&&/^object\.\d+$/.test(name))source={type:'object',index:Number(name.split('.')[1])};
      if(source){switch(source.type){
        case 'database-missing':throw Error('Data source '+name+': '+(source.missingReason||'database connection is unavailable or deleted.'));
        case 'date':{
          const pattern=source.format||'YYYY-MM-DD';
          if(typeof window!=='undefined'&&window.SourceTypes){value=window.SourceTypes.parseAndFormat(now,{kind:'date',pattern,locale:source.locale||'en-US',timeZone:source.timeZone==='UTC'?'UTC':undefined},{locale:source.locale,timeZone:source.timeZone==='UTC'?'UTC':undefined}).text;}
          else value=format(pattern);break;
        }
        case 'time':{
          const pattern=source.format||'HH:mm:ss';
          if(typeof window!=='undefined'&&window.SourceTypes){value=window.SourceTypes.parseAndFormat(now,{kind:'time',pattern,locale:source.locale||'en-US',timeZone:source.timeZone==='UTC'?'UTC':undefined},{locale:source.locale,timeZone:source.timeZone==='UTC'?'UTC':undefined}).text;}
          else value=format(pattern);break;
        }
        case 'serial':value=String(Number(source.start??1)+Number(source.step??1)*Number(context.serialIndex??context.index??0)).padStart(Number(source.digits||0),'0');break;
        case 'table':{const rows=source.rows||[],row=source.row==='auto'?Number(context.legacyRecordIndex??context.recordIndex??context.index??0):Number(source.row||0);value=rows[row]?.[source.column]??'';if(form!=='text')value=SourceResolver.cell(form,value,source,source.column,row);if(rows.length&&row>=rows.length)throw Error('Data source '+name+': record '+(row+1)+' is outside the imported table.');break;}
        case 'object':value=objectText(objectOf(template,source),form);break;
        case 'global':value=context.globals?.[source.key||name]??source.value??'';break;
        case 'job':{const jobApi=(typeof require==='function'?require('./print-job-fields'):globalThis.PrintJobFields);const values=jobApi.buildPrintJobValues(context,template);value=jobApi.lookupJobValue(values,source.key)??'';if(jobApi.resolveJobKey(source.key)==='printJobStartTime')value=jobApi.startTimeText(value);break;}
        case 'entry':value=(Object.hasOwn(input,name)?given(name,form):undefined)??template.values?.[name]??source.value??'';break;
        default:value=fill(source.value??'',form);
      }
      const transform=source.transform||'none';if(transform==='upper')value=String(value).toUpperCase();if(transform==='lower')value=String(value).toLowerCase();if(transform==='trim')value=String(value).trim();value=String(source.prefix||'')+value+String(source.suffix||'');}
      visiting.delete(key);done.set(key,value);if(form==='text')data[name]=value;return value;
    }
    // The design view draws every object that has its value: one field that was deleted must not take the values of the others away. Everything else, a print first of all, is refused.
    const separate=context.design&&context.mode!=='print'&&template.dataSourceSchemaVersion===1,failed=[];let unseen;
    const each=(read,element)=>{try{read();}catch(error){if(!separate)throw error;visiting.clear();reading.clear();if(element&&element.enabled!==false)failed.push({objectId:element.id,message:error.message});else unseen??=error.message;}};
    for(const name of Object.keys(sources))if(sources[name]?.type!=='database-missing')each(()=>field(name));
    for(const element of template.elements||[])each(()=>{objectText(element,'text');for(const row of element.table_model?.values||[])for(const cell of row||[])for(const match of String(cell||'').matchAll(/\{\{\s*([\w.\-]+)\s*\}\}/g))field(match[1]);},element);
    if(twoForms){
      // The evaluator below gets the texts of the fields, so it needs their second forms too.
      const stored={};for(const name of [...done.keys()].map(key=>key.slice('text:'.length)))if(!Object.hasOwn(input,name)){const form=field(name,sources[name]?.asShown===true?'also':'was');if(String(form)!==String(data[name]))stored[name]=String(form);}
      Object.assign(stored,input[Types.storedKey]);if(Object.keys(stored).length)data[Types.storedKey]=stored;
    }
    if(template.dataSourceSchemaVersion===1){
      if(!SourceResolver)throw Error('Object data source evaluator is unavailable');
      const evaluated=SourceResolver.evaluateDocument(template,{...context,inputs:{...data,...input,...(data[Types.storedKey]?{[Types.storedKey]:data[Types.storedKey]}:{})}});
      for(const [name,value] of Object.entries(evaluated.namedValues||{}))Object.defineProperty(data,name,{value,enumerable:true,writable:true,configurable:true});
      for(const {objectId,message} of failed)if(!evaluated.objects[objectId]&&!evaluated.diagnostics.some(d=>d.objectId===objectId))evaluated.diagnostics.push({code:'missing-field',message,objectId,path:[],severity:'error'});
      data['$qlabel.sources']=evaluated;
      // What no object shows is said in the status line, because printing refuses it too.
      if(unseen&&!evaluated.diagnostics.length)data['$qlabel.failure']=unseen;
      if(context.mode==='print'&&evaluated.diagnostics.some(d=>d.severity==='error'))throw Error(evaluated.diagnostics.map(d=>d.message).join('\n'));
    }
    // In a label of the old format a barcode, the check for numbers and a barcode that refuses its data read these instead of the text (see object-data.js).
    else if(twoForms){
      const forms={},names=Object.keys(data).filter(name=>!name.startsWith('$qlabel.'));
      for(const form of ['code','value','was'])for(const name of names){const value=String(field(name,form)??'');if(value!==String(data[name]??''))(forms[form]||={})[name]=value;}
      if(Object.keys(forms).length)data['$qlabel.forms']=forms;
    }
    return data;
  }
  function usesDatabaseRecords(template){
    const fields=Object.assign({},...(template.database_connections||[]).map(c=>c.fields||{}),template.database_connection?.fields||{}),sources=template.data_sources||{},seen=new Set();
    if(template.dataSourceSchemaVersion===1){const definitions=template.sourceDefinitions||{},visited=new Set();const uses=id=>{if(visited.has(id))return false;visited.add(id);const source=definitions[id];for(const transform of source?.transforms||[]){if(transform.enabled===false||transform.kind!=='offset')continue;if(transform.offsetSource==='database')return true;if(transform.offsetSource==='named'){const named=Object.values(definitions).find(item=>item.name===transform.source);if(named&&uses(named.id))return true;}}if(source?.kind==='database')return true;if(source?.kind==='file'){if(source.config?.pathMode==='database')return true;if(source.config?.pathMode==='named'){const named=Object.values(definitions).find(item=>item.name===source.config.pathSource);return named?uses(named.id):false;}for(const match of String(source.config?.path||'').matchAll(/\{\{\s*([\w.\-]+)\s*\}\}/g)){const named=Object.values(definitions).find(item=>item.name===match[1]);if(named&&uses(named.id))return true;}}if(source?.kind==='legacy'&&source.config?.source?.type==='table'&&source.config.source.row==='auto')return true;if(source?.kind==='named')return uses(source.config?.definitionId);if(source?.kind==='object')return(template.elements||[]).find(e=>e.id===source.config?.objectId)?.dataSourceRefs?.some(uses)||false;return false;};if((template.elements||[]).some(e=>e.enabled!==false&&e.dataSourceRefs?.some(uses)))return true;}
    const scan=text=>[...String(text??'').matchAll(/\{\{\s*([\w.\-]+)\s*\}\}/g)].some(match=>field(match[1]));
    const scanObject=element=>{const bound=SourceResolver?.tokenObjects(template,element)||[];return [...String(textOf(element)??'').matchAll(/\{\{\s*([\w.\-]+)\s*\}\}/g)].some(match=>{
      const at=bound.findIndex(token=>token.key===match[1]);if(at<0)return field(match[1]);
      const [{id}]=bound.splice(at,1);if(seen.has('#'+id))return false;seen.add('#'+id);return scanObject(SourceResolver.elements(template).find(item=>item.id===id));
    });};
    function field(name){
      if(seen.has(name))return false;seen.add(name);
      const source=sources[name];
      if(Object.hasOwn(fields,name)&&(!source||source.type==='table'&&source.row==='auto'))return true;
      if(source?.type==='object'||/^object\.\d+$/.test(name))return scanObject(objectOf(template,{index:name.split('.')[1],...source}));
      return source&&['constant','expression'].includes(source.type)?scan(source.value):false;
    }
    return (template.elements||[]).some(element=>element.enabled!==false&&(scanObject(element)||(element.table_model?.values||[]).some(row=>(row||[]).some(scan))));
  }
  function usesLiveTime(template){
    if(!template)return false;
    const sources=template.data_sources||{},definitions=template.sourceDefinitions||{};
    const liveDefinition=definition=>definition&&(definition.kind==='clock'||definition.dataType?.kind==='time'||definition.dataType?.kind==='date'||(definition.kind==='legacy'&&['time','date'].includes(definition.config?.source?.type)));
    if(Object.values(sources).some(source=>source?.type==='time'||source?.type==='date'))return true;
    if(Object.values(definitions).some(liveDefinition))return true;
    for(const element of template.elements||[]){
      if(element.enabled===false)continue;
      if(Array.isArray(element.dataSourceRefs)&&element.dataSourceRefs.some(id=>liveDefinition(definitions[id])))return true;
      for(const match of String(element.text||element.barcode_spec?.text||'').matchAll(/\{\{\s*([\w.\-]+)\s*\}\}/g)){
        const type=sources[match[1]]?.type;if(type==='time'||type==='date')return true;
      }
    }
    return false;
  }
  function elementUsesLiveTime(template,element){
    if(!template||!element||element.enabled===false)return false;
    const sources=template.data_sources||{},definitions=template.sourceDefinitions||{};
    const liveDefinition=definition=>definition&&(definition.kind==='clock'||definition.dataType?.kind==='time'||definition.dataType?.kind==='date'||(definition.kind==='legacy'&&['time','date'].includes(definition.config?.source?.type)));
    if(Array.isArray(element.dataSourceRefs)&&element.dataSourceRefs.some(id=>liveDefinition(definitions[id])))return true;
    for(const match of String(element.text||element.barcode_spec?.text||'').matchAll(/\{\{\s*([\w.\-]+)\s*\}\}/g)){
      const type=sources[match[1]]?.type;if(type==='time'||type==='date')return true;
    }
    return false;
  }
  function hasSerialization(template){
    const definitions=template.sourceDefinitions||{},seen=new Set(),seenFields=new Set();
    const scan=text=>[...String(text??'').matchAll(/\{\{\s*([\w.\-]+)\s*\}\}/g)].some(m=>field(m[1]));
    function field(name){if(seenFields.has(name))return false;seenFields.add(name);const s=template.data_sources?.[name];return s?.type==='serial'||!!s&&scan(s.value);}
    function visit(id){if(seen.has(id))return false;seen.add(id);const s=definitions[id];if(!s)return false;if((s.transforms||[]).some(t=>t.kind==='serialization'&&t.enabled!==false))return true;if(s.kind==='legacy')return s.config?.source?.type==='serial'||scan(s.config?.source?.value);if(s.kind==='named')return visit(s.config?.definitionId);if(s.kind==='object')return(template.elements||[]).find(e=>e.id===s.config?.objectId)?.dataSourceRefs?.some(visit)||false;return false;}
    return(template.elements||[]).some(e=>e.enabled!==false&&(Array.isArray(e.dataSourceRefs)?e.dataSourceRefs.some(visit):scan(e.barcode_spec?.text??e.text)));
  }
  return {resolve,mergeValues:Types.mergeValues,usesDatabaseRecords,hasSerialization,usesLiveTime,elementUsesLiveTime};
});
