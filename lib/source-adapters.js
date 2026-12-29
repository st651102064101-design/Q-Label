'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),zlib=require('node:zlib');
const Model=require('../gui/source-model'),Resolver=require('../gui/source-resolver'),Types=require('../gui/source-types'),Rules=require('../gui/object-property-values'),{executeScript}=require('./source-vbscript');
const own=(object,key)=>Object.prototype.hasOwnProperty.call(object,key);
// A job prints the same value on many copies, the Print dialog prepares a job more than once, and a design draws all its barcodes again for
// every key. Encoding is the slow part, so the newest barcodes are kept, up to a size.
const encoded=new Map(),ENCODED_LIMIT=48e6;let encodedSize=0;
async function encodeBarcode(options){
  const key=JSON.stringify(options),kept=encoded.get(key);if(kept){encoded.delete(key);encoded.set(key,kept);return kept.made;}
  const {src,...made}=await require('./barcode-catalog').encode(options),size=key.length+made.bitmap_hex.length;
  if(!encoded.has(key)){encoded.set(key,{made,size});encodedSize+=size;for(const [old,item] of encoded){if(encodedSize<=ENCODED_LIMIT)break;encoded.delete(old);encodedSize-=item.size;}}
  return made;
}
// The serial number as it is seen. The stored number is counted, as in version 0.2046, and the result goes in the place that number has in the text (LOT-0009, 1,999 kg).
// When the last digits of the text are something else, such as the year in 0012/69, the counted number stands alone.
function countedText(seen,was,counted){
  if(seen===was)return counted;
  const parts=/^(\D*)(\d+)(\D*)$/.exec(was),plain=text=>text.replace(/\D/g,'').replace(/^0+(?=\d)/,'');if(!parts)return counted;
  const [,head,digits,tail]=parts,isStored=match=>match&&plain(match[2])===plain(digits),found=[/^(|[^]*\D)(\d+)()(\D*)$/,/^(|[^]*?\D)(\d{1,3}([.,\u00a0\u202f ])\d{3}(?:\3\d{3})*)(\D*)$/].map(pattern=>pattern.exec(seen)).find(isStored);if(!found)return counted;
  let [,before,number,separator,after]=found,sign='';
  if(head.endsWith('-')&&!before.endsWith('-')||(!/^0\d/.test(number)&&(before.match(/\d+/g)||[]).some(group=>plain(group)===plain(digits)))||!counted.endsWith(tail))return counted;
  let value=counted.slice(0,counted.length-tail.length);
  if(value.startsWith(head))value=value.slice(head.length);else if(head==='-')before=before.slice(0,-1);else return counted;
  if(value.startsWith('-')){if(before)return counted;sign='-';value=value.slice(1);}
  value=value.padStart(plainLength(number),'0');if(separator&&/^\d+$/.test(value))value=value.replace(/\B(?=(?:\d{3})+$)/g,separator);
  return before+sign+value+after;
}
const plainLength=text=>text.replace(/\D/g,'').length;
// A pre-0.2047 .xls binding can still hold the original displayed date
// (02/01/2026) while refresh returns 2026-01-02. Auto counts the final digits.
// Keep the original year counter only for the same date and the same field.
function legacyDateStart(document,definition,transform,current){
  if(definition?.kind!=='legacy'||transform.start!=null||(transform.method||'auto')!=='auto')return current;
  const {legacyName,source}=definition.config||{};
  const field=document.data_sources?.[legacyName];
  if(!field||source?.type!=='table'||source.column!==field.column||source.connectionId!==field.connectionId)return current;
  const connection=document.database_connections?.find(c=>c.id===field.connectionId)||document.database_connection;
  if(connection?.type!=='excel'||(!/\.xls$/i.test(connection.fileName||'')&&!field.asShown&&!connection.asShown))return current;
  const index=field.row==='auto'||field.row==null?0:Number(field.row);
  const old=source.rows?.[index]?.[field.column];
  const was=/^(\d{1,2})([./-])(\d{1,2})\2(\d{4})$/.exec(old);
  const now=/^(\d{4})-(\d{2})-(\d{2})$/.exec(current);
  if(!was||!now||was[4]!==now[1])return current;
  const day=Number(now[3]),month=Number(now[2]);
  return (+was[1]===day&&+was[3]===month)||(+was[1]===month&&+was[3]===day)?old:current;
}
async function collectInputs(document,context={}, {signal,fileCache=new Map(),serialValues={},serialPositions={},printers}={}){
  const jobFields=await require('./print-job-environment').jobEnvironment(document,context,{printers});
  const preparedSources=Object.create(null),preparedTransforms=Object.create(null),preparedTransformsWas=Object.create(null),sourceErrors=Object.create(null),objectErrors=Object.create(null),sourceBitmaps=Object.create(null),sourceMatrices=Object.create(null),gs1Objects=Object.create(null),serializationStarts=Object.create(null),objectForms=Object.create(null),definitions=document.sourceDefinitions||{},names=new Map(Object.values(definitions).filter(s=>s.name).map(s=>[s.name,s.id])),objects=new Map(Model.elements(document).map(e=>[e.id,e])),done=new Set(),loading=new Set();
  const result=()=>({...(jobFields?{jobFields}:{}),preparedSources,preparedTransforms,sourceErrors,objectErrors,sourceBitmaps,sourceMatrices,gs1Objects,serializationStarts,...(Object.keys(objectForms).length?{objectForms}:{}),...(Object.keys(preparedTransformsWas).length?{preparedTransformsWas}:{})});
  function check(){if(signal?.aborted)throw Error('Source preparation was cancelled');}
  // A cell of Excel has more than one form (see cellForm in source-types.js). Scripts and file names get the one of version 0.2046, was; counters and barcodes the digits, code.
  function evaluate(id,before,requestedForm='was'){
    const definition=definitions[id],template=before==null?document:{...document,sourceDefinitions:{...definitions,[id]:{...definition,transforms:(definition.transforms||[]).slice(0,before)}}};
    const evaluated=Resolver.evaluateDocument(template,{...context,...result(),requestedSourceIds:[id],requestedForm});
    if(evaluated.diagnostics.length)throw Error(evaluated.diagnostics.map(d=>d.message).join('\n'));return evaluated.definitions[id];
  }
  async function named(name,form){if(names.has(name)){const id=names.get(name);await load(id);return evaluate(id,undefined,form).text;}if(own(context.inputs||{},name))return Resolver.inputValue(document,context.inputs,name,form||'was');if(own(document.values||{},name))return document.values[name];throw Error('Missing named input: '+name);}
  async function fill(value,form){let text=String(value??'');for(const match of [...text.matchAll(/\{\{\s*([\w.\-]+)\s*\}\}/g)])text=text.replace(match[0],String(await named(match[1],form)));return text;}
  // The values of the record for Field(name) in a script.
  const fields=()=>context.inputs&&Object.fromEntries(Object.keys(context.inputs).filter(name=>name!==Types.storedKey).map(name=>[name,Resolver.inputValue(document,context.inputs,name,'was')]));
  // An object with another form of its data, for a barcode that cannot hold the one it has.
  const objectAs=(id,form)=>Resolver.evaluateDocument(document,{...context,...result(),objectForms:{...objectForms,[id]:form},requestedObjectId:id}).objects[id];
  // Encodes a barcode. When the digits that are seen are refused, the value of version 0.2046 is tried; the message is about the seen one.
  async function encodeObject(element,encode){
    const value=evaluated.objects[element.id];
    try{return await encode(value);}catch(error){
      const was=twoForms&&objectAs(element.id,'was');
      if(was&&was.text.trim()&&was.text!==value.text)try{const made=await encode(was);objectForms[element.id]='was';return made;}catch(_){}
      throw error;
    }
  }
  async function load(id){
    check();if(done.has(id))return;if(loading.has(id))throw Error('Circular source adapter dependency: '+[...loading,id].join(' → '));
    const definition=definitions[id];if(!definition)throw Error('Missing source: '+id);loading.add(id);
    const config=definition.config||{};
    try{
      if(definition.kind==='legacy'&&config.source?.type==='serial'){
        const s=config.source,Counter=require('../gui/source-counter'),offset=Number(context.serialIndex??context.index??0);
        preparedSources[id]=Counter.advance(serialValues[id]??s.start??1,Counter.integer(s.step??1)*BigInt(offset),{method:'numeric',digits:Number(s.digits||0)});
      }
      if(definition.kind==='named')await load(config.definitionId);
      const target=definition.kind==='object'?objects.get(config.objectId):definition.kind==='input'?Resolver.objectOfToken(document,config.key):null;
      if(definition.kind==='object'&&!target)throw Error(Model.missingObject(document,id));
      if(target){for(const dependency of target.dataSourceRefs||[])await load(dependency);prepareGs1(target);}
      if(definition.kind==='legacy')for(const match of String(config.source?.value??'').matchAll(/\{\{\s*([\w.\-]+)\s*\}\}/g))await named(match[1]);
      if(definition.kind==='file'){
        const fileName=async form=>{
          let file;
          if(config.pathMode==='named')file=String(await named(config.pathSource,form));
          else if(config.pathMode==='database'){
            const connection=document.database_connection,field=config.pathSource,column=connection?.fields?.[field]??field,index=Number(context.recordIndex??context.index??0),row=connection?.rows?.[index];
            if(own(context.inputs||{},field))file=String(Resolver.inputValue(document,context.inputs,field,form)??'');else if(row&&own(row,column))file=String(Resolver.cell(form,row[column],connection,column,index)??'');else throw Error('Database filename field is unavailable: '+field);
          }else if(!config.pathMode||config.pathMode==='literal')file=await fill(config.path,form);
          else throw Error('Unknown external filename mode: '+config.pathMode);
          if(!file)throw Error('Choose an external file');if(config.defaultPath&&!path.isAbsolute(file)&&path.dirname(file)==='.')file=path.join(await fill(config.defaultPath,form),file);
          return path.resolve(file);
        };
        const read=async absolute=>{
          let buffer=fileCache.get(absolute);
          if(!buffer){const stat=await fs.stat(absolute);if(!stat.isFile())throw Error('External source must be a file');if(stat.size>16*1024*1024)throw Error('External file exceeds 16 MB');buffer=await fs.readFile(absolute,{signal});fileCache.set(absolute,buffer);}
          return buffer;
        };
        // 0001.jpg: the name with the number that is stored (1.jpg) as before, then the one that is seen.
        const absolute=await fileName('was');let buffer;
        try{buffer=await read(absolute);}catch(error){const other=error.code==='ENOENT'&&twoForms?await fileName('also').catch(()=>absolute):absolute;if(other===absolute)throw error;buffer=await read(other).catch(()=>{throw error;});}
        if(definition.dataType?.kind==='picture'){let nativeImage;try{nativeImage=require('electron').nativeImage;}catch(_){}preparedSources[id]=require('./source-picture').convertPicture(buffer,definition.dataType,nativeImage);}
        else if(config.encoding==='binary'||definition.dataType?.kind==='binary')preparedSources[id]=Array.from(buffer);
        else preparedSources[id]=new TextDecoder(config.encoding||'utf-8',{fatal:true}).decode(buffer);
      }
      if(definition.kind==='vbscript'){
        const bindings={};for(const reference of Model.scriptNamedReferences(String(config.code||'')))Object.defineProperty(bindings,reference.name,{value:await named(reference.name),enumerable:true,configurable:true});
        preparedSources[id]=(await executeScript({code:config.code,event:config.event,bindings,fields:fields(),documentName:document.name},{signal,timeoutMs:config.timeoutMs||undefined})).value;
      }
      if(definition.kind==='pct'){
        if(own(context.pctFields||{},config.field))preparedSources[id]=context.pctFields[config.field];
        else if(context.exportTemplate)preparedSources[id]=config.placeholder||'{{'+config.field+'}}';
        else if(context.mode!=='print')preparedSources[id]=config.sampleData??'';
        else throw Error('Printer code template field has no runtime value: '+config.field);
      }
      if(definition.kind==='library'&&config.libraryFile){
        const file=path.resolve(config.libraryFile);let bytes=fileCache.get(file);
        if(!bytes){const stat=await fs.stat(file);if(!stat.isFile())throw Error('Library source must be a file');if(stat.size>16*1024*1024)throw Error('Library file exceeds 16 MB');bytes=await fs.readFile(file,{signal});if(bytes.length>16*1024*1024)throw Error('Library file exceeds 16 MB');fileCache.set(file,bytes);}
        const text=bytes.toString('utf8').replace(/^\ufeff/,''),library=text.trimStart().startsWith('<')?require('./source-library').parseDataBuilder(text,config.library):require('./source-library').parseJson(text);if(!library||typeof library!=='object')throw Error('Library file must contain a phrase object');
        const phrases=own(library,'phrases')?library.phrases:library,phrase=phrases&&typeof phrases==='object'&&own(phrases,config.phrase)?phrases[config.phrase]:undefined;
        const value=typeof phrase==='string'?phrase:phrase&&typeof phrase==='object'&&own(phrase,config.language)?phrase[config.language]:undefined;
        if(value==null||typeof value==='object'||typeof value==='function')throw Error('Phrase/language is unavailable in the library');preparedSources[id]=value;
      }
      const transforms=definition.transforms||[];
      for(const transform of transforms)if(transform.enabled!==false&&transform.kind==='offset'&&transform.offsetSource==='named')await named(transform.source);
      // Suppression says itself when a name is not on the label. A source that asks for itself is told as a ring by the evaluator.
      for(const transform of transforms)if(transform.enabled!==false&&transform.kind==='suppression')for(const other of Model.suppressionSources(transform,definitions))if(!loading.has(other))await load(other);
      for(let index=0;index<transforms.length;index++){
        const transform=transforms[index];if(transform.enabled===false||!['compression','vbscript','serialization'].includes(transform.kind))continue;
        const value=evaluate(id,index,transform.kind==='vbscript'?'was':'code');let output;
        if(transform.kind==='compression'){
          if(!value.bytes)throw Error('Compression requires Binary or Picture data');
          const bytes=Array.from(transform.method==='gzip'?zlib.gzipSync(Buffer.from(value.bytes)):zlib.deflateRawSync(Buffer.from(value.bytes)));
          output=Types.parseAndFormat(bytes,{kind:'binary'});
        }
        if(transform.kind==='vbscript'){
          const bindings={};for(const reference of Model.scriptNamedReferences(String(transform.code||'')))Object.defineProperty(bindings,reference.name,{value:await named(reference.name),enumerable:true,configurable:true});
          const script=await executeScript({code:transform.code,value:value.text,bindings,fields:fields(),documentName:document.name},{signal,timeoutMs:transform.timeoutMs||undefined});output=Types.parseAndFormat(script.value,definition.dataType||{kind:'text'},context);
        }
        if(transform.kind==='serialization'){
          const Counter=require('../gui/source-counter'),offset=transform.scope==='job'?0:transform.scope==='record'?Number(context.recordIndex||0):Number(context.serialIndex??context.index??0),interval=Number(transform.interval||1);
          // The stored number is counted (see countedText), and the counter that is kept between two jobs holds it too.
          let was=value;if(twoForms)try{was=evaluate(id,index);}catch(_){}
          const start=transform.start??legacyDateStart(document,definition,transform,was.value)??1;
          if(!Number.isInteger(interval)||interval<1)throw Error('Serialization interval must be a positive integer');
          const advance=base=>Counter.advance(base,Counter.integer(transform.step??1)*BigInt(Math.floor((Number(serialPositions[id]||0)+offset)/interval)),transform),counted=serialValues[id]??start;
          let serialized,seen;try{serialized=advance(counted);seen=transform.start==null?countedText(String(value.text),String(was.text),String(serialized)):serialized;}catch(error){
            // A value with nothing to count (no digits or letters) cannot be serialized. Editing and preview show it unchanged; printing still stops.
            if(context.mode==='print')throw error;serialized=counted;seen=serialValues[id]==null&&transform.start==null?value.value:counted;}
          serializationStarts[id]=start;
          const typed=text=>Types.parseAndFormat(text,definition.dataType||{kind:'text'},context);output=typed(seen);
          if(String(seen)!==String(serialized)){preparedTransformsWas[id]||=Object.create(null);preparedTransformsWas[id][transform.id||transform.kind]=typed(serialized);}
        }
        preparedTransforms[id]||=Object.create(null);preparedTransforms[id][transform.id||transform.kind]=output;
      }
      done.add(id);
    }catch(error){sourceErrors[id]=error.message;preparedSources[id]={error:error.message};done.add(id);}
    finally{loading.delete(id);}
  }
  function prepareGs1(element){if(!element.gs1||gs1Objects[element.id])return;
    const refs=element.dataSourceRefs||[],entries=form=>refs.map(id=>({ai:definitions[id].gs1AI,value:evaluate(id,undefined,form).text})),{compileGs1,compileForms}=require('./source-gs1'),symbology=element.gs1.symbology||'gs1-128';
    gs1Objects[element.id]=twoForms?compileForms(entries('code'),entries('was'),symbology):compileGs1(entries('was'),symbology);
  }
  const twoForms=Resolver.hasForms(document,context.inputs);
  for(const element of document.elements||[])if(element.enabled!==false&&element.source_picture&&(!Array.isArray(element.dataSourceRefs)||!element.dataSourceRefs.length))throw Error('Picture source requires original data source references');
  for(const element of document.elements||[])if(element.enabled!==false)for(const id of element.dataSourceRefs||[])await load(id);
  // A condition of Print when can use a source that no object shows. The message for one that was deleted comes from the condition itself.
  const conditions=Rules.conditionSources(document,context.enabledIndices).filter(id=>own(definitions,id));for(const id of conditions)await load(id);
  // An object that this record does not print may have empty or wrong data (the evaluator leaves out its barcode).
  const prints=element=>{if(context.mode!=='print')return true;try{return Rules.shouldPrintObject(element,{mode:'print',sourceResults:Resolver.evaluateDocument(document,{...context,...result(),requestedSourceIds:conditions})});}catch(_){return true;}};
  // What cannot be drawn is a problem of that object (objectErrors), not of its data source: another object can show the same value.
  for(const element of document.elements||[])if(element.enabled!==false&&element.gs1&&prints(element))try{prepareGs1(element);}catch(error){objectErrors[element.id]=error.message;}
  const evaluated=Resolver.evaluateDocument(document,{...context,...result()});
  for(const element of document.elements||[])if(element.enabled!==false&&element.source_picture&&element.dataSourceRefs){
    const value=evaluated.objects[element.id];if(!value)continue;
    try{sourceBitmaps[element.id]=require('./native-source-picture').nativePictureArtwork(value.text,element.source_picture);}
    catch(error){objectErrors[element.id]=error.message;}
  }
  for(const element of document.elements||[])if(element.enabled!==false&&element.dataSourceRefs&&['qrcode','datamatrix'].includes(element.type)){
    const value=evaluated.objects[element.id];if(!value||value.text===''&&!value.bytes?.length)continue;
    try{sourceMatrices[element.id]=await encodeObject(element,value=>require('./source-matrix').encodeMatrix(element.type,value));}catch(error){objectErrors[element.id]=error.message;}
  }
  for(const element of document.elements||[])if(element.enabled!==false&&element.barcode_spec&&element.dataSourceRefs){
    const data=evaluated.objects[element.id],value=data?.encodingText??data?.text;if(value===undefined)continue;
    // A record without a value prints without this barcode, like a barcode from the Insert menu. The design view keeps the bars it shows.
    if(value===''&&!data.bytes?.length){if(context.mode==='print')sourceBitmaps[element.id]={bitmap_width:element.bitmap_width||1,bitmap_height:element.bitmap_height||1,bitmap_hex:'0'.repeat(String(element.bitmap_hex||'00').length),barcode_bars:null,barcode_display_text:''};continue;}
    try{await encodeObject(element,async data=>{const value=data.encodingText??data.text,hri=data.hriText,bytes=element.gs1?undefined:data.bytes,barcodeOptions={...element.barcode_spec,...(context.mode==='print'?printRasterScale(element,document):{}),text:value,bytes,hri_text:hri,show_text:!element.font_family&&element.barcode_spec.show_text!==false};if(element.barcode_spec.native_datamatrix)Object.assign(barcodeOptions,{render_width_mm:element.width_mm,render_height_mm:element.height_mm});let encoded=await encodeBarcode(barcodeOptions);
      // The printer-resolution drawing is used only when it has the size of the editor bitmap (within 2.5%); some symbologies round differently.
      if(barcodeOptions.raster_scale){const near=(x,y)=>!(y>0)||Math.abs(x-y)<=Math.max(.05,y*.025);if(!near(encoded.physical_width_mm,Number(element.width_mm))||!near(encoded.physical_height_mm,Number(element.height_mm))){delete barcodeOptions.raster_scale;encoded=await encodeBarcode(barcodeOptions);}}
      sourceBitmaps[element.id]={bitmap_width:encoded.bitmap_width,bitmap_height:encoded.bitmap_height,bitmap_hex:encoded.bitmap_hex,barcode_display_text:encoded.hri_display_text??hri??value};
      if(element.barcode_spec.native_datamatrix){
        if(![encoded.physical_width_mm,encoded.physical_height_mm,element.x_mm,element.y_mm].every(Number.isFinite)||encoded.physical_width_mm<=0||encoded.physical_height_mm<=0)throw Error('Native DataMatrix artwork requires verified physical bounds');
        Object.assign(sourceBitmaps[element.id],{width_mm:encoded.physical_width_mm,height_mm:encoded.physical_height_mm,native_original_modules:encoded.native_original_modules});
      }
      if(element.barcode_spec.native_upca){
        const bounds=encoded.native_artwork_bounds;
        if(!bounds||![bounds.bar_origin_x_mm,bounds.bar_origin_y_mm,encoded.physical_width_mm,encoded.physical_height_mm,element.x_mm,element.y_mm].every(Number.isFinite)||encoded.physical_width_mm<=0||encoded.physical_height_mm<=0)throw Error('Native UPC artwork requires verified physical bounds');
        Object.assign(sourceBitmaps[element.id],{artwork_offset_mm:{x:-bounds.bar_origin_x_mm,y:-bounds.bar_origin_y_mm},width_mm:encoded.physical_width_mm,height_mm:encoded.physical_height_mm});
      }
      if(element.barcode_spec.x_mm&&(element.barcode_spec.x_locked||element.barcode_spec.fit_width)&&encoded.physical_width_mm)Object.assign(sourceBitmaps[element.id],{width_mm:encoded.physical_width_mm,height_mm:encoded.physical_height_mm});
      if(element.font_family&&element.barcode_spec.show_text!==false){const bars=await encodeBarcode({...element.barcode_spec,text:value,bytes,show_text:false});sourceBitmaps[element.id].barcode_bars={bitmap_width:bars.bitmap_width,bitmap_height:bars.bitmap_height,bitmap_hex:bars.bitmap_hex};}
      });
    }catch(error){
      // One wrong record stops the job, so the message says which barcode and which value, as it is seen.
      const seen=twoForms&&!element.gs1&&objectAs(element.id,'text')?.text||value;
      const message=context.mode==='print'?`${element.label||'Barcode'}: ${error.message.replace(/^bwipp\.\w+#\d+:\s*/,'')} (${seen.length>60?seen.slice(0,60)+'…':seen})`:error.message;
      objectErrors[element.id]=message;
    }
  }
  check();return result();
}
// For the printer the barcode bitmap is drawn at the printer's resolution (see hiResBarcodes in gui/print-dialog.js).
function printRasterScale(element,document){
  const spec=element.barcode_spec||{},xMm=Number(spec.effective_x_mm)||Number(spec.x_mm),dpi=Number(document?.dpi)||0;
  if(!(xMm>0)||!(dpi>0)||element.font_family||spec.show_text===false||spec.native_upca||spec.native_datamatrix)return {};
  const scale=Math.min(16,Math.ceil(dpi/25.4*xMm));return scale>3?{raster_scale:scale}:{};
}
module.exports={collectInputs};
