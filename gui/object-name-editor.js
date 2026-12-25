'use strict';
// Rename the selected object right on the canvas: hover the green name above it to get a pen (drawn inside the name label, so it
// always stays next to the name), click the pen to type (the caret sits at the end), then click the check mark (or press Enter)
// to save. Esc cancels.
(function(root,factory){
  const api=factory(root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.ObjectNameEditor=api;
})(typeof window!=='undefined'?window:globalThis,function(root){
  const CHECK='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m8 12.5 2.8 2.8L16 9.5"/></svg>';
  const STYLE='.selection-name-pen{opacity:0;cursor:pointer;transition:opacity .08s}.selection-name-hit:hover .selection-name-pen,.selection-name-pen:hover{opacity:1}.selection-name-pen:hover circle{fill:#e8f8ec;stroke:#16a34a}';
  const normalize=value=>String(value??'').trim().replace(/\s+/g,' ');

  // Pure rule used on save: the new name, or why it was refused.
  function validateName(elements,element,raw){
    const name=normalize(raw);
    if(!name)return {ok:false,reason:'Enter a name'};
    const taken=(elements||[]).some(other=>other!==element&&normalize(other?.label).toLowerCase()===name.toLowerCase());
    if(taken)return {ok:false,reason:'This name is already used by another object'};
    return {ok:true,name};
  }

  // Put each pen right after the drawn text of its name (the markup only estimates the width).
  function fitRenamePens(doc){
    const measurements=[];
    for(const content of doc.querySelectorAll('.selection-object-name-content')){
      const text=content.querySelector('text'),pen=content.querySelector('[data-name-pen]'),hover=content.querySelector('.selection-name-hover');
      if(!text||!pen||typeof text.getBBox!=='function')continue;
      let box;try{box=text.getBBox();}catch(error){continue;}
      if(!(box.width>0))continue;
      measurements.push({pen,hover,end:box.x+box.width});
    }
    for(const {pen,hover,end} of measurements){
      pen.setAttribute('transform','translate('+(end+12)+' -7)');
      if(hover)hover.setAttribute('width',String(end+24));
    }
  }

  function install(doc=root.document){
    if(!doc||doc.__objectNameEditor)return null;
    doc.__objectNameEditor=true;
    const state={editing:null};
    const style=doc.createElement('style');style.textContent=STYLE;(doc.head||doc.body).appendChild(style);
    // The check mark shown while typing is the only floating control; the pen itself is part of the name label.
    const button=doc.createElement('button');
    button.type='button';button.className='object-name-pen';button.setAttribute('aria-label','Save name');button.title='Save name';
    button.style.cssText='position:fixed;z-index:10050;display:none;place-items:center;width:22px;height:22px;padding:0;border-radius:50%;border:1px solid #86efac;background:#fff;color:#15803d;cursor:pointer;box-shadow:0 1px 4px rgba(15,23,42,.18)';
    button.innerHTML=CHECK;button.hidden=true;
    // An inline display value would override the hidden attribute, so visibility is set through display itself.
    const showCheck=visible=>{button.hidden=!visible;button.style.display=visible?'grid':'none';};
    doc.body.appendChild(button);

    const nameText=()=>{
      const index=typeof root.getEditorSel==='function'?root.getEditorSel():null;
      const template=typeof root.getEditingTemplate==='function'?root.getEditingTemplate():null;
      if(!template||!Number.isInteger(index)||!template.elements?.[index])return null;
      const svg=doc.querySelector('.canvaswrap > svg');
      const nodes=svg?.querySelectorAll('.selection-object-name .selection-object-name-content text');
      if(!nodes||nodes.length!==1)return null;
      return {node:nodes[0],index,template,element:template.elements[index]};
    };
    const placeCheck=(left,top,height)=>{
      button.style.left=Math.round(left+6)+'px';
      button.style.top=Math.round(top+(height-22)/2)+'px';
    };

    function finish(save){
      const edit=state.editing;if(!edit)return;
      if(save){
        const check=validateName(edit.template.elements,edit.element,edit.input.value);
        if(!check.ok){edit.input.title=check.reason;edit.input.style.borderColor='#dc2626';edit.input.focus();return;}
        if(check.name!==edit.element.label&&edit.template.elements.includes(edit.element)){
          root.pushSnapshot?.();edit.element.label=check.name;root.touchEditor?.();root.renderEditorElements?.();root.drawEditorCanvas?.();
        }
      }
      edit.unfollow?.();state.editing=null;edit.input.remove();
      if(edit.node?.isConnected)edit.node.style.visibility='';
      showCheck(false);
    }

    function startEdit(){
      const found=nameText();if(!found||state.editing)return;
      const input=doc.createElement('input');
      input.type='text';input.value=String(found.element.label||'');input.spellcheck=false;input.setAttribute('aria-label','Object name');input.maxLength=64;
      input.style.cssText='position:fixed;z-index:10049;box-sizing:border-box;padding:0 6px;font:600 11px "Segoe UI",sans-serif;color:#15803d;background:#fff;border:1px solid #16a34a;border-radius:4px;outline:none;box-shadow:0 1px 6px rgba(15,23,42,.2)';
      doc.body.appendChild(input);
      found.node.style.visibility='hidden';
      state.editing={input,node:found.node,element:found.element,template:found.template,index:found.index};
      showCheck(true);
      // Follow the name on the canvas: it moves when the canvas scrolls, zooms or redraws.
      state.editing.follow=()=>{
        const live=nameText();if(!live||live.element!==state.editing.element){finish(false);return;}
        if(state.editing.node!==live.node){if(state.editing.node?.isConnected)state.editing.node.style.visibility='';state.editing.node=live.node;}
        live.node.style.visibility='hidden';
        const now=live.node.getBoundingClientRect(),width=Math.max(now.width+24,90);
        input.style.width=Math.round(width)+'px';input.style.height=Math.round(now.height+6)+'px';input.style.left=Math.round(now.left-4)+'px';input.style.top=Math.round(now.top-3)+'px';
        placeCheck(now.left-4+width,now.top-3,now.height+6);
      };
      state.editing.follow();
      // Scrolling the canvas does not always raise a DOM event, so re-measure the name every frame while the field is open.
      const win=doc.defaultView||root;let frame=null;const loop=()=>{if(!state.editing||state.editing.input!==input)return;state.editing.follow();frame=win.requestAnimationFrame(loop);};
      frame=win.requestAnimationFrame(loop);
      state.editing.unfollow=()=>{if(frame!=null)win.cancelAnimationFrame(frame);frame=null;};
      input.focus();const end=input.value.length;input.setSelectionRange(end,end);
      input.addEventListener('input',()=>{input.style.borderColor='#16a34a';input.title='';});
      input.addEventListener('keydown',event=>{
        event.stopPropagation();
        if(event.key==='Enter'){event.preventDefault();finish(true);}
        else if(event.key==='Escape'){event.preventDefault();finish(false);}
      });
      for(const type of ['keyup','keypress','beforeinput','paste','cut','copy'])input.addEventListener(type,event=>event.stopPropagation());
      input.addEventListener('blur',()=>{setTimeout(()=>{if(state.editing&&state.editing.input===input&&doc.activeElement!==button)finish(true);},0);});
    }

    button.addEventListener('pointerdown',event=>{event.preventDefault();event.stopPropagation();});
    button.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();if(state.editing)finish(true);});
    // The pen is part of the canvas SVG, which is rebuilt often, so listen once on the document instead of binding each pen.
    // Editing starts on the press itself: the canvas rebuilds its selection chrome on pointerdown, which can replace the pen
    // before the click is delivered and made the first click do nothing.
    const onPen=event=>{
      const pen=event.target?.closest?.('[data-name-pen]');if(!pen)return false;
      event.preventDefault();event.stopPropagation();event.stopImmediatePropagation?.();return true;
    };
    doc.addEventListener('pointerdown',event=>{if(onPen(event))startEdit();},true);
    for(const type of ['mousedown','mouseup','pointerup','click','dblclick'])doc.addEventListener(type,event=>{onPen(event);},true);
    // One canvas redraw fires both editor events and changes several SVG nodes.
    let scheduled=false;const win2=doc.defaultView||root;
    const scheduleFit=()=>{
      if(scheduled)return;
      if(typeof win2.requestAnimationFrame!=='function'){fitRenamePens(doc);return;}
      scheduled=true;
      win2.requestAnimationFrame(()=>{scheduled=false;fitRenamePens(doc);});
    };
    doc.addEventListener('editor-selection-changed',()=>{if(state.editing){const found=nameText();if(!found||found.element!==state.editing.element)finish(false);}scheduleFit();});
    doc.addEventListener('preview-updated',scheduleFit);
    const observer=typeof win2.MutationObserver==='function'?new win2.MutationObserver(scheduleFit):null;
    observer?.observe(doc.getElementById('previewFrame')||doc.body,{childList:true,subtree:true});
    fitRenamePens(doc);
    return {button,startEdit,finish,state,fit:()=>fitRenamePens(doc),dispose:()=>observer?.disconnect()};
  }

  if(typeof document!=='undefined'&&document.body)install(document);
  else if(typeof document!=='undefined')document.addEventListener('DOMContentLoaded',()=>install(document),{once:true});
  return {validateName,normalize,install,fitRenamePens};
});
