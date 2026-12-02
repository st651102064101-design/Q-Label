'use strict';

/** Refresh selection presentation without rebuilding the rendered artwork. */
function refreshSelectionPresentation({renderInspector, syncInspector, updateCanvasSelection, drawCanvas, allowLightCanvas=true}){
  const sync = syncInspector ?? renderInspector;
  if(allowLightCanvas&&updateCanvasSelection?.()){
    sync?.();
    return 'selection-only';
  }
  renderInspector?.();
  drawCanvas?.();
  return 'full-canvas';
}

const escapeSelectionLabel=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const shortenSelectionLabel=name=>Array.from(name).length>64?Array.from(name).slice(0,64).join('')+'…':name;

function resolveGroupLabel(elements,indices){
  const selected=new Set((indices||[]).filter(i=>Number.isInteger(i)&&i>=0));
  if(selected.size<2||!elements?.length)return null;
  const groupIds=[...new Set([...selected].map(i=>elements[i]?.group_id).filter(Boolean))];
  if(groupIds.length!==1)return null;
  const groupId=groupIds[0];
  const members=elements.flatMap((element,index)=>element.group_id===groupId?[index]:[]);
  if(members.length<2||!members.every(index=>selected.has(index)))return null;
  const labels=members.map(index=>{const element=elements[index];return String(element?.label||'').trim()||(element?.type||'Object');});
  if(!labels.length)return 'Group';
  if(labels.length===1)return labels[0];
  if(labels.length===2)return `${labels[0]} & ${labels[1]}`;
  return `${labels[0]} (+${labels.length-1})`;
}

function renderSelectionNameMarkup(className,name,box,pixelsPerMm=1,rotation=null){
  const escape=escapeSelectionLabel,shortName=shortenSelectionLabel(name);
  const scale=1/Math.max(.01,Number(pixelsPerMm)||1);
  // Only an object's own name can be renamed; a pen attached to the label follows it wherever the canvas scrolls or zooms.
  // Its distance from the name is corrected once the text is on screen (gui/object-name-editor.js fitRenamePens).
  const textWidth=Array.from(shortName).length*6.4+8,renamePen=className==='selection-object-name'?`<g class="selection-name-hit"><rect class="selection-name-hover" x="0" y="-17" width="${textWidth+24}" height="21" fill="transparent" pointer-events="all"/><g class="selection-name-pen" data-name-pen="true" transform="translate(${textWidth+12} -7)" pointer-events="all"><title>Rename</title><circle r="9" fill="#fff" stroke="#86efac"/><g transform="translate(-6 -6) scale(.5)" fill="none" stroke="#15803d" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></g></g></g>`:'';
  const rotateAttr=rotation?` transform="rotate(${rotation.angle} ${rotation.pivot.x} ${rotation.pivot.y})"`: '';
  return `<g class="${className}" pointer-events="none" aria-label="${escape(name)}"${rotateAttr}><g class="selection-object-name-anchor" transform="translate(${box.x} ${box.y})"><g class="selection-object-name-content" transform="scale(${scale})" data-base-transform="scale(${scale})"><title>${escape(name)}</title><text x="4" y="-3" font-family="Segoe UI, sans-serif" font-size="11" font-weight="600" fill="#15803d" stroke="#fff" stroke-width="4" stroke-linejoin="round" paint-order="stroke fill">${escape(shortName)}</text>${renamePen}</g></g></g>`;
}

function renderObjectName(element,box,pixelsPerMm=1,fallbackName='Object'){
  const name=String(element?.label||'').trim()||fallbackName;
  const angle=element?.type==='line'?0:Number(element?.rotation_deg)||0;
  const pivot=box.rotationCenter||{x:box.x+box.w/2,y:box.y+box.h/2};
  return renderSelectionNameMarkup('selection-object-name',name,box,pixelsPerMm,angle?{angle,pivot}:null);
}

function renderGroupSelectionName(box,label,pixelsPerMm=1){
  return renderSelectionNameMarkup('selection-group-name',String(label||'').trim()||'Group',box,pixelsPerMm);
}

if(typeof module!=='undefined'&&module.exports)module.exports={refreshSelectionPresentation,renderObjectName,renderGroupSelectionName,resolveGroupLabel};
if(typeof window!=='undefined')window.EditorSelectionRender={refreshSelectionPresentation,renderObjectName,renderGroupSelectionName,resolveGroupLabel};
