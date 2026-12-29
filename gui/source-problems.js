'use strict';
// A value of the label that cannot be read or used: which object it is, why in plain words, its mark in the design view, and the question before the user leaves it like that.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.SourceProblems=api;})(typeof window!=='undefined'?window:globalThis,function(){
  const quote=text=>'"'+text+'"',none=text=>!text||text==='undefined'||text==='null';
  const rules=()=>typeof require==='function'?require('./object-property-values'):globalThis.ObjectPropertyValues,objectData=()=>typeof require==='function'?require('./object-data'):globalThis.ObjectData;
  // Errors of Windows, known by the code that the text starts with. A file can also be written. Of a file that gets another name the last name is the one the user knows.
  const file=(text,advice)=>path=>text+(path?': '+path:'')+'. '+advice;
  const system={ENOENT:file('File not found','Check its name, folder and drive, or choose another file.'),EPERM:file('Windows does not allow Q-Label to use this file','Ask for access to it, or choose another file.'),EBUSY:file('Another program is using this file','Close it there.'),UNKNOWN:file('Q-Label cannot reach this file','Check that its server or drive is connected.')};
  Object.assign(system,{ENOTDIR:system.ENOENT,EACCES:system.EPERM});for(const code of ['ETIMEDOUT','ENETUNREACH','EHOSTUNREACH','ECONNRESET','ENOTCONN','EIO'])system[code]=system.UNKNOWN;
  const systemError=new RegExp("^("+Object.keys(system).join('|')+"): [^']*(?:'(?:.*' -> ')?(.*)')?$",'s');
  // The names of the objects of a loop instead of their ids. A field of an old label has its name as its id, and object.1 is the place of an object.
  function loop(text,document){
    const elements=document?.elements||[],names=new Set(),field=id=>document?.data_sources&&Object.hasOwn(document.data_sources,id)?id:'';
    for(const part of text.split(' → ')){
      const [kind,id]=/^(object|source):/.test(part)?part.split(':'):['source',part],found=kind==='object'?elements.find(e=>e.id===id)?.label:document?.sourceDefinitions?.[id]?.name||field(id)||elements.find(e=>e.dataSourceRefs?.includes(id))?.label||id;
      const place=/^object\.(\d+)$/.exec(found||''),name=place?elements[place[1]]?.label:found===id&&!field(id)?'':found;if(name)names.add(name);
    }
    return 'This value uses itself'+(names.size?': '+[...names].join(', '):'')+'. Choose another object or data source.';
  }
  // The texts of the source modules stay as they are: other code and the tests read them. They are told in plain words where the user sees them.
  const table=[
    [/^(?:External|Library) source must be a file$/,()=>'This is a folder, not a file. Choose a file.'],
    [/^Choose an external file$/,(_match,_document,source)=>!source?'An object has the data source External File without a file. Choose one in Object Properties.':['database','named'].includes(source.config?.pathMode)?'Field / Named Source has no file name in this record. Choose another one, or correct the data.':'No file is chosen. Type its name, or choose it with Browse…'],
    [/^(?:External|Library) file exceeds 16 MB$/,()=>'The file is larger than 16 MB. Choose a smaller file.'],
    [/^The encoded data was not valid for encoding /,()=>'The text of the file does not match the chosen Encoding. Choose another one.'],
    [/^Database filename field is unavailable: (.*)$/,m=>none(m[1])?'Choose the database field that holds the file name.':'The database has no field '+quote(m[1])+' with the file name. Choose another field.'],
    [/^Missing named input: (.*)$/,m=>none(m[1])?'No named data source is chosen. Choose one.':'There is no data source named '+quote(m[1])+' on this label. Correct the name, or give a data source this name.'],
    [/^Missing source: (.*)$/,m=>none(m[1])?'No named data source is chosen. Choose one.':'The data source of this value was deleted. Choose another one.'],
    [/^Library phrase\/language is unavailable$/,()=>'No phrase is chosen, or this label does not have it. Choose one with Manage Phrases…, or use Connect Library File… and then Browse Library Phrases…'],
    [/^Phrase\/language is unavailable in the library$/,()=>'The library does not have this phrase in this language. Choose one with Browse Library Phrases…'],
    [/^Library is unavailable in the Data Builder file: (.*)$/,m=>none(m[1])?'The file has no library, or more than one. Choose one with Browse Library Phrases…':'The file has no library '+quote(m[1])+'. Choose one with Browse Library Phrases…'],
    [/^Library (?:XML|file must|phrase row|contains)/,()=>'This file is not a phrase library, or it is damaged. Choose another file.'],
    [/^VBScript: \d+: Q LABEL: Unknown (?:database field|named source): (.*)$/,m=>'The script asks for '+quote(m[1])+', which does not exist. Correct the name in the script.'],
    [/^VBScript: \d+: [^:]*compilation error: (.*)$/s,m=>'The script has a mistake: '+m[1]+'. Correct the script.'],
    [/^VBScript: \d+: [^:]*runtime error: (.*)$/s,m=>'The script stopped with an error: '+m[1]+'. Correct the script.'],
    [/^VBScript: -?\d+: [^:]*: ?$/,()=>'The script stopped with an error that has no text. WScript.Echo does not work here: write the result to Value.'],
    [/^VBScript: -?\d+: [^:]*: (.*)$/s,m=>'The script says: '+m[1]],
    [/^VBScript timed out$/,()=>'The script did not finish in time. Look for an endless loop or a message box in it.'],
    [/^VBScript failed: spawn /,()=>'This PC cannot run VBScript. Turn on the Windows feature VBSCRIPT, or use another data source.'],
    [/^VBScript (?:failed|did not return a value)/,()=>'The script ended without a value. Correct the script.'],
    [/^Script exceeds the supported size$/,()=>'The script is longer than 100,000 characters. Shorten it.'],
    [/^Global field is unavailable: ?(.*)$/,m=>none(m[1])?'No global field is chosen. Choose one in Field Name.':'This PC has no global field '+quote(m[1])+'. Choose another one in Field Name.'],
    [/^Database field is unavailable: ?(.*)$/,m=>none(m[1])?'No database field is chosen. Choose one in Field Name.':'The database has no value for the field '+quote(m[1])+'. Connect the database again, or choose another field.'],
    [/^Database connection is unavailable: (.*)$|^Data source (.*): database connection is unavailable or deleted\.$/,m=>'The database of the field '+quote(m[1]||m[2])+' is no longer connected. Connect it again, or choose another field.'],
    [/^Table record is unavailable: (\d+)$/,(m,document)=>document&&!document.database_connection&&!document.database_connections?.length?'No database table is connected to this label. Connect one, or choose another data source.':'The table has no record '+(Number(m[1])+1)+'. Check the records of the database, or choose another data source.'],
    [/^Table column is unavailable: (.*)$/,m=>none(m[1])?'No table field is chosen. Choose one in Field Name.':'The table has no field '+quote(m[1])+'. Choose another one in Field Name.'],
    [/: the object whose value it shows was deleted or is not on this label\.$/,(m,_document,source)=>source?.kind==='object'&&!source.config?.objectId?'No object is chosen. Choose one in Object Name.':(source?'The object whose value it shows was deleted or is not on this label.':m.input)+' Choose one in Object Name.'],
    [/^Circular (?:data source|source adapter dependency): (.*)$/,(m,document)=>loop(m[1],document)],
    [/^Unknown print job field: (.*)$/,m=>none(m[1])?'No print job field is chosen. Choose one in Field.':'Q-Label has no print job field '+quote(m[1])+'. Choose one in Field.'],
    [/^Printer clock is unavailable$/,()=>'Q-Label cannot read the clock of the printer. Set When Printer Clock Is Unavailable to Use Windows Clock.'],
    [/^Printer code template field has no runtime value: (.*)$/,m=>'The printer code template field '+(none(m[1])?'':quote(m[1])+' ')+'has no value. The program that sends the print job must give it one.'],
    [/^(?:Source|Phrase library|GS1 data|Picture artwork|Barcode artwork) requires prepared (?:data source )?input/,()=>'Q-Label is still reading this value. Check that its server or drive is connected.'],
    [/^Enter a (?:valid|finite) number$/,()=>'The value is not a number, or it is empty. Change the value, or choose another data type.'],
    [/^Range Checking: (Minimum|Maximum) is not (a .*)$/,m=>'The '+m[1]+' of Range Checking is not '+m[2]+'. Correct it.'],
    [/^The minimum range bound exceeds the maximum$/,()=>'The Minimum of Range Checking is greater than its Maximum. Correct one of them.'],
    [/^Offset amount is not a number$/,()=>'The amount that Offset adds is not a number, or it is empty. Correct it, or choose another source for it.'],
    [/^(?:Picture data requires a decoded image|Invalid picture data)$/,()=>'This is not a picture that Q-Label can read. Choose a picture file, or another data type.'],
    [/^RFID Encoder: Data must contain only hexadecimal digits/,()=>'An RFID tag takes hexadecimal digits only (0-9, A-F). Correct the value.'],
    [/^Numeric print conditions require numbers\.$/,()=>'Print when: The condition compares numbers, but the value is not a number, or it is empty. Change the value or the condition.'],
    [/^(?:Missing named source for Print when|Named source for Print when has no resolved value): /,()=>'Print when: The data source of the condition was deleted or is not on this label. Choose another one.'],
    [/^Object data must be numeric\.?$/,()=>'This object takes numbers only. Change the value.'],
    [/^Enter a valid date(?: or time)?$/,()=>'The value is not a date or time, or it is empty. Change the value, or choose another data type.'],
    [/^Hexadecimal requires a nonnegative safe integer$/,()=>'Hexadecimal takes whole numbers from 0 up only. Change the value, or choose another number format.'],
    [/^Roman numerals require an integer from 0 to 3999$/,()=>'Roman numerals take whole numbers from 0 to 3999 only. Change the value, or choose another number format.'],
    [/^Data exceeds the maximum number of characters$/,()=>'The value has too many characters. Shorten it, or change Number of Characters.'],
    [/^Data is below the minimum number of characters$/,()=>'The value has too few characters. Lengthen it, or change Number of Characters.'],
    [/^Data contains invalid characters$/,()=>'The value has characters that Character Filter does not allow. Change the value or the filter.'],
    [/^Data is outside the allowed range$/,()=>'The value is outside the limits of Range Checking. Change the value or the limits.'],
    [/^Offset (?:named|database|pct) value is unavailable: (.*)$/,m=>none(m[1])?'Choose the data source that Offset adds.':'Offset uses '+quote(m[1])+', which is not on this label. Choose another one.'],
    [/^Native condition source is unavailable: (.*)$/,m=>none(m[1])?'Choose the data source that Suppression reads.':'Suppression uses '+quote(m[1])+', which is not on this label. Choose another one.'],
    [/^Search text cannot be empty$|^Invalid regular expression: .*: (.*)$/,m=>m[1]?'Search and Replace has a wrong search text: '+m[1]+'. Correct it.':'Search and Replace has no search text. Type one.'],
    [/^Serialization value contains no characters from the selected sequence$/,()=>'The value has no digit or letter to count. Change the value or Serialization.'],
    [/^Compression requires Binary or Picture data$/,()=>'Compression needs the data type Binary or Picture. Change the data type, or turn Compression off.'],
    [/^(?:bwipp\.\w+#\d+: )?AI (\d+): (Too short|Too long)$/,m=>'GS1 ('+m[1]+'): the value is '+m[2].toLowerCase()+'. Correct it.'],
    [/^(?:bwipp\.\w+#\d+: )?AI (\d+): Not numeric$/,m=>'GS1 ('+m[1]+') takes digits only. Correct the value.'],
    [/^(?:bwipp\.\w+#\d+: )?AI (\d+): Bad checksum$/,m=>'GS1 ('+m[1]+'): the check digit is wrong. Correct the number.'],
    [/^(?:bwipp\.\w+#\d+: )?AI (\d+): Invalid (?:month|day|date)/,m=>'GS1 ('+m[1]+'): this is not a date. Write it as YYMMDD.'],
    [/^(?:bwipp\.\w+#\d+: )?AI (\d+): Unrecognised AI$/,m=>'GS1 has no Application Identifier '+m[1]+'. Choose another one.'],
    [/^Invalid Application Identifier$/,()=>'Choose a GS1 Application Identifier.'],
    [/^bwipp\.\w+#\d+: (?:The input data is too long|Maximum length exceeded.*)$|^The amount of data is too big to be stored in a QR Code$/,()=>'The data does not fit into this barcode. Shorten it.'],
    [/^bwipp\.\w+#\d+: (.*?)\.?$/s,m=>m[1]+'. Correct the value.'],
  ];
  // One reason in plain words, or null when it is not in the list.
  const unread='Named source for Print when cannot be read: ';
  function say(text,document,source){
    if(text.startsWith(unread)){
      // The name of the source can have any characters in it, so it is taken from the label.
      const rest=text.slice(unread.length),name=Object.values(document?.sourceDefinitions||{}).flatMap(definition=>[definition.name,definition.id]).filter(name=>name&&rest.startsWith(name+'. ')).sort((a,b)=>b.length-a.length)[0],reason=name?rest.slice(name.length+2):rest;
      return 'Print when: '+(say(reason,document,source)??reason);
    }
    const windows=systemError.exec(text);if(windows)return system[windows[1]](windows[2]);
    for(const [pattern,words] of table){const match=pattern.exec(text);if(match)return words(match,document,source);}
    return null;
  }
  // document and source (the definition that failed) are optional: they give the names behind the ids.
  function plain(message,document,source){
    const text=String(message??''),lines=text.split('\n');
    // Printing without the print window writes this word before the reason.
    if(text.startsWith('Error: '))return 'Error: '+plain(text.slice(7),document,source);
    // Printing joins the reasons of all objects. Each one is told by itself, and the same one is said once.
    if(lines.length>1){const told=lines.map(line=>say(line,document,source));if(told.some(line=>line!==null))return [...new Set(told.map((line,at)=>line??lines[at]))].join('\n').trim();}
    return say(text,document,source)??text;
  }
  // What only printing asks: a barcode of the Insert menu or an RFID tag that cannot hold its data, and a condition that cannot be compared.
  function refused(element,sources,data){
    const text=sources?.objects?.[element.id]?.text;
    if(text&&element.type!=='text'){const message=objectData()?.dataProblem({...element,label:''},text);if(message)return {message,definitionId:element.dataSourceRefs?.[0],drawn:element.type!=='rfid'};}
    if(sources&&element.print_when)try{rules().shouldPrintObject(element,{mode:'print',values:data});}catch(error){
      // A value that is asked for when the label is printed is still empty here.
      if(!/^Numeric/.test(error.message)||rules().conditionSources({elements:[element]}).every(id=>String(sources.definitions?.[id]?.text??'')!==''))return {message:error.message,printWhen:true};
    }
    return null;
  }
  const printed=(element,data)=>{try{return rules().shouldPrintObject(element,{mode:'print',values:data});}catch(_){return true;}};
  // An object of an old label has its fields in its text or in the cells of its table.
  const holdsData=element=>!!element.dataSourceRefs||[element.barcode_spec?.text??element.text,...(element.table_model?.values||[]).flat()].some(text=>/\{\{\s*[\w.\-]+\s*\}\}/.test(String(text??'')));

  // The objects of the label without a usable value, each with its reason. A value that is still being read counts too, so ask only when
  // '$qlabel.previewPending' is gone. printed: this record prints the object. handled: Error Handling says what is shown instead.
  // printOnly: nothing but printing refuses it. drawn: the barcode shows a red cross of its own. late: it is still being read.
  function find(document,data){
    const definitions=document?.sourceDefinitions||{},sources=data?.['$qlabel.sources'],failure=data?.['$qlabel.failure'],found=[];
    for(const [index,element] of (document?.elements||[]).entries()){
      if(element.enabled===false)continue;
      const own=sources?.diagnostics.find(problem=>problem.objectId===element.id)||(!sources&&failure&&holdsData(element)?{message:failure}:null);
      const condition=own||!sources?.diagnostics.some(problem=>problem.code==='print-when-source')?null:sources.diagnostics.find(problem=>problem.code==='print-when-source'&&rules().conditionSources({elements:[element]}).includes(problem.definitionId));
      const only=own||condition?null:refused(element,sources,data),problem=own||condition||only;if(!problem)continue;
      // The first place of the path is the object, the second one is its own data source, also when that one only shows another one.
      const refs=element.dataSourceRefs||[],source=refs.indexOf(String(problem.path?.[1]||'').split(':')[1]);
      const reason=plain(problem.message,document,definitions[problem.definitionId]),printWhen=!!condition||!!only?.printWhen;
      found.push({objectId:element.id,index,name:String(element.label||'').trim()||'Object '+(index+1),source:printWhen?-1:Math.max(source,refs.indexOf(problem.definitionId)),definitionId:problem.definitionId,printWhen,message:printWhen&&!reason.startsWith('Print when: ')?'Print when: '+reason:reason,
        printed:printed(element,data),handled:!!sources&&!!own&&['hide','placeholder'].includes(element.error_handling?.action),printOnly:!!only,drawn:!!only?.drawn,late:/ requires prepared /.test(problem.message)});
    }
    return found;
  }
  // What the user did not have before: an object that had the same problem already is not asked about again.
  // A value that is or was late gives no reason of its own, so there the data source decides. same(id): it was not changed.
  const fresh=(problems,before,same=()=>true)=>problems.filter(problem=>!before.some(known=>known.objectId===problem.objectId&&(known.late||problem.late?same(problem.definitionId):known.message===problem.message)));
  // What an export would show wrong. indices: the objects that it contains. What only printing refuses is not in it, or stops it with its own reason.
  const exported=(problems,indices)=>problems.filter(problem=>!problem.handled&&!problem.printOnly&&(!indices||indices.includes(problem.index)));

  const LISTED=8;
  function describe(problems,action='Close'){
    const one=problems.length===1,listed=problems.slice(0,LISTED),more=problems.length-listed.length;
    return {
      title:one?'The value of '+quote(problems[0].name)+' cannot be used':problems.length+' values cannot be used',
      items:[...listed.map(problem=>(one?'':problem.name+': ')+problem.message),...(more?['and '+more+' more']:[])],
      note:action==='Close'?(one?'The data source is kept.':'The data sources are kept.')+(problems.some(problem=>problem.printed!==false)?' The label cannot be printed until '+(one?'this value':'these values')+' can be used.':''):'The export would show the old value or an empty place instead.',
      confirmLabel:action+' anyway',cancelLabel:'Go back and fix',
    };
  }
  const describeUnsaved=message=>({title:'The last changes cannot be saved',items:[message],note:'',confirmLabel:'Close without saving',cancelLabel:'Go back and fix'});

  // The mark of the design view: a red frame with a cross on the object, below its handles. It takes no clicks, and pointing at the object says the reason.
  function mark(group,message){
    const make=(tag,attributes,parent)=>{const node=group.ownerDocument.createElementNS('http://www.w3.org/2000/svg',tag);for(const name of Object.keys(attributes))node.setAttribute(name,attributes[name]);parent?.append(node);return node;};
    const part=name=>[...group.children].filter(node=>node.classList.contains(name)),areas=part('hit'),frame=part('hover-outline')[0]||areas[0];if(!areas.length)return;
    for(const area of areas)make('title',{},area).textContent=message;
    const number=name=>Number(frame.getAttribute(name))||0,span=(a,b)=>[Math.min(number(a),number(b)),Math.abs(number(a)-number(b))];
    // A line has two ends instead of a frame.
    const [[x,width],[y,height]]=frame.localName==='line'?[span('x1','x2'),span('y1','y2')]:[[number('x'),number('width')],[number('y'),number('height')]],turn=frame.getAttribute('transform')||'',angle=Number(/^rotate\((-?[\d.]+)/.exec(turn)?.[1])||0;
    const cx=x+width/2,cy=y+height/2,r=Math.max(.8,Math.min(2,Math.min(width,height)*.325)),arm=r*.4;
    const badge=make('g',{class:'source-problem-badge','pointer-events':'none',...(turn?{transform:turn}:{})});
    make('rect',{x,y,width,height},badge);make('circle',{cx,cy,r},badge);
    make('path',{d:`M${cx-arm} ${cy-arm}L${cx+arm} ${cy+arm}M${cx+arm} ${cy-arm}L${cx-arm} ${cy+arm}`,'stroke-width':r*.3,...(angle?{transform:`rotate(${-angle} ${cx} ${cy})`}:{})},badge);
    areas.at(-1).after(badge);
  }

  // Resolves true to go on, false to go back. Also when something else closes the window or the one below it, so nobody waits for ever.
  function ask(notice,doc){
    if(!doc?.body)return Promise.resolve(true);
    return new Promise(resolve=>{
      const make=(tag,text,css,parent)=>{const node=doc.createElement(tag);node.textContent=text;node.style.cssText=css;parent?.append(node);return node;};
      const dialog=make('dialog','','border:1px solid var(--border,#d8dee6);border-radius:10px;padding:0;max-width:480px;width:calc(100vw - 48px);box-shadow:0 18px 50px rgba(15,23,42,.35);font:13px/1.45 "Segoe UI",system-ui,sans-serif;color:var(--text,#1f2937);background:var(--card,#fff)');
      dialog.className='source-problem-dialog';dialog.setAttribute('role','alertdialog');dialog.setAttribute('aria-labelledby','sourceProblemTitle');dialog.setAttribute('aria-describedby','sourceProblemText');
      const body=make('div','','padding:18px 20px 8px',dialog);make('div',notice.title,'font-size:15px;font-weight:600;color:'+(doc.body.classList.contains('dark')?'#f87171':'var(--err,#b91c1c)')+';margin-bottom:8px;overflow-wrap:anywhere',body).id='sourceProblemTitle';
      const text=make('div','','',body);text.id='sourceProblemText';const list=make('div','','max-height:40vh;overflow:auto',text);
      for(const item of notice.items)make('p',item,'margin:0 0 8px;overflow-wrap:anywhere;white-space:pre-line',list);
      if(notice.note)make('p',notice.note,'margin:0 0 8px',text);
      const bar=make('div','','display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:8px;padding:10px 16px 16px',dialog);
      const button=(label,key,shortcut,main)=>{
        const node=make('button','','box-sizing:border-box;display:flex;align-items:center;justify-content:center;gap:6px;width:100%;min-height:36px;padding:6px 8px;border-radius:6px;cursor:pointer;font:inherit;white-space:nowrap;'+(main?'background:#15803d;border:1px solid #15803d;color:#fff':'background:var(--card,#fff);border:1px solid var(--border,#cbd5e1);color:inherit'),bar);
        node.type='button';node.setAttribute('aria-keyshortcuts',shortcut);make('span',label,'',node);
        make('kbd',key,'flex:none;padding:1px 5px;border:0;border-radius:4px;font:600 11px/1.5 "Segoe UI",system-ui,sans-serif;color:inherit;background:'+(main?'rgba(255,255,255,.19)':'color-mix(in srgb,currentColor 10%,transparent)'),node).setAttribute('aria-hidden','true');
        return node;
      };
      const go=button(notice.confirmLabel,'Ctrl+Enter','Control+Enter',false),back=button(notice.cancelLabel,'Enter','Enter',true);
      let settled=false;const finish=value=>{if(settled)return;settled=true;if(dialog.open)dialog.close?.();dialog.remove();resolve(value);};
      go.onclick=()=>finish(true);back.onclick=()=>finish(false);
      dialog.addEventListener('cancel',event=>{event.preventDefault();finish(false);});dialog.addEventListener('close',()=>finish(false));
      dialog.addEventListener('keydown',event=>{if(event.key!=='Enter'||event.altKey||event.shiftKey||event.metaKey||event.isComposing)return;event.preventDefault();event.stopPropagation();if(!event.repeat)(event.ctrlKey?go:back).click();},true);
      doc.body.append(dialog);if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');back.focus();
    });
  }
  return {plain,find,fresh,exported,describe,describeUnsaved,mark,ask};
});
