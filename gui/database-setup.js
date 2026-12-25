(function(){
  'use strict';
  const api=window.DatabaseImport;
  const dialog=document.createElement('dialog');dialog.id='databaseSetupDialog';
  dialog.innerHTML='<header><div><strong>Connect label data</strong><small>Choose a source, review records, then add fields to your label.</small></div><button type="button" class="db-close" aria-label="Close">×</button></header><ol class="db-steps"><li>Source type</li><li>File & table</li><li>Fields</li></ol><main></main><p class="db-error" role="alert"></p><footer><button type="button" class="db-cancel">Cancel</button><span></span><button type="button" class="db-back">Back</button><button type="button" class="db-next">Next</button><button type="button" class="db-finish">Add fields</button></footer>';
  document.body.append(dialog);
  const q=selector=>dialog.querySelector(selector);
  const hiddenTypes=new Set(['import','quickbooks-online','sap-idoc','sap-hana','oracle','firebird','db2','informix','mysql','mariadb','postgresql']);
  for(const [selector,name,path] of [['.db-back','arrow-left','M19 12H5m6-6-6 6 6 6'],['.db-next','arrow-right','M5 12h14m-6-6 6 6-6 6']]){
    q(selector).insertAdjacentHTML('afterbegin',`<svg data-icon="${name}" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${path}"/></svg>`);
  }
  let state,file=null,busy=false,epoch=0,onComplete=null,wizardMode='replace';
  let nativeFlow=null,nativeRequest=null;const availability={};
  const nativeTypes=window.DatabaseProviderTypes.nativeTypes;
  const isNativeType=()=>nativeTypes.includes(state?.type);
  function releaseNative(){const previous=staged;staged=null;stageActive=null;if(previous)void previous.dispose();const request=nativeRequest;nativeRequest=null;if(request)void window.zebra?.database?.dispose(request).catch(()=>{});}
  async function connectNative(){
    if(!nativeFlow?.isValid())return;
    if(lazyAvailable()){state.nativeDraft=nativeFlow.readConfig();await loadMetadata(false,state.nativeDraft,nativeFlow.publicConfig());return;}
    const config=nativeFlow.readConfig(),publicConfig=nativeFlow.publicConfig(),type=state.type,token=++epoch;
    state.nativeDraft=config;busy=true;controls();error();
    const request={sessionId:'wizard-native-'+Date.now()+'-'+token,generation:token,typeId:type,config};releaseNative();nativeRequest=request;
    try{
      const result=await window.zebra.database.open(request);
      if(token!==epoch||!dialog.open)return;
      if(!result.ok)throw Error(result.error?.message||'Could not connect to the database.');
      const sourceLabel=config.server&&config.database?`${config.server} / ${config.database}`:config.dsn||config.fileDsn||config.provider||(type==='oledb'?'OLE DB Connection':'ODBC Connection');
      state.load(result.data.tables,sourceLabel);state.providerOptions=publicConfig;state.filePath=null;state.next();render();
    }catch(err){if(token===epoch&&dialog.open)error(err);}
    finally{await window.zebra.database.dispose(request).catch(()=>{});if(nativeRequest===request)nativeRequest=null;if(token===epoch){busy=false;controls();}}
  }

  const lazyAvailable=()=>!!(window.DatabaseTableSelection&&window.zebra?.database?.inspect);
  let staged=null,stageActive=null,commitInProgress=false;
  const closeDialog=dialog.close.bind(dialog);
  dialog.close=(...args)=>{if(!commitInProgress)closeDialog(...args);};
  function stageTables(){return staged.tables.map(table=>({...table,name:window.DatabaseTableSelection.displayName(table),sourceName:table.name,columns:[],rows:[]}));}
  async function stagePreview(id){
    const current=staged,token=++epoch;stageActive=id;state.columns=[];busy=true;controls();error();
    try{const result=await current.preview(id);if(!result||token!==epoch||current!==staged||!dialog.open)return;const index=state.tables.findIndex(t=>t.id===id);if(index<0)return;state.tables[index]={...state.tables[index],...result,name:state.tables[index].name};state.tableIndex=index;state.columns=[...result.columns];renderSourceResults();}
    catch(err){if(token===epoch&&dialog.open)error(err);}finally{if(token===epoch){busy=false;controls();}}
  }
  function renderStaged(host){
    host.replaceChildren();host.append(el('h2','Choose tables'),el('p','Select the tables to keep. Preview is temporary; Finish reads every selected record.'));
    const choices=el('div');choices.className='db-table-choices';
    for(const table of staged.tables){const box=el('input');box.type='checkbox';box.dataset.tableId=table.id;box.checked=staged.selectedIds.includes(table.id);box.disabled=busy;
      box.onchange=()=>{const ids=[...choices.querySelectorAll('input:checked')].map(b=>b.dataset.tableId);staged.select(ids);state.columns=[];stageActive=box.checked?table.id:ids[0]||null;if(stageActive)void stagePreview(stageActive);else{epoch++;renderSourceResults();controls();}};
      const item=label([table.catalog,table.schema,table.name].filter(Boolean).join(' / '),box);item.className='db-check';choices.append(item);
    }host.append(choices);
    if(staged.selectedIds.length){const select=el('select');select.name='table';for(const table of state.tables.filter(t=>staged.selectedIds.includes(t.id))){const option=el('option',table.name);option.value=table.id;select.append(option);}select.value=stageActive||staged.selectedIds[0];select.disabled=busy;select.onchange=()=>void stagePreview(select.value);host.append(label('Preview table',select));}
    if(stageActive&&state.columns.length)preview(host);
  }
  async function selectTextFile(){
    const type=state.type,token=++epoch;busy=true;controls();error();
    try{
      const result=await window.zebra.database.selectFile({typeId:type});
      if(token!==epoch||!dialog.open||state.type!==type)return;
      if(result.canceled)return;if(!result.ok)throw Error(result.error?.message||'Could not select the data file.');
      releaseNative();state.tables=[];state.columns=[];state.tableIndex=0;
      state.filePath=result.filePath;state.fileName=result.fileName;state.nativeFile=true;state.importOptions=importOptions();state.providerOptions=null;file=null;
      renderSourceResults();busy=false;controls();await loadMetadata(false);
    }catch(err){if(token===epoch&&dialog.open)error(err);}finally{if(token===epoch){busy=false;controls();}}
  }
  // One <product> in XML is a field, two are records: the reader is told which tables the XML source that is replaced has, so they keep their names. Not a setting: the label does not keep it.
  function readerOptions(options){
    const replaced=wizardMode==='add'||state.type!=='xml'?null:editing?.database_connection;if(replaced?.type!=='xml')return options;
    const ids=replaced.providerOptions?.selection?.tableIds,retained=(replaced.tables||[]).filter(table=>(!ids?.length||ids.includes(table.id||table.tableId))&&Array.isArray(table.columns)).map(table=>({name:table.sourceName||table.name,columns:[...table.columns]}));
    return retained.length?{...options,retainRecordTables:retained}:options;
  }
  async function loadMetadata(pick=false,config=null,publicConfig=null){
    if(pick&&state.type==='text'&&typeof window.zebra?.database?.selectFile==='function')return selectTextFile();
    const type=state.type,options=importOptions();releaseNative();const token=++epoch;busy=true;state.tables=[];state.columns=[];controls();error();let result,adopted=false;
    if(type==='text'){state.importOptions=options;renderSourceResults();}
    const request={sessionId:'wizard-'+Date.now()+'-'+token,generation:token,typeId:type,config:config||{filePath:state.filePath,options:readerOptions(options)}};
    if(!pick)nativeRequest=request;
    try{
      result=pick?await window.zebra.database.pick({typeId:type,options:readerOptions(options),metadataOnly:true}):await window.zebra.database.inspect(request);
      if(token!==epoch||!dialog.open)return;if(result.canceled)return;if(!result.ok)throw Error(result.error?.message||'Could not inspect this source.');
      staged=window.DatabaseTableSelection.createSelection({database:window.zebra.database});staged.attach(result.data,result.sessionId?result:request);adopted=true;nativeRequest=null;
      state.tables=stageTables();state.tableIndex=0;state.fileName=result.data.fileName||state.fileName||config?.database||config?.dsn||'Database';state.filePath=result.data.filePath||state.filePath;state.nativeFile=!isNativeType();state.importOptions=options;state.providerOptions=publicConfig||null;stageActive=staged.selectedIds[0]||null;file=null;
      busy=false;render();if(stageActive)await stagePreview(stageActive);
      if(epoch===token+1&&config&&stageActive&&state.columns.length&&dialog.open){state.next();render();}
    }catch(err){if(token===epoch&&dialog.open)error(type==='text'&&state.filePath?new Error((err.message||'Could not read the text file.')+' Review Encoding, delimiter, column names and fixed field widths, and check that the file is available.'):err);}finally{if(!adopted&&result?.sessionId)await window.zebra.database.dispose(result).catch(()=>{});if(nativeRequest===request)nativeRequest=null;if(token===epoch){busy=false;controls();}}
  }

  function renderNative(main){
    nativeFlow=window.DatabaseNativeFlow.mount(main,{typeId:state.type,availability:availability[state.type],initial:state.nativeDraft||{},onChange:()=>{epoch++;releaseNative();busy=false;state.nativeDraft=nativeFlow?.readConfig()||{};state.tables=[];state.columns=[];controls();},pickFile:()=>window.zebra.database.pickConnectionFile(state.type),discoverServers:()=>window.zebra.database.discoverServers?.()||Promise.resolve({servers:[]}),cancelLookup:request=>window.zebra.database.cancelLookup?.(request),listDatabases:async(config,lookup)=>{const result=await window.zebra.database.listDatabases({...lookup,typeId:state.type,config});if(!result.ok)throw Error('Could not list databases.');return result.data;}});
  }
  async function detectNative(token){
    const cache=window.DatabasePrerequisites;
    if(cache){
      const update=()=>{
        for(const type of nativeTypes){const status=cache.get(type);if(status)availability[type]=status;}
        if(token===epoch&&dialog.open&&state.step===0){
          const focused=document.activeElement?.dataset?.type;render();
          if(focused)q(`[data-type="${focused}"]`)?.focus();
        }
      };
      update();await cache.start();update();return;
    }
    if(!window.zebra?.database?.detect||!window.DatabaseNativeFlow)return;
    await Promise.all(nativeTypes.map(async type=>{try{availability[type]=await window.zebra.database.detect(type);}catch{availability[type]={available:false};}}));
    if(token===epoch&&dialog.open&&state.step===0)render();
  }

  const el=(tag,text)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;return node;};
  const iconSrc=id=>(window.DatabaseTypeIcons?.src(id)||`assets/database-types/${id}.png`);
  const navigationStyle=document.createElement('style');navigationStyle.textContent='#databaseSetupDialog footer .db-back,#databaseSetupDialog footer .db-next{display:inline-flex;align-items:center;justify-content:center;gap:8px}#databaseSetupDialog footer .db-back>svg,#databaseSetupDialog footer .db-next>svg{display:block;width:16px!important;height:16px!important;flex:0 0 16px;color:inherit!important;stroke:currentColor}'
    +'#databaseSetupDialog footer{display:flex!important;flex-direction:row;justify-content:flex-end;align-items:center;gap:8px}#databaseSetupDialog footer>span{display:none!important}'
    +'#databaseSetupDialog footer .db-back{order:1}#databaseSetupDialog footer .db-next{order:2}#databaseSetupDialog footer .db-finish{order:3}#databaseSetupDialog footer .db-cancel{order:4;margin-left:8px}'
    +'#databaseSetupDialog footer button{min-width:75px;height:23px;padding:0 10px;border:1px solid #adadad;border-radius:2px;background:#e1e1e1;color:#000;font:12px "Segoe UI",Arial,sans-serif;box-shadow:none}'
    +'#databaseSetupDialog footer button:hover:not(:disabled),#databaseSetupDialog footer button:focus-visible{background:#e5f1fb!important;border:1px solid #0078d7!important;color:#000!important;border-radius:2px!important;opacity:1!important}#databaseSetupDialog footer button:active:not(:disabled){background:#cce4f7!important;border-color:#005499!important}#databaseSetupDialog footer button:disabled{background:#cccccc!important;border:1px solid #bfbfbf!important;color:#838383!important;opacity:1!important;cursor:default}'
    +'#databaseSetupDialog footer .db-cancel>svg,#databaseSetupDialog footer .db-back>svg,#databaseSetupDialog footer .db-next>svg{display:none!important}'
    +'#databaseSetupDialog footer .db-back::before{content:"< "}#databaseSetupDialog footer .db-next::after{content:" >"}#databaseSetupDialog footer button[hidden]{display:none!important}';document.head.append(navigationStyle);
  function error(err){q('.db-error').textContent=err?.message||'';}
  function preview(host){
    const selected=state.tables[state.tableIndex];if(!selected)return;
    const wrap=el('div');wrap.className='db-preview';const table=el('table'),head=el('thead'),tr=el('tr');selected.columns.forEach(c=>tr.append(el('th',c)));head.append(tr);table.append(head);const body=el('tbody');
    selected.rows.slice(0,10).forEach(record=>{const row=el('tr');selected.columns.forEach(c=>row.append(el('td',record[c]??'')));body.append(row);});table.append(body);wrap.append(table);host.append(el('p',staged?`Preview: showing ${Math.min(10,selected.rows.length)} records · ${selected.columns.length} fields${selected.hasMore?' · more records available':''}. Finish reads the complete selected data.`:`${selected.rows.length} records · ${selected.columns.length} fields · showing first 10 records`),wrap);
  }
  function controls(){dialog.querySelectorAll('.db-native-browse,.db-table-choices input,[name=table]').forEach(input=>input.disabled=busy);q('.db-cancel').disabled=commitInProgress;q('.db-close').disabled=commitInProgress;q('.db-back').disabled=busy||state.step===0;q('.db-next').hidden=state.step===2;q('.db-next').disabled=busy||!state.type||(state.step===1&&(staged?(!staged.selectedIds.length||!state.columns.length):(isNativeType()?!nativeFlow?.isValid():!state.tables.length)));q('.db-finish').hidden=state.step!==2;q('.db-finish').disabled=busy||state.step!==2||!state.columns.length;dialog.querySelectorAll('.db-steps li').forEach((n,i)=>{n.classList.toggle('active',i===state.step);n.setAttribute('aria-current',i===state.step?'step':'false');});}
  function importOptions(){
    const options={encoding:q('[name=encoding]')?.value||(['text','xml'].includes(state.type)?'auto':'utf-8'),delimiter:q('[name=delimiter]')?.value||'auto',headers:q('[name=headers]')?.checked!==false};
    if(state.type==='text'&&q('[name=widths]'))state.textWidths=q('[name=widths]').value;
    if(q('[name=textFormat]')?.value==='fixed')options.widths=(q('[name=widths]')?.value||'').split(',').map(Number);
    return options;
  }
  async function loadNative(pick=false){
    if(pick&&busy)return;
    if(lazyAvailable())return loadMetadata(pick);
    const token=++epoch,type=state.type,options=importOptions();busy=true;controls();error();
    let result;
    try{
      result=pick?await window.zebra.database.pick({typeId:type,options:readerOptions(options)}):await window.zebra.database.open({sessionId:'wizard-'+Date.now()+'-'+token,generation:token,typeId:type,config:{filePath:state.filePath,options:readerOptions(options)}});
      if(token!==epoch||!dialog.open)return;
      if(result.canceled)return;
      if(!result.ok)throw Error(result.error?.message||'Could not load the database file.');
      state.load(result.data.tables,result.data.fileName||state.fileName);state.filePath=result.data.filePath||state.filePath;state.nativeFile=true;state.importOptions=options;file=null;renderSourceResults();
    }catch(err){if(token===epoch&&dialog.open)error(err);}
    finally{if(result?.sessionId)await window.zebra.database.dispose(result).catch(()=>{});if(token===epoch){busy=false;controls();}}
  }
  async function load(){
    if(state.type==='text'&&state.step===1)state.importOptions=importOptions();
    if(state.nativeFile&&window.zebra?.database)return loadNative();
    if(!file)return;const token=++epoch;busy=true;state.tables=[];state.columns=[];controls();error();
    try{
      const options=importOptions();state.importOptions=options;state.filePath=file.path||null;const tables=await api.importFile(state.type,new Uint8Array(await file.arrayBuffer()),options);
      if(token!==epoch||!dialog.open)return;state.load(tables,file.name);renderSourceResults();
    }catch(err){if(token===epoch)error(err);}finally{if(token===epoch){busy=false;controls();}}
  }
  function selectControl(name,choices){const select=el('select');select.name=name;for(const [value,label]of choices){const option=el('option',label);option.value=value;select.append(option);}select.onchange=()=>{updateTextFormatControls();return load();};return select;}
  function updateTextFormatControls(){
    const encoding=q('[name=encoding]'),widths=q('[name=widths]'),delimiter=q('[name=delimiter]');if(!encoding||!widths||!delimiter)return;
    const fixed=q('[name=textFormat]')?.value==='fixed';
    widths.disabled=!fixed;widths.closest('label').hidden=!fixed;delimiter.disabled=fixed;delimiter.closest('label').hidden=fixed;
    const help=q('.db-text-encoding-help');if(help)help.textContent=encoding.value==='auto'?'Auto uses a UTF-8 or UTF-16 BOM; files without a BOM use UTF-8. For Thai legacy files, choose Windows-874.':'The selected encoding is used exactly as chosen. Change it to retry the same file; use Auto for Unicode BOM files.';
  }
  function mountTextSettings(main){
    const settings=el('div');settings.className='db-settings';
    const encoding=selectControl('encoding',[['auto','Automatic (BOM / UTF-8)'],['utf-8','UTF-8'],['utf-16le','UTF-16 LE'],['utf-16be','UTF-16 BE'],['windows-874','Thai Windows-874'],['windows-1252','Western Windows-1252']]);encoding.setAttribute('aria-describedby','dbTextEncodingHelp');
    settings.append(label('Encoding',encoding),label('Delimiter',selectControl('delimiter',[['auto','Detect automatically'],[',','Comma'],[';','Semicolon'],['\t','Tab'],['|','Pipe']])));
    const checkbox=el('input');checkbox.type='checkbox';checkbox.name='headers';checkbox.checked=true;checkbox.onchange=load;const headerLabel=label('First row contains column names',checkbox);headerLabel.className='db-check';
    settings.append(headerLabel,label('Text format',selectControl('textFormat',[['delimited','Delimited'],['fixed','Fixed width']])));
    const widths=el('input');widths.name='widths';widths.placeholder='Field widths, e.g. 8,20,10';widths.value=state.textWidths||'';widths.onchange=load;settings.append(label('Fixed field widths',widths));
    const help=el('p');help.id='dbTextEncodingHelp';help.className='db-text-encoding-help';main.append(settings,help);
  }
  function label(text,input){const node=el('label',text);node.append(input);return node;}
  function renderSelectedFile(host){if(state.type!=='text'||!state.filePath)return;const selected=el('p','Selected file: '+state.fileName);selected.className='db-selected-file';selected.setAttribute('role','status');host.prepend(selected);}
  function renderSourceResults(){const host=q('.db-source-results');if(!host)return;if(staged){renderStaged(host);renderSelectedFile(host);return;}host.replaceChildren();renderSelectedFile(host);if(!state.tables.length)return;const select=el('select');select.name='table';state.tables.forEach((table,i)=>{const option=el('option',table.name);option.value=String(i);select.append(option);});select.value=String(state.tableIndex);select.onchange=()=>{state.chooseTable(Number(select.value));renderSourceResults();};host.append(label('Worksheet / record element',select));preview(host);}
  function render(){
    q('.db-finish').textContent='Add fields';const sqlWizardStep=state.step===1&&['sqlserver','azure-sql'].includes(state.type);q('header strong').textContent=sqlWizardStep?'Database Setup Wizard':'Connect label data';q('header small').textContent=sqlWizardStep?'': 'Choose a source, review records, then add fields to your label.';q('header small').hidden=sqlWizardStep;const main=q('main');main.replaceChildren();nativeFlow=null;error();
    if(state.step===0){main.append(el('h2','Choose your data source'));const list=el('div');list.className='db-types';for(const type of api.types.filter(t=>!hiddenTypes.has(t.id))){const b=el('button');b.type='button';b.dataset.type=type.id;b.disabled=!type.supported&&!(type.id==='access'&&window.zebra?.importAccess)&&!availability[type.id]?.available&&!nativeTypes.includes(type.id);b.setAttribute('aria-pressed',String(state.type===type.id));b.title=availability[type.id]?.reason||type.description;const icon=el('span');icon.className='db-type-icon';const image=el('img');image.dataset.icon=type.id;image.src=iconSrc(type.id);image.alt='';image.width=32;image.height=32;image.decoding='async';icon.append(image);const copy=el('span');copy.append(el('strong',type.name),el('small',availability[type.id]?.available===false?availability[type.id].reason||type.description:type.description));b.append(icon,copy);const choose=()=>{if(b.disabled)return;epoch++;releaseNative();if(['access',...nativeTypes].includes(type.id)){state.type=type.id;state.tables=[];state.columns=[];state.nativeDraft={};state.providerOptions=null;}else state.select(type.id);file=null;state.filePath=null;state.providerOptions=null;state.nativeDraft={};state.nativeFile=false;error();list.querySelectorAll('button').forEach(option=>option.setAttribute('aria-pressed',String(option===b)));controls();};b.onclick=choose;b.ondblclick=event=>{event.preventDefault();choose();if(b.disabled||driverMissing())return;try{state.next();render();}catch(err){error(err);}};list.append(b);}main.append(list);}
    else if(state.step===1&&staged&&isNativeType()){const host=el('div');host.className='db-source-results';main.append(host);renderStaged(host);const settings=el('button','Connection settings…');settings.type='button';settings.onclick=()=>{epoch++;releaseNative();state.tables=[];state.columns=[];render();};main.append(settings);}
    else if(state.step===1&&isNativeType()){renderNative(main);}
    else if(state.step===1){main.append(el('h2','Load and review records'));const input=el('input');input.type='file';input.accept=api.types.find(t=>t.id===state.type).accept||'.mdb,.accdb';input.setAttribute('aria-label','Choose database file');input.onchange=()=>{file=input.files[0];state.nativeFile=false;void load();};if(window.zebra?.database){const browse=el('button','Browse database file…');browse.type='button';browse.className='db-native-browse';browse.onclick=()=>void loadNative(true);main.append(browse);}else if(state.type==='access'){const browse=el('button','Browse Access database…');browse.type='button';browse.className='db-native-browse';browse.onclick=async()=>{const token=++epoch;busy=true;controls();error();try{const result=await window.zebra.importAccess();if(token!==epoch||!dialog.open)return;if(result.error)throw Error(result.error);if(!result.canceled){state.load(result.tables,result.fileName);state.filePath=result.filePath;renderSourceResults();}}catch(err){if(token===epoch&&dialog.open)error(err);}finally{if(token===epoch){busy=false;controls();}}};main.append(browse);}else main.append(label('Data file',input));if(state.type==='text')mountTextSettings(main);const results=el('div');results.className='db-source-results';main.append(results);renderSourceResults();}
    else{main.append(el('h2','Choose fields to add'));const settings=el('div');settings.className='db-settings';const prefix=el('input');prefix.name='prefix';prefix.placeholder='Optional, e.g. product_';settings.append(label('Field prefix',prefix));const mode=selectControl('row',[['auto','Advance with each printed page'],['0','Use the first record']]);mode.onchange=null;settings.append(label('Record selection',mode));main.append(settings);const fields=el('div');fields.className='db-fields';for(const column of state.tables[state.tableIndex].columns){const checkbox=el('input');checkbox.type='checkbox';checkbox.checked=state.columns.includes(column);checkbox.dataset.column=column;checkbox.onchange=()=>{state.columns=[...fields.querySelectorAll('input:checked')].map(n=>n.dataset.column);controls();tellMissing();};const name=label(column,checkbox);name.className='db-check';fields.append(name);}main.append(fields);if(wizardMode!=='add'){const missing=el('p');missing.className='db-missing';missing.setAttribute('role','status');main.append(missing);}prefix.oninput=tellMissing;tellMissing();preview(main);}
    if(state.step===1&&state.importOptions){for(const name of ['encoding','delimiter']){const input=q('[name='+name+']');if(input)input.value=state.importOptions[name]??input.value;}const headers=q('[name=headers]');if(headers)headers.checked=state.importOptions.headers!==false;const widths=q('[name=widths]');if(widths&&state.importOptions.widths){widths.value=state.textWidths??state.importOptions.widths.join(',');q('[name=textFormat]').value='fixed';}}
    updateTextFormatControls();controls();
  }
  // Tells before Finish which fields on the label would print nothing, and which would print another column. It only tells, so a label that cannot be read does not stop the wizard.
  function tellMissing(){
    const line=q('.db-missing');if(!line)return;let imported={},lost=[],moved=[];
    try{if(state.columns.length)imported=state.finish({prefix:q('[name=prefix]').value},{});}catch{}
    try{const plan=planFields(editing,imported);lost=plan.lost.filter(field=>field.used);moved=plan.moved.filter(field=>field.used&&header(field.column)!==header(field.now));}catch{}
    const parts=[...moved.map(({name,column,now})=>`${name} now shows the column ${now} instead of ${column}.`),...(lost.length?['Used on this label but not in this file: '+lost.map(({name,column})=>column==null||column===name?name:`${name} (${column})`).join(', ')]:[])];
    line.hidden=!parts.length;line.textContent=parts.join(' ');
  }
  function close(){if(commitInProgress)return;epoch++;busy=false;releaseNative();if(state?.nativeDraft)state.nativeDraft.password='';dialog.close();}
  dialog.addEventListener('close',()=>{if(dialog.open)return;epoch++;busy=false;releaseNative();if(state?.nativeDraft)state.nativeDraft.password='';});
  q('.db-cancel').onclick=q('.db-close').onclick=close;dialog.addEventListener('cancel',event=>{if(commitInProgress){event.preventDefault();return;}epoch++;busy=false;});
  q('.db-back').onclick=()=>{epoch++;staged?.invalidate();busy=false;state.back();render();};const driverMissing=()=>{if(state.step!==0||!nativeTypes.includes(state.type))return false;const info=availability[state.type];if(info?.available!==false)return false;error(new Error((info.reason||'The required driver is not installed.')+' Install the driver, then choose this data source again.'));return true;};// Choosing a file-based source and pressing Next opens its file dialog right away instead of showing another Browse step.
  const openFilePicker=()=>{const browse=dialog.querySelector('.db-native-browse');if(browse){browse.click();return;}const input=dialog.querySelector('input[type=file]');if(input)input.click();};
  q('.db-next').onclick=()=>{if(driverMissing())return;if(state.step===1&&staged){try{state.next();render();}catch(err){error(err);}return;}if(state.step===1&&isNativeType()){void connectNative();return;}const fromSource=state.step===0;try{state.next();render();if(fromSource&&state.step===1&&!state.filePath&&!file)openFilePicker();}catch(err){error(err);}};
  const hasLatin=column=>/[A-Za-z]/.test(String(column).normalize('NFKC'));
  // People write one header with other case, spaces, _ and -. Every other sign has a meaning: Price ($) and Price (€), 1.5L and 15L are different columns. So has a break between two digits: 1-2in and 12in.
  const typography=value=>String(value).replace(/[‘’]/g,"'").replace(/ำ/g,'ํา').normalize('NFC');
  const header=value=>typography(value).toLowerCase().replace(/[\s_-]+/g,(gap,at,text)=>/\d/.test(text[at-1])&&/\d/.test(text[at+gap.length])?' ':'');
  // The wizard made this name from the header, with or without a prefix.
  const madeFrom=(name,column)=>{const plain=String(column).normalize('NFKC').replace(/[^A-Za-z0-9_.-]/g,'_').replace(/^[^A-Za-z]+/,'field_');return name===plain||name.endsWith(plain)&&/[_.\-]/.test(name[name.length-plain.length-1]);};
  // A field name says which column it is when it ends with the header. A name by place (Field_2, field_) fits any column, and a name loses the Thai part of a header and the digits before its first letter: 250ml and 500ml are both field_ml. It loses signs too, so a name made from a header with signs says nothing more than that header.
  const nameSays=(name,old)=>!/field_\d*(_\d+)?$/i.test(name)&&!(/[^\p{L}\p{M}\p{N}\s_-]/u.test(old)&&(madeFrom(name,old)||madeFrom(name.replace(/_\d+$/,''),old)));
  const sameColumn=(name,old,column)=>hasLatin(column)&&(header(old)===header(column)||header(name).endsWith(header(column))&&nameSays(name,old));
  // Which fields of the label each chosen column fills, the fields among them that change their column, and the fields that are left without a column.
  function planFields(document,imported){
    const adding=wizardMode==='add',replaced=adding?{}:document.database_connection||{},sources=document.data_sources||{},columns=new Set(state.tables[state.tableIndex].columns),chosen=new Set(Object.values(imported).map(source=>source.column)),used=window.SourceModel?.usedFields(document)||new Set();
    const connected=new Set([...(document.database_connections||[]),document.database_connection].map(connection=>connection?.id)),columnOfAlias=new Map(Object.entries(replaced.fieldAliases||{}).map(([column,alias])=>[alias,column]));
    const fields=[...Object.entries(replaced.fields||{}).filter(([name])=>sources[name]?.category==='Database Fields').map(([name,column])=>({name,column:columnOfAlias.get(column)??column,alias:column,former:sources[name].formerColumn})),
      // A missing field comes back too. It waits for its own connection, and for any file when that connection was deleted.
      ...Object.entries(sources).filter(([name,source])=>source?.type==='database-missing'&&!Object.hasOwn(replaced.fields||{},name)&&(!connected.has(source.connectionId)||!adding&&source.connectionId===replaced.id)).map(([name,{column,connectionId,formerColumn}])=>({name,column,former:formerColumn,deleted:!connected.has(connectionId)||connectionId==null}))];
    const names=new Map(),moved=[],left=new Set(fields),take=(column,found)=>{for(const field of found){left.delete(field);if(field.column!==column)moved.push({...field,now:column,used:used.has(field.name)});}if(found.length)names.set(column,found.map(field=>field.name));};
    // A field that took over a column by its name goes back to its earlier column when the file has that one: the file before was the wrong one.
    for(const {column} of Object.values(imported)){const found=fields.filter(field=>(chosen.has(field.former)?field.former:columns.has(field.column)?field.column:columns.has(field.former)?field.former:field.alias??field.column)===column),own=found.filter(field=>!field.deleted);take(column,own.length?own:found);}
    // Only match typography when there is a single equivalent column. Prefer exact matches.
    for(const column of chosen){
      if(names.has(column)||[...columns].filter(c=>typography(c)===typography(column)).length!==1)continue;
      const fields=[...left].filter(field=>typography(field.column)===typography(column));
      if(new Set(fields.map(f=>f.column)).size===1)take(column,fields);
    }
    // A new column with the name of a field that is left takes the field over, so the label follows a header that was written another way.
    for(const [base,{column}] of Object.entries(imported))if(!names.has(column))take(column,[...left].filter(field=>field.name===base&&sameColumn(base,field.column,column)));
    return {names,used,moved,lost:[...left].map(field=>({...field,used:used.has(field.name),reason:names.has(field.column)?sources[field.name].missingReason:columns.has(field.column)?`The column "${field.column}" was not chosen.`:`The chosen file has no column "${field.column}".`}))};
  }
  q('.db-finish').onclick=async()=>{
    const finishToken=++epoch;busy=true;controls();let committed=false;
    const targetDocument=editing,previousDocument=(api.connections?.storage?.clone||structuredClone)(editing);
    const previousUndo=typeof undoStack==='undefined'?null:undoStack.slice(),previousRedo=typeof redoStack==='undefined'?null:redoStack.slice(),labelFile=()=>typeof current==='undefined'?null:current?.file,previousFile=labelFile();
    try{
      if(staged){const active=stageActive,selectedColumns=[...state.columns],selection=staged.selectedIds;const data=await staged.materialize();if(!data||finishToken!==epoch||!dialog.open||editing!==targetDocument)return;const index=data.tables.findIndex(table=>(table.id||table.tableId)===active);if(index<0||selectedColumns.some(column=>!data.tables[index].columns.includes(column)))throw Error('The table fields changed. Review your selection again.');state.tables=data.tables;state.tableIndex=index;state.columns=selectedColumns;state.providerOptions={...(state.providerOptions||{}),contractVersion:2,selection:{tableIds:selection}};}
      if(finishToken!==epoch||!dialog.open||editing!==targetDocument)return;
      const prefix=q('[name=prefix]').value,row=q('[name=row]').value,imported=state.finish({prefix,row},{});
      committed=true;commitInProgress=true;controls();readEditorIntoDraft();pushSnapshot();Object.assign(editing,api.connections.migrate(editing));
      // A field that the replaced connection already has on a column keeps its name and settings, so nothing on the label changes. A typed prefix gives it a new name, and the label follows.
      const {names:staying,used,moved,lost}=planFields(editing,imported),fieldsOn=column=>staying.get(column)||[],userNames=Object.values(editing.sourceDefinitions||{}).filter(source=>source.kind!=='input').map(source=>source.name);
      for(const {name,column,former,now} of moved){const source=editing.data_sources[name];if(former===now)delete source.formerColumn;else source.formerColumn=former??column;}
      // The version before named a field X and X_2 in turn. Where the label still says X and X is nobody's name, the field gets it back.
      for(const column of [...staying.keys()]){
        staying.set(column,fieldsOn(column).map(name=>{
          const old=name.replace(/_\d+$/,'');if(old===name||!madeFrom(old,column)||!used.has(old)||Object.hasOwn(editing.data_sources,old)||userNames.includes(old))return name;
          window.SourceModel.renameFields(editing,{[name]:old});return old;
        }));
      }
      // A field that nothing uses goes, and its name is free. One that the label uses stays as missing: it keeps its place and its settings until a file has the column again, and Print names it.
      if(wizardMode!=='add')for(const {name,used,deleted} of lost)if(!used&&!deleted){delete editing.data_sources[name];if(editing.values)delete editing.values[name];}
      const sources={},renames={},taken=new Set(Object.keys(editing.data_sources)),freeName=base=>{let name=base,suffix=2;while(taken.has(name))name=`${base}_${suffix++}`;taken.add(name);return name;};
      // The names of the renamed fields are free for each other. A name that the user gave to another source is not.
      if(prefix&&(wizardMode!=='add'||staying.size)){for(const name of userNames)taken.add(name);for(const {column} of Object.values(imported))for(const name of fieldsOn(column))taken.delete(name);}
      for(const [base,source] of Object.entries(imported)){
        const names=fieldsOn(source.column);if(!names.length)sources[freeName(base)]=source;
        if(prefix)names.sort((a,b)=>(b===base)-(a===base));
        for(const name of names){const kept=prefix?freeName(base):name;sources[kept]=source;if(kept!==name)renames[name]=kept;}
      }
      if(Object.keys(renames).length)window.SourceModel.renameFields(editing,renames);
      editing.data_sources={...editing.data_sources,...Object.fromEntries(Object.entries(sources).map(([name,source])=>[name,{...editing.data_sources[name],...source}]))};
      const missing=wizardMode==='add'?[]:lost.filter(field=>field.used).map(({name,column,reason})=>[name,{...editing.data_sources[name],column,type:'database-missing',rows:[],stored:undefined,asShown:undefined,missingReason:reason}]);
      const connectionDraft={...(wizardMode==='add'?{}:{id:editing.database_connection?.id}),name:state.fileName.replace(/\.[^.]+$/,''),type:state.type,sourcePath:state.filePath||null,importOptions:state.importOptions||{},...(state.providerOptions?{providerOptions:state.providerOptions}:{}),fileName:state.fileName,tables:state.tables,tableIndex:state.tableIndex,rawRows:state.tables[state.tableIndex].rows,rows:state.tables[state.tableIndex].rows,fields:Object.fromEntries(Object.entries(sources).map(([name,source])=>[name,source.column]))};Object.assign(editing,api.connections.commit(editing,connectionDraft,{columns:state.tables[state.tableIndex].columns,rows:state.tables[state.tableIndex].rows,stored:state.tables[state.tableIndex].stored}));for(const [name,source] of missing){delete source.stored;delete source.asShown;editing.data_sources[name]=source;if(editing.values)delete editing.values[name];}touchEditor();
      // Saving reads the open object row and the print fields back into the label, so they have to show the names of now.
      if(typeof renderEditorElements==='function')renderEditorElements();if(typeof renderFieldMeta==='function')renderFieldMeta();lastValueNames='';renderEditorValues();window.DataSourcesUI?.render();updateEditorPreview();await persistEditor();commitInProgress=false;close();onComplete?.();}
    catch(err){if(!committed){if(finishToken===epoch&&dialog.open)error(err);return;}for(const key of Object.keys(targetDocument))delete targetDocument[key];Object.assign(targetDocument,previousDocument);
      // Reading the editor puts a new object in the place of the label, so the label is known by its file.
      if(editing&&labelFile()===previousFile){editing=targetDocument;if(previousUndo!==null)undoStack=previousUndo;if(previousRedo!==null)redoStack=previousRedo;if(typeof updateUndoButtons==='function')updateUndoButtons();if(typeof renderEditorElements==='function')renderEditorElements();if(typeof renderFieldMeta==='function')renderFieldMeta();lastValueNames='';renderEditorValues();window.DataSourcesUI?.render();updateEditorPreview();}if(finishToken===epoch&&dialog.open)error(err);}finally{commitInProgress=false;if(finishToken===epoch){busy=false;controls();}}
  };
  window.DatabaseSetupUI={open(options={}){wizardMode=options.mode||'replace';onComplete=options.onComplete||null;if(!editing){window.alert('Open or create a label first.');return;}releaseNative();state=new api.Wizard();file=null;epoch++;busy=false;render();dialog.showModal();void detectNative(epoch);}};
  const style=el('style');style.textContent='#databaseSetupDialog .db-native-sqlserver h2{font-size:15px;font-weight:600;color:#172b3a;margin:0 0 14px}#databaseSetupDialog .db-native-sqlserver .db-sql-section{border:1px solid #bcc4cd;margin:0 0 12px;padding:10px 12px 12px;background:#fff}#databaseSetupDialog .db-native-sqlserver .db-sql-section legend{padding:0 6px 0 0;color:#26728c;font-size:13px;font-weight:400}#databaseSetupDialog .db-native-sqlserver label{display:block;margin:8px 0;color:#334155}#databaseSetupDialog .db-native-sqlserver label>span{display:inline-block;min-width:72px}#databaseSetupDialog .db-native-sqlserver .db-sql-credential-store{margin:8px 0 0 18px;display:grid;gap:6px}#databaseSetupDialog .db-native-sqlserver input[type=radio]{margin:0 6px 0 0;accent-color:#0078d4}#databaseSetupDialog .db-native-sqlserver input:not([type=radio]){display:inline-block;width:min(100%,320px);margin-top:0}#databaseSetupDialog{box-sizing:border-box;width:min(760px,calc(100vw - 32px));max-height:calc(100vh - 32px);padding:0;border:1px solid var(--border,#d7dee8);border-radius:14px;background:var(--card,#fff);color:var(--text,#1f2937);font:13px Segoe UI,sans-serif;overflow:hidden;box-shadow:0 24px 70px #0f172a35}#databaseSetupDialog[open]{display:flex;flex-direction:column}#databaseSetupDialog::backdrop{background:#10182775;backdrop-filter:blur(3px)}#databaseSetupDialog header{display:flex;justify-content:space-between;align-items:center;padding:18px 22px;border-bottom:1px solid var(--border,#d7dee8)}#databaseSetupDialog header strong{display:block;font-size:17px}#databaseSetupDialog header small{display:block;margin-top:4px;color:var(--muted,#667085)}#databaseSetupDialog .db-close{border:0;background:transparent;font-size:24px;color:inherit}#databaseSetupDialog .db-steps{display:flex;gap:12px;list-style:none;margin:0;padding:14px 22px;background:var(--surface,#f6f8fa)}#databaseSetupDialog .db-steps li{color:var(--muted,#667085)}#databaseSetupDialog .db-steps li.active{color:var(--accent,#15803d);font-weight:600}#databaseSetupDialog main{min-height:0;overflow:auto;padding:8px 22px 16px}#databaseSetupDialog h2{font-size:15px;margin:12px 0}#databaseSetupDialog button{cursor:pointer}#databaseSetupDialog .db-types{display:grid;gap:8px}#databaseSetupDialog .db-types button{display:flex;gap:12px;align-items:center;text-align:left;padding:12px;border:1px solid var(--border,#d7dee8);border-radius:10px;background:var(--card,#fff);color:inherit}#databaseSetupDialog .db-types button[aria-pressed=true]{border-color:var(--accent,#15803d);background:#effaf3}#databaseSetupDialog .db-types strong,#databaseSetupDialog .db-types small{display:block}#databaseSetupDialog .db-types small{margin-top:4px;color:var(--muted,#667085);line-height:1.4}#databaseSetupDialog .db-type-icon{display:flex;align-items:center;justify-content:center;flex:0 0 32px;width:32px;height:32px}#databaseSetupDialog .db-type-icon img{display:block;width:32px;height:32px;object-fit:contain;image-rendering:auto}#databaseSetupDialog button:disabled{opacity:.5;cursor:not-allowed}#databaseSetupDialog label{display:block;margin:10px 0}#databaseSetupDialog input:not([type=checkbox]),#databaseSetupDialog select{display:block;width:100%;box-sizing:border-box;margin-top:5px;padding:9px;border:1px solid var(--border,#cbd5e1);border-radius:8px;background:var(--card,#fff);color:inherit;font:inherit}#databaseSetupDialog .db-settings{display:flex;gap:14px;flex-wrap:wrap}#databaseSetupDialog .db-settings>label{flex:1;min-width:170px}#databaseSetupDialog .db-check{display:flex;align-items:center;gap:8px;flex-direction:row-reverse;justify-content:flex-end}#databaseSetupDialog input[type=checkbox]{accent-color:var(--accent,#15803d)}#databaseSetupDialog .db-fields{display:flex;gap:8px 18px;flex-wrap:wrap;padding:8px 0}#databaseSetupDialog .db-missing{margin:0 0 10px;overflow-wrap:anywhere;color:#b45309}#databaseSetupDialog .db-preview{max-height:180px;overflow:auto;border:1px solid var(--border,#d7dee8);border-radius:8px}#databaseSetupDialog table{border-collapse:collapse;width:100%;font-size:12px}#databaseSetupDialog th,#databaseSetupDialog td{padding:8px 10px;border-bottom:1px solid var(--border,#d7dee8);text-align:left;white-space:nowrap}#databaseSetupDialog th{position:sticky;top:0;background:var(--surface,#f6f8fa)}#databaseSetupDialog .db-error{flex:none;overflow-wrap:anywhere;margin:0 0 1px;padding:0 22px 10px;color:#b42318}#databaseSetupDialog footer{display:flex;gap:8px;align-items:center;padding:14px 22px;border-top:1px solid var(--border,#d7dee8)}#databaseSetupDialog footer span{flex:1}#databaseSetupDialog footer button{padding:8px 14px;border:1px solid var(--border,#cbd5e1);border-radius:8px;background:var(--card,#fff);color:inherit;font:inherit}#databaseSetupDialog footer .db-next,#databaseSetupDialog footer .db-finish{background:var(--accent,#15803d);border-color:var(--accent,#15803d);color:#fff}#databaseSetupDialog [hidden]{display:none!important}';document.head.append(style);
})();
