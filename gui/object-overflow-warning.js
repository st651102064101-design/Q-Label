'use strict';
// Warns before printing or saving when objects extend past the label edge, so parts of them would be cut off.
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.ObjectOverflowWarning=api;
})(typeof window!=='undefined'?window:globalThis,function(){
  const MAX_LISTED=8;
  const SUPPRESS_SETTING_KEY='objectOverflowWarningMutedDate';
  const SUPPRESS_CHECKBOX_LABEL='Do not display this warning again for the remainder of today.';

  function localDateKey(date=new Date()){
    const year=date.getFullYear(),month=date.getMonth()+1,day=date.getDate();
    return year+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0');
  }

  function isOverflowWarningSuppressedForToday(scope=globalThis){
    const stored=scope.settings?.[SUPPRESS_SETTING_KEY];
    return stored===localDateKey();
  }

  function suppressOverflowWarningForToday(scope=globalThis){
    const dateKey=localDateKey();
    if(scope.settings)scope.settings[SUPPRESS_SETTING_KEY]=dateKey;
    if(typeof scope.zebra?.saveSettings==='function')void scope.zebra.saveSettings({[SUPPRESS_SETTING_KEY]:dateKey});
  }

  function objectName(element,index){
    const label=String(element?.label||element?.name||'').trim();
    return label||('Object '+(index+1));
  }

  // Names of the enabled objects whose drawn area crosses the label edge.
  function findObjectsPastPaper(scope=globalThis){
    try{
      // `editing` is a top-level let of renderer.js: visible by name to other classic scripts, but not as a property of window.
      const editing=typeof scope.getEditingTemplate==='function'?scope.getEditingTemplate():scope.editing;
      if(!editing||!Array.isArray(editing.elements)||!scope.LabelPreview?.computeBoxes||typeof scope.designPaperBounds!=='function'||typeof scope.objectOverflowsPaperShape!=='function')return [];
      const paper=scope.designPaperBounds(),boxes=scope.LabelPreview.computeBoxes(editing,scope.sampleData(editing)),svg=typeof scope.liveOverlay==='function'?scope.liveOverlay():null,found=[];
      for(const box of boxes){
        const element=editing.elements[box.index];
        if(!element||element.enabled===false)continue;
        let area=box;
        if(element.type==='text'&&!Number(element.rotation_deg)&&typeof scope.textDrawnBounds==='function'){
          const grown=scope.textDrawnBounds(box,element,svg);
          if(grown)area={...box,x:grown.x,y:grown.y,w:grown.w,h:grown.h};
        }
        const bounds=scope.ObjectDistanceGuides?.bounds?.({...area,rotation_deg:Number(element.rotation_deg)||0})||{left:area.x,top:area.y,right:area.x+area.w,bottom:area.y+area.h};
        if(scope.objectOverflowsPaperShape(bounds,paper))found.push(objectName(element,box.index));
      }
      return found;
    }catch(error){return [];}
  }

  function describe(names,actionLabel){
    const count=names.length,listed=names.slice(0,MAX_LISTED),more=count-listed.length;
    return {
      title:count===1?'An object runs past the label edge':count+' objects run past the label edge',
      message:actionLabel==='Print'?'The parts outside the label edge will be cut off in this print.':'The parts outside the label edge will be cut off whenever this label is printed.',
      names:listed,
      more:more>0?'and '+more+' more':'',
      confirmLabel:actionLabel+' anyway',
      cancelLabel:'Go back and fix',
    };
  }

  // Resolves true to continue, false to stop. Nothing is shown when no object crosses the edge.
  function confirmObjectsPastPaper(actionLabel='Save',scope=globalThis,preflight){
    const names=preflight||findObjectsPastPaper(scope);
    if(!names.length)return Promise.resolve(true);
    if(isOverflowWarningSuppressedForToday(scope))return Promise.resolve(true);
    const doc=scope.document,info=describe(names,actionLabel);
    if(preflight){
      info.title='Check the printed label';
      info.message='Check the printable area and barcode clearances before continuing.';
    }
    if(!doc?.body||typeof doc.createElement!=='function')return Promise.resolve(true);
    return new Promise(resolve=>{
      const dialog=doc.createElement('dialog');
      dialog.className='overflow-warning-dialog';dialog.setAttribute('role','alertdialog');dialog.setAttribute('aria-labelledby','overflowWarningTitle');
      dialog.style.cssText='border:1px solid #fca5a5;border-radius:10px;padding:0;max-width:440px;width:calc(100vw - 48px);box-shadow:0 18px 50px rgba(15,23,42,.35);font:13px/1.45 "Segoe UI",system-ui,sans-serif;color:#1f2937;background:#fff';
      const body=doc.createElement('div');body.style.cssText='padding:18px 20px 8px';
      const title=doc.createElement('div');title.id='overflowWarningTitle';title.textContent=info.title;title.style.cssText='font-size:15px;font-weight:600;color:#b91c1c;margin-bottom:6px';
      const text=doc.createElement('div');text.textContent=info.message;text.style.cssText='margin-bottom:8px';
      const list=doc.createElement('ul');list.style.cssText='margin:0 0 6px;padding-left:20px';
      for(const name of info.names){const item=doc.createElement('li');item.textContent=name;list.appendChild(item);}
      if(info.more){const item=doc.createElement('li');item.textContent=info.more;item.style.listStyle='none';item.style.marginLeft='-4px';item.style.color='#6b7280';list.appendChild(item);}
      const suppress=doc.createElement('label');suppress.style.cssText='display:flex;align-items:flex-start;gap:8px;margin:10px 0 4px;cursor:pointer;color:#374151';
      const suppressCheck=doc.createElement('input');suppressCheck.type='checkbox';suppressCheck.style.cssText='margin:2px 0 0';
      const suppressText=doc.createElement('span');suppressText.textContent=SUPPRESS_CHECKBOX_LABEL;
      suppress.append(suppressCheck,suppressText);
      body.append(title,text,list,suppress);
      const bar=doc.createElement('div');
      bar.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr));gap:8px;padding:10px 16px 16px';
      const back=doc.createElement('button');back.type='button';
      const go=doc.createElement('button');go.type='button';
      for(const [button,label,key,shortcut] of [[go,info.confirmLabel,'Ctrl+Enter','Control+Enter'],[back,info.cancelLabel,'Enter','Enter']]){
        const isBack=button===back;
        button.style.cssText='box-sizing:border-box;display:flex;align-items:center;justify-content:center;gap:6px;width:100%;min-height:36px;padding:6px 8px;border-radius:6px;cursor:pointer;font:inherit;white-space:nowrap';
        button.style.cssText+=isBack?';background:#15803d;border:1px solid #15803d;color:#fff':';background:#fff;border:1px solid #cbd5e1;color:#1f2937';
        const caption=doc.createElement('span');
        caption.textContent=label;
        const hint=doc.createElement('kbd');
        hint.textContent=key;
        hint.setAttribute('aria-hidden','true');
        hint.style.cssText='display:inline-block;flex:none;padding:1px 5px;border:0;border-radius:4px;font:600 11px/1.5 "Segoe UI",system-ui,sans-serif;color:inherit;background:'+(isBack?'rgba(255,255,255,.19)':'#eef2f6');
        button.setAttribute('aria-keyshortcuts',shortcut);
        button.append(caption,hint);
      }
      bar.append(go,back);dialog.append(body,bar);
      let settled=false;
      const finish=value=>{if(settled)return;settled=true;try{dialog.close();}catch(error){}dialog.remove();resolve(value);};
      back.addEventListener('click',()=>finish(false));
      go.addEventListener('click',()=>{if(suppressCheck.checked)suppressOverflowWarningForToday(scope);finish(true);});
      dialog.addEventListener('keydown',event=>{
        if(event.key!=='Enter'||event.altKey||event.shiftKey||event.metaKey||event.isComposing||event.keyCode===229)return;
        event.preventDefault();
        event.stopPropagation();
        if(!event.repeat)(event.ctrlKey?go:back).click();
      },true);
      dialog.addEventListener('cancel',event=>{event.preventDefault();finish(false);});
      doc.body.appendChild(dialog);
      if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
      back.focus();
    });
  }

  return {
    findObjectsPastPaper,confirmObjectsPastPaper,describe,
    localDateKey,isOverflowWarningSuppressedForToday,suppressOverflowWarningForToday,
    SUPPRESS_CHECKBOX_LABEL,SUPPRESS_SETTING_KEY,
  };
});
