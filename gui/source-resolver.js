(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./source-model'),require('./source-types'),require('./source-transforms'));else root.SourceResolver=factory(root.SourceModel,root.SourceTypes,root.SourceTransforms);})(typeof globalThis!=='undefined'?globalThis:this,function(Model,Types,Transforms){
  'use strict';
  const own=(object,key)=>Object.prototype.hasOwnProperty.call(object,key);
  // {{object.2}} stands for the value of the third object of the page (an item of Object Values dropped on another object).
  // Its source holds the id of that object (see bindObjectTokens in source-model.js); the place counts only for a token without one.
  const objectOfToken=Model.objectAt;
  const dataProblem=(element,text)=>(typeof require==='function'?require('./object-data'):globalThis.ObjectData).dataProblem(element,text);
  // One form of a cell (see cellForm in source-types.js), beside its text in a list of records or in the input.
  const cell=(form,text,holder,column,index)=>Types.cellForm(form,text,Types.storedCell(holder,column,index),holder?.asShown===true);
  function inputValue(document,inputs,name,form){
    const stored=own(inputs[Types.storedKey]||{},name)?inputs[Types.storedKey][name]:undefined;
    return Types.cellForm(form,inputs[name],typeof stored==='string'?stored:undefined,document.data_sources?.[name]?.asShown===true);
  }
  // Without a second form in the record or the label every value has one form and is evaluated once.
  const hasForms=(document,inputs)=>[inputs?.[Types.storedKey],...(document.database_connections||[]),document.database_connection,...Object.values(document.data_sources||{}),...Object.values(document.sourceDefinitions||{}).map(definition=>definition?.config?.source)].some((holder,index)=>index?holder?.stored:holder);
  const calculated=['number','currency','percentage','fraction','date','time'];
  function evaluateDocument(document,context={}){
    const objects=Object.create(null),resolvedDefinitions=Object.create(null),diagnostics=[],definitions=document.sourceDefinitions||{},all=Model.elements(document),byId=new Map(all.map(e=>[e.id,e])),names=new Map(Object.values(definitions).filter(s=>s.name).map(s=>[s.name,s.id])),cache=new Map(),stack=[];
    const input={...(document.values||{}),...(context.inputs||{})},twoForms=hasForms(document,context.inputs),now=new Date(context.now??Date.now());
    // Use exactly the same record when preparing bitmaps and resolving visible text.
    // Jobs and history supply explicit inputs, which still take precedence.
    for(const [name,source] of Object.entries(document.data_sources||{})){
      if(own(context.inputs||{},name))continue;
      if(source?.type==='database-missing'){delete input[name];continue;}
      if(source?.type!=='table')continue;
      const index=source.row==='auto'?Number(context.legacyRecordIndex??context.recordIndex??context.index??0):Number(source.row||0);
      input[name]=source.rows?.[index]?.[source.column]??'';
    }
    function fail(code,message,details={}){throw Object.assign(new Error(message),{code,path:[...stack],...details});}
    // The forms of a value: read(form) gives one of them as text. A rule compares three of them.
    const suffix=form=>twoForms?':'+form:'',cellOf=read=>({text:String(read('text')??''),was:String(read('was')??''),also:String(read('also')??'')});
    const given=(name,form)=>{
      if(!twoForms)return input[name];
      if(own(context.inputs||{},name))return inputValue(document,context.inputs,name,form);
      const source=document.data_sources?.[name];
      if(source?.type!=='table')return input[name];
      const index=source.row==='auto'?Number(context.legacyRecordIndex??context.recordIndex??context.index??0):Number(source.row||0);
      return cell(form,input[name],source,source.column,index);
    };
    function databaseValue(name,connectionId,form){
      if(document.data_sources?.[name]?.type==='database-missing')return {found:false};
      const list=document.database_connections||[],connection=connectionId?list.find(c=>c.id===connectionId):list.find(c=>own(c.fields||{},name))||document.database_connection;
      const column=connection?.fields?.[name]??name,index=Number(context.recordIndex??context.index??0),row=connection?.rows?.[index];
      return row&&own(row,column)?{found:true,value:twoForms?cell(form,row[column],connection,column,index):row[column]}:{found:false};
    }
    function visit(key,fn){if(cache.has(key))return cache.get(key);if(stack.includes(key))fail('cycle','Circular data source: '+[...stack,key].join(' → '),{path:[...stack,key]});stack.push(key);try{const value=fn();cache.set(key,value);return value;}finally{stack.pop();}}
    function field(name,form){if(names.has(name))return source(names.get(name),{},form).text;return own(input,name)?given(name,form):'';}
    function conditionField(name,form){if(names.has(name))return source(names.get(name),{},form).text;if(own(input,name))return given(name,form);fail('missing-condition-source','Native condition source is unavailable: '+name);}
    function offsetValue(mode,name){
      if(mode==='named'&&names.has(name))return source(names.get(name),{},'value').value;
      if(mode==='pct'&&own(context.pctFields||{},name))return context.pctFields[name];
      if(mode==='database'){
        if(own(input,name))return given(name,'value');const result=databaseValue(name,undefined,'value');if(result.found)return result.value;
      }
      fail('missing-offset','Offset '+mode+' value is unavailable: '+name);
    }
    const fill=(value,form)=>String(value??'').replace(/\{\{\s*([\w.\-]+)\s*\}\}/g,(_,name)=>String(field(name,form)??''));
    function format(pattern){if(!Number.isFinite(now.getTime()))fail('invalid-clock','Invalid clock value');return String(pattern).replace(/YYYY|MM|DD|HH|mm|ss/g,t=>({YYYY:now.getFullYear(),MM:String(now.getMonth()+1).padStart(2,'0'),DD:String(now.getDate()).padStart(2,'0'),HH:String(now.getHours()).padStart(2,'0'),mm:String(now.getMinutes()).padStart(2,'0'),ss:String(now.getSeconds()).padStart(2,'0')}[t]));}
    function legacy(config,name,form){
      let value;
      switch(config.type){
        case 'constant':case 'expression':value=fill(config.value,form);break;
        case 'entry':value=given(name,form)??config.value??'';break;
        case 'date':value=format(config.format||'YYYY-MM-DD');break;
        case 'time':value=format(config.format||'HH:mm:ss');break;
        case 'serial':value=String(Number(config.start??1)+Number(config.step??1)*Number(context.index||0)).padStart(Number(config.digits||0),'0');break;
        case 'global':value=context.globals?.[config.key||name]??config.value??'';break;
        case 'object':{const target=config.objectId?byId.get(config.objectId):document.elements?.[Number(config.index)];if(!target)fail('missing-object','Missing legacy object '+config.index);value=object(target.id,form).text;break;}
        case 'table':{const rows=config.rows||[],index=config.row==='auto'?Number(context.legacyRecordIndex??context.recordIndex??context.index??0):Number(config.row||0);if(rows.length&&(index<0||index>=rows.length))fail('record-bounds','Record is outside the imported table');value=rows[index]?.[config.column]??'';if(twoForms)value=cell(form,value,config,config.column,index);break;}
        case 'job':{const jobApi=(typeof require==='function'?require('./print-job-fields'):globalThis.PrintJobFields);const values=jobApi.buildPrintJobValues(context,document);const resolved=jobApi.lookupJobValue(values,config.key);if(resolved===undefined)fail('missing-job-field','Unknown print job field: '+config.key);value=jobApi.resolveJobKey(config.key)==='printJobStartTime'?jobApi.startTimeText(resolved):resolved;break;}
        default:fail('unsupported-source','Unsupported legacy source type: '+config.type);
      }
      return transformLegacy(value,config.transform,config.prefix,config.suffix);
    }
    function transformLegacy(value,mode,prefix,suffix){let text=String(value??'');if(mode==='upper')text=text.toUpperCase();if(mode==='lower')text=text.toLowerCase();if(mode==='trim')text=text.trim();return String(prefix||'')+text+String(suffix||'');}
    // A number, a date or a time has one result, read from the form for calculating. A text runs through its steps once for each form that is asked for.
    function source(id,sourceContext={},form='text'){
      if(calculated.includes(definitions[id]?.dataType?.kind))form='value';
      return visit('source:'+id+':'+(sourceContext.objectId||'')+suffix(form),()=>{
        let result,failure;try{result=steps(id,sourceContext,form);}catch(error){failure=error;}
        // Steps that refuse the seen text (invalid characters, too long) take the value that version 0.2046 printed.
        if(twoForms&&!['was','value'].includes(form)&&(failure||result.validationMessages))try{const was=source(id,sourceContext,'was');if(!was.validationMessages)return was;}catch(_){}
        if(failure)throw failure;return result;
      });
    }
    // The value of a source after its first steps, or after all of them.
    function steps(id,sourceContext,form,count){
      if(!own(definitions,id))fail('missing-source','Missing source: '+id,{definitionId:id});
      const definition=definitions[id],config=definition.config||{};let value;
      try{
        if(context.sourceErrors?.[id])fail('adapter-error',context.sourceErrors[id]);
        switch(definition.kind){
          case 'embedded':value=config.value??'';break;
          case 'input':{const target=objectOfToken(document,config.key);value=target?object(target.id,form).text:own(input,config.key)?given(config.key,form):'';break;}
          // A record and the typed data hold the value under the name of the field, also when the user gave the source another name.
          case 'legacy':{const current=document.data_sources?.[config.legacyName],legacySource=current&&(current.connectionId||current.type==='database-missing')?current:config.source||{};if(legacySource.type==='database-missing')fail('missing-field',legacySource.missingReason?'Data source '+config.legacyName+': '+legacySource.missingReason:'Database connection is unavailable: '+config.legacyName);const valueName=legacySource.type==='entry'&&own(input,config.legacyName)&&(legacySource.connectionId||!own(input,definition.name))?config.legacyName:definition.name;value=legacySource.type==='serial'&&own(context.preparedSources||{},id)?transformLegacy(context.preparedSources[id],legacySource.transform,legacySource.prefix,legacySource.suffix):legacy(legacySource,valueName,form);break;}
          case 'named':value=source(config.definitionId,{},form).text;break;
          case 'object':{if(!byId.has(config.objectId))fail('missing-object',Model.missingObject(document,id),{objectId:config.objectId});const target=object(config.objectId,form);if(config.value&& !['main','human-readable'].includes(config.value))fail('unsupported-object-value','Unsupported object value: '+config.value);value=config.value==='human-readable'?target.hriText??target.text:target.text;break;}
          case 'clock':{
            if(config.printerClock&&context.printerClock!=null)value=context.printerClock;
            else if(config.printerClock&&config.fallback==='omit')return {kind:'text',value:'',text:'',suppressed:true};
            else if(config.printerClock&&config.fallback!=='windows')fail('printer-clock-unavailable','Printer clock is unavailable');
            else value=now.toISOString();break;
          }
          case 'database':{
            if(document.data_sources?.[config.field]?.type==='database-missing')fail('missing-field','Database field is unavailable: '+config.field);
            if(own(input,config.field))value=given(config.field,form)??config.defaultValue??'';
            else if(document.database_connection||document.database_connections?.length){const result=databaseValue(config.field,config.connectionId,form);if(result.found)value=result.value??config.defaultValue??'';else if(context.mode!=='print'&&config.sampleData!=null)value=config.sampleData;else fail('missing-field','Database field is unavailable: '+config.field);}
            else if(context.mode!=='print'&&config.sampleData!=null)value=config.sampleData;
            else fail('missing-field','Database field is unavailable: '+config.field);break;
          }
          case 'global':if(own(context.globals||{},config.key))value=context.globals[config.key];else fail('missing-global','Global field is unavailable: '+config.key);break;
          case 'library':{
            if(config.libraryFile){if(!own(context.preparedSources||{},id))fail('unprepared-source','Phrase library requires prepared input');value=context.preparedSources[id];break;}
            const library=document.sourceLibraries?.[config.library]??context.libraries?.[config.library],phrase=library?.[config.phrase];value=typeof phrase==='string'?phrase:phrase?.[config.language];if(value==null)fail('missing-phrase','Library phrase/language is unavailable');break;
          }
          case 'job':{
            const jobApi=(typeof require==='function'?require('./print-job-fields'):globalThis.PrintJobFields);
            const values=jobApi.buildPrintJobValues({...context,now:now.getTime()},document);
            const resolved=jobApi.lookupJobValue(values,config.key);
            if(resolved===undefined)fail('missing-job-field','Unknown print job field: '+config.key);value=jobApi.resolveJobKey(config.key)==='printJobStartTime'&&(definition.dataType?.kind||'text')==='text'?jobApi.startTimeText(resolved):resolved;break;
          }
          case 'table':{
            // The Type wizard gives a column only: its rows are those of the connected table.
            if(!context.tableRows&&!config.rows){
              const list=[document.database_connection,...(document.database_connections||[])].filter(c=>c?.rows),connection=list.find(c=>own(c.fields||{},config.column)||own(c.rows[0]||{},config.column))||list[0];
              const column=connection?.fields?.[config.column]??config.column,index=config.row==='auto'||config.row==null?Number(context.recordIndex??context.index??0):Number(config.row),row=connection?.rows[index];
              if(!row)fail('record-bounds','Table record is unavailable: '+index);if(!own(row,column))fail('missing-field','Table column is unavailable: '+config.column);
              value=cell(form,row[column],connection,column,index)??'';break;
            }
            const rows=context.tableRows||config.rows||[],index=config.row==='auto'||config.row==null?Number(context.recordIndex??context.index??0):Number(config.row);
            if(!rows[index])fail('record-bounds','Table record is unavailable: '+index);if(!own(rows[index],config.column))fail('missing-field','Table column is unavailable: '+config.column);value=rows[index][config.column]??'';break;
          }
          case 'file':case 'vbscript':case 'pct':{
            if(!own(context.preparedSources||{},id))fail('unprepared-source','Source requires prepared input: '+definition.kind);
            const prepared=context.preparedSources[id];if(prepared?.error)fail('adapter-error',prepared.error);value=prepared;break;
          }
          default:fail('unsupported-source','Source type is not implemented: '+definition.kind);
        }
        const typed=Types.parseAndFormat(value,definition.dataType||{kind:'text'},context);
        const transforms=(definition.transforms||[]).map(transform=>sourceContext.deferSuppression&&transform.kind==='suppression'?{...transform,enabled:false}:transform).slice(0,count);
        const named=sourceContext.objectId?conditionField:field,at=(index,form)=>visit('step:'+index+':'+id+':'+(sourceContext.objectId||'')+suffix(form),()=>steps(id,sourceContext,form,index));
        const forms=twoForms&&{named:name=>cellOf(form=>named(name,form)),source:id=>cellOf(form=>source(id,{},form).text),...(typed.kind==='text'?{own:index=>cellOf(form=>at(index,form).text),value:index=>at(index,'value').value}:{})};
        const prepared={...context.preparedTransforms?.[id],...(['was','value'].includes(form)?context.preparedTransformsWas?.[id]:{})};
        return Transforms.applyTransforms(typed,transforms,{...context,...sourceContext,...(forms?{forms}:{}),getNamedValue:named,getSourceValue:id=>source(id).text,getOffsetValue:offsetValue,typeConfig:definition.dataType,transformInputs:prepared});
      }catch(error){error.definitionId??=id;throw error;}
    }
    // A text object takes the form that is asked for. Another object is asked for its data: the form for barcodes, or the one of context.objectForms when that was refused.
    function object(id,form='text'){
      const element=byId.get(id),shows=!element||Types.showsText(element);
      if(twoForms&&!shows&&['text','code'].includes(form))form=context.objectForms?.[id]||'code';
      return visit('object:'+id+suffix(form),()=>{
        const result=contents(id,element,form);
        if(!twoForms||shows||form!=='code'||!dataProblem(element,result.text))return result;
        try{const was=object(id,'was');if(was.text.trim()&&!dataProblem(element,was.text))return was;}catch(_){}
        return result;
      });
    }
    function contents(id,element,form){
      if(!element)fail('missing-object','Missing object: '+id,{objectId:id});
      let parts=[];
      if(Array.isArray(element.dataSourceRefs)){
        const part=(index,form)=>source(element.dataSourceRefs[index],{objectId:element.id,barcode:element.type!=='text',deferSuppression:true},form),partCell=index=>()=>cellOf(form=>part(index,form).text);
        const unsuppressed=element.dataSourceRefs.map((_,index)=>part(index,form)),forms=index=>twoForms?{forms:{named:name=>cellOf(form=>conditionField(name,form)),source:id=>cellOf(form=>source(id,{},form).text),own:partCell(index),previous:partCell(index-1),next:partCell(index+1)}}:{};
        parts=unsuppressed.map((part,index)=>{
          const definition=definitions[element.dataSourceRefs[index]],value=Transforms.applyTransforms(part,(definition.transforms||[]).filter(transform=>transform.kind==='suppression'),{...context,...forms(index),objectId:element.id,getNamedValue:conditionField,getSourceValue:id=>source(id).text,previousText:unsuppressed[index-1]?.text,nextText:unsuppressed[index+1]?.text});
          const hriVisibility=element.barcode_spec?.hri_visibility??element.hri_visibility??'full';
          return element.type!=='text'&&hriVisibility==='data-source'&&definition.hriVisible===false?{...value,hriText:''}:value;
        });
      }
      const value=Array.isArray(element.dataSourceRefs)?parts.map(part=>part.text).join(''):fill(element.barcode_spec?.text??element.text,form);
      if(element.data_type==='number'&&value!==''&&Types.plainNumber(value)===null&&!storedNumber(id,form))fail('invalid-number','Object data must be numeric',{objectId:id});
      const text=transformLegacy(value,element.data_transform,element.data_prefix,element.data_suffix);
      const result={kind:'text',value:text,text,sourceText:value};
      const validationMessages=parts.flatMap(part=>part.validationMessages||[]);if(validationMessages.length)result.validationMessages=validationMessages;
      if(parts.some(part=>part.bytes)){
        if(element.data_transform&&element.data_transform!=='none')fail('unsupported-binary-transform','Apply binary transforms to the individual data sources',{objectId:id});
        const utf8=value=>Array.from(new TextEncoder().encode(String(value||'')));
        result.bytes=[...utf8(element.data_prefix),...parts.flatMap(part=>part.bytes??utf8(part.text)),...utf8(element.data_suffix)];result.kind='binary';result.value=result.bytes;
      }
      if(element.gs1){const gs1=context.gs1Objects?.[element.id];if(!gs1)fail('unprepared-gs1',context.objectErrors?.[element.id]||'GS1 data requires prepared input',{definitionId:element.dataSourceRefs?.[0]});if(element.data_prefix||element.data_suffix||element.data_transform&&element.data_transform!=='none')fail('invalid-gs1-transform','Apply transforms to individual GS1 sources');Object.assign(result,{text:gs1.data,value:gs1.data,sourceText:gs1.data,hriText:gs1.hri,encodingText:gs1.encodedText,bytes:gs1.bytes});}
      if(context.sourceBitmaps?.[element.id])result.artwork=context.sourceBitmaps[element.id];
      if(context.sourceMatrices?.[element.id])result.matrix=context.sourceMatrices[element.id];
      if(!element.gs1&&parts.some(part=>part.hriText!=null))result.hriText=transformLegacy(parts.map(part=>part.hriText??part.text).join(''),element.data_transform,element.data_prefix,element.data_suffix);
      const draftHri=element.barcode_spec?.draft_hri_template;
      if(typeof draftHri==='string'&&draftHri&&!element.gs1){try{result.hriText=Transforms.characterTemplate(result.hriText??text,draftHri);}catch(_){}}
      return result;
    }
    function storedNumber(id,form){if(!twoForms||form==='value')return false;try{return object(id,'value').sourceText!=='';}catch(_){return false;}}
    // A condition compares the forms of a source, so they go with its text.
    function requested(id){
      const form=context.requestedForm||'text',result=source(id,{},form);if(!twoForms||context.requestedForm)return result;
      const {was,also}=cellOf(form=>source(id,{},form).text);return was===result.text&&also===result.text?result:{...result,forms:{was,also}};
    }
    // The conditions of Print when read their sources from the definitions, so those are here, with nothing but what a rule compares: this is copied for every page.
    // An object that this record does not print is not evaluated: its data may be empty or wrong.
    const hidden=new Set(),conditionProblems=[],ruled=!context.requestedSourceIds&&!context.requestedObjectId&&(document.elements||[]).some(element=>element.print_when||element.preprinted);
    if(ruled){
      const rules=typeof require==='function'?require('./object-property-values'):globalThis.ObjectPropertyValues;
      for(const id of rules.conditionSources(document,context.enabledIndices))if(own(definitions,id))try{const {text,forms}=requested(id);resolvedDefinitions[id]={text,...(forms?{forms}:{})};}catch(error){conditionProblems.push({code:'print-when-source',message:'Named source for Print when cannot be read: '+(definitions[id].name||id)+'. '+error.message,definitionId:id,path:error.path||[],severity:'error'});}
      if(context.mode==='print')for(const element of document.elements)try{if(!rules.shouldPrintObject(element,{mode:'print',sourceResults:{definitions:resolvedDefinitions}}))hidden.add(element);}catch(_){}
    }
    if(context.requestedSourceIds)for(const id of context.requestedSourceIds){try{resolvedDefinitions[id]=requested(id);}catch(error){diagnostics.push({code:error.code||'evaluation-error',message:error.message,definitionId:error.definitionId||id,path:error.path||[],severity:'error'});}}
    else for(const element of context.includeInactive?all:document.elements||[]){if(element.enabled===false||hidden.has(element)||!element.dataSourceRefs&&element.text===undefined&&!element.barcode_spec||context.requestedObjectId&&context.requestedObjectId!==element.id)continue;try{
      const value=object(element.id);
      // A barcode or a picture that cannot be drawn: the other objects with the same data source keep its value.
      if(context.objectErrors?.[element.id])fail('adapter-error',context.objectErrors[element.id],{definitionId:element.dataSourceRefs?.[0],path:['object:'+element.id]});
      objects[element.id]=value;
    }catch(error){diagnostics.push({code:error.code||'evaluation-error',message:error.message,definitionId:error.definitionId,objectId:element.id,path:error.path||[],severity:'error'});}}
    diagnostics.push(...conditionProblems);
    const namedValues=Object.create(null);
    if(!context.requestedSourceIds)for(const [name,id] of names){try{namedValues[name]=source(id).text;}catch(_){} }
    return {objects,definitions:resolvedDefinitions,namedValues,diagnostics};
  }
  return {evaluateDocument,objectOfToken,tokenObjects:Model.tokenObjects,elements:Model.elements,inputValue,cell,hasForms};
});
