(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./object-property-values'),require('./object-properties-position'),require('./object-properties-border'),require('./object-properties-line'),require('./print-condition-dialog'));else root.ObjectPropertiesPages=factory(root.ObjectPropertyValues,root.ObjectPropertiesPosition,root.ObjectPropertiesBorder,root.ObjectPropertiesLine,root.PrintConditionDialog);})(typeof globalThis!=='undefined'?globalThis:this,function(Values,PositionPage,BorderPage,LinePage,ConditionDialog){
 'use strict';
 function mountPage(host,options){
  const {page,objectId,controller,template,onChange=()=>{},onDiagnostic=()=>{}}=options;
  if(page==='Line')return LinePage.mountPage(host,options);
  if(page==='Position')return PositionPage.mountPage(host,options);
  if(page==='Border')return BorderPage.mountPage(host,options);
  if(page!=='Object')return null;
  const d=host.ownerDocument,el=(tag,text)=>{const node=d.createElement(tag);if(text!==undefined)node.textContent=text;return node;};let disposed=false,dialog=null;
  const current=()=>controller.getObject(objectId),change=fn=>{if(disposed)return;controller.updateObject(objectId,fn);onChange();};
  const group=el('div');group.className='op-object-fields';
  const control=(caption,key,kind='text')=>{const label=el('label'),input=el(kind==='textarea'?'textarea':'input');label.append(el('span',caption));input.name=key;if(kind!=='textarea')input.type=kind;if(kind==='checkbox')input.checked=current()[key]===true;else input.value=current()[key]??'';if(kind==='textarea')input.rows=3;input.oninput=()=>change(object=>{object[key]=kind==='checkbox'?input.checked:input.value;});label.append(input);group.append(label);return input;};
  control('Object name','label');control('Comments','comments','textarea');control('Preprinted','preprinted','checkbox');
  const label=el('label'),row=el('div'),summary=el('input'),action=el('button','⚙');label.append(el('span','Print when'));summary.name='print_when_summary';summary.disabled=true;summary.tabIndex=-1;action.innerHTML='<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M2 3h8v11H2zM7 6l5-5 3 3-5 5H7z"/></svg>';action.type='button';action.title='Change Print When…';action.setAttribute('aria-label',action.title);row.className='op-summary-action';row.append(summary,action);label.append(row);group.append(label);
  function refresh(){summary.value=Values.conditionSummary(current().print_when||{mode:'always'},template.sourceDefinitions||{});}
  function close(){if(dialog){const active=dialog;dialog=null;active.close();}}
  action.onclick=()=>{if(disposed)return;close();dialog=ConditionDialog.open({document:d,condition:current().print_when||{mode:'always'},definitions:template.sourceDefinitions||{},onCommit:condition=>{change(object=>{object.print_when=condition;});refresh();},onClose:()=>{dialog=null;action.focus();}});};
  host.append(group);refresh();return {dispose(){disposed=true;close();}};
 }
 return {mountPage};
});
