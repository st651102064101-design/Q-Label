(function(){
  'use strict';
  const bar=document.createElement('div');
  bar.id='designPanelBar';
  bar.setAttribute('role','tablist');
  bar.setAttribute('aria-label','Design panels');
  bar.innerHTML='<button type="button" role="tab" data-panel="layers" aria-selected="false">Layers</button><button type="button" role="tab" data-panel="components" aria-selected="false">Components</button><button type="button" role="tab" data-panel="sources" aria-selected="false">Data Sources</button><button type="button" role="tab" data-panel="form" aria-selected="false">Form 1</button>';
  const panel=document.createElement('aside');
  panel.id='designPanel';
  panel.hidden=true;
  panel.innerHTML='<header><strong></strong><button type="button" aria-label="Close panel">×</button></header><div class="design-panel-body"></div>';
  const style=document.createElement('style');
  style.textContent='#designPanelBar{position:absolute;left:42px;bottom:58px;z-index:26;display:flex;gap:2px;padding:3px;border:1px solid var(--border,#d7dee8);border-radius:8px;background:color-mix(in srgb,var(--card,#fff) 92%,transparent)}#designPanelBar button{border:0;border-radius:6px;background:transparent;color:var(--muted,#64748b);padding:5px 9px;font:12px "Segoe UI",sans-serif;cursor:pointer}#designPanelBar button[aria-selected=true]{background:#e7f6ec;color:#15803d}#designPanel{position:absolute;left:42px;bottom:96px;z-index:27;width:min(320px,calc(100% - 84px));max-height:min(420px,60vh);display:flex;flex-direction:column;border:1px solid var(--border,#d7dee8);border-radius:10px;background:var(--card,#fff);box-shadow:0 8px 24px #0f172a26;color:var(--text,#1f2937);font:12px "Segoe UI",sans-serif}#designPanel[hidden]{display:none}#designPanel header{display:flex;align-items:center;justify-content:space-between;padding:10px 12px;border-bottom:1px solid var(--border,#d7dee8)}#designPanel header button{border:0;background:transparent;color:inherit;font-size:16px;cursor:pointer}.design-panel-body{overflow:auto;padding:8px}.design-panel-row{display:flex;align-items:center;gap:8px;width:100%;margin:0 0 4px;padding:7px 8px;border:1px solid transparent;border-radius:6px;background:transparent;color:inherit;text-align:left;cursor:pointer}.design-panel-row[aria-selected=true],.design-panel-row:hover{background:#e7f6ec;border-color:#b7e4c7}.design-panel-row small{margin-left:auto;color:var(--muted,#64748b)}';
  document.head.append(style);
  const frame=()=>document.getElementById('previewFrame');
  let active='';
  function selected(){return Number.isInteger(window.editorSel)?window.editorSel:-1;}
  function rows(items){
    const body=panel.querySelector('.design-panel-body');body.replaceChildren();
    if(!items.length){body.textContent='Nothing here yet.';return;}
    for(const item of items){const button=document.createElement('button');button.type='button';button.className='design-panel-row';button.setAttribute('aria-selected',String(item.selected===true));button.innerHTML='<span></span><small></small>';button.firstChild.textContent=item.label;button.lastChild.textContent=item.detail||'';button.onclick=item.onClick;body.append(button);}
  }
  function render(){
    if(panel.hidden)return;
    const elements=window.editing?.elements||[];
    if(active==='layers')rows([...elements].map((element,index)=>({index,element})).reverse().map(({element,index})=>({label:element.label||element.name||element.type||'Object '+(index+1),detail:element.enabled===false?'Hidden':'',selected:index===selected(),onClick:()=>window.selectElement?.(index)})));
    else if(active==='components')rows(elements.filter(element=>element.component||element.group_id).map(element=>{const index=elements.indexOf(element);return {label:element.label||element.name||'Component',detail:element.component?.name||element.group_id||'',selected:index===selected(),onClick:()=>window.selectElement?.(index)};}));
    else if(active==='sources'){const definitions=window.editing?.sourceDefinitions||{};rows(Object.values(definitions).map(source=>({label:source.name||source.description||'(unnamed)',detail:source.kind||'',onClick:()=>{}})));}
    else rows((window.editing?.data_entry_form?.fields)||[{name:'No data entry fields',description:(window.QLabelBrandUi?.dataEntryEmptyHint||'Add fields from an imported data entry form.')}].slice(0,0).concat(window.editing?.data_entry_form?.fields||[])).map?rows((window.editing?.data_entry_form?.fields||[]).map(field=>({label:field.prompt||field.name||'Field',detail:field.source||'',onClick:()=>{}}))):null;
    if(active==='form'&&!(window.editing?.data_entry_form?.fields||[]).length)rows([]);
  }
  function show(name){
    if(active===name&&!panel.hidden){panel.hidden=true;active='';}
    else{active=name;panel.hidden=false;panel.querySelector('strong').textContent={layers:'Layers',components:'Components',sources:'Data Sources',form:'Form 1'}[name];render();}
    for(const button of bar.querySelectorAll('[role=tab]'))button.setAttribute('aria-selected',String(button.dataset.panel===active));
  }
  bar.addEventListener('click',event=>{const button=event.target.closest('[data-panel]');if(button)show(button.dataset.panel);});
  panel.querySelector('header button').onclick=()=>show(active);
  document.addEventListener('preview-updated',render);
  const mount=()=>{const host=frame();if(host&&!bar.isConnected){host.append(bar,panel);}};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
  window.DesignPanels={show,render};
})();
