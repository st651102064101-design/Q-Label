(function(){
'use strict';
const workspaceStyle=document.createElement('style');workspaceStyle.textContent='.workspace-dialog{width:min(900px,92vw);max-height:90vh;border:1px solid var(--border);border-radius:8px;background:var(--card);color:var(--text);padding:0}.workspace-dialog::backdrop{background:rgba(17,24,39,.58);backdrop-filter:blur(1.5px)}.workspace-dialog header,.workspace-dialog footer{padding:14px 20px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--border)}.workspace-dialog .dialog-body{padding:20px;overflow:auto;max-height:70vh}.workspace-dialog .card{margin:0}.workspace-dialog label{display:block;margin:8px 0 4px}.workspace-dialog .checkbox{display:flex}.workspace-dialog button,#pageSetupDialog button{padding:8px 12px;border:1px solid var(--border);border-radius:4px;background:var(--card);color:var(--text);cursor:pointer}.workspace-dialog header button[aria-label=Close]{display:flex;align-items:center;justify-content:center;width:30px;height:30px;padding:0}.workspace-dialog header button[aria-label=Close] svg{display:block;width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round}.main{flex-direction:column}.content#editorView{flex:0 0 auto;padding:12px 20px;overflow:visible}.preview-pane{width:100%;max-width:none;flex:1;min-height:0;border-left:0;border-top:1px solid var(--border);align-items:center}.preview-pane .toolbar{align-self:flex-start}.preview-pane>h3{align-self:flex-start}.edbar{margin-bottom:0}.workspace-dialog .grid{min-width:0}.workspace-dialog #historyBox>h2{display:none}.workspace-dialog #historyList{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px}.workspace-dialog .hist-item{margin:0;flex-direction:column;align-items:stretch}';document.head.append(workspaceStyle);
const taskPreviewScrollStyle=document.createElement('style');taskPreviewScrollStyle.textContent='.preview-pane{overflow:hidden!important}.preview-pane .preview-frame{position:relative!important;overflow:hidden!important;overscroll-behavior:contain;display:block!important;scrollbar-width:none!important}.preview-frame::-webkit-scrollbar{display:none!important}.preview-pane #previewRuler{position:absolute!important;pointer-events:none!important}.preview-scrollbar{position:absolute;z-index:15;background:rgba(255,255,255,.72);border:0;border-radius:0;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);touch-action:none;user-select:none}.preview-scrollbar.horizontal{left:0;right:17px;bottom:0;height:17px}.preview-scrollbar.vertical{right:0;top:0;bottom:17px;width:17px}.preview-scrollbar-thumb{position:absolute;background:#6b7280;border:0;border-radius:999px;cursor:default}.preview-scrollbar-thumb:hover{background:#4b5563}.preview-scrollbar.horizontal .preview-scrollbar-thumb{top:4px;bottom:4px;min-width:24px}.preview-scrollbar.vertical .preview-scrollbar-thumb{left:4px;right:4px;min-height:24px}.preview-scrollbar[hidden]{display:none!important}.preview-scrollbar-corner{position:absolute;z-index:15;right:0;bottom:0;width:17px;height:17px;background:rgba(255,255,255,.72);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:0;border-radius:0}.preview-frame.preview-page-fits .preview-scrollbar,.preview-frame.preview-page-fits .preview-scrollbar-corner{display:block}';document.head.append(taskPreviewScrollStyle);
function workspaceModal(title,node,path){const dialog=document.createElement('dialog');dialog.className='workspace-dialog';dialog.innerHTML='<header><strong>'+title+'</strong><button type="button" aria-label="Close" title="Close"><svg data-icon="close" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8"/></svg></button></header><div class="dialog-body"></div><footer><span>Changes follow the Auto Save setting.</span><button type="button">Done</button></footer>';dialog.querySelector('.dialog-body').append(node);document.body.append(dialog);const b=document.createElement('button');b.type='button';b.title=title;b.setAttribute('aria-label',title);b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';document.querySelector('.edbar').insertBefore(b,document.getElementById('pageSetupOpen'));b.onclick=()=>dialog.showModal();const close=()=>{if(!dialog.open)return;readEditorIntoDraft();dialog.close();b.focus();void persistEditor();};dialog.querySelectorAll('header button,footer button').forEach(x=>x.onclick=close);dialog.addEventListener('click',e=>{if(e.target===dialog)close();});dialog.addEventListener('cancel',e=>{e.preventDefault();close();});return dialog;}
// Keep the document metadata controls available to the save/load logic.
document.getElementById('edName').closest('.card').style.display='none';
const elementsDialog=workspaceModal('Elements',document.getElementById('edElements').closest('.card'),'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M17 14v7 M14 17h7');
workspaceModal('List Fields',document.getElementById('edFieldMeta').closest('.card'),'M8 5h13 M8 12h13 M8 19h13 M3 5h1 M3 12h1 M3 19h1');
const historyPanel=document.getElementById('historyBox');historyPanel.style.display='block';workspaceModal('Print History',historyPanel,'M3 11a9 9 0 1 1 2 7 M3 4v7h7 M12 7v5l3 2');
const historyViewStyle=document.createElement('style');historyViewStyle.textContent='.workspace-dialog .hist-controls{display:flex;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap}.workspace-dialog .hist-controls label{margin:0}.workspace-dialog .hist-controls input{flex:1;min-width:140px;padding:8px}.workspace-dialog .hist-controls button[aria-pressed=true]{background:#dcfce7;border-color:#16a34a}.workspace-dialog .hist-count{color:var(--muted,#64748b);font-size:12px;white-space:nowrap}.workspace-dialog .hist-toggle{display:inline-flex;border:1px solid var(--border,#cbd5e1);border-radius:8px;overflow:hidden}.workspace-dialog .hist-toggle button{margin:0;border:0;border-radius:0;min-height:32px;padding:0 14px;background:transparent;cursor:pointer}.workspace-dialog .hist-toggle button+button{border-left:1px solid var(--border,#cbd5e1)}.workspace-dialog .hist-controls .hist-toggle button[aria-pressed=true]{background:#16a34a!important;color:#fff!important;border-color:#16a34a!important;font-weight:600}.workspace-dialog .hist-controls .hist-toggle button{box-shadow:none!important;min-width:64px}.workspace-dialog #historyList[data-view=list]{display:block!important;position:relative;height:min(60vh,560px);overflow-y:auto;border:1px solid var(--border,#e2e8f0);border-radius:8px}.workspace-dialog #historyList[data-view=list] .hist-spacer{position:relative;width:100%}.workspace-dialog #historyList[data-view=list] .hist-row{position:absolute;left:0;right:0;height:34px;box-sizing:border-box;display:flex;align-items:center;gap:10px;padding:0 8px;border-bottom:1px solid var(--border,#eef2f7);font-size:13px}.workspace-dialog .hist-row-title{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}.workspace-dialog .hist-row-time{color:var(--muted,#64748b);font-size:12px;white-space:nowrap}.workspace-dialog .hist-row button{min-height:22px!important;height:22px!important;max-height:22px!important;padding:0 10px!important;font-size:12px;margin:0;white-space:nowrap;flex:none;line-height:1;align-self:center}.workspace-dialog #historyList[data-view=list] .hist-empty{padding:16px}.workspace-dialog .hist-more{grid-column:1/-1;justify-self:center}.workspace-dialog #historyList[data-view=grid]{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px}.workspace-dialog #historyList[data-view=grid] .hist-item{flex-direction:column;align-items:stretch}';document.head.append(historyViewStyle);
const status=document.getElementById('editorStatus');document.querySelector('.preview-pane').append(status);
const previewFrame=document.getElementById('previewFrame');
// Object Properties are opened only by explicit UI commands, never by a
// repeated pointer click on the canvas.
let lastBlankPageClick=null;
previewFrame?.addEventListener('pointerdown',event=>{
  if(event.button!==0)return;
  const svg=previewFrame.querySelector('.canvaswrap svg');
  const rect=svg?.getBoundingClientRect();
  if(!rect||event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom){lastBlankPageClick=null;return;}
  if(event.target.closest('.hit,.handle-hit,.handle,.table-divider-hit,.table-divider-add,.line-controls,[data-line-action],.rotation-hit,.line-move-hit,.reset-hit,[data-table-select]')){
    lastBlankPageClick=null;
    return;
  }
  const now=performance.now(),previous=lastBlankPageClick;
  lastBlankPageClick={time:now,x:event.clientX,y:event.clientY};
  if(previous&&now-previous.time<=500&&Math.hypot(event.clientX-previous.x,event.clientY-previous.y)<=10){
    event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();lastBlankPageClick=null;
    document.getElementById('pageSetupOpen').click();
  }
},true);
const shapeSection=setupSection('Shape');shapeSection.innerHTML='<h3>Template shape</h3><select id="shapeType"><option value="rectangle">Rectangle</option><option value="rounded">Rounded rectangle</option><option value="ellipse">Ellipse</option></select><label class="checkbox"><input id="shapeBorder" type="checkbox"> Print borders</label><label>Border width (mm)</label><input id="shapeThickness" type="number" min="0.1" max="5" step="0.1" value="0.3"><p class="mini">The live SVG preview at right shows the selected outline. Enable Print borders to add it to the editor, image export and printed labels.</p>';
const templatesSection=setupSection('Templates');templatesSection.innerHTML='<h3>Item template</h3><p>The current document is the primary item template.</p><p>Use Save as new to create another template, and select a template from the sidebar to edit it.</p><p class="mini">Job/group cover templates, RFID encoding and magnetic stripe encoding are not supported.</p>';
templatesSection.insertAdjacentHTML('afterbegin','<label for="setupTemplateSelect">Saved label template</label><select id="setupTemplateSelect"></select><button id="setupTemplateCopy" type="button">Save as new template</button>');
// Q-Label behaviour: every row of this list ends with a × that deletes the label after a question. The open label has no active ×.
let setupTemplateList=null;
async function removeSetupTemplate(file){
  const item=(window.projectHomeData?.().templates||[]).find(entry=>entry.file===file);if(!item){renderSetupTemplates();return;}
  const twin=item.name&&window.projectHomeData().templates.some(entry=>entry!==item&&entry.name===item.name),name=item.name||item.file,listed=item.missing||item.editable===false;
  const message=item.missing?`The file of “${name}” no longer exists. Remove it from the list?`:listed?`Remove the sample label “${name}” from the list?`:`Delete “${name}”${twin?` (${item.file})`:''} permanently?`;
  if(!await window.confirmAction({title:listed?'Remove label?':'Delete label?',message,confirmLabel:listed?'Remove':'Delete'}))return;
  try{
    const result=item.missing?await window.removeProjectFromRecent(file):await window.deleteProjectTemplate(item);
    if(!result?.ok)throw Error(result?.error||'Could not delete the label.');
    if(item.missing)await reloadTemplates();
  }catch(error){await(window.alertAction?.({message:error.message})??window.alert(error.message));await reloadTemplates();}
  renderSetupTemplates();
}
// svg-select.js loads after this file, so the list is made when Page Setup opens.
function enhanceSetupTemplates(select){
  window.SvgSelect?.closeList();
  if(setupTemplateList||!window.SvgSelect)return;
  setupTemplateList=window.SvgSelect.enhance(select,{iconFor:()=>'',remove:{run:removeSetupTemplate,blocked:file=>file===(current?.file||'')?'This label is open. Open another label before you delete this one.':''}});
  setupTemplateList.button.id='setupTemplateButton';document.querySelector('label[for="setupTemplateSelect"]').htmlFor='setupTemplateButton';
}
function renderSetupTemplates(){const select=document.getElementById('setupTemplateSelect');enhanceSetupTemplates(select);select.replaceChildren();const items=window.projectHomeData?.().templates||[];for(const item of items){const option=document.createElement('option');option.value=item.file;option.textContent=item.name||item.file;select.append(option);}if(!items.some(item=>item.file===current?.file)){const option=document.createElement('option');option.value=current?.file||'';option.textContent=editing?.name||'Current label';select.prepend(option);}select.value=current?.file||'';}
document.getElementById('pageSetupOpen').addEventListener('click',renderSetupTemplates);
document.getElementById('setupTemplateSelect').onchange=async event=>{await closeSetup();await window.selectProjectTemplate(event.target.value);document.getElementById('pageSetupOpen').click();document.getElementById('tabTemplates').click();};
const copyTemplateButton=document.getElementById('setupTemplateCopy');
const copyTemplateStatus=document.createElement('p');
copyTemplateStatus.setAttribute('role','status');
copyTemplateButton.after(copyTemplateStatus);
copyTemplateButton.onclick=async()=>{
  if(!editing||copyTemplateButton.disabled)return;
  copyTemplateButton.disabled=true;
  copyTemplateStatus.textContent='Choose where to save the template…';
  try{
    readEditorIntoDraft();
    const result=await window.zebra.saveFile({documentKind:'label',defaultName:(editing.name||'label')+'-copy.qlabel',content:JSON.stringify(labelForSave(editing),null,2)});
    if(result?.error)throw Error(result.error);
    if(!result?.path){copyTemplateStatus.textContent='Save cancelled.';return;}
    copyTemplateStatus.textContent='Template saved to '+result.path;
    await reloadTemplates();
    renderSetupTemplates();
  }catch(error){copyTemplateStatus.textContent=error.message;}
  finally{copyTemplateButton.disabled=false;}
};
orderSection.insertAdjacentHTML('beforeend','<label>Starting corner</label><select id="orderCorner"><option value="top-left">Top left</option><option value="top-right">Top right</option><option value="bottom-left">Bottom left</option><option value="bottom-right">Bottom right</option></select>');
for(const [id,key,fallback] of [['shapeType','label_shape','rectangle'],['shapeBorder','print_border',false],['orderCorner','print_corner','top-left']]){const input=document.getElementById(id);input.onchange=()=>{if(!editing)return;pushSnapshot();editing[key]=input.type==='checkbox'?input.checked:input.value;drawEditorCanvas();touchEditor();document.dispatchEvent(new Event('preview-updated'));document.querySelectorAll('[data-shape-choice]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.shapeChoice===editing.label_shape)));};document.getElementById('pageSetupOpen').addEventListener('click',()=>{if(input.type==='checkbox')input.checked=editing[key]??fallback;else input.value=editing[key]??fallback;});}
const borderThicknessInput=document.getElementById('shapeThickness');
borderThicknessInput.dataset.measureUnit='system';
let borderThicknessUnit='';
function borderThicknessLimits(){const unit=measureUnit(),dpi=editing?.dpi;return {min:Math.ceil((mmToUnit(.1,unit,dpi)-1e-9)*100)/100,max:Math.floor((mmToUnit(5,unit,dpi)+1e-9)*100)/100};}
function refreshBorderThickness(){if(!editing)return;const {min,max}=borderThicknessLimits();borderThicknessInput.min=String(min);borderThicknessInput.max=String(max);borderThicknessInput.step='0.01';const shown=mmToUnit(editing.border_width_mm??.3,measureUnit(),editing.dpi);borderThicknessInput.value=(Math.max(min,Math.min(max,Math.floor((shown+1e-9)*100)/100))).toFixed(2);borderThicknessInput.dataset.borderDisplay=borderThicknessInput.value;borderThicknessInput.dataset.borderUnit=measureUnit();borderThicknessUnit=measureUnit();}
function updateBorderThickness(commit){if(!editing)return;const input=borderThicknessInput,match=/^(\d*\.\d{2})\d+$/.exec(input.value);if(match)input.value=match[1];if(input.value==='')return;if(input.value===input.dataset.borderDisplay&&input.dataset.borderUnit===measureUnit())return;const n=Number(input.value),{min,max}=borderThicknessLimits();if(!Number.isFinite(n))return;if(!commit&&(n<min||n>max))return;const value=Math.max(min,Math.min(max,n)),mm=unitToMm(value,measureUnit(),editing.dpi);if(mm!==editing.border_width_mm){pushSnapshot();editing.border_width_mm=mm;drawEditorCanvas();touchEditor();document.dispatchEvent(new Event('preview-updated'));}if(commit){input.value=value.toFixed(2);input.dataset.borderDisplay=input.value;input.dataset.borderUnit=measureUnit();}}
borderThicknessInput.addEventListener('input',()=>updateBorderThickness(false));
borderThicknessInput.addEventListener('change',()=>updateBorderThickness(true));
borderThicknessInput.addEventListener('blur',()=>{if(borderThicknessInput.value==='')refreshBorderThickness();else updateBorderThickness(true);});
document.getElementById('pageSetupOpen').addEventListener('click',refreshBorderThickness);
document.getElementById('stockPredefinedPanel').insertAdjacentHTML('beforeend','<div class="stock-predefined-fields"><label for="stockCategory">Category</label><select id="stockCategory"><option value="document">Document Specific</option><option value="catalog">Common sizes</option><option value="standard">Standard sizes</option><option value="user">User Defined</option></select><label for="stockManufacturer" id="stockManufacturerLabel" hidden>Group</label><select id="stockManufacturer" hidden aria-label="Stock group"></select><label for="stockList">Stock name</label><select id="stockList" size="8" aria-label="Available label stocks"></select><label for="stockSaveName">Name for saved stock</label><input id="stockSaveName" type="text" placeholder="Use current stock name"><div class="stock-list-actions"><button type="button" id="stockSave">Save…</button><button type="button" id="stockDelete" disabled>Delete</button></div><p id="stockSaveStatus" role="status" aria-live="polite"></p></div>');
const stockUiStyle=document.createElement('style');stockUiStyle.textContent='#setupStock #stockPredefinedPanel{width:100%;min-width:0;align-self:stretch;box-sizing:border-box}#setupStock #stockPredefinedPanel .stock-predefined-fields{display:flex;flex-direction:column;width:100%;min-width:0;flex:1;align-self:stretch}#setupStock #stockCategory,#setupStock #stockList,#setupStock #stockManufacturer{box-sizing:border-box;display:block;width:100%;max-width:none;margin:5px 0 12px;padding:6px}#setupStock #stockList{flex:1 1 auto;height:185px;min-height:185px;max-height:min(340px,42vh)}#setupStock [role=tabpanel][hidden]{display:none!important}#setupStock:not([data-active-stock-panel]) [role=tabpanel]:not(#stockPredefinedPanel){display:none!important}#setupStock[data-active-stock-panel=predefined] #stockRfidPanel,#setupStock[data-active-stock-panel=predefined] #stockMagneticPanel,#setupStock[data-active-stock-panel=rfid] #stockPredefinedPanel,#setupStock[data-active-stock-panel=rfid] #stockMagneticPanel,#setupStock[data-active-stock-panel=magnetic-stripe] #stockPredefinedPanel,#setupStock[data-active-stock-panel=magnetic-stripe] #stockRfidPanel{display:none!important}#setupStock:not([hidden])[data-active-stock-panel=predefined] #stockPredefinedPanel{display:flex!important;flex-direction:column;min-height:280px}#setupStock:not([hidden])[data-active-stock-panel=rfid] #stockRfidPanel,#setupStock:not([hidden])[data-active-stock-panel=magnetic-stripe] #stockMagneticPanel{display:block!important}#setupStock #stockPredefinedPanel .stock-list-actions{margin-top:8px;display:flex;justify-content:flex-start;gap:8px;padding-top:0;align-self:flex-start}#setupStock .stock-list-actions button{min-width:82px}#setupStock #stockDelete:disabled{opacity:.5;cursor:default}#setupStock #stockLegacyFields{display:none!important}';document.head.append(stockUiStyle);
const standardStocks=[{name:'Custom',width_mm:null,height_mm:null,stock:{type:'die-cut',liner_left_mm:1.27,liner_right_mm:1.27}},{name:'51 × 25 mm',width_mm:51,height_mm:25,stock:{type:'die-cut',liner_left_mm:1.27,liner_right_mm:1.27}},{name:'63.5 × 63.5 mm',width_mm:63.5,height_mm:63.5,stock:{type:'die-cut',liner_left_mm:1.27,liner_right_mm:1.27}},{name:'102 × 51 mm',width_mm:102,height_mm:51,stock:{type:'die-cut',liner_left_mm:1.27,liner_right_mm:1.27}},{name:'102 × 152 mm',width_mm:102,height_mm:152,stock:{type:'die-cut',liner_left_mm:1.27,liner_right_mm:1.27}}];
let savedStockList=[],stockWritePending=false;
stockUiStyle.textContent+='#setupStock #stockManufacturer[hidden],#setupStock #stockManufacturerLabel[hidden]{display:none!important}#setupStock #stockSaveStatus{margin:6px 0;min-height:1.2em}';
function renderStockList(){const category=document.getElementById('stockCategory'),list=document.getElementById('stockList'),manufacturer=document.getElementById('stockManufacturer'),manufacturerLabel=document.getElementById('stockManufacturerLabel');if(!category||!list)return;const showCatalog=category.value==='catalog';if(manufacturer){manufacturer.hidden=!showCatalog;manufacturer.disabled=!showCatalog;}if(manufacturerLabel)manufacturerLabel.hidden=!showCatalog;let items=[];if(category.value==='document'){if(editing?.stock?.name)items=[{name:editing.stock.name,detail:'Current document stock',document:true}];}else if(showCatalog){if(manufacturer&&!manufacturer.options.length){const all=(window.QLabelStockCatalog?.getManufacturers?.()||[]).filter(Boolean),printer=window.getDocumentPrinter?.()||'',names=window.StockCatalogUi?.sortManufacturersForPrinter?.(all,printer)||all;manufacturer.replaceChildren(...names.map(name=>{const option=document.createElement('option');option.value=name;option.textContent=name;return option;}));if(!manufacturer.value)manufacturer.value=window.StockCatalogUi?.defaultStockCategoryForPrinter?.(printer,window.QLabelStockCatalog)||names[0]||'';}items=(window.QLabelStockCatalog?.getStocks(manufacturer?.value)||[]).map(stock=>({...stock,catalog:true,displayName:stock.name,detail:`${formatSize(stock.width_mm,stock.height_mm,measureUnit(),editing?.dpi)} · ${stock.printer_type||'Roll'}`}));}else if(category.value==='standard'){items=standardStocks.map(item=>({...item,displayName:item.width_mm?formatSize(item.width_mm,item.height_mm,measureUnit(),editing?.dpi):item.name,detail:item.width_mm?`${formatSize(item.width_mm,item.height_mm,measureUnit(),editing?.dpi)} · Die-cut`: 'Set size on Page tab'}));}else items=savedStockList.map(item=>({...item,detail:`${formatSize(item.width_mm,item.height_mm,measureUnit(),editing?.dpi)} · ${item.stock?.type||'die-cut'}`}));list.replaceChildren();items.forEach((item,index)=>{const option=document.createElement('option');option.value=String(index);option.textContent=item.displayName||item.name;option.title=item.detail||'';list.append(option);});if(!items.length){const option=document.createElement('option');option.textContent=category.value==='document'?'No stock selected':showCatalog?'No catalog stocks in this category':'No user stocks saved';option.disabled=true;list.append(option);}const selectedIndex=items.findIndex(item=>item.name===editing?.stock?.name&&(showCatalog?item.manufacturer===editing?.stock?.manufacturer:true));list.selectedIndex=selectedIndex>=0?selectedIndex:-1;list._items=items;const remove=document.getElementById('stockDelete');remove.disabled=stockWritePending||category.value!=='user'||list.selectedIndex<0;}
document.getElementById('stockCategory').onchange=renderStockList;
document.getElementById('stockManufacturer')?.addEventListener('change',renderStockList);
document.getElementById('stockList').onchange=()=>{const item=document.getElementById('stockList')._items?.[Number(document.getElementById('stockList').value)];if(!editing||!item||item.document||document.getElementById('stockList').selectedIndex<0)return;readEditorIntoDraft();pushSnapshot();if(item.catalog&&window.StockApply?.applyCatalogStockToTemplate){window.StockApply.applyCatalogStockToTemplate(editing,item);window.layoutReplaced?.();}else{if(item.width_mm){editing.width_mm=item.width_mm;editing.height_mm=item.height_mm;const page=editing.page;if(page?.enabled){page.width_mm=item.width_mm*(page.columns||1)+(page.left_mm||0)+(page.right_mm||0)+((page.columns||1)-1)*(page.gap_x_mm||0);page.height_mm=item.height_mm*(page.rows||1)+(page.top_mm||0)+(page.bottom_mm||0)+((page.rows||1)-1)*(page.gap_y_mm||0);}}editing.stock={name:item.name,type:item.stock?.type||'die-cut',liner_left_mm:Number(item.stock?.liner_left_mm)||0,liner_right_mm:Number(item.stock?.liner_right_mm)||0};editing.media_tracking={'die-cut':'Y',continuous:'N','black-mark':'M'}[editing.stock.type]||'Y';}refreshEditorUI();touchEditor();renderStockList();};
const stockStatus=document.getElementById('stockSaveStatus');
const stockSave=document.getElementById('stockSave'),stockDelete=document.getElementById('stockDelete');
const stockList=document.getElementById('stockList'),stockCategory=document.getElementById('stockCategory');
const stockSaveName=document.getElementById('stockSaveName');

async function persistStockLibrary(next){
  const response=await window.zebra.saveSettings({stockLibrary:next});
  if(response?.error)throw Error(response.error);
  const saved=await window.zebra.getSettings();
  if(JSON.stringify(saved?.stockLibrary)!==JSON.stringify(next))throw Error('Could not verify the saved stock list.');
  savedStockList=saved.stockLibrary;
}
function stockBusy(busy){
  stockWritePending=busy;
  stockSave.disabled=busy;
  stockDelete.disabled=busy||stockCategory.value!=='user'||stockList.selectedIndex<0;
}
stockSave.onclick=async()=>{
  if(!editing||stockWritePending)return;
  const name=String(stockSaveName.value||document.getElementById('stockName').value||editing.stock?.name||'').trim();
  if(!name){stockStatus.textContent='Enter a name for this stock.';stockSaveName.focus();return;}
  stockBusy(true);
  stockStatus.textContent='Saving stock…';
  try{
    readEditorIntoDraft();
    const record={name,width_mm:Number(editing.width_mm),height_mm:Number(editing.height_mm),stock:{...(editing.stock||{}),name}};
    if(!(record.width_mm>0&&record.height_mm>0))throw Error('Enter a valid label width and height on the Page tab.');
    await persistStockLibrary([record,...savedStockList.filter(item=>item.name.toLowerCase()!==name.toLowerCase())]);
    stockCategory.value='user';
    renderStockList();
    stockList.value='0';
    stockSaveName.value='';
    stockStatus.textContent='Saved “'+name+'” in User Defined. Select it from Stock name to reuse it.';
  }catch(error){stockStatus.textContent='Could not save stock: '+error.message;}
  finally{stockBusy(false);}
};
stockDelete.onclick=async()=>{
  if(stockWritePending||stockCategory.value!=='user'||stockList.selectedIndex<0)return;
  const index=Number(stockList.value),record=savedStockList[index];
  if(!record)return;
  stockBusy(true);
  try{
    await persistStockLibrary(savedStockList.filter((_,i)=>i!==index));
    renderStockList();
    stockStatus.textContent='Deleted “'+record.name+'”.';
  }catch(error){stockStatus.textContent='Could not delete stock: '+error.message;}
  finally{stockBusy(false);}
};
document.getElementById('pageSetupOpen').addEventListener('click',async()=>{
  if(stockWritePending)return;
  readEditorIntoDraft();
  try{
    const saved=await window.zebra.getSettings();
    if(stockWritePending)return;
    savedStockList=Array.isArray(saved?.stockLibrary)?saved.stockLibrary:[];
    renderStockList();
  }catch(error){stockStatus.textContent='Could not load saved stocks: '+error.message;}
});

workspaceModal("Printers and Templates",document.querySelector(".sidebar"),"M3 6h7l2 2h9v12H3z M3 6V3h7l2 3");
const previewSettings=document.createElement("div");previewSettings.append(document.getElementById("previewControls"),document.getElementById("exportPngBtn"));const bgRow=document.createElement("label");bgRow.style.cssText="display:flex;align-items:center;gap:10px;margin-top:18px";bgRow.textContent="Workspace background";const bgPicker=document.createElement("input");bgPicker.type="color";bgPicker.id="previewBackgroundColor";bgPicker.value='#d1d5db';bgPicker.setAttribute("aria-label","Workspace background color");bgRow.append(bgPicker);bgRow.hidden=true;previewSettings.append(bgRow);const applyBg=()=>{const color=bgPicker.value;document.querySelector(".preview-pane").style.setProperty("--preview-workspace",color);localStorage.setItem("previewWorkspaceColor",color);document.dispatchEvent(new Event("preview-updated"))};applyBg();bgPicker.addEventListener("input",applyBg);workspaceModal("Preview Settings",previewSettings,"M4 3v18 M12 3v18 M20 3v18 M1 8h6 M9 15h6 M17 8h6");

const scrollbarSettings=document.createElement('fieldset');scrollbarSettings.style.cssText='margin-top:16px;border:1px solid var(--border);border-radius:6px;padding:10px 12px';scrollbarSettings.innerHTML='<legend>Workspace scrollbars</legend><label class="checkbox"><input id="showHorizontalPreviewScrollbar" type="checkbox" checked><span>Show bottom scrollbar</span></label><label class="checkbox"><input id="showVerticalPreviewScrollbar" type="checkbox" checked><span>Show right scrollbar</span></label>';previewSettings.append(scrollbarSettings);
taskPreviewScrollStyle.textContent+='body.preview-hide-horizontal-scrollbar .preview-frame .preview-scrollbar.horizontal,body.preview-hide-vertical-scrollbar .preview-frame .preview-scrollbar.vertical,body.preview-hide-horizontal-scrollbar .preview-frame .preview-scrollbar-corner,body.preview-hide-vertical-scrollbar .preview-frame .preview-scrollbar-corner{display:none!important}body.preview-hide-vertical-scrollbar .preview-scrollbar.horizontal{right:0}body.preview-hide-horizontal-scrollbar .preview-scrollbar.vertical{bottom:0}';
const scrollbarOptions=[['showHorizontalPreviewScrollbar','previewHorizontalScrollbar','preview-hide-horizontal-scrollbar'],['showVerticalPreviewScrollbar','previewVerticalScrollbar','preview-hide-vertical-scrollbar']];
function applyScrollbarVisibility(saved){for(const [id,key,hiddenClass] of scrollbarOptions){const show=saved[key]!==false;document.getElementById(id).checked=show;document.body.classList.toggle(hiddenClass,!show);}document.getElementById('previewFrame')?.querySelectorAll('.preview-scrollbar').forEach(track=>track._syncPreviewScrollbar?.());document.dispatchEvent(new Event('preview-updated'));}
for(const [id,key] of scrollbarOptions)document.getElementById(id).addEventListener('change',()=>{const next=Object.fromEntries(scrollbarOptions.map(([inputId,settingKey])=>[settingKey,document.getElementById(inputId).checked]));Object.assign(settings,next);applyScrollbarVisibility(next);void window.zebra.saveSettings(next);});
window.zebra.getSettings().then(saved=>{Object.assign(typeof settings!=='undefined'?settings:{},saved);window.WorkspaceLayoutPersistence?.applyPreviewScrollbars?.(saved)||applyScrollbarVisibility(saved);});
const rulerCoordinatesField=document.createElement('label');rulerCoordinatesField.className='checkbox';rulerCoordinatesField.style.cssText='margin-top:14px';rulerCoordinatesField.innerHTML='<input type="checkbox" id="showRulerCoordinates" checked><span id="showRulerCoordinatesLabel">Rulers with pointer numbers (e.g. 3.28 in)</span>';previewSettings.append(rulerCoordinatesField);
const rulerCoordinatesToggle=document.getElementById('showRulerCoordinates');rulerCoordinatesToggle.addEventListener('change',()=>window.RulerCoordinates.applyRulerCoordinates(rulerCoordinatesToggle.checked,{persist:true}));window.zebra.getSettings().then(saved=>window.RulerCoordinates.applyRulerCoordinates(window.RulerCoordinates.savedRulerCoordinatesVisible(saved)));
const navBar=document.querySelector('.edbar');
const measureNavBar=()=>{if(!navBar)return;const rect=navBar.getBoundingClientRect(),style=getComputedStyle(navBar),visible=style.display!=='none'&&rect.height>0;document.documentElement.style.setProperty('--visible-navbar-height',Math.ceil(visible?rect.height:0)+'px');if(visible){navBar.style.setProperty('visibility','visible','important');navBar.style.setProperty('opacity','1','important');navBar.style.setProperty('transform','none','important');navBar.style.setProperty('pointer-events','auto','important');}};
document.addEventListener('navbar-collapsed-changed',()=>requestAnimationFrame(measureNavBar));
document.body.classList.add('navbar-fixed','preview-nav-visible');
document.body.classList.remove('sidebar-auto-hide');
measureNavBar();
if(navBar&&'ResizeObserver'in window){const navbarObserver=new ResizeObserver(()=>requestAnimationFrame(measureNavBar));navbarObserver.observe(navBar);new MutationObserver(()=>requestAnimationFrame(measureNavBar)).observe(navBar,{attributes:true,attributeFilter:['class','style','hidden'],childList:true,subtree:true});}
window.addEventListener('resize',()=>requestAnimationFrame(measureNavBar),{passive:true});
window.addEventListener('focus',()=>requestAnimationFrame(measureNavBar));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)requestAnimationFrame(measureNavBar);});
setTimeout(measureNavBar,250);setTimeout(measureNavBar,1000);
window.zebra.getSettings().then(saved=>{Object.assign(typeof settings!=='undefined'?settings:{},saved);window.WorkspaceLayoutPersistence?.restoreWorkspaceLayout?.(saved);if(saved?.navbarMode!=='fixed'||saved?.sidebarMode!=='fixed')window.zebra.saveSettings({navbarMode:'fixed',sidebarMode:'fixed'});});
// SVG choices remain visible in the menu and update the existing shape control.
shapeSection.insertAdjacentHTML('beforeend','<label for="shapeRadius">Corner radius (mm)</label><input id="shapeRadius" type="number" min="0" step="0.1" value="2">');
const radiusInput=document.getElementById('shapeRadius');radiusInput.dataset.measureUnit='system';radiusInput.insertAdjacentHTML('afterend','<div class="radius-slider"><span>Less rounded</span><input id="shapeRadiusSlider" type="range" min="0" max="25" step="0.1" value="2" aria-label="Corner radius"><span>More rounded</span></div><small>Square corners to fully rounded. Increase the radius for softer corners.</small>');const radiusSlider=document.getElementById('shapeRadiusSlider');function syncRadius(){const maxMm=Math.max(0,Math.min(Number(editing?.width_mm)||50,Number(editing?.height_mm)||25)/2),unit=measureUnit(),max=mmToUnit(maxMm,unit,editing?.dpi);radiusInput.max=radiusSlider.max=String(max);radiusInput.step='0.01';radiusSlider.step=radiusInput.step;radiusLabel.textContent=`Corner radius (${unitSuffix()})`;radiusInput.value=formatPageMarginInput(Math.min(maxMm,Math.max(0,Number(editing?.corner_radius_mm??2))),unit,editing?.dpi);radiusSlider.value=radiusInput.value;radiusInput.disabled=radiusSlider.disabled=editing?.label_shape!=='rounded';}function setRadius(input){if(!editing||input.value===''||!input.checkValidity())return;pushSnapshot();editing.corner_radius_mm=unitToMm(input.value,measureUnit(),editing?.dpi);editing.corner_radius_design_mm=editing.corner_radius_mm;syncRadius();drawEditorCanvas();touchEditor();document.dispatchEvent(new Event('preview-updated'));}radiusInput.oninput=()=>setRadius(radiusInput);radiusSlider.oninput=()=>setRadius(radiusSlider);document.getElementById('pageSetupOpen').addEventListener('click',syncRadius);document.getElementById('shapeType').addEventListener('change',syncRadius);document.addEventListener('preview-updated',syncRadius);
const shapeChoices=document.createElement('div');shapeChoices.className='shape-choices';
for(const [value,title,path] of [['rectangle','Rectangle','<rect x="3" y="5" width="26" height="20"/>'],['rounded','Rounded rectangle','<rect x="3" y="5" width="26" height="20" rx="5"/>'],['ellipse','Ellipse','<ellipse cx="16" cy="15" rx="13" ry="10"/>']]){const button=document.createElement('button');button.type='button';button.dataset.shapeChoice=value;button.innerHTML='<svg viewBox="0 0 32 30" aria-hidden="true">'+path+'</svg><span>'+title+'</span>';button.onclick=()=>{const input=document.getElementById('shapeType');input.value=value;input.dispatchEvent(new Event('change',{bubbles:true}));};shapeChoices.append(button);}
function syncShapeChoices(){const selected=editing?.label_shape||'rectangle';for(const button of shapeChoices.children){const active=button.dataset.shapeChoice===selected;button.setAttribute('aria-pressed',String(active));button.classList.toggle('is-active',active);}}
document.getElementById('shapeType').hidden=true;document.getElementById('shapeType').after(shapeChoices);
const shapeChoiceStyle=document.createElement('style');shapeChoiceStyle.textContent='.radius-slider{display:flex;align-items:center;gap:10px;margin:8px 0}.radius-slider input{flex:1;min-width:100px}.shape-choices{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}.shape-choices button{display:flex;align-items:center;gap:8px;padding:8px;border:1px solid var(--border);background:var(--card);color:var(--text);border-radius:4px}.shape-choices button[aria-pressed="true"],.shape-choices button.is-active{border:2px solid #16a34a!important;background:#e8f8ec!important;box-shadow:0 0 0 2px #16a34a33!important;color:#14532d!important}.shape-choices svg{width:32px;height:30px;fill:none;stroke:currentColor;stroke-width:1.6}';document.head.append(shapeChoiceStyle);document.getElementById('pageSetupOpen').addEventListener('click',()=>{syncShapeChoices();requestAnimationFrame(syncShapeChoices);});document.getElementById('shapeType').addEventListener('change',syncShapeChoices);document.addEventListener('preview-updated',syncShapeChoices);syncShapeChoices();


// Keep related settings together while retaining their existing event handlers.
const shapeGroup=document.createElement('fieldset');shapeGroup.className='shape-settings-group';shapeGroup.innerHTML='<legend>Shape</legend>';
const borderGroup=document.createElement('fieldset');borderGroup.className='shape-settings-group';borderGroup.innerHTML='<legend>Border</legend>';
const shapeHeading=shapeSection.querySelector('h3');shapeHeading?.remove();
const shapeSelect=document.getElementById('shapeType'),radiusLabel=shapeSection.querySelector('label[for="shapeRadius"]'),radiusHelp=radiusSlider.closest('.radius-slider').nextElementSibling;
const borderCheckbox=document.getElementById('shapeBorder').closest('label'),borderWidth=document.getElementById('shapeThickness'),borderLabel=borderWidth.previousElementSibling,borderHelp=shapeSection.querySelector('p.mini');
const updateShapeUnitLabels=()=>{radiusLabel.textContent=`Corner radius (${unitSuffix()})`;borderLabel.textContent=`Border width (${unitSuffix()})`;};
document.getElementById('pageSetupOpen').addEventListener('click',()=>{updateShapeUnitLabels();refreshBorderThickness();});
document.addEventListener('preview-updated',()=>{updateShapeUnitLabels();if(borderThicknessUnit!==measureUnit()){borderThicknessUnit=measureUnit();refreshBorderThickness();}});
shapeGroup.append(shapeSelect,shapeChoices,radiusLabel,radiusInput,radiusSlider.closest('.radius-slider'),radiusHelp);
borderGroup.append(borderCheckbox,borderLabel,borderWidth,borderHelp);
shapeSection.append(shapeGroup,borderGroup);
const syncBorderOptions=()=>{const hidden=!document.getElementById('shapeBorder').checked;for(const node of [borderLabel,borderWidth,borderHelp])node.hidden=hidden;};
document.getElementById('shapeBorder').addEventListener('change',syncBorderOptions);
document.getElementById('pageSetupOpen').addEventListener('click',syncBorderOptions);
syncBorderOptions();
const borderVisibilityStyle=document.createElement('style');borderVisibilityStyle.textContent='#setupShape .shape-settings-group > [hidden],#setupShape .shape-settings-group .unit-number:has(#shapeThickness[hidden]){display:none!important}';document.head.append(borderVisibilityStyle);
const groupingStyle=document.createElement('style');groupingStyle.textContent='#setupShape{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px 10px;align-content:start}#pageSetupDialog #setupShape .shape-settings-group{margin:0;padding:8px 10px}#pageSetupDialog #setupShape .shape-settings-group legend{padding:0 4px}#pageSetupDialog #setupShape .shape-settings-group>label:not(.checkbox){margin-top:6px}#pageSetupDialog #setupShape .shape-choices{margin:4px 0;gap:4px}#pageSetupDialog #setupShape .shape-choices button{flex:1;min-width:0;padding:5px 4px;flex-direction:column;align-items:center;gap:3px;font-size:10px;line-height:1.2}#pageSetupDialog #setupShape .shape-choices span{text-align:center}#pageSetupDialog #setupShape .radius-slider{margin:4px 0;gap:6px;font-size:10px}#pageSetupDialog #setupShape .shape-settings-group small{margin-top:4px;font-size:10px;line-height:1.35}#setupShape .shape-settings-group{margin:10px 0 16px;padding:12px;border:1px solid var(--border);border-radius:5px;min-width:0}#setupShape .shape-settings-group legend{font-weight:600;padding:0 6px}#setupShape .shape-settings-group>label:not(.checkbox){display:block;margin-top:10px}#setupShape .shape-settings-group>input[type=number]{width:100%;box-sizing:border-box}#setupShape .shape-settings-group small{display:block;color:var(--muted);margin-top:8px}@media(max-width:560px){#setupShape{grid-template-columns:minmax(0,1fr)}}';document.head.append(groupingStyle);
})();
