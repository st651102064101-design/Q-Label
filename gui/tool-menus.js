(function(){
  'use strict';
  // BarTender-style Text and Picture dropdowns. Entries Q LABEL cannot perform yet are shown disabled, never faked.
  const NOT_YET='Not available in Q LABEL yet';
  const item=(text,value,extra={})=>({text,value,...extra});
  const todo=(text,value,extra={})=>item(text,value,{disabled:true,title:NOT_YET,...extra});
  const sample='<b>Sample Text</b>';
  const box=inner=>`${sample}<div class="tool-tip-box">${inner}</div>`;
  const line=`${sample}<div class="tool-tip-line">Sample Text</div>`;

  const TRANSFORM_TILES=['Arch up','Arch down','Circle','Button','Wave 1','Wave 2','Slant up','Slant down','Fade right','Fade left','Fade up','Fade down','Inflate','Deflate','Curve up','Curve down'];
  const TEXT_STYLES={
    normal:{font_family:'Arial',text:'Normal'},
    wrapped:{font_family:'Arial',text:'Normal Wrapped',text_wrap:true,text_box_width_mm:36,text_box_height_mm:16,text_box_border:true},
    'word-processor':{font_family:'Arial',text:'Word Processor',text_wrap:true,text_box_width_mm:36,text_box_height_mm:16,text_box_border:true,text_runs:[{start:0,end:4,bold:true},{start:5,end:14,italic:true}]},
    symbol:null
  };
  function transformStyle(name){return {font_family:'Times New Roman',text:'AaBbCc',text_effect:name,text_box_width_mm:28,text_box_height_mm:16,text_box_border:true};}
  function effectPose(name,t){
    const pose=globalThis.LabelPreview?.effectPose||globalThis.window?.LabelPreview?.effectPose;if(pose)return pose(name,t);
    const s=Math.sin(t*Math.PI),s2=Math.sin(t*Math.PI*2),circle=-Math.PI/2+t*Math.PI*2;
    const poses={'Arch up':{x:t,y:.78-s*.55,rot:(t-.5)*-62,scale:1},'Arch down':{x:t,y:.22+s*.55,rot:(t-.5)*62,scale:1},'Circle':{x:.5+Math.cos(circle)*.34,y:.5+Math.sin(circle)*.36,rot:circle*180/Math.PI+90,scale:.72},'Button':{x:t,y:.62-s*.38,rot:(t-.5)*-36,scale:.75+s*.55},'Wave 1':{x:t,y:.5+s2*.32,rot:Math.cos(t*Math.PI*2)*-32,scale:1},'Wave 2':{x:t,y:.5+Math.sin(t*Math.PI*3)*.28,rot:Math.cos(t*Math.PI*3)*28,scale:1},'Slant up':{x:t,y:.78-t*.5,rot:-32,scale:1},'Slant down':{x:t,y:.28+t*.5,rot:32,scale:1},'Fade right':{x:t,y:.55,rot:0,scale:1.35-t*.85},'Fade left':{x:t,y:.55,rot:0,scale:.5+t*.85},'Fade up':{x:t,y:.78-t*.42,rot:0,scale:1.3-t*.75},'Fade down':{x:t,y:.3+t*.42,rot:0,scale:.55+t*.75},'Inflate':{x:t,y:.55,rot:0,scale:.55+s*.9},'Deflate':{x:t,y:.55,rot:0,scale:1.25-s*.75},'Curve up':{x:t,y:.72-s*.42,rot:(t-.5)*-42,scale:1},'Curve down':{x:t,y:.28+s*.42,rot:(t-.5)*42,scale:1}};
    return poses[name]||{x:t,y:.5,rot:0,scale:1};
  }
  function transformTile(name){
    const chars=[...'AaBbCc'],w=92,h=46;
    const body=chars.map((char,index)=>{
      let x,y,rot,size;
      if(name==='Circle'){
        const ang=-Math.PI/2+((index+.5)/chars.length)*Math.PI*2;
        x=w/2+Math.cos(ang)*32;y=h/2+Math.sin(ang)*15;rot=ang*180/Math.PI+90;size=7;
      }else{
        const t=index/(chars.length-1),p=effectPose(name,t);
        x=8+p.x*(w-16);y=4+p.y*(h-8);rot=Number(p.rot||0);size=12*(p.scale||1);
      }
      return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><text x="0" y="0" font-size="${size.toFixed(1)}" font-family="Georgia, Times New Roman, serif" fill="#1a1a1a" text-anchor="middle" dominant-baseline="central" transform="rotate(${rot.toFixed(1)})">${char}</text></g>`;
    }).join('');
    return `<svg class="transform-tile" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet" overflow="hidden" aria-hidden="true">${body}</svg>`;
  }

  function textSections(){
    return [
      {heading:'Basic Text Objects'},
      item('Normal','normal',{detail:'Single-line text. The line grows as you type and does not wrap.',sample:line}),
      item('Normal Wrapped','wrapped',{detail:'Text wraps inside a fixed box. Drag the box to change the width and the words reflow.',sample:box('Sample Text wraps inside this box')}),
      item('Word Processor','word-processor',{detail:'Wrapped rich text. Part of the text can be bold or italic in the same box.',sample:box('<b>Sample</b> <i>Text</i>')}),
      item('Symbol Font Character','symbol',{detail:'Insert one character from a symbol font.',sample:line.replace('Sample Text','Ω')}),
      {heading:'Transformed Text Objects'},
      ...TRANSFORM_TILES.map(name=>item('AaBbCc','transform:'+name,{grid:true,title:name,html:transformTile(name),detail:name+' bends the characters along that shape inside the text box.',sample:`<b>${name}</b>${transformTile(name)}`}))
    ];
  }
  function pictureSections(){
    return [
      {heading:'Embedded Pictures'},
      item('Insert from File…','file'),
      item('Insert from Scanner or Camera…','scanner'),
      {heading:'External Picture File'},
      todo('Specify File Name…','external-file'),
      todo('Get File Name from Database Field…','external-field'),
      todo('Get File Name from Data Source','external-source'),
      {heading:'Other Picture Sources'},
      todo('Print-time Image Capture Control','capture'),
      todo('Binary Database Field','binary-field'),
      todo('Encoded Picture Data','encoded')
    ];
  }

  function placeText(style){
    const added=window.insertEditorElement('text');
    if(!added)return added;
    Object.assign(added,style);
    renderEditorElements();drawEditorCanvas();touchEditor();
    return added;
  }
  const actions={
    normal:()=>placeText(TEXT_STYLES.normal),
    wrapped:()=>placeText(TEXT_STYLES.wrapped),
    'word-processor':()=>placeText(TEXT_STYLES['word-processor']),
    symbol:()=>window.TisSymbolMenu?.openPicker(),
    file:()=>window.useObjectTool('image'),
    scanner:async()=>{
      if(window.PictureScannerCamera?.open)return window.PictureScannerCamera.open();
      if(window.QLabelStartup?.loadScript){
        await window.QLabelStartup.loadScript('picture-scanner-camera.js');
        if(window.PictureScannerCamera?.open)return window.PictureScannerCamera.open();
      }
      window.alert?.('Scanner and camera capture could not start.');
    }
  };

  function attach(id,sections){
    const button=document.getElementById(id);
    if(!button||!window.LineMenus)return null;
    button.classList.add('ribbon-has-dropdown');
    button.setAttribute('aria-haspopup','menu');button.setAttribute('aria-expanded','false');
    if(!button.querySelector('.ribbon-dropdown-arrow'))button.insertAdjacentHTML('beforeend','<span class="ribbon-dropdown-arrow" aria-hidden="true">▾</span>');
    return button;
  }
  const menus={text:{id:'insertTextTool',sections:textSections},image:{id:'insertPictureTool',sections:pictureSections}};
  function toggle(type){
    const menu=menus[type],button=menu&&document.getElementById(menu.id);
    if(!button||!window.LineMenus)return window.useObjectTool(type);
    if(button.getAttribute('aria-expanded')==='true'){window.LineMenus.close();return;}
    window.LineMenus.show(button,menu.sections(),{className:'tool-menu',width:type==='text'?336:210,onItem:(node,item)=>{
      if(type==='text'&&!item.disabled&&item.value!=='symbol'){const style=String(item.value).startsWith('transform:')?transformStyle(item.value.slice(10)):TEXT_STYLES[item.value];if(style){node.dataset.insertTool='text';node.dataset.textWrapped=String(!!style.text_wrap);node.dataset.textStyle=JSON.stringify(style);}}
    },onPick:value=>{if(String(value).startsWith('transform:'))return placeText(transformStyle(value.slice(10)));actions[value]?.();}});
  }
  const api={textSections,pictureSections,TRANSFORM_TILES,TEXT_STYLES,transformStyle,attach,actions,toggle};
  if(typeof window!=='undefined'){window.ToolMenus=api;attach('insertTextTool',textSections);attach('insertPictureTool',pictureSections);}
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})();
