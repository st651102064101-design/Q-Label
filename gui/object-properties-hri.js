(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.ObjectPropertiesHri=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
// "Human Readable" page of Barcode Properties (BarTender layout): Visibility, Position, Symbology Specific Options and
// the four Human Readable Transforms. Everything is stored in barcode_spec.hri (see hri-options.js) and reaches the
// bitmap through the encoder, so the editor, the preview and the printed label show the same text.
function mount(host,api){
  const {getObject,update,onDiagnostic=()=>{},dataSources=()=>[],setSourceVisible=()=>{}}=api;
  const d=host.ownerDocument,root=d.defaultView||globalThis,H=root.HriOptions,units=api.units||{toDisplay:v=>v/25.4,fromDisplay:v=>v*25.4,suffix:'in'};
  let owned=null,disposed=false;const controls={};host.classList.add('op-native-symbology','op-hri');
  const el=(tag,text)=>{const n=d.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
  const button=(text,action)=>{const b=el('button',text);b.type='button';b.dataset.qActionStyled='native';b.onclick=action;return b;};
  const spec=()=>getObject().barcode_spec||{};
  const round=v=>Math.round(v*10000)/10000;

  // What the page shows for a barcode that has no Human Readable settings yet = what it looks like today.
  function legacy(o){
    const s=o.barcode_spec||{},styled=!!o.font_family,xMm=Number(s.effective_x_mm)||Number(s.x_mm)||0;
    const gap=styled?Math.max(0,(Number.isFinite(Number(o.hri_gap_mm))?Number(o.hri_gap_mm):0.6)+(Number(o.hri_offset_mm)||0)):xMm>0?xMm:H.DEFAULT_GAP_MM;
    return {...H.defaults(),placement:o.hri_placement==='top'?'top':'bottom',align:['left','right','center'].includes(o.hri_align)?o.hri_align:'center',gap_mm:round(gap),h_offset_mm:Number(o.hri_h_offset_mm)||0};
  }
  const current=()=>{const o=getObject();return {...legacy(o),...(o.barcode_spec?.hri||{})};};
  // Every change writes the complete block, so from then on the encoder applies all of it.
  function change(fn,isVisibility=false){
    try{
      update(o=>{
        const s=o.barcode_spec;if(!s)return;
        // A matrix symbol shows no characters until Visibility is set to Full: other settings must not switch them on.
        if(!s.hri&&!isVisibility&&H.noNativeText(s.bcid))s.show_text=false;
        const hri=structuredClone({...legacy(o),...(s.hri||{})});fn(hri,s);s.hri=hri;
        const fields=H.elementFields(s,Number.isFinite(Number(o.hri_gap_mm))?Number(o.hri_gap_mm):0.6);if(fields)Object.assign(o,fields);
      });
      sync();
    }catch(e){onDiagnostic(e.message);}
  }
  function visibilitySet(mode,s){if(mode==='none'){s.show_text=false;s.hri_visibility='full';}else{s.show_text=true;s.hri_visibility=mode==='data-source'?'data-source':'full';}}

  // ---- layout ----
  const note=el('p','This symbology is printed without human readable characters.');note.className='hri-note';note.hidden=true;host.append(note);
  const visibility=el('fieldset');visibility.append(el('legend','Visibility'));
  const vrow=el('div');vrow.className='hri-visibility';
  for(const [value,text] of [['full','Full'],['none','None'],['data-source','Set per data source']]){
    const label=el('label'),input=el('input');input.type='radio';input.name='hri.visibility';input.value=value;input.onchange=()=>{if(input.checked)change((hri,s)=>visibilitySet(value,s),true);};label.append(input,el('span',text));vrow.append(label);controls['vis-'+value]=input;
  }
  const selectButton=button('Select...',()=>selectDialog());selectButton.name='hri.select';vrow.append(selectButton);visibility.append(vrow);host.append(visibility);

  const position=el('fieldset');position.append(el('legend','Position'));const grid=el('div');grid.className='hri-position';position.append(grid);
  const sel=(label,key,choices)=>{const row=el('label'),input=el('select');input.name='hri.'+key;input.setAttribute('aria-label',label);for(const [v,t] of choices){const o=el('option',t);o.value=v;input.append(o);}input.onchange=()=>change(hri=>{hri[key]=input.value;});row.append(el('span',label+':'),input);grid.append(row);controls[key]=input;};
  const num=(label,key)=>{const row=el('label'),input=el('input');input.type='number';input.step='0.0001';input.dataset.measureUnit='system';input.name='hri.'+key;input.setAttribute('aria-label',label);input.onchange=()=>{const v=Number(input.value);if(!Number.isFinite(v)||input.value===''){onDiagnostic(label+' must be a number.');sync();return;}const mm=units.fromDisplay(v);change(hri=>{if(key==='gap_mm'&&mm<0)throw Error('Vertical offset cannot be negative.');hri[key]=round(mm);});};row.append(el('span',label+':'),input);grid.append(row);controls[key]=input;};
  sel('Placement','placement',H.PLACEMENTS);num('Vertical offset','gap_mm');sel('Alignment','align',H.ALIGNMENTS);num('Horizontal offset','h_offset_mm');
  host.append(position);

  const specific=el('fieldset');specific.className='sym-specific hri-specific';specific.append(el('legend','Symbology Specific Options'));const optionHost=el('div');optionHost.className='hri-options';specific.append(optionHost);host.append(specific);
  let optionsFor=null;
  function drawOptions(s){
    if(optionsFor===s.bcid)return;optionsFor=s.bcid;optionHost.replaceChildren();controls.opts={};
    for(const o of H.optionsFor(s.bcid)){const label=el('label'),input=el('input');input.type='checkbox';input.name='hri.opt.'+o.key;input.setAttribute('aria-label',o.label);input.onchange=()=>change(hri=>{hri.opts={...(hri.opts||{}),[o.key]:input.checked};});label.append(input,el('span',o.label));optionHost.append(label);controls.opts[o.key]=[o,input];}
  }

  const transforms=el('fieldset');transforms.className='hri-transforms';transforms.append(el('legend','Human Readable Transforms'));
  const kinds=[['template','Character template:'],['replace','Search and replace:'],['vb','VB script:'],['affix','Prefix and suffix:']];
  for(const [key,label] of kinds){
    const row=el('div');row.className='hri-transform';row.dataset.transform=key;const caption=el('span',label),summary=el('input');summary.readOnly=true;summary.tabIndex=-1;summary.name='hri.summary.'+key;summary.setAttribute('aria-label',label.replace(':',''));
    const edit=button('...',()=>transformDialog(key));edit.name='hri.edit.'+key;edit.title=label.replace(':','')+'...';edit.setAttribute('aria-label',edit.title);row.append(caption,summary,edit);transforms.append(row);controls['summary-'+key]=summary;
  }
  host.append(transforms);

  function summaryOf(key,hri){
    const t=hri[key];if(!t||!t.enabled)return '<None>';
    if(key==='template')return t.pattern||'<None>';
    if(key==='replace')return (t.actions||[]).length?(t.actions.length+' action'+(t.actions.length>1?'s':'')):'<None>';
    if(key==='vb')return String(t.source||'').trim()?'Script':'<None>';
    return (t.prefix||t.suffix)?[t.prefix&&('"'+t.prefix+'" before'),t.suffix&&('"'+t.suffix+'" after')].filter(Boolean).join(', '):'<None>';
  }
  function sync(){
    if(disposed)return;const o=getObject(),s=o.barcode_spec||{},hri=current(),mode=H.visibility(s);
    for(const m of ['full','none','data-source'])controls['vis-'+m].checked=m===mode;
    selectButton.disabled=mode!=='data-source';
    controls.placement.value=hri.placement;controls.align.value=hri.align;
    // EAN/UPC digits have standard positions: Position does not apply.
    const fixed=H.fixedLayout(s.bcid);for(const key of ['placement','align','gap_mm','h_offset_mm'])controls[key].disabled=fixed;position.title=fixed?'The position of the characters is fixed by this symbology.':'';
    for(const key of ['gap_mm','h_offset_mm']){if(d.activeElement!==controls[key])controls[key].value=String(round(units.toDisplay(hri[key])));}
    drawOptions(s);
    for(const [key,[o2,input]] of Object.entries(controls.opts||{})){const on=H.optionAvailable(o2,s);input.disabled=!on;input.checked=H.optionValue(o2,hri);}
    specific.hidden=false;if(!H.optionsFor(s.bcid).length){optionHost.dataset.empty='true';}else delete optionHost.dataset.empty;
    for(const [key] of kinds)controls['summary-'+key].value=summaryOf(key,hri);
    // A symbology that cannot print characters at all: nothing on this page would have an effect.
    const off=false;note.hidden=true;
    // (The page is mounted again whenever the symbology changes, so nothing has to be switched back on.)
    if(off)for(const node of host.querySelectorAll('input,select,button'))node.disabled=true;
  }

  // ---- dialogs ----
  function close(){if(!owned)return;if(owned.open)owned.close();owned.remove();owned=null;}
  function modal(title,draw,save,wide=false){
    close();const dialog=el('dialog');owned=dialog;dialog.className='sym-native-dialog hri-dialog'+(wide?' wide':'');dialog.append(el('h3',title));const content=el('div');dialog.append(content);const error=el('p');error.className='sym-error';error.setAttribute('role','alert');dialog.append(error);
    const footer=el('footer');const ok=button('OK',()=>{try{save();close();}catch(e){error.textContent=e.message;}}),cancel=button('Cancel',close);ok.dataset.dialogAction='ok';cancel.dataset.dialogAction='cancel';footer.append(ok,cancel);dialog.append(footer);
    dialog.addEventListener('cancel',e=>{e.preventDefault();close();});draw(content,error);d.body.append(dialog);dialog.showModal();return dialog;
  }
  const sampleText=()=>{const o=getObject();return String(o.barcode_display_text||o.barcode_spec?.text||o.text||'');};
  function previewRow(parent,compute){const row=el('p');row.className='hri-preview';const label=el('strong','Result: '),value=el('output');value.name='hri.preview';row.append(label,value);parent.append(row);const run=()=>{try{value.textContent=compute();row.classList.remove('bad');}catch(e){value.textContent=e.message;row.classList.add('bad');}};run();return run;}
  const field=(parent,label,name,value,onInput,kind='input')=>{const row=el('label'),input=el(kind);input.name=name;if(kind==='input')input.type='text';input.value=value??'';input.oninput=()=>onInput(input.value);row.append(el('span',label),input);parent.append(row);return input;};
  const check=(parent,label,name,value,onChange)=>{const row=el('label'),input=el('input');input.type='checkbox';input.name=name;input.checked=!!value;input.onchange=()=>onChange(input.checked);row.append(input,el('span',label));parent.append(row);return input;};

  function transformDialog(key){
    const hri=current();const local=structuredClone(hri[key]||H.defaults()[key]);
    const title={template:'Character Template',replace:'Search and Replace',vb:'VB Script',affix:'Prefix and Suffix'}[key];
    // result of this transform alone on the barcode's text, for the live preview
    // The script runs on Windows Script Host when the label is printed or drawn. This preview uses the built-in interpreter,
    // which covers string and number logic; a script that needs more (CreateObject ...) is accepted and just not previewed.
    const trial=()=>{try{return H.displayText({hri:{[key]:{...local,enabled:true}}},sampleText());}catch(e){if(key==='vb'&&/not available in Q.Label VB Script|unsupported|Arrays and indexing|unexpected character/i.test(e.message))return '(runs on Windows Script Host: no preview)';throw e;}};
    modal(title,(body)=>{
      let refresh=()=>{};const again=()=>refresh();
      check(body,'Use '+title.toLowerCase(),'hri.use',local.enabled,v=>{local.enabled=v;again();});
      if(key==='template'){
        field(body,'Template:','hri.template',local.pattern,v=>{local.pattern=v;again();});
        const help=el('div');help.className='hri-help';for(const [c,t] of [['?','Inserts the next character of the data.'],['%','Inserts all remaining characters.'],['@x','Inserts the characters up to (not including) the character x.'],['@x?','Inserts the characters up to and including x.'],['~?','Skips one character.'],['~%','Skips all remaining characters.'],['\\x','Inserts x as it is (use \\? to print a question mark).']]){const row=el('div');row.append(el('code',c),el('span',t));help.append(row);}
        body.append(help);
      }else if(key==='affix'){
        field(body,'Prefix:','hri.prefix',local.prefix,v=>{local.prefix=v;again();});field(body,'Suffix:','hri.suffix',local.suffix,v=>{local.suffix=v;again();});
      }else if(key==='vb'){
        const area=field(body,'Script:','hri.vb',local.source,v=>{local.source=v;again();},'textarea');area.rows=10;area.spellcheck=false;
        if(!String(local.source||'').trim()){area.value=local.source='Function Main()\n  Main = Value\nEnd Function';}
        body.append(el('p','The barcode text is in Value; return the text to print from Function Main() (or set Value). The script runs with Windows Script Host, like the VB script of a data source.'));
      }else{
        const list=el('div');list.className='hri-actions';body.append(list);
        const draw=()=>{list.replaceChildren();local.actions=local.actions||[];local.actions.forEach((a,i)=>{
          const box=el('fieldset');box.append(el('legend','Action '+(i+1)));
          const op=el('select');op.name='hri.action.operation.'+i;for(const [v,t] of [['replace','Replace'],['delete','Delete'],['insert-before','Insert before'],['insert-after','Insert after']]){const o=el('option',t);o.value=v;op.append(o);}op.value=a.operation||'replace';op.onchange=()=>{a.operation=op.value;draw();again();};const opRow=el('label');opRow.append(el('span','Action:'),op);box.append(opRow);
          field(box,'Search for:','hri.action.search.'+i,a.search,v=>{a.search=v;again();});
          const syn=el('select');syn.name='hri.action.syntax.'+i;for(const [v,t] of [['literal','Literal'],['wildcard','Wildcard'],['regex','Regular expression']]){const o=el('option',t);o.value=v;syn.append(o);}syn.value=a.syntax||'literal';syn.onchange=()=>{a.syntax=syn.value;again();};const synRow=el('label');synRow.append(el('span','Search method:'),syn);box.append(synRow);
          if((a.operation||'replace')==='replace')field(box,'Replace with:','hri.action.replace.'+i,a.replace,v=>{a.replace=v;again();});
          if(String(a.operation||'').startsWith('insert-'))field(box,'Insert:','hri.action.insert.'+i,a.insert,v=>{a.insert=v;again();});
          check(box,'All occurrences','hri.action.all.'+i,a.all!==false,v=>{a.all=v;again();});check(box,'Match case','hri.action.case.'+i,a.caseSensitive!==false,v=>{a.caseSensitive=v;again();});
          const tools=el('div');tools.className='hri-action-tools';tools.append(button('Delete',()=>{local.actions.splice(i,1);draw();again();}),button('Move up',()=>{if(i>0){local.actions.splice(i-1,0,local.actions.splice(i,1)[0]);draw();again();}}),button('Move down',()=>{if(i<local.actions.length-1){local.actions.splice(i+1,0,local.actions.splice(i,1)[0]);draw();again();}}));box.append(tools);list.append(box);});};
        draw();const add=button('Add action',()=>{local.actions.push({operation:'replace',syntax:'literal',search:'',replace:'',all:true,caseSensitive:true});draw();again();});add.name='hri.action.add';body.append(add);
      }
      const input=el('p');input.className='hri-sample';input.append(el('strong','Barcode data: '),el('span',sampleText()));body.append(input);
      refresh=previewRow(body,()=>local.enabled?trial():sampleText());
    },()=>{
      if(local.enabled)trial();
      change(h=>{h[key]=local;});
    },true);
  }
  function selectDialog(){
    const list=dataSources();
    modal('Select Visible Data Sources',(body)=>{
      if(!list.length){body.append(el('p','This barcode has no data sources.'));return;}
      body.append(el('p','Choose the data sources whose characters appear in the human readable text.'));
      for(const s of list){check(body,s.name,'hri.source.'+s.id,s.visible!==false,v=>{s.visible=v;});}
    },()=>{for(const s of list)setSourceVisible(s.id,s.visible!==false);change(()=>{});});
  }
  sync();
  return {sync,refresh(){sync();},dispose(){disposed=true;close();host.classList.remove('op-native-symbology','op-hri');}};
}
return {mount};
});
