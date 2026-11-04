(function(){
  'use strict';
  const LOCALES=[['en-US','English (United States)'],['en-GB','English (United Kingdom)'],['th-TH','Thai (Thailand)']];
  const TIME_ZONES=[['local','SE Asia Standard Time (Local)'],['UTC','Coordinated Universal Time (UTC)']];
  const TIME_PRESETS=[
    {label:'13:30:55',pattern:'HH:mm:ss'},
    {label:'1:30 PM',pattern:'h:mm tt'},
    {label:'01:30 PM',pattern:'hh:mm tt'},
    {label:'13:30',pattern:'HH:mm'},
    {label:'13:30',pattern:'H:mm'},
    {label:'1:30:55 PM',pattern:'h:mm:ss tt'},
    {label:'01:30:55 PM',pattern:'hh:mm:ss tt'},
    {label:'13:30:55',pattern:'HH:mm:ss'},
    {label:'«Custom»',pattern:'HH:mm:ss',custom:true},
  ];
  const DATE_PRESETS=[
    {label:'11/2/2026',pattern:'M/d/yyyy'},
    {label:'2026-11-02',pattern:'yyyy-MM-dd'},
    {label:'02-Nov-2026',pattern:'dd-MMM-yyyy'},
    {label:'November 2, 2026',pattern:'MMMM d, yyyy'},
    {label:'«Custom»',pattern:'yyyy-MM-dd',custom:true},
  ];
  const dialog=document.createElement('dialog');
  dialog.className='data-type-category-dialog';
  dialog.innerHTML='<header><strong>Data Type</strong><button type="button" class="close" aria-label="Close">×</button></header><form><label>Type<select name="kind"><option value="time">Time</option><option value="date">Date</option></select></label><label>Locale<select name="locale"></select></label><label>Format<select name="format" size="8"></select></label><label>Pattern<input name="pattern" readonly></label><label>Time Zone<select name="timeZone"></select></label><fieldset class="data-type-sample"><legend>Sample</legend><output name="sample" aria-live="polite"></output></fieldset><p class="data-type-error" role="alert" hidden></p><footer><button type="submit" data-dialog-action="ok"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m5 12 4 4L19 6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg><span>OK</span></button><button type="button" data-action="cancel">Cancel</button><button type="button" data-action="help">Help</button></footer></form>';
  document.body.append(dialog);
  const style=document.createElement('style');
  style.textContent='.data-type-category-dialog{box-sizing:border-box;width:min(420px,calc(100vw - 32px));max-height:calc(100vh - 32px);padding:0;border:1px solid var(--border,#cbd5e1);border-radius:8px;background:var(--card,#fff);color:var(--text,#1f2937);font:13px Segoe UI,sans-serif;box-shadow:0 16px 40px #0f172a2e;overflow:hidden;scrollbar-gutter:auto}.data-type-category-dialog::backdrop{background:#0006}.data-type-category-dialog header{display:flex;align-items:center;justify-content:space-between;padding:10px 12px;border-bottom:1px solid var(--border,#d7dee8);font-size:14px;font-weight:600}.data-type-category-dialog header .close{border:0;background:transparent;font-size:20px;line-height:1;cursor:pointer;color:inherit}.data-type-category-dialog form{padding:10px 12px 12px;overflow:visible}.data-type-category-dialog label{display:block;margin:8px 0;font-weight:550}.data-type-category-dialog select,.data-type-category-dialog input{box-sizing:border-box;width:100%;margin-top:4px;padding:6px 8px;border:1px solid var(--border,#cbd5e1);border-radius:4px;font:inherit;background:#fff;color:inherit}.data-type-category-dialog select[name="format"]{display:block;min-height:132px;overflow-y:auto;scrollbar-width:none;-ms-overflow-style:none}.data-type-category-dialog select[name="format"]::-webkit-scrollbar{width:0;height:0;display:none}.data-type-category-dialog input[name="pattern"]:read-only{background:#f8fafc}.data-type-category-dialog .data-type-sample{margin:10px 0 0;padding:8px 10px;border:1px solid var(--border,#cbd5e1);border-radius:4px}.data-type-category-dialog .data-type-sample output{display:block;min-height:1.2em;font-weight:600}.data-type-category-dialog .data-type-error{color:#b42318;margin:8px 0 0}.data-type-category-dialog footer{display:flex;justify-content:flex-end;gap:8px;margin-top:12px}.data-type-category-dialog footer button{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:7px;min-width:72px;min-height:34px;padding:6px 12px;border:1px solid var(--border,#cbd5e1);border-radius:4px;background:#fff;cursor:pointer;font:500 12px Segoe UI,sans-serif;white-space:nowrap}.data-type-category-dialog footer button>svg{width:16px;height:16px;flex:none;fill:none;stroke:var(--accent,#16a34a);stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}.data-type-category-dialog footer [type=submit]{border-color:var(--accent,#15803d)!important;background:var(--accent,#15803d)!important;color:#fff!important;font-weight:600}.data-type-category-dialog footer [type=submit]>svg{stroke:currentColor!important;color:#fff}';
  document.head.append(style);
  const form=dialog.querySelector('form'),q=name=>form.elements.namedItem(name);
  LOCALES.forEach(([value,label])=>q('locale').add(new Option(label,value)));
  TIME_ZONES.forEach(([value,label])=>q('timeZone').add(new Option(label,value)));
  let onConfirm=null,placementSource=null,customPattern='HH:mm:ss';
  function presets(kind){return kind==='date'?DATE_PRESETS:TIME_PRESETS;}
  function fillFormats(kind,selectedPattern){
    const list=presets(kind),select=q('format');select.replaceChildren();
    for(const preset of list)select.add(new Option(preset.label,preset.pattern));
    const match=[...select.options].find(option=>option.value===selectedPattern)||select.options[0];
    select.value=match?.value||list[0].pattern;
    q('pattern').readOnly=!list.find(p=>p.pattern===select.value&&p.custom);
    q('pattern').value=select.value;
  }
  function resolvedZone(value){return value==='UTC'?'UTC':undefined;}
  function refreshSample(){
    const kind=q('kind').value,pattern=q('pattern').value,locale=q('locale').value,timeZone=resolvedZone(q('timeZone').value);
    try{
      const text=window.SourceTypes?.parseAndFormat(new Date(),{kind,pattern,locale,timeZone},{locale,timeZone})?.text;
      q('sample').textContent=text??'';
      dialog.querySelector('.data-type-error').hidden=true;
    }catch(error){
      q('sample').textContent='';
      const err=dialog.querySelector('.data-type-error');err.textContent=error.message;err.hidden=false;
    }
  }
  function syncKindFromCategory(category){q('kind').value=category==='Date'?'date':'time';q('timeZone').closest('label').hidden=q('kind').value==='date';}
  q('kind').onchange=()=>{fillFormats(q('kind').value,q('kind').value==='date'?'yyyy-MM-dd':'HH:mm:ss');q('timeZone').closest('label').hidden=q('kind').value==='date';refreshSample();};
  q('format').onchange=()=>{const preset=presets(q('kind').value).find(item=>item.pattern===q('format').value);q('pattern').readOnly=!preset?.custom;q('pattern').value=preset?.custom?customPattern:q('format').value;refreshSample();};
  q('pattern').oninput=()=>{customPattern=q('pattern').value;refreshSample();};
  q('locale').onchange=refreshSample;
  q('timeZone').onchange=refreshSample;
  form.onsubmit=event=>{
    event.preventDefault();
    const kind=q('kind').value,category=kind==='date'?'Date':'Time',pattern=q('pattern').value.trim();
    if(!pattern){dialog.querySelector('.data-type-error').textContent='Enter a pattern.';dialog.querySelector('.data-type-error').hidden=false;return;}
    const config={category,type:kind,format:pattern,locale:q('locale').value,timeZone:q('timeZone').value,transform:'none'};
    dialog.close();
    const commit=onConfirm,place=placementSource;onConfirm=null;placementSource=null;
    if(place){openTemporalPlacement(place,category,config);return;}
    commit?.(config);
  };
  dialog.querySelector('[data-action="cancel"]').onclick=()=>{onConfirm=null;placementSource=null;dialog.close();};
  dialog.querySelector('.close').onclick=()=>{onConfirm=null;placementSource=null;dialog.close();};
  dialog.querySelector('[data-action="help"]').onclick=()=>window.alert('Choose how clock or calendar values are formatted on the label. The sample shows the current time or date using the selected locale, pattern, and time zone.');
  dialog.addEventListener('cancel',event=>{event.preventDefault();onConfirm=null;placementSource=null;dialog.close();});
  function openTemporalPlacement(source,category,config){
    const sourceText=window.DataSourcesUI?.materializeTemporalCategory?.(category,config);
    if(!sourceText||!source)return false;
    const name=sourceText.match(/^\{\{\s*([\w.\-]+)\s*\}\}$/)?.[1];
    if(!name)return false;
    window.armSidebarPlacement?.(source,{kind:'field',value:name});
    return true;
  }
  window.DataTypeCategoryDialog={
    openTemporalPlacement,
    open({category='Time',onConfirm:confirm,placementSource:placeSource=null}={}){
      if(!dialog.isConnected)document.body.append(dialog);
      onConfirm=typeof confirm==='function'?confirm:null;placementSource=placeSource;
      syncKindFromCategory(category);
      fillFormats(q('kind').value,q('kind').value==='date'?'yyyy-MM-dd':'HH:mm:ss');
      q('locale').value='en-US';
      q('timeZone').value='local';
      dialog.querySelector('.data-type-error').hidden=true;
      refreshSample();
      dialog.showModal();
    },
    isTemporalCategory:category=>category==='Time'||category==='Date',
  };
})();
