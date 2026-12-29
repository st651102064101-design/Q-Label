(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.SourceModel=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const clone=value=>globalThis.DatabaseImport?.connections?.storage?globalThis.DatabaseImport.connections.storage.clone(value):structuredClone(value);
  const own=(object,key)=>Object.prototype.hasOwnProperty.call(object,key);
  const defaultId=()=>globalThis.crypto.randomUUID();
  function uniqueSourceName(definitions,requested,exceptId){
    const base=String(requested??'').trim();if(!base)return '';
    const taken=new Set(Object.entries(definitions||{}).filter(([id])=>id!==exceptId).map(([,source])=>source.name).filter(Boolean));
    if(!taken.has(base))return base;
    for(let index=1;;index++){const name=`${base} (${index})`;if(!taken.has(name))return name;}
  }
  function isBarcode(element){return !!element.barcode_spec||['barcode128','code39','code93','ean13','qrcode','datamatrix'].includes(element.type);}
  function assignPendingSourceName(document,element){
    // Source names are supplied by the user; old saved names remain intact.
    delete element.pendingSourceName;
    for(const id of element.dataSourceRefs||[]){const source=document.sourceDefinitions?.[id];if(source&&source.name==null)source.name='';}
  }
  // Active elements are authoritative; stored active-page/side copies are caches.
  function containers(document){
    const result=[],add=page=>{
      result.push(page);
      for(const [side,design] of Object.entries(page.designs||{}))if(side!==(page.design_active||'front'))result.push(design);
    };
    add(document);
    for(const [index,page] of (document.template_pages||[]).entries())if(index!==Number(document.template_page_active||0))add(page.design||{});
    for(const page of document.pages||[])add(page);
    return result;
  }
  function elements(document){return containers(document).flatMap(page=>page.elements||[]);}
  function syncCaches(document){
    function sync(page){const active=page.design_active||'front';if(page.designs?.[active])page.designs[active].elements=clone(page.elements||[]);}
    sync(document);
    for(const page of document.template_pages||[])sync(page.design||{});
    const active=document.template_pages?.[Number(document.template_page_active||0)];
    if(active){active.design||={};for(const key of ['elements','designs','design_active','design_side'])if(document[key]!==undefined)active.design[key]=clone(document[key]);}
    return document;
  }
  function validate(document){
    const definitions=document.sourceDefinitions||{},names=new Set(),objects=new Set();
    for(const [id,source] of Object.entries(definitions)){
      if(source.id!==id)throw Error('Source definition ID does not match registry key: '+id);
      if(source.name){if(names.has(source.name))throw Error('Duplicate source name: '+source.name);names.add(source.name);}
    }
    for(const element of elements(document)){
      if(!element.id||objects.has(element.id))throw Error('Missing or duplicate object ID: '+element.id);objects.add(element.id);
      if(element.dataSourceRefs!==undefined&&!Array.isArray(element.dataSourceRefs))throw Error('Invalid source list: '+element.id);
      for(const id of element.dataSourceRefs||[])if(!own(definitions,id))throw Error('Missing source '+id+' in object '+element.id);
    }
    return document;
  }
  function stabilizeLegacyObjectReferences(document){
    const definitions=document.sourceDefinitions||{};
    for(const source of Object.values(definitions)){
      if(source.kind!=='legacy'||source.config?.source?.type!=='object')continue;
      const config=source.config.source,legacy=document.data_sources?.[source.config.legacyName];
      const targetId=config.objectId??legacy?.objectId??document.elements?.[Number(config.index)]?.id;
      if(targetId){source.config.source={...config,objectId:targetId};if(legacy)document.data_sources[source.config.legacyName]={...legacy,objectId:targetId};}
    }
    return document;
  }
  // {{object.2}} names the third object of the page. That place changes when objects are deleted or moved, so the source of the token keeps the id of its object.
  const objectAt=(page,name)=>{const at=/^object\.(\d+)$/.exec(name||'');return at?page?.elements?.[Number(at[1])]:undefined;};
  const isObjectToken=source=>source?.kind==='object'&&!!source.config?.key;
  function bindObjectTokens(document,newId){
    const definitions=document.sourceDefinitions||{},uses=new Map();
    for(const page of containers(document))for(const element of page.elements||[])(Array.isArray(element.dataSourceRefs)?element.dataSourceRefs:[]).forEach((id,index)=>{
      const source=definitions[id];if(source?.kind!=='input'||!/^object\.\d+$/.test(source.config?.key))return;
      if(!uses.has(id))uses.set(id,new Map());const targets=uses.get(id),target=objectAt(page,source.config.key)?.id;if(!targets.has(target))targets.set(target,[]);targets.get(target).push(refs=>{element.dataSourceRefs[index]=refs;});
    });
    // The same token means another object on every page, so each one after the first gets a source of its own. A place without an object stays as it is.
    for(const [id,targets] of uses){
      const source=definitions[id];let inPlace=!targets.has(undefined);targets.delete(undefined);
      for(const [objectId,set] of targets){
        const bound={...source,kind:'object',config:{key:source.config.key,objectId}};if(inPlace){inPlace=false;definitions[id]=bound;continue;}
        const next=newId();definitions[next]={...clone(bound),id:next,name:''};for(const use of set)use(next);
      }
    }
    return document;
  }
  // The objects that the tokens of a text stand for: [{key,id}]. A text that was changed after its sources were made has none.
  function tokenObjects(document,element){
    if(document.dataSourceSchemaVersion!==1||!Array.isArray(element?.dataSourceRefs)||element.sourceTextSnapshot!==String(element.barcode_spec?.text??element.text))return [];
    return element.dataSourceRefs.map(id=>document.sourceDefinitions?.[id]).filter(isObjectToken).map(({config})=>({key:config.key,id:config.objectId}));
  }
  function missingObject(document,sourceId){
    const {name,config}=document.sourceDefinitions[sourceId],reader=elements(document).find(element=>element.dataSourceRefs?.includes(sourceId));
    return (reader?.label||'Data source '+(name||config?.key||sourceId))+': the object whose value it shows was deleted or is not on this label.';
  }
  // Zebra printers are black and white only: every stored colour is reduced to black or white on load.
  const MONO_KEYS=new Set(['text_color','text_background','stroke_color','fill_color','text_outline_color','color','fill','border','accent','background','shading']);
  function toMono(value){
    if(typeof value!=='string')return value;
    const v=value.trim().toLowerCase();
    if(v===''||v==='none'||v==='transparent')return value;
    let r,g,b,m;
    if((m=/^#([0-9a-f]{3})$/.exec(v)))[r,g,b]=m[1].split('').map(c=>parseInt(c+c,16));
    else if((m=/^#([0-9a-f]{6})$/.exec(v)))[r,g,b]=[0,2,4].map(i=>parseInt(m[1].slice(i,i+2),16));
    else if((m=/^rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/.exec(v)))[r,g,b]=[+m[1],+m[2],+m[3]];
    else if(v==='white')return '#ffffff';
    else return '#000000';
    return (0.299*r+0.587*g+0.114*b)>=128?'#ffffff':'#000000';
  }
  function monochromeValue(node,depth=0){
    if(!node||typeof node!=='object'||depth>8)return;
    for(const key of Object.keys(node)){
      const v=node[key];
      if(MONO_KEYS.has(key)&&typeof v==='string')node[key]=toMono(v);
      else if(v&&typeof v==='object')monochromeValue(v,depth+1);
    }
  }
  function monochrome(document){for(const element of elements(document))monochromeValue(element);return document;}
  function migrate(input,{newId=defaultId}={}){
    const document=monochrome(clone(input));
    if(document.dataSourceSchemaVersion===1){for(const element of elements(document))assignPendingSourceName(document,element);return validate(bindObjectTokens(stabilizeLegacyObjectReferences(document),newId));}
    if(document.dataSourceSchemaVersion!=null)throw Error('Unsupported data source schema: '+document.dataSourceSchemaVersion);
    document.sourceDefinitions||={};const definitions=document.sourceDefinitions,named=new Map(),used=new Set(Object.keys(definitions));
    document.sourceDocumentId||=newId();
    for(const element of elements(document))if(element.id)used.add(element.id);
    function allocate(){for(let n=0;n<1000;n++){const id=newId();if(typeof id==='string'&&id&&!used.has(id)){used.add(id);return id;}}throw Error('Could not allocate a unique ID');}
    function register(source){const id=allocate();Object.defineProperty(definitions,id,{value:{id,...source},enumerable:true,writable:true,configurable:true});return id;}
    for(const [name,source] of Object.entries(document.data_sources||{})){
      // Preserve legacy resolver semantics, including token expansion and transforms.
      named.set(name,register({name,description:source.description||'',kind:'legacy',config:{legacyName:name,source:clone(source)}}));
    }
    const embedded=value=>register({name:'',description:'',kind:'embedded',config:{value},dataType:{kind:'text'},transforms:[]});
    for(const page of document.pages||[])page.id||=allocate();
    for(const page of document.template_pages||[])page.id||=allocate();
    for(const element of elements(document)){
      element.id||=allocate();
      if(element.dataSourceRefs)continue;
      const text=element.barcode_spec?.text??element.text;
      if(text===undefined)continue;
      const value=String(text),refs=[];let offset=0;
      for(const match of value.matchAll(/\{\{\s*([\w.\-]+)\s*\}\}/g)){
        if(match.index>offset)refs.push(embedded(value.slice(offset,match.index)));
        if(!named.has(match[1]))named.set(match[1],register({name:match[1],kind:'input',config:{key:match[1]}}));
        refs.push(named.get(match[1]));offset=match.index+match[0].length;
      }
      if(offset<value.length||!refs.length)refs.push(embedded(value.slice(offset)));
      element.dataSourceRefs=refs;
      element.sourceTextSnapshot=value;
    }
    for(const element of elements(document))assignPendingSourceName(document,element);
    document.dataSourceSchemaVersion=1;
    return validate(syncCaches(bindObjectTokens(stabilizeLegacyObjectReferences(document),allocate)));
  }
  // Labels without a schema version look for {{field}} in texts only. A barcode from "Choose a barcode" is a picture that has to be encoded
  // again for every record, which only the source model does: a label that holds a field in one is converted. So is a label that lost the
  // connection of a field, because only the source model keeps the values of the other objects then.
  function needsSources(document){return !!document&&document.dataSourceSchemaVersion==null&&(Object.values(document.data_sources||{}).some(source=>source?.type==='database-missing')||elements(document).some(element=>/\{\{\s*[\w.\-]+\s*\}\}/.test(String(element.barcode_spec?.text??''))));}
  // Converts the document itself and keeps its element objects, because the editor holds on to them. Returns true when it changed something.
  function adoptSources(document,options){
    if(!needsSources(document))return false;
    const next=migrate(document,options),pages=containers(next);
    containers(document).forEach((page,index)=>{if(!page.elements)return;page.elements.forEach((element,at)=>{delete element.pendingSourceName;Object.assign(element,pages[index].elements[at]);});pages[index].elements=page.elements;});
    Object.assign(document,next);return true;
  }
  function object(document,id){const found=elements(document).find(item=>item.id===id);if(!found)throw Error('Missing object: '+id);return found;}
  function checkedIndex(index,length,insert=false){if(!Number.isInteger(index)||index<0||index>length-(insert?0:1))throw Error('Source index is out of range');}
  function addSource(input,objectId,definition,index){
    const document=clone(input),element=object(document,objectId);element.dataSourceRefs||=[];
    checkedIndex(index,element.dataSourceRefs.length,true);
    if(!definition?.id)throw Error('Source ID is required');
    if(own(document.sourceDefinitions,definition.id)&&JSON.stringify(document.sourceDefinitions[definition.id])!==JSON.stringify(definition))throw Error('Source ID conflicts with an existing definition');
    Object.defineProperty(document.sourceDefinitions,definition.id,{value:clone(definition),enumerable:true,writable:true,configurable:true});
    element.dataSourceRefs.splice(index,0,definition.id);return validate(syncCaches(document));
  }
  function scriptNamedReferences(code,calls=/^(?:NamedSubString|NamedSubStrings|GetNamedSubStringValue|SetNamedSubStringValue)$/i){
    const tokens=[];for(const match of code.matchAll(/'[^\r\n]*|"(?:[^"]|"")*"|\bRem\b[^\r\n]*|[A-Za-z_]\w*|[^\s]/gi)){if(match[0][0]==="'"||/^Rem\b/i.test(match[0]))continue;tokens.push({text:match[0],index:match.index});}
    const references=[];for(let i=0;i<tokens.length-3;i++)if(calls.test(tokens[i].text)&&tokens[i+1].text==='('){const literal=tokens[i+2];if(literal.text[0]==='"'&&[',',')'].includes(tokens[i+3].text))references.push({...literal,name:literal.text.slice(1,-1).replace(/""/g,'"')});}return references;
  }
  function replaceScriptNames(code,rename,calls){let result=code;for(const literal of scriptNamedReferences(code,calls).reverse())result=result.slice(0,literal.index)+'"'+rename(literal.name).replace(/"/g,'""')+'"'+result.slice(literal.index+literal.text.length);return result;}
  function renameScriptLiteral(code,previous,name){
    if(!name&&scriptNamedReferences(code).some(reference=>reference.name===previous))throw Error('Source name is used by dependent scripts');
    return replaceScriptNames(code,found=>found===previous?name:found);
  }
  function renameSource(input,definitionId,name){
    const document=clone(input),definitions=document.sourceDefinitions||{};if(!own(definitions,definitionId))throw Error('Missing source: '+definitionId);if(typeof name!=='string')throw Error('Source name must be a string');
    const source=definitions[definitionId],previous=source.name||'',dependencies=[];
    if(previous&&previous!==name)for(const candidate of Object.values(definitions)){
      const config=candidate.config||{};if(candidate.kind==='file'&&config.pathMode==='named'&&config.pathSource===previous)dependencies.push([config,'pathSource',candidate.id]);
      if(candidate.kind==='file'&&typeof config.path==='string')config.path=config.path.replace(/\{\{(\s*)([\w.\-]+)(\s*)\}\}/g,(token,left,key,right)=>{if(key!==previous)return token;if(!name)throw Error('Source name is used by dependent file tokens');if(!/^[\w.\-]+$/.test(name))throw Error('Dependent file tokens require a name containing letters, digits, underscore, dot or hyphen');return '{{'+left+name+right+'}}';});
      if(candidate.kind==='vbscript'&&typeof config.code==='string')config.code=renameScriptLiteral(config.code,previous,name);
      for(const transform of candidate.transforms||[])if(transform.kind==='vbscript'&&typeof transform.code==='string')transform.code=renameScriptLiteral(transform.code,previous,name);
      for(const transform of candidate.transforms||[])if((transform.kind==='offset'&&transform.offsetSource==='named'||transform.kind==='suppression')&&transform.source===previous)dependencies.push([transform,'source',candidate.id]);
    }
    if(!name&&dependencies.length)throw Error('Source name is used by dependent sources: '+[...new Set(dependencies.map(item=>item[2]))].join(', '));
    source.name=name;source.autoAssignedName=false;for(const [config,key]of dependencies)config[key]=name;return validate(syncCaches(document));
  }
  // Gives data fields other names, {old:new}, everywhere the label names one: texts, barcodes and table cells of all pages and sides, values, connections and other sources.
  // All names change at once, so two fields can swap. The new names must be free. Changes the document itself, so it must not share objects with an undo step.
  function renameFields(document,renames){
    const definitions=Object.values(document.sourceDefinitions||{}),isField=({name,kind,config})=>name===(kind==='legacy'?config?.legacyName:kind==='input'?config?.key:null);
    // A name leads to the source that has it, and to the field only when no source has it: the user can give the name of a field to another source.
    const others=new Set(definitions.filter(source=>source.name&&!isField(source)).map(source=>source.name)),renamed=definitions.filter(source=>own(renames,source.name)&&!others.has(source.name)),names=renamed.map(source=>renames[source.name]);
    for(const name of names)if(others.has(name))throw Error('Duplicate source name: '+name);
    const next=name=>own(renames,name)?renames[name]:name,named=name=>others.has(name)?name:next(name),set=(holder,key,change)=>{if(typeof holder?.[key]==='string')holder[key]=change(holder[key]);};
    const tokens=value=>value.replace(/\{\{(\s*)([\w.\-]+)(\s*)\}\}/g,(token,left,name,right)=>'{{'+left+named(name)+right+'}}');
    const expression=value=>value.replace(/"(?:[^"]|"")*"|(\[|\{\{)(\s*)([\w.\-]+)(?=\s*(?:\]|\}\}))/g,(match,open,left,name)=>open?open+left+named(name):match);
    const script=code=>replaceScriptNames(replaceScriptNames(code,named),next,/^Field$/i);
    const conditions=node=>{if(node&&typeof node==='object')for(const key of Object.keys(node)){set(node,key,['source','pathSource'].includes(key)?named:tokens);conditions(node[key]);}};
    // A value that is left under a new name gives way to the value of the renamed field.
    const keys=map=>{const moved=new Set(Object.keys(map).filter(name=>own(renames,name)).map(next));return Object.fromEntries(Object.entries(map).filter(([name])=>own(renames,name)||!moved.has(name)).map(([name,value])=>[next(name),value]));};
    // A copy, because a definition and data_sources can hold the same object, which would be renamed twice.
    const settings=source=>typeof source?.value==='string'?{...source,value:tokens(source.value)}:source;
    for(const element of elements(document)){
      set(element,'text',tokens);set(element.barcode_spec,'text',tokens);set(element,'sourceTextSnapshot',tokens);
      for(const row of element.table_model?.values||[])if(Array.isArray(row))row.forEach((cell,column)=>set(row,column,tokens));
    }
    for(const holder of [document,...elements(document)]){conditions(holder.print_when);conditions(holder.print_conditions);}
    for(const part of ['data_sources','values','field_meta'])if(document[part])document[part]=keys(document[part]);
    for(const connection of [document.database_connection,...(document.database_connections||[])])for(const part of ['fields','fieldIds'])if(connection?.[part])connection[part]=keys(connection[part]);
    for(const [name,source] of Object.entries(document.data_sources||{}))document.data_sources[name]=settings(source);
    for(const source of definitions){
      const config=source.config||{};
      if(source.kind==='legacy'){set(config,'legacyName',next);if(config.source)config.source=settings(config.source);}
      if(source.kind==='input')set(config,'key',next);
      if(source.kind==='database')set(config,'field',next);
      if(source.kind==='file'){set(config,'pathSource',config.pathMode==='database'?next:named);set(config,'path',tokens);set(config,'defaultPath',tokens);}
      if(source.kind==='vbscript')set(config,'code',script);
      for(const transform of source.transforms||[]){
        if(transform.kind==='offset'&&['named','database'].includes(transform.offsetSource))set(transform,'source',transform.offsetSource==='database'?next:named);
        if(transform.kind==='suppression'){set(transform,'source',named);set(transform,'expression',expression);conditions(transform.condition);}
        if(transform.kind==='vbscript')set(transform,'code',script);
      }
    }
    // A token that was typed before the field existed has its own source with the new name. It works by its key, so the field can have the name.
    for(const source of definitions)if(names.includes(source.name)&&!renamed.includes(source))source.name='';
    for(const source of renamed)source.name=renames[source.name];
    return syncCaches(document);
  }
  // The data sources that a Suppression step compares with: its field, the names in its expression and those of an imported condition.
  function suppressionSources(transform,definitions={}){
    const byName=new Map(Object.values(definitions).filter(source=>source.name).map(source=>[source.name,source.id])),found=new Set(),add=(id,name)=>{const at=own(definitions,id)?id:byName.get(name);if(at)found.add(at);};
    add('',transform.source);
    for(const match of String(transform.expression??'').matchAll(/"(?:[^"]|"")*"|\{\{([^}]+)\}\}|\[([^\]]+)\]/g))add('',(match[1]??match[2]??'').trim());
    const visit=node=>{if(!node||typeof node!=='object')return;add(node.definitionId,node.source);for(const child of [node.child,node.left,node.right])visit(child);};visit(transform.condition);
    return [...found];
  }
  // The data fields that something on the label needs: texts, barcodes and table cells of all pages and sides, print conditions, other fields and named sources.
  function usedFields(document){
    const definitions=document.sourceDefinitions||{},used=new Set(),seen=new Set(),named=new Map(Object.values(definitions).filter(source=>source.name).map(source=>[source.name,source]));
    // The value of a constant or an expression can name fields. It counts when the source itself is used: nothing on the label shows one that was left behind.
    const field=name=>{if(!name||used.has(name))return;used.add(name);if(own(document.data_sources||{},name))tokens(document.data_sources[name]?.value);},fieldOf=({kind,config})=>kind==='legacy'?config?.legacyName:kind==='input'?config?.key:null;
    // A name leads to the source that has it, and to the field only when no source has it.
    const byName=name=>{if(named.has(name))visit(named.get(name));else field(name);};
    const tokens=value=>{for(const match of String(value??'').matchAll(/\{\{\s*([\w.\-]+)\s*\}\}/g))byName(match[1]);};
    const script=code=>{for(const reference of scriptNamedReferences(String(code??'')))byName(reference.name);for(const reference of scriptNamedReferences(String(code??''),/^Field$/i))field(reference.name);};
    const conditions=node=>{if(node&&typeof node==='object')for(const [key,value] of Object.entries(node)){if(typeof value!=='string')conditions(value);else if(['source','pathSource'].includes(key))byName(value);else if(['sourceId','definitionId'].includes(key))visit(definitions[value]);else tokens(value);}};
    const inside=({kind,config={},transforms})=>{
      if(kind==='database')field(config.field);
      if(kind==='named')visit(definitions[config.definitionId]);
      if(kind==='vbscript')script(config.code);
      if(kind==='file'){if(config.pathMode==='database')field(config.pathSource);if(config.pathMode==='named')byName(config.pathSource);tokens(config.path);tokens(config.defaultPath);}
      for(const transform of transforms||[]){
        if(transform.kind==='offset'&&transform.offsetSource==='database')field(transform.source);
        if(transform.kind==='offset'&&transform.offsetSource==='named'||transform.kind==='suppression')byName(transform.source);
        if(transform.kind==='suppression'){for(const match of String(transform.expression??'').matchAll(/"(?:[^"]|"")*"|(?:\[|\{\{)\s*([\w.\-]+)(?=\s*(?:\]|\}\}))/g))if(match[1])byName(match[1]);conditions(transform.condition);}
        if(transform.kind==='vbscript')script(transform.code);
      }
    };
    function visit(source){if(!source||seen.has(source))return;seen.add(source);field(fieldOf(source));inside(source);}
    for(const element of elements(document)){
      for(const id of element.dataSourceRefs||[])visit(definitions[id]);
      tokens(element.text);tokens(element.barcode_spec?.text);tokens(element.sourceTextSnapshot);
      for(const row of element.table_model?.values||[])for(const cell of Array.isArray(row)?row:[])tokens(cell);
    }
    for(const holder of [document,...elements(document)]){conditions(holder.print_when);conditions(holder.print_conditions);}
    // The user can take a source with a name at any time, so it counts without an object. The definition of a field alone is not a use of the field.
    for(const source of named.values())inside(source);
    return used;
  }
  function moveSource(input,objectId,from,to){const document=clone(input),refs=object(document,objectId).dataSourceRefs||[];checkedIndex(from,refs.length);checkedIndex(to,refs.length);refs.splice(to,0,refs.splice(from,1)[0]);return validate(syncCaches(document));}
  function removeSource(input,objectId,index){const document=clone(input),refs=object(document,objectId).dataSourceRefs||[];checkedIndex(index,refs.length);refs.splice(index,1);return validate(syncCaches(document));}
  function copySource(input,definitionId,{linked=false,newId=defaultId}={}){
    const document=clone(input);if(!own(document.sourceDefinitions||{},definitionId))throw Error('Missing source: '+definitionId);
    if(linked)return {document,definitionId};
    const id=newId();if(!id||own(document.sourceDefinitions,id))throw Error('Duplicate source ID: '+id);
    const source={...clone(document.sourceDefinitions[definitionId]),id,name:''};
    Object.defineProperty(document.sourceDefinitions,id,{value:source,enumerable:true,writable:true,configurable:true});
    return {document:validate(document),definitionId:id};
  }
  function cloneObjectSources(document,copies,{newId=defaultId,sourceDocument=document}={}){
    const ids=new Map(),definitions=document.sourceDefinitions||{},originals=sourceDocument.sourceDefinitions||{},cloned=new Map(),crossDocument=sourceDocument.sourceDocumentId!==document.sourceDocumentId;
    const names=new Set(Object.values(definitions).map(source=>source.name).filter(Boolean));
    for(const element of copies)if(element.id){const id=newId();ids.set(element.id,id);element.id=id;}
    function copyDefinition(id){
      const source=originals[id];if(!source)throw Error('Missing source to copy: '+id);
      const shared=elements(document).filter(element=>(element.dataSourceRefs||[]).includes(id)).length>1||Object.values(definitions).some(item=>item.kind==='named'&&item.config?.definitionId===id);
      if(source.name&&!crossDocument&&own(definitions,id)&&(!source.autoAssignedName||shared)&&!(isObjectToken(source)&&ids.has(source.config.objectId)))return id;
      if(cloned.has(id))return cloned.get(id);const copy=clone(source),next=newId();if(own(definitions,next))throw Error('Duplicate source ID');copy.id=next;
      if(copy.name){const base=copy.name;let suffix=1;while(names.has(copy.name))copy.name=base+' ('+suffix+++')';names.add(copy.name);}
      Object.defineProperty(definitions,next,{value:copy,enumerable:true,writable:true,configurable:true});cloned.set(id,next);
      if(copy.kind==='object'&&ids.has(copy.config?.objectId))copy.config.objectId=ids.get(copy.config.objectId);
      // A link without a data source (not chosen yet, or deleted) stays as it is.
      if(copy.kind==='named'&&own(originals,copy.config?.definitionId))copy.config.definitionId=copyDefinition(copy.config.definitionId);
      return next;
    }
    for(const element of copies)if(element.dataSourceRefs)element.dataSourceRefs=element.dataSourceRefs.map(copyDefinition);
    return copies;
  }
  // autoOnly: drop only the sources the app named itself (autoAssignedName). A deleted object leaves such a source
  // behind, and its name would otherwise force every new "Text 1" to become "Text 1 (7)".
  function pruneUnusedSources(document,{autoOnly=false}={}){
    const definitions=document.sourceDefinitions||{},byName=new Map(Object.values(definitions).filter(s=>s.name).map(s=>[s.name,s.id])),used=new Set(),queue=[];
    const use=id=>{if(definitions[id]&&!used.has(id)){used.add(id);queue.push(definitions[id]);}};
    const scan=value=>{if(typeof value==='string'){for(const match of value.matchAll(/\{\{\s*([\w.\-]+)\s*\}\}/g))use(byName.get(match[1]));for(const ref of scriptNamedReferences(value))use(byName.get(ref.name));return;}if(!value||typeof value!=='object'||globalThis.DatabaseImport?.connections?.storage?.isShared(value))return;for(const [key,item]of Object.entries(value)){if(['definitionId'].includes(key))use(item);if(['pathSource','source'].includes(key)&&typeof item==='string')use(byName.get(item));scan(item);}};
    for(const object of elements(document)){for(const id of object.dataSourceRefs||[])use(id);scan(object);}
    for(const key of ['print_when','print_conditions','database_connection'])scan(document[key]);
    while(queue.length){const source=queue.shift();scan(source.config);scan(source.transforms);}
    const removed=[];
    for(const [id,source]of Object.entries(definitions))if(source.name&&!used.has(id)&&(!autoOnly||source.autoAssignedName&&source.kind==='embedded')){removed.push(id);delete definitions[id];if(source.name){delete document.data_sources?.[source.name];delete document.values?.[source.name];}if(source.config?.legacyName)delete document.data_sources?.[source.config.legacyName];}
    return removed;
  }
  const oneBreak=text=>String(text).replace(/\r\n?/g,'\n');
  function reconcileInPlace(document,{newId=defaultId}={}){
    if(document.dataSourceSchemaVersion!==1)return document;
    const definitions=document.sourceDefinitions,removed=new Set(),removedNames=new Set();
    for(const source of Object.values(definitions))if(source.kind==='legacy'&&source.config?.legacyName&&!own(document.data_sources||{},source.config.legacyName)){removed.add(source.id);removedNames.add(source.config.legacyName);}
    let expanded=true;while(expanded){expanded=false;for(const source of Object.values(definitions))if(source.kind==='named'&&removed.has(source.config?.definitionId)&&!removed.has(source.id)){removed.add(source.id);if(source.name)removedNames.add(source.name);expanded=true;}}
    if(removed.size){
      for(const element of elements(document)){
        if(Array.isArray(element.dataSourceRefs))element.dataSourceRefs=element.dataSourceRefs.filter(id=>!removed.has(id));
        const replace=value=>String(value).replace(/\{\{\s*([\w.\-]+)\s*\}\}/g,(token,name)=>removedNames.has(name)?'':token);
        if(typeof element.text==='string')element.text=replace(element.text);
        if(typeof element.barcode_spec?.text==='string')element.barcode_spec.text=replace(element.barcode_spec.text);
        if(typeof element.sourceTextSnapshot==='string')element.sourceTextSnapshot=replace(element.sourceTextSnapshot);
      }
      for(const id of removed)delete definitions[id];
      for(const name of removedNames)if(document.values)delete document.values[name];
    }
    pruneUnusedSources(document,{autoOnly:true});
    const named=new Map(Object.values(definitions).filter(s=>s.name).map(s=>[s.name,s.id])),seen=new Set();
    for(const source of Object.values(definitions)){const name=source.kind==='legacy'&&source.config?.legacyName;if(name&&document.data_sources?.[name])source.config.source=document.data_sources[name];}
    function register(source){const id=newId();if(own(definitions,id))throw Error('Duplicate source ID');Object.defineProperty(definitions,id,{value:{...source,id},enumerable:true,writable:true,configurable:true});return id;}
    for(const page of containers(document))for(const element of page.elements||[]){
      if(!element.id)element.id=newId();else if(seen.has(element.id))cloneObjectSources(document,[element],{newId});seen.add(element.id);
      const raw=element.barcode_spec?.text??element.text;if(raw===undefined)continue;const text=String(raw);
      if(element.dataSourceRefs&&element.sourceTextSnapshot===text){assignPendingSourceName(document,element);continue;}
      const existing=element.dataSourceRefs?.length===1?definitions[element.dataSourceRefs[0]]:null;
      if(existing?.kind==='embedded'&&!/\{\{\s*[\w.\-]+\s*\}\}/.test(text)){existing.config||={};existing.config.value=text;element.sourceTextSnapshot=text;assignPendingSourceName(document,element);continue;}
      // An input field gives every line break back as \n. That is not a new text, so a file with other line breaks keeps its source.
      if(element.dataSourceRefs&&element.sourceTextSnapshot!==undefined&&oneBreak(element.sourceTextSnapshot)===oneBreak(text)){element.sourceTextSnapshot=text;assignPendingSourceName(document,element);continue;}
      // A token that was in the text before keeps its object; a new one means the object that is in that place now.
      const refs=[],before=element.sourceTextSnapshot===undefined?[]:(element.dataSourceRefs||[]).filter(id=>isObjectToken(definitions[id]));let offset=0;
      const embedded=value=>register({kind:'embedded',config:{value},dataType:{kind:'text'},transforms:[]});
      for(const match of text.matchAll(/\{\{\s*([\w.\-]+)\s*\}\}/g)){
        if(match.index>offset)refs.push(embedded(text.slice(offset,match.index)));
        if(!named.has(match[1])){const name=match[1],legacy=document.data_sources?.[name];named.set(name,register(legacy?{name,kind:'legacy',config:{legacyName:name,source:clone(legacy)}}:{name,kind:'input',config:{key:name}}));}
        const kept=before.findIndex(id=>definitions[id].config.key===match[1]),byName=definitions[named.get(match[1])];
        if(kept>=0)refs.push(...before.splice(kept,1));
        else refs.push(isObjectToken(byName)&&byName.config.key===match[1]&&byName.config.objectId!==objectAt(page,match[1])?.id?register({name:'',kind:'input',config:{key:match[1]}}):named.get(match[1]));
        offset=match.index+match[0].length;
      }
      if(offset<text.length||!refs.length)refs.push(embedded(text.slice(offset)));element.dataSourceRefs=refs;element.sourceTextSnapshot=text;assignPendingSourceName(document,element);
    }
    bindObjectTokens(stabilizeLegacyObjectReferences(document),newId);
    return removed.size?syncCaches(document):document;
  }
  function replacePictureSourceInPlace(document,objectId,pngDataUrl){
    const object=elements(document).find(e=>e.id===objectId);
    if(!object?.source_picture||object.source_picture.encoding!=='base64'||!Array.isArray(object.dataSourceRefs)||object.dataSourceRefs.length!==1)throw Error('Picture replacement requires one original embedded picture source');
    const match=typeof pngDataUrl==='string'&&/^data:image\/png;base64,(iVBORw0KGgo[A-Za-z0-9+/]*={0,2})$/.exec(pngDataUrl);
    if(!match||match[1].length%4||match[1].length>24*1024*1024)throw Error('Picture replacement requires bounded PNG data');
    let source=document.sourceDefinitions?.[object.dataSourceRefs[0]];const seen=new Set();
    while(source?.kind==='named'){
      if(seen.has(source.id))throw Error('Circular named picture source');seen.add(source.id);source=document.sourceDefinitions[source.config?.definitionId];
    }
    if(source?.kind!=='embedded'||source.dataType?.kind&&source.dataType.kind!=='text')throw Error('Replace the original embedded picture source; this picture uses a different source type');
    source.config={...source.config,value:match[1]};
    return syncCaches(document);
  }
  return {toMono,monochrome,pruneUnusedSources,migrate,needsSources,adoptSources,validate,elements,containers,syncCaches,addSource,renameSource,renameFields,usedFields,uniqueSourceName,assignPendingSourceName,scriptNamedReferences,suppressionSources,moveSource,removeSource,copySource,reconcileInPlace,objectAt,tokenObjects,missingObject,cloneObjectSources,replacePictureSourceInPlace};
});
